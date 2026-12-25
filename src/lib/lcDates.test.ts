import { describe, expect, it } from "vitest";
import { lcNotes, localToday } from "./lcDates";

const rules = (input: Parameters<typeof lcNotes>[0]) => lcNotes(input).map((n) => n.rule);

describe("letter of credit date reminders", () => {
  it("says nothing without dates, or with half-typed ones", () => {
    expect(lcNotes({ today: "2026-12-25" })).toEqual([]);
    expect(lcNotes({ today: "2026-12-25", expiry: "0002-05-01", shipped: "soon" })).toEqual([]);
  });

  it("counts 21 days from shipment, across a month end", () => {
    expect(lcNotes({ today: "2027-01-01", shipped: "2026-12-20", expiry: "2027-03-01" })).toEqual([
      { rule: "presentBy", date: "2027-01-10", ship: "2026-12-20", days: 21, left: 9 },
    ]);
  });

  it("never gives a presentation date after expiry, and takes the credit's own period", () => {
    const [note] = lcNotes({ today: "2027-01-01", shipped: "2026-12-30", expiry: "2027-01-05", presentationDays: "15" });
    expect(note).toMatchObject({ rule: "presentBy", date: "2027-01-05", days: 15 });
    expect(rules({ today: "2027-01-05", shipped: "2026-12-30", expiry: "2027-01-05" })).toEqual(["presentBy"]);
    expect(rules({ today: "2027-01-06", shipped: "2026-12-30", expiry: "2027-01-05" })).toEqual(["presentPassed", "expired"]);
  });

  it("notices a latest shipment date too close to expiry, until something has shipped", () => {
    expect(lcNotes({ today: "2027-01-01", latestShipment: "2027-03-01", expiry: "2027-03-11" })).toEqual([
      { rule: "tightWindow", latest: "2027-03-01", days: 21, left: 10 },
    ]);
    expect(rules({ today: "2027-01-01", latestShipment: "2027-03-01", expiry: "2027-03-22" })).toEqual([]);
  });

  it("notices dates in the wrong order and late shipment", () => {
    expect(rules({ today: "2026-01-01", issued: "2026-05-02", expiry: "2026-05-01" })).toEqual(["expiryBeforeIssue"]);
    expect(rules({ today: "2026-01-01", latestShipment: "2026-05-02", expiry: "2026-05-01" })).toEqual(["latestAfterExpiry"]);
    expect(rules({ today: "2026-04-01", shipped: "2026-04-20", latestShipment: "2026-04-10", expiry: "2026-06-01" })).toEqual(["shippedAfterLatest", "presentBy"]);
    expect(rules({ today: "2026-04-01", shipped: "2026-07-01", expiry: "2026-06-01" })).toEqual(["shippedAfterExpiry"]);
  });

  it("mentions an expiry 21 days off, not 22", () => {
    expect(rules({ today: "2026-05-01", expiry: "2026-05-22" })).toEqual(["expiresSoon"]);
    expect(rules({ today: "2026-05-01", expiry: "2026-05-23" })).toEqual([]);
  });

  it("reads today in local time", () => {
    expect(localToday(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
  });
});
