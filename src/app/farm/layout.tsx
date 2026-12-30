import type { Metadata } from "next";
import type { ReactNode } from "react";
import { COMPANY } from "@shared/brand";
import FarmFrame from "@/components/frames/FarmFrame";

export const metadata: Metadata = { title: `${COMPANY}: staff`, robots: { index: false } };

export default function FarmLayout({ children }: { children: ReactNode }) {
  return <FarmFrame>{children}</FarmFrame>;
}
