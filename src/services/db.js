const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function findExistingAppointment(date, time) {
  const sql = `
    SELECT id
    FROM appointments
    WHERE appointment_date = $1
      AND slot_time = $2
    LIMIT 1
  `;

  const result = await pool.query(sql, [date, time]);
  return result.rows[0] || null;
}

async function getNextAvailableSlots(date, limit = 3) {
  const sql = `
    SELECT st.id, st.slot_time
    FROM slot_templates st
    WHERE st.day_of_week = EXTRACT(DOW FROM $1::date)::int
      AND st.is_active = TRUE
      AND NOT EXISTS (
        SELECT 1
        FROM appointments a
        WHERE a.appointment_date = $1
          AND a.slot_time = st.slot_time
      )
    ORDER BY st.id ASC
    LIMIT $2
  `;
  const result = await pool.query(sql, [date, limit]);
  return result.rows;
}

async function bookExactSlot({
  customerName,
  customerPhone,
  serviceType,
  appointmentDate,
  appointmentTime,
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const checkSql = `
      SELECT id
      FROM slot_templates
      WHERE day_of_week = EXTRACT(DOW FROM $1::date)::int
        AND slot_time = $2
        AND is_active = TRUE
      FOR UPDATE
    `;
    const check = await client.query(checkSql, [appointmentDate, appointmentTime]);
    if (!check.rows[0]) {
      await client.query("ROLLBACK");
      return { booked: false };
    }
    const slotTemplateId = check.rows[0].id;

    const existing = await client.query(
      `
      SELECT id
      FROM appointments
      WHERE appointment_date = $1
        AND slot_time = $2
      FOR UPDATE
      `,
      [appointmentDate, appointmentTime]
    );
    if (existing.rows[0]) {
      await client.query("ROLLBACK");
      return { booked: false };
    }

    const insertSql = `
      INSERT INTO appointments (
        customer_name,
        customer_phone,
        service_type,
        slot_id,
        appointment_date,
        slot_time
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, customer_name, customer_phone, service_type, slot_id, appointment_date, slot_time, created_at
    `;
    const inserted = await client.query(insertSql, [
      customerName || null,
      customerPhone || null,
      serviceType || null,
      slotTemplateId,
      appointmentDate,
      appointmentTime,
    ]);

    await client.query("COMMIT");
    return { booked: true, appointment: inserted.rows[0] };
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
