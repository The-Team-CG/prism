/** @vitest-environment jsdom */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SupplierDirectoryTable, nextSortPatch, supplierGaps } from "./supplier-directory-table";

const query = { q: "", rating: "all", view: "all", sort: "name", direction: "asc", page: 0, pageSize: 25 } as const;
const row = {
  id: "supplier-1",
  name: "Harborline Production",
  categoryId: "category-1",
  categoryName: "Production",
  categorySlug: "production",
  tier: "tier_1",
  bniMember: true,
  contactName: "Mina Santos",
  email: "mina@example.test",
  phone: "+63 900 000 0000",
  rating: { average: 4.6, count: 128 },
  lastReviewedAt: "2026-10-01T00:00:00.000Z",
  certifications: { rejected: 0, expired: 1, submitted: 2, verified: 3, unknown: 0, attention: "expired" as const },
  bookedEvents: 31,
};
const directory = { items: [row], totalCount: 61, page: 0, pageSize: 25, hasNextPage: true, query, viewCounts: { all: 61, attention: 4, new: 2 }, asOf: "2026-10-07T00:00:00.000Z" } as never;
const categories = [{ id: "category-1", name: "Production" }, { id: "category-2", name: "Catering" }] as never;

const table = (props: Partial<Parameters<typeof SupplierDirectoryTable>[0]> = {}) => (
  <SupplierDirectoryTable directory={directory} categories={categories} query={query} searchDraft="" loading={false} error={null} onSearch={vi.fn()} onQueryChange={vi.fn()} onRefresh={vi.fn()} onRetry={vi.fn()} {...props} />
);

describe("SupplierDirectoryTable", () => {
  it("shows each supplier as a table row with its category, standing, rating, bookings, certificates, contact and gaps", () => {
    render(table({ nextBookings: new Map([["supplier-1", { supplierId: "supplier-1", eventId: "evt-1", eventName: "Founders gala", eventDate: "2026-12-05" }]]) }));

    const cells = within(screen.getByTestId("supplier-row")).getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells).toEqual([
      "Harborline Production1 certificate expired",
      "Production",
      "Preferred · BNI",
      "4.6(128)",
      "31Next Dec 5",
      "Oct 1, 2026",
      "Expired",
      "Mina Santos",
    ]);
    expect(screen.getByText("61 suppliers")).toBeTruthy();
  });

  it("counts each view and switches to it from the first page", () => {
    const onQueryChange = vi.fn();
    render(table({ onQueryChange }));

    const views = within(screen.getByRole("group", { name: "Directory views" }));
    expect(views.getByRole("button", { name: "All 61" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(views.getByRole("button", { name: "Needs attention 4" }));
    expect(onQueryChange).toHaveBeenLastCalledWith({ view: "attention", page: 0 });
  });

  it("sorts by a column header and flips the direction on a second click", () => {
    const onQueryChange = vi.fn();
    render(table({ onQueryChange }));

    expect(screen.getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe("ascending");
    fireEvent.click(screen.getByRole("button", { name: "Rating" }));
    expect(onQueryChange).toHaveBeenLastCalledWith({ sort: "rating", direction: "desc", page: 0 });
    expect(nextSortPatch({ sort: "rating", direction: "desc" }, "rating")).toEqual({ sort: "rating", direction: "asc", page: 0 });
  });

  it("links each supplier to its own page, changes pages and filters by category and standing", () => {
    const onQueryChange = vi.fn();
    render(table({ onQueryChange }));

    expect(screen.getAllByRole("link", { name: "Harborline Production" })[0]?.getAttribute("href")).toBe("/dashboard/suppliers/supplier-1");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onQueryChange).toHaveBeenLastCalledWith({ page: 1 });

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Category" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "Catering" }));
    expect(onQueryChange).toHaveBeenLastCalledWith({ categoryId: "category-2", page: 0 });

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Standing" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "Preferred" }));
    expect(onQueryChange).toHaveBeenLastCalledWith({ tier: "tier_1", page: 0 });
  });

  it("names contact gaps and certificates needing attention", () => {
    expect(supplierGaps({ ...row, contactName: "", email: "", phone: "", certifications: { ...row.certifications, attention: "none" } })).toEqual(["No contact person", "No email or phone"]);
    expect(supplierGaps(row)).toEqual(["1 certificate expired"]);
  });
});
