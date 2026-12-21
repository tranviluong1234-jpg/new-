# Widget microphone launch fix — 2026-12-21

## Root cause
The microphone RemoteViews click target was a `PendingIntent.getActivity(...)` targeting `MainActivity`. It explicitly deep-linked into the app and therefore opened the app UI instead of invoking the native floating assistant overlay.

The existing `WidgetActionReceiver` microphone branch also called `startActivity(MainActivity)`, so the legacy broadcast path had the same behavior.

## Fix
- `WeatherCalendarWidgetProvider.java`: microphone click now uses an explicit `PendingIntent.getService(...)` targeting `FloatingBubbleService` with `ACTION_START_WAKE_SESSION`, `EXTRA_TRIGGER=widget_mic`, and listening enabled. The widget root keeps its independent MainActivity PendingIntent.
- `WidgetActionReceiver.java`: legacy `WIDGET_MIC` broadcast now routes to `FloatingBubbleService` instead of opening MainActivity.
- `tests/widgetMicLaunch.test.mjs`: added regression checks for direct service routing, native service handling, and legacy broadcast behavior.
- `package.json`: added `test:widget-mic` and included it in `test:all-safe`.

## Verification
- `npm run test:all-safe`: PASS.
- New widget mic regression tests: 3/3 PASS.
- Swipe tests remain passing: 17/17 algorithm assertions and 6/6 integration tests.
- AndroidManifest.xml and widget layout XML parsed successfully.
- ZIP integrity checked after export.

## Not performed
- No Gradle/APK build: this environment has no Android SDK (`ANDROID_HOME`/`ANDROID_SDK_ROOT` unset) and no installed `node_modules`.
- No physical HONOR/MagicOS widget tap test. Therefore the code path is statically and regression-tested, but actual overlay launch on the device still needs verification.
- No changes to AudioCoordinator or KWS.
