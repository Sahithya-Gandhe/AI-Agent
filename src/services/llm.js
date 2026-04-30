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

async function extractAppointmentFields({ userText, session }) {
  if (!process.env.OPENAI_API_KEY) {
    return {
      service_type: session.serviceType,
      appointment_date: session.appointmentDate,
      appointment_time: session.appointmentTime,
      customer_name: session.customerName,
    };
  }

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
}

module.exports = { extractAppointmentFields };
