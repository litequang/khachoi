# Khách Ơi Quick Task – Chrome / Edge (MV3)

## Bản 1.4.3 – giữ thông báo, dừng hoạt hình sau 5 giây
- Tích hợp `cd0afb5`, kế thừa đầy đủ bản 1.4.2 và chẩn đoán kết nối trên PC. Timer 5 giây chỉ bỏ lớp hoạt hình; thông báo tiếp tục hiện đến khi đóng ×/Để lát nữa, mở nhóm hoặc không còn thông báo chưa xem. Không thay đổi listener, quyền, cache/queue hoặc quota.
- **62/62 extension, 15/15 smoke, 1/1 realtime emulator**, lint và build extension production đạt. Test timer tiến 15 giây: thông báo vẫn hiện, hoạt hình đã dừng; cập nhật số lượng, mở nhóm và ẩn khi hết unread vẫn đúng. Realtime emulator giữ các tình huống bảng mở/đóng, tab nền mô phỏng, chuyển tab, preview và diagnostics; không được coi là xác minh realtime production.
- Đã build bằng cấu hình `khachoi` trên PC. ZIP `releases/KhachOi-Extension-v1.4.3.zip`, 238.517 byte, 6 file khớp từng byte với `extension-dist`, manifest ở gốc. SHA256 `4EEF7ABEB062AF4629862F0968B4D51FBA224292BA3AA059ADE1D31B95DA14EA`.
- Chrome Default và Edge Default hiện cùng nạp `E:\CODE\khachoi\releases\KhachOi-Extension-v1.4.2`, ID `gjagjkfmjnnjgigmbeambbelmcoanpda`. Đã cập nhật/đối chiếu file trong thư mục đó lên manifest 1.4.3, giữ đường dẫn và phiên đăng nhập. Tên thư mục vẫn 1.4.2; **cần Reload cả hai tiện ích rồi tải lại Sapo**, chưa xác nhận runtime sau Reload.
- Backup cấu hình và bản cài trước tại `E:\CODE\khachoi-backup-v1.4.3-20261204-162133`; `.env` không đổi, giữ file local/stash và các ZIP cũ. Không deploy Firebase, không sửa/xóa/chuẩn hóa task production. Không chạy lại Rules vì lần thay đổi này chỉ sửa bộ hẹn giờ hiển thị, Rules/Indexes không đổi.

## Bản 1.4.2 – chờ nghiệm thu realtime production
- Tích hợp `4f16d09` từ `feat/extension-handoff-notice`. Sửa các nhánh code 1.4.1 chặn hoạt hình khi bảng đang mở hoặc không có tab `hasFocus()`. Chỉ đánh dấu đã phát sau khi tab xác nhận thực sự hiển thị; chưa phát thì giữ lại để gửi khi tab hiện lại. Giữ nguyên seen state theo UID, queue/cache, phân quyền và lease.
- Thêm **Kiểm tra kết nối thông báo** trong Cài đặt hiển thị: project, UID đăng nhập/listener, trạng thái/lỗi, thời điểm snapshot server, số task chờ/hợp lệ, kiểm tra UID, số tab và số chưa xem. Đọc trạng thái trong worker, không thêm query/polling, không trả token hoặc nội dung task. Nút này chỉ được gọi từ popup tin cậy. Khi không có task chờ, UI nói rõ chưa có task để đối chiếu UID.
- Production `khachoi`: index `createdByUid ASC + status ASC` (`CICAgJim14AK`) và hai index cũ đều **READY**, xác nhận qua Firebase CLI ngày 04/12/2026. Rules vẫn là `244f8382-454c-4921-8da3-58b8d1ed5dea`; không deploy lại Rules/Indexes/Hosting, không ghi task production.
- **61/61 extension, 20/20 Rules, 15/15 smoke, 1/1 realtime emulator**, lint và build extension production đạt. Hai Chrome profile tạm kiểm tra preview đúng tên, diagnostics nhận snapshot server emulator, bảng đóng/mở, nhận bù khi quay lại và tab Sale thứ hai. Trạng thái tab nền được mô phỏng bằng visibility event trong bản test vì headless Chrome luôn báo visible. Các kết quả này **không xác minh realtime production**.
- Máy hiện tại có Chrome Default và Edge Default cùng nạp `E:\CODE\khachoi\releases\KhachOi-Extension-v1.4.1`, extension ID `ibmkoleifdkncfakampfjjlmfdfmfifl`. Đã sao chép/đối chiếu từng file build 1.4.2 vào đúng thư mục đang nạp, giữ nguyên đường dẫn/ID để giữ phiên. Tên thư mục cũ vẫn là 1.4.1, manifest bên trong là 1.4.2. Cần Reload ở **cả Chrome và Edge**, rồi tải lại mọi tab Sapo; chưa xác nhận runtime sau Reload.
- ZIP `releases/KhachOi-Extension-v1.4.2.zip`: 238.513 byte, 6 file khớp từng byte với `extension-dist`, manifest tại gốc; SHA256 `28C1FC4F20FC686550A1365AF0F750E609FB0D81088218B5EB5CD2882A12E86A`. Config và thư mục cài cũ đã sao lưu ở `E:\CODE\khachoi-backup-v1.4.2-20261204-160832`; `.env` không đổi.
- **Chưa merge main.** Computer Use bị chặn vì không xác định chắc chắn URL trình duyệt; người dùng đang đăng nhập trên hai trình duyệt và yêu cầu chuẩn bị bản cài để tự test. Chưa xác nhận snapshot/UID task/thông báo trong các phiên production này. Nút Thử thông báo chỉ chứng minh phần hiển thị, không chứng minh realtime.

