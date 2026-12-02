import type { LucideIcon } from "lucide-react";
import type * as React from "react";
export interface PrismNavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  section?: string;
  groupId?: string;
  badge?: string | number;
  badgeLabel?: string;
  disabled?: boolean;
  quiet?: boolean;
  hint?: string;
  complete?: boolean;
  href?: string;
  subItems?: PrismNavSubItem[];
}

export interface PrismNavSubItem {
  id: string;
  label: string;
  badge?: string | number;
  disabled?: boolean;
  href?: string;
}

export interface PrismPrimaryNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  targetId?: string;
  badge?: string | number;
  disabled?: boolean;
}

export interface PrismUserSummary {
  name: string;
  detail?: string;
  initials?: string;
}

export interface PrismPageAction {
  id: string;
  label: string;
  description?: string;
  icon?: LucideIcon;
  status?: string;
  disabled?: boolean;
  onSelect?: () => void;
}

export interface PrismCommandGroup {
  heading: string;
  actions: PrismPageAction[];
  whenSearching?: boolean;
}

export interface PrismMobileTabAction {
  label: string;
  ariaLabel?: string;
  icon: LucideIcon;
  onSelect: () => void;
}

export type PrismMobileTab = string | PrismNavItem;

type UpToThreeTabs = readonly [PrismMobileTab] | readonly [PrismMobileTab, PrismMobileTab] | readonly [PrismMobileTab, PrismMobileTab, PrismMobileTab];
type UpToFourTabs = UpToThreeTabs | readonly [PrismMobileTab, PrismMobileTab, PrismMobileTab, PrismMobileTab];

export type PrismMobileBar = {
  header?: readonly [string] | readonly [string, string];
} & ({ tabs: UpToFourTabs; action?: never } | { tabs: UpToThreeTabs; action: PrismMobileTabAction });

export interface PrismSidebarRenderProps {
  collapsed: boolean;
  mobile: boolean;
}

export type ShellSidebarRenderer = (collapsed?: boolean, hidePrimaryRailItems?: boolean) => React.ReactNode;

export interface PrismAccountMenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onSelect?: () => void;
  tone?: "default" | "danger";
  separatorBefore?: boolean;
}

export interface PrismAppShellProps {
  portal: "client" | "supplier" | "guest" | "event";
  productLabel?: string;
  roleLabel: string;
  title: string;
  description?: string;
  activeItemId?: string;
  breadcrumb?: string[];
  navItems: PrismNavItem[];
  onNavSelect?: (id: string) => void;
  primaryNavItems?: PrismPrimaryNavItem[];
  activePrimaryItemId?: string;
  nestedSidebarTitle?: string;
  nestedSidebarDetail?: string;
  user?: PrismUserSummary;
  searchPlaceholder?: string;
  showTopBarSearch?: boolean;
  commandActions?: PrismPageAction[];
  commandSectionLabel?: string;
  commandGroups?: PrismCommandGroup[];
  commandEmptyLabel?: string;
  commandGroupsLoading?: boolean;
  onCommandPaletteOpen?: () => void;
  headerActions?: React.ReactNode;
  alwaysShowHeaderActions?: boolean;
  sidebarContext?: React.ReactNode;
  accountMenuItems?: PrismAccountMenuItem[];
  rightRail?: React.ReactNode;
  mobileBar?: PrismMobileBar;
  mobileTitle?: React.ReactNode;
  mobileHeaderActions?: React.ReactNode;
  sidebarMode?: "auto" | "single";
  sidebarContent?: React.ReactNode | ((props: PrismSidebarRenderProps) => React.ReactNode);
  onSignOut?: () => void;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  titleClassName?: string;
  homeHref?: string;
}
