# Khách Ơi Quick Task – Chrome / Edge (MV3)

## Build / cài thử
Dùng Node 22, chạy tại thư mục repository:
1. npm ci
2. Tạo .env.local theo .env.example, dùng đúng Firebase Web App config đang chạy Khách Ơi. Không đưa mật khẩu hoặc service account vào env.
3. npm run test:extension
4. npm run lint
5. npm run build
6. npm run build:extension
7. Mở chrome://extensions hoặc edge://extensions, bật Developer mode, Load unpacked, chọn extension-dist. Ghim icon. Đăng nhập bằng tài khoản SALE/ADMIN của Khách Ơi. Extension dùng phiên riêng; không đọc cookie Sapo.

Hai shop hiện được cấp quyền: tui-giay-banh-mi-ha-noi.mysapo.net và in-dongduong.mysapogo.com. Thêm shop cần bổ sung manifest và allowlist worker. Không đọc nội dung chat. Nút nổi tự hiện khi URL có conversationId, kéo thả để di chuyển. Popup icon là phương án dự phòng. Đăng nhập chỉ trong trang/popup extension. Số task đang xử lý gồm DESIGNING và WAITING_DEPOSIT; lịch sử hiện cả trạng thái kết thúc.

## Dữ liệu
Dùng chung collection tasks. Task cũ được đối chiếu từ URL bằng tenant + conversationId, không migration. Task mới lưu metadata tùy chọn và nguyên URL. Worker đọc toàn bộ collection một lần, cache 120 giây khi còn hoạt động; làm mới thủ công, khi đổi hội thoại hoặc focus (cache TTL). Số lượng có thể chậm; theo dõi Firestore quota, nếu dữ liệu lớn cần index/backfill có phân trang và bỏ full scan. Không cam kết realtime. Cảnh báo trùng tên task đang xử lý là best effort, không phải khóa chống trùng toàn hệ thống.

## Kiểm thử nghiệm thu trước khi merge/deploy
- Build web và extension với cấu hình Firebase thật; kiểm tra Chrome/Edge load unpacked không có lỗi worker.
- Đăng nhập SALE/ADMIN, sai mật khẩu, tài khoản khóa, DESIGNER; không sửa user document từ extension.
- Hai shop: mở danh sách, mở A, chuyển B không tải lại trang, back/forward; form phải đóng khi đổi khách. Không tạo task khi đổi khách trong lúc submit.
- Tạo task, đối chiếu tên, URL, UID, trạng thái và thời gian trên Dashboard; kiểm tra task cũ với query đảo thứ tự và shop khác.
- Task trùng tên: lần đầu cảnh báo, lần hai xác nhận. Enter nhanh/lặp lại không tạo hai lần từ cùng form.
- Đăng xuất, đóng/mở Chrome, drag, reset, tắt nút, số task, popup fallback.
- Kiểm tra Firestore rules bằng emulator với SALE, DESIGNER, ADMIN, disabled và admin backup restore; kiểm tra đăng nhập web SALE hiện hữu. Không deploy rules trước khi nghiệm thu.
- Không triển khai production hoặc ghi task vào Firestore thật khi chưa có tài khoản test và người dùng duyệt.

Lưu ý: web Login hiện có logic ghi role/active sau đăng nhập, có thể xung đột rules với SALE. Extension không sử dụng logic đó; cần kiểm tra/sửa riêng nếu test web phát hiện lỗi.
