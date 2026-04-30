DROP VIEW IF EXISTS time_slots;
DROP TABLE IF EXISTS appointments;
DROP TABLE IF EXISTS slot_templates;
DROP TABLE IF EXISTS time_slots;

CREATE TABLE slot_templates (
  id SERIAL PRIMARY KEY,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  slot_time TEXT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (day_of_week, slot_time)
);

CREATE TABLE appointments (
  id SERIAL PRIMARY KEY,
  customer_name TEXT,
  customer_phone TEXT,
  service_type TEXT,
  slot_id INT REFERENCES slot_templates(id),
  appointment_date DATE NOT NULL,
  slot_time TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (appointment_date, slot_time)
);

CREATE INDEX idx_slot_templates_day ON slot_templates(day_of_week);
CREATE INDEX idx_appointments_date ON appointments(appointment_date);

-- 0=Sunday ... 6=Saturday; same slots repeated for each day
INSERT INTO slot_templates (day_of_week, slot_time)
VALUES
  (0, '09:00 AM'), (0, '10:00 AM'), (0, '11:00 AM'), (0, '12:00 PM'),
  (1, '09:00 AM'), (1, '10:00 AM'), (1, '11:00 AM'), (1, '12:00 PM'),
  (2, '09:00 AM'), (2, '10:00 AM'), (2, '11:00 AM'), (2, '12:00 PM'),
  (3, '09:00 AM'), (3, '10:00 AM'), (3, '11:00 AM'), (3, '12:00 PM'),
  (4, '09:00 AM'), (4, '10:00 AM'), (4, '11:00 AM'), (4, '12:00 PM'),
  (5, '09:00 AM'), (5, '10:00 AM'), (5, '11:00 AM'), (5, '12:00 PM'),
  (6, '09:00 AM'), (6, '10:00 AM'), (6, '11:00 AM'), (6, '12:00 PM')
ON CONFLICT (day_of_week, slot_time) DO NOTHING;

-- Backward-compatible read model for Neon Studio old "time_slots" query.
CREATE VIEW time_slots AS
SELECT
  st.id,
  CURRENT_DATE AS slot_date,
  st.slot_time,
  EXISTS (
    SELECT 1
    FROM appointments a
    WHERE a.appointment_date = CURRENT_DATE
      AND a.slot_time = st.slot_time
  ) AS is_booked,
  st.created_at
FROM slot_templates st
WHERE st.is_active = TRUE;
