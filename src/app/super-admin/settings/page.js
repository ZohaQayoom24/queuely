import { connection } from "next/server";
import { requireRole } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import SettingsClient from "./settings-client";

export const metadata = {
  title: "Platform Settings",
};

export default async function SettingsPage() {
  await connection();

  await requireRole([ROLES.SUPER_ADMIN]);

  return <SettingsClient />;
}
