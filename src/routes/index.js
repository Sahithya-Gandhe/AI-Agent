const express = require("express");

const router = express.Router();

router.get("/", (_req, res) => {
  res.json({
    name: "Telugu Voice AI Appointment Agent",
    endpoints: ["/health", "/webhook/incoming-call", "/webhook/process-speech", "/webhook/text-chat"],
  });
});

module.exports = router;
