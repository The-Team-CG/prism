"use client";

import { useState, type ReactNode } from "react";
import { portalHref } from "./portal-path";
import { AlertTriangle, Bell, ChevronRight, History, MonitorSmartphone, ShieldCheck, type LucideIcon } from "lucide-react";
import type { PrismOwnSession, PrismOwnSignIn, PrismPendingEmailChange } from "@prism/types";
import { Button } from "./components/ui/button";
import { LoadingState } from "./components/ui/loading-state";
import { DetailsPanel } from "./overlay";
import { NameDialog, PasswordDialog, SignInList, type AccountChange } from "./account-security";
import { SessionList, devicesValue } from "./account-sessions";
import { TwoStepPanel, type AccountTwoStepActions } from "./account-two-step";
import { EmailDialog, emailValue, type AccountEmailActions } from "./account-email";
import { formatPortalDate, formatPortalDateTime, manilaCalendarKey } from "./format-date";
import { cn } from "./utils";

export { accountChange } from "./account-security";

export type AccountIdentity = {
  name: string;
  email: string;
  organization: string;
  roleLabel: string;
  pendingEmail?: PrismPendingEmailChange | null;
};

export type AccountContact = { name: string; detail: string; href: string };

export type AccountLink = { title: string; description: string; href: string };

export type AccountPrivacySummary = {
  openCount: number;
  nextDueAt: string | null;
  notice: { version: string | null; acknowledgedAt: string | null };
  href: string;
};

export type AccountActions = {
  saveName?: AccountChange<{ name: string }>;
  changePassword?: AccountChange<{ currentPassword: string; newPassword: string }>;
  signOutSession?: AccountChange<string>;
  signOutOtherSessions?: AccountChange<void>;
  twoStep?: AccountTwoStepActions;
  changeEmail?: AccountEmailActions;
};

export type AccountSecuritySummary = {
  signedInAt: string | null;
  twoFactorEnabled: boolean;
  twoFactorRequired: boolean;
};

type Panel = "name" | "email" | "password" | "two-step" | "devices" | "sign-ins" | "notifications";

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";

export function failedSinceLastVisit(signIns: PrismOwnSignIn[]): PrismOwnSignIn[] {
  const failed: PrismOwnSignIn[] = [];
  let successes = 0;
  for (const signIn of signIns) {
    if (signIn.succeeded) successes += 1;
    else failed.push(signIn);
    if (successes === 2) break;
  }
  return failed;
}

function Row({ label, value, onOpen, href, action }: { label: string; value: string; onOpen?: () => void; href?: string; action?: ReactNode }) {
  const name = `${label}: ${value}`;
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
        <span className="shrink-0 text-sm text-foreground sm:w-44">{label}</span>
        <span className="min-w-0 flex-1 text-sm text-muted-foreground sm:truncate">{value}</span>
      </span>
      {action ?? (onOpen || href ? <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" /> : null)}
    </>
  );
  const rowClass = "flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left";
  if (onOpen) return <li><button type="button" onClick={onOpen} aria-haspopup="dialog" aria-label={name} className={cn(rowClass, "hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring")}>{body}</button></li>;
  if (href) return <li><a href={portalHref(href)} aria-label={name} className={cn(rowClass, "hover:bg-muted/40")}>{body}</a></li>;
  return <li className={rowClass}>{body}</li>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 space-y-1.5">
      <h2 className="px-1 text-xs font-semibold text-muted-foreground">{title}</h2>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs">{children}</ul>
    </section>
  );
}

function FailedSignInBanner({ failed, onReview }: { failed: PrismOwnSignIn[]; onReview: () => void }) {
  if (failed.length === 0) return null;
  const latest = failed[0];
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-attention/30 bg-attention-soft px-4 py-3">
      <AlertTriangle aria-hidden className="size-5 shrink-0 text-attention" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-foreground">{failed.length === 1 ? "1 failed sign-in" : `${failed.length} failed sign-ins`} since your last visit</p>
        <p className="text-xs text-muted-foreground">{formatPortalDateTime(latest.at)} · {latest.device}. If it was not you, change your password.</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onReview}>Review</Button>
    </div>
  );
}

function twoStepValue(security: AccountSecuritySummary) {
  if (!security.twoFactorEnabled) return "Off";
  return security.twoFactorRequired ? "On, required for PMCM staff" : "On";
}

