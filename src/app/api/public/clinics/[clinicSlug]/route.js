import { NextResponse } from "next/server";
import { getPublicClinicBySlug } from "@/services/publicClinicService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { clinicSlug } = await params;

    if (
      typeof clinicSlug !== "string" ||
      !clinicSlug.trim() ||
      clinicSlug.length > 150
    ) {
      return NextResponse.json(
        { success: false, message: "Clinic not found." },
        { status: 404 },
      );
    }

    const data = await getPublicClinicBySlug(clinicSlug);

    if (!data) {
      return NextResponse.json(
        { success: false, message: "Clinic not found." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { success: true, data },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Public clinic API error:", error.message);

    return NextResponse.json(
      { success: false, message: "Unable to load clinic information." },
      { status: 500 },
    );
  }
}
