"use client";

import { useEffect, useMemo, useState } from "react";
import { supplierApplicationRepository } from "../data/supplier-application-repository";
import {
  applicationCategoryGroups,
  isSupplierApplicationReady,
  mapSupplierApplicationSubmitError,
  missingSupplierApplicationItems,
} from "../model/supplier-application-rules";
import {
  INITIAL_SUPPLIER_APPLICATION_FORM,
  type SupplierApplicationForm,
  type SupplierApplicationSubmitStatus,
} from "../model/supplier-application-types";
import { submitSupplierApplication } from "../use-cases/submit-supplier-application";
import { errorText } from "@prism/ui/error-text";
import type { PrismPublicSupplierCategory } from "@prism/types";

export function useSupplierApplicationViewModel() {
  const [form, setForm] = useState<SupplierApplicationForm>(INITIAL_SUPPLIER_APPLICATION_FORM);
  const [status, setStatus] = useState<SupplierApplicationSubmitStatus>("idle");
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<PrismPublicSupplierCategory[]>([]);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  useEffect(() => {
    supplierApplicationRepository
      .listCategories()
      .then((cats) => {
        setCategories(cats);
        setCategoriesError(cats.length === 0 ? "No service categories available" : null);
      })
      .catch((err: unknown) => {
        setCategoriesError(errorText(err, "Unable to load service categories"));
      })
      .finally(() => setCategoriesLoading(false));
  }, []);

  const submitted = status === "submitted";
  const busy = status === "loading";

  function update<K extends keyof SupplierApplicationForm>(key: K, value: SupplierApplicationForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const canSubmit = isSupplierApplicationReady(form);
  const missingItems = missingSupplierApplicationItems(form);

  async function submit() {
    if (!canSubmit || busy) return;
    setStatus("loading");
    setError(null);
    try {
      const application = await submitSupplierApplication(form);
      if (!application.id?.trim()) {
        throw new Error("Application submitted but no reference was returned. Please contact PMCM.");
      }
      setApplicationId(application.id.trim());
      setStatus("submitted");
      setForm(INITIAL_SUPPLIER_APPLICATION_FORM);
    } catch (err) {
      setStatus("error");
      setError(mapSupplierApplicationSubmitError(err));
    }
  }

  function resetSubmitted() {
    setStatus("idle");
    setApplicationId(null);
    setError(null);
  }

  return {
    form,
    status,
    submitted,
    applicationId,
    busy,
    error,
    categoryGroups: useMemo(() => applicationCategoryGroups(categories), [categories]),
    categoriesError,
    categoriesLoading,
    update,
    canSubmit,
    missingItems,
    submit,
    resetSubmitted,
  };
}
