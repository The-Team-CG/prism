import type { PrismSupportContact } from "@prism/ui/account-help";

export function portalUrlsFromEnvironment(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_CLIENT_PORTAL_URL: process.env.NEXT_PUBLIC_CLIENT_PORTAL_URL,
    NEXT_PUBLIC_SUPPLIER_PORTAL_URL: process.env.NEXT_PUBLIC_SUPPLIER_PORTAL_URL,
    NEXT_PUBLIC_GUEST_PORTAL_URL: process.env.NEXT_PUBLIC_GUEST_PORTAL_URL,
    NEXT_PUBLIC_EVENT_PORTAL_URL: process.env.NEXT_PUBLIC_EVENT_PORTAL_URL,
  };
}

export function pmcmSupportContactFromEnvironment(): PrismSupportContact {
  const email = process.env.NEXT_PUBLIC_PMCM_SUPPORT_EMAIL?.trim();
  const phone = process.env.NEXT_PUBLIC_PMCM_SUPPORT_PHONE?.trim();
  return { ...(email ? { email } : {}), ...(phone ? { phone } : {}) };
}
