import { describe, expect, it } from "vitest";
import { INITIAL_SUPPLIER_APPLICATION_FORM, OTHER_SUPPLIER_CATEGORY } from "./supplier-application-types";
import { applicationCategoryGroups, buildSupplierApplicationPayload, isSupplierApplicationReady, missingSupplierApplicationItems } from "./supplier-application-rules";

const COMPLETE_FORM = {
  ...INITIAL_SUPPLIER_APPLICATION_FORM,
  companyName: "Lumen Staging Co",
  contactName: "Ana Cruz",
  email: "ana@example.com",
  categoryId: "cat-lights",
  privacyConsentAccepted: true,
};

describe("service category choices", () => {
  it("groups categories under PMCM's headings in a fixed order, alphabetical inside each, with Other last, searchable by everyday words", () => {
    const groups = applicationCategoryGroups([
      { id: "cat_venues", name: "Venues", group: "travel-places" },
      { id: "cat_mobile_bar", name: "Mobile Bar", group: "food-drink" },
      { id: "cat_catering", name: "Catering", group: "food-drink" },
      { id: "cat_magic", name: "Magic Acts", group: null },
    ]);
    expect(groups.map(({ label, options }) => ({ label, options }))).toEqual([
      { label: "Food and drink", options: [{ value: "cat_catering", label: "Catering" }, { value: "cat_mobile_bar", label: "Mobile Bar" }] },
      { label: "Venues, travel and transport", options: [{ value: "cat_venues", label: "Venues" }] },
      { label: "More services", options: [{ value: "cat_magic", label: "Magic Acts" }] },
      { label: "Not listed", options: [{ value: OTHER_SUPPLIER_CATEGORY, label: "Other" }] },
    ]);
    expect(groups[0].keywords).toContain("catering");
    expect(groups[2].keywords).toEqual([]);
  });
});

describe("single-screen application readiness", () => {
  it("reports every required item still missing, in form order, from a blank form", () => {
    expect(missingSupplierApplicationItems(INITIAL_SUPPLIER_APPLICATION_FORM)).toEqual([
      "company name",
      "contact person",
      "email address",
      "service category",
      "privacy notice consent",
    ]);
    expect(isSupplierApplicationReady(INITIAL_SUPPLIER_APPLICATION_FORM)).toBe(false);
  });

  it("treats whitespace-only required text as missing and keeps optional fields out of the check", () => {
    const form = { ...COMPLETE_FORM, companyName: "   ", phone: "", pastEvents: "", portfolioUrl: "" };
    expect(missingSupplierApplicationItems(form)).toEqual(["company name"]);
    expect(isSupplierApplicationReady(form)).toBe(false);
  });

  it("is ready once company, contact, email, category and privacy consent are all present", () => {
    expect(missingSupplierApplicationItems(COMPLETE_FORM)).toEqual([]);
    expect(isSupplierApplicationReady(COMPLETE_FORM)).toBe(true);
  });

  it("asks for the applicant's own category when they pick Other, and sends it instead of a category id", () => {
    const other = { ...COMPLETE_FORM, categoryId: "other", requestedCategory: "  " };
    expect(missingSupplierApplicationItems(other)).toEqual(["your service category"]);

    const typed = { ...other, requestedCategory: " Ice sculptures " };
    expect(isSupplierApplicationReady(typed)).toBe(true);
    expect(buildSupplierApplicationPayload(typed)).toMatchObject({ categoryId: undefined, requestedCategory: "Ice sculptures" });
    expect(buildSupplierApplicationPayload(COMPLETE_FORM)).toMatchObject({ categoryId: "cat-lights", requestedCategory: undefined });
  });

  it("requires privacy consent even when every other field is complete", () => {
    expect(isSupplierApplicationReady({ ...COMPLETE_FORM, privacyConsentAccepted: false })).toBe(false);
  });
});