function latestSignIn(signIns: PrismOwnSignIn[] | null, security: AccountSecuritySummary) {
  const latest = signIns?.find((signIn) => signIn.succeeded);
  if (latest) return `${latest.device} · ${formatPortalDateTime(latest.at)}`;
  return security.signedInAt ? formatPortalDateTime(security.signedInAt) : "Not recorded";
}

function SecurityGroup({ security, actions, signIns, sessions, open }: {
  security: AccountSecuritySummary;
  actions: AccountActions;
  signIns: PrismOwnSignIn[] | null;
  sessions: PrismOwnSession[] | null;
  open: (panel: Panel) => void;
}) {
  return (
    <Group title="Sign-in and security">
      {actions.changePassword ? <Row label="Password" value="Change it any time" onOpen={() => open("password")} /> : null}
      <Row label="Two-step sign-in" value={twoStepValue(security)} onOpen={actions.twoStep ? () => open("two-step") : undefined} />
      {sessions ? <Row label="Devices" value={devicesValue(sessions)} onOpen={() => open("devices")} /> : null}
      <Row label="Recent sign-ins" value={latestSignIn(signIns, security)} onOpen={signIns ? () => open("sign-ins") : undefined} />
    </Group>
  );
}

const noticeName = (version: string) => (/^\d{4}-\d{2}-\d{2}$/.test(version) ? `notice of ${formatPortalDate(version)}` : `notice ${version}`);

function privacyValue(privacy: AccountPrivacySummary) {
  if (privacy.openCount === 0) {
    const { version, acknowledgedAt } = privacy.notice;
    return version && acknowledgedAt ? `No open requests · accepted the ${noticeName(version)}` : "No open requests";
  }
  const due = privacy.nextDueAt ? ` · next due ${formatPortalDate(manilaCalendarKey(privacy.nextDueAt))}` : "";
  return `${privacy.openCount} open ${privacy.openCount === 1 ? "request" : "requests"}${due}`;
}

function HelpGroup({ contact, privacy, links }: { contact: AccountContact | null; privacy: AccountPrivacySummary | null; links: AccountLink[] }) {
  if (!contact && !privacy && links.length === 0) return null;
  return (
    <Group title="Help and privacy">
      {contact ? (
        <Row label="Your PMCM contact" value={`${contact.name} · ${contact.detail}`}
          action={<a href={portalHref(contact.href)} className="shrink-0 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-semibold text-foreground hover:bg-muted">Message</a>} />
      ) : null}
      {privacy ? <Row label="Privacy" value={privacyValue(privacy)} href={privacy.href} /> : null}
      {links.map((link) => <Row key={link.href} label={link.title} value={link.description} href={link.href} />)}
    </Group>
  );
}

type DetailsPanelKind = Exclude<Panel, "name" | "email" | "password">;
const PANEL_TITLES: Record<DetailsPanelKind, { title: string; description?: string; icon: LucideIcon }> = {
  "two-step": { title: "Two-step sign-in", description: "A code from an authenticator app after your password.", icon: ShieldCheck },
  devices: { title: "Where you're signed in", description: "Sign out devices you don't use or recognise.", icon: MonitorSmartphone },
  "sign-ins": { title: "Recent sign-ins", description: "Your last 10. Don't recognise one? Change your password.", icon: History },
  notifications: { title: "Notifications", icon: Bell },
};

type PanelProps = {
  panel: Panel | null;
  identity: AccountIdentity | null;
  security: AccountSecuritySummary | null;
  actions: AccountActions;
  signIns: PrismOwnSignIn[] | null;
  sessions: PrismOwnSession[] | null;
  notifications: ReactNode;
  onPanel: (panel: Panel | null) => void;
  onSaved: (note: string) => void;
};

const PANEL_BODIES: Record<DetailsPanelKind, (props: PanelProps) => ReactNode> = {
  "two-step": ({ security, actions, onPanel, onSaved }) => security && actions.twoStep ? (
    <TwoStepPanel enabled={security.twoFactorEnabled} required={security.twoFactorRequired} actions={actions.twoStep}
      onDone={(note) => { onPanel(null); onSaved(note); }} />
  ) : null,
  devices: ({ sessions, actions }) => sessions ? <SessionList sessions={sessions} signOut={actions.signOutSession} signOutOthers={actions.signOutOtherSessions} /> : null,
  "sign-ins": ({ signIns }) => signIns ? <SignInList signIns={signIns} /> : null,
  notifications: ({ notifications }) => notifications,
};

