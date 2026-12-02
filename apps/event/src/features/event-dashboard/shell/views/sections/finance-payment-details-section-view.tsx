"use client";

import { PaymentDetailsView } from "@/features/finance/payment-details";
import { FinanceTabs } from "./finance-tabs";

export function EventDashboardFinancePaymentDetailsSectionView() {
  return (
    <div className="space-y-5">
      <FinanceTabs active="payment-details" />
      <PaymentDetailsView />
    </div>
  );
}