Nghiệm thu trên hai phiên production trước khi merge:
1. Reload tiện ích tại `chrome://extensions` và `edge://extensions`, kiểm tra version **1.4.2**, tải lại Sapo.
2. Ở tài khoản SALE, mở Cài đặt hiển thị → **Kiểm tra kết nối thông báo**. Cần project `khachoi`, kết nối `ready`, có thời điểm snapshot server, UID đăng nhập trùng UID listener. Bấm **Thử thông báo** để kiểm tra phần hiển thị.
3. Dùng task do chính Sale đó tạo; Thiết kế chuyển sang Đợi cọc/Đợi lên đơn. Task cũ trên lần cài đầu là baseline, vì vậy phải phát sinh một lần chuyển trạng thái mới. Sale tự đổi trạng thái sẽ không tự nhận thông báo.
4. Kiểm tra ba lần chuyển mới: bảng Sale đóng, bảng mở và Sale ở tab nền rồi quay lại/chuyển sang tab Sapo khác. Thông báo phải đúng tên Sale; badge còn đến khi xem đúng nhóm, không tự mất khi chỉ đổi tab.
5. Gửi kết quả và nội dung mục kiểm tra kết nối nếu lỗi; đối chiếu UID task cụ thể qua query production được giới hạn theo UID trước khi sửa dữ liệu hoặc merge main.

## Bản 1.4.1 – thông báo bàn giao cá nhân hóa
- Tích hợp `feat/extension-handoff-notice` tại `08ed572`, kế thừa main `f4a1259`: giữ quyền SALE hỗ trợ lên đơn, lease/transaction, chọn task rõ ràng, icon và giao diện cố định trên PC. Không thay đổi Rules hoặc nghiệp vụ lên đơn trong lần tích hợp này.
- **59/59 extension, 20/20 Rules emulator, 15/15 smoke và 1/1 realtime Chrome MV3** đạt; lint, build web và extension production đạt. Build web còn cảnh báo kích thước chunk cũ, không chặn build.
- Test realtime mới chạy hai Chrome profile độc lập, Auth/Firestore emulator thật và worker MV3: DESIGNER bàn giao Đợi cọc/Đợi lên đơn; SALE nhận đúng tên hồ sơ (`Nguyễn Thị Dung` → `Dung`), mở đúng danh sách, xác nhận đã xem và tải lại Sapo. Test Rules còn kiểm tra nhiều tab, stale acknowledgement không che revision mới, tự đổi trạng thái không báo, không gửi cho creator khác và giữ đã xem sau worker restart. Không ghi/xóa task production.
- `npm run test:realtime` chỉ chạy trong `firebase emulators:exec --project demo-khachoi-review --config firebase.emulator.json --only auth,firestore "npm run test:realtime"`. Bản build test dùng thư mục tạm, endpoint localhost và hai hồ sơ Chrome dùng một lần; không sửa `extension-dist`, không dùng hồ sơ Chrome cá nhân hoặc cấu hình Firebase production.
- Một listener chung trong worker cho SALE đang mở Sapo, query `createdByUid == UID` và hai trạng thái chờ. Không đọc lịch sử hoặc polling database; heartbeat là message nội bộ. Listener có chi phí đọc snapshot đầu, thay đổi và kết nối lại; không cam kết quota bằng 0. Seen state lưu local theo UID; đọc task production chỉ khi người dùng sử dụng extension như bình thường.
- Đã sao lưu cấu hình/Rules/index metadata tại `E:\CODE\khachoi-backup-v1.4.1-20261204-154724` trước khi deploy riêng index vào project `khachoi`. Index `createdByUid ASC + status ASC` (`CICAgJim14AK`) đã **READY** lúc 15:52 ngày 04/12/2026; hai index cũ vẫn READY. Không deploy Hosting hoặc thay Rules; giữ ruleset `244f8382-454c-4921-8da3-58b8d1ed5dea`.
- Đã build bằng cấu hình Firebase production trên PC và kiểm tra bundle không chứa endpoint emulator. Sản phẩm `E:\CODE\khachoi\extension-dist`; ZIP `releases/KhachOi-Extension-v1.4.1.zip`, 234.441 byte, manifest ở gốc và 6 file khớp từng byte với build. SHA256 `09504295F14BE3948C728EB2202F6BCE04AD42F82F1D8FC4034C18A54B5250BF`.
- Thư mục unpacked đang dùng trên PC đã được thay bằng build mới. Chưa xác nhận Reload trong Chrome cá nhân: Computer Use bị dừng vì không xác định chắc chắn URL hiện tại. Cần bấm Reload tại `chrome://extensions`, sau đó tải lại các tab Sapo. Kiểm thử tự động là hai phiên Chrome độc lập trên PC; chưa xác nhận end-to-end trên hai máy vật lý của nhân viên.

