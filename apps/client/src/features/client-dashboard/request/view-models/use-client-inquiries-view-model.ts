"use client";

import { useResource } from "@prism/portal-query";
import { clientOwnInquiriesResource } from "../data/client-inquiries-resource";
import { clientInquiryStatus } from "../model/client-inquiry-status";

export function useClientInquiriesViewModel() {
  const list = useResource(clientOwnInquiriesResource, undefined);
  const inquiries = list.status === "ready" ? list.data : [];
  return {
    rows: inquiries.map((inquiry) => ({ inquiry, status: clientInquiryStatus(inquiry) })),
    loading: list.status === "pending",
    loadError: list.status === "error" ? list.error.message || "Unable to load your requests." : null,
  };
}
