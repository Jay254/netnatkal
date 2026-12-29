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
  turbopack: { root: path.dirname(fileURLToPath(import.meta.url)) },
};

export default nextConfig;
