# Android Web App / PWA

Astra is configured as an installable Progressive Web App for supported browsers.

## Deploy requirements
- Serve the production `dist/` directory over HTTPS (or localhost during development).
- Keep `manifest.webmanifest`, `sw.js`, and `icons/` at the site root as emitted by Vite.
- The service worker caches the application shell and same-origin Vite assets after they are requested.
- Project documents and imported media remain in IndexedDB on the device/browser profile; clearing browser storage can remove them.

## Install on Android
1. Open the deployed HTTPS URL in Chrome.
2. Open the browser menu and choose **Install app** or **Add to Home screen** when offered.
3. Launch Astra from the installed app icon.

This PWA configuration is not an APK. APK packaging should follow browser QA and production validation.
