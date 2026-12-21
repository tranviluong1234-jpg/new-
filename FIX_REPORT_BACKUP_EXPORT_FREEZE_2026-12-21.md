# Báo cáo sửa lỗi treo Sao lưu / Xuất JSON / Xuất CSV

## Nguyên nhân xác định từ mã nguồn

1. `src/index.css` đặt `pointer-events: none` lên toàn bộ `#root` khi `vl-video-portal-active` hoặc `vl-video-immersive` còn tồn tại. Điều này vô hiệu hóa mọi nút giao diện bên trong ứng dụng, bao gồm nút Đóng của hộp thoại sao lưu.
2. `runSmartBackup()` chỉ ghi snapshot vào `localStorage`; chưa tạo file vật lý trên Android.
3. Xuất JSON/CSV trong `GoogleDriveSyncPanel` dùng thẻ `<a download>` thay vì cầu nối lưu file Android. Cách này không đáng tin cậy trong Android WebView.
4. Tải bản sao lưu nội bộ cũng dùng `<a download>` và thu hồi object URL ngay, có thể làm gián đoạn tải xuống.

## Thay đổi

- Bỏ trạng thái khóa pointer events trên `#root`; giữ root có thể tương tác trong khi lớp video portal vẫn nằm trên cùng theo z-index riêng.
- Hộp thoại danh sách backup có z-index cao hơn, hỗ trợ đóng bằng nút Đóng, chạm nền ngoài hộp thoại và nút Back Android.
- Thêm đường lưu file native qua `MediaStore.Downloads` với thư mục tương đối `Download/ViLuongBUSINESS/Backup`.
- Cầu nối native nhận `relativePath`, xác thực đường dẫn, ghi file ở background thread, publish file và đọc lại kích thước để xác minh.
- File cùng tên trong cùng thư mục được thay thế để tránh sinh bản `(1)`/`(2)`.
- `runSmartBackup()` trên Android giờ đợi lưu file vật lý hoàn tất trước khi trả kết quả.
- Xuất JSON, CSV và tải file backup nội bộ chuyển sang async, dùng cùng đường lưu Android và báo lỗi thật nếu lưu thất bại.
- Cập nhật lệnh xuất dữ liệu bằng trợ lý để đợi thao tác lưu file hoàn tất.
- Thêm 3 bài kiểm tra hồi quy cho đường lưu file Android, xuất JSON/CSV và khả năng đóng hộp thoại.

## File đã thay đổi

- `src/index.css`
- `src/services/googleDriveSync.ts`
- `src/utils/capacitorBridge.ts`
- `src/components/GoogleDriveSyncPanel.tsx`
- `src/components/TabAssistant.tsx`
- `android/app/src/main/java/com/viluong/ai/business/ViLuongBridgePlugin.java`
- `package.json`
- `tests/backupFileFlow.test.mjs` (mới)

## Kiểm tra

- `npm run test:backup-file-flow`: 3/3 đạt.
- `npm run test:all-safe`: tất cả bộ test hiện có và bộ backup mới đều đạt.
- Chưa build APK: Gradle Wrapper không tải được Gradle 9.8.2 do môi trường không truy cập được `services.gradle.org`.
- Chưa chạy Vite/TypeScript đầy đủ: thiếu `node_modules` và type `vite/client`.
- Chưa thử trực tiếp trên thiết bị HONOR/Android; cần build APK và kiểm tra thực tế thao tác Đóng, sao lưu, xuất JSON/CSV và xem file trong Download.

Không xuất ZIP/APK trong lượt này.
