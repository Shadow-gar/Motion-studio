import { create } from 'zustand';
import { createEmptyProject, getActiveSequence } from '../core/project/createProject';
import { findClip } from '../core/timeline/operations';
import { applyProjectCommand, type ProjectCommand } from '../core/commands/projectCommands';
import { pushHistory, redoHistory, undoHistory, type HistoryState } from '../core/history/commandHistory';
import type { DeckId, MediaAsset, ProjectDocument, TimelineTrack } from '../types/project';

interface StudioState {
  project: ProjectDocument;
  selectedClipId: string | null;
  selectedTrackId: string | null;
  hydrated: boolean;
  saveState: 'saving' | 'saved' | 'error' | 'local-only';
  lastSavedAt: string | null;
  lastError: string | null;
  history: HistoryState;
  canUndo: boolean;
  canRedo: boolean;
  /** Project the program monitor should start playing as soon as it shows it. */
  playRequest: string | null;
  requestPlayback: (projectId: string) => void;
  consumePlayRequest: () => void;
  /** Records an undo step for a project that was changed while another one was open. */
  stashHistory: (projectId: string, snapshot: ProjectDocument) => void;
  replaceProject: (project: ProjectDocument) => void;
  setHydrated: (value: boolean) => void;
  setSaveState: (state: StudioState['saveState'], error?: string) => void;
  setActiveDeck: (id: DeckId) => void;
  renameProject: (name: string) => void;
  setPlayheadFrame: (frame: number) => void;
  addImportedAsset: (asset: MediaAsset) => void;
  addTimelineTrack: (kind: TimelineTrack['kind']) => void;
  updateTrack: (trackId: string, patch: Partial<Pick<TimelineTrack, 'muted' | 'locked' | 'visible' | 'name'>>) => void;
  selectClip: (id: string | null, trackId?: string | null) => void;
  splitSelectedClip: () => void;
  deleteSelectedClip: () => void;
  updateSelectedClip: (patch: Record<string, unknown>) => void;
  addTextOverlay: (content: string) => void;
  runCommands: (commands: ProjectCommand[]) => void;
  undo: () => void;
  redo: () => void;
}

const touch = (project: ProjectDocument) => ({ ...project, updatedAt: new Date().toISOString() });
/** Undo history of the projects that are not open, so switching projects keeps it. */
const histories = new Map<string, HistoryState>();

