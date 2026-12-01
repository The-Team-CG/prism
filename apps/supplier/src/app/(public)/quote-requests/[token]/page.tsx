import { redirect } from "next/navigation";

/** Quote requests are answered in the supplier portal; a link from an older email opens the requests there. */
export default function SupplierQuoteLinkPage() {
  redirect("/dashboard/requests");
}
