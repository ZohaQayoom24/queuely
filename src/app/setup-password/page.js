import SetupPasswordForm from "./SetupPasswordForm";
import { getPlatformSettings } from "@/services/platformSettingsService";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const settings = await getPlatformSettings();
  const platformName = settings.platform_name?.trim() || "Queuely";

  return {
    title: `Set Up Your Password | ${platformName}`,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function SetupPasswordPage() {
  const settings = await getPlatformSettings();
  const platformName = settings.platform_name?.trim() || "Queuely";

  return <SetupPasswordForm platformName={platformName} />;
}
