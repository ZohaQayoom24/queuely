import "./globals.css";
import ThemeProvider from "@/components/ThemeProvider";

export const metadata = {
  title: {
    default: "Queuely | Smart Clinic Queue Management",
    template: "%s | Queuely",
  },

  description:
    "Skip the queue, not the doctor. Manage clinic tokens, patient queues and waiting times with Queuely.",

  applicationName: "Queuely",

  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563EB",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
