import { AddTransactionFab } from "@/components/dashboard/add-transaction-fab";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { DashboardProvider } from "@/components/dashboard/dashboard-provider";
import { MonthlyActivitySection } from "@/components/dashboard/monthly-activity-section";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { SummarySection } from "@/components/dashboard/summary-section";

export default function DashboardPage() {
  return (
    <DashboardProvider>
      <div className="space-y-6">
        <DashboardHeader />
        <SummarySection />
        <MonthlyActivitySection />
        <RecentTransactions />
      </div>
      <AddTransactionFab />
    </DashboardProvider>
  );
}
