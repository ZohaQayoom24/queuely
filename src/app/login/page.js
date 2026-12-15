import Image from "next/image";
import AuthTransition from "@/components/auth/AuthTransition";
import { connection } from "next/server";
import { getPlatformSettings } from "@/services/platformSettingsService";

export const metadata = {
  title: "Login | Queuely",
  description: "Secure login portal for Queuely.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function LoginPage() {
  await connection();

  const settings = await getPlatformSettings();
  const platformName = settings.platform_name?.trim() || "Queuely";

  return (
    <main className="auth-page">
      <div className="auth-background-glow" />

      <div className="auth-brand">
        <Image
          src="/brand/Queuely-logo.png"
          alt={platformName}
          width={190}
          height={65}
          priority
          className="auth-brand-logo"
        />
      </div>

      <AuthTransition initialView="login" />

      <footer className="auth-copyright">
        © {new Date().getFullYear()} {platformName}. All rights reserved.
      </footer>
    </main>
  );
}
