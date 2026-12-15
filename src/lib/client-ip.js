import "server-only";

export function getClientIp(request) {
  const isProduction = process.env.NODE_ENV === "production";

  if (!isProduction) {
    return "development-local";
  }

  if (process.env.VERCEL !== "1") {
    throw new Error(
      "IP detection is not configured for this production environment.",
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for");

  if (!forwardedFor) {
    throw new Error("Client IP address is unavailable.");
  }

  const ip = forwardedFor.split(",")[0].trim();

  // Basic IPv4 / IPv6 format validation
  const ipv4 =
    /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

  const ipv6 = /^[0-9a-fA-F:]+$/;

  if (
    ip.length > 45 ||
    (!ipv4.test(ip) && !ipv6.test(ip)) ||
    (!ip.includes(".") && !ip.includes(":"))
  ) {
    throw new Error("Invalid client IP address.");
  }

  return ip;
}
