import type { TimelineClip } from '../../types/project';

type AnimatedProperty = 'x' | 'y' | 'scale' | 'rotation' | 'opacity';

/** Evaluate a clip property at a clip-local frame. Values outside the key range hold endpoints. */
export function evaluateClipValue(clip: TimelineClip, property: AnimatedProperty, localFrame: number, fallback: number): number {
  const points = clip.keyframes[property] ?? [];
  if (!points.length) return fallback;
  if (localFrame <= points[0].frame) return points[0].value;
  const last = points[points.length - 1];
  if (localFrame >= last.frame) return last.value;
  const rightIndex = points.findIndex((point) => point.frame >= localFrame);
  const right = points[rightIndex];
  const left = points[rightIndex - 1];
  const span = Math.max(1, right.frame - left.frame);
  let t = (localFrame - left.frame) / span;
  switch (right.interpolation) {
    case 'hold': t = 0; break;
    case 'ease-in': t *= t; break;
    case 'ease-out': t = 1 - (1 - t) ** 2; break;
    case 'ease-in-out': t = t < .5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2; break;
    case 'ease-out-expo': t = t >= 1 ? 1 : 1 - 2 ** (-10 * t); break;
    case 'ease-out-back': t = 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2; break;
    default: break;
  }
  return left.value + (right.value - left.value) * t;
}

export function getClipVisualState(clip: TimelineClip, localFrame: number) {
  return {
    x: evaluateClipValue(clip, 'x', localFrame, clip.transform.x),
    y: evaluateClipValue(clip, 'y', localFrame, clip.transform.y),
    scale: evaluateClipValue(clip, 'scale', localFrame, clip.transform.scaleX),
    rotation: evaluateClipValue(clip, 'rotation', localFrame, clip.transform.rotation),
    opacity: Math.max(0, Math.min(1, evaluateClipValue(clip, 'opacity', localFrame, clip.opacity))),
  };
}
