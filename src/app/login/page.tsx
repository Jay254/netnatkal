import { redirect } from "next/navigation";

/** The staff sign-in used to live here. */
export default function Page() {
  redirect("/farm/login");
}
