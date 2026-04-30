const sessions = new Map();

function getSession(callSid) {
  if (!sessions.has(callSid)) {
    sessions.set(callSid, {
      serviceType: null,
      appointmentDate: null,
      appointmentTime: null,
      customerName: null,
    });
  }
  return sessions.get(callSid);
}

function clearSession(callSid) {
  sessions.delete(callSid);
}

module.exports = {
  getSession,
  clearSession,
};
