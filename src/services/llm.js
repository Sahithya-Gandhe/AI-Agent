const OpenAI = require("openai");

const SYSTEM_PROMPT = `
You extract appointment fields from Telugu user speech.
Rules:
- Return strict JSON only with keys:
  service_type, appointment_date, appointment_time
- service_type must use snake_case (example: blood_test)
- appointment_date must be YYYY-MM-DD
- appointment_time must be HH:mm:ss
- If field not found, set it to null
`;

async function extractAppointmentFields({ userText, session }) {
  if (!process.env.OPENAI_API_KEY) {
    return {
      service_type: session.serviceType,
      appointment_date: session.appointmentDate,
      appointment_time: session.appointmentTime,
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
  };
}

module.exports = { extractAppointmentFields };
