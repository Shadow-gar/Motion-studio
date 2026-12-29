import type { ClipText } from '../commands/projectCommands';
import { measureTextBlock } from '../../engines/composition/textLayout';

/** Vertical layout of one scene, shared by new videos and edits so titles never overlap. */
export type StackKind = 'kicker' | 'headline' | 'line' | 'subtitle' | 'cta';
export interface StackItem { kind: StackKind; text?: ClipText; }

export const STACK_ORDER: StackKind[] = ['kicker', 'headline', 'line', 'subtitle', 'cta'];
/** Space above each kind of item, as a share of the frame's short side. */
const GAP_BEFORE: Record<StackKind, number> = { kicker: 0.03, headline: 0.028, line: 0.03, subtitle: 0.032, cta: 0.058 };

/** Centre of every item, in pixels from the middle of the frame. Items must be in reading order. */
export function stackPositions(items: StackItem[], width: number, height: number): number[] {
  const unit = Math.min(width, height);
  const heights = items.map((item) => {
    if (!item.text) return unit * 0.008;
    const { lines, size } = measureTextBlock(item.text, width);
    // A pill button adds padding above and below its words.
    return size * (1.22 * lines + (item.kind === 'cta' ? 0.9 : 0));
  });
  const gaps = items.map((item, i) => (i === 0 ? 0 : GAP_BEFORE[item.kind] * unit));
  let y = -heights.reduce((sum, value, i) => sum + value + gaps[i], 0) / 2;
  return heights.map((value, i) => {
    y += gaps[i] + value;
    return Math.round(y - value / 2);
  });
}

/** Long titles are set smaller so they stay within two or three lines. */
export const lengthScale = (content: string) => {
  const length = [...content].length;
  return length > 30 ? 0.62 : length > 18 ? 0.76 : 1;
};
