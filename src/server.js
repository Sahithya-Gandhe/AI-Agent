require("dotenv").config();
const express = require("express");
const webhookRoutes = require("./routes/webhooks");
const rootRoutes = require("./routes");

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/public", express.static("public"));
app.use("/audio", express.static("public/audio"));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "telugu-voice-appointment-agent" });
});

app.use("/", rootRoutes);
app.use("/webhook", webhookRoutes);

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
