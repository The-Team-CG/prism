"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PrismApiError } from "@prism/api-client";
import { hasStoredClientSession } from "@/lib/prism-api";
import { clientConformeRepository } from "../data/client-conforme-repository";

export function useClientConformeRedirect() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!hasStoredClientSession()) {
      router.replace("/sign-in?next=/conforme");
      return;
    }
    let active = true;
    clientConformeRepository.load()
      .then(({ executions }) => {
        const eventId = executions.find((execution) => execution.eventId)?.eventId;
        if (active) router.replace(eventId ? `/dashboard/events/${encodeURIComponent(eventId)}/conforme` : "/dashboard");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        if (reason instanceof PrismApiError && reason.status === 404) router.replace("/dashboard");
        else setFailed(true);
      });
    return () => { active = false; };
  }, [router]);

  return { failed };
}
