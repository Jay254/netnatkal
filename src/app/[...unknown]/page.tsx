"use client";
import { Navigate } from "@/lib/router";

/** Any other address goes home (AppFrame sends signed-out visitors to /login). */
export default function Page() {
  return <Navigate to="/" replace />;
}
