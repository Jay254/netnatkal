import { redirect } from "next/navigation";

/** Any other staff address goes to the staff home page. */
export default function Page() {
  redirect("/farm");
}
