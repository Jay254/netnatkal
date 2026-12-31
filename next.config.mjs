import path from "node:path";
import { fileURLToPath } from "node:url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The dev badge would sit on top of the page.
  devIndicators: false,
  // A LAN address to open the dev server from, e.g. on a phone.
  allowedDevOrigins: ["192.168.100.91"],
  // Closing the day moved to the sales page; old links and bookmarks still work.
  // Everybody signs in at /login. A page they were on their way to (?next=) comes along by itself.
  redirects: async () => [
    { source: "/farm/close", destination: "/farm/sales", permanent: false },
    { source: "/signin", destination: "/login", permanent: false },
    { source: "/farm/login", has: [{ type: "query", key: "next" }], destination: "/login", permanent: false },
    { source: "/farm/login", destination: "/login?next=/farm", permanent: false },
  ],
  turbopack: { root: path.dirname(fileURLToPath(import.meta.url)) },
};

export default nextConfig;
