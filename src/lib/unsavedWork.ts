import type { ProjectData } from "./projectStore";

// What in the open project is not saved yet, and the copy of it kept on this
// device (the SDK's useUnfinishedWork, wired up in pages/Index.tsx).

type Forms = ProjectData["forms"];

/** The copy: the whole project, and the section that was open. */
export interface ProjectDraft {
  project: ProjectData;
  section: string | null;
}

/** Field by field: the database hands a section's fields back in its own order, and an emptied field is an empty one. */
function sameFields(a: Record<string, string> = {}, b: Record<string, string> = {}): boolean {
  return Object.keys({ ...a, ...b }).every((k) => (a[k] ?? "") === (b[k] ?? ""));
}

/** The sections whose fields differ from the saved copy. */
export function unsavedSections(forms: Forms, savedForms: Forms): string[] {
  return Object.keys({ ...savedForms, ...forms }).filter((id) => !sameFields(forms[id], savedForms[id]));
}

/** True when the project was saved after this copy was made, so the copy has nothing to add. */
export function projectSavedSince(projects: ProjectData[], draft: ProjectDraft, draftAt: Date): boolean {
  const savedAt = projects.find((p) => p.id === draft.project.id)?.savedAt;
  return !!savedAt && new Date(savedAt) > draftAt;
}
