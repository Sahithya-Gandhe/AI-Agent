function xmlEscape(input = "") {
  return String(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function exomlResponse(innerXml) {
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${innerXml}</Response>`;
}

function gatherSpeechExoml(promptText, actionPath = "/webhook/process-speech") {
  const safePrompt = xmlEscape(promptText);
  return exomlResponse(
    `<Say voice="female" language="te-IN">${safePrompt}</Say><Record action="${actionPath}" method="POST" timeout="5" maxDuration="20" />`
  );
}

function playAndHangupExoml(audioUrl) {
  const safeUrl = xmlEscape(audioUrl);
  return exomlResponse(`<Play>${safeUrl}</Play><Hangup/>`);
}

function playAndContinueExoml(audioUrl, actionPath = "/webhook/process-speech") {
  const safeUrl = xmlEscape(audioUrl);
  return exomlResponse(
    `<Play>${safeUrl}</Play><Record action="${actionPath}" method="POST" timeout="5" maxDuration="20" />`
  );
}

module.exports = {
  gatherSpeechExoml,
  playAndContinueExoml,
  playAndHangupExoml,
};
