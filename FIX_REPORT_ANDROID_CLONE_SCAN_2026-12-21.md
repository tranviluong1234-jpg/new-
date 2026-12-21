# FIX REPORT — Android App Clone / HONOR MagicOS
Date: 2026-12-21
Package giữ nguyên: `com.viluong.ai.business`

## Các lỗi logic được xử lý

1. `AndroidUserProfileCompat` trước đây dùng `UserHandle.hashCode()` làm profile ID khi không lấy được getter định danh. Đây không phải hợp đồng API cho user ID. Đã chuyển sang `UserManager.getSerialNumberForUser()` (ID hồ sơ ổn định theo thiết bị); nếu OEM chặn truy vấn, thử tách user ID từ chuỗi `UserHandle{N}` trong namespace âm; nếu không đọc được thì dùng `UNKNOWN_PROFILE_ID`, không gán nhầm sang hồ sơ chính.
2. `getInstalledApps()` trước đây chỉ dùng `LauncherApps.getProfiles()`. Đã hợp nhất danh sách hồ sơ liên kết từ `UserManager.getUserProfiles()` và `LauncherApps.getProfiles()`, loại trùng bằng `LinkedHashSet`.
3. Với từng hồ sơ, vẫn quét `LauncherApps.getActivityList()`; đồng thời thử `Context` gắn với hồ sơ qua `createContextAsUser` và hợp nhất `PackageManager.getInstalledApplications()` khi ROM cho phép. Dùng PackageManager/context của đúng hồ sơ để lấy nhãn và icon.
4. `NotificationReaderService` dùng cùng profile serial để ghi nhận thông báo, học package clone, tạo dedup key và so khớp danh sách theo `profileId:packageName`.
5. Icon cache đổi profile key từ `int` sang `long`, tránh ép serial number thành int.
6. Thêm `tests/androidCloneScan.test.mjs` và script `test:android-clone-scan`; tích hợp vào `test:all-safe`.

## File sửa / thêm

- `android/app/src/main/java/com/viluong/ai/business/AndroidUserProfileCompat.java` — sửa.
- `android/app/src/main/java/com/viluong/ai/business/ViLuongBridgePlugin.java` — sửa.
- `android/app/src/main/java/com/viluong/ai/business/NotificationReaderService.java` — sửa.
- `android/app/src/main/java/com/viluong/ai/business/MonitoredAppIconCache.java` — sửa.
- `tests/androidCloneScan.test.mjs` — mới.
- `package.json` — thêm script test.

## Kết quả test

- `npm run test:android-clone-scan`: 6/6 đạt.
- `npm run test:all-safe`: 75/75 test/assertion đạt.
- Kiểm tra cân bằng ngoặc Java 4 file: đạt.
- Không còn gọi trực tiếp `UserHandle.getIdentifier()` hoặc dùng `UserHandle.hashCode()` làm profile ID.
- Chưa build được Java/APK trong môi trường hiện tại: Gradle Wrapper cần tải Gradle 9.8.2 nhưng DNS `services.gradle.org` không phân giải được (`UnknownHostException`). Vì vậy chưa tuyên bố Java compile hoặc APK build đạt.

## Giới hạn hệ điều hành cần hiểu rõ

Android công khai danh sách hồ sơ qua `LauncherApps`/`UserManager` chỉ trong phạm vi hệ thống cho phép. Nếu MagicOS giấu App Twin khỏi cả hai API và không cho tạo context của hồ sơ, ứng dụng bên thứ ba không có quyền hợp lệ để liệt kê trước toàn bộ clone. Trong trường hợp đó, NotificationListener sẽ học app clone khi Android thực sự chuyển thông báo của clone tới VĨ LƯƠNG BUSINESS. UI chỉ báo số hồ sơ/ứng dụng mà Android trả về, không tuyên bố đã quét hết clone bị ẩn.

## Cách kiểm chứng trên HONOR

1. Cài bản APK mới sau khi GitHub Actions build thành công.
2. Bật quyền Truy cập thông báo cho VĨ LƯƠNG BUSINESS.
3. Mở Cài đặt > Ứng dụng kép/App Twin và bật ứng dụng cần theo dõi (ví dụ Zalo).
4. Mở Zalo bản nhân bản, gửi một tin nhắn thử để phát sinh thông báo.
5. Vào VĨ LƯƠNG BUSINESS > Đọc thông báo > Quét ứng dụng.
6. Kiểm tra có dòng ứng dụng mang nhãn `Ứng dụng kép · hồ sơ ...` hoặc `Ứng dụng kép · hồ sơ chưa định danh`; kiểm tra profile ID trong lịch sử thông báo có trùng `userHandleKey` của dòng ứng dụng.
7. Nếu không xuất hiện, xuất log chẩn đoán `ViLuongApps` và `NotificationReader`; điều đó cho biết MagicOS không chuyển hồ sơ/notification tới API ứng dụng bên thứ ba, không thể giải quyết bằng cách thêm quyền manifest thông thường.
