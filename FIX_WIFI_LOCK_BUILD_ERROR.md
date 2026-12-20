# VĨ LƯƠNG BUSINESS – Fix Android Wi-Fi lock compile error

## Change
- File: `android/app/src/main/java/com/viluong/ai/business/NativeMusicPlaybackService.java`
- Replaced `playbackWifiLock.acquire(6L * 60L * 60L * 1000L)` with `playbackWifiLock.acquire()`.
- Reason: `WifiManager.WifiLock` in the Android SDK used by this project exposes the no-argument `acquire()` method; the timeout overload does not exist for this class.
- Kept the existing `PowerManager.WakeLock.acquire(timeout)` call unchanged. It supports the timeout and remains bounded to six hours.
- Kept explicit Wi-Fi lock release paths on pause/stop/service destruction unchanged.

## Protected requirements
- Package/application ID unchanged: `com.viluong.ai.business`.
- `AudioCoordinator.java` unchanged.
- `OfflineKwsEngine.java` unchanged.
- No wake-word, assistant-volume, player, or notification behavior intentionally modified.

## Verification performed
- Confirmed there are no remaining `WifiLock.acquire(timeout)` calls in Android Java source.
- Confirmed the edited service contains `playbackWifiLock.acquire()` and retains `release()` calls.
- Confirmed SHA-256 of `AudioCoordinator.java` and `OfflineKwsEngine.java` is unchanged from before this patch.
- ZIP archive integrity checked after packaging.

## Not verified
- A full Gradle/APK build was not run in this environment because `ANDROID_HOME` and `ANDROID_SDK_ROOT` are unset and no Android SDK is installed here.
- GitHub Actions has not yet been rerun against this archive.
