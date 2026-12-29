import type { Metadata } from "next";
import type { ReactNode } from "react";
import FarmFrame from "@/components/frames/FarmFrame";

export const metadata: Metadata = { title: "Natnate farm", robots: { index: false } };

export default function FarmLayout({ children }: { children: ReactNode }) {
  return <FarmFrame>{children}</FarmFrame>;
}
