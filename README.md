# Telugu Voice AI Appointment Agent (Demo Scaffold)

Node.js + Express backend scaffold for a Telugu inbound call appointment flow using Exotel, Neon Postgres, STT, LLM, and TTS.

## What is included

- Exotel webhook endpoints:
  - `POST /webhook/incoming-call`
  - `POST /webhook/process-speech`
- PostgreSQL appointment booking logic with row-level locking
- Session memory per call (`CallSid` based)
- LLM extraction + Telugu response generator (`OpenAI` configured)
- SQL schema for `appointments`
- `.env.example` with dummy placeholders

## Setup

1. Copy env:
   - `cp .env.example .env`
2. Install dependencies:
   - `npm install`
3. Run:
   - `npm run dev`

## Database bootstrap

Run `sql/schema.sql` in Neon SQL editor, then seed available slots:

```sql
INSERT INTO appointments (service_type, appointment_date, appointment_time, status)
VALUES
  ('blood_test', '2026-05-01', '11:00:00', 'available'),
  ('blood_test', '2026-05-01', '16:00:00', 'available'),
  ('blood_test', '2026-05-01', '18:00:00', 'available');
```

## Required keys and how to get them

### 1) Exotel (for call webhooks)

You need:
- `EXOTEL_SID`
- `EXOTEL_TOKEN`
- `EXOTEL_VIRTUAL_NUMBER`

How to get:
1. Sign up at [https://exotel.com](https://exotel.com).
2. Open Exotel dashboard -> API settings to get SID and token.
3. Buy or activate a virtual number in dashboard.
4. Configure incoming call applet/webhook:
   - Voice URL -> `https://<your-public-domain>/webhook/incoming-call`
   - Method -> `POST`

---

### 2) Neon Postgres

You need:
- `DATABASE_URL`

How to get:
1. Sign up at [https://neon.tech](https://neon.tech).
2. Create project -> database + branch.
3. Open Connection Details -> copy pooled connection string.
4. Ensure `sslmode=require` is present.
5. Paste into `.env` as `DATABASE_URL`.

---

### 3) OpenAI (for NLU/LLM logic)

You need:
- `OPENAI_API_KEY`
- optional `OPENAI_MODEL` (default `gpt-4o-mini`)

How to get:
1. Sign up at [https://platform.openai.com](https://platform.openai.com).
2. Create API key in API Keys section.
3. Add billing or trial credits.
4. Put key in `.env`.

---

### 4) Google Cloud Speech + TTS (recommended Telugu voice stack)

You need:
- `GOOGLE_APPLICATION_CREDENTIALS` (path to JSON key file)
- `GOOGLE_CLOUD_PROJECT_ID`
- optionally `GOOGLE_TTS_VOICE` and `GOOGLE_TTS_GENDER`

How to get:
1. Go to [https://console.cloud.google.com](https://console.cloud.google.com).
2. Create/select a project.
3. Enable APIs:
   - Cloud Speech-to-Text API
   - Cloud Text-to-Speech API
4. Create service account:
   - IAM & Admin -> Service Accounts -> Create Service Account
5. Grant roles:
   - `Cloud Speech Client`
   - `Cloud Text-to-Speech User`
6. Create key (JSON), download it.
7. Store safely on your machine/server.
8. Set env variable:
   - `GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/that-file.json`
9. Set `GOOGLE_CLOUD_PROJECT_ID=<your-project-id>`.

## Notes before production

- `src/services/stt.js` and `src/services/tts.js` are placeholders and must be connected to real Google/Azure APIs.
- Add request signature validation for Exotel webhooks.
- Use Redis/session store if multiple server instances are running.
- Host `public/audio` via a real static public URL/CDN for telephony playback.
