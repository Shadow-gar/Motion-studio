import type { MediaAsset, ProjectDocument, TimelineClip, TimelineTrack } from '../../types/project';
import { getActiveSequence } from '../project/createProject';

const uid = () => crypto.randomUUID();
const clone = <T,>(value: T): T => structuredClone(value);

export function addTrack(project: ProjectDocument, kind: TimelineTrack['kind']): ProjectDocument {
  const next = clone(project); const sequence = getActiveSequence(next);
  const number = sequence.tracks.filter((track) => track.kind === kind).length + 1;
  const prefix = kind === 'video' ? 'V' : kind === 'audio' ? 'A' : kind === 'text' ? 'T' : 'FX';
  sequence.tracks.push({ id: uid(), name: `${prefix}${number}`, kind, muted: false, locked: false, visible: true, clips: [] });
  sequence.durationFrames = Math.max(sequence.durationFrames, 900);
  next.updatedAt = new Date().toISOString(); return next;
}

export function addMediaAndClip(project: ProjectDocument, asset: MediaAsset): ProjectDocument {
  const next = clone(project); const sequence = getActiveSequence(next);
  next.media.push(asset);
  const kind = asset.mediaType === 'audio' ? 'audio' : 'video';
  let track = sequence.tracks.find((item) => item.kind === kind && !item.locked);
  if (!track) {
    const index = sequence.tracks.filter((item) => item.kind === kind).length + 1;
    track = { id: uid(), name: `${kind === 'video' ? 'V' : 'A'}${index}`, kind, muted: false, locked: false, visible: true, clips: [] };
    sequence.tracks.push(track);
  }
  const end = track.clips.reduce((max, clip) => Math.max(max, clip.startFrame + clip.durationFrames), 0);
  const durationFrames = Math.max(1, asset.durationFrames ?? (asset.mediaType === 'image' ? 150 : 300));
  const clip: TimelineClip = {
    id: uid(), mediaId: asset.id, name: asset.name, startFrame: end, durationFrames,
    sourceInFrame: 0, sourceOutFrame: durationFrames, playbackRate: 1, opacity: 1, volume: 1,
    transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    keyframes: { opacity: [], x: [], y: [], scale: [], rotation: [] }, effects: [], muted: false,
  };
  track.clips.push(clip);
  sequence.durationFrames = Math.max(sequence.durationFrames, end + durationFrames + 150);
  next.durationFrames = sequence.durationFrames;
  next.updatedAt = new Date().toISOString(); return next;
}

export function splitClip(project: ProjectDocument, clipId: string, atFrame: number): ProjectDocument {
  const next = clone(project); const sequence = getActiveSequence(next);
  for (const track of sequence.tracks) {
    const index = track.clips.findIndex((clip) => clip.id === clipId);
    if (index < 0) continue;
    const clip = track.clips[index]; const localFrame = atFrame - clip.startFrame;
    if (localFrame <= 0 || localFrame >= clip.durationFrames) throw new Error('Playhead must be inside the selected clip to split it.');
    const sourceSplit = clip.sourceInFrame + Math.round(localFrame * clip.playbackRate);
    const originalEnd = clip.sourceOutFrame;
    const first = { ...clip, durationFrames: localFrame, sourceOutFrame: sourceSplit };
    const second: TimelineClip = { ...clone(clip), id: uid(), startFrame: atFrame, durationFrames: clip.durationFrames - localFrame, sourceInFrame: sourceSplit, sourceOutFrame: originalEnd };
    track.clips.splice(index, 1, first, second);
    next.updatedAt = new Date().toISOString(); return next;
  }
  throw new Error('Selected clip was not found.');
}

export function removeClip(project: ProjectDocument, clipId: string): ProjectDocument {
  const next = clone(project); const sequence = getActiveSequence(next);
  let found = false;
  for (const track of sequence.tracks) { const before = track.clips.length; track.clips = track.clips.filter((clip) => clip.id !== clipId); found ||= before !== track.clips.length; }
  if (!found) throw new Error('Selected clip was not found.');
  next.updatedAt = new Date().toISOString(); return next;
}

export function moveClip(project: ProjectDocument, clipId: string, startFrame: number, targetTrackId?: string): ProjectDocument {
  const next = clone(project); const sequence = getActiveSequence(next);
  let moving: TimelineClip | undefined; let sourceTrack: TimelineTrack | undefined;
  for (const track of sequence.tracks) { const index = track.clips.findIndex((clip) => clip.id === clipId); if (index >= 0) { sourceTrack = track; [moving] = track.clips.splice(index, 1); break; } }
  if (!moving || !sourceTrack) throw new Error('Selected clip was not found.');
  const target = targetTrackId ? sequence.tracks.find((track) => track.id === targetTrackId) : sourceTrack;
  if (!target || target.locked) throw new Error('Target track is unavailable or locked.');
  if (target.kind !== sourceTrack.kind) { sourceTrack.clips.push(moving); throw new Error('Clip type is not compatible with target track.'); }
  moving.startFrame = Math.max(0, Math.round(startFrame)); target.clips.push(moving); target.clips.sort((a, b) => a.startFrame - b.startFrame);
  sequence.durationFrames = Math.max(sequence.durationFrames, moving.startFrame + moving.durationFrames);
  next.durationFrames = sequence.durationFrames; next.updatedAt = new Date().toISOString(); return next;
}

export function setPlayhead(project: ProjectDocument, frame: number): ProjectDocument {
  const next = clone(project); const sequence = getActiveSequence(next);
  sequence.playheadFrame = Math.max(0, Math.min(sequence.durationFrames, Math.round(frame)));
  next.updatedAt = new Date().toISOString(); return next;
}

export function findClip(project: ProjectDocument, clipId: string) {
  const sequence = getActiveSequence(project);
  for (const track of sequence.tracks) { const clip = track.clips.find((item) => item.id === clipId); if (clip) return { clip, track }; }
  return undefined;
}
