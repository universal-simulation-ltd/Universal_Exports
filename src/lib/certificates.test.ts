import { describe, expect, it } from "vitest";
import { certificateEnglishName, certificateState, isRecorded, parseCertificates, type ShipmentCertificate } from "./certificates";

const cert = (over: Partial<ShipmentCertificate> = {}): ShipmentCertificate => ({ id: "c1", kind: "health", reference: "", issuer: "", issued: "", expires: "", ...over });

describe("parseCertificates", () => {
  it("reads what was stored and drops what it cannot use", () => {
    const raw = JSON.stringify([
      { id: "c1", kind: "phyto", reference: "PH-1", issuer: "APHA", issued: "2027-01-02", expires: "2027-01-16" },
      { id: "c2", kind: "made-up", name: "Halal certificate", issued: "02/01/2027" },
      { kind: "health" },
      "text",
    ]);
    expect(parseCertificates(raw)).toEqual([
      { id: "c1", kind: "phyto", reference: "PH-1", issuer: "APHA", issued: "2027-01-02", expires: "2027-01-16" },
      { id: "c2", kind: "other", name: "Halal certificate", reference: "", issuer: "", issued: "", expires: "" },
    ]);
  });

  it("reads nothing from text that is not a list", () => {
    expect(parseCertificates("{")).toEqual([]);
    expect(parseCertificates(undefined)).toEqual([]);
  });
});

describe("certificateEnglishName", () => {
  it("uses the person's own name only for the other kind", () => {
    expect(certificateEnglishName(cert({ kind: "other", name: " Halal certificate " }))).toBe("Halal certificate");
    expect(certificateEnglishName(cert({ kind: "other" }))).toBe("Certificate");
    expect(certificateEnglishName(cert({ kind: "health", name: "ignored" }))).toBe("Health certificate");
  });
});

describe("isRecorded", () => {
  it("needs a number or the day it was issued", () => {
    expect(isRecorded(cert())).toBe(false);
    expect(isRecorded(cert({ issuer: "APHA" }))).toBe(false);
    expect(isRecorded(cert({ reference: "HC-9" }))).toBe(true);
    expect(isRecorded(cert({ issued: "2027-01-02" }))).toBe(true);
  });
});

describe("certificateState", () => {
  it("is good on its last day and expired the day after", () => {
    expect(certificateState(cert({ expires: "2027-01-10" }), "2027-01-10")).toBe("ok");
    expect(certificateState(cert({ expires: "2027-01-10" }), "2027-01-11")).toBe("expired");
  });

  it("flags one that runs out before the goods arrive", () => {
    expect(certificateState(cert({ expires: "2027-01-10" }), "2027-01-01", "2027-01-12")).toBe("expiresBeforeArrival");
    expect(certificateState(cert({ expires: "2027-01-10" }), "2027-01-01", "2027-01-10")).toBe("ok");
    expect(certificateState(cert({ expires: "2027-01-10" }), "2027-01-01", "not a date")).toBe("ok");
  });

  it("never flags one with no expiry day", () => {
    expect(certificateState(cert(), "2027-01-11", "2027-02-01")).toBe("ok");
  });
});
