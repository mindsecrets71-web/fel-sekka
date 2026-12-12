import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getAdminAnalytics } from "@/lib/admin-analytics";
import AnalyticsDashboard from "./analytics-dashboard";

export default async function AdminAnalyticsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  const analytics = await getAdminAnalytics();
  return <AnalyticsDashboard analytics={analytics} />;
}
