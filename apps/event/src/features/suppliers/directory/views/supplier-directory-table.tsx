import Link from "next/link";
import { ArrowDown, ArrowUp, CheckCircle2, Search, SearchX, Star, Store } from "lucide-react";
import { Alert, AlertDescription } from "@prism/ui/components/alert";
import { Button } from "@prism/ui/components/button";
import { EmptyState } from "@prism/ui/components/empty-state";
import { LoadingState } from "@prism/ui/components/loading-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@prism/ui/components/tooltip";
import {
  PMCM_SUPPLIER_DIRECTORY_VIEWS,
  supplierStandingLabel,
  type PmcmSupplierDirectoryQuery,
  type PmcmSupplierDirectoryView,
  type PrismPmcmSupplierCertificationAttention,
  type PrismPmcmSupplierDirectoryPage,
  type PrismPmcmSupplierNextBooking,
  type PrismSupplierCategory,
} from "@prism/types";
import { formatPortalDate } from "@prism/ui/format-date";
import { cx } from "@/features/pmcm-kit";
import { BNI_TITLE } from "./supplier-visuals";
import { supplierProfileHref } from "../model/supplier-routes";

type SupplierRow = PrismPmcmSupplierDirectoryPage["items"][number];
type QueryChange = (patch: Partial<PmcmSupplierDirectoryQuery>) => void;
type Tier = NonNullable<PmcmSupplierDirectoryQuery["tier"]>;
type Sort = PmcmSupplierDirectoryQuery["sort"];

type SupplierDirectoryTableProps = {
  directory: PrismPmcmSupplierDirectoryPage | null;
  categories: PrismSupplierCategory[];
  query: PmcmSupplierDirectoryQuery;
  searchDraft: string;
  loading: boolean;
  error: string | null;
  nextBookings?: ReadonlyMap<string, PrismPmcmSupplierNextBooking>;
  onSearch: (value: string) => void;
  onQueryChange: QueryChange;
  onRefresh: () => void;
  onRetry: () => void;
};

const ALL = "all";
const PAGE_SIZES = [25, 50] as const;

const VIEW_LABELS: Record<PmcmSupplierDirectoryView, string> = {
  all: "All",
  attention: "Needs attention",
  new: "New suppliers",
};

const FIRST_DIRECTION: Record<Sort, PmcmSupplierDirectoryQuery["direction"]> = {
  name: "asc",
  category: "asc",
  rating: "desc",
  booked: "desc",
  last_review: "desc",
  certifications: "asc",
};

const CERTIFICATE_LOOK: Record<PrismPmcmSupplierCertificationAttention, { label: string; dot: string; text: string }> = {
  rejected: { label: "Rejected", dot: "bg-danger", text: "font-medium text-danger" },
  expired: { label: "Expired", dot: "bg-danger", text: "font-medium text-danger" },
  submitted: { label: "To check", dot: "bg-attention", text: "font-medium text-attention" },
  unknown: { label: "Unclear", dot: "bg-muted-foreground", text: "text-muted-foreground" },
  verified: { label: "Verified", dot: "bg-success", text: "text-foreground" },
  none: { label: "None yet", dot: "", text: "text-muted-foreground" },
};

export function supplierGaps(supplier: Pick<SupplierRow, "contactName" | "email" | "phone" | "certifications">): string[] {
  const gaps: string[] = [];
  if (!supplier.contactName.trim()) gaps.push("No contact person");
  if (!supplier.email.trim() && !supplier.phone.trim()) gaps.push("No email or phone");
  const { attention, expired, rejected, submitted } = supplier.certifications;
  if (attention === "expired") gaps.push(expired === 1 ? "1 certificate expired" : `${expired} certificates expired`);
  else if (attention === "rejected") gaps.push(rejected === 1 ? "1 certificate rejected" : `${rejected} certificates rejected`);
  else if (attention === "submitted") gaps.push(submitted === 1 ? "1 certificate to check" : `${submitted} certificates to check`);
  return gaps;
}

export function nextSortPatch(query: Pick<PmcmSupplierDirectoryQuery, "sort" | "direction">, sort: Sort): Pick<PmcmSupplierDirectoryQuery, "sort" | "direction" | "page"> {
  if (query.sort !== sort) return { sort, direction: FIRST_DIRECTION[sort], page: 0 };
  return { sort, direction: query.direction === "asc" ? "desc" : "asc", page: 0 };
}

