import { validateProject } from '../../types/project';
import type { MediaAsset, ProjectDocument, TimelineClip, TimelineTrack } from '../../types/project';
import { addMediaAndClip, addTrack, moveClip, removeClip, setPlayhead, splitClip } from '../timeline/operations';

export type ClipText = NonNullable<TimelineClip['text']>;
export type ClipGraphic = NonNullable<TimelineClip['graphic']>;
export type ClipMeta = NonNullable<TimelineClip['ai']>;
export type ProjectAiInfo = NonNullable<ProjectDocument['ai']>;
export type AnimatedProperty = keyof TimelineClip['keyframes'];
export type ClipPatch = Partial<Pick<TimelineClip, 'name' | 'opacity' | 'volume' | 'playbackRate' | 'startFrame' | 'durationFrames' | 'sourceOutFrame' | 'transform' | 'text' | 'graphic' | 'effects'>>;

/** Serializable command contracts shared by UI actions and future AI proposals. */
export type ProjectCommand =
  | { type: 'project.rename'; name: string }
  | { type: 'project.setup'; sequenceName: string; durationFrames: number; frameRate: number; width: number; height: number }
  | { type: 'project.set-ai'; ai: ProjectAiInfo }
  | { type: 'timeline.add-text-clip'; clipId: string; trackName: string; startFrame: number; durationFrames: number; text: ClipText; transform?: TimelineClip['transform']; meta?: ClipMeta }
  | { type: 'timeline.add-graphic-clip'; clipId: string; trackName: string; trackKind: 'video' | 'effect'; startFrame: number; durationFrames: number; name: string; graphic: ClipGraphic; meta?: ClipMeta }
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
    case 'project.set-ai': next = finish({ ...project, ai: command.ai }); break;
    case 'timeline.add-text-clip': {
      const { clipId, trackName, startFrame, durationFrames, text, transform, meta } = command;
      const clip = blankClip(clipId, `text:${clipId}`, text.content.slice(0, 28), startFrame, durationFrames);
      next = appendClip(project, trackName, 'text', { ...clip, text, ...(transform ? { transform } : {}), ...(meta ? { ai: meta } : {}) });
      break;
    }
    case 'timeline.add-graphic-clip': {
      const { clipId, trackName, trackKind, startFrame, durationFrames, name, graphic, meta } = command;
      const clip = blankClip(clipId, `graphic:${clipId}`, name, startFrame, durationFrames);
      const belowText = meta?.role === 'atmosphere' || meta?.role === 'decor';
      next = appendClip(project, trackName, trackKind, { ...clip, graphic, ...(meta ? { ai: meta } : {}) }, belowText);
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

function blankClip(id: string, mediaId: string, name: string, startFrame: number, durationFrames: number): TimelineClip {
  return { id, mediaId, name, startFrame, durationFrames, sourceInFrame: 0, sourceOutFrame: durationFrames, playbackRate: 1, opacity: 1, volume: 1, transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }, keyframes: { opacity: [], x: [], y: [], scale: [], rotation: [] }, effects: [], muted: false };
}

/** Adds a clip to the named track. A new track goes on top of the picture, or just under the titles. */
function appendClip(project: ProjectDocument, trackName: string, kind: TimelineTrack['kind'], clip: TimelineClip, belowText = false): ProjectDocument {
  const next = structuredClone(project);
  const sequence = activeSequence(next);
  let track = sequence.tracks.find((item) => item.kind === kind && item.name === trackName);
  if (!track) {
    track = { id: crypto.randomUUID(), name: trackName, kind, muted: false, locked: false, visible: true, clips: [] };
    const audio = sequence.tracks.findIndex((item) => item.kind === 'audio');
    const title = belowText ? sequence.tracks.findIndex((item) => item.kind === 'text') : -1;
    const index = title >= 0 ? title : audio >= 0 ? audio : sequence.tracks.length;
    sequence.tracks.splice(index, 0, track);
  }
  if (track.locked) throw new Error('Track is locked.');
  track.clips.push(clip);
  return finish(next);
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
