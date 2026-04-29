const axios = require("axios");
const speech = require("@google-cloud/speech");

const client = new speech.SpeechClient();

function extractTranscript(result) {
  return (
    result.results
      ?.map((r) => r.alternatives?.[0]?.transcript || "")
      .join(" ")
      .trim() || ""
  );
}

async function speechToTextFromRecording(recordingUrl) {
  if (!recordingUrl) return "";

  const response = await axios.get(recordingUrl, {
    responseType: "arraybuffer",
    auth:
      process.env.EXOTEL_SID && process.env.EXOTEL_TOKEN
        ? {
            username: process.env.EXOTEL_SID,
            password: process.env.EXOTEL_TOKEN,
          }
        : undefined,
  });

  const audioBytes = Buffer.from(response.data).toString("base64");
  const commonConfig = {
    languageCode: "te-IN",
    alternativeLanguageCodes: ["en-IN"],
    enableAutomaticPunctuation: true,
    model: "latest_long",
  };

  const attempts = [
    { encoding: "LINEAR16" },
    { encoding: "MP3" },
    { encoding: "OGG_OPUS" },
    {},
  ];

  for (const cfg of attempts) {
    try {
      const [result] = await client.recognize({
        audio: { content: audioBytes },
        config: { ...commonConfig, ...cfg },
      });
      const transcript = extractTranscript(result);
      if (transcript) return transcript;
    } catch (_err) {
      // Try next encoding fallback.
    }
  }

  return "";
}

module.exports = { speechToTextFromRecording };
