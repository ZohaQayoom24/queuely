import { NextResponse } from "next/server";

import { getClinicReports } from "@/services/reportService";
import { requireClinicAccess } from "@/lib/tenant";


export const runtime = "nodejs";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
    
  if (!DATE_PATTERN.test(value || "")) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export async function GET(request) {
  try {
    const access = await requireClinicAccess();

   if (access.role !== "owner") {
     return NextResponse.json(
       { success: false, message: "Access denied." },
       { status: 403 },
     );
   }

    const { searchParams } = new URL(request.url);

    const fromDate = searchParams.get("fromDate");
    const toDate = searchParams.get("toDate");

    if (!isValidDate(fromDate) || !isValidDate(toDate)) {
      return NextResponse.json(
        { success: false, message: "Please select valid report dates." },
        { status: 400 },
      );
    }

    if (fromDate > toDate) {
      return NextResponse.json(
        { success: false, message: "Start date cannot be after end date." },
        { status: 400 },
      );
    }

    const start = new Date(`${fromDate}T00:00:00.000Z`);
    const end = new Date(`${toDate}T00:00:00.000Z`);
    const days = Math.ceil((end - start) / 86400000) + 1;

    if (days > 366) {
      return NextResponse.json(
        { success: false, message: "Maximum report range is 366 days." },
        { status: 400 },
      );
    }

    const reports = await getClinicReports({
      clinicId: access.clinicId,
      fromDate,
      toDate,
    });

    return NextResponse.json(
      { success: true, reports },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("Clinic reports API error:", error);

    const status = error.status || 500;

    return NextResponse.json(
      {
        success: false,
        message:
          status === 401 || status === 403
            ? "You are not authorized to view these reports."
            : "Unable to load reports right now.",
      },
      { status },
    );
  }
}
