import { redirect } from "next/navigation";

/** Any other address goes to the customer page. */
export default function Page() {
  redirect("/");
}
