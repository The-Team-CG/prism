import type * as React from "react";
import type { PrismMobileBar, PrismMobileTabAction, PrismNavItem } from "./types";

const DEFAULT_GROUP = "Workspace";

function sentenceCase(label: string) {
  if (label !== label.toUpperCase() || label.length <= 4) return label;
  return label.charAt(0) + label.slice(1).toLowerCase();
}

export function groupNav(items: PrismNavItem[]) {
  const groups = new Map<string, PrismNavItem[]>();
  for (const item of items) {
    const key = sentenceCase(item.section ?? DEFAULT_GROUP);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return Array.from(groups, ([label, groupItems]) => ({ label, items: groupItems }));
}

export function isItemActive(item: PrismNavItem, activeId: string) {
  return item.id === activeId || Boolean(item.subItems?.some((sub) => sub.id === activeId));
}

export function findTrail(items: PrismNavItem[], activeId: string): string[] {
  for (const item of items) {
    if (item.id === activeId) return [item.label];
    const sub = item.subItems?.find((entry) => entry.id === activeId);
    if (sub) return [item.label, sub.label];
  }
  return [];
}

export function hasBadge(badge: PrismNavItem["badge"]) {
  return badge !== undefined && badge !== "";
}

export function navLinkClick(event: React.MouseEvent<HTMLAnchorElement>, select: () => void) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  select();
}

export interface ResolvedMobileBar {
  tabs: PrismNavItem[];
  action?: PrismMobileTabAction;
  header: PrismNavItem[];
  more: PrismNavItem[];
}

export function resolveMobileBar(bar: PrismMobileBar, navItems: PrismNavItem[]): ResolvedMobileBar {
  const byId = new Map(navItems.map((item) => [item.id, item]));
  const pick = (entry: string | PrismNavItem) => (typeof entry === "string" ? byId.get(entry) : entry);
  const tabs = bar.tabs.map(pick).filter((item): item is PrismNavItem => Boolean(item));
  const header = (bar.header ?? []).map(pick).filter((item): item is PrismNavItem => Boolean(item));
  const reached = new Set([...tabs, ...header].flatMap((item) => [item.id, ...(item.subItems ?? []).map((sub) => sub.id)]));
  const more = navItems.filter((item) => !reached.has(item.id));
  return { tabs, action: bar.action, header, more };
}

export function moreState(more: PrismNavItem[], activeId: string) {
  return {
    active: more.some((item) => isItemActive(item, activeId)),
    hasNews: more.some((item) => hasBadge(item.badge) || Boolean(item.subItems?.some((sub) => hasBadge(sub.badge)))),
  };
}
