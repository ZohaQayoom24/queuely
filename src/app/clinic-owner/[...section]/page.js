import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";

import { requireRole } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";

export const metadata = {
  title: "Clinic Workspace",
};

const sections = {
  appointments: {
    title: "Appointments",
    description:
      "Register patients, select services and generate appointment tokens.",
    icon: "▣",
  },
  "live-queue": {
    title: "Live Queue",
    description:
      "Monitor waiting patients, manage token status and call the next patient.",
    icon: "◷",
  },
  services: {
    title: "Services Management",
    description: "Manage the services available at your clinic.",
    icon: "✚",
  },
  reports: {
    title: "Reports & Analytics",
    description: "Review appointment activity and clinic performance.",
    icon: "▥",
  },
  settings: {
    title: "Clinic Settings",
    description:
      "Manage clinic information, opening hours and queue preferences.",
    icon: "⚙",
  },
};

export default async function ClinicOwnerSectionPage({ params }) {
  await connection();

  await requireRole([ROLES.CLINIC_OWNER]);

  const resolvedParams = await params;
  const sectionKey = resolvedParams.section?.join("/");

  const section = sections[sectionKey];

  if (!section) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[26px] border border-blue-100 bg-gradient-to-br from-white via-blue-50 to-sky-50 p-6 shadow-[0_10px_30px_rgba(35,75,140,0.05)] sm:p-8">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-200 bg-white text-2xl text-blue-600 shadow-sm">
          {section.icon}
        </div>

        <h2 className="mt-5 text-2xl font-extrabold text-[#172b4d]">
          {section.title}
        </h2>

        <p className="mt-2 max-w-xl text-sm leading-7 text-slate-600">
          {section.description}
        </p>
      </section>

      <section className="rounded-[24px] border border-white bg-white p-6 shadow-[0_8px_30px_rgba(35,75,140,0.05)]">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-lg text-blue-600">
            ◈
          </div>

          <div>
            <h3 className="font-bold text-[#172b4d]">
              Module implementation pending
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              This section will be implemented in its own development batch. Its
              backend, validation, permissions and database operations will be
              connected before it becomes functional.
            </p>
          </div>
        </div>

        <Link
          href="/clinic-owner"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-600 transition hover:bg-blue-100"
        >
          <span>←</span>
          Back to Overview
        </Link>
      </section>
    </div>
  );
}
