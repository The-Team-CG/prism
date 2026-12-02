"use client";

import { useResource } from "@prism/portal-query";
import { financePaymentDetails } from "../data/payment-details-repository";

export function usePaymentDetailsReady(): boolean | null {
  const details = useResource(financePaymentDetails, "pmcm");
  return details.data ? details.data.methods.some((method) => method.enabled) : null;
}
