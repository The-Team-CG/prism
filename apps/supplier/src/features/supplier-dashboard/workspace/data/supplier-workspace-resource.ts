import { defineResource } from "@prism/portal-query";
import type { PrismAuthenticatedSession, PrismSupplierReadinessBoard, PrismSupplierWorkflowWorkspace } from "@prism/types";
import type { SupplierWorkspace } from "../model/supplier-workspace-types";
import { supplierWorkflowRepository } from "./supplier-workflow-repository";
import { supplierWorkspaceRepository } from "./supplier-workspace-repository";

export type SupplierWorkspaceBundle = {
  workspace: SupplierWorkspace;
  readinessBoard: PrismSupplierReadinessBoard | null;
  workflows: PrismSupplierWorkflowWorkspace;
};

export const supplierWorkspaceResource = defineResource({
  name: "supplier.workspace",
  fetch: async (session: PrismAuthenticatedSession): Promise<SupplierWorkspaceBundle> => {
    const [workspace, readinessBoard, workflows] = await Promise.all([
      supplierWorkspaceRepository.fetchWorkspace(),
      supplierWorkspaceRepository.fetchReadinessBoard().catch(() => null),
      supplierWorkflowRepository.fetch(session),
    ]);
    return { workspace, readinessBoard, workflows };
  },
});
