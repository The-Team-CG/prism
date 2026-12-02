import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GuestPassView } from "./guest-pass-view";

const VALID_TOKEN = "abcdefghijklmnopqrstuvwxyz012345";

describe("GuestPassView", () => {
  it("sends a broken pass link to the event code instead of a bare error", () => {
    const markup = renderToStaticMarkup(createElement(GuestPassView, { token: "undefined" }));

    expect(markup).toContain("This pass link didn&#x27;t open");
    expect(markup).toContain("Ask the event organizer for a new link");
    expect(markup).toContain("href=\"/open\"");
    expect(markup).toContain("Open with your event code");
    expect(markup).not.toContain("Copy code");
  });

  it("shows the fallback code in groups of four with a copy action so staff can read it back", () => {
    const markup = renderToStaticMarkup(createElement(GuestPassView, { token: VALID_TOKEN }));

    expect(markup).toContain("abcd efgh ijkl mnop qrst uvwx yz01 2345");
    expect(markup).toContain("Copy code");
    expect(markup).not.toContain("Open with your event code");
  });
});
