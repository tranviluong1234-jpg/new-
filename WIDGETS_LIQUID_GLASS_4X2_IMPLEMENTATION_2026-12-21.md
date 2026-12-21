# 3 widget 4x2 Liquid Glass – 2026-12-21

- Giữ provider thời tiết/âm lịch hiện có `WeatherCalendarWidgetProvider` (4x2), nút mic hiện có và 5 skin kính lỏng.
- Thêm `BusinessOverviewWidgetProvider`: widget điều hành kinh doanh với 3 thẻ đơn hàng/công nợ/tồn kho và mic.
- Thêm `SmartAssistantWidgetProvider`: widget việc cần xử lý/thông báo và mic.
- Thêm bridge native `updateBusinessHomeWidget` và `updateAssistantHomeWidget` (đã khai báo TypeScript) để ứng dụng đẩy dữ liệu mới vào hai widget; provider lưu vào SharedPreferences `vl_business_home_widget` và `vl_smart_assistant_home_widget`; hiện có fallback chữ “Chưa đồng bộ/Mở ứng dụng” cho tới khi luồng dữ liệu ứng dụng ghi các khóa tương ứng. Không giả lập số liệu kinh doanh.
- Cả 3 widget khai báo targetCellWidth=4, targetCellHeight=2, có thể resize. Nút mic gọi lại `WidgetActionReceiver` và luồng `FloatingBubbleService.startWakeSession` đang dùng.
- Chưa nối trực tiếp các chỉ số cụ thể từ store Đơn hàng/Kho/Công nợ và danh sách thông báo hiện hữu vào hai bridge này; dữ liệu cần được gọi đẩy từ luồng UI/app tương ứng.
- Chưa chạy Gradle build/APK hoặc kiểm tra thực tế trên launcher HONOR trong môi trường này.
