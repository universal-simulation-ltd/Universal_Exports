import { describe, it, expect } from "vitest";
import { projectSavedSince, unsavedSections } from "./unsavedWork";
import type { ProjectData } from "./projectStore";

describe("unsavedSections", () => {
  it("names every section that differs from the saved copy", () => {
    expect(unsavedSections({ a: { x: "1" }, b: { y: "2" } }, { a: { x: "1" } })).toEqual(["b"]);
    expect(unsavedSections({}, { a: { x: "1" } })).toEqual(["a"]);
  });

  it("ignores the order of the fields and a field typed in then emptied", () => {
    expect(unsavedSections({ a: { x: "1", y: "2" }, b: { z: "" } }, { a: { y: "2", x: "1" } })).toEqual([]);
  });
});

describe("projectSavedSince", () => {
  const project: ProjectData = { id: "p", name: "P", createdAt: "", role: "", forms: {}, lockedSections: [], savedSections: [], eboxyGenerated: false };
  const draft = { project, section: null };
  const at = new Date("2026-12-23T12:00:00Z");

  it("compares with that project's own saved time", () => {
    expect(projectSavedSince([{ ...project, savedAt: "2026-12-23T12:00:01Z" }], draft, at)).toBe(true);
    expect(projectSavedSince([{ ...project, savedAt: "2026-12-23T11:59:59Z" }], draft, at)).toBe(false);
    expect(projectSavedSince([{ ...project, id: "other", savedAt: "2026-12-24T00:00:00Z" }], draft, at)).toBe(false);
  });

  it("keeps the draft of a project never saved, or saved before the time was kept", () => {
    expect(projectSavedSince([], draft, at)).toBe(false);
    expect(projectSavedSince([project], draft, at)).toBe(false);
  });
});
