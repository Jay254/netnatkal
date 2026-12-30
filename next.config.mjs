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
  redirects: async () => [{ source: "/farm/close", destination: "/farm/sales", permanent: false }],
  turbopack: { root: path.dirname(fileURLToPath(import.meta.url)) },
};

export default nextConfig;
