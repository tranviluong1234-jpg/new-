# VĨ LƯƠNG BUSINESS – TypeScript fixes from `new--main.zip`

Date: 2026-12-21

## Source and identity
- Source archive supplied in this conversation: `new--main.zip`.
- Android applicationId / namespace retained: `com.viluong.ai.business`.
- Default wake phrase in `OfflineKwsEngine.java` remains `ok trợ lý`.
- `AudioCoordinator.java` and `OfflineKwsEngine.java` were not edited in this pass.

## Files changed
1. `src/types/app.ts`
   - Added `funny_girl_offline` to `VoicePersonaId`, matching the TTS catalog and default settings.
   - Added `messenger` to `ParsedTransferAlert.source`.
   - Added optional bank account number/owner properties used by the transfer parser and app flow.
   - Added optional profile/app identity and fallback-icon properties used by the installed-app picker.
2. `src/utils/capacitorBridge.ts`
   - Aligned `InstalledAppInfo` with the profile/app identity fields read by the UI.
   - Aligned the `setMonitoredPackages` options type with the `profilePackages` argument sent by the UI.
3. `src/services/publicWebLookup.ts`
   - Removed the extra third argument from `nativeFetchPublicWebUrl`. JavaScript cache bypass is already handled by `fetchPublicText`; native fetch itself has no cache parameter.
4. `src/utils/assistantEngine.ts`
   - Replaced array `.some()` / `.every()` checks that did not narrow optional numeric fields with explicit number and finite-value guards for hourly and current weather data.
5. `src/components/TabNotifications.tsx`
   - Added explicit map and string-array types for notification app reconciliation and selection.

## Checks completed
- ZIP input integrity: passed (`unzip -t`).
- TypeScript syntax/transpile check on all 5 modified files using the globally available TypeScript compiler: passed.
- TypeScript diagnostic scan on project sources using TypeScript 5.8.3 and a temporary config that omits unavailable dependency type packages: no remaining diagnostics in the five modified files. This is **not** equivalent to the project's official lint command.
- Bun lockfile: valid JSON5; root dependencies and devDependencies exactly match `package.json`.
- GitHub Actions workflow: YAML parsed successfully; job `build-apk` exists.
- Android XML: 34 files parsed; no XML syntax errors.
- Firebase Android JSON: valid JSON; matching client exists for `com.viluong.ai.business`; Web OAuth client exists.
- Android manifest: no activity/service/receiver/provider with an intent-filter lacks explicit `android:exported`.
- Android build settings: minSdk 26, compileSdk 37, targetSdk 37, AGP 9.4.1, Gradle wrapper 9.8.2, Java 21, Build Tools 36.0.0 in workflow.

## Not verified / limitations
- `bun install --frozen-lockfile`, `bun run lint`, `bun run build`, Capacitor sync, Gradle tasks, APK build and live GitHub Actions were **not run**. The current environment has no Bun, no `node_modules`, and no Android SDK / `ANDROID_HOME` / `ANDROID_SDK_ROOT`; npm's offline cache does not contain the project dependencies.
- No physical-device test was run.
- The UI currently constructs profile-specific app keys and sends `profilePackages`, but this pass only aligned TypeScript contracts. The native `setMonitoredPackages` implementation in this ZIP still persists package names only; this does not prove profile-specific notification filtering works on-device.
- The native app scanner currently serializes real app icons only within its first 48-icon budget; later rows may still use the generic UI fallback. This pass aligned the types but did not expand the native icon budget or fallback generation.
- This archive is a source-fix candidate, not a verified release APK or a claim that GitHub Actions is green.
