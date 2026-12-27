# Phase 04 — Timeline track controls

## Implemented
- Added per-track visibility, mute and lock controls in the timeline track header.
- Track state changes are project mutations and participate in undo/redo history.
- Hidden tracks are excluded from the single-clip preview selection and shown dimmed in the timeline.
- Muted tracks mute native audio/video preview playback; clip mute and clip volume are also applied to native media elements.
- Locked tracks prevent clip selection from their timeline clips.
- Track controls expose accessible labels and tooltips, with compact mobile sizing.

## Current boundaries
- The monitor remains a single-active-clip preview, not a multi-track compositor. Visibility and mute therefore affect the currently previewed track, not a layered composite.
- Track lock currently blocks clip selection from the timeline; full drag/trim protection and track reordering are future tasks.
- Muted/hidden styling is a UI representation; no rendered output pipeline exists yet.
- Full dependency-aware typecheck and Vite production build still require installed npm dependencies and browser QA.

## Verification in this pass
- TypeScript/TSX transpile syntax check: 21 files, zero syntax diagnostics.
- Dependency-aware typecheck and production build: not verified in this environment.
- Screenshots supplied with this phase are static representative UI captures, not screenshots of a running React/Vite bundle.
