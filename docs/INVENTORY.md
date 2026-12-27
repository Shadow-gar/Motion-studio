# Astra 6.3 — inventory baseline

## Supplied assets
- `legacy/astra-6.3/astra-6.3.html`: original single-file application, 149,610 bytes, 2,626 lines.
- `docs/Master_Prompt_Image_Driven_Creative_Website_Engine.docx`: project quality and implementation rules.
- `legacy/reference-libraries/web-motion-libs.zip`: reference notes and skills for motion/graphics/video libraries.

## Existing implementation (source inspection)
- HTML + one inline style block + one inline JavaScript block; 49 named function declarations and roughly 334 `const`/`let`/`var` declarations detected by a textual scan.
- External runtime dependency: Three.js r128 via CDN; Google Fonts stylesheet. No package manifest or build system was supplied.
- Nine Decks are declared in `DECKS`; Deck 01 has the most substantial working logic (Web Audio analysis and Canvas-based typography/video workflow).
- Decks 02–08 share a generic NLE presentation and simulated timeline/media interactions. Deck 09 contains a separate cinematic intro sequence.
- Existing state is global (`APP_STATE`, `BEAT_GEN`, and NLE state); no durable project persistence was identified in the inspected source.
- Current export paths are not a unified full-quality render pipeline; the JSON state snapshot is not a video export.
- Responsive CSS hides/collapses editor panels at narrow widths; this is not yet a purpose-designed mobile editing workflow.

## Migration safeguards
1. The original HTML is copied byte-for-byte into `legacy/`; treat it as read-only.
2. No existing feature is considered production-ready until its behavior is reimplemented and tested in the new module.
3. Preserve the nine Deck identities, but route editing through shared project, timeline, media and composition cores.
4. Do not claim export, persistence, AI or media-management features are complete until implemented and verified.


## Astra 7.0 Phase 01 update
- Added `src/types/project.ts`: Zod schema v2 for Project, Sequence, Track, Clip, MediaAsset, transform, keyframe and effect data.
- Added `src/core/commands/projectCommands.ts`: typed command dispatch contract for project/timeline operations.
- Added immutable frame-based operations under `src/core/timeline/operations.ts`.
- Added bounded undo/redo history under `src/core/history/`.
- Added IndexedDB persistence for project documents and media Blobs under `src/infrastructure/storage/`.
- Added metadata probing/import for audio, video and images under `src/engines/media/`.
- Replaced the static foundation screen with a first functional editor shell: Media Bin, Preview Monitor, Timeline and Inspector.
- The current Preview is a single-clip monitor, not a final multi-track compositor. Features not implemented are explicitly listed in `docs/PHASE-01-SHARED-CORE.md`.
