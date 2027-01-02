import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ProjectData } from "@/lib/projectStore";

// Signed out unless a test signs in, so projects are kept in this browser (lib/guestStore.ts).
const account = vi.hoisted(() => ({ user: null as { id: string } | null, rows: [] as Record<string, unknown>[], down: false }));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: account.user && { user: account.user } } }) },
    from: () => ({
      select: () => ({ order: async () => (account.down ? { data: null, error: { message: "down" } } : { data: account.rows, error: null }) }),
      upsert: async (row: Record<string, unknown>) => { account.rows = [row]; return { error: null }; },
    }),
  },
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: account.user, loading: false }) }));
vi.mock("@/lib/i18n", () => {
  const t = (key: string) => key;
  return { useI18n: () => ({ t }) };
});
// The hooks that protect unsaved work: what they were last told, and what they offer.
const guard = vi.hoisted(() => ({
  warn: [] as boolean[],
  work: null as null | { unsaved: boolean; ready: boolean; owner: string | null; snapshot: () => unknown; savedSince: (v: unknown, at: Date) => boolean },
  renders: [] as { unsaved: boolean; section: string }[],
  offer: null as unknown,
}));
vi.mock("@unisim/sdk", () => ({
  BottomSheet: () => null,
  buttonClass: () => "u-btn",
  useLeaveWarning: (unsaved: boolean) => { guard.warn.push(unsaved); },
  useUnfinishedWork: (o: typeof guard.work) => { guard.work = o; return guard.offer; },
}));
const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/components/DocumentSidebar", () => ({
  default: ({ onSelect, savedSections }: { onSelect: (id: string) => void; savedSections: Set<string> }) => (
    <>
      <button onClick={() => onSelect("invoice")}>open invoice</button>
      <button onClick={() => onSelect("receipt")}>open receipt</button>
      <button onClick={() => onSelect("contacts")}>open contacts</button>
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
    onLockSection: (id: string) => void;
    onUnlockSection: (id: string) => void;
    onCancelEdit: (id: string) => void;
    onReceivedFilesChange: (id: string, names: string[]) => void;
    onStart: () => void;
    onAccept: () => void;
    editingSections: Set<string>;
    selectedDoc: string | null;
    formData: Record<string, string>;
    lockedSections: Set<string>;
    shownRef: { current: (id: string) => Record<string, string> };
  }) => {
    p.shownRef.current = (id): Record<string, string> => (id === "invoice" ? { counterparty: "Izmir Tekstil", notes: "Shown", amount: "" } : {});
    guard.renders.push({ unsaved: !!guard.work?.unsaved, section: p.selectedDoc ?? "" });
    return (
    <>
      <p data-testid="section">{p.selectedDoc}</p>
      <p data-testid="notes">{p.formData.notes}</p>
      <p data-testid="locked">{[...p.lockedSections].join(",")}</p>
      <p data-testid="editing">{[...p.editingSections].join(",")}</p>
      <button onClick={() => p.onLockSection("invoice")}>accept invoice</button>
      <button onClick={() => p.onUnlockSection("invoice")}>edit invoice</button>
      <button onClick={() => p.onCancelEdit("invoice")}>cancel invoice</button>
      <button onClick={() => p.onReceivedFilesChange("invoice", [])}>remove last file</button>
      <button onClick={() => p.onReceivedFilesChange("invoice", ["scan.pdf"])}>attach a file</button>
      <button onClick={p.onStart}>start</button>
      <button onClick={p.onAccept}>accept overview</button>
      <button onClick={() => p.onCancelEdit("project-overview")}>cancel overview</button>
      {p.savedProjects.map((project) => (
        <button key={project.id} onClick={() => p.onLoadProject(project)}>{project.name}</button>
      ))}
      <button onClick={() => p.onFieldChange("notes", "A note")}>type a note</button>
      <button onClick={p.onSave}>save</button>
    </>
    );
  },
}));

import Index from "./Index";
import { loadProjects, saveProject } from "@/lib/projectStore";

const openProject = async () => {
  render(<MemoryRouter><Index /></MemoryRouter>);
  fireEvent.click(await screen.findByText("Coffee"));
};
const press = (name: string) => fireEvent.click(screen.getByText(name));
const marks = () => document.querySelector("output")!.textContent;
const shown = (id: string) => screen.getByTestId(id).textContent;
const storedMarks = async () => (await loadProjects())![0].savedSections;

beforeEach(async () => {
    vi.restoreAllMocks();
    Object.values(toast).forEach((f) => f.mockClear());
    Object.assign(guard, { warn: [], work: null, renders: [], offer: null });
    localStorage.clear();
    Object.assign(account, { user: null, rows: [], down: false });
    await saveProject({
      id: "p1", name: "Coffee", createdAt: "2026-01-01T00:00:00Z", role: "seller",
      forms: { transaction: { drawer: "Acme" } },
      lockedSections: [], savedSections: ["transaction"], eboxyGenerated: false,
    });
});

const storageFull = () => vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });

