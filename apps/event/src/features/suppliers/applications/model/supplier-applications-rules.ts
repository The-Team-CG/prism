import type { PrismSupplierApplication, ReviewSupplierApplicationInput } from "@prism/types";

type ApplicationCategory = Pick<PrismSupplierApplication, "categoryId" | "categoryName" | "requestedCategory" | "status">;

export function applicationServiceLabel(application: ApplicationCategory) {
  if (application.categoryName) return application.categoryName;
  if (application.requestedCategory) return `Other: ${application.requestedCategory}`;
  return "No category chosen";
}

export function needsApprovalCategory(application: ApplicationCategory) {
  return !application.categoryId && application.status !== "approved" && application.status !== "declined";
}

export function applicationReviewActions(): ReviewSupplierApplicationInput["action"][] {
  return ["request_proposal", "schedule", "approve", "decline"];
}

export function applicationActionLabel(action: ReviewSupplierApplicationInput["action"]) {
  if (action === "request_proposal") return "Request proposal";
  if (action === "approve") return "Approve supplier";
  if (action === "schedule") return "Schedule";
  return "Decline";
}
