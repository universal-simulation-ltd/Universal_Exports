import { supabase } from './supabase'
import { GUEST_KEYS, clearGuest, readGuest, signedInUserId, writeGuest } from './guestStore'

export interface ProjectData {
  id: string
  name: string
  createdAt: string
  role: string
  forms: Record<string, Record<string, string>>
  lockedSections: string[]
  savedSections: string[]
  eboxyGenerated: boolean
  /** When it was last saved. Set by the store, never by the caller. */
  savedAt?: string
}

const readLocal = () => readGuest<ProjectData[]>(GUEST_KEYS.projects, [])

function toRow(userId: string, project: ProjectData, savedAt: string) {
  return {
    id: project.id,
    user_id: userId,
    name: project.name,
    role: project.role ?? '',
    forms: project.forms,
    locked_sections: project.lockedSections ?? [],
    saved_sections: project.savedSections ?? [],
    eboxy_generated: project.eboxyGenerated ?? false,
    updated_at: savedAt,
  }
}

/**
 * Projects drafted signed out in this browser move into the account the first
 * time it is signed in. Moving is not saving: each keeps its own saved time, or
 * unsaved work kept from before the sign-in would look older than it.
 */
async function moveGuestProjects(userId: string): Promise<void> {
  const local = readLocal()
  if (!local.length) return
  const { error } = await supabase.from('exports_projects').upsert(local.map((p) => toRow(userId, p, p.savedAt ?? p.createdAt)))
  if (error) console.error('Error moving this browser\'s projects to the account:', error)
  else clearGuest(GUEST_KEYS.projects)
}

/** Once the account has its own word on a project, this browser's unmoved copy must not be moved over it. */
function dropLocal(id: string): void {
  const local = readLocal()
  if (local.some((p) => p.id === id)) writeGuest(GUEST_KEYS.projects, local.filter((p) => p.id !== id))
}

/**
 * The saved projects, newest first, or null when they could not be read: never
 * an empty list then, which would say that nothing is saved. `owner` is the
 * account they are wanted for, when there is one.
 */
export async function loadProjects(owner: string | null = null): Promise<ProjectData[] | null> {
  const userId = await signedInUserId()
  if (owner && userId !== owner) return null
  if (!userId) return readLocal()
  await moveGuestProjects(userId)

  const { data, error } = await supabase
    .from('exports_projects')
    .select('*')
    .order('updated_at', { ascending: false })

  if (error) {
    console.error('Error loading projects:', error)
    return null
  }

  const projects: ProjectData[] = data.map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    role: row.role ?? '',
    forms: row.forms ?? {},
    lockedSections: row.locked_sections ?? [],
    savedSections: row.saved_sections ?? [],
    eboxyGenerated: row.eboxy_generated ?? false,
    savedAt: row.updated_at,
  }))
  // Any still here could not be moved this time.
  return [...projects, ...readLocal().filter((p) => !projects.some((q) => q.id === p.id))]
}

/** True once it is stored; false when it could not be. */
export async function saveProject(project: ProjectData): Promise<boolean> {
  const savedAt = new Date().toISOString()
  const userId = await signedInUserId()
  if (!userId) {
    // Signed out: this browser. Newest first, as the account's list is.
    const keep = readLocal().filter((p) => p.id !== project.id)
    return writeGuest(GUEST_KEYS.projects, [{ ...project, createdAt: readLocal().find((p) => p.id === project.id)?.createdAt ?? project.createdAt, savedAt }, ...keep])
  }

  const { error } = await supabase.from('exports_projects').upsert(toRow(userId, project, savedAt))
  if (error) console.error('Error saving project:', error)
  else dropLocal(project.id)
  return !error
}

export async function deleteProject(id: string): Promise<void> {
  if (!(await signedInUserId())) {
    writeGuest(GUEST_KEYS.projects, readLocal().filter((p) => p.id !== id))
    return
  }
  const { error } = await supabase.from('exports_projects').delete().eq('id', id)
  if (error) console.error('Error deleting project:', error)
  else dropLocal(id)
}

export function createProjectId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}
