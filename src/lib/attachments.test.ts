import { describe, it, expect } from "vitest";
import {
  ATTACHMENT_MAX_BYTES,
  attachmentError,
  attachmentFolder,
  attachmentProblem,
  attachmentType,
  isAttachmentPath,
  projectAttachmentFolder,
  safeAttachmentName,
} from "./attachments";
import { hostedExportPath } from "./hostedPaths";

describe("what can be attached", () => {
  it("takes PDFs and pictures, by extension", () => {
    expect(attachmentType("Invoice 12.PDF")).toBe("application/pdf");
    expect(attachmentType("scan.jpeg")).toBe("image/jpeg");
    expect(attachmentProblem({ name: "po.webp", size: 1000 })).toBeNull();
  });

  it("refuses anything a browser could run, whatever it is called", () => {
    for (const name of ["page.html", "logo.svg", "run.js", "invoice.pdf.exe", "noextension", "a.htm", "list.xlsx", "po.docx"]) {
      expect(attachmentProblem({ name, size: 10 }), name).toBe("wrongType");
    }
  });

  it("refuses an empty file and one over 10 MB", () => {
    expect(attachmentProblem({ name: "a.pdf", size: 0 })).toBe("empty");
    expect(attachmentProblem({ name: "a.pdf", size: ATTACHMENT_MAX_BYTES })).toBeNull();
    expect(attachmentProblem({ name: "a.pdf", size: ATTACHMENT_MAX_BYTES + 1 })).toBe("tooLarge");
  });
});

describe("where an attachment is kept", () => {
  const folder = attachmentFolder("org-1", "user-1", "proj1", "invoice");

  it("starts with the company and the app, as the server requires", () => {
    expect(folder).toBe("org-1/exports/attachments/user-1/proj1/invoice/");
    expect(folder.startsWith(projectAttachmentFolder("org-1", "user-1", "proj1"))).toBe(true);
  });

  it("cannot be steered out of its folder by an id or a file name", () => {
    expect(attachmentFolder("org-1", "user-1", "../../other", "a/b")).toBe("org-1/exports/attachments/user-1/other/a-b/");
    expect(safeAttachmentName("../../etc/pass wd.PDF")).toBe("etc-pass-wd.pdf");
    expect(safeAttachmentName("фактура.pdf")).toBe("x.pdf");
  });

  it("is told apart from an agreement backup", () => {
    expect(isAttachmentPath(`${folder}abc-invoice.pdf`)).toBe(true);
    expect(isAttachmentPath(hostedExportPath("org-1", "abc", "attachments.pdf"))).toBe(false);
    expect(isAttachmentPath("pending")).toBe(false);
    expect(isAttachmentPath(null)).toBe(false);
  });
});

describe("what a refusal means", () => {
  it("maps the server's answers", () => {
    expect(attachmentError("no_org")).toBe("noCompany");
    expect(attachmentError("no_credits")).toBe("full");
    expect(attachmentError("storage_full")).toBe("full");
    expect(attachmentError("not_authenticated")).toBe("signIn");
    expect(attachmentError("unsupported_type")).toBe("failed");
    expect(attachmentError(undefined)).toBe("failed");
  });
});
