## 2026-12-21 — Three Widgets & Three Liquid Glass Themes
- Added 4×2 business dashboard and smart assistant Android home-screen widgets alongside the existing lunar/weather widget.
- Synced order/debt/inventory and assistant notification/action/reminder summaries to native widgets; deleted customers are excluded from the debt total.
- Applied Ruby red glass microphone controls across all three widgets using the existing assistant wake-session path.
- Added White Glass, Silver Glass, and Sky Glass application themes for cards, inputs/price frames, settings and the nine-tab bottom dock.
- Validation: Android XML and TSX syntax checks passed. Full TypeScript and Gradle builds remain unverified because dependencies/Gradle distribution could not be downloaded in this environment; see `WIDGETS_THEMES_ACTIONS_AUDIT_2026-12-21.md`.

# Changelog

## 2026-12-20 — Native Music Background status
- Included current Native Music Playback Service / MediaSession integration work.
- Preserved assistant TTS, assistant voice, notification/order reader voice, independent assistant volume, and wake word `ok trợ lý`.
- Tests A (Home/tab switch), B (screen lock), C (wake word/TTS coexistence), and D (device logcat + completed APK build) remain **NOT TESTED / NOT VERIFIED** on a physical HONOR device.
- Direct audio URL playback is the supported Native Player path; embedded YouTube background playback is not verified.
- See `README_TEST_STATUS_2026-12-20.md` for exact test procedure and limitations.



## 2026-12-21 — tiếp tục sửa 3 lỗi AI / nền / màn hình khóa
- AI fallback Gemini trên APK gửi kèm lịch sử hội thoại và dữ liệu nghiệp vụ; hỗ trợ phản hồi JSON/action thay vì chỉ trả văn bản.
- Notification Reader đối soát vòng đời foreground service tập trung và ghi log kết nối/ngắt kết nối, TTS route, nội dung bị ẩn và lỗi nền.
- Lệnh YouTube khi màn hình khóa trả đúng trạng thái chờ mở khóa, hiển thị lời nhắc rõ ràng và xếp lời nhắc native TTS; tránh đọc lặp.
- Báo cáo chi tiết: `FIX_REPORT_3_ERRORS_2026-12-21.md`.
