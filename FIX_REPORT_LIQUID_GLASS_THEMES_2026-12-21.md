# VĨ LƯƠNG BUSINESS – Liquid Glass themes update

## Implemented
- Added the three requested app themes: White Glass (pearl white), Silver Glass (light silver), and Sky Glass (light sky blue).
- Added theme-specific visual tokens for app background, glass surfaces, muted surfaces, input surfaces, text, borders, accent color, and bottom navigation.
- Updated the Settings theme selector to show three selectable theme previews and a sample price-entry/save/delete panel.
- Made the mobile 9-tab bottom navigation use the active theme's surface, border, and text tokens while preserving the existing tab buttons, labels, handlers, layout sizing, and visibility behavior.
- Changed the shared `Icon3D` microphone palette to ruby red. The existing 3D icon system remains in place for the 9 main tabs and supported actions.
- Set White Glass as the default for new installs. Existing saved `liquid` theme values remain compatible and render as White Glass; legacy cobalt/frosted theme CSS is retained for old saved settings.

## Files changed
- `src/index.css`
- `src/components/TabSettings.tsx`
- `src/components/Icon3D.tsx`
- `src/App.tsx`
- `src/types/app.ts`
- `src/data/defaults.ts`

## Preserved
- No changes to swipe gesture logic, tab selection handlers, scroll containers, image/video components, audio/KWS/TTS services, AI providers, database logic, Firebase, Google Drive, or Android native services.
- No RAM optimization or lazy-loading refactor was performed in this pass, as requested to defer RAM work.
- Removed only the stale nested `Extracted/` duplicate snapshot from the delivery archive; the active project root and its Android/frontend sources are included. The nested folder was a second, older copy of the project and was not used by the build.

## Checks
- TypeScript/TSX syntax transpilation: PASS for all five changed source files.
- CSS brace balance: checked.
- Android resource string `widget_weather_calendar_description`: present in `android/app/src/main/res/values/strings.xml`.
- Full TypeScript typecheck: NOT RUN successfully because this working copy has no installed dependencies and `vite/client` type definitions are unavailable (`TS2688`).
- Vite production build / Android Gradle APK build: NOT RUN. No claim of APK or GitHub Actions success is made.
- Device testing (HONOR, 120 Hz, swipe, image/video playback, RAM/FPS): NOT RUN.
