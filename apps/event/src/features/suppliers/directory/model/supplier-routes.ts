export const SUPPLIER_DIRECTORY_HREF = "/dashboard/suppliers";

export function supplierProfileHref(supplierId: string): string {
  return `${SUPPLIER_DIRECTORY_HREF}/${encodeURIComponent(supplierId)}`;
}
