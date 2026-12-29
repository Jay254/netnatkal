import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Natnate Limited: fresh eggs",
  description: "Fresh eggs by the crate from our farm in Chematich, near Kitale.",
  icons: "/favicon.svg",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#12291D" };

// Downloaded at build time and served from here, so pages never wait for Google.
const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
