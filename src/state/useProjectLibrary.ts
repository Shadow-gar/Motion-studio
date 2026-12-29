import { create } from 'zustand';
import { createEmptyProject, isBlankProject } from '../core/project/createProject';
import { localProjectStorage } from '../infrastructure/storage/indexedDb';
import { ProjectDocumentSchema, type DeckId, type ProjectDocument } from '../types/project';
import { useStudioStore } from './useStudioStore';

/** Copy kept for this session, so projects still work when IndexedDB is unavailable. */
const memory = new Map<string, ProjectDocument>();

interface LibraryState {
  /** Saved projects that have something in them, newest first. */
  projects: ProjectDocument[];
  loaded: boolean;
  refresh: () => Promise<void>;
  load: (id: string) => Promise<ProjectDocument | undefined>;
  /** Saves a project without opening it. */
  store: (project: ProjectDocument) => Promise<void>;
  /** Saves the open project, then opens the given one on a deck. */
  openDocument: (project: ProjectDocument, deck: DeckId) => Promise<void>;
  open: (id: string, deck: DeckId) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
}

async function persist(project: ProjectDocument) {
  memory.set(project.id, project);
  try { await localProjectStorage.putProject(project); } catch { /* memory only */ }
}

export const useProjectLibrary = create<LibraryState>((set, get) => ({
  projects: [],
  loaded: false,
  refresh: async () => {
    const all = new Map(memory);
    try {
      for (const stored of await localProjectStorage.listProjects()) {
        const parsed = ProjectDocumentSchema.safeParse(stored);
        if (parsed.success) all.set(parsed.data.id, parsed.data);
      }
    } catch { /* memory only */ }
    const open = useStudioStore.getState().project;
    all.set(open.id, open);
    set({ projects: [...all.values()].filter((project) => !isBlankProject(project)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), loaded: true });
  },
  load: async (id) => {
    const open = useStudioStore.getState().project;
    if (open.id === id) return open;
    try {
      const parsed = ProjectDocumentSchema.safeParse(await localProjectStorage.getProject(id));
      if (parsed.success) return parsed.data;
    } catch { /* memory only */ }
    return memory.get(id);
  },
  store: async (project) => { await persist(project); await get().refresh(); },
  openDocument: async (project, deck) => {
    const studio = useStudioStore.getState();
    if (studio.project.id === project.id && studio.project === project) { studio.setActiveDeck(deck); return; }
    if (studio.project.id !== project.id && !isBlankProject(studio.project)) await persist(studio.project);
    useStudioStore.getState().replaceProject({ ...project, activeDeckId: deck });
  },
  open: async (id, deck) => {
    const project = await get().load(id);
    if (!project) return false;
    await get().openDocument(project, deck);
    return true;
  },
  remove: async (id) => {
    memory.delete(id);
    try { await localProjectStorage.deleteProject(id); } catch { /* memory only */ }
    const studio = useStudioStore.getState();
    if (studio.project.id === id) {
      await get().refresh();
      const next = get().projects.find((project) => project.id !== id) ?? createEmptyProject();
      studio.replaceProject({ ...next, activeDeckId: studio.project.activeDeckId });
    }
    await get().refresh();
  },
}));
