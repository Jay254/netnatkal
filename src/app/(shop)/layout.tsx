import { Gabarito } from "next/font/google";
import type { ReactNode } from "react";
import ShopFrame from "@/components/frames/ShopFrame";

// Round and friendly, for the customer side's headings and prices only.
const display = Gabarito({ subsets: ["latin"], weight: "variable", variable: "--font-shop" });

export default function ShopLayout({ children }: { children: ReactNode }) {
  return <div className={display.variable}><ShopFrame>{children}</ShopFrame></div>;
}
