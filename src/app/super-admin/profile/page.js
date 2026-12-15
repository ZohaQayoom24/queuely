import { connection } from "next/server";

import { requireRole } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import SuperAdminProfileClient from "./profile-client";

export const metadata = {
  title: "My Profile",
};

export default async function SuperAdminProfilePage() {
  await connection();

  const user = await requireRole([ROLES.SUPER_ADMIN]);

  return (
    <SuperAdminProfileClient
      initialProfile={{
        id: user.id,
        name: user.name || "Super Admin",
        email: user.email || "",
      }}
    />
  );
}
