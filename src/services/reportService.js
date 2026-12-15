import "server-only";

import pool from "@/lib/db";

export async function getClinicReports({ clinicId, fromDate, toDate }) {
  const appointmentDateCondition = `
    clinic_id = ?
    AND deleted_at IS NULL
    AND status <> 'cancelled'
    AND created_at >= ?
    AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
  `;

  const collectionDateCondition = `
    clinic_id = ?
    AND deleted_at IS NULL
    AND status <> 'cancelled'
    AND payment_status = 'paid'
    AND paid_at >= ?
    AND paid_at < DATE_ADD(?, INTERVAL 1 DAY)
  `;

  const [
    [appointmentSummaryRows],
    [collectionSummaryRows],
    [dailyCollection],
    [servicePerformance],
    [appointments],
  ] = await Promise.all([
    // Appointment counts and pending online bookings use booking date.
    pool.execute(
      `SELECT
         COUNT(*) AS totalAppointments,

         COALESCE(SUM(status = 'completed'), 0)
           AS completedAppointments,

         COALESCE(SUM(status = 'waiting'), 0)
           AS waitingAppointments,

         COALESCE(SUM(
           booking_source = 'online'
           AND status = 'pending_confirmation'
           AND payment_status = 'pending'
         ), 0) AS pendingOnlineAppointments,

         COALESCE(SUM(
           CASE
             WHEN booking_source = 'online'
              AND status = 'pending_confirmation'
              AND payment_status = 'pending'
             THEN consultation_fee
             ELSE 0
           END
         ), 0) AS pendingOnlineAmount

       FROM tokens
       WHERE ${appointmentDateCondition}`,
      [clinicId, fromDate, toDate],
    ),

    // Actual collection uses payment date, not booking date.
    pool.execute(
      `SELECT
         COALESCE(SUM(consultation_fee), 0) AS totalCollection
       FROM tokens
       WHERE ${collectionDateCondition}`,
      [clinicId, fromDate, toDate],
    ),

    // Daily collection grouped by the date payment was received.
    pool.execute(
      `SELECT
         DATE(paid_at) AS date,
         COALESCE(SUM(consultation_fee), 0) AS collection
       FROM tokens
       WHERE ${collectionDateCondition}
       GROUP BY DATE(paid_at)
       ORDER BY DATE(paid_at) ASC`,
      [clinicId, fromDate, toDate],
    ),

    // Appointment demand uses created_at.
    // Collection uses paid_at, independently.
    pool.execute(
      `SELECT
         COALESCE(service_name_snapshot, 'General Consultation')
           AS serviceName,

         SUM(
           CASE
             WHEN created_at >= ?
              AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
             THEN 1
             ELSE 0
           END
         ) AS appointmentCount,

         SUM(
           CASE
             WHEN created_at >= ?
              AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
              AND status = 'completed'
             THEN 1
             ELSE 0
           END
         ) AS completedCount,

         SUM(
           CASE
             WHEN payment_status = 'paid'
              AND paid_at >= ?
              AND paid_at < DATE_ADD(?, INTERVAL 1 DAY)
             THEN consultation_fee
             ELSE 0
           END
         ) AS collection

       FROM tokens
       WHERE clinic_id = ?
         AND deleted_at IS NULL
         AND status <> 'cancelled'
         AND (
           (
             created_at >= ?
             AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
           )
           OR (
             payment_status = 'paid'
             AND paid_at >= ?
             AND paid_at < DATE_ADD(?, INTERVAL 1 DAY)
           )
         )
       GROUP BY service_name_snapshot
       ORDER BY appointmentCount DESC, collection DESC`,
      [
        fromDate,
        toDate,
        fromDate,
        toDate,
        fromDate,
        toDate,
        clinicId,
        fromDate,
        toDate,
        fromDate,
        toDate,
      ],
    ),

    // Appointment history and pending bookings use booking date.
    pool.execute(
      `SELECT
         id,
         token_number,
         patient_name,
         patient_phone,
         COALESCE(service_name_snapshot, 'General Consultation')
           AS serviceName,
         consultation_fee AS fee,
         status,
         booking_source,
         payment_status,
         paid_at,
         confirmed_at,
         token_date,
         created_at
       FROM tokens
       WHERE ${appointmentDateCondition}
       ORDER BY created_at DESC
       LIMIT 100`,
      [clinicId, fromDate, toDate],
    ),
  ]);

  const appointmentSummary = appointmentSummaryRows[0] || {};
  const collectionSummary = collectionSummaryRows[0] || {};

  return {
    summary: {
      totalAppointments: Number(appointmentSummary.totalAppointments || 0),
      completedAppointments: Number(
        appointmentSummary.completedAppointments || 0,
      ),
      waitingAppointments: Number(appointmentSummary.waitingAppointments || 0),
      totalCollection: Number(collectionSummary.totalCollection || 0),
      pendingOnlineAppointments: Number(
        appointmentSummary.pendingOnlineAppointments || 0,
      ),
      pendingOnlineAmount: Number(appointmentSummary.pendingOnlineAmount || 0),
    },

    dailyCollection,

    servicePerformance,

    appointments,
  };
}
