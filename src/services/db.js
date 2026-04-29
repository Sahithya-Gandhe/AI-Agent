const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function findExistingAppointment(date, time, serviceType) {
  const sql = `
    SELECT id
    FROM appointments
    WHERE appointment_date = $1
      AND appointment_time = $2
      AND service_type = $3
      AND status = 'booked'
    LIMIT 1
  `;

  const result = await pool.query(sql, [date, time, serviceType]);
  return result.rows[0] || null;
}

async function getNextAvailableSlots(date, serviceType, limit = 2) {
  const sql = `
    SELECT appointment_time
    FROM appointments
    WHERE appointment_date = $1
      AND service_type = $2
      AND status = 'available'
    ORDER BY appointment_time ASC
    LIMIT $3
  `;
  const result = await pool.query(sql, [date, serviceType, limit]);
  return result.rows;
}

async function bookExactSlot({ callerNumber, serviceType, appointmentDate, appointmentTime }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const checkSql = `
      SELECT id
      FROM appointments
      WHERE appointment_date = $1
        AND appointment_time = $2
        AND service_type = $3
        AND status = 'available'
      LIMIT 1
      FOR UPDATE
    `;
    const check = await client.query(checkSql, [appointmentDate, appointmentTime, serviceType]);
    if (!check.rows[0]) {
      await client.query("ROLLBACK");
      return { booked: false };
    }

    const updateSql = `
      UPDATE appointments
      SET status = 'booked',
          caller_number = $1
      WHERE id = $2
      RETURNING id, appointment_date, appointment_time, service_type, caller_number, status
    `;
    const update = await client.query(updateSql, [callerNumber, check.rows[0].id]);

    await client.query("COMMIT");
    return { booked: true, appointment: update.rows[0] };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  findExistingAppointment,
  getNextAvailableSlots,
  bookExactSlot,
};
