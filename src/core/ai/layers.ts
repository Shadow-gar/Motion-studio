import type { ClipGraphic, ClipText } from '../commands/projectCommands';
import type { GraphicKind, TimelineClip } from '../../types/project';
import { BODY_FONT, type Theme } from './themes';

/** Building blocks shared by the composer (new video) and the reviser (edits). */
export const uid = () => crypto.randomUUID();

type Keyframe = TimelineClip['keyframes']['x'][number];
export const key = (frame: number, value: number, interpolation: Keyframe['interpolation'] = 'ease-out'): Keyframe => ({ id: uid(), frame: Math.max(0, Math.round(frame)), value, interpolation });
export const effect = (type: string, parameters: TimelineClip['effects'][number]['parameters'] = {}) => ({ id: uid(), type, enabled: true, parameters });

export function graphic(kind: GraphicKind, colors: string[], extra: Partial<Omit<ClipGraphic, 'kind' | 'colors'>> = {}): ClipGraphic {
  return { kind, colors, x: 50, y: 50, w: 100, h: 100, seed: 1, amount: 0.6, ...extra };
}

export type TextPart = 'kicker' | 'headline' | 'subtitle' | 'cta';

/** The look of each text part in a given theme. */
export function textStyle(theme: Theme, part: TextPart): Omit<ClipText, 'content' | 'fontSize' | 'align' | 'maxWidth'> {
  switch (part) {
    case 'kicker': return { fontFamily: BODY_FONT, fontWeight: 600, color: theme.accent, color2: theme.accent2, style: 'plain', uppercase: true, letterSpacing: 0.3 };
    case 'headline': return { fontFamily: theme.font, fontWeight: theme.weight, color: theme.title, color2: theme.accent2, style: theme.headlineStyle, uppercase: theme.uppercase, letterSpacing: theme.id === 'neon' ? 0.04 : 0 };
    case 'subtitle': return { fontFamily: BODY_FONT, fontWeight: 400, color: theme.muted, color2: theme.accent2, style: 'plain', uppercase: false, letterSpacing: 0.01 };
    case 'cta': return { fontFamily: BODY_FONT, fontWeight: 800, color: theme.buttonText, color2: theme.accent, style: 'pill', uppercase: true, letterSpacing: 0.06 };
  }
}

export const rotate = <T,>(list: readonly T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);

/** Track names, bottom to top. */
export const TRACKS = { background: 'BG', atmosphere: 'Atmos', frame: 'Frame', ring: 'Decor', line: 'Line', kicker: 'Kicker', headline: 'Title', subtitle: 'Sub', cta: 'CTA', transition: 'Trans', finish: 'FX' } as const;
