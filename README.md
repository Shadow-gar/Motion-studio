# Astra Motion Studio 7.0

A modular, local-first rebuild of Astra 6.3. The original single-file application is preserved byte-for-byte under `legacy/astra-6.3/` and is not edited by the migration.

## Start locally

Requires Node.js 22 or a compatible modern Node runtime.

```bash
npm install
npm run dev
```

Production checks:

```bash
npm run typecheck
npm run build
```

## Implemented in this delivery

- React + TypeScript + Vite shell with nine Deck navigation.
- Project Document schema v2, validated with Zod.
- A main sequence with frame-based timeline and video/audio tracks.
- Import of browser-supported video, audio and image files with metadata probing.
- Project metadata and media Blobs stored in IndexedDB.
- Autosave and latest-project restore.
- Timeline: select clips, move the playhead, add tracks, split and delete clips.
- Preview of one selected/under-playhead video, audio or image asset.
- Undo/redo (80 history states).
- Keyboard shortcuts for undo/redo and delete.
- Responsive desktop/mobile shell and reduced-motion styling.

## Not implemented yet

This is the first working foundation slice, not a completed NLE. It does not yet include multi-layer compositing, waveform drawing, thumbnails, proxy media, keyframe UI, transform editing, effect rendering, AI integrations, portable project archive, or final video rendering/export. Each Deck-specific workflow will be completed on top of the shared core in subsequent phases.

See:
- `docs/INVENTORY.md`
- `docs/ARCHITECTURE.md`
- `docs/PHASE-01-SHARED-CORE.md`

## Phase 02 — Advanced Motion Studio Deck prototypes

The active Deck now has its own tool workspace while all Decks continue to share one project and timeline. Current working prototypes include local audio transient/BPM estimation, text overlays, keyframe data authoring, clip audio gain/mute, effect metadata, local AI prompt enhancement, title preset and project JSON export. These are foundations, not a claim of full professional compositor or final video rendering. See `docs/PHASE-02-ADVANCED-DECKS.md` for limits and next tasks.

## Phase 03 — Preview playback and motion evaluation

- Added frame-local keyframe evaluation for position, scale, rotation and opacity, including linear, hold and easing interpolation modes.
- Preview applies evaluated transforms and opacity to image/video/text layers.
- Preview maps the current non-destructive effect stack to lightweight CSS filter approximations (blur, glow, monochrome, sepia, contrast and saturation).
- Added play/pause and return-to-start transport. Image/text preview advances from the sequence clock; audio/video use the browser media clock and synchronize the playhead.
- Added larger touch targets for the preview transport.

Validation in this delivery: TypeScript/TSX syntax transpilation passed for all source files. Full dependency-aware typecheck and production build remain unverified because npm registry access failed during dependency installation in this environment. The visual preview images are interface captures of a representative editor state, not a claim that the React app has passed runtime browser QA.


## Phase 04 — Timeline track controls

Per-track visibility, mute and lock controls are now available in the timeline. Track state changes are undoable; hidden tracks are excluded from the single-clip preview and muted tracks mute native media playback. See `docs/PHASE-04-TRACK-CONTROLS.md` for current boundaries and verification notes.

## Phase 05 — Composition Engine Foundation

A deterministic multi-track layer resolver now identifies all visible clips at a sequence frame, evaluates their keyframe visual state, and returns visual/audio layer collections in bottom-to-top track order. This is the compositor data foundation; the current preview is still single-clip and does not yet render multiple overlapping layers. See `docs/PHASE-05-COMPOSITION-ENGINE.md`.

## Android release and web download button

The Android APK is a later release step, after the web app is stable and tested on Android browsers. Once a signed APK exists, publish it as a versioned release asset and expose a **Download APK** button on the public web page. Do not show a live download link before the APK is built, signed and hosted.
