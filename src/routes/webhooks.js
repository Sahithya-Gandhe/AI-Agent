const express = require("express");
const { gatherSpeechExoml, playAndContinueExoml, playAndHangupExoml } = require("../utils/exoml");
const { speechToTextFromRecording } = require("../services/stt");
const { extractAppointmentFields } = require("../services/llm");
const { getSession, clearSession } = require("../services/sessionStore");
const { bookExactSlot, getNextAvailableSlots } = require("../services/db");
const { textToSpeechTelugu } = require("../services/tts");

const router = express.Router();

async function respondWithVoice(res, text, shouldHangup = false) {
  const audioUrl = await textToSpeechTelugu(text);
  if (shouldHangup) {
    return res.type("text/xml").send(playAndHangupExoml(audioUrl));
  }
  return res.type("text/xml").send(playAndContinueExoml(audioUrl));
}

function normalizeTime(timeString) {
  if (!timeString) return null;
  return String(timeString).trim().toUpperCase().replace(/\s+/g, " ");
}

function formatTimesForTelugu(options) {
  return options.map((slot) => normalizeTime(slot.slot_time)).filter(Boolean).join(" లేదా ");
}

function isGreetingText(text) {
  const t = String(text || "").toLowerCase();
  return ["hi", "hello", "hey", "namaste", "namaskaram", "నమస్కారం", "హలో"].some((g) =>
    t.includes(g)
  );
}

async function getAgentReplyForText({ callSid, callerNumber, transcript }) {
  const session = getSession(callSid);
  const fields = await extractAppointmentFields({
    userText: transcript,
    session,
  });

  session.serviceType = fields.service_type;
  session.appointmentDate = fields.appointment_date;
  session.appointmentTime = normalizeTime(fields.appointment_time);
  session.customerName = fields.customer_name || session.customerName;

  if (!session.serviceType) {
    return { text: "మీకు ఏ సేవ కావాలి?", shouldHangup: false };
  }
  if (!session.appointmentDate) {
    return { text: "మీకు ఏ తేదీ కావాలి?", shouldHangup: false };
  }
  if (!session.appointmentTime) {
    return { text: "మీకు ఏ సమయం కావాలి?", shouldHangup: false };
  }

  const booking = await bookExactSlot({
    customerName: session.customerName,
    customerPhone: callerNumber,
    serviceType: session.serviceType,
    appointmentDate: session.appointmentDate,
    appointmentTime: session.appointmentTime,
  });

  if (booking.booked) {
    clearSession(callSid);
    return { text: "మీ అపాయింట్మెంట్ బుక్ అయింది.", shouldHangup: true };
  }

  const alternatives = await getNextAvailableSlots(session.appointmentDate, 3);
  let text = "ఈ సమయం అందుబాటులో లేదు. ఇతర సమయం చెప్పండి.";
  if (alternatives.length > 0) {
    const slots = formatTimesForTelugu(alternatives);
    text = `ఈ సమయం అందుబాటులో లేదు. ఇతర సమయాలు ఇవి: ${slots}`;
  }
  session.appointmentTime = null;
  return { text, shouldHangup: false };
}

router.post("/incoming-call", (_req, res) => {
  const greeting = "నమస్కారం. మీకు ఏ సేవ కావాలి?";
  res.type("text/xml").send(gatherSpeechExoml(greeting, "/webhook/process-speech"));
});

router.get("/incoming-call", (_req, res) => {
  res.status(200).json({
    ok: true,
    message: "This endpoint is primarily for telephony webhook POST requests.",
    test_with: "curl -X POST http://localhost:3000/webhook/incoming-call",
  });
});

router.post("/process-speech", async (req, res) => {
  try {
    const callSid = req.body.CallSid || req.body.CallUUID || "unknown-call";
    const callerNumber = req.body.From || req.body.Caller || "unknown-number";
    const recordingUrl = req.body.RecordingUrl || req.body.recording_url;
    const rawSpeechText = req.body.SpeechResult || req.body.speech_result || req.body.transcript || "";

    const transcript = rawSpeechText || (await speechToTextFromRecording(recordingUrl));

    if (!transcript || !String(transcript).trim()) {
      return respondWithVoice(res, "క్షమించండి, మీ మాట వినిపించలేదు. దయచేసి మళ్ళీ చెప్పండి.");
    }

    const reply = await getAgentReplyForText({
      callSid,
      callerNumber,
      transcript,
    });
    return respondWithVoice(res, reply.text, reply.shouldHangup);
  } catch (error) {
    console.error("process-speech error:", error);
    return respondWithVoice(res, "క్షమించండి, సాంకేతిక సమస్య వచ్చింది. దయచేసి మళ్ళీ కాల్ చేయండి.", true);
  }
});

router.get("/process-speech", (_req, res) => {
  res.status(200).json({
    ok: true,
    message: "This endpoint is primarily for telephony webhook POST requests.",
    test_with:
      "curl -X POST http://localhost:3000/webhook/process-speech -d \"CallSid=test1&SpeechResult=నాకు రేపు 10 AM blood test కావాలి\"",
  });
});

// Text-only testing endpoint (does not change Exotel flow).
router.post("/text-chat", async (req, res) => {
  try {
    const callSid = req.body.callSid || req.body.CallSid || "text-chat";
    const callerNumber = req.body.phone || req.body.From || "text-user";
    const transcript = String(req.body.text || req.body.message || "").trim();

    if (!transcript) {
      return res.status(400).json({
        ok: false,
        error: "text is required",
        example: {
          callSid: "demo-1",
          phone: "+911234567890",
          text: "I need blood test tomorrow at 10 AM",
        },
      });
    }

    if (isGreetingText(transcript)) {
      const greetingText = "నమస్కారం. మీకు ఏ సేవ కావాలి?";
      const greetingAudioUrl = await textToSpeechTelugu(greetingText);
      return res.json({
        ok: true,
        input: transcript,
        response_text: greetingText,
        response_audio_url: greetingAudioUrl,
        booking_completed: false,
        callSid,
      });
    }

    const reply = await getAgentReplyForText({
      callSid,
      callerNumber,
      transcript,
    });
    const audioUrl = await textToSpeechTelugu(reply.text);
    return res.json({
      ok: true,
      input: transcript,
      response_text: reply.text,
      response_audio_url: audioUrl,
      booking_completed: reply.shouldHangup,
      callSid,
    });
  } catch (error) {
    console.error("text-chat error:", error);
    return res.status(500).json({
      ok: false,
      error: "Unable to process text right now.",
    });
  }
});

module.exports = router;
