# Phase 03 — Preview playback and motion evaluation

## Implemented
- Clip-local keyframe interpolation for X, Y, scale, rotation and opacity.
- Linear, hold, ease-in, ease-out and ease-in-out interpolation.
- Preview applies evaluated visual properties to image, video and text content.
- Preview applies CSS filter approximations for enabled effect metadata.
- Preview transport controls: play/pause and return to frame zero.
- Image/text preview advances from the sequence clock; audio/video are driven by native browser media playback and synchronize the sequence playhead.
- Responsive touch target improvements.

## Known limitations
- This is not yet a multi-track compositor: the monitor still previews one active/selected clip at a time.
- CSS filters are approximations, not a GPU VFX pipeline. Vignette and chromatic aberration are not physically accurate effects yet.
- Native media `timeupdate` is not frame-accurate on all browsers.
- Audio mixer, waveform cache, GPU rendering, and final video rendering/export remain future work.
- Runtime browser QA, full TypeScript typecheck and production build could not be confirmed because npm package installation failed with registry DNS errors in this environment.
