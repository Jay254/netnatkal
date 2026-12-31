import type { Metadata } from "next";
import { COMPANY } from "@shared/brand";
import { CustomerProvider } from "@/context/session";
import SignUp from "@/views/auth/SignUp";

export const metadata: Metadata = { title: `${COMPANY}: make an account` };

export default function Page() {
  return <CustomerProvider><SignUp /></CustomerProvider>;
}
