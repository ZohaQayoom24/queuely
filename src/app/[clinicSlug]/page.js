import { notFound } from "next/navigation";
import { getPublicClinicBySlug } from "@/services/publicClinicService";
import PublicClinicPage from "@/components/public-clinic/PublicClinicPage";

export const dynamic = "force-dynamic";

export default async function ClinicPublicPage({ params }) {
  const { clinicSlug } = await params;

  const clinic = await getPublicClinicBySlug(clinicSlug);

  if (!clinic) {
    notFound();
  }

  
return (
  <PublicClinicPage
    clinic={{
      ...clinic.clinic,
      queue: clinic.queue,
      branding: clinic.branding,
      hours: clinic.hours,
      services: clinic.services,
    }}
  />
);

}
