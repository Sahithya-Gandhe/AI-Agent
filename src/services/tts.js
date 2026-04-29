const fs = require("fs/promises");
const path = require("path");
const textToSpeech = require("@google-cloud/text-to-speech");
const { v4: uuidv4 } = require("uuid");

const client = new textToSpeech.TextToSpeechClient();

async function textToSpeechTelugu(text) {
  const voiceName = process.env.GOOGLE_TTS_VOICE || "te-IN-Standard-A";
  const gender = process.env.GOOGLE_TTS_GENDER || "FEMALE";
  const [response] = await client.synthesizeSpeech({
    input: { text },
    voice: {
      languageCode: "te-IN",
      name: voiceName,
      ssmlGender: gender,
    },
    audioConfig: {
      audioEncoding: "MP3",
      speakingRate: 1.0,
    },
  });

  const fileName = `${uuidv4()}.mp3`;
  const audioDir = path.join(process.cwd(), "public", "audio");
  const outPath = path.join(audioDir, fileName);
  await fs.mkdir(audioDir, { recursive: true });
  await fs.writeFile(outPath, response.audioContent, "binary");

  const baseUrl = process.env.BASE_URL || "http://localhost:3000";
  return `${baseUrl}/audio/${fileName}`;
}

module.exports = { textToSpeechTelugu };
