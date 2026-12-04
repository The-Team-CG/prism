"use client";

import { ArrowRight, CalendarRange, MapPinned, ReceiptText, Snowflake, Truck, UsersRound, type LucideIcon } from "lucide-react";
import { RISK_LEVEL_WORDS, type PrismAiSuggestionEvidence, type RiskLevel, type ScopeChangeImpactInput } from "@prism/types";
import { formatPortalDate } from "@prism/ui/format-date";
import { formatPeso } from "@prism/ui/payment-track";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@prism/ui/components/table";
import { cx } from "@/features/pmcm-kit";

type ChangeEvidence = Extract<PrismAiSuggestionEvidence, { kind: "change" }>;
type RiskEvidence = Extract<PrismAiSuggestionEvidence, { kind: "risk" }>;

const LEVEL_TONE: Record<RiskLevel, string> = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-muted text-foreground",
  high: "bg-attention-soft text-attention",
  critical: "bg-danger-soft text-danger",
};

function LevelChip({ level }: { level: RiskLevel }) {
  return <span className={cx("inline-flex h-6 items-center rounded-md px-2 text-xs font-medium", LEVEL_TONE[level])}>{RISK_LEVEL_WORDS[level]}</span>;
}

function Noticed({ reasons }: { reasons: string[] }) {
  return (
    <section className="grid gap-2.5">
      <h3 className="text-xs font-semibold text-muted-foreground">What P.R.I.S.M noticed</h3>
      <ol className="relative grid gap-3 before:absolute before:top-3 before:bottom-3 before:left-[11px] before:w-px before:bg-border">
        {reasons.map((reason) => (
          <li key={reason} className="relative flex items-start gap-3">
            <span aria-hidden className="relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-border bg-card">
              <span className="size-1.5 rounded-full bg-attention" />
            </span>
            <span className="pt-0.5 text-sm text-foreground">{reason}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function RiskEvidenceView({ evidence }: { evidence: RiskEvidence }) {
  return (
    <>
      <Noticed reasons={evidence.reasons} />
      <section className="flex items-center gap-2" aria-label={`Risk level ${evidence.fromLevel ? `from ${RISK_LEVEL_WORDS[evidence.fromLevel]} ` : ""}to ${RISK_LEVEL_WORDS[evidence.level]}`}>
        <h3 className="flex-1 text-xs font-semibold text-muted-foreground">Risk level</h3>
        {evidence.fromLevel ? <LevelChip level={evidence.fromLevel} /> : <span className="text-xs text-muted-foreground">Not recorded</span>}
        <ArrowRight aria-hidden className="size-3.5 text-muted-foreground" />
        <LevelChip level={evidence.level} />
      </section>
    </>
  );
}

type Area = keyof ScopeChangeImpactInput;

const AREAS: Array<{ area: Area; label: string; icon: LucideIcon }> = [
  { area: "billing", label: "Billing", icon: ReceiptText },
  { area: "supplier", label: "Suppliers", icon: Truck },
  { area: "coordinator", label: "Coordinators", icon: UsersRound },
  { area: "floorplan", label: "Floor plan", icon: MapPinned },
];

function areaDetail(area: Area, evidence: ChangeEvidence): string {
  if (area === "billing") {
    const unpaid = evidence.unpaid.reduce((sum, payment) => sum + payment.remaining, 0);
    return unpaid > 0 ? `${formatPeso(unpaid)} unpaid. A price change needs an addendum.` : "A price change needs an addendum.";
  }
  if (area === "supplier") return evidence.suppliers.length ? `${evidence.suppliers.length} booked ${evidence.suppliers.length === 1 ? "supplier" : "suppliers"} to check.` : "No suppliers booked yet.";
  if (area === "coordinator") return "Their run sheet may shift.";
  return "Seating or layout may move.";
}

function ChangeEvidenceView({ evidence }: { evidence: ChangeEvidence }) {
  const ticked = AREAS.filter(({ area }) => evidence.impacts[area]).length;
  return (
    <>
      <section className="grid gap-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold text-muted-foreground">What it likely touches</h3>
          <span className="text-xs text-muted-foreground">{ticked} of {AREAS.length} ticked</span>
        </div>
        <ul className="grid grid-cols-2 gap-2">
          {AREAS.map(({ area, label, icon: Icon }) => {
            const likely = evidence.impacts[area];
            return (
              <li key={area} data-testid="change-impact-area" aria-label={`${label}: ${likely ? "likely affected" : "not likely affected"}`}
                className={cx("grid gap-1.5 rounded-lg border p-3", likely ? "border-primary bg-primary-soft/40" : "border-border bg-card")}>
                <span className="flex items-center justify-between gap-2">
                  <span className={cx("grid size-8 place-items-center rounded-lg", likely ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground")}><Icon aria-hidden className="size-4" /></span>
                  <span className={cx("text-xs font-medium", likely ? "text-primary" : "text-muted-foreground")}>{likely ? "Likely" : "Not likely"}</span>
                </span>
                <span className="text-sm font-semibold text-foreground">{label}</span>
                {likely ? <span className="text-xs text-muted-foreground">{areaDetail(area, evidence)}</span> : null}
              </li>
            );
          })}
        </ul>
      </section>
      {evidence.frozen ? (
        <p className="flex items-start gap-2 rounded-lg bg-info-soft p-3 text-sm text-info">
          <Snowflake aria-hidden className="mt-0.5 size-4 shrink-0" />The event is frozen, so approving the change needs a freeze exception.
        </p>
      ) : null}
      {evidence.impacts.supplier && evidence.suppliers.length > 0 ? (
        <section className="grid gap-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Booked suppliers to check</h3>
          <div className="overflow-hidden rounded-lg border border-border">
            <Table>
              <TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Service</TableHead></TableRow></TableHeader>
              <TableBody>
                {evidence.suppliers.map((supplier) => (
                  <TableRow key={`${supplier.name}:${supplier.category}`}><TableCell className="font-medium">{supplier.name}</TableCell><TableCell className="text-muted-foreground">{supplier.category}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      ) : null}
      {evidence.impacts.billing && evidence.unpaid.length > 0 ? (
        <section className="grid gap-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Unpaid</h3>
          <ul className="grid gap-1.5">
            {evidence.unpaid.map((payment) => (
              <li key={`${payment.label}:${payment.dueAt}`} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2"><CalendarRange aria-hidden className="size-4 text-muted-foreground" />{payment.label} · due {formatPortalDate(payment.dueAt)}</span>
                <span className="font-medium tabular-nums">{formatPeso(payment.remaining)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export function SuggestionEvidence({ evidence, why }: { evidence: PrismAiSuggestionEvidence | null; why: string }) {
  if (evidence?.kind === "risk") return <RiskEvidenceView evidence={evidence} />;
  if (evidence?.kind === "change") return <ChangeEvidenceView evidence={evidence} />;
  if (!why) return null;
  return (
    <section className="grid gap-1.5">
      <h3 className="text-xs font-semibold text-muted-foreground">Why P.R.I.S.M suggests this</h3>
      <p className="text-sm leading-6 text-foreground">{why}</p>
    </section>
  );
}
