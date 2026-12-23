import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ProjectData } from "@/lib/projectStore";

// Signed out, so projects are kept in this browser (lib/guestStore.ts).
vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/lib/i18n", () => {
  const t = (key: string) => key;
  return { useI18n: () => ({ t }) };
});
vi.mock("@unisim/sdk", () => ({ BottomSheet: () => null, buttonClass: () => "u-btn" }));
vi.mock("@/components/DocumentSidebar", () => ({
  default: ({ onSelect, savedSections }: { onSelect: (id: string) => void; savedSections: Set<string> }) => (
    <>
      <button onClick={() => onSelect("invoice")}>open invoice</button>
      <button onClick={() => onSelect("receipt")}>open receipt</button>
      <output>{[...savedSections].join(",")}</output>
    </>
  ),
}));
vi.mock("@/components/MainContent", () => ({
  default: (p: {
    savedProjects: ProjectData[];
    onLoadProject: (project: ProjectData) => void;
    onFieldChange: (field: string, value: string) => void;
    onSave: () => void;
  }) => (
    <>
      {p.savedProjects.map((project) => (
        <button key={project.id} onClick={() => p.onLoadProject(project)}>{project.name}</button>
      ))}
      <button onClick={() => p.onFieldChange("notes", "A note")}>type a note</button>
      <button onClick={p.onSave}>save</button>
    </>
  ),
}));

import Index from "./Index";
import { loadProjects, saveProject } from "@/lib/projectStore";

const openProject = async () => {
  render(<MemoryRouter><Index /></MemoryRouter>);
  fireEvent.click(await screen.findByText("Coffee"));
};
const press = (name: string) => fireEvent.click(screen.getByText(name));
const marks = () => screen.getByRole("status").textContent;
const storedMarks = async () => (await loadProjects())[0].savedSections;

describe("a section's saved mark", () => {
  beforeEach(async () => {
    localStorage.clear();
    await saveProject({
      id: "p1", name: "Coffee", createdAt: "2026-01-01T00:00:00Z", role: "seller",
      forms: { transaction: { drawer: "Acme" } },
      lockedSections: [], savedSections: ["transaction"], eboxyGenerated: false,
    });
  });

  it("is stored by the save that makes it, and is there when the project is opened again", async () => {
    await openProject();
    press("open invoice");
    press("save");
    await waitFor(async () => expect(await storedMarks()).toEqual(["transaction", "invoice"]));
    cleanup();
    await openProject();
    expect(marks()).toBe("transaction,invoice");
  });

  it("is stored when the save comes from the unsaved changes question", async () => {
    await openProject();
    press("open invoice");
    press("type a note");
    press("open receipt");
    press("unsaved.save");
    await waitFor(async () => expect(await storedMarks()).toEqual(["transaction", "invoice"]));
  });

  it("is stored once however often the section is saved", async () => {
    await openProject();
    press("open invoice");
    press("save");
    press("type a note");
    press("save");
    await waitFor(async () => expect((await loadProjects())[0].forms.invoice).toEqual({ notes: "A note" }));
    expect(await storedMarks()).toEqual(["transaction", "invoice"]);
  });
});
