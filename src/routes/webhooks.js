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
    session.customerName = fields.customer_name || session.customerName;

    // Backend controls the dialogue state and booking logic.
    if (!session.serviceType) {
      return respondWithVoice(res, "మీకు ఏ సేవ కావాలి?");
    }
    if (!session.appointmentDate) {
      return respondWithVoice(res, "మీకు ఏ తేదీ కావాలి?");
    }
    if (!session.appointmentTime) {
      return respondWithVoice(res, "మీకు ఏ సమయం కావాలి?");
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
      return respondWithVoice(res, "మీ అపాయింట్మెంట్ బుక్ అయింది.", true);
    }

    const alternatives = await getNextAvailableSlots(session.appointmentDate, 3);
    let message = "ఈ సమయం అందుబాటులో లేదు. ఇతర సమయం చెప్పండి.";

    if (alternatives.length > 0) {
      const slots = formatTimesForTelugu(alternatives);
      message = `ఈ సమయం అందుబాటులో లేదు. ఇతర సమయాలు ఇవి: ${slots}`;
    }

    session.appointmentTime = null;
    return respondWithVoice(res, message);
  } catch (error) {
    console.error("process-speech error:", error);
    return respondWithVoice(res, "క్షమించండి, సాంకేతిక సమస్య వచ్చింది. దయచేసి మళ్ళీ కాల్ చేయండి.", true);
  }
});

module.exports = router;
