# FIX REPORT — Web Video Player Controls
Date: 2026-12-21
Project: VĨ LƯƠNG BUSINESS
Package giữ nguyên: `com.viluong.ai.business`

## Nguyên nhân
Tab Web đang dùng YouTube IFrame Player API, không phải HTML5 `<video>`. Player được cấu hình `enablejsapi: 1` và `controls: 0`, nên YouTube ẩn thanh điều khiển gốc và ứng dụng phải tự cung cấp timeline/transport controls. Trước thay đổi, timeline và nút Trước/Tiếp chỉ xuất hiện ở chế độ thường; fullscreen ẩn toàn bộ khu vực đó. Đồng thời lớp gesture phủ toàn iframe có thể nhận chạm, nên control fullscreen phải đặt thành lớp riêng có z-index cao hơn và dừng propagation của pointer/touch.

## Thay đổi
1. Thêm thanh tiến trình riêng cho fullscreen: thời gian hiện tại/tổng thời lượng, input range seek, gọi `seekVideoTo()` -> IFrame API `seekTo()`.
2. Đặt lớp điều khiển fullscreen ở `z-[2147483004]`, cao hơn gesture shield (`z-20`) và chỉ nhận tương tác khi đang hiển thị; pointer/touch của thanh tua không truyền xuống lớp gesture.
3. Thêm nút Video trước / Tiếp trong fullscreen, gắn với `video.queue` và `video.currentIndex`.
4. Sửa cả nút Trước/Tiếp ở chế độ thường để disabled đúng ở đầu/cuối playlist (không còn bật chỉ vì queue có hơn một video).
5. Giữ `enablejsapi: 1`, `origin`, `playsinline: 1`, `controls: 0`: YouTube iframe được điều khiển bằng API và overlay ngoài. IFrame API không phát DOM `timeupdate` như HTML5 video; vị trí/thời lượng được cập nhật bằng poll `getCurrentTime()` / `getDuration()` mỗi 450ms, rồi timeline React render theo telemetry.

## File đã sửa / thêm
- `src/components/TabWeb.tsx` — thêm timeline + transport fullscreen; sửa disabled ở playlist boundaries.
- `tests/tabWebVideoControls.test.mjs` — mới, 5 kiểm tra source/logic.
- `package.json` — thêm `test:tab-web-video`, gắn vào `test:all-safe`.

## Kiểm tra
- `npm run test:tab-web-video`: 5/5 đạt.
- `npm run test:all-safe`: 80/80 test/assertion đạt, gồm NetworkGuard, deposit parser, swipe, TTS split, JSON export, Back navigation, async action guard, clone scan và video controls.
- TypeScript `transpileModule` cho `TabWeb.tsx`: syntax OK.
- Chưa chạy `vite build` vì repo làm việc không có `node_modules`/Vite.
- Chưa kiểm thử chạm/tua thực tế trên HONOR/MagicOS hoặc phát video thực tế từ mạng; vì vậy UI/iframe thực tế cần xác nhận trên thiết bị sau khi build APK.

## Cách kiểm thử thiết bị
1. Mở Tab Web và phát video YouTube có thời lượng.
2. Xác nhận thanh tiến trình và đồng hồ chạy ở chế độ thường.
3. Mở toàn màn hình: thanh tua và nút Trước/Phát/Tiếp phải hiện ở cạnh dưới.
4. Kéo thanh tua; xác nhận thời gian thay đổi và video seek đến vị trí chọn.
5. Playlist: video đầu tiên phải disable Trước; video cuối phải disable Tiếp; video giữa bật cả hai.
6. Chạm/giữ/thả trên timeline và các nút: không được kích hoạt gesture tua/độ sáng/âm lượng của lớp phủ video.