describe("a locked document from the other side", () => {
  const locked = async (invoice: Record<string, string>) => {
    await saveProject({
      id: "p1", name: "Coffee", createdAt: "2026-01-01T00:00:00Z", role: "buyer",
      forms: { transaction: { drawer: "Acme" }, invoice },
      lockedSections: ["transaction", "invoice"], savedSections: ["transaction", "invoice"], eboxyGenerated: false,
    });
    await openProject();
    press("open invoice");
    expect(shown("locked")).toBe("transaction,invoice");
  };

  it("unlocks when its only file is removed, here and in the stored project", async () => {
    await locked({ attachedFileName: "scan.pdf" });
    press("remove last file");
    expect(shown("locked")).toBe("transaction");
    await waitFor(async () => expect((await loadProjects())![0].lockedSections).toEqual(["transaction"]));
    expect((await loadProjects())![0].forms.invoice.attachedFileName).toBe("");
    expect(guard.work!.unsaved).toBe(false);
  });

  it("stays locked without a file while it has its number and date", async () => {
    await locked({ attachedFileName: "scan.pdf", referenceNo: "INV-1", date: "2026-01-01" });
    press("remove last file");
    await waitFor(async () => expect((await loadProjects())![0].forms.invoice.attachedFileName).toBe(""));
    expect(shown("locked")).toBe("transaction,invoice");
    expect((await loadProjects())![0].lockedSections).toEqual(["transaction", "invoice"]);
  });

  it("keeps the name of a file added while it is locked", async () => {
    await locked({ referenceNo: "INV-1", date: "2026-01-01" });
    press("attach a file");
    await waitFor(async () => expect((await loadProjects())![0].forms.invoice.attachedFileName).toBe("scan.pdf"));
    expect(shown("locked")).toBe("transaction,invoice");
  });
});

describe("a section's saved mark", () => {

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
    await waitFor(async () => expect((await loadProjects())![0].forms.invoice).toMatchObject({ notes: "A note" }));
    expect(await storedMarks()).toEqual(["transaction", "invoice"]);
  });

  it.each([["save", ["save"]], ["lock", ["accept invoice"]], ["unsaved question", ["open receipt", "unsaved.save"]]])(
    "keeps what the form showed, but never over what was typed (%s)", async (_, presses) => {
      await openProject();
      press("open invoice");
      press("type a note");
      presses.forEach(press);
      await waitFor(async () => expect((await loadProjects())![0].forms.invoice).toEqual({ notes: "A note", counterparty: "Izmir Tekstil", ...(presses[0] === "accept invoice" && { calc: "2" }) }));
      await waitFor(() => expect(guard.work!.unsaved).toBe(false));
    });

  it("is not given when the project could not be stored", async () => {
    await openProject();
    press("open invoice");
    press("type a note");
    const full = storageFull();
    press("save");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("toast.saveFailed"));
    expect(marks()).toBe("transaction");
    expect(guard.work!.unsaved).toBe(true);
    press("accept invoice");
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    expect(shown("locked")).toBe("");
    expect(toast.success).not.toHaveBeenCalled();
    full.mockRestore();
    press("accept invoice");
    await waitFor(() => expect(shown("locked")).toBe("invoice"));
    expect(guard.work!.unsaved).toBe(false);
  });

  it("is not given to a new project's overview by backing out after the save failed", async () => {
    render(<MemoryRouter><Index /></MemoryRouter>);
    await screen.findByText("Coffee");
    press("start");
    const full = storageFull();
    press("accept overview");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    // Never locked, so there is no edit to back out of (MainContent then shows Accept alone).
    expect(shown("editing")).toBe("");
    press("cancel overview");
    expect(shown("locked")).toBe("");
    full.mockRestore();
    press("accept overview");
    await waitFor(() => expect(shown("locked")).toBe("project-overview"));
    expect((await loadProjects())![0].lockedSections).toEqual(["project-overview"]);
  });

  it("comes back on Cancel only while the stored project still has the section locked", async () => {
    await openProject();
    press("open invoice");
    press("accept invoice");
    await waitFor(() => expect(shown("locked")).toBe("invoice"));
    press("edit invoice");
    press("cancel invoice");
    expect(shown("locked")).toBe("invoice");
    // Another section saved mid-edit stores this one unlocked.
    press("edit invoice");
    press("open receipt");
    press("save");
    await waitFor(async () => expect((await loadProjects())![0].lockedSections).toEqual([]));
    press("cancel invoice");
    expect(shown("locked")).toBe("");
    expect(shown("editing")).toBe("");
  });

  it("keeps the section open when saving from the question fails", async () => {
    await openProject();
    press("open invoice");
    press("type a note");
    press("open receipt");
    storageFull();
    press("unsaved.save");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(shown("section")).toBe("invoice");
    expect(shown("notes")).toBe("A note");
  });
});

