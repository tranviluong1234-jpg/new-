# GitHub Actions compile fix – 2026-12-21

## Lỗi được xác nhận từ log
`android/app/src/main/java/com/viluong/ai/business/ViLuongBridgePlugin.java:491` gọi `Log.w(TAG, ...)` nhưng class `ViLuongBridgePlugin` chưa khai báo biến `TAG`, gây lỗi Java `cannot find symbol: variable TAG` tại task `:app:compileDebugJavaWithJavac`.

## Thay đổi
- Khai báo `private static final String TAG = "ViLuongBridgePlugin";` ngay trong class `ViLuongBridgePlugin`.
- Giữ nguyên lời gọi log, luồng phát nhạc, KWS, package name, kiến trúc và các tính năng khác.

## Kiểm tra
- Đã xác nhận `TAG` được khai báo trong class và lời gọi tại dòng lỗi dùng đúng biến này.
- Đã thử chạy `bash android/gradlew :app:compileDebugJavaWithJavac --no-daemon` nhưng môi trường không phân giải được `services.gradle.org` (`UnknownHostException`), nên không thể xác nhận Gradle compile/APK hoàn tất tại đây.
- Cần chạy lại GitHub Actions để xác nhận build trên runner có mạng.
