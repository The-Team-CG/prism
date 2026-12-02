"use client";

import type { ComponentType, ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { Card } from "./components/ui/card";
import { PrismEmptyLine } from "./page-blocks";
import { isZeroFigure } from "./figures";
import { portalHref } from "./portal-path";
import { cn } from "./utils";

export type PrismListTone = "urgent" | "attention" | "done" | "neutral";

export type PrismListLink = ComponentType<{ href: string; className?: string; onClick?: () => void; children: ReactNode }>;

const PlainLink: PrismListLink = ({ href, className, onClick, children }) => <a href={portalHref(href)} className={className} onClick={onClick}>{children}</a>;

const BAR: Record<PrismListTone, string> = {
  urgent: "border-l-danger",
  attention: "border-l-attention",
  done: "border-l-transparent",
  neutral: "border-l-transparent",
};

const TILE: Record<PrismListTone, string> = {
  urgent: "bg-danger-soft text-danger",
  attention: "bg-attention-soft text-attention",
  done: "bg-success-soft text-success",
  neutral: "bg-muted text-muted-foreground",
};

const STATUS: Record<PrismListTone, string> = {
  urgent: "font-semibold text-danger",
  attention: "font-medium text-attention",
  done: "text-success",
  neutral: "text-muted-foreground",
};

const ROW_GRID = "grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-1 py-3 pl-3 pr-4 sm:grid-cols-[2rem_minmax(0,1fr)_10rem_11rem] sm:items-center";

function Tile({ icon: Icon, tone, decision = false }: { icon: LucideIcon; tone: PrismListTone; decision?: boolean }) {
  return (
    <span aria-hidden className={cn("grid size-8 place-items-center rounded-md", decision ? "bg-card text-primary" : TILE[tone])}>
      <Icon className="size-4" />
    </span>
  );
}

function Tag({ tone, children }: { tone: PrismListTone; children: ReactNode }) {
  return <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-xs font-medium", TILE[tone])}>{children}</span>;
}

function RowTitle({ title, href, onOpen, link: Link }: { title: string; href?: string; onOpen?: () => void; link: PrismListLink }) {
  if (href) return <Link href={href} onClick={onOpen} className="truncate outline-none after:absolute after:inset-0">{title}</Link>;
  if (onOpen) return <button type="button" onClick={onOpen} className="truncate text-left outline-none after:absolute after:inset-0">{title}</button>;
  return <span className="truncate">{title}</span>;
}

function RowStatus({ status, detail, title, tone }: { status?: ReactNode; detail?: ReactNode; title?: string; tone: PrismListTone }) {
  return (
    <div title={title} className={cn("col-start-2 text-xs tabular-nums sm:col-start-auto sm:text-sm", STATUS[tone])}>
      <p className="whitespace-nowrap">
        {status}
        {detail ? <span className="ml-1 text-xs font-normal text-muted-foreground sm:hidden">{detail}</span> : null}
      </p>
      {detail ? <p className="hidden text-xs font-normal text-muted-foreground sm:block">{detail}</p> : null}
    </div>
  );
}

function RowAction({ label, primary }: { label: string; primary: boolean }) {
  if (primary) return <span className="mt-1 rounded-md bg-primary px-3 py-2 font-semibold text-primary-foreground sm:mt-0">{label}</span>;
  return <>{label}<ChevronRight className="size-4" aria-hidden /></>;
}

export function PrismListRow({
  icon,
  tone = "neutral",
  title,
  meta,
  metaTitle,
  detail,
  tag,
  status,
  statusTone,
  statusTitle,
  statusDetail,
  action,
  href,
  onOpen,
  link = PlainLink,
  decision = false,
  primary = false,
  testId,
}: {
  icon: LucideIcon;
  tone?: PrismListTone;
  title: string;
  meta?: ReactNode;
  metaTitle?: string;
  detail?: ReactNode;
  tag?: string;
  status?: ReactNode;
  statusTone?: PrismListTone;
  statusTitle?: string;
  statusDetail?: ReactNode;
  action?: string;
  href?: string;
  onOpen?: () => void;
  link?: PrismListLink;
  decision?: boolean;
  primary?: boolean;
  testId?: string;
}) {
  const opens = Boolean(href || onOpen);
  return (
    <li
      data-testid={testId}
      className={cn(
        "relative border-l-[3px] transition-colors",
        ROW_GRID,
        BAR[tone],
        decision && "bg-primary/5 py-4",
        opens && (decision
          ? "hover:bg-primary/10 has-[a:focus-visible]:bg-primary/10 has-[button:focus-visible]:bg-primary/10"
          : "hover:bg-surface-raised has-[a:focus-visible]:bg-surface-raised has-[button:focus-visible]:bg-surface-raised"),
      )}
    >
      <Tile icon={icon} tone={tone} decision={decision} />
      <div className="min-w-0">
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
          <RowTitle title={title} href={href} onOpen={onOpen} link={link} />
          {tag ? <Tag tone={tone}>{tag}</Tag> : null}
        </p>
        {meta ? <p title={metaTitle} className="truncate text-xs text-muted-foreground">{meta}</p> : null}
        {detail ? <p className="mt-1 text-sm text-foreground">{detail}</p> : null}
      </div>
      <RowStatus status={status} detail={statusDetail} title={statusTitle} tone={statusTone ?? tone} />
      <span className="col-start-2 flex items-center gap-1 whitespace-nowrap text-sm font-medium text-primary sm:col-start-auto sm:justify-end">
        {action && opens ? <RowAction label={action} primary={primary} /> : null}
      </span>
    </li>
  );
}

export function PrismListCluster({ icon, tone = "neutral", title, meta, tag, testId, children }: {
  icon: LucideIcon;
  tone?: PrismListTone;
  title: string;
  meta?: ReactNode;
  tag?: string;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <li data-testid={testId} className={cn("border-l-[3px]", BAR[tone])}>
      <details className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3 pl-3 pr-4 hover:bg-surface-raised">
          <Tile icon={icon} tone={tone} />
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              {title}
              {tag ? <Tag tone={tone}>{tag}</Tag> : null}
            </span>
            {meta ? <span className="block truncate text-xs text-muted-foreground">{meta}</span> : null}
          </span>
          <span className="flex items-center gap-1 text-sm font-medium text-primary">
            <span className="group-open:hidden">Show all</span>
            <span className="hidden group-open:inline">Hide</span>
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
          </span>
        </summary>
        <ul className="divide-y divide-border border-t border-border bg-muted/20">{children}</ul>
      </details>
    </li>
  );
}

export function PrismListSection({ id, title, count, description, action, children }: {
  id: string;
  title: string;
  count?: number;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <Card className="gap-0 overflow-hidden py-0">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 id={id} className="flex items-center gap-2 text-sm font-semibold text-foreground">
              {title}
              {count !== undefined ? <span className="text-sm font-normal tabular-nums text-muted-foreground">{count}</span> : null}
            </h2>
            {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
          </div>
          {action}
        </header>
        <ul className="divide-y divide-border">{children}</ul>
      </Card>
    </section>
  );
}

export type PrismListFigure = { label: string; value: ReactNode; detail?: string; tone?: PrismListTone; href?: string; empty?: boolean };

export function PrismFigureStrip({ figures, label, link: Link = PlainLink }: { figures: PrismListFigure[]; label: string; link?: PrismListLink }) {
  if (figures.length === 0) return null;
  const columns = figures.length >= 4 ? "sm:grid-cols-4" : figures.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2";
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <dl aria-label={label} className={cn("grid grid-cols-2 sm:divide-x sm:divide-border", columns)}>
        {figures.map((figure) => {
          const body = (
            <>
              <dt className="text-xs text-muted-foreground">{figure.label}</dt>
              <dd className={cn("mt-0.5 truncate text-xl font-semibold tabular-nums text-foreground", figure.tone && figure.tone !== "neutral" && STATUS[figure.tone], (figure.empty || isZeroFigure(figure.value)) && "text-muted-foreground/60")}>{figure.value}</dd>
              {figure.detail ? <dd className="truncate text-xs text-muted-foreground">{figure.detail}</dd> : null}
            </>
          );
          return figure.href ? (
            <Link key={figure.label} href={figure.href} className="block min-w-0 px-4 py-3 transition-colors hover:bg-surface-raised">{body}</Link>
          ) : (
            <div key={figure.label} className="min-w-0 px-4 py-3">{body}</div>
          );
        })}
      </dl>
    </Card>
  );
}

export function PrismListEmpty({ icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return (
    <Card className="px-5 py-5">
      <PrismEmptyLine icon={icon} action={action}>
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <span className="mt-0.5 block">{description}</span>
      </PrismEmptyLine>
    </Card>
  );
}
