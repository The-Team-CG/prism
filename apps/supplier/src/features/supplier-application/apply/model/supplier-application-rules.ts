import { SUPPLIER_CATEGORY_GROUP_LABELS, SUPPLIER_CATEGORY_GROUP_SEARCH_WORDS, supplierCategoryGroupSchema, type CreateSupplierApplicationInput, type PrismPublicSupplierCategory } from "@prism/types";
import { OTHER_SUPPLIER_CATEGORY, type SupplierApplicationForm } from "./supplier-application-types";
import { errorText } from "@prism/ui/error-text";

export type CategoryChoiceGroup = { label: string; keywords: string[]; options: { value: string; label: string }[] };

export function applicationCategoryGroups(categories: PrismPublicSupplierCategory[]): CategoryChoiceGroup[] {
  const listed = [...supplierCategoryGroupSchema.options, null].map((group) => ({
    label: group ? SUPPLIER_CATEGORY_GROUP_LABELS[group] : "More services",
    keywords: group ? SUPPLIER_CATEGORY_GROUP_SEARCH_WORDS[group] : [],
    options: categories
      .filter((category) => category.group === group)
      .sort((left, right) => left.name.localeCompare(right.name))
      .map((category) => ({ value: category.id, label: category.name })),
  }));
  return [
    ...listed.filter((group) => group.options.length > 0),
    { label: "Not listed", keywords: ["something else", "not here"], options: [{ value: OTHER_SUPPLIER_CATEGORY, label: "Other" }] },
  ];
}

function choseOtherCategory(form: SupplierApplicationForm) {
  return form.categoryId === OTHER_SUPPLIER_CATEGORY;
}

function applicationCategory(form: SupplierApplicationForm): Pick<CreateSupplierApplicationInput, "categoryId" | "requestedCategory"> {
  if (choseOtherCategory(form)) return { categoryId: undefined, requestedCategory: form.requestedCategory.trim() };
  return { categoryId: form.categoryId || undefined, requestedCategory: undefined };
}

export function missingSupplierApplicationItems(form: SupplierApplicationForm): string[] {
  const missing: string[] = [];
  if (!form.companyName.trim()) missing.push("company name");
  if (!form.contactName.trim()) missing.push("contact person");
  if (!form.email.trim()) missing.push("email address");
  if (!form.categoryId) missing.push("service category");
  if (choseOtherCategory(form) && !form.requestedCategory.trim()) missing.push("your service category");
  if (!form.privacyConsentAccepted) missing.push("privacy notice consent");
  return missing;
}

export function isSupplierApplicationReady(form: SupplierApplicationForm): boolean {
  return missingSupplierApplicationItems(form).length === 0;
}

export function buildSupplierApplicationPayload(form: SupplierApplicationForm): CreateSupplierApplicationInput {
  if (!form.privacyConsentAccepted) {
    throw new Error("Privacy consent is required before submitting an application");
  }
  return {
    companyName: form.companyName.trim(),
    contactName: form.contactName.trim(),
    email: form.email.trim(),
    phone: form.phone.trim() || undefined,
    ...applicationCategory(form),
    pastEvents: form.pastEvents.trim() || undefined,
    serviceInclusions: form.serviceInclusions.trim() || undefined,
    priceRange: form.priceRange || undefined,
    certifications: form.certifications.trim() || undefined,
    portfolioUrl: form.portfolioUrl.trim() || undefined,
    additionalNotes: form.additionalNotes.trim() || undefined,
    privacyConsentAccepted: true,
    privacyNoticeVersion: form.privacyNoticeVersion,
  };
}

export function mapSupplierApplicationSubmitError(error: unknown, fallback = "Unable to submit application"): string {
  return errorText(error, fallback);
}

export function buildSupplierApplicationReference(now: Date = new Date(), random = Math.random()): string {
  const year = now.getFullYear();
  const suffix = Math.floor(1000 + random * 9000);
  return `SAP-${year}-${suffix}`;
}
