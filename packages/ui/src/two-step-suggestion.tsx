"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { PRISM_SESSION_STORAGE_KEYS } from "@prism/types";
import { Button } from "./components/ui/button";

const KEY = PRISM_SESSION_STORAGE_KEYS.twoStepSuggestionDismissed;

function dismissedIds(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/**
 * A quiet suggestion for an account without two-step sign-in: turn it on from Account. It goes away once it is on, or
 * for good on this browser when dismissed. PMCM admins never see it: theirs is always on.
 */
export function PrismTwoStepSuggestion({ accountId, enabled, accountHref }: {
  accountId: string | undefined;
  /** Undefined until the account has loaded, so the suggestion never flashes for someone who already has it. */
  enabled: boolean | undefined;
  accountHref: string;
}) {
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    if (accountId) setDismissed(dismissedIds().includes(accountId));
  }, [accountId]);
  if (!accountId || enabled !== false || dismissed) return null;

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(KEY, JSON.stringify([...new Set([...dismissedIds(), accountId!])]));
    } catch {
      // Without storage it simply shows again next time.
    }
  }

  return (
    <aside aria-label="Two-step sign-in" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 basis-56 text-sm text-foreground">
        Protect your account with two-step sign-in: a code from your phone as well as your sign-in.
      </p>
      <Button asChild size="sm" variant="outline"><a href={accountHref}>Turn it on</a></Button>
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground">
        <X className="size-4" />
      </button>
    </aside>
  );
}
