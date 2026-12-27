# Phase 01 — Shared Core

## Implemented
- Versioned, Zod-validated Project Document schema v2.
- Project with one main sequence and initial video/audio tracks.
- Frame-based timeline data model (integer frames).
- Timeline operations: add track, insert media clip, split, delete, move, set playhead.
- Local IndexedDB stores for projects, binary media and last-opened project marker.
- Browser metadata probing for video, audio and image assets.
- Shared editor shell for all nine Decks.
- Media import, local binary persistence, timeline clip creation, selection, split and delete.
- Typed Project Command API for rename, track/media insertion, split, delete, move and playhead operations.
- Undo/redo history with an 80-step cap.
- Debounced project autosave and local restore.
- Keyboard shortcuts: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Delete/Backspace.
- Desktop/tablet/mobile responsive layouts and reduced-motion support.

## Explicit limits in this phase
- Preview currently displays one selected/under-playhead media clip; it is not yet a multi-layer compositor.
- No proxy generation, waveform, thumbnails, frame-accurate decoder, keyframe editing, effects render, AI provider, or final video export yet.
- Media binary files are stored as Blobs in IndexedDB; projects are local to the browser profile and are not portable until archive/import or cloud sync is implemented.
- The npm dependencies are pinned but could not be installed in this run because the package installation command timed out.

## Verification
- Project file structure and source code were inspected.
- Astra 6.3 was kept as a byte-identical backup.
- TypeScript/Vite build: not verified because the dependencies were unavailable after `npm install` timed out.
- Browser interaction testing on desktop and mobile: not available in the current terminal session.
- IndexedDB/media import require a real browser verification pass.
