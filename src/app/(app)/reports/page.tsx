import type { Metadata } from "next";
import { Suspense } from "react";

import { ReportsPageSkeleton } from "@/components/reports/reports-skeletons";
import { ReportsView } from "@/components/reports/reports-view";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <Suspense fallback={<ReportsPageSkeleton />}>
      <ReportsView />
    </Suspense>
  );
}
