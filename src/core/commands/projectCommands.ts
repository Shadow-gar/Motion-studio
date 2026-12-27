import { validateProject } from '../../types/project';
import type { MediaAsset, ProjectDocument, TimelineClip, TimelineTrack } from '../../types/project';
import { addMediaAndClip, addTrack, moveClip, removeClip, setPlayhead, splitClip } from '../timeline/operations';

export type ClipText = NonNullable<TimelineClip['text']>;
export type AnimatedProperty = keyof TimelineClip['keyframes'];
export type ClipPatch = Partial<Pick<TimelineClip, 'name' | 'opacity' | 'volume' | 'playbackRate' | 'durationFrames' | 'transform' | 'text'>>;

/** Serializable command contracts shared by UI actions and future AI proposals. */
export type ProjectCommand =
  | { type: 'project.rename'; name: string }
  | { type: 'project.setup'; sequenceName: string; durationFrames: number; frameRate: number; width: number; height: number }
  | { type: 'timeline.add-text-clip'; clipId: string; trackName: string; startFrame: number; durationFrames: number; text: ClipText }
  | { type: 'clip.update'; clipId: string; patch: ClipPatch }
  | { type: 'clip.set-keyframes'; clipId: string; property: AnimatedProperty; keyframes: TimelineClip['keyframes']['x'] }
  | { type: 'clip.set-effect'; clipId: string; effect: TimelineClip['effects'][number] }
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
    case 'project.setup': {
      const { durationFrames, frameRate, width, height, sequenceName } = command;
      next = structuredClone(project);
      Object.assign(next, { durationFrames, frameRate, width, height });
      Object.assign(activeSequence(next), { name: sequenceName, durationFrames, frameRate, width, height, playheadFrame: 0 });
      next = finish(next);
      break;
    }
    case 'timeline.add-text-clip': {
      next = structuredClone(project);
      const sequence = activeSequence(next);
      let track = sequence.tracks.find((item) => item.kind === 'text' && item.name === command.trackName);
      if (!track) {
        track = { id: crypto.randomUUID(), name: command.trackName, kind: 'text', muted: false, locked: false, visible: true, clips: [] };
        sequence.tracks.push(track);
      }
      if (track.locked) throw new Error('Track is locked.');
      const { clipId, startFrame, durationFrames, text } = command;
      track.clips.push({ id: clipId, mediaId: `text:${clipId}`, name: text.content.slice(0, 28), startFrame, durationFrames, sourceInFrame: 0, sourceOutFrame: durationFrames, playbackRate: 1, opacity: 1, volume: 1, transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }, keyframes: { opacity: [], x: [], y: [], scale: [], rotation: [] }, effects: [], muted: false, text });
      next = finish(next);
      break;
    }
    case 'clip.update': next = editClip(project, command.clipId, (clip) => { Object.assign(clip, command.patch); }); break;
    case 'clip.set-keyframes': next = editClip(project, command.clipId, (clip) => { clip.keyframes[command.property] = [...command.keyframes].sort((a, b) => a.frame - b.frame); }); break;
    case 'clip.set-effect': next = editClip(project, command.clipId, (clip) => { clip.effects = [...clip.effects.filter((item) => item.type !== command.effect.type), command.effect]; }); break;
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

function activeSequence(project: ProjectDocument) {
  const sequence = project.sequences.find((item) => item.id === project.activeSequenceId);
  if (!sequence) throw new Error('Active sequence was not found in this project.');
  return sequence;
}

function finish(project: ProjectDocument): ProjectDocument {
  return validateProject({ ...project, updatedAt: new Date().toISOString() });
}

function editClip(project: ProjectDocument, clipId: string, edit: (clip: TimelineClip) => void): ProjectDocument {
  const next = structuredClone(project);
  for (const track of activeSequence(next).tracks) {
    const clip = track.clips.find((item) => item.id === clipId);
    if (!clip) continue;
    if (track.locked) throw new Error('Track is locked.');
    edit(clip);
    return finish(next);
  }
  throw new Error('Clip was not found.');
}

function assertNever(value: never): never { throw new Error(`Unsupported project command: ${String(value)}`); }
