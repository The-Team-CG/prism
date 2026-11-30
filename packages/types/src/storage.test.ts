import { describe, expect, it } from "vitest";
import { CLIENT_DOCUMENT_UPLOAD_EXTENSIONS, hasAcceptedUploadExtension, uploadAcceptAttribute, uploadExtensionsLabel } from "./storage.js";

describe("client upload file types (UAT 7.3)", () => {
  it("lists the accepted extensions for the picker and for people, and checks a file name against them", () => {
    expect(uploadAcceptAttribute(CLIENT_DOCUMENT_UPLOAD_EXTENSIONS)).toBe(".pdf,.docx,.xlsx,.jpg,.jpeg,.png");
    expect(uploadExtensionsLabel(CLIENT_DOCUMENT_UPLOAD_EXTENSIONS)).toBe(".pdf, .docx, .xlsx, .jpg, .jpeg, .png");
    expect(hasAcceptedUploadExtension("Guest List.XLSX", CLIENT_DOCUMENT_UPLOAD_EXTENSIONS)).toBe(true);
    expect(hasAcceptedUploadExtension("logo.svg", CLIENT_DOCUMENT_UPLOAD_EXTENSIONS)).toBe(false);
    expect(hasAcceptedUploadExtension("pdf", CLIENT_DOCUMENT_UPLOAD_EXTENSIONS)).toBe(false);
  });
});