## Bản 1.3.5 – SALE hỗ trợ lên đơn và icon
- Mã `745c040` đã merge/push main và nhánh quick-actions. Đã deploy riêng Rules lên project `khachoi`, ruleset `244f8382-454c-4921-8da3-58b8d1ed5dea` tải lại khớp source; hai index vẫn READY, không deploy Hosting. ZIP 98.761 byte, 6 file khớp build, SHA256 `9D151EBCB9ECA32EF7C54DD8AC4909A437EBAB6F44700A819DD3FA73342B199A`.
- Người dùng đã yêu cầu SALE được lên đơn hộ khi chọn **Tất cả**; **Của tôi** chỉ lọc/chọn task do chính tài khoản tạo. Áp dụng cả hàng đợi và thao tác ngay trong hội thoại; gửi scope rõ ràng và giữ scope lúc nhận đơn đến khi hoàn tất/bỏ qua. Không thay đổi người tạo task hay lượt xử lý thiết kế. SALE vẫn không có các nút Đợi cọc/Đợi lên đơn của DESIGNER/ADMIN.
- Rules cho SALE đang hoạt động giữ chỗ task đang mở của người khác. Giữ nguyên ba role hợp lệ, UID/token của lease, thời hạn, transaction chống tranh đơn, kiểm tra key/status trước khi lưu; không cấp quyền quản trị hoặc sửa người tạo. Của tôi/Tất cả là bộ lọc công việc; không phải ranh giới phân quyền đọc dữ liệu.
- Icon SVG nội bộ: Danh sách Task, Lịch sử, tiêu đề Khách Ơi và badge vai trò thay cho nhãn role bằng chữ, có tooltip/nhãn trợ năng. Không thêm thư viện hoặc tải icon từ mạng; giữ kích thước bảng và nút nổi.
- **51/51 extension, 19/19 Rules emulator, 15/15 smoke**, lint và build extension đạt. Có test SALE nhận/lên đơn của tài khoản khác, Mine từ chối nhận task khác, giữ nguyên creator/design clock, chống chiếm lease và scope chuyển bằng cache. Tất cả test ghi dữ liệu chỉ chạy trong emulator/mock, không ghi task production.
- Không thêm query, full scan hay polling. Queue active dùng chung và TTL 60 giây không đổi; đổi scope chỉ lọc mảng đã cache, không gọi Firebase. Chi phí xử lý mỗi đơn theo luồng cũ; nhiều thao tác thực tế hoặc transaction retry khi tranh task vẫn có thể tăng read/write. Tham khảo [Firestore billing](https://firebase.google.com/docs/firestore/pricing), [transaction contention](https://firebase.google.com/docs/firestore/transaction-data-contention).
- Thư mục PC `E:\CODE\khachoi\extension-dist` đã build 1.3.5; ZIP `releases/KhachOi-Extension-v1.3.5.zip`. Cần Reload ở `chrome://extensions` rồi tải lại Sapo. Backup config/Rules trước cập nhật tại `E:\CODE\khachoi-backup-v1.3.5-20261204-151020`; giữ ZIP cũ, file local và stash, không quét lại dữ liệu thật.

## Bản 1.3.4 – nhập mã trước, chọn task sau
- Đã merge/push mã `41b2f21` vào main và nhánh quick-actions. Ngày 04/12/2026 lúc 14:54 giờ Việt Nam đã deploy riêng Rules kế thừa V1.3.2 cho project `khachoi`; ruleset `7b4c215e-7018-4cad-80c5-8d6c3b5463ad` tải lại khớp source. Hai index vẫn READY; không deploy Hosting/Indexes, không ghi/xóa/chuẩn hóa task thật.
- ZIP phân phối 96.936 byte, 6 file khớp từng byte với extension-dist, version 1.3.4. SHA256 `5A4C68AE1A7C6863C5BE3EA304058DF625C9559C20B48DC13E1522227D534D3D`, có checksum đi kèm. Đã xác nhận Chrome vẫn trỏ tới `E:\CODE\khachoi\extension-dist`, thư mục này đã build bản mới; chưa xác nhận Reload trong Chrome cá nhân. Người dùng bấm Reload ở `chrome://extensions` rồi tải lại Sapo để test.
- Tích hợp `feat/extension-quick-actions` tại `010d517`, kế thừa đầy đủ 1.3.2/1.3.3 và các sửa PC trên main. SALE chỉ thao tác nhanh trên task của mình; DESIGNER/ADMIN có thêm Đợi cọc, Đợi lên đơn. Giữ nguyên lease theo UID/token, transaction kiểm tra task/key/status, cache queue 60 giây và lịch sử cursor 20.
- Hội thoại nhiều task mở bảng chọn sau khi nhập mã, không chọn radio mặc định; chỉ ghi khi xác nhận task cụ thể. Cả khi chỉ một task hợp lệ trong hội thoại nhiều task vẫn phải chọn. Hủy giữ mã và không ghi/đọc thêm Firebase; đổi hội thoại xóa draft/picker, task đổi trạng thái vô hiệu lựa chọn cũ. Task duy nhất không đổi hoặc task đã giữ chỗ được xử lý trực tiếp. Đợi cọc/Đợi lên đơn/Đuổi khách cùng cơ chế chọn; Đuổi khách còn cần xác nhận.
- Đã đạt **49/49 test extension**, **18/18 Rules emulator**, **15/15 Chromium smoke**, lint và build extension. Smoke gồm luồng trực tiếp qua SDK MV3 ở cả hai host Sapo/ba vai trò, hội thoại 0/1/nhiều task, hủy/chọn lại, không gắn mã nhầm task, radio không ghi dữ liệu, key/status cũ, tên dài, focus, lease/gia hạn và thống kê thiết kế. Test dữ liệu mô phỏng/emulator, không ghi task production. Cập nhật assertion giao diện cho ô mã ở trên và chiều cao 520px; thu gọn thông tin lặp để bảng chính tiếp tục không cuộn ở viewport PC.
- Production trước cập nhật vẫn dùng Rules 1.3.0 (`0d922ec9-61b0-480b-ba61-b4ed6f20b8eb`). Rules 1.3.2 chỉ mở trạng thái có thể giữ chỗ thành DESIGNING/WAITING_DEPOSIT/WAITING_ORDER; kiểm tra chủ task, role, token và thời hạn không đổi. Không có Rules mới riêng cho 1.3.4, không cần deploy Hosting/Indexes. Backup config và Rules đang deploy tại `E:\CODE\khachoi-backup-v1.3.4-20261204-145224`; không quét lại hay chuẩn hóa dữ liệu cũ.
- Sản phẩm: `extension-dist` và `releases/KhachOi-Extension-v1.3.4.zip`; manifest tại gốc, không chứa env/source/tests. ZIP cũ, file local `Khachoi-extension.zip`, Firebase config và stash được giữ nguyên.

## Bản 1.3.1 – giao diện gọn
- Tích hợp `feat/extension-compact-ui`, commit `b558f14`, từ main `f393ddb`; giữ toàn bộ permissions, transaction và cache của 1.3.0. Chỉ thay đổi giao diện extension, không deploy Hosting/Rules/Indexes và không ghi dữ liệu production.
- Bảng chính 320×488, không cuộn ở các viewport PC 1280×720, 1366×768 và 1920×1080, kể cả nhập mã đơn. Danh sách trái cuộn độc lập; tên dài rút gọn có tooltip. Thiết kế xanh dương, lên đơn xanh lá, chờ cọc vàng, Đuổi khách đỏ. Chuyển hội thoại ẩn form mã đơn khi không đúng khách; gia hạn giữ nguyên mã đang nhập, bỏ qua/Đuổi khách giữ nghiệp vụ cũ.
- Đã đạt 41/41 test extension, 12/12 smoke, lint và build extension. Worker, Rules, Indexes và nghiệp vụ không thay đổi so với main 1.3.0. Thư mục extension đang cài trên PC `E:\CODE\khachoi\extension-dist` đã build 1.3.1; chưa xác nhận Reload trong Chrome cá nhân, cần bấm Reload tại `chrome://extensions` rồi tải lại Sapo.
- ZIP: `releases/KhachOi-Extension-v1.3.1.zip`, manifest tại gốc; chỉ chứa sản phẩm build. Các ZIP cũ, cấu hình Firebase và stash local cũ được giữ nguyên.

## Bản 1.3.0 – bảng cố định và vòng lên đơn
- Triển khai đã xác minh lúc **10:35 ngày 04/12/2026 (giờ Việt Nam)**: mã `1e7e3cc` đã merge fast-forward lên main, push cả hai nhánh; Firebase project `khachoi` deploy Rules, Indexes, Hosting thành công. Hai index READY. Ruleset `0d922ec9-61b0-480b-ba61-b4ed6f20b8eb` tải lại khớp source; Hosting version `sites/khachoi/versions/c2f202141f52a8e7` tại [khachoi.web.app](https://khachoi.web.app). HTML, JS `index-aXP4dG0c.js` và CSS `index-Dg-2jtxq.css` khớp build; kiểm tra UI production Login/route admin không có lỗi JS, không ghi dữ liệu thật.
- ZIP phân phối `releases/KhachOi-Extension-v1.3.0.zip`: **90.213 byte**, 6 file khớp từng byte với extension-dist, version 1.3.0 và manifest tại gốc. SHA256 `38A580C9044033FACAC97F44C4DA81CE301B8F283A030EC5B7FD7B4DC21A550C`; có file checksum đi kèm. Không chứa env/source/tests. Log và ảnh QA ở `E:\CODE\khachoi-review-tools\v1.3.0-*`; backup và ZIP local được giữ ngoài nội dung commit.
- Tích hợp `feat/extension-fixed-workspace` tại `462c82e` với toàn bộ sửa permissions 1.2.1 trên main. Giữ nút nổi và cấu hình Firebase `khachoi`; không áp dụng/xóa stash giao diện local cũ.
- Bảng chính cố định 320×535 (giới hạn viewport), bảng phụ bên trái cuộn riêng; khi màn hình hẹp dùng overlay. Ba nhóm Task / Đợi cọc / Đợi lên đơn; Task có Mới tạo / Đang xử lý. Task hội thoại và lịch sử nằm ở bảng phụ, lịch sử cursor 20; lỗi dạng toast. Badge và danh sách rỗng không làm thay đổi vị trí/kích thước bảng chính.
- SALE lên đơn của chính mình theo thời điểm chờ cũ nhất. DESIGNER kế thừa SALE, có chế độ thiết kế/lên đơn và hỗ trợ tất cả nhân viên. Mã đơn chỉ xác nhận ở đúng task/hội thoại, kiểm tra lại trong transaction; bỏ qua không ghi task; Đuổi khách cần xác nhận. Chỉ DESIGNER mở task thiết kế mới tăng lượt; hỗ trợ lên đơn và các vai trò khác không đổi thống kê thiết kế. Web cũng không ghi lượt thiết kế khi mở task ngoài DESIGNING.
- Giữ chỗ liên máy tại `orderClaims/{taskId}` bằng transaction, token riêng theo lượt/tab, thời hạn 5 phút; có nút gia hạn thủ công, hết hạn phải gia hạn trước khi xác nhận. Rules chỉ cho SALE nhận đơn của mình; DESIGNER/ADMIN có thể hỗ trợ. Chỉ point-get claim, không cho list; chặn chiếm lease còn hạn và chặn nhân viên khác đổi trạng thái task đang được giữ chỗ. Bỏ qua/thành công xóa lease. Đóng tab hoặc mất phiên để lease tự hết hạn. Không tạo đơn Sapo qua API: nhân viên vẫn phải kiểm tra Sapo trước khi tạo; giữ chỗ không bảo đảm chống trùng bên ngoài app, sau hết hạn, hoặc thao tác quản trị restore.
- Cache queue dùng chung qua worker/session giữa các tab, TTL gốc 60 giây. Tạo/mở/đổi trạng thái cập nhật đúng row, không tải lại cả queue sau mỗi thao tác; một point read cho row còn active lấy timestamp server chính xác để lần mở tiếp không tự báo stale. NEXT_ORDER kiểm tra tối đa 20 ứng viên bằng point reads, bỏ qua đơn đã được giữ chỗ; không polling DB, không quét lịch sử. Có thể cần Làm mới để nhận thay đổi từ PC khác. Luồng theo UID/tab khôi phục khi Sapo reload; không tồn tại sau đóng toàn bộ Chrome.
- Kiểm thử local: 41/41 extension, 17/17 Rules emulator, 9/9 Chromium smoke gồm ba vai trò trên cả hai host Sapo bằng fixture; kiểm tra tranh lease, expiry/takeover, mã đơn sai key, reload, legacy, quyền và hình học UI. Lint và hai build đạt; bundle web còn cảnh báo >500 kB. Kiểm thử dùng profile/dữ liệu riêng, không phải phiên Sapo production đăng nhập thật. Công cụ Chrome cá nhân đã bị dừng vì không xác định chắc chắn URL; chưa xác nhận Reload extension hoặc nghiệp vụ trên hai shop thật.
- Đã sao lưu 703 task, raw Firestore, cấu hình, Rules production và Hosting vào `E:\CODE\khachoi-backup-v1.3.0-20261204-102947`, không ghi/xóa/chuẩn hóa task production. Sản phẩm: `dist`, `extension-dist`, `releases/KhachOi-Extension-v1.3.0.zip`. Chrome trên PC đang dùng `extension-dist`; sau build cần bấm Reload tại `chrome://extensions` và tải lại tab Sapo.
- Đối chiếu transaction và Rules: [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions), [Rules conditions](https://firebase.google.com/docs/firestore/security/rules-conditions). Callback transaction có thể chạy lại, không điều hướng hay ghi session bên trong callback.

## Bản 1.2.1 – sửa quyền hàng đợi công việc
- Đã merge fast-forward và push mã sửa `39caa27` lên `main` và `feat/extension-work-queue`, không xung đột. Triển khai project `khachoi` lúc **10:17 ngày 04/12/2026 (giờ Việt Nam)**: Indexes thành công, cả hai READY; Rules release `eac79d7f-a0f1-483d-b919-9b2c4564fb92` khớp source; Hosting version `sites/khachoi/versions/216e73602ff2fcc2` tại [khachoi.web.app](https://khachoi.web.app). HTML, JS `index-dqS5Q-8s.js`, CSS `index-C3oUxQwk.css` khớp build local. Chromium riêng xác nhận Login, bảo vệ route admin và không có lỗi JavaScript; chưa kiểm thử ghi dữ liệu bằng tài khoản production thật.
- ZIP SHA256: `DB55D7165384FFDC25F605EF46C978EE8574E4701A8C2DEA4647335D506FCFCF`. Thư mục sản phẩm web: `E:\CODE\khachoi\dist`; extension: `E:\CODE\khachoi\extension-dist`. Build web còn cảnh báo bundle lớn hơn 500 kB, không làm thất bại build. Không xóa/reset/chuẩn hóa dữ liệu production; thay đổi local cũ và Firebase config vẫn được bảo toàn.
- Nền tảng: `feat/extension-work-queue`, commit tham chiếu `3f1057d`. Project thực tế là `khachoi`. Giữ nguyên giao diện nút nổi và workspace của V1.2.
- Nguyên nhân đã tái hiện bằng Rules production trong emulator: SALE/DESIGNER vẫn tạo và đọc task được, nhưng Rules V1.1.1 chưa cho ghi `lastDesignOpenedAt`, `saleWaitingAt` hoặc trạng thái `WAITING_ORDER`. Vì vậy mở task/mở tiếp theo của DESIGNER và bàn giao trạng thái mới bị permission-denied; ADMIN thành công nhờ quyền quản trị.
- Rules mới chỉ bổ sung các trường/thao tác workflow cần thiết. DESIGNER kế thừa quyền SALE. Mở thiết kế yêu cầu DESIGNER, tăng đúng một lượt, đúng UID và thời gian server; hỗ trợ bộ đếm legacy thiếu/null. Trường saleWaitingAt mới phải là thời gian server của trạng thái chờ; cập nhật trạng thái không được sửa đồng hồ thiết kế. Quyền admin restore và các trường dữ liệu cũ được giữ.
- Lỗi permission trả thêm operation/code và mô tả thao tác bị chặn. Queue cache dùng cùng hàng chờ ghi với logout để tránh dữ liệu phiên cũ xuất hiện lại. Không thêm full scan/history polling; WORK chỉ đọc các trạng thái đang hoạt động, cache 60 giây; lịch sử theo cursor 20 task.
- Kiểm thử: **33/33 extension**, **14/14 Rules emulator**, **5/5 Chromium smoke**, lint, build web và build extension đạt. Bao gồm tạo/mở/bàn giao của cả ba vai trò, ưu tiên task chưa mở cũ nhất rồi task đã mở lâu nhất, giao dịch ứng viên cũ, legacy counter, timestamp giả, SPA liên tục và chặn submit key cũ. Bộ test tham chiếu có lỗi ngoặc và assertion quota cũ chưa tính query workspace; đã sửa để kiểm tra riêng từng truy vấn có scope.
- Trước deploy đã sao lưu cấu hình, Rules production, thông tin Hosting và **703 task** tại `E:\CODE\khachoi-backup-v1.2.1-20261204-100002`. Backup task một lần theo snapshot/cursor, gồm JSON khôi phục và raw Firestore để giữ đủ kiểu dữ liệu; nằm ngoài Git. Không chạy chuẩn hóa hay ghi task production khi kiểm thử.
- Sản phẩm: `releases/KhachOi-Extension-v1.2.1.zip`, manifest ở gốc, version 1.2.1. Chrome trên PC đang nạp từ `E:\CODE\khachoi\extension-dist`, đã được cập nhật bởi build. Công cụ UI tự dừng do không xác định được URL Chrome để thực thi chính sách; chưa xác nhận bấm Reload trên Chrome cá nhân. Các kiểm thử browser dùng Chromium/profile riêng với Firebase giả lập, không tác động phiên Sapo thật.

## Bản 1.1.1
- Tất cả vai trò hợp lệ của app: **ADMIN, SALE, DESIGNER** đều đăng nhập, xem và tạo task qua extension khi tài khoản đang hoạt động. Worker và Firestore Rules cùng cho phép DESIGNER tạo task có origin EXTENSION. Tài khoản khóa/thiếu hồ sơ/vai trò lạ vẫn bị chặn; không cấp thêm quyền quản trị.
- Nút nổi có icon hội thoại SVG, nền xanh chuyển sắc, chữ dùng font hệ thống riêng và badge số task. Giữ kéo thả, tự giới hạn vị trí theo kích thước nút thực tế, hỗ trợ màn hình nhỏ, focus bàn phím và trạng thái aria-expanded. Cache/quota và truy vấn hội thoại giữ nguyên.
- Kiểm thử bản này: extension **22/22**, Firebase emulator **12/12**, Chromium **5/5** (web, UI kéo thả/resize và đăng nhập/tạo task của từng vai trò), lint và build extension đạt.
- ZIP mới: `releases/KhachOi-Extension-v1.1.1.zip`. Giải nén đè vào thư mục extension đang cài và bấm Reload tại `chrome://extensions` hoặc `edge://extensions`, rồi tải lại tab Sapo. Kiểm tra version 1.1.1; bản ZIP/thư mục giải nén 1.1 cũ được giữ nguyên để người dùng chủ động cập nhật.

## Build / cài thử
Dùng Node 22, chạy tại thư mục repository:
1. npm ci
2. Tạo .env.local theo .env.example, dùng đúng Firebase Web App config đang chạy Khách Ơi. Không đưa mật khẩu hoặc service account vào env.
3. npm run test:extension
4. npm run lint
5. npm run build
6. npm run build:extension
7. Mở chrome://extensions hoặc edge://extensions, bật Developer mode, Load unpacked, chọn extension-dist. Ghim icon. Đăng nhập bằng tài khoản ADMIN/SALE/DESIGNER đang hoạt động của Khách Ơi. Extension dùng phiên riêng; không đọc cookie Sapo.

Hai shop hiện được cấp quyền: tui-giay-banh-mi-ha-noi.mysapo.net và in-dongduong.mysapogo.com. Thêm shop cần bổ sung manifest và allowlist worker. Không đọc nội dung chat. Nút nổi tự hiện khi URL có conversationId, kéo thả để di chuyển. Popup icon là phương án dự phòng. Đăng nhập chỉ trong trang/popup extension. Số task đang xử lý gồm DESIGNING và WAITING_DEPOSIT; lịch sử hiện cả trạng thái kết thúc.

## Dữ liệu / quota (v1.1)
- Không quét collection tasks trong extension. Chuyển hội thoại và nút nổi chỉ xem cache phiên trình duyệt; nếu chưa có dữ liệu thì không hiện số. Không polling Firebase. Mở popup đọc task đang xử lý của đúng conversationKey, cache 60 giây tối đa 50 hội thoại (chrome.storage.session, qua service worker restart, không qua đóng Chrome). Nút Làm mới bỏ cache. Số chỉ là ảnh chụp lần đồng bộ gần nhất, không realtime.
- Lịch sử chỉ đọc khi bấm nút Lịch sử, theo cursor từng 20 tài liệu. Không dùng offset, không tải cả lịch sử. Trùng tên kiểm tra trong task đang xử lý (best effort).
- Trước khi cài extension: deploy indexes/rules sau nghiệm thu, deploy web đã ghi conversationKey, mở Admin > Dữ liệu hệ thống > Chuẩn hóa hội thoại Sapo. Backup trước; chạy từng lô 150 task trên một máy, không restore/ghi bằng bản web cũ trong quá trình. Tiến độ lưu Firestore. Sau khi complete, extension mới cho truy vấn. Chỉ ghi metadata thiếu/sai, giữ URL/trạng thái/thời gian. Nếu dừng giữa chừng bấm tiếp tục, không quét lại. Restore backup qua bản web mới tự tính metadata. Task URL không hợp lệ không được ghép.
- Dashboard realtime chỉ nhóm đang xử lý mặc định; khi mở tab kết thúc, chỉ subscribe nhóm đó để giữ tìm kiếm toàn bộ nhóm và thứ tự cũ. Thống kê dùng count/sum trên server, làm mới thủ công. Phân trang tab lịch sử Dashboard vẫn ở client (không phải server cursor); Analytics vẫn đọc toàn bộ khi truy cập, chưa sửa nghiệp vụ báo cáo. Các số tổng hợp là ảnh chụp, không realtime.
- Quota dùng chung Firebase; truy vấn rỗng có tối thiểu một read, rule lookup/profile/index aggregation có thể thêm read; không cam kết 0 read cho popup. Không lưu cache qua đóng trình duyệt để giảm rủi ro dữ liệu tài khoản dùng chung.

## Kiểm thử nghiệm thu trước khi merge/deploy
- Build web và extension với cấu hình Firebase thật; kiểm tra Chrome/Edge load unpacked không có lỗi worker.
- Đăng nhập thành công bằng ADMIN/SALE/DESIGNER; từ chối sai mật khẩu, tài khoản khóa, thiếu hồ sơ hoặc vai trò lạ; không sửa user document từ extension.
- Hai shop: mở danh sách, mở A, chuyển B không tải lại trang, back/forward; form phải đóng khi đổi khách. Không tạo task khi đổi khách trong lúc submit.
- Tạo task, đối chiếu tên, URL, UID, trạng thái và thời gian trên Dashboard; kiểm tra task cũ với query đảo thứ tự và shop khác.
- Sau chuẩn hóa, kiểm tra index đã READY; thử task cũ có createdAt dạng Timestamp/map, task không có thời gian, hai cửa hàng, tiếp tục lô và restore backup. Kiểm tra không có request Firestore khi chỉ đổi hội thoại, mở popup nhiều lần trong TTL, lịch sử 20/trang, logout xóa cache.
- Task trùng tên: lần đầu cảnh báo, lần hai xác nhận. Enter nhanh/lặp lại không tạo hai lần từ cùng form.
- Đăng xuất, đóng/mở Chrome, drag, reset, tắt nút, số task, popup fallback.
- Kiểm tra Firestore rules bằng emulator với SALE, DESIGNER, ADMIN, disabled và admin backup restore; kiểm tra đăng nhập web SALE hiện hữu. Không deploy rules trước khi nghiệm thu.
- Không triển khai production hoặc ghi task vào Firestore thật khi chưa có tài khoản test và người dùng duyệt.

## Rà soát nội bộ ngày 04/12/2026
- Bắt đầu từ `e222529` trên `feat/khachoi-sapo-extension`. Giữ nguyên Firebase Web App config hiện tại (`khachoi`), không ghi dữ liệu production.
- Login web chỉ xác thực và đọc hồ sơ hiện có; không ghi lại role/active, không tự tạo user, không tự mở khóa. SALE giữ nguyên quyền. Hồ sơ thiếu/khóa/vai trò lạ được từ chối và đăng xuất. AuthProvider hủy listener cũ khi đổi tài khoản/unmount, bỏ kết quả từ phiên cũ.
- Rules chặn cả ADMIN bị khóa tự kích hoạt lại tài khoản. ADMIN đang hoạt động vẫn có thể quản trị user, chuẩn hóa và phục hồi backup.
- Đọc/ghi cache lỗi không chặn truy vấn/tạo task thành công. Đăng nhập extension thất bại xóa phiên trước. Badge dùng thời hạn cache gốc, không kéo dài TTL khi mở lại popup/xem lịch sử. Yêu cầu Chromium 120 trở lên được khai báo trong manifest.
- Backup JSON được chuyển lại thành Firestore Timestamp trước khi ghi, kể cả seconds = 0. Kiểm tra ID và hydrate toàn bộ file trước lô ghi đầu tiên; giữ các trường nghiệp vụ và tính lại metadata từ URL. Chuẩn hóa chỉ patch metadata, idempotent, giữ sort time hợp lệ. Firestore lưu Timestamp ở độ chính xác microsecond.
- Cập nhật lockfile bằng các bản vá tương thích; override `@grpc/grpc-js ~1.13.6` vì Firebase Node dependency còn ghim nhánh 1.9. Không hạ Firebase SDK. `npm audit`: 0 lỗ hổng tại thời điểm kiểm tra.
- `npm run test:extension`: 21/21; `npm run test:rules`: 11/11 trên Auth + Firestore emulator, project `demo-khachoi-review`; `npm run test:smoke`: 2/2, gồm production web bundle/Login/bảo vệ route và Chromium MV3 đăng nhập/tạo task/cache/logout với Firebase giả lập và DNS ngoài bị chặn. `npm run lint`, `npm run build`, `npm run build:extension` đều đạt. Web còn cảnh báo chunk lớn hơn 500 kB; không phải lỗi build.
- Hai composite indexes trong `firestore.indexes.json` khớp query task đang xử lý và lịch sử. Lịch sử dùng `conversationSortMs DESC, __name__ DESC`; Firestore tự thêm `__name__` cùng chiều field cuối.
- Trước lần triển khai được duyệt bên dưới, đã kiểm tra production bằng thao tác chỉ đọc ngày 04/12/2026: project `khachoi`, database `(default)` có **0 composite indexes**, chưa có hai index của extension. Rules release `cloud.firestore` dùng ruleset `79f3388c-b91d-4c02-8089-5729aca22c67`, cập nhật lần cuối 26/08/2026. Bản cũ chưa có quyền cho `system/conversationIndexV1`.
- Rules production trước deploy còn cho tài khoản đã xác thực nhưng thiếu hồ sơ tự ghi hồ sơ của mình mà không kiểm tra role/active. Rules mới loại bỏ quyền tự cấp này: ADMIN đang hoạt động phải cấp/khôi phục hồ sơ. Bản cũ cũng chưa kiểm tra creator/origin/status/time khi tạo task như Rules mới.
- Không thêm full scan hay polling tasks. Test worker đếm request để xác nhận badge chỉ dùng session cache, CONTEXT lặp trong TTL không query lại, gộp request đồng thời, lịch sử limit 20/cursor, không fallback scan khi chưa chuẩn hóa. **Giới hạn cũ:** Analytics vẫn subscribe toàn bộ tasks khi mở trang; export backup cũng đọc toàn bộ khi bấm. Dashboard subscribe task mở và nhóm kết thúc đang xem; chưa có server pagination cho Dashboard. Không dùng các luồng đó để đo quota riêng của extension.

Chạy lại kiểm thử trên Node 22 và Java 21, dùng Firebase CLI đã cài:
```powershell
npm ci
npm run test:extension
npm run lint
npm run build
npm run build:extension
firebase emulators:exec --project demo-khachoi-review --config firebase.emulator.json --only 'auth,firestore' "npm run test:rules"
npx playwright install chromium
npm run test:smoke
```
`test:rules` từ chối chạy nếu không trỏ đúng hai emulator local. Không đọc `.env` trong tests Firebase. Smoke Chromium dùng trình duyệt/profile riêng, không dùng phiên Chrome/Edge cá nhân. Kiểm thử trên Sapo và tài khoản production thực vẫn cần người dùng duyệt riêng.

## Triển khai đã hoàn tất ngày 04/12/2026
- Người dùng đã duyệt merge/deploy. Nhánh feature được merge fast-forward và push lên `main`; mã nguồn triển khai ở commit `1f2865c` (bỏ hàm Rules không dùng, hết cảnh báo biên dịch Rules). Thay đổi local cũ vẫn giữ trong stash và thư mục backup.
- Đã chạy lại `npm ci`, extension 21/21, Auth/Firestore emulator 11/11, Chromium smoke 2/2, lint và hai build. Audit 0 lỗ hổng. ZIP có 6 file khớp bản extension build lại trên main.
- Đã tạo hai composite indexes, chờ và xác nhận cả hai **READY**, rồi deploy Rules + Hosting cho project `khachoi`. Không dùng force, không xóa index/task và không chạy chuẩn hóa dữ liệu thật.
- Hosting phát hành lúc **09:11 ngày 04/12/2026 (giờ Việt Nam)**, URL [khachoi.web.app](https://khachoi.web.app), version `sites/khachoi/versions/96d9645b88413129`. Phiên bản trước là `sites/khachoi/versions/0cb7bf709c3a02e3`.
- Rules production sau deploy dùng ruleset `fd5c8324-03e4-4b6d-9bb7-748cf8beb038`; đã tải lại và so khớp với source. HTML, JS `index-CnujntVA.js` và CSS `index-BuCtMyS8.css` trên Hosting khớp build local. Chromium mở web thật hiển thị Login, bảo vệ route admin khi chưa đăng nhập và không có lỗi JavaScript; không gọi Auth/Firestore production trong bước kiểm tra UI này.
- Web mới đã lên production. Extension vẫn cần **duyệt riêng cho chuẩn hóa task cũ**, backup trước, chạy từng lô 150 và hoàn tất marker `conversationIndexV1.complete` trước khi dùng truy vấn hội thoại.

## Quy trình merge và triển khai lần sau — chỉ thực hiện sau khi người dùng duyệt
1. Kiểm tra diff nhánh và nghiệm thu trên tài khoản test/hai shop. Merge `feat/extension-work-queue` vào `main` sau khi được duyệt và kiểm thử đạt. Không áp dụng stash local của main vào nhánh này.
2. Tại checkout sạch của `main`: `git pull --ff-only`, `npm ci`, chạy lại các kiểm tra trên và build bằng config Firebase `khachoi`. Backup dữ liệu trước mọi thao tác chuẩn hóa/restore. Repo hiện không có `.firebaserc`; luôn truyền project rõ ràng.
3. Sau khi được phép triển khai, chạy lần lượt:
   ```powershell
   firebase deploy --project khachoi --only firestore:indexes
   # Chờ composite indexes của tasks ở trạng thái READY trong Firebase Console.
   firebase deploy --project khachoi --only firestore:rules
   firebase deploy --project khachoi --only hosting
   ```
   Không dùng `--force` để tự xóa indexes ngoài cấu hình; xem xét riêng nếu CLI đề nghị xóa. Xác nhận tất cả máy đã dùng web mới và đăng nhập SALE giữ nguyên quyền trước bước kế tiếp.
4. **Xin duyệt riêng cho chuẩn hóa dữ liệu thật.** Sau khi duyệt, ADMIN mở Dữ liệu hệ thống, chạy từng lô tối đa 150 task trên một máy, không restore/ghi bằng bản web cũ đồng thời. Kiểm tra progress và chỉ tiếp tục lô sau; không quét lại từ đầu nếu đang dở. Extension chỉ truy vấn khi marker `system/conversationIndexV1.complete` là true.
5. Sau khi index READY và chuẩn hóa hoàn tất, giải nén `releases/KhachOi-Extension-v1.3.0.zip`, bật Developer mode tại `chrome://extensions` hoặc `edge://extensions`, chọn Load unpacked vào thư mục có `manifest.json`. Nghiệm thu ADMIN/SALE/DESIGNER, task cũ, hai shop, chuyển hội thoại, lịch sử và quota trước khi phát rộng nội bộ.

Đóng gói trên Windows sau `npm run build:extension`:
```powershell
New-Item -ItemType Directory -Force releases
Compress-Archive -Path extension-dist/* -DestinationPath releases/KhachOi-Extension-v1.3.0.zip -Force
Get-FileHash releases/KhachOi-Extension-v1.3.0.zip -Algorithm SHA256
```
ZIP đặt `manifest.json` ngay gốc; không chứa `.env`, node_modules hay source/tests. Bản ZIP là sản phẩm local, được ignore khỏi Git; các sửa mã nguồn và kiểm thử được commit lên nhánh.

Tài liệu đối chiếu: [Firebase Auth cho MV3](https://firebase.google.com/docs/auth/web/chrome-extension), [thứ tự index](https://firebase.google.com/docs/firestore/query-data/index-overview), [kiểu dữ liệu Timestamp](https://firebase.google.com/docs/firestore/manage-data/data-types), [bản vá gRPC](https://github.com/grpc/grpc-node/security/advisories/GHSA-m9gg-hp2v-232j).

## V1.2 – bảng công việc
Giữ giao diện nút nổi V1.1.1. Sale/Designer/Admin xem bảng ngay cả khi chưa chọn khách. Designer/Admin có hàng đợi thiết kế; chỉ DESIGNER tính click như web cũ. Chưa mở xếp createdAt tăng dần, đã mở xếp lastDesignOpenedAt tăng dần (legacy fallback updatedAt), tie-break ID. Mở tiếp loại hội thoại hiện tại, kiểm tra click/trạng thái qua transaction, không khóa nhận việc. WAITING_ORDER là trạng thái mới. Dashboard, thống kê, backup và rules bổ sung. Chỉ tải nhóm đang hoạt động khi mở bảng, cache session 60s, làm mới thủ công; chưa realtime nền. Chuyển khách SPA giữ bảng đang mở, tải đúng key, bỏ phản hồi cũ; bảng đóng tra cache. Trước deploy cần build, lint, test, emulator, cập nhật web/rules đồng bộ và kiểm thử Sapo thực tế.

V1.2.1 đã chạy các bộ kiểm thử trên PC như ghi ở đầu tài liệu. Đồng bộ hàng đợi theo mở bảng/focus/làm mới, không realtime tự động ở máy khác. Thông báo desktop chưa có.

## V1.3.3
Current conversation actions above the queue: SALE code + Lên đơn Sapo + Đuổi khách; DESIGNER/ADMIN additionally Đợi cọc / Đợi lên đơn. Existing detailed permissions unchanged. Multiple tasks require explicit selection, no automatic mutation. Direct save acquires existing order lease and confirms captured task/key; queued orders use the same top input. Draft clears on conversation change. Previous V1.3.2 Firestore rules are required; no additional rules change in V1.3.3. Main panel fixed 520px with overflow fallback for constrained viewports.

## V1.3.4
Manual conversation: enter Sapo code before choosing task. If multiple active eligible tasks exist, the side pane opens with no default selection, code preview, radio selection and explicit confirmation; status shortcuts use the same chooser. Single unchanged task or active order lease remains direct. Pending selection snapshots task IDs/statuses and conversation key; changed rows cannot be confirmed. Cancelling preserves code; changing conversation clears it. No new Firestore rules or query. Includes pure selection regression tests.

## 1.4.0 — Sale handoff notice
One realtime Firestore query per logged-in SALE browser, scoped to creator UID and WAITING_DEPOSIT/WAITING_ORDER; no history query or task polling. Sapo tabs share the service worker listener via runtime ports; local heartbeat 20s while open, reconnect on worker sleep. Firestore full SDK listener must be verified on Chrome MV3. Old backlog is baseline on first use; stage/timestamp identity detects new handoff; seen state is device-local and account-specific. Notification batches arrivals, closes after 5s, unread badges remain. Clicking a category opens own queue and acknowledges only matching refreshed tasks. Deploy composite index before using the listener. Animation off setting and prefers-reduced-motion supported. No sound. No rule change.

## 1.4.1 — Personalized notification copy
36 Vietnamese messages, 12 each for deposit, order and mixed unread groups. Last word of existing profile display name (fallback Sale), shuffle bag avoids repetition within each group cycle. Copy changes only on new alert or group/name change, not on every repaint. Robot accessories follow 10 playful themes, respect animation preference/reduced motion. No additional Firestore query, rules, or index changes beyond 1.4.0. Production build still requires existing Firebase configuration.

## 1.4.2 — Reliable alert delivery
Do not consume an alert just because no Sapo tab is visible. Persist delivered event keys separately from read state; send to one visible tab, prefer focused, retry until client confirms display. Opening the work panel no longer suppresses notice; place beside panel if possible. First-install existing backlog remains silent; new handoffs only. Floating subtitle reports listener error and tooltip code. Popup settings has a local preview (not a real notification). Same scoped listener and index; no new Firestore queries for this fix. Real production two-machine verification remains required.

## 1.4.3 — Persistent visible handoff
The 5-second timer now stops motion only; the notice remains visible in the current Sapo page until Sale clicks ×, Để lát nữa, opens a category, or no unread handoffs remain. The same card updates with new arrivals. No change to listener, rules, index or quota. Reloading a page is not a new handoff.

## 1.5.0 — Designer notifications
DESIGNER uses a single status=DESIGNING + linkClickCount=0 listener shared by Sapo tabs, separate from SALE's existing own-task listener. Existing backlog silent on first connection, new task from another account triggers personalized alert (creator role is not stored on tasks, so includes other authorized creators, not only SALE). First recorded DESIGNER open removes task from the listener on all machines; viewing list alone does not acknowledge. Blue badge and 36 extra phrases, next button reuses current priority/transaction and refuses while an order is held. Deploy new composite index before production testing. Legacy missing linkClickCount rows not included by equality query. No task schema/rules changes.
