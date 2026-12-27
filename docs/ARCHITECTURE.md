# Astra Motion Studio 7.0 — architecture

## Product decisions
- Hybrid video editor + motion graphics + AI.
- Nine Decks are feature workspaces, not nine isolated editors.
- Local-first: IndexedDB project/media metadata; user-selected local files; cloud sync remains a later adapter.
- Desktop and mobile are distinct interaction layouts over the same domain model.

## Layers
- `app/`, `components/`: shell, navigation and responsive workspace UI.
- `decks/`: Deck-specific panels and workflows.
- `core/`: project schema, frame-based timeline, command API, undo/redo and domain events.
- `engines/`: media probing, preview/composition, audio and export.
- `infrastructure/`: IndexedDB, filesystem capabilities, AI gateway adapters and browser feature detection.
- `workers/`: CPU-heavy processing away from the UI thread.
- `state/`: UI/application state only; canonical project data remains serializable.

## Core contracts
- Timeline time is integer frames; conversion to seconds happens at media/render boundaries.
- Preview and export consume the same composition graph.
- AI proposes validated project commands; the user can review, apply and undo them.
- Each animated property has one controller. All RAF loops, observers, listeners, workers and media URLs require cleanup.
- WebGL/advanced effects must have a non-WebGL/static fallback; pause offscreen/hidden rendering and honor reduced motion.

## Nine Decks
01 Beat/Flow · 02 Video Editor · 03 Kinetic Typography · 04 Motion/Keyframes · 05 Audio Studio · 06 Effects/Color · 07 AI Scene · 08 Templates/Assets · 09 Export/Project.

## Current scaffold boundary
The current app is an architectural shell: project model, Deck registry and responsive navigation exist. Timeline, media import, durable persistence, renderer, audio engine, AI and export are scaffolded as module boundaries only and are not yet implemented.

## Implemented shared-core details (Phase 01)
- Project schema v2 is validated at the local-project load boundary.
- Project documents are JSON-like structured data; media bytes are separate IndexedDB Blob records.
- `src/core/timeline/operations.ts` provides immutable timeline operations.
- Timeline positions and durations use integer frames; seconds are only used at media playback/metadata boundaries.
- Undo/redo stores bounded project snapshots (80 steps).
- The app restores the most recently opened project and debounces project metadata writes.
- Browser media previews use temporary object URLs and revoke them on cleanup.

## Next implementation sequence
1. Playback clock, clip move/trim interactions and frame-accurate seeking.
2. Media thumbnails, waveform generation and worker-based metadata/proxy tasks.
3. Composition graph shared by preview and final renderer.
4. Transform/keyframe engine and Deck 03/04 panels.
5. Audio routing/mixer and Deck 01/05 analysis workflows.
6. Effect stack/color pipeline and Deck 06.
7. AI gateway with reviewable Project Commands and Deck 07.
8. Templates/assets management and Deck 08.
9. Project packaging, render queue and export profiles in Deck 09.
