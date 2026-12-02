import { defineResource } from "@prism/portal-query";
import { pmcmSupplierWorkflowRepository } from "./pmcm-supplier-workflow-repository";

export const pmcmSupplierWorkflows = defineResource({
  name: "suppliers.pmcm-workflows",
  staleMs: 10_000,
  fetch: (eventId: string) => pmcmSupplierWorkflowRepository.load(eventId),
});

export const pmcmSupplierScheduleWindows = defineResource({
  name: "suppliers.pmcm-schedule-windows",
  staleMs: 10_000,
  fetch: (eventId: string) => pmcmSupplierWorkflowRepository.listSchedules(eventId),
});
