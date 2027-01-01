import { describe, it, expect } from "vitest";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_MAX_BYTES,
  attachmentContentFits,
  attachmentError,
  attachmentFolder,
  attachmentKind,
  attachmentProblem,
  attachmentType,
  isAttachmentPath,
  projectAttachmentFolder,
  safeAttachmentName,
} from "./attachments";
import { hostedExportPath } from "./hostedPaths";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

describe("what can be attached", () => {
  it("takes PDFs and pictures, by extension", () => {
    expect(attachmentType("Invoice 12.PDF")).toBe("application/pdf");
    expect(attachmentType("scan.jpeg")).toBe("image/jpeg");
    expect(attachmentProblem({ name: "po.webp", size: 1000 })).toBeNull();
  });

  it("refuses anything a browser could run, whatever it is called", () => {
    for (const name of ["page.html", "logo.svg", "run.js", "invoice.pdf.exe", "noextension", "a.htm"]) {
      expect(attachmentProblem({ name, size: 10 }), name).toBe("wrongType");
    }
  });

  it("takes Word and Excel files, .docx and .xlsx only", () => {
    expect(attachmentType("Contract.DOCX")).toBe(DOCX);
    expect(attachmentType("packing list.xlsx")).toBe(XLSX);
    expect(attachmentProblem({ name: "po.docx", size: 10 })).toBeNull();
    expect(attachmentProblem({ name: "list.xlsx", size: 10 })).toBeNull();
    for (const name of ["old.doc", "old.xls", "macros.docm", "macros.xlsm", "form.dotx", "form.xltx", "fast.xlsb", "slides.pptx", "list.xlsx.exe"]) {
      expect(attachmentProblem({ name, size: 10 }), name).toBe("wrongType");
    }
  });

  it("goes by the name when the browser gives no type, and refuses a type that is not the file's", () => {
    // Windows with no Office installed, and some phones, report nothing.
    expect(attachmentProblem({ name: "po.docx", size: 10, type: "" })).toBeNull();
    expect(attachmentProblem({ name: "po.docx", size: 10, type: DOCX })).toBeNull();
    expect(attachmentProblem({ name: "list.xlsx", size: 10, type: "application/zip" })).toBeNull();
    expect(attachmentProblem({ name: "list.xlsx", size: 10, type: "application/octet-stream" })).toBeNull();
    // A macro-enabled or old file under a new name, where the browser knows better.
    expect(attachmentProblem({ name: "list.xlsx", size: 10, type: "application/vnd.ms-excel.sheet.macroEnabled.12" })).toBe("wrongType");
    expect(attachmentProblem({ name: "po.docx", size: 10, type: "application/msword" })).toBe("wrongType");
    expect(attachmentProblem({ name: "po.docx", size: 10, type: XLSX })).toBe("wrongType");
    expect(attachmentProblem({ name: "po.docx", size: 10, type: "text/html" })).toBe("wrongType");
    // PDFs and pictures are as before: the name decides, whatever the browser says.
    expect(attachmentProblem({ name: "a.pdf", size: 10, type: "application/x-pdf" })).toBeNull();
  });

  it("offers them in the picker, by extension and by type", () => {
    const accept = ATTACHMENT_ACCEPT.split(",");
    for (const entry of [".pdf", ".jpg", ".png", ".webp", ".docx", ".xlsx", DOCX, XLSX]) expect(accept, entry).toContain(entry);
    for (const entry of [".doc", ".xls", ".docm", ".xlsm"]) expect(accept, entry).not.toContain(entry);
  });

  it("looks inside a Word or Excel file: a zip, with no macros", async () => {
    const zip = [0x50, 0x4b, 0x03, 0x04];
    const named = (name: string, parts: BlobPart[]) => Object.assign(new Blob(parts), { name });
    expect(await attachmentContentFits(named("po.docx", [new Uint8Array(zip), "word/document.xml"]))).toBe(true);
    expect(await attachmentContentFits(named("list.xlsx", [new Uint8Array(zip), "xl/workbook.xml"]))).toBe(true);
    // A .xlsm given a new name.
    expect(await attachmentContentFits(named("list.xlsx", [new Uint8Array(zip), "xl/vbaProject.bin"]))).toBe(false);
    // A page of HTML, and an old .doc, given a new name.
    expect(await attachmentContentFits(named("po.docx", ["<html><script>alert(1)</script>"]))).toBe(false);
    expect(await attachmentContentFits(named("po.docx", [new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])]))).toBe(false);
    expect(await attachmentContentFits(named("po.docx", ["PK"]))).toBe(false);
    // PDFs and pictures are not looked into.
    expect(await attachmentContentFits(named("a.pdf", ["anything"]))).toBe(true);
  });

  it("gives Word and Excel files their own icon", () => {
    expect(attachmentKind("po.DOCX")).toBe("word");
    expect(attachmentKind("list.xlsx")).toBe("sheet");
    expect(attachmentKind("a.pdf")).toBe("other");
    expect(attachmentKind(null)).toBe("other");
  });

  it("refuses an empty file and one over 10 MB", () => {
    expect(attachmentProblem({ name: "a.pdf", size: 0 })).toBe("empty");
    expect(attachmentProblem({ name: "a.pdf", size: ATTACHMENT_MAX_BYTES })).toBeNull();
    expect(attachmentProblem({ name: "a.pdf", size: ATTACHMENT_MAX_BYTES + 1 })).toBe("tooLarge");
    expect(attachmentProblem({ name: "a.xlsx", size: ATTACHMENT_MAX_BYTES })).toBeNull();
    expect(attachmentProblem({ name: "a.docx", size: ATTACHMENT_MAX_BYTES + 1 })).toBe("tooLarge");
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
