import type { Metadata, Viewport } from "next";
import { Azeret_Mono, Inter_Tight, Schibsted_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { COMPANY } from "@shared/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: `${COMPANY}: fresh eggs`,
  description: "Fresh eggs by the tray from our farm in Chematich, near Kitale.",
  icons: { icon: "/favicon.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#12291D" };

// Downloaded at build time and served from here, so pages never wait for Google.
const text = Inter_Tight({ subsets: ["latin"], variable: "--font-sans" });
const display = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-display" });
const label = Azeret_Mono({ subsets: ["latin"], variable: "--font-label" });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${display.variable} ${label.variable}`}>
      <body>
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
