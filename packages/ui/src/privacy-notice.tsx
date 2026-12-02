import { ChevronDown } from "lucide-react";
import { Button } from "./components/ui/button";

export interface PrismPrivacyNoticeDocument {
  effectiveDate: string;
  summary?: ReadonlyArray<{ heading: string; text: string }>;
  changes?: readonly string[];
  sections: ReadonlyArray<{ heading: string; paragraphs: readonly string[] }>;
}

function sectionId(heading: string) {
  return `privacy-${heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

/** The notice in a few plain lines: what is collected, why, who sees it, sharing, keeping, and your rights. */
export function PrismPrivacyNoticeSummary({ notice }: { notice: PrismPrivacyNoticeDocument }) {
  if (!notice.summary?.length) return null;
  return (
    <dl className="divide-y divide-border rounded-lg border border-border bg-card">
      {notice.summary.map((point) => (
        <div key={point.heading} className="grid gap-1 px-4 py-3 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-4">
          <dt className="text-sm font-medium text-foreground">{point.heading}</dt>
          <dd className="text-sm leading-6 text-muted-foreground">{point.text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The full notice, with a contents list that jumps to each section. The page heading comes from the surrounding shell. */
export function PrismPrivacyNoticeContent({ notice }: { notice: PrismPrivacyNoticeDocument }) {
  return (
    <article className="flex flex-col gap-8">
      <nav aria-label="Contents" className="rounded-lg border border-border bg-card px-4 py-3">
        <p className="text-xs font-medium text-muted-foreground">Effective {notice.effectiveDate}</p>
        <ol className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
          {notice.sections.map((section) => (
            <li key={section.heading}>
              <a href={`#${sectionId(section.heading)}`} className="text-foreground transition-colors hover:text-primary">{section.heading}</a>
            </li>
          ))}
        </ol>
      </nav>
      {notice.sections.map((section) => (
        <section key={section.heading} id={sectionId(section.heading)} className="flex scroll-mt-6 flex-col gap-2">
          <h2 className="font-heading text-base font-semibold text-foreground">{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="text-sm leading-6 text-foreground">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}

/**
 * The privacy notice screen. Agreeing (`acknowledging`) shows the key points first, the full notice one click away,
 * and one "Agree and continue"; reading shows the full notice with its contents.
 */
export function PrismPrivacyNoticeScreen({ notice, acknowledging, busy = false, error, onAcknowledge }: {
  notice: PrismPrivacyNoticeDocument;
  acknowledging: boolean;
  busy?: boolean;
  error?: string | null;
  onAcknowledge?: () => void;
}) {
  if (!acknowledging) return <PrismPrivacyNoticeContent notice={notice} />;
  return (
    <div className="flex flex-col gap-6">
      {notice.changes?.length ? (
        <div className="rounded-lg border border-border bg-card px-4 py-3">
          <p className="text-sm font-medium text-foreground">What changed</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {notice.changes.map((change) => <li key={change}>{change}</li>)}
          </ul>
        </div>
      ) : null}
      <PrismPrivacyNoticeSummary notice={notice} />
      <details className="group">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-primary-strong [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Read the full notice</span>
          <span className="hidden group-open:inline">Hide the full notice</span>
          <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-5">
          <PrismPrivacyNoticeContent notice={notice} />
        </div>
      </details>
      <div className="flex flex-col gap-3">
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button className="h-11 w-full rounded-lg text-sm font-semibold shadow-none hover:shadow-none" disabled={busy} onClick={onAcknowledge}>
          {busy ? "Saving…" : "Agree and continue"}
        </Button>
        <p className="text-xs text-muted-foreground">Effective {notice.effectiveDate}. You can read it again any time from your account menu.</p>
      </div>
    </div>
  );
}
