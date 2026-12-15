import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { ROLES } from "@/constants/roles";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();

  // User is not logged in.
  if (!user) {
    redirect("/login");
  }

  // Super Admin dashboard.
  if (user.role === ROLES.SUPER_ADMIN) {
    redirect("/super-admin");
  }

  // Clinic Owner dashboard.
  if (user.role === ROLES.CLINIC_OWNER) {
    redirect("/clinic-owner");
  }

  // Receptionist dashboard.
  if (user.role === ROLES.RECEPTIONIST) {
    redirect("/receptionist");
  }

  // Unknown or unsupported role.
  redirect("/login");
}
