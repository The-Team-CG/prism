import { describe, expect, it } from "vitest";
import {
  frontDoorPortalSignInUrl,
  isClientRole,
  isSignInDraftValid,
  mapSignInFailure,
  portalMessage,
  resolvePostSignInPath,
} from "./sign-in-rules";

describe("sign-in-rules", () => {
  it("validates draft credentials", () => {
    expect(isSignInDraftValid({ email: "a@b.c", password: "x" })).toBe(true);
    expect(isSignInDraftValid({ email: "  ", password: "x" })).toBe(false);
    expect(isSignInDraftValid({ email: "a@b.c", password: "" })).toBe(false);
  });

  it("accepts only client role", () => {
    expect(isClientRole("client")).toBe(true);
    expect(isClientRole("supplier")).toBe(false);
  });

  it("routes non-client roles to the configured portal URLs and names a missing one", () => {
    const env = {
      NEXT_PUBLIC_CLIENT_PORTAL_URL: "http://localhost:3151",
      NEXT_PUBLIC_SUPPLIER_PORTAL_URL: "http://localhost:3152",
      NEXT_PUBLIC_GUEST_PORTAL_URL: "http://localhost:3153",
      NEXT_PUBLIC_EVENT_PORTAL_URL: "http://localhost:3154",
    };
    expect(portalMessage("supplier", env)).toContain("http://localhost:3152");
    expect(portalMessage("pmcm-admin", env)).toContain("http://localhost:3154");
    expect(portalMessage("guest", env)).toContain("approved client");
    // The shared sign-in page sends each account to its own portal's sign-in, which picks up the session cookie.
    expect(frontDoorPortalSignInUrl("supplier", env)).toBe("http://localhost:3152/sign-in");
    expect(frontDoorPortalSignInUrl("coordinator", env)).toBe("http://localhost:3154/sign-in");
    expect(frontDoorPortalSignInUrl("client", env)).toBeNull();
    expect(frontDoorPortalSignInUrl("guest", env)).toBeNull();
    expect(() => portalMessage("pmcm-admin", { ...env, NEXT_PUBLIC_EVENT_PORTAL_URL: undefined })).toThrow(
      "NEXT_PUBLIC_EVENT_PORTAL_URL is required",
    );
  });

  it("resolves post-sign-in path safely", () => {
    expect(resolvePostSignInPath("/dashboard/events")).toBe("/dashboard/events");
    expect(resolvePostSignInPath("/dashboard?tab=files")).toBe("/dashboard?tab=files");
    for (const unsafe of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "%2F%2Fevil.example"]) {
      expect(resolvePostSignInPath(unsafe)).toBe("/dashboard");
    }
    expect(resolvePostSignInPath(null)).toBe("/dashboard");
  });

  it("maps invalid credentials without identifying a seeded account", () => {
    expect(mapSignInFailure({ message: "Invalid credentials" })).toBe("That email and password don't match. Try again, or get a code by email instead.");
  });
});
