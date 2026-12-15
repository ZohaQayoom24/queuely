import { getCurrentUser } from "@/lib/auth";
import AppointmentsClient from "@/components/clinic-owner/AppointmentsClient";

export default async function AppointmentsPage() {
  const user = await getCurrentUser();

  return <AppointmentsClient role={user?.role} />;
}
