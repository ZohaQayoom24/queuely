import { connection } from "next/server";
import { getSuperAdminPlans } from "@/lib/super-admin-dashboard";
import PlansClient from "./plans-client";

export const metadata = {
  title: "Plans & Pricing",
};

export default async function SuperAdminPlansPage() {
  await connection();

  const plans = await getSuperAdminPlans();

  return <PlansClient initialPlans={plans} />;
}
