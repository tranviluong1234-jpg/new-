# Fix report — Notification profile ID type mismatch (2026-12-21)

## Root cause
`NotificationReaderService` obtains `notificationProfileId` as a `long` from
`AndroidUserProfileCompat.getProfileId(...)`, because Android user/profile serials
are represented as long values. It passed that value to the deepest
`ViLuongBridgePlugin.emitNotificationEvent(...)` overload, whose `profileId`
parameter was declared as `int`. `javac` correctly rejected the implicit
long-to-int narrowing conversion.

## Changes
- `android/app/src/main/java/com/viluong/ai/business/ViLuongBridgePlugin.java`
  - Changed the `profileId` parameter of the full notification-event overload
    (the overload that also accepts `depositDetected`, `depositAmount`, and
    `depositDedupKey`) from `int` to `long`.
  - This preserves the full Android profile serial and avoids lossy casts.
- `tests/notificationProfileLong.test.mjs`
  - Added source-level regression tests for the bridge signature and call site.
- `package.json`
  - Added `test:notification-profile` to `test:all-safe`.

## Verification
- `node --test tests/notificationProfileLong.test.mjs`: 2/2 passed.
- `npm run test:all-safe`: passed, including the new notification profile tests.
- Android Gradle compile was attempted with `:app:compileDebugJavaWithJavac` but
  could not start because the environment cannot resolve `services.gradle.org`
  to download the configured Gradle 9.8.2 distribution. Therefore no APK build
  or device test is claimed.
