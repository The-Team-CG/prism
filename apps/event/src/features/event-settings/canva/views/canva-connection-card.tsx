"use client";

import { InlineError } from "@prism/ui/components/error-state";
import { useCanvaConnection } from "../view-models/use-canva-connection";

export function CanvaConnectionCard() {
  const canva = useCanvaConnection();
  const returned = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("canva");
  const connection = canva.connection;

  if (canva.loading) return null;
  return (
    <section className="space-y-2 rounded-lg border border-border bg-card p-5 text-sm">
      <h2 className="text-base font-semibold">Canva</h2>
      {returned === "failed" ? <p role="alert" className="text-destructive">Canva was not connected. Try again.</p> : null}
      <InlineError message={canva.error} />
      {!connection ? null : !connection.configured ? <p className="text-muted-foreground">Canva is not set up for this deployment.</p> : connection.connected ? (
        <>
          <p>Connected{connection.connectedAt ? ` since ${new Date(connection.connectedAt).toLocaleDateString()}` : ""}. Proposal template: {connection.templates.proposal ? "set" : "not set"}. Testimonial template: {connection.templates.testimonial ? "set" : "not set"}.</p>
          <button type="button" disabled={canva.busy} onClick={() => void canva.disconnect()} className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold">Disconnect Canva</button>
        </>
      ) : (
        <button type="button" disabled={canva.busy} onClick={() => void canva.connect()} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Connect Canva</button>
      )}
    </section>
  );
}
