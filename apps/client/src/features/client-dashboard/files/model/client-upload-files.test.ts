import { describe, expect, it } from "vitest";
import { uploadableClientFiles } from "./client-upload-files";

const file = (name: string) => new File(["x"], name);

describe("uploadableClientFiles (UAT 7.3)", () => {
  it("keeps accepted files, names the refused ones with the accepted types, and takes one file for a requirement", () => {
    const result = uploadableClientFiles([file("logo.png"), file("guests.xlsx"), file("logo.svg")]);
    expect(result.files.map((item) => item.name)).toEqual(["logo.png", "guests.xlsx"]);
    expect(result.unsupportedMessage).toBe("logo.svg isn't an accepted file type. Upload .pdf, .docx, .xlsx, .jpg, .jpeg, .png.");
    expect(uploadableClientFiles([file("a.png"), file("b.pdf")], "guest_list").files.map((item) => item.name)).toEqual(["a.png"]);
    expect(uploadableClientFiles([file("a.exe"), file("b.zip")]).unsupportedMessage).toMatch(/^a\.exe, b\.zip aren't accepted file types/);
    expect(uploadableClientFiles([file("a.pdf")]).unsupportedMessage).toBeNull();
  });
});
