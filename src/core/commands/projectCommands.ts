import type { MediaAsset, ProjectDocument, TimelineTrack } from '../../types/project';
import { addMediaAndClip, addTrack, moveClip, removeClip, setPlayhead, splitClip } from '../timeline/operations';

/** Serializable command contracts shared by UI actions and future AI proposals. */
export type ProjectCommand =
  | { type: 'project.rename'; name: string }
  | { type: 'timeline.add-track'; kind: TimelineTrack['kind'] }
  | { type: 'timeline.add-media'; asset: MediaAsset }
  | { type: 'timeline.split-clip'; clipId: string; atFrame: number }
  | { type: 'timeline.delete-clip'; clipId: string }
  | { type: 'timeline.move-clip'; clipId: string; startFrame: number; targetTrackId?: string }
  | { type: 'timeline.set-playhead'; frame: number };

export interface CommandExecution { project: ProjectDocument; command: ProjectCommand; }

export function applyProjectCommand(project: ProjectDocument, command: ProjectCommand): CommandExecution {
  let next: ProjectDocument;
  switch (command.type) {
    case 'project.rename': {
      const name = command.name.trim();
      if (!name) throw new Error('Project name cannot be empty.');
      next = { ...project, name, updatedAt: new Date().toISOString() };
      break;
    }
    case 'timeline.add-track': next = addTrack(project, command.kind); break;
    case 'timeline.add-media': next = addMediaAndClip(project, command.asset); break;
    case 'timeline.split-clip': next = splitClip(project, command.clipId, command.atFrame); break;
    case 'timeline.delete-clip': next = removeClip(project, command.clipId); break;
    case 'timeline.move-clip': next = moveClip(project, command.clipId, command.startFrame, command.targetTrackId); break;
    case 'timeline.set-playhead': next = setPlayhead(project, command.frame); break;
    default: return assertNever(command);
  }
  return { project: next, command };
}

function assertNever(value: never): never { throw new Error(`Unsupported project command: ${String(value)}`); }
