import type { ProjectDocument } from '../../types/project';

export interface HistoryState { past: ProjectDocument[]; future: ProjectDocument[]; }
export const HISTORY_LIMIT = 80;
export function pushHistory(history: HistoryState, current: ProjectDocument): HistoryState {
  return { past: [...history.past, current].slice(-HISTORY_LIMIT), future: [] };
}
export function undoHistory(history: HistoryState, current: ProjectDocument): { history: HistoryState; project?: ProjectDocument } {
  if (!history.past.length) return { history };
  const project = history.past[history.past.length - 1];
  return { project, history: { past: history.past.slice(0, -1), future: [current, ...history.future].slice(0, HISTORY_LIMIT) } };
}
export function redoHistory(history: HistoryState, current: ProjectDocument): { history: HistoryState; project?: ProjectDocument } {
  if (!history.future.length) return { history };
  const [project, ...future] = history.future;
  return { project, history: { past: [...history.past, current].slice(-HISTORY_LIMIT), future } };
}
