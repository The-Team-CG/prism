"use client";

import { useCallback, useEffect, useState } from "react";
import { parseContract, upsertCoordinatorRoleBriefSchema, type CoordinatorRole, type PrismCoordinatorRoleBrief } from "@prism/types";
import { roleBriefsRepository } from "../data/role-briefs-repository";
import { callTimeToIso } from "../model/role-brief-rules";
import { toast } from "@prism/ui/components/sonner";
import { errorText } from "@prism/ui/error-text";

export type RoleBriefForm = { callTime: string; attire: string; script: string; instructions: string };

export function useRoleBriefs(eventId: string) {
  const [briefs, setBriefs] = useState<PrismCoordinatorRoleBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setBriefs(await roleBriefsRepository.list(eventId));
      setError(null);
    } catch (caught) {
      setError(errorText(caught, "Could not load role briefs."));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);

  async function save(role: CoordinatorRole, form: RoleBriefForm) {
    setSaving(true);
    setError(null);
    try {
      const input = parseContract(upsertCoordinatorRoleBriefSchema, { ...form, callTime: callTimeToIso(form.callTime) }, "Role brief");
      await roleBriefsRepository.save(eventId, role, input);
      toast.success(`Saved the ${role} brief.`);
      await load();
      return true;
    } catch (caught) {
      setError(errorText(caught, "Could not save the role brief."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { briefs, loading, saving, error, save, reload: () => void load() };
}
