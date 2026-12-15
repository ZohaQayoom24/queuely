import "server-only";

import pool from "@/lib/db";

export async function updateClinicDetails({
  clinicId,
  clinicName,
  doctorName,
  phone,
  clinicEmail,
  address,
}) {
  const [result] = await pool.execute(
    `
      UPDATE clinics
      SET
        clinic_name = ?,
        doctor_name = ?,
        phone = ?,
        email = ?,
        address = ?
      WHERE id = ?
    `,
    [
      clinicName,
      doctorName,
      phone,
      clinicEmail || null,
      address || null,
      clinicId,
    ],
  );

  if (result.affectedRows === 0) {
    const [rows] = await pool.execute(
      "SELECT id FROM clinics WHERE id = ? LIMIT 1",
      [clinicId],
    );

    if (rows.length === 0) {
      return {
        success: false,
        message: "Clinic not found.",
        status: 404,
      };
    }
  }

  return {
    success: true,
    message: "Clinic details updated successfully.",
  };
}
