"use client";
import GuestRoute from "@/components/GuestRoute";
import Login from "@/views/Login";

export default function Page() {
  return (
    <GuestRoute>
      <Login />
    </GuestRoute>
  );
}
