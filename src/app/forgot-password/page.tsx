"use client";
import GuestRoute from "@/components/GuestRoute";
import ForgotPassword from "@/views/ForgotPassword";

export default function Page() {
  return (
    <GuestRoute>
      <ForgotPassword />
    </GuestRoute>
  );
}
