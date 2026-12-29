import type { ProjectDocument, Sequence, TimelineTrack } from '../../types/project';

const uid = () => crypto.randomUUID();

export function createEmptyProject(name = 'Untitled Project'): ProjectDocument {
  const now = new Date().toISOString();
  const sequenceId = uid();
  const tracks: TimelineTrack[] = [
    { id: uid(), name: 'V1', kind: 'video', muted: false, locked: false, visible: true, clips: [] },
    { id: uid(), name: 'A1', kind: 'audio', muted: false, locked: false, visible: true, clips: [] },
  ];
  const sequence: Sequence = { id: sequenceId, name: 'Main Sequence', width: 1920, height: 1080, frameRate: 30, durationFrames: 900, playheadFrame: 0, tracks };
  return {
    schemaVersion: 2, id: uid(), name, createdAt: now, updatedAt: now,
    frameRate: 30, width: 1920, height: 1080, durationFrames: 900,
    activeDeckId: 'deck-01-beat', activeSequenceId: sequenceId,
    media: [], sequences: [sequence],
    settings: { autosave: true, autosaveIntervalMs: 1200, proxyMode: 'auto', colorSpace: 'srgb' },
  };
}

/** Blank canvas for an AI video: a background track below V1, so imported footage sits between background and titles. */
export function createAiProject(name: string): ProjectDocument {
  const project = createEmptyProject(name);
  project.sequences[0].tracks.unshift({ id: uid(), name: 'BG', kind: 'effect', muted: false, locked: false, visible: true, clips: [] });
  return project;
}

/** True when the project has nothing on its timeline and no imported media. */
export function isBlankProject(project: ProjectDocument): boolean {
  return !project.media.length && project.sequences.every((sequence) => sequence.tracks.every((track) => !track.clips.length));
}

export function getActiveSequence(project: ProjectDocument): Sequence {
  const sequence = project.sequences.find((item) => item.id === project.activeSequenceId);
  if (!sequence) throw new Error('Active sequence was not found in this project.');
  return sequence;
}
