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
  return String(timeString).slice(0, 8);
}

function formatTimesForTelugu(options) {
  return options.map((slot) => normalizeTime(slot.appointment_time)).filter(Boolean).join(" లేదా ");
}

router.post("/incoming-call", (_req, res) => {
  const greeting = "నమస్కారం. మీకు ఏ సేవ కావాలి?";
  res.type("text/xml").send(gatherSpeechExoml(greeting, "/webhook/process-speech"));
});

router.post("/process-speech", async (req, res) => {
  try {
    const callSid = req.body.CallSid || req.body.CallUUID || "unknown-call";
    const callerNumber = req.body.From || req.body.Caller || "unknown-number";
    const recordingUrl = req.body.RecordingUrl || req.body.recording_url;

    const session = getSession(callSid);
    const transcript = await speechToTextFromRecording(recordingUrl);
    const fields = await extractAppointmentFields({
      userText: transcript,
      session,
    });

    session.serviceType = fields.service_type;
    session.appointmentDate = fields.appointment_date;
    session.appointmentTime = normalizeTime(fields.appointment_time);

    // Backend controls the dialogue state and booking logic.
    if (!session.serviceType) {
      return respondWithVoice(res, "దయచేసి మీకు కావలసిన సేవ పేరు చెప్పండి.");
    }
    if (!session.appointmentDate) {
      return respondWithVoice(res, "ఏ తేదీకి అపాయింట్‌మెంట్ కావాలి?");
    }
    if (!session.appointmentTime) {
      return respondWithVoice(res, "ఏ సమయానికి అపాయింట్‌మెంట్ కావాలి?");
    }

    const booking = await bookExactSlot({
      callerNumber,
      serviceType: session.serviceType,
      appointmentDate: session.appointmentDate,
      appointmentTime: session.appointmentTime,
    });

    if (booking.booked) {
      clearSession(callSid);
      return respondWithVoice(res, "మీ అపాయింట్‌మెంట్ కన్ఫర్మ్ అయింది. ధన్యవాదాలు.", true);
    }

    const alternatives = await getNextAvailableSlots(session.appointmentDate, session.serviceType, 2);
    let message = "క్షమించండి, ఆ సమయం అందుబాటులో లేదు. మరొక సమయం చెప్పండి.";

    if (alternatives.length > 0) {
      const slots = formatTimesForTelugu(alternatives);
      message = `క్షమించండి, ఆ సమయం అందుబాటులో లేదు. ${slots} ఖాళీ ఉంది. ఏది బుక్ చేయమంటారు?`;
    }

    session.appointmentTime = null;
    return respondWithVoice(res, message);
  } catch (error) {
    console.error("process-speech error:", error);
    return respondWithVoice(res, "క్షమించండి, సాంకేతిక సమస్య వచ్చింది. దయచేసి మళ్ళీ కాల్ చేయండి.", true);
  }
});

module.exports = router;
