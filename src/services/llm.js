const OpenAI = require("openai");

const SYSTEM_PROMPT = `
You are an AI assistant that extracts structured data from Telugu speech.

Extract the following fields:
- service_type
- appointment_date (YYYY-MM-DD)
- appointment_time (e.g., 10:00 AM)
- customer_name (if mentioned)

Return ONLY JSON with these keys:
{
  "service_type": "",
  "appointment_date": "",
  "appointment_time": "",
  "customer_name": ""
}

Rules:
- Do NOT add explanation
- If a field is missing, return null
- Understand Telugu naturally
`;

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateFromText(rawText) {
  const text = String(rawText || "").toLowerCase();
  const direct = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (direct) return direct[1];

  const now = new Date();
  if (text.includes("today") || text.includes("ఈరోజు") || text.includes("నేడు")) {
    return toIsoDate(now);
  }
  if (text.includes("tomorrow") || text.includes("రేపు")) {
    const d = new Date(now);
    d.setDate(now.getDate() + 1);
    return toIsoDate(d);
  }
  if (text.includes("day after tomorrow") || text.includes("ఎల్లుండి")) {
    const d = new Date(now);
    d.setDate(now.getDate() + 2);
    return toIsoDate(d);
  }

  const weekdays = [
    ["sunday", "ఆదివారం"],
    ["monday", "సోమవారం"],
    ["tuesday", "మంగళవారం"],
    ["wednesday", "బుధవారం"],
    ["thursday", "గురువారం"],
    ["friday", "శుక్రవారం"],
    ["saturday", "శనివారం"],
  ];
  for (let i = 0; i < weekdays.length; i += 1) {
    const [en, te] = weekdays[i];
    if (text.includes(en) || text.includes(te)) {
      const d = new Date(now);
      const diff = (i - d.getDay() + 7) % 7 || 7;
      d.setDate(now.getDate() + diff);
      return toIsoDate(d);
    }
  }
  return null;
}

function formatTime(hour24, minutes = 0) {
  let hour = Number(hour24);
  const minute = String(minutes).padStart(2, "0");
  const suffix = hour >= 12 ? "PM" : "AM";
  hour %= 12;
  if (hour === 0) hour = 12;
  return `${String(hour).padStart(2, "0")}:${minute} ${suffix}`;
}

function parseTimeFromText(rawText) {
  const text = String(rawText || "").toLowerCase();

  const ampm = text.match(/\b(1[0-2]|0?[1-9])(?::([0-5][0-9]))?\s*(am|pm)\b/i);
  if (ampm) {
    const hour = Number(ampm[1]) % 12;
    const minute = Number(ampm[2] || "00");
    const hour24 = ampm[3].toLowerCase() === "pm" ? hour + 12 : hour;
    return formatTime(hour24, minute);
  }

  const teluguHour = text.match(/(?:at|కి|కు)?\s*(1[0-2]|0?[1-9])\s*(?:గంట|o'clock)/i);
  if (teluguHour) {
    const hour = Number(teluguHour[1]);
    if (text.includes("సాయంత్రం") || text.includes("రాత్రి") || text.includes("evening") || text.includes("night")) {
      return formatTime(hour === 12 ? 12 : hour + 12, 0);
    }
    return formatTime(hour, 0);
  }

  if (text.includes("morning") || text.includes("ఉదయం")) return "10:00 AM";
  if (text.includes("afternoon") || text.includes("మధ్యాహ్నం")) return "02:00 PM";
  if (text.includes("evening") || text.includes("సాయంత్రం")) return "06:00 PM";
  if (text.includes("night") || text.includes("రాత్రి")) return "08:00 PM";
  return null;
}

function parseServiceFromText(rawText) {
  const text = String(rawText || "").toLowerCase();
  const serviceMap = [
    { keys: ["blood test", "రక్త పరీక్ష"], value: "blood_test" },
    { keys: ["thyroid test", "thyroid", "థైరాయిడ్ పరీక్ష", "థైరాయిడ్"], value: "thyroid_test" },
    { keys: ["scan", "స్కాన్"], value: "scan" },
    { keys: ["xray", "x-ray", "ఎక్స్ రే"], value: "xray" },
    { keys: ["consultation", "doctor", "డాక్టర్", "కన్సల్టేషన్"], value: "consultation" },
  ];
  const hit = serviceMap.find((item) => item.keys.some((k) => text.includes(k)));
  return hit ? hit.value : null;
}

function parseNameFromText(rawText) {
  const text = String(rawText || "");
  const enMatch = text.match(/(?:my name is|i am|this is)\s+([A-Za-z ]{2,40})/i);
  if (enMatch) return enMatch[1].trim();
  const teMatch = text.match(/నా పేరు\s*([^\s,.!?]{2,30})/);
  if (teMatch) return teMatch[1].trim();
  return null;
}

function extractFieldsRuleBased(userText, session) {
  return {
    service_type: parseServiceFromText(userText) || session.serviceType || null,
    appointment_date: parseDateFromText(userText) || session.appointmentDate || null,
    appointment_time: parseTimeFromText(userText) || session.appointmentTime || null,
    customer_name: parseNameFromText(userText) || session.customerName || null,
  };
}

async function extractAppointmentFields({ userText, session }) {
  if (!process.env.OPENAI_API_KEY) {
    return extractFieldsRuleBased(userText, session);
  }

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: JSON.stringify({
            latest_user_utterance: userText,
            known_session: session,
            now_local_hint: "Asia/Kolkata",
          }),
        },
      ],
      response_format: { type: "json_object" },
    });

    const parsed = JSON.parse(completion.choices[0].message.content);
    return {
      service_type: parsed.service_type || session.serviceType || null,
      appointment_date: parsed.appointment_date || session.appointmentDate || null,
      appointment_time: parsed.appointment_time || session.appointmentTime || null,
      customer_name: parsed.customer_name || session.customerName || null,
    };
  } catch (error) {
    console.warn("OpenAI extraction unavailable, using rule-based fallback:", error.message);
    return extractFieldsRuleBased(userText, session);
  };
}

module.exports = { extractAppointmentFields };
