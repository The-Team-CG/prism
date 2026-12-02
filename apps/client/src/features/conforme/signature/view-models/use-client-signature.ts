"use client";

import { useState } from "react";
import { conformeClientSignatureSchema, type PrismSignatureMark } from "@prism/types";

export function useClientSignature(defaultName = "") {
  const [representativeName, setRepresentativeName] = useState(defaultName);
  const [designation, setDesignation] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [mark, setMark] = useState<PrismSignatureMark | null>(null);
  const parsed = conformeClientSignatureSchema.safeParse({ mark, representativeName, designation, companyAddress });
  return {
    representativeName, setRepresentativeName, designation, setDesignation, companyAddress, setCompanyAddress, mark, setMark,
    signature: parsed.success ? parsed.data : null,
  };
}

export type ClientSignatureState = ReturnType<typeof useClientSignature>;
