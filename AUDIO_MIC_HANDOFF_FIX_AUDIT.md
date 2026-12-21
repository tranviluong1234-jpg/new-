# Assistant intermittent listening fix — 2026-12-21

## Root cause identified
Wake confirmation queued the spoken acknowledgement, then the callback immediately started the command SpeechRecognizer. `AudioCoordinator` tracked the post-TTS echo cooldown (1,800 ms) for wake-word suppression, but the explicit command-mic startup path did not wait for that cooldown. It also contained a defensive path that could stop a still-speaking native TTS utterance just before opening the microphone. This could produce an intermittent handoff where the assistant speaks but the following command recognizer starts during the speaker/audio tail and captures silence or reports no match.

## Fix
- `AudioCoordinator.startCommandRecognitionInternal`: defer microphone startup while native or JS TTS is active.
- After TTS completion, wait the remaining `POST_TTS_ECHO_COOLDOWN_MS` (1,800 ms) before opening SpeechRecognizer.
- Do not force-stop an acknowledgement during microphone handoff.
- Keep existing single-recognizer ownership and AudioRecord release retry logic.
- Keep the separate assistant speech volume stream and current wake word unchanged.
- `OfflineKwsEngine.java` is byte-for-byte unchanged.
- Added `tests/audioMicHandoff.test.mjs` and included it in `test:all-safe`.

## Verification
- `npm run test:all-safe`: PASS, including 3 new audio handoff regression tests.
- Existing tab swipe tests remain passing (17 algorithm assertions + 6 integration tests).
- Existing widget microphone tests remain passing (3/3).
- No Android SDK is available in this environment; Gradle/APK build and physical HONOR device audio tests were not run.

## Device validation still required
Test repeated cycles: say “OK trợ lý”, wait for acknowledgement to finish, then speak immediately; repeat with acknowledgement/ting sound setting toggled. The mic should only start after TTS has fully ended plus the 1.8-second acoustic tail.
