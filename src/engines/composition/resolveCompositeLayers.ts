import type { Sequence, TimelineClip, TimelineTrack } from '../../types/project';
import { getClipVisualState } from '../motion/evaluateKeyframes';

export interface CompositeLayer {
  track: TimelineTrack;
  clip: TimelineClip;
  trackIndex: number;
  localFrame: number;
  visual: ReturnType<typeof getClipVisualState>;
  opacity: number;
}

/** Resolve every visible clip covering a sequence frame, bottom-to-top. */
export function resolveCompositeLayers(sequence: Sequence, frame = sequence.playheadFrame): CompositeLayer[] {
  const safeFrame = Math.max(0, Math.min(sequence.durationFrames - 1, Math.floor(frame)));
  return sequence.tracks.flatMap((track, trackIndex) => {
    if (!track.visible) return [];
    return track.clips
      .filter((clip) => safeFrame >= clip.startFrame && safeFrame < clip.startFrame + clip.durationFrames)
      .map((clip) => {
        const localFrame = safeFrame - clip.startFrame;
        const visual = getClipVisualState(clip, localFrame);
        return { track, clip, trackIndex, localFrame, visual, opacity: visual.opacity };
      });
  }).sort((a, b) => a.trackIndex - b.trackIndex || a.clip.startFrame - b.clip.startFrame);
}

/** Audio layers remain independently addressable by the mixer; they do not occlude video layers. */
export function splitCompositeLayers(layers: CompositeLayer[]) {
  return {
    visual: layers.filter(({ track }) => track.kind !== 'audio'),
    audio: layers.filter(({ track }) => track.kind === 'audio'),
  };
}
