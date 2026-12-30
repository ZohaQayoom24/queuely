
import "server-only";

import pool from "@/lib/db";

export async function getPublicClinicBySlug(slug) {
  if (typeof slug !== "string" || !slug.trim()) {
    return null;
  }

  const [clinicRows] = await pool.execute(
    `SELECT
       c.id,
       c.slug,
       c.clinic_name,
       c.doctor_name,
       c.phone,
       c.email,
       c.address,
       s.avg_time_per_patient,
       s.online_token_enabled,
       s.walkin_token_enabled,
       s.is_open,
       s.queue_paused,
       s.delay_minutes,
       s.timezone,
       s.show_queuely_branding
     FROM clinics c
     INNER JOIN clinic_settings s
       ON s.clinic_id = c.id
     WHERE c.slug = ?
       AND c.is_active = 1
       AND c.archived_at IS NULL
     LIMIT 1`,
    [slug.trim()],
  );

  if (!clinicRows.length) {
    return null;
  }

  const clinic = clinicRows[0];
  const clinicId = clinic.id;

  const [hours] = await pool.execute(
    `SELECT
       day_of_week,
       TIME_FORMAT(opening_time, '%H:%i') AS opening_time,
       TIME_FORMAT(closing_time, '%H:%i') AS closing_time,
       is_working_day
     FROM clinic_business_hours
     WHERE clinic_id = ?
     ORDER BY day_of_week ASC`,
    [clinicId],
  );

  const [services] = await pool.execute(
    `SELECT
       id,
       name,
       description,
       consultation_fee,
       duration_minutes
     FROM services
     WHERE clinic_id = ?
       AND is_active = 1
     ORDER BY name ASC`,
    [clinicId],
  );

  const slotDurationMinutes = Number(
    clinic.avg_time_per_patient,
  );

  return {
    clinic: {
      id: clinic.id,
      slug: clinic.slug,
      name: clinic.clinic_name,
      doctorName: clinic.doctor_name,
      phone: clinic.phone,
      email: clinic.email,
      address: clinic.address,
    },

    queue: {
      averageTime: slotDurationMinutes,
      slotDurationMinutes,
      onlineEnabled: Boolean(clinic.online_token_enabled),
      walkinEnabled: Boolean(clinic.walkin_token_enabled),
      isOpen: Boolean(clinic.is_open),
      isPaused: Boolean(clinic.queue_paused),
      delayMinutes: Number(clinic.delay_minutes),
      timezone: clinic.timezone,
    },

    branding: Boolean(clinic.show_queuely_branding),

    hours: hours.map((day) => ({
      dayNumber: Number(day.day_of_week),
      open: day.opening_time,
      close: day.closing_time,
      enabled: Boolean(day.is_working_day),
    })),

    services: services.map((service) => ({
      id: service.id,
      name: service.name,
      description: service.description,
      consultationFee: Number(service.consultation_fee),
      durationMinutes: Number(service.duration_minutes),
    })),
  };
}