import type { ReactNode } from "react";
import HenScene from "@/views/auth/HenScene";
import { ShopCard } from "./ui";

/** A form with the hen sitting on top of it. She looks away while a PIN is typed. */
export default function HenCard({ eyesShut, children }: { eyesShut: boolean; children: ReactNode }) {
  return (
    <div className="relative pt-[118px] [&>.hen]:absolute [&>.hen]:right-[18px] [&>.hen]:top-0 [&>.hen]:w-[146px]">
      <HenScene eyesShut={eyesShut} />
      <ShopCard>{children}</ShopCard>
    </div>
  );
}
