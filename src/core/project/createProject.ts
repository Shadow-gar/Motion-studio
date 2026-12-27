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

export function getActiveSequence(project: ProjectDocument): Sequence {
  const sequence = project.sequences.find((item) => item.id === project.activeSequenceId);
  if (!sequence) throw new Error('Active sequence was not found in this project.');
  return sequence;
}