export function SupplierDirectoryTable(props: SupplierDirectoryTableProps) {
  const items = props.directory?.items ?? [];
  return (
    <TooltipProvider>
      <section aria-label="Supplier directory" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
        <DirectoryViews directory={props.directory} query={props.query} onQueryChange={props.onQueryChange} />
        <SupplierDirectoryFilters {...props} />
        {props.error ? <DirectoryError message={props.error} onRetry={props.onRetry} /> : null}
        {items.length ? (
          <>
            <DirectoryTable items={items} query={props.query} nextBookings={props.nextBookings} onQueryChange={props.onQueryChange} />
            <DirectoryList items={items} nextBookings={props.nextBookings} />
          </>
        ) : (
          <DirectoryEmpty loading={props.loading} query={props.query} onSearch={props.onSearch} onQueryChange={props.onQueryChange} />
        )}
        <DirectoryPagination directory={props.directory} query={props.query} loading={props.loading} onQueryChange={props.onQueryChange} />
      </section>
    </TooltipProvider>
  );
}

function DirectoryViews({ directory, query, onQueryChange }: Pick<SupplierDirectoryTableProps, "directory" | "query" | "onQueryChange">) {
  return (
    <div role="group" aria-label="Directory views" className="flex flex-wrap gap-1">
      {PMCM_SUPPLIER_DIRECTORY_VIEWS.map((view) => {
        const active = query.view === view;
        const count = directory?.viewCounts[view];
        return (
          <button
            key={view}
            type="button"
            aria-pressed={active}
            onClick={() => { if (!active) onQueryChange({ view, page: 0 }); }}
            className={cx(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/35",
              active ? "bg-card text-foreground shadow-xs ring-1 ring-border" : "text-muted-foreground hover:bg-surface-raised hover:text-foreground",
            )}
          >
            {VIEW_LABELS[view]}{" "}
            {count === undefined ? null : <span className={cx("font-medium tabular-nums", view === "attention" && count > 0 ? "text-attention" : "text-muted-foreground")}>{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

function SupplierDirectoryFilters({ categories, query, searchDraft, onSearch, onQueryChange }: SupplierDirectoryTableProps) {
  const tierOptions: Array<[Tier, string]> = [
    ["tier_1", "Preferred"],
    ["tier_2", "BNI / Non-BNI Preferred"],
    ["pending_first_event", "New supplier"],
  ];
  const ratingOptions: Array<[PmcmSupplierDirectoryQuery["rating"], string]> = [
    ["all", "Any rating"],
    ["4.5", "4.5 and above"],
    ["4.0", "4.0 and above"],
    ["unrated", "Not reviewed"],
  ];
  return (
    <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <label className="relative col-span-2 min-w-0 flex-1 sm:min-w-[200px] sm:max-w-[280px]">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <span className="sr-only">Search suppliers</span>
        <input value={searchDraft} onChange={(event) => onSearch(event.target.value)} placeholder="Search suppliers" className="h-9 w-full rounded-md border border-border bg-card pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/35" />
      </label>
      {categories.length ? <CategoryFilter categories={categories} categoryId={query.categoryId} onQueryChange={onQueryChange} /> : null}
      <Select value={query.tier ?? ALL} onValueChange={(value) => onQueryChange({ tier: value === ALL ? undefined : tierOptions.find(([option]) => option === value)?.[0], page: 0 })}>
        <SelectTrigger id="supplier-tier-filter" aria-label="Standing" className="h-9 w-full min-w-0 text-sm sm:w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All standings</SelectItem>
          {tierOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={query.rating} onValueChange={(value) => onQueryChange({ rating: ratingOptions.find(([option]) => option === value)?.[0] ?? query.rating, page: 0 })}>
        <SelectTrigger id="supplier-rating-filter" aria-label="Rating" className="h-9 w-full min-w-0 text-sm sm:w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ratingOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function CategoryFilter({ categories, categoryId, onQueryChange }: Pick<SupplierDirectoryTableProps, "categories" | "onQueryChange"> & { categoryId?: string }) {
  return (
    <Select value={categoryId ?? ALL} onValueChange={(value) => onQueryChange({ categoryId: value === ALL ? undefined : value, page: 0 })}>
      <SelectTrigger id="supplier-category-filter" aria-label="Category" className="col-span-2 h-9 w-full min-w-0 text-sm sm:w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All categories</SelectItem>
        {categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function SortHeader({ label, sort, query, onQueryChange, numeric = false }: { label: string; sort: Sort; query: PmcmSupplierDirectoryQuery; onQueryChange: QueryChange; numeric?: boolean }) {
  const active = query.sort === sort;
  const Arrow = query.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (query.direction === "asc" ? "ascending" : "descending") : "none"} className={cx("px-3 py-2 font-semibold", numeric && "text-right")}>
      <button type="button" onClick={() => onQueryChange(nextSortPatch(query, sort))} className={cx("inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35", active && "text-foreground")}>
        {label}
        {active ? <Arrow aria-hidden className="size-3.5" /> : null}
      </button>
    </th>
  );
}

function DirectoryTable({ items, query, nextBookings, onQueryChange }: { items: SupplierRow[]; query: PmcmSupplierDirectoryQuery; nextBookings?: ReadonlyMap<string, PrismPmcmSupplierNextBooking>; onQueryChange: QueryChange }) {
  const sortProps = { query, onQueryChange };
  return (
    <div className="hidden overflow-x-auto rounded-xl border border-border bg-card md:block">
      <table className="w-full min-w-[860px] border-collapse text-sm">
        <thead className="bg-surface-raised text-left text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <SortHeader label="Name" sort="name" {...sortProps} />
            <SortHeader label="Category" sort="category" {...sortProps} />
            <th scope="col" className="px-3 py-2 font-semibold">Standing</th>
            <SortHeader label="Rating" sort="rating" numeric {...sortProps} />
            <SortHeader label="Booked" sort="booked" numeric {...sortProps} />
            <SortHeader label="Last review" sort="last_review" {...sortProps} />
            <SortHeader label="Certificates" sort="certifications" {...sortProps} />
            <th scope="col" className="px-3 py-2 font-semibold">Contact</th>
          </tr>
        </thead>
        <tbody>
          {items.map((supplier) => <DirectoryRow key={supplier.id} supplier={supplier} next={nextBookings?.get(supplier.id)} />)}
        </tbody>
      </table>
    </div>
  );
}

function DirectoryRow({ supplier, next }: { supplier: SupplierRow; next?: PrismPmcmSupplierNextBooking }) {
  const gaps = supplierGaps(supplier);
  return (
    <tr data-testid="supplier-row" className="relative border-b border-border align-top transition-colors last:border-b-0 hover:bg-surface-raised has-[a:focus-visible]:bg-surface-raised">
      <td className="px-3 py-2.5">
        <Link href={supplierProfileHref(supplier.id)} className="font-semibold text-foreground outline-none after:absolute after:inset-0">{supplier.name}</Link>
        {gaps.length ? <p className="mt-0.5 text-xs font-medium text-attention">{gaps.join(" · ")}</p> : null}
      </td>
      <td className="px-3 py-2.5 text-muted-foreground">{supplier.categoryName}</td>
      <td className="px-3 py-2.5 text-muted-foreground"><Standing supplier={supplier} /></td>
      <td className="px-3 py-2.5 text-right tabular-nums"><Rating supplier={supplier} /></td>
      <td className="px-3 py-2.5 text-right tabular-nums">
        {supplier.bookedEvents > 0 ? supplier.bookedEvents : <span className="text-muted-foreground">0</span>}
        {next ? <p className="text-xs text-muted-foreground" title={next.eventName}>Next {formatPortalDate(next.eventDate).replace(/, \d{4}$/, "")}</p> : null}
      </td>
      <td className="px-3 py-2.5 text-muted-foreground">{supplier.lastReviewedAt ? formatPortalDate(supplier.lastReviewedAt) : "Never"}</td>
      <td className="px-3 py-2.5"><Certificates attention={supplier.certifications.attention} /></td>
      <td className="px-3 py-2.5">{supplier.contactName.trim() ? <span className="text-foreground">{supplier.contactName}</span> : <span className="text-muted-foreground">None</span>}</td>
    </tr>
  );
}

function DirectoryList({ items, nextBookings }: { items: SupplierRow[]; nextBookings?: ReadonlyMap<string, PrismPmcmSupplierNextBooking> }) {
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card md:hidden">
      {items.map((supplier) => {
        const gaps = supplierGaps(supplier);
        const next = nextBookings?.get(supplier.id);
        return (
          <li key={supplier.id} data-testid="supplier-list-item" className="relative grid gap-0.5 px-4 py-3">
            <Link href={supplierProfileHref(supplier.id)} className="truncate font-semibold text-foreground outline-none after:absolute after:inset-0">{supplier.name}</Link>
            <p className="truncate text-sm text-muted-foreground">{supplier.categoryName} · <Standing supplier={supplier} /></p>
            <p className="flex flex-wrap items-center gap-x-3 text-sm">
              <Rating supplier={supplier} />
              <span className="text-muted-foreground">{supplier.bookedEvents} booked{next ? ` · next ${formatPortalDate(next.eventDate).replace(/, \d{4}$/, "")}` : ""}</span>
            </p>
            {gaps.length ? <p className="text-xs font-medium text-attention">{gaps.join(" · ")}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

function Standing({ supplier }: { supplier: SupplierRow }) {
  const label = supplierStandingLabel(supplier.tier, supplier.bniMember);
  if (!supplier.bniMember || label.startsWith("BNI")) return <>{label}</>;
  return (
    <>
      {label}{" "}
      <Tooltip><TooltipTrigger asChild><span className="relative z-[1] cursor-help">· BNI</span></TooltipTrigger><TooltipContent>{BNI_TITLE}</TooltipContent></Tooltip>
    </>
  );
}

function Rating({ supplier }: { supplier: SupplierRow }) {
  if (supplier.rating.average === null) return <span className="text-muted-foreground">No reviews</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <Star aria-hidden className="size-3.5 fill-current text-attention" />
      <span className="font-medium text-foreground">{supplier.rating.average.toFixed(1)}</span>
      <span className="text-muted-foreground">({supplier.rating.count})</span>
    </span>
  );
}

function Certificates({ attention }: { attention: PrismPmcmSupplierCertificationAttention }) {
  const look = CERTIFICATE_LOOK[attention];
  return (
    <span className={cx("inline-flex items-center gap-1.5", look.text)}>
      {look.dot ? <span aria-hidden className={cx("size-1.5 rounded-full", look.dot)} /> : null}
      {look.label}
    </span>
  );
}

function DirectoryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert variant="destructive" role="alert" className="rounded-none border-x-0 border-t-0">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{message}</span>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry</Button>
      </AlertDescription>
    </Alert>
  );
}

function directoryFiltered(query: PmcmSupplierDirectoryQuery) {
  return Boolean(query.q || query.categoryId || query.tier || query.rating !== "all");
}

function DirectoryEmpty({ loading, query, onSearch, onQueryChange }: Pick<SupplierDirectoryTableProps, "loading" | "query" | "onSearch" | "onQueryChange">) {
  if (loading) return <LoadingState label="Loading supplier directory…" shape="table" columns={6} className="rounded-xl border border-border bg-card px-4 py-3" />;
  const filtered = directoryFiltered(query);
  const clear = () => {
    onSearch("");
    onQueryChange({ q: "", categoryId: undefined, tier: undefined, rating: "all", page: 0 });
  };
  if (filtered) {
    return (
      <EmptyState
        icon={SearchX}
        framed
        title="No suppliers match these filters"
        description="Clear the search and filters to see the whole directory."
        action={<Button type="button" variant="outline" size="sm" onClick={clear}>Clear filters</Button>}
      />
    );
  }
  if (query.view === "attention") {
    return <EmptyState icon={CheckCircle2} framed title="Nothing needs attention" description="Every supplier has a contact and no certificate is waiting on PMCM." />;
  }
  if (query.view === "new") {
    return <EmptyState icon={Store} framed title="No new suppliers" description="Approved suppliers who haven't worked their first event appear here." />;
  }
  return <EmptyState icon={Store} framed title="No suppliers yet" description="Approved supplier applications join the directory." />;
}

function DirectoryPagination({ directory, query, loading, onQueryChange }: {
  directory: PrismPmcmSupplierDirectoryPage | null;
  query: PmcmSupplierDirectoryQuery;
  loading: boolean;
  onQueryChange: QueryChange;
}) {
  const resultCount = directory ? `${directory.totalCount} suppliers` : loading ? "Loading suppliers" : "Supplier count unavailable";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
      <span>{resultCount}</span>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span id="supplier-page-size-label">Per page</span>
        <Select value={String(query.pageSize)} onValueChange={(value) => onQueryChange({ pageSize: PAGE_SIZES.find((size) => String(size) === value) ?? query.pageSize, page: 0 })}>
          <SelectTrigger id="supplier-page-size" aria-labelledby="supplier-page-size-label" className="h-8 w-20 min-w-0 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZES.map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="min-w-20 text-center">Page {query.page + 1}</span>
        <Button type="button" variant="outline" size="sm" disabled={query.page === 0 || loading} onClick={() => onQueryChange({ page: query.page - 1 })}>Previous</Button>
        <Button type="button" variant="outline" size="sm" disabled={!directory?.hasNextPage || loading} onClick={() => onQueryChange({ page: query.page + 1 })}>Next</Button>
      </div>
    </div>
  );
}
