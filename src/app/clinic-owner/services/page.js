import { requireRole } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import ServicesManagement from "@/components/clinic-owner/ServicesManagement";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Services Management",
};

export default async function ClinicOwnerServicesPage() {
  await requireRole([ROLES.CLINIC_OWNER]);

  return <ServicesManagement />;
}
