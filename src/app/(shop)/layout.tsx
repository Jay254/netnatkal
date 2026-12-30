import type { ReactNode } from "react";
import ShopFrame from "@/components/frames/ShopFrame";

export default function ShopLayout({ children }: { children: ReactNode }) {
  return <ShopFrame>{children}</ShopFrame>;
}
