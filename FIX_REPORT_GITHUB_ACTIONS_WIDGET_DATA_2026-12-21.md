# Fix report — Android resource linking and widget data

## Root cause from GitHub Actions log
`processDebugResources` failed because `@string/widget_weather_calendar_description` was referenced by both `res/xml/weather_calendar_widget_info.xml` and `res/xml/widget_lunar_weather.xml`, but the string was absent from `res/values/strings.xml`.

## Changes
- Added `widget_weather_calendar_description` to `android/app/src/main/res/values/strings.xml`.
- Changed the default weather/calendar widget background to the existing white liquid-glass drawable.
- Changed the shared microphone pill drawable to ruby red with a white outline; the microphone glyph remains white. This applies to all three widgets and the alternate weather layouts.
- Updated `src/App.tsx` so the weather widget reminder is refreshed from the current active-customer receivables whenever orders/customers/inventory state changes. When no active customer receivable remains, it explicitly writes `Không có công nợ đang ghi nhận`, overwriting stale cached reminders such as the deleted Anh Sơn entry. The business widget continues to receive the live order count, receivable total, and stock total.

## Validation
- XML well-formedness and resource-reference checks are performed before packaging.
- This report does not claim GitHub Actions or APK build success until a real CI run completes.
