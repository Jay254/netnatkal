import type { Metadata } from "next";
import { COMPANY } from "@shared/brand";
import { CustomerProvider, StaffProvider } from "@/context/session";
import Login from "@/views/auth/Login";

export const metadata: Metadata = { title: `${COMPANY}: sign in` };

/** Outside both sides' layouts: customers and staff share this page. */
export default function Page() {
  return <StaffProvider><CustomerProvider><Login /></CustomerProvider></StaffProvider>;
}
