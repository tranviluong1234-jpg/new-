# FIX REPORT — Android Java compile errors (2026-12-21)

## GitHub Actions failure addressed
The supplied log shows `:app:compileDebugJavaWithJavac` failing with 7 Java symbol errors.

## Root causes and changes

1. `MonitoredAppIconCache.java`
   - `ApplicationInfo` has no `lastUpdateTime` field.
   - Cache version is now obtained from `PackageManager.getPackageInfo(...).lastUpdateTime` (`PackageInfo`), with long/legacy version code fallback.
2. `NotificationReaderService.java`
   - Three direct calls to `UserHandle.getIdentifier()` were replaced with `AndroidUserProfileCompat.getIdentifier(...)`.
3. `ViLuongBridgePlugin.java`
   - The `LauncherApps` profile enumeration no longer directly calls `UserHandle.getIdentifier()`.
   - App icon cache version no longer reads `ApplicationInfo.lastUpdateTime`; it uses `MonitoredAppIconCache.getPackageCacheVersion(...)`.
4. `AndroidUserProfileCompat.java` (new)
   - Uses reflective access to `getIdentifier()` when available; falls back to the stable `UserHandle.hashCode()` identity and then the supplied current-profile ID.

## Static verification
- 6/6 source assertions passed: no remaining `ApplicationInfo.lastUpdateTime` misuse, no direct `.getIdentifier()` invocations in Java source, both callers use the compatibility helper, `PackageInfo.lastUpdateTime` is used, and the helper exists.

## Build status
- Android Java compile is NOT confirmed. Running `bash android/gradlew :app:compileDebugJavaWithJavac --no-daemon --offline` still attempted to download Gradle 9.8.2 and failed with `UnknownHostException: services.gradle.org`.
- No APK was produced. Re-run GitHub Actions to confirm the compiler result after these changes.
