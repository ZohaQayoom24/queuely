import "server-only";

const DEFAULT_TIMEZONE = "Asia/Karachi";

function getDayNumber(dateString) {
  const date = new Date(`${dateString}T12:00:00.000Z`);
  const day = date.getUTCDay();
  return day === 0 ? 7 : day;
}

function timeToMinutes(value) {
  if (typeof value !== "string") return null;

  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(
    value.slice(0, 5),
  );

  if (!match) return null;

  return Number(match[1]) * 60 + Number(match[2]);
}

function getLocalDateAndMinutes(timezone) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    minutes: Number(values.hour) * 60 + Number(values.minute),
  };
}

function validTimezone(value) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * All booking channels must lock this row before checking
 * availability or allocating a token number.
 */
export async function lockDailySequence(
  connection,
  clinicId,
  date,
) {
  await connection.execute(
    `INSERT INTO daily_sequences (
       clinic_id,
       token_date,
       last_token_number,
       online_tokens_issued
     )
     VALUES (?, ?, 0, 0)
     ON DUPLICATE KEY UPDATE clinic_id = VALUES(clinic_id)`,
    [clinicId, date],
  );

  const [rows] = await connection.execute(
    `SELECT last_token_number, online_tokens_issued
     FROM daily_sequences
     WHERE clinic_id = ?
       AND token_date = ?
     FOR UPDATE`,
    [clinicId, date],
  );

  if (!rows.length) {
    throw new Error("Unable to lock the daily booking sequence.");
  }

  return rows[0];
}

/**
 * Validates the requested appointment against the clinic's
 * working hours, current consultation duration and all
 * previously allocated token numbers.
 *
 * Token number = slot position from opening time.
 * Existing token numbers are never reused, including deleted
 * or cancelled records.
 */
export async function validateBookingSlot({
  connection,
  clinicId,
  date,
  time,
  excludeAppointmentId = null,
}) {
  const [settingsRows] = await connection.execute(
    `SELECT avg_time_per_patient, timezone
     FROM clinic_settings
     WHERE clinic_id = ?
     LIMIT 1`,
    [clinicId],
  );

  if (!settingsRows.length) {
    return {
      ok: false,
      status: 404,
      message: "Clinic scheduling settings were not found.",
    };
  }

  const settings = settingsRows[0];
  const duration = Number(settings.avg_time_per_patient);

  if (
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 240
  ) {
    throw new Error("Clinic consultation duration is invalid.");
  }

  const timezone = validTimezone(settings.timezone)
    ? settings.timezone
    : DEFAULT_TIMEZONE;

  const localNow = getLocalDateAndMinutes(timezone);

  if (date < localNow.date) {
    return {
      ok: false,
      status: 400,
      message: "Past dates cannot be selected for appointments.",
    };
  }

  const [hourRows] = await connection.execute(
    `SELECT
       TIME_FORMAT(opening_time, '%H:%i') AS opening_time,
       TIME_FORMAT(closing_time, '%H:%i') AS closing_time,
       is_working_day
     FROM clinic_business_hours
     WHERE clinic_id = ?
       AND day_of_week = ?
     LIMIT 1`,
    [clinicId, getDayNumber(date)],
  );

  if (!hourRows.length || !Boolean(hourRows[0].is_working_day)) {
    return {
      ok: false,
      status: 409,
      message: "The clinic is closed on the selected date.",
    };
  }

  const opening = timeToMinutes(hourRows[0].opening_time);
  const closing = timeToMinutes(hourRows[0].closing_time);
  const requested = timeToMinutes(time);

  if (
    opening === null ||
    closing === null ||
    opening >= closing
  ) {
    throw new Error("Clinic working hours are configured incorrectly.");
  }

  if (requested === null) {
    return {
      ok: false,
      status: 400,
      message: "Invalid appointment time.",
    };
  }

  if (
    requested < opening ||
    requested + duration > closing ||
    (requested - opening) % duration !== 0
  ) {
    return {
      ok: false,
      status: 409,
      message: "Please select one of the available appointment slots.",
    };
  }

  if (
    date === localNow.date &&
    requested <= localNow.minutes
  ) {
    return {
      ok: false,
      status: 409,
      message: "This appointment time has already passed.",
    };
  }

  const tokenNumber = Math.floor(
    (requested - opening) / duration,
  ) + 1;

  /*
   * Read all historical token numbers, including cancelled
   * and soft-deleted records. A token number is never reused.
   *
   * For slot occupancy, cancelled/deleted records are ignored.
   * No Show records remain occupied.
   */
  const [bookingRows] = await connection.execute(
    `SELECT
       id,
       token_number,
       TIME_FORMAT(consultation_time, '%H:%i') AS consultation_time,
       COALESCE(slot_duration_minutes, ?) AS slot_duration_minutes,
       status,
       deleted_at
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?
       AND consultation_time IS NOT NULL
     ${excludeAppointmentId ? "AND id <> ?" : ""}
     FOR UPDATE`,
    excludeAppointmentId
      ? [duration, clinicId, date, excludeAppointmentId]
      : [duration, clinicId, date],
  );

  for (const booking of bookingRows) {
    if (Number(booking.token_number) === tokenNumber) {
      return {
        ok: false,
        status: 409,
        code: "TOKEN_SLOT_ALREADY_USED",
        message: "This token slot has already been allocated. Please select another available time.",
      };
    }
  }

  const requestedEnd = requested + duration;

  for (const booking of bookingRows) {
    if (
      booking.deleted_at ||
      booking.status === "cancelled"
    ) {
      continue;
    }

    const occupiedStart = timeToMinutes(
      booking.consultation_time,
    );

    const occupiedDuration = Number(
      booking.slot_duration_minutes,
    );

    if (
      occupiedStart === null ||
      !Number.isInteger(occupiedDuration) ||
      occupiedDuration < 1
    ) {
      continue;
    }

    const occupiedEnd = occupiedStart + occupiedDuration;

    if (
      requested < occupiedEnd &&
      requestedEnd > occupiedStart
    ) {
      return {
        ok: false,
        status: 409,
        code: "TIME_CONFLICT",
        message: "This appointment time has already been booked. Please select another available slot.",
      };
    }
  }

  return {
    ok: true,
    tokenNumber,
    durationMinutes: duration,
    timezone,
  };
}