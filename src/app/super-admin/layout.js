import { redirect } from "next/navigation";

import { requireRole, AuthorizationError } from "@/lib/authorization";

import { ROLES } from "@/constants/roles";
import SuperAdminShell from "@/components/super-admin/SuperAdminShell";

export const dynamic = "force-dynamic";

export default async function SuperAdminLayout({ children }) {
  let user;

  try {
    user = await requireRole([ROLES.SUPER_ADMIN]);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      if (error.status === 401) {
        redirect("/login");
      }

      if (error.status === 403) {
        redirect("/");
      }
    }

    throw error;
  }

  return <SuperAdminShell user={user}>{children}</SuperAdminShell>;
}
