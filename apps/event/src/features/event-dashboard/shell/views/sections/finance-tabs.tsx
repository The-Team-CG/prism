"use client";

import type { FinanceTabCounts } from "@/features/finance/desk";
import { WorkspaceRouteTabs } from "./workspace-sub-tabs";

export type FinanceTabId = "todo" | "clients" | "suppliers" | "receipts" | "payment-details";

const TABS: Array<{ id: FinanceTabId; label: string; href: string }> = [
  { id: "todo", label: "To do", href: "/dashboard/finance" },
  { id: "clients", label: "Clients", href: "/dashboard/finance?part=clients" },
  { id: "suppliers", label: "Suppliers", href: "/dashboard/finance?part=suppliers" },
  { id: "receipts", label: "Receipts", href: "/dashboard/finance/receipts" },
  { id: "payment-details", label: "Payment details", href: "/dashboard/finance/payment-details" },
];

/** Finance's one row of tabs, on the desk and on the Receipts and Payment details pages alike. */
export function FinanceTabs({ active, counts }: { active: FinanceTabId; counts?: Partial<FinanceTabCounts> }) {
  return (
    <WorkspaceRouteTabs
      label="Finance"
      activeId={active}
      tabs={TABS.map((tab) => ({ ...tab, count: tab.id in (counts ?? {}) ? counts?.[tab.id as keyof FinanceTabCounts] : undefined }))}
    />
  );
}
