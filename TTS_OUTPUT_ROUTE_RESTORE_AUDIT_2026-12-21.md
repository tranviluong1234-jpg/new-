# TTS Output Route Restore Audit — 2026-12-21

## Finding

The latest source archive changed the Android TextToSpeech output route compared with the immediately preceding source candidate:

- `AudioAttributes.USAGE_MEDIA` was changed to `AudioAttributes.USAGE_ASSISTANT` on Android 8+.
- `AudioManager.STREAM_MUSIC` was changed to `AudioManager.STREAM_ACCESSIBILITY` on Android 8+.

The native TTS queue can still accept an utterance and continue its completion callback even when the selected output stream is not audible on a particular OEM ROM. This is consistent with the reported behavior (wake tone and command execution work, while assistant speech is silent). The source comparison makes this route change the strongest identified regression; confirmation on the physical HONOR device is still required.

## Repair

`android/app/src/main/java/com/viluong/ai/business/AudioCoordinator.java` was restored to the previously used and known-compatible route:

- `AudioAttributes.USAGE_MEDIA`
- `AudioManager.STREAM_MUSIC`
- Per-utterance assistant gain remains controlled by `TextToSpeech.Engine.KEY_PARAM_VOLUME` using the app's configured assistant volume.

No KWS algorithm, wake-word phrase, AudioRecord capture logic, mic session logic, speech queue scheduling, package name, app ID, or app architecture was changed for this repair.

## Regression test

`tests/audioMicHandoff.test.mjs` now asserts that native assistant TTS keeps the restored output route and still applies the app-level TTS volume. This prevents an unverified switch back to the accessibility stream.

## Verification

- `npm run test:all-safe`: PASS (all included test groups passed).
- `node --test tests/audioMicHandoff.test.mjs`: PASS (4 tests).
- `node --test tests/mediaAudioOnlyCapsule.test.mjs`: PASS (3 tests).
- `npm run build`: NOT RUNNABLE in this environment; dependencies are not installed (`vite: not found`).
- `npm run lint`: BLOCKED by missing installed dependency/type package (`vite/client`, TS2688); no complete TypeScript lint result is available.
- Android Gradle/APK build: NOT VERIFIED; Android SDK is not configured in this environment and no cached Gradle distribution was found.
- Physical playback on HONOR: NOT VERIFIED; install and test on the device is still required.

The source ZIP was integrity-checked after packaging. No claim is made that an APK was built or that device playback was physically tested.
