import type { Metadata } from "next";

import { BulkTransactionsView } from "@/components/transactions/bulk-transactions-view";

export const metadata: Metadata = { title: "Add multiple transactions" };

export default function BulkTransactionsPage() {
  return <BulkTransactionsView />;
}
