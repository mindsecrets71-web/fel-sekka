import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import TrackingManager from "./tracking-manager";

export default async function AdminTrackingPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  return <TrackingManager />;
}
