# Astra Motion Studio 7.0 — Phase 05: Composition Engine Foundation

## Implemented
- Added a frame-based compositor resolver that returns every visible clip covering a requested sequence frame.
- Layers are ordered bottom-to-top by timeline track order, then clip start frame.
- Each resolved layer carries its track, clip, local frame, evaluated keyframe visual state and opacity.
- Added a visual/audio layer split so audio tracks remain independent of visual stacking.
- Hidden tracks are excluded; muted and locked remain track interaction/mixer properties and do not incorrectly remove visual layers.
- Resolver clamps requested frames to the valid sequence range.

## Important scope boundary
This phase establishes deterministic composition data, not the final renderer. The current PreviewMonitor still displays a single active media clip. Multi-layer pixel rendering, blend modes, masks, GPU/Canvas passes, simultaneous video decoder synchronization and final video export remain to be implemented and browser-tested.

## Delivery plan: Android APK and public download page
1. Finish and validate the web editor on Android browsers.
2. Add an Android wrapper (Capacitor) only after web behavior and storage permissions are stable.
3. Build and sign a release APK; verify installation and upgrade behavior on real Android devices.
4. Publish the APK as a versioned release asset on the same hosting project as the web app.
5. Add a visible **Download APK** button on the public web page pointing to the actual release asset, with version, file size, minimum Android version and checksum. The button must not be enabled until a real signed APK exists.

No APK has been built or published in this phase. No public download URL is reserved or fabricated.
