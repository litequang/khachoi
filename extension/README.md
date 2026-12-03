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

## Dữ liệu / quota (v1.1)
- Không quét collection tasks trong extension. Chuyển hội thoại và nút nổi chỉ xem cache phiên trình duyệt; nếu chưa có dữ liệu thì không hiện số. Không polling Firebase. Mở popup đọc task đang xử lý của đúng conversationKey, cache 60 giây tối đa 50 hội thoại (chrome.storage.session, qua service worker restart, không qua đóng Chrome). Nút Làm mới bỏ cache. Số chỉ là ảnh chụp lần đồng bộ gần nhất, không realtime.
- Lịch sử chỉ đọc khi bấm nút Lịch sử, theo cursor từng 20 tài liệu. Không dùng offset, không tải cả lịch sử. Trùng tên kiểm tra trong task đang xử lý (best effort).
- Trước khi cài extension: deploy indexes/rules sau nghiệm thu, deploy web đã ghi conversationKey, mở Admin > Dữ liệu hệ thống > Chuẩn hóa hội thoại Sapo. Backup trước; chạy từng lô 150 task trên một máy, không restore/ghi bằng bản web cũ trong quá trình. Tiến độ lưu Firestore. Sau khi complete, extension mới cho truy vấn. Chỉ ghi metadata thiếu/sai, giữ URL/trạng thái/thời gian. Nếu dừng giữa chừng bấm tiếp tục, không quét lại. Restore backup qua bản web mới tự tính metadata. Task URL không hợp lệ không được ghép.
- Dashboard realtime chỉ nhóm đang xử lý mặc định; khi mở tab kết thúc, chỉ subscribe nhóm đó để giữ tìm kiếm toàn bộ nhóm và thứ tự cũ. Thống kê dùng count/sum trên server, làm mới thủ công. Phân trang tab lịch sử Dashboard vẫn ở client (không phải server cursor); Analytics vẫn đọc toàn bộ khi truy cập, chưa sửa nghiệp vụ báo cáo. Các số tổng hợp là ảnh chụp, không realtime.
- Quota dùng chung Firebase; truy vấn rỗng có tối thiểu một read, rule lookup/profile/index aggregation có thể thêm read; không cam kết 0 read cho popup. Không lưu cache qua đóng trình duyệt để giảm rủi ro dữ liệu tài khoản dùng chung.

## Kiểm thử nghiệm thu trước khi merge/deploy
- Build web và extension với cấu hình Firebase thật; kiểm tra Chrome/Edge load unpacked không có lỗi worker.
- Đăng nhập SALE/ADMIN, sai mật khẩu, tài khoản khóa, DESIGNER; không sửa user document từ extension.
- Hai shop: mở danh sách, mở A, chuyển B không tải lại trang, back/forward; form phải đóng khi đổi khách. Không tạo task khi đổi khách trong lúc submit.
- Tạo task, đối chiếu tên, URL, UID, trạng thái và thời gian trên Dashboard; kiểm tra task cũ với query đảo thứ tự và shop khác.
- Sau chuẩn hóa, kiểm tra index đã READY; thử task cũ có createdAt dạng Timestamp/map, task không có thời gian, hai cửa hàng, tiếp tục lô và restore backup. Kiểm tra không có request Firestore khi chỉ đổi hội thoại, mở popup nhiều lần trong TTL, lịch sử 20/trang, logout xóa cache.
- Task trùng tên: lần đầu cảnh báo, lần hai xác nhận. Enter nhanh/lặp lại không tạo hai lần từ cùng form.
- Đăng xuất, đóng/mở Chrome, drag, reset, tắt nút, số task, popup fallback.
- Kiểm tra Firestore rules bằng emulator với SALE, DESIGNER, ADMIN, disabled và admin backup restore; kiểm tra đăng nhập web SALE hiện hữu. Không deploy rules trước khi nghiệm thu.
- Không triển khai production hoặc ghi task vào Firestore thật khi chưa có tài khoản test và người dùng duyệt.

Lưu ý: web Login hiện có logic ghi role/active sau đăng nhập, có thể xung đột rules với SALE. Extension không sử dụng logic đó; cần kiểm tra/sửa riêng nếu test web phát hiện lỗi.

Kiểm thử logic trên Node 22: 7/7 PASS với mã nguồn và test có blob SHA khớp GitHub. Chưa cài dependencies/build toàn dự án, chưa kiểm thử emulator hay trình duyệt thật.