const isDetailsPanel = (panel: Panel | null): panel is DetailsPanelKind => panel !== null && panel in PANEL_TITLES;

function AccountForms({ panel, identity, actions, onPanel, onSaved }: PanelProps) {
  const close = (open: boolean) => { if (!open) onPanel(null); };
  return (
    <>
      {identity && actions.saveName ? (
        <NameDialog open={panel === "name"} onOpenChange={close} name={identity.name} save={actions.saveName} onSaved={() => onSaved("Name saved. The menu shows it after your next sign-in.")} />
      ) : null}
      {identity && actions.changeEmail ? (
        <EmailDialog open={panel === "email"} onOpenChange={close} email={identity.email} pending={identity.pendingEmail ?? null} actions={actions.changeEmail} onDone={(note) => { onPanel(null); onSaved(note); }} />
      ) : null}
      {actions.changePassword ? <PasswordDialog open={panel === "password"} onOpenChange={close} change={actions.changePassword} /> : null}
    </>
  );
}

function AccountDetails(props: PanelProps) {
  const { panel, actions, onPanel } = props;
  const details = isDetailsPanel(panel) ? panel : null;
  const head = details ? PANEL_TITLES[details] : null;
  return (
    <DetailsPanel
      open={details !== null}
      onOpenChange={(open) => { if (!open) onPanel(null); }}
      title={head?.title ?? ""}
      icon={head?.icon}
      description={head?.description}
      footer={details === "sign-ins" && actions.changePassword ? <Button type="button" variant="outline" onClick={() => onPanel("password")}>Change password</Button> : undefined}
    >
      {details ? PANEL_BODIES[details](props) : null}
    </DetailsPanel>
  );
}

function AccountPanel(props: PanelProps) {
  return (
    <>
      <AccountForms {...props} />
      <AccountDetails {...props} />
    </>
  );
}

export function AccountScreen({ identity, loading, error, security, notifications, privacy, contact, links, actions = {}, signIns = null, sessions = null }: {
  identity: AccountIdentity | null;
  loading: boolean;
  error: string | null;
  security: AccountSecuritySummary | null;
  notifications: ReactNode;
  privacy: AccountPrivacySummary | null;
  contact: AccountContact | null;
  links: AccountLink[];
  today?: string;
  actions?: AccountActions;
  signIns?: PrismOwnSignIn[] | null;
  sessions?: PrismOwnSession[] | null;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="w-full space-y-4">
      {loading ? <LoadingState label="Loading your account…" shape="form" rows={4} /> : null}
      {error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      {identity ? (
        <header className="flex items-center gap-3">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-ink text-sm font-semibold text-white">{initialsOf(identity.name)}</span>
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-foreground">{identity.name}</p>
            <p className="break-words text-sm text-muted-foreground">{[identity.email, identity.organization, identity.roleLabel].filter(Boolean).join(" · ")}</p>
          </div>
        </header>
      ) : null}
      {note ? <p role="status" className="rounded-md bg-success-soft px-3 py-2 text-sm text-success">{note}</p> : null}
      {signIns ? <FailedSignInBanner failed={failedSinceLastVisit(signIns)} onReview={() => setPanel("sign-ins")} /> : null}
      {identity ? (
        <Group title="You">
          <Row label="Name" value={identity.name} onOpen={actions.saveName ? () => setPanel("name") : undefined} />
          <Row label="Email" value={emailValue(identity.email, identity.pendingEmail)} onOpen={actions.changeEmail ? () => setPanel("email") : undefined} />
        </Group>
      ) : null}
      {security ? <SecurityGroup security={security} actions={actions} signIns={signIns} sessions={sessions} open={setPanel} /> : null}
      <Group title="Notifications">
        <Row label="Channels" value="Email and Viber" onOpen={() => setPanel("notifications")} />
      </Group>
      <HelpGroup contact={contact} privacy={privacy} links={links} />
      <AccountPanel panel={panel} identity={identity} security={security} actions={actions} signIns={signIns} sessions={sessions} notifications={notifications} onPanel={setPanel} onSaved={setNote} />
    </div>
  );
}
