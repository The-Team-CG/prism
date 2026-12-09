import { describe, expect, it } from "vitest";
import { PrismApiError, PrismApiOfflineError, PRISM_API_OFFLINE_MESSAGE } from "@prism/api-client";
import { PrismContractError } from "@prism/types";
import { PRISM_UNAVAILABLE_MESSAGE, PRISM_UNREACHABLE_MESSAGE, SESSION_ENDED_MESSAGE, errorText } from "./error-text";

const FALLBACK = "Couldn't save the receipt.";

describe("errorText", () => {
  it.each([
    ["a server failure", new PrismApiError(500, { message: "A database request failed." }), PRISM_UNAVAILABLE_MESSAGE],
    ["a gateway failure with an HTML body", new PrismApiError(502, "<html>Bad gateway</html>"), PRISM_UNAVAILABLE_MESSAGE],
    ["an ended session", new PrismApiError(401, { message: "Unauthorized" }), SESSION_ENDED_MESSAGE],
    ["a sign-in the API rejects", new PrismApiError(401, { message: "That email and password don't match." }), "That email and password don't match."],
    ["a refusal the API explains", new PrismApiError(409, { message: "This milestone is already paid." }), "This milestone is already paid."],
    ["a bare forbidden status", new PrismApiError(403, ""), "You don't have access to this."],
    ["a bare missing record", new PrismApiError(404, ""), "This item no longer exists. Refresh the page to see the latest."],
    ["a bare rate limit", new PrismApiError(429, ""), "Too many tries. Wait a minute, then try again."],
    ["a bare bad request", new PrismApiError(400, ""), FALLBACK],
    ["the API being unreachable", new PrismApiOfflineError(), PRISM_API_OFFLINE_MESSAGE],
    ["a raw network failure", new TypeError("Failed to fetch"), PRISM_UNREACHABLE_MESSAGE],
    ["a programming error", new TypeError("Cannot read properties of undefined (reading 'id')"), FALLBACK],
    ["an aborted request", new DOMException("The operation was aborted.", "AbortError"), FALLBACK],
    ["a form rule the app throws", new Error("Enter an amount above zero."), "Enter an amount above zero."],
    ["a value that is not an error", { code: 1 }, FALLBACK],
  ])("shows %s in words the user can act on", (_case, error, expected) => {
    expect(errorText(error, FALLBACK)).toBe(expected);
  });

  it("names the field a form contract rejected instead of the schema label", () => {
    const failure = new PrismContractError("Receipt failed validation: eventDate: Pick the event date", [{ path: "eventDate", message: "Pick the event date" }]);
    expect(errorText(failure, FALLBACK)).toBe("Event date: Pick the event date");
  });
});
