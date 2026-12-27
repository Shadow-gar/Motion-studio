import type { DeckId } from '../types/project';

export interface DeckDefinition { id: DeckId; number: string; name: string; subtitle: string; purpose: string; status: 'foundation' | 'prototype' | 'planned'; }

// Preserve Astra's nine-deck identity while routing editing through shared core engines.
export const DECKS: DeckDefinition[] = [
  { id: 'deck-01-beat', number: '01', name: 'Beat / Flow', subtitle: 'AI Auto Beat Generator', purpose: 'Phân tích nhạc, BPM, transient và dựng nhịp tự động.', status: 'prototype' },
  { id: 'deck-02-video', number: '02', name: 'Video Editor', subtitle: 'Professional NLE', purpose: 'Media bin, timeline đa track, trim, split và preview.', status: 'foundation' },
  { id: 'deck-03-typography', number: '03', name: 'Kinetic Type', subtitle: 'Typography Studio', purpose: 'Hệ chữ, text layers và animation typography.', status: 'prototype' },
  { id: 'deck-04-motion', number: '04', name: 'Motion', subtitle: 'Keyframe & Animation', purpose: 'Keyframe, easing, curve và transform.', status: 'prototype' },
  { id: 'deck-05-audio', number: '05', name: 'Audio Studio', subtitle: 'Sound & Mixing', purpose: 'Waveform, mixer, ducking và audio effects.', status: 'prototype' },
  { id: 'deck-06-effects', number: '06', name: 'Effects / Color', subtitle: 'VFX & Grading', purpose: 'Effects stack, compositing và color grading.', status: 'prototype' },
  { id: 'deck-07-ai-scene', number: '07', name: 'AI Scene', subtitle: 'AI Video & Scene', purpose: 'AI-assisted scene generation và project commands.', status: 'prototype' },
  { id: 'deck-08-assets', number: '08', name: 'Assets', subtitle: 'Templates & Library', purpose: 'Template, graphic, media và asset management.', status: 'prototype' },
  { id: 'deck-09-export', number: '09', name: 'Export / Project', subtitle: 'Delivery & Project Manager', purpose: 'Project lifecycle, render queue và export profiles.', status: 'prototype' },
];
