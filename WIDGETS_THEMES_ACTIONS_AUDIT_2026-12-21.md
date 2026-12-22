# WIDGETS & LIQUID GLASS THEMES — 2026-12-21

## Phạm vi tích hợp
Đã cập nhật trực tiếp trên source `VILUONG_BUSINESS_3_ERRORS_FIXED_SOURCE_2026-12-21 (1).zip`.

### 1. Ba widget Android 4×2
- **Thời gian – thời tiết – âm lịch:** giữ provider `WeatherCalendarWidgetProvider` hiện có; giữ đồng bộ ngày/giờ, dữ liệu thời tiết, ngày âm lịch và hành động micro.
- **Điều hành kinh doanh:** thêm `BusinessDashboardWidgetProvider`, hiển thị số đơn hàng, tổng công nợ và tổng số lượng tồn kho.
- **Trợ lý thông minh:** thêm `SmartAssistantWidgetProvider`, hiển thị thông báo chưa đọc, gợi ý trợ lý đang chờ xử lý (pending/deferred), số lịch nhắc và nội dung nhắc gần nhất.
- Cả ba dùng nút micro đỏ Ruby Liquid Glass và gọi lại đúng `WidgetActionReceiver`/`FloatingBubbleService.startWakeSession` hiện hữu; không tạo engine micro/KWS mới.
- Widget kinh doanh đồng bộ dữ liệu từ ứng dụng qua `syncDashboardWidgets`. Công nợ chỉ cộng các đơn gắn với khách hàng còn tồn tại trong danh sách khách hiện hành; đơn thuộc khách đã xóa không được cộng vào số tổng công nợ. Widget không hiển thị danh sách/tên khách.

### 2. Ba giao diện ứng dụng
- **White Glass:** trắng ngọc trai.
- **Silver Glass:** xám bạc.
- **Sky Glass:** xanh da trời nhạt.
- Bộ chọn giao diện trong Cài đặt được rút còn ba lựa chọn. Giao diện áp dụng qua các biến Liquid Glass cho nền, card, khung nhập liệu/giá và dock 9 tab dưới cùng.
- Dữ liệu giao diện cũ (liquid/cobalt/frosted) được đưa về White Glass khi khởi tạo cấu hình cũ để tránh trạng thái không có lựa chọn đang bật.

### 3. Giữ nguyên
- Package `com.viluong.ai.business`.
- Capacitor, Gradle, Firebase, Google Drive và cấu hình API hiện có.
- Luồng micro/KWS, wake word, Native TTS, Notification Reader, AudioCoordinator và dịch vụ trợ lý hiện hữu.
- Widget thời tiết cũ và bộ chọn 5 kiểu bố cục kính của widget thời tiết.

## Kiểm tra đã thực hiện
- 41 tệp XML Android: **đều phân tích cú pháp XML hợp lệ**.
- TypeScript/TSX transpile syntax: `src/App.tsx`, `src/components/TabSettings.tsx`, `src/utils/capacitorBridge.ts` **không có lỗi cú pháp**.
- Manifest: hai provider mới đã được khai báo; hai file widget-info và mô tả string đã được thêm.
- Package identity: vẫn là `com.viluong.ai.business`.
- Workflow `.github/workflows/build-apk.yml`: YAML parse được; một workflow build APK; có các bước Bun frozen-lockfile, TypeScript check, Vite build, Capacitor sync, Gradle assembleDebug, xác minh APK và upload artifact/source ZIP.
- Android API 37 dùng package SDK `platforms;android-37.0` và workflow tạo alias `platforms/android-37`; giữ nguyên tên package này vì API 37 dùng hậu tố `.0`.
- Các action đang tham chiếu: checkout v7, setup-node v7, setup-java v6, cache v6, upload-artifact v7; các major này có tài liệu/release hiện hành. (Không pin SHA trong lần sửa này.)

## Chưa thể xác nhận bằng build thực tế
- `tsc --noEmit` chưa chạy hết vì source ZIP không có `node_modules`; thiếu type definitions `vite/client`. Ba file đã được transpile để kiểm tra cú pháp, nhưng đây **không thay thế** type-check đầy đủ.
- Đã thử Gradle compile; wrapper cần tải Gradle 9.8.2 nhưng môi trường hiện tại không phân giải được `services.gradle.org` (`UnknownHostException`). Vì vậy chưa có kết quả compile Java/Android hoặc APK.
- Chưa chạy GitHub Actions trên repository thật và chưa cài widget lên điện thoại để kiểm tra giao diện/refresh thực tế.
