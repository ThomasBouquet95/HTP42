import { redirect } from "next/navigation";

// /partner opens on its first part.
export default function PartnerIndex() {
  redirect("/partner/network");
}
