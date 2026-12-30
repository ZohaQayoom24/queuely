
import "server-only";

import pool from "@/lib/db";

const DEFAULT_TIMEZONE = "Asia/Karachi";

export class SchedulingInputError extends Error {
  constructor(message) {
    super(message);
    this.name = "SchedulingInputError";
  }
}

function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T12:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function isValidTimezone(timezone) {
  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
    });

    return true;
  } catch {
    return false;
  }
}

function getZonedDateParts(timezone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  return Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
}

function getLocalDateAndTime(timezone) {
  const parts = getZonedDateParts(timezone);

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function getDayNumber(dateString) {
  const date = new Date(`${dateString}T12:00:00.000Z`);
  const jsDay = date.getUTCDay();

  // Database convention:
  // Monday = 1, Tuesday = 2, ... Sunday = 7.
  return jsDay === 0 ? 7 : jsDay;
}

function timeToMinutes(value) {
  if (typeof value !== "string") {
    return null;
  }

  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(
    value.slice(0, 5),
  );

  if (!match) {
    return null;
  }

  return Number(match[1]) * 60 + Number(match[2]);
}

function minutesToTime(value) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;

  return (
    `${String(hours).padStart(2, "0")}:` +
    `${String(minutes).padStart(2, "0")}`
  );
}

function hasOverlap(start, end, occupiedSlots) {
  return occupiedSlots.some(
    (occupied) =>
      start < occupied.end &&
      end > occupied.start,
  );
}

function createClosedDayResponse({
  date,
  timezone,
  durationMinutes,
}) {
  return {
    date,
    timezone,
    isWorkingDay: false,
    openingTime: null,
    closingTime: null,
    slotDurationMinutes: durationMinutes,
    totalSlots: 0,
    availableCount: 0,
    availableSlots: [],
  };
}

/**
 * Returns available appointment slots for a clinic and date.
 *
 * Slot duration comes from clinic_settings.avg_time_per_patient.
 * Existing reservations retain their saved slot_duration_minutes.
 */
export async function getPublicClinicAvailability({
  clinicSlug,
  date,
}) {
  if (
    typeof clinicSlug !== "string" ||
    !clinicSlug.trim() ||
    clinicSlug.length > 150
  ) {
    return null;
  }

  if (!isValidDateString(date)) {
    throw new SchedulingInputError(
      "Please select a valid appointment date.",
    );
  }

  const [clinicRows] = await pool.execute(
    `SELECT
       c.id,
       c.slug,
       s.avg_time_per_patient,
       s.timezone
     FROM clinics c
     INNER JOIN clinic_settings s
       ON s.clinic_id = c.id
     WHERE c.slug = ?
       AND c.is_active = 1
       AND c.archived_at IS NULL
     LIMIT 1`,
    [clinicSlug.trim()],
  );

  if (!clinicRows.length) {
    return null;
  }

  const clinic = clinicRows[0];

  const timezone = isValidTimezone(clinic.timezone)
    ? clinic.timezone
    : DEFAULT_TIMEZONE;

  const durationMinutes = Number(
    clinic.avg_time_per_patient,
  );

  if (
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1 ||
    durationMinutes > 240
  ) {
    throw new Error(
      "Clinic consultation duration is not configured correctly.",
    );
  }

  const localNow = getLocalDateAndTime(timezone);

  if (date < localNow.date) {
    throw new SchedulingInputError(
      "Past dates cannot be selected for appointments.",
    );
  }

  const dayNumber = getDayNumber(date);

  const [hourRows] = await pool.execute(
    `SELECT
       TIME_FORMAT(opening_time, '%H:%i') AS opening_time,
       TIME_FORMAT(closing_time, '%H:%i') AS closing_time,
       is_working_day
     FROM clinic_business_hours
     WHERE clinic_id = ?
       AND day_of_week = ?
     LIMIT 1`,
    [clinic.id, dayNumber],
  );

  if (
    !hourRows.length ||
    !Boolean(hourRows[0].is_working_day)
  ) {
    return createClosedDayResponse({
      date,
      timezone,
      durationMinutes,
    });
  }

  const openingTime = hourRows[0].opening_time;
  const closingTime = hourRows[0].closing_time;

  const openingMinutes = timeToMinutes(openingTime);
  const closingMinutes = timeToMinutes(closingTime);

  if (
    openingMinutes === null ||
    closingMinutes === null ||
    openingMinutes >= closingMinutes
  ) {
    throw new Error(
      "Clinic working hours are configured incorrectly.",
    );
  }

  /*
   * Fetch every existing appointment that still occupies
   * a reservation.
   *
   * Cancelled and deleted appointments do not occupy slots.
   * No-show appointments remain reserved, as required.
   */
   const [bookingRows] = await pool.execute(
    `SELECT
       TIME_FORMAT(consultation_time, '%H:%i') AS consultation_time,
       COALESCE(
         slot_duration_minutes,
         ?
       ) AS duration_minutes
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?
       AND deleted_at IS NULL
       AND status <> 'cancelled'
       AND consultation_time IS NOT NULL`,
    [
      durationMinutes,
      clinic.id,
      date,
    ],
  );

  const [tokenNumberRows] = await pool.execute(
    `SELECT token_number
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?`,
    [clinic.id, date],
  );

  const usedTokenNumbers = new Set(
    tokenNumberRows.map((row) => Number(row.token_number)),
  );

  const occupiedSlots = [];

  for (const booking of bookingRows) {
    const start = timeToMinutes(
      booking.consultation_time,
    );

    const duration = Number(booking.duration_minutes);

    if (
      start === null ||
      !Number.isInteger(duration) ||
      duration < 1
    ) {
      continue;
    }

    occupiedSlots.push({
      start,
      end: start + duration,
    });
  }

   const allSlots = [];

  let tokenNumber = 1;

  for (
    let start = openingMinutes;
    start + durationMinutes <= closingMinutes;
    start += durationMinutes
  ) {
    allSlots.push({
      start,
      end: start + durationMinutes,
      tokenNumber,
    });

    tokenNumber += 1;
  }

    const availableSlots = allSlots
    .filter((slot) => {
      if (
        date === localNow.date &&
        slot.start <= localNow.minutes
      ) {
        return false;
      }

      // A previously allocated token number is never reused.
      if (usedTokenNumbers.has(slot.tokenNumber)) {
        return false;
      }

      return !hasOverlap(
        slot.start,
        slot.end,
        occupiedSlots,
      );
    })
    .map((slot) => ({
      time: minutesToTime(slot.start),
      endTime: minutesToTime(slot.end),
      tokenNumber: slot.tokenNumber,
    }));
}