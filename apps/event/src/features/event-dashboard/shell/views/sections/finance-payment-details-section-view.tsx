"use client";

import { PaymentDetailsView } from "@/features/finance/payment-details";
import { FinanceTabs } from "./finance-tabs";

/** PMCM's payment details are company-wide, not one event's, so they are a Finance tab like Receipts. */
export function EventDashboardFinancePaymentDetailsSectionView() {
  return (
    <div className="space-y-5">
      <FinanceTabs active="payment-details" />
      <PaymentDetailsView />
    </div>
  );
}