describe("unsaved typing", () => {
  const draft = () => ({
    project: {
      id: "p1", name: "Coffee", createdAt: "2026-01-01T00:00:00Z", role: "seller",
      forms: { transaction: { drawer: "Acme" }, invoice: { notes: "Lost note" } },
      lockedSections: [], savedSections: ["transaction"], eboxyGenerated: false,
    },
    section: "invoice",
  });

  it("is guarded from the first letter until it is saved", async () => {
    await openProject();
    expect(guard.work).toMatchObject({ unsaved: false, ready: true, owner: null });
    press("open invoice");
    press("type a note");
    expect(guard.warn[guard.warn.length - 1]).toBe(true);
    expect(guard.work!.snapshot()).toMatchObject({ section: "invoice", project: { id: "p1", forms: { invoice: { notes: "A note" } } } });
    press("save");
    await waitFor(() => expect(guard.work!.unsaved).toBe(false));
    expect(guard.warn[guard.warn.length - 1]).toBe(false);
  });

  it("is still guarded from Contacts, which opens without asking", async () => {
    await openProject();
    press("open invoice");
    press("type a note");
    press("open contacts");
    expect(shown("section")).toBe("contacts");
    expect(guard.work!.unsaved).toBe(true);
    expect(guard.work!.snapshot()).toMatchObject({ section: "invoice" });
  });

  it("has stopped being unsaved by the time Discard closes the section", async () => {
    await openProject();
    press("open invoice");
    press("type a note");
    press("open receipt");
    guard.renders = [];
    press("unsaved.discard");
    expect(shown("section")).toBe("receipt");
    expect(guard.renders.filter((r) => r.section !== "invoice").every((r) => !r.unsaved)).toBe(true);
    expect(guard.work!.unsaved).toBe(false);
  });

  it("comes back in its section, still unsaved, when it is restored", async () => {
    guard.offer = { savedAt: new Date(), value: draft(), restore: async () => draft(), dismiss: vi.fn() };
    render(<MemoryRouter><Index /></MemoryRouter>);
    await screen.findByText("Coffee");
    press("draft.restore");
    await waitFor(() => expect(shown("notes")).toBe("Lost note"));
    expect(shown("section")).toBe("invoice");
    expect(marks()).toBe("transaction");
    expect(guard.work!.unsaved).toBe(true);
  });

  describe("when the account's projects can't be read", () => {
    const row = (updated_at: string) => ({
      id: "p1", name: "Coffee", created_at: "2026-01-01T00:00:00Z", updated_at, role: "seller",
      forms: { transaction: { drawer: "Acme" }, invoice: { terms: "30 days" } }, locked_sections: [], saved_sections: ["transaction", "invoice"],
    });
    const reopen = async () => {
      localStorage.clear();
      Object.assign(account, { user: { id: "ann" }, down: true });
      guard.offer = { savedAt: new Date("2026-06-01"), value: draft(), restore: async () => draft(), dismiss: vi.fn() };
      vi.spyOn(console, "error").mockImplementation(() => {});
      render(<MemoryRouter><Index /></MemoryRouter>);
      await waitFor(() => expect(console.error).toHaveBeenCalled());
    };
    const online = () => { account.down = false; };

    it("waits for them before offering, so Discard goes back to what was saved", async () => {
      account.rows = [row("2026-05-01T00:00:00Z")];
      await reopen();
      expect(guard.work!.ready).toBe(false);
      expect(screen.queryByText("draft.restore")).toBeNull();
      online();
      fireEvent.click(await screen.findByText("draft.restore", {}, { timeout: 8000 }));
      await waitFor(() => expect(shown("notes")).toBe("Lost note"));
      guard.offer = null;
      press("open receipt");
      press("unsaved.discard");
      expect(guard.work!.unsaved).toBe(false);
      expect(guard.work!.snapshot()).toMatchObject({ project: { forms: { invoice: { terms: "30 days" } } } });
    }, 12_000);

    it("still keeps a copy of what is typed meanwhile, and never offers one older than the save", async () => {
      account.rows = [row("2026-07-01T00:00:00Z")];
      await reopen();
      press("start");
      press("type a note");
      expect(guard.work!.ready).toBe(true);
      expect(screen.queryByText("draft.restore")).toBeNull();
      online();
      await screen.findByText("Coffee", {}, { timeout: 8000 });
      expect(screen.queryByText("draft.restore")).toBeNull();
    }, 12_000);

    it("keeps the list it has when only a later read fails", async () => {
      account.rows = [row("2026-05-01T00:00:00Z")];
      account.user = { id: "ann" };
      localStorage.clear();
      await openProject();
      press("open invoice");
      account.down = true;
      vi.spyOn(console, "error").mockImplementation(() => {});
      press("save");
      await waitFor(() => expect(console.error).toHaveBeenCalled());
      expect(screen.getByText("Coffee")).toBeTruthy();
      expect(guard.work!.ready).toBe(true);
    });
  });

  it("can be turned down", async () => {
    const dismiss = vi.fn();
    guard.offer = { savedAt: new Date(), value: draft(), restore: async () => draft(), dismiss };
    render(<MemoryRouter><Index /></MemoryRouter>);
    fireEvent.click(await screen.findByText("unsaved.discard"));
    expect(dismiss).toHaveBeenCalled();
  });

  it("is dropped when the project was saved after it", async () => {
    await openProject();
    expect(guard.work!.savedSince(draft(), new Date(Date.now() - 60_000))).toBe(true);
    expect(guard.work!.savedSince(draft(), new Date(Date.now() + 60_000))).toBe(false);
  });
});
