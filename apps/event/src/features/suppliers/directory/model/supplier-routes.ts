/** The supplier directory's address. */
export const SUPPLIER_DIRECTORY_HREF = "/dashboard/suppliers";

/** A supplier's own page. */
export function supplierProfileHref(supplierId: string): string {
  return `${SUPPLIER_DIRECTORY_HREF}/${encodeURIComponent(supplierId)}`;
}
