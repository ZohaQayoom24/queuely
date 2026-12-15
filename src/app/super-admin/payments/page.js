import { connection } from "next/server";

import { requireRole } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";

import { getSuperAdminPayments } from "@/services/paymentService";
import { getSuperAdminSubscriptions } from "@/lib/super-admin-dashboard";

import PaymentsClient from "./payments-client";

export const metadata = {
  title: "Payment Records",
};

export default async function SuperAdminPaymentsPage() {
  await connection();

  await requireRole([ROLES.SUPER_ADMIN]);

  const [payments, subscriptions] = await Promise.all([
    getSuperAdminPayments(),
    getSuperAdminSubscriptions(),
  ]);

  return (
    <PaymentsClient
      initialPayments={payments}
      initialSubscriptions={subscriptions}
    />
  );
}