export const useStudioStore = create<StudioState>((set, get) => ({
  project: createEmptyProject(), selectedClipId: null, selectedTrackId: null, hydrated: false,
  saveState: 'saving', lastSavedAt: null, lastError: null,
  history: { past: [], future: [] }, canUndo: false, canRedo: false,
  playRequest: null,
  requestPlayback: (playRequest) => set({ playRequest }),
  consumePlayRequest: () => set({ playRequest: null }),
  stashHistory: (projectId, snapshot) => { histories.set(projectId, pushHistory(histories.get(projectId) ?? { past: [], future: [] }, snapshot)); },
  replaceProject: (project) => {
    const state = get();
    if (state.hydrated) histories.set(state.project.id, state.history);
    const history = histories.get(project.id) ?? { past: [], future: [] };
    set({ project, selectedClipId: null, selectedTrackId: null, history, canUndo: history.past.length > 0, canRedo: history.future.length > 0 });
  },
  setHydrated: (hydrated) => set({ hydrated }),
  setSaveState: (saveState, error) => set({ saveState, lastError: error ?? null, ...(saveState === 'saved' ? { lastSavedAt: new Date().toISOString() } : {}) }),
  setActiveDeck: (id) => set((state) => ({ project: touch({ ...state.project, activeDeckId: id }) })),
  renameProject: (name) => {
    const clean = name.trim(); if (!clean) return;
    const state = get(); if (state.project.name === clean) return;
    const history = pushHistory(state.history, state.project);
    const { project } = applyProjectCommand(state.project, { type: 'project.rename', name: clean });
    set({ project, history, canUndo: history.past.length > 0, canRedo: false });
  },
  setPlayheadFrame: (frame) => set((state) => ({ project: applyProjectCommand(state.project, { type: 'timeline.set-playhead', frame }).project })),
  addImportedAsset: (asset) => {
    const state = get(); const history = pushHistory(state.history, state.project);
    let project = applyProjectCommand(state.project, { type: 'timeline.add-media', asset }).project;
    const sequence = getActiveSequence(project);
    const track = sequence.tracks.find((item) => item.clips.some((clip) => clip.mediaId === asset.id));
    const clip = track?.clips.find((item) => item.mediaId === asset.id);
    // Move to the new clip so it shows in the monitor straight away.
    if (clip) project = applyProjectCommand(project, { type: 'timeline.set-playhead', frame: clip.startFrame }).project;
    set({ project, selectedClipId: clip?.id ?? null, selectedTrackId: track?.id ?? null, history, canUndo: true, canRedo: false });
  },
  addTimelineTrack: (kind) => {
    const state = get(); const history = pushHistory(state.history, state.project); const project = applyProjectCommand(state.project, { type: 'timeline.add-track', kind }).project;
    const track = getActiveSequence(project).tracks.at(-1);
    set({ project, selectedTrackId: track?.id ?? null, history, canUndo: true, canRedo: false });
  },
  updateTrack: (trackId, patch) => {
    const state = get(); const sequence = getActiveSequence(state.project);
    const current = sequence.tracks.find((track) => track.id === trackId); if (!current) return;
    const history = pushHistory(state.history, state.project); const project = structuredClone(state.project);
    const target = getActiveSequence(project).tracks.find((track) => track.id === trackId); if (!target) return;
    Object.assign(target, patch); project.updatedAt = new Date().toISOString();
    set({ project, history, canUndo: true, canRedo: false });
  },
  selectClip: (id, trackId = null) => set({ selectedClipId: id, selectedTrackId: trackId }),
  splitSelectedClip: () => {
    const state = get(); if (!state.selectedClipId) return;
    const sequence = getActiveSequence(state.project); const item = findClip(state.project, state.selectedClipId);
    if (!item || sequence.playheadFrame <= item.clip.startFrame || sequence.playheadFrame >= item.clip.startFrame + item.clip.durationFrames) return;
    const history = pushHistory(state.history, state.project); const project = applyProjectCommand(state.project, { type: 'timeline.split-clip', clipId: state.selectedClipId, atFrame: sequence.playheadFrame }).project;
    const targetTrack = getActiveSequence(project).tracks.find((track) => track.id === item.track.id);
    const newClip = targetTrack?.clips.find((clip) => clip.startFrame === sequence.playheadFrame && clip.mediaId === item.clip.mediaId);
    set({ project, selectedClipId: newClip?.id ?? state.selectedClipId, selectedTrackId: item.track.id, history, canUndo: true, canRedo: false });
  },
  updateSelectedClip: (patch) => {
    const state = get(); if (!state.selectedClipId) return;
    const history = pushHistory(state.history, state.project);
    const project = structuredClone(state.project);
    for (const track of getActiveSequence(project).tracks) { const clip = track.clips.find((item) => item.id === state.selectedClipId); if (clip) { Object.assign(clip, patch); break; } }
    project.updatedAt = new Date().toISOString();
    set({ project, history, canUndo: true, canRedo: false });
  },
  addTextOverlay: (content) => {
    const clean = content.trim(); if (!clean) return;
    const state = get(); const history = pushHistory(state.history, state.project); const project = structuredClone(state.project); const sequence = getActiveSequence(project);
    let track = sequence.tracks.find((item) => item.kind === 'text' && !item.locked);
    if (!track) { track = { id: crypto.randomUUID(), name: `T${sequence.tracks.filter((item) => item.kind === 'text').length + 1}`, kind: 'text', muted: false, locked: false, visible: true, clips: [] }; sequence.tracks.push(track); }
    const clipId = crypto.randomUUID(); const startFrame = sequence.playheadFrame; const durationFrames = Math.min(sequence.frameRate * 5, Math.max(1, sequence.durationFrames - startFrame));
    track.clips.push({ id: clipId, mediaId: `text:${clipId}`, name: clean.slice(0, 28), startFrame, durationFrames, sourceInFrame: 0, sourceOutFrame: durationFrames, playbackRate: 1, opacity: 1, volume: 1, transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }, keyframes: { opacity: [], x: [], y: [], scale: [], rotation: [] }, effects: [], muted: false, text: { content: clean, fontFamily: 'Inter, sans-serif', fontSize: 72, color: '#ffffff', align: 'center', fontWeight: 700 } });
    sequence.durationFrames = Math.max(sequence.durationFrames, startFrame + durationFrames); project.durationFrames = sequence.durationFrames; project.updatedAt = new Date().toISOString();
    set({ project, selectedClipId: clipId, selectedTrackId: track.id, history, canUndo: true, canRedo: false });
  },
  deleteSelectedClip: () => {
    const state = get(); if (!state.selectedClipId) return;
    const history = pushHistory(state.history, state.project); const project = applyProjectCommand(state.project, { type: 'timeline.delete-clip', clipId: state.selectedClipId }).project;
    set({ project, selectedClipId: null, history, canUndo: true, canRedo: false });
  },
  runCommands: (commands) => {
    if (!commands.length) return;
    const state = get();
    // One history entry per batch: a single Undo reverts the whole AI edit.
    const project = commands.reduce((current, command) => applyProjectCommand(current, command).project, state.project);
    set({ project, history: pushHistory(state.history, state.project), canUndo: true, canRedo: false });
  },
  undo: () => {
    const state = get(); const result = undoHistory(state.history, state.project); if (!result.project) return;
    const selectionExists = state.selectedClipId ? findClip(result.project, state.selectedClipId) : undefined;
    // Undo changes the video, not which deck is on screen.
    set({ project: touch({ ...result.project, activeDeckId: state.project.activeDeckId }), history: result.history, canUndo: result.history.past.length > 0, canRedo: result.history.future.length > 0, ...(selectionExists ? {} : { selectedClipId: null, selectedTrackId: null }) });
  },
  redo: () => {
    const state = get(); const result = redoHistory(state.history, state.project); if (!result.project) return;
    set({ project: touch({ ...result.project, activeDeckId: state.project.activeDeckId }), history: result.history, canUndo: result.history.past.length > 0, canRedo: result.history.future.length > 0 });
  },
}));
