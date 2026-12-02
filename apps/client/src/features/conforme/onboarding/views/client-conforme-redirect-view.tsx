"use client";

import Link from "next/link";
import { useClientConformeRedirect } from "../view-models/use-client-conforme-redirect";

export function ClientConformeRedirectView() {
  const { failed } = useClientConformeRedirect();
  return (
    <main className="mx-auto max-w-xl px-5 py-16 text-sm text-muted-foreground">
      {failed ? (
        <p role="alert">
          We couldn&apos;t open your conforme. <Link href="/dashboard/events" className="font-semibold text-primary hover:underline">Open your events</Link> and choose Conforme in the event.
        </p>
      ) : <p>Opening your conforme…</p>}
    </main>
  );
}
