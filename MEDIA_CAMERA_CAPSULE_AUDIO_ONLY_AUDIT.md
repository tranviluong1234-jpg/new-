# Media camera capsule + audio-only mode — 2026-12-21

## User-visible behavior
- The media capsule is pinned at the top safe-area position (camera/Dynamic-Island area) and stays visible on every tab, including Web.
- Capsule remains above fullscreen video controls.
- Headphones control is available in the capsule and expanded music player.
- Selecting headphones enables shared audio-only mode: playback state is not paused/stopped; the top capsule collapses to a small headphones/status pill. Tapping that pill restores player controls.
- For in-app video, the YouTube iframe remains mounted and is moved to a 2x2 px off-screen surface while the video player section is visually hidden. This attempts to preserve the audio stream without unmounting the iframe.
- Starting a new explicit music/video track resets audio-only mode.

## Files changed
- src/services/mediaPlayerStore.ts
- src/components/LiquidMediaPlayer.tsx
- src/components/TabWeb.tsx
- tests/mediaAudioOnlyCapsule.test.mjs
- package.json

## Tests
- `npm run test:all-safe`: PASS, including 3 media audio-only/capsule regression tests.
- Existing swipe, widget mic, and audio handoff test groups remain passing.

## Limitations
- `npm run lint` could not complete because `vite/client` type definitions are not installed in this environment (`TS2688`).
- No Android SDK/APK build or physical-device test was available.
- YouTube/browser policies may pause playback when a player is moved off-screen; actual audio-only behavior must be verified on the target device and source. The implementation keeps the iframe mounted and does not intentionally stop playback.
