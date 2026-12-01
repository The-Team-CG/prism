"use client";

import { useState } from "react";
import { formatPortalDate } from "@prism/ui/format-date";
import { formatMoney } from "../../model/supplier-workspace-rules";
import { useQuoteVersions } from "../../view-models/use-quote-versions";

/** Every version the supplier sent, newest first, with what PMCM asked for when a version answered an ask. */
export function QuoteVersionHistory({ requestId, versionCount }: { requestId: string; versionCount: number }) {
  const [open, setOpen] = useState(false);
  const { versions, loading } = useQuoteVersions(requestId, open);
  if (versionCount < 2) return null;
  return (
    <details className="text-sm" onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer font-semibold text-foreground">All {versionCount} versions</summary>
      {loading ? <p className="mt-2 text-muted-foreground">Loading versions…</p> : (
        <ol className="mt-2 divide-y divide-border border-y border-border">
          {[...versions].reverse().map((version) => (
            <li key={version.versionNumber} className="grid gap-0.5 py-2">
              <p className="flex flex-wrap justify-between gap-2">
                <span className="font-medium text-foreground">Version {version.versionNumber}</span>
                <span className="tabular-nums text-foreground">{formatMoney(version.amount)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {formatPortalDate(version.createdAt)}{version.askedNote ? ` · answered PMCM: "${version.askedNote}"` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}
