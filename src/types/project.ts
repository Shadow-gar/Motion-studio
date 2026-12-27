import { z } from 'zod';

export const DECK_IDS = [
  'deck-01-beat', 'deck-02-video', 'deck-03-typography',
  'deck-04-motion', 'deck-05-audio', 'deck-06-effects',
  'deck-07-ai-scene', 'deck-08-assets', 'deck-09-export',
] as const;
export const DeckIdSchema = z.enum(DECK_IDS);
export type DeckId = z.infer<typeof DeckIdSchema>;

export const MediaTypeSchema = z.enum(['video', 'audio', 'image']);
export type MediaType = z.infer<typeof MediaTypeSchema>;

export const TransformSchema = z.object({ x: z.number(), y: z.number(), scaleX: z.number().positive(), scaleY: z.number().positive(), rotation: z.number() });
export const KeyframeSchema = z.object({ id: z.string(), frame: z.number().int().nonnegative(), value: z.number(), interpolation: z.enum(['linear', 'hold', 'ease-in', 'ease-out', 'ease-in-out']).default('linear') });
export const EffectSchema = z.object({ id: z.string(), type: z.string(), enabled: z.boolean().default(true), parameters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])) });

export const MediaAssetSchema = z.object({
  id: z.string(), name: z.string(), fileName: z.string(), mimeType: z.string(), mediaType: MediaTypeSchema,
  sizeBytes: z.number().nonnegative(), durationFrames: z.number().int().nonnegative().optional(),
  width: z.number().int().positive().optional(), height: z.number().int().positive().optional(),
  sourceFrameRate: z.number().positive().optional(), createdAt: z.string(), lastUsedAt: z.string().optional(),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

export const ClipSchema = z.object({
  id: z.string(), mediaId: z.string(), name: z.string(), startFrame: z.number().int().nonnegative(),
  durationFrames: z.number().int().positive(), sourceInFrame: z.number().int().nonnegative(), sourceOutFrame: z.number().int().nonnegative(),
  playbackRate: z.number().positive().default(1), opacity: z.number().min(0).max(1).default(1), volume: z.number().min(0).max(2).default(1),
  transform: TransformSchema.default({ x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }),
  keyframes: z.object({ opacity: z.array(KeyframeSchema).default([]), x: z.array(KeyframeSchema).default([]), y: z.array(KeyframeSchema).default([]), scale: z.array(KeyframeSchema).default([]), rotation: z.array(KeyframeSchema).default([]) }).default({}),
  effects: z.array(EffectSchema).default([]), muted: z.boolean().default(false),
  text: z.object({ content: z.string(), fontFamily: z.string().default('Inter, sans-serif'), fontSize: z.number().positive().default(72), color: z.string().default('#ffffff'), align: z.enum(['left', 'center', 'right']).default('center'), fontWeight: z.number().default(700) }).optional(),
});
export type TimelineClip = z.infer<typeof ClipSchema>;

export const TrackSchema = z.object({ id: z.string(), name: z.string(), kind: z.enum(['video', 'audio', 'text', 'effect']), muted: z.boolean().default(false), locked: z.boolean().default(false), visible: z.boolean().default(true), clips: z.array(ClipSchema).default([]) });
export type TimelineTrack = z.infer<typeof TrackSchema>;

export const SequenceSchema = z.object({ id: z.string(), name: z.string(), width: z.number().int().positive(), height: z.number().int().positive(), frameRate: z.number().positive(), durationFrames: z.number().int().positive(), playheadFrame: z.number().int().nonnegative(), tracks: z.array(TrackSchema) });
export type Sequence = z.infer<typeof SequenceSchema>;

export const ProjectDocumentSchema = z.object({
  schemaVersion: z.literal(2), id: z.string(), name: z.string().min(1), createdAt: z.string(), updatedAt: z.string(),
  frameRate: z.number().positive(), width: z.number().int().positive(), height: z.number().int().positive(),
  durationFrames: z.number().int().positive(), activeDeckId: DeckIdSchema, activeSequenceId: z.string(),
  media: z.array(MediaAssetSchema), sequences: z.array(SequenceSchema),
  settings: z.object({ autosave: z.boolean(), autosaveIntervalMs: z.number().int().min(250).max(30000), proxyMode: z.enum(['off', 'auto', 'on']), colorSpace: z.enum(['srgb', 'display-p3']) }),
});
export type ProjectDocument = z.infer<typeof ProjectDocumentSchema>;

export function validateProject(input: unknown): ProjectDocument {
  return ProjectDocumentSchema.parse(input);
}
