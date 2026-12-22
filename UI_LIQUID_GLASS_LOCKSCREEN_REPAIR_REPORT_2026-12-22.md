# VĨ LƯƠNG BUSINESS — Liquid Glass UI & lock-screen repair

## Source archive
`VILUONG_BUSINESS_WEB_PLAYER_GLASS_SOURCE_2026-12-22.zip`

## UI changes
- Reworked the default `liquid` theme into a dark sapphire/cobalt surface with cyan and violet aurora reflections.
- Restyled the app's glass cards, form controls, text contrast, buttons, media player shells, and mobile nine-tab dock to match the supplied reference direction.
- Updated the Liquid Glass theme preview description and color swatch in Settings.
- Changed the Liquid theme Android status/navigation bars to deep navy with light system icons to match the reference's status bar treatment.

## Lock-screen black-screen cause and repair
The previous lock-screen view rendered a full-screen `bg-slate-950/95` privacy scrim while also setting the main content to `opacity-0`. That combination made the app appear as a blank dark screen whenever the assistant brought the Activity forward while the keyguard was active.

The scrim was replaced by a safe, branded lock-screen assistant surface with an animated assistant orb and live ready/thinking/speaking state. The main business content remains hidden while locked; no order, customer, notification, or financial information is displayed on this surface. The existing native voice, TTS, and floating-bubble command paths were not rewritten.

## Files changed
- `src/index.css`
- `src/App.tsx`
- `src/components/TabSettings.tsx`
- `src/utils/capacitorBridge.ts`
- `android/app/src/main/java/com/viluong/ai/business/MainActivity.java`
- `android/app/src/main/java/com/viluong/ai/business/ViLuongBridgePlugin.java`

## Validation
- CSS parser: passed.
- TypeScript/TSX syntax transpilation for `App.tsx`, `TabSettings.tsx`, and `capacitorBridge.ts`: passed.
- Nine focused static assertions covering the new theme, lock-screen overlay, and dark system bars: passed.
- The supplied automated test suite currently reports 8 passed / 34 failed. Failures span clone-profile scanning, audio handoff, backup/export, web/video, navigation, and widget source-pattern checks. They were not all diagnosed or repaired as part of this UI task.
- Full Vite/Android build and on-device Honor lock-screen verification were not run: the extracted source has no `node_modules` directory and no configured Android SDK in this environment.

## Not changed
- App package ID and application identity.
- Order/customer/inventory business calculations.
- Wake-word phrase, microphone engine, native TTS implementation, and service architecture.
- Firebase, Google Drive, API key, Capacitor, and Gradle configuration.
