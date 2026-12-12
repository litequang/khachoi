# Bàn giao dự án Khách Ơi — 12/12/2026

## Phát hành extension 1.6.3 — Deposit Queue

- Tiếp tục từ `d57e7807ef1a96c623be72907248d6f3d13c749f` trên `feat/extension-deposit-queue`, đã fetch và giữ nguyên các file ngoài Git/ZIP cũ trên PC. Không merge main, không deploy Hosting/Rules/Indexes, không tác động In Ơi hoặc dữ liệu production.
- Ba tile chọn đúng nút chính. Task giữ quyền cũ: SALE xem danh sách nhưng nút hàng đợi thiết kế bị vô hiệu hóa; DESIGNER/ADMIN được mở. Nhãn lên đơn thống nhất “Mở task lên đơn tiếp theo”. Chọn tile khi có badge mới không ép phạm vi Tất cả về Của tôi.
- Đợi cọc ưu tiên chưa kiểm tra, rồi lần kiểm tra lâu nhất; dấu `depositReview.v1:<UID>` trong Chrome local storage, gắn ID/lần chờ. Chưa cọc chỉ ghi local, giữ WAITING_DEPOSIT, đi tiếp; hết lượt hiển thị trạng thái kết thúc, bắt đầu lại bằng nút riêng. Tiến độ tính trên các task hiện còn WAITING_DEPOSIT của phạm vi đã chọn. Đã cọc có hộp xác nhận và transaction chuyển đúng task sang WAITING_ORDER, tôn trọng lease lên đơn hiện hành.
- Đã sửa: thiếu xác nhận Đã cọc; nhiều tab có thể chọn trùng task hoặc reset lượt của tab khác; đổi shop để lại flow cũ; dấu kiểm tra không cập nhật tab/popup khác; thao tác/phản hồi cũ sau đổi tài khoản; đăng xuất rồi đăng nhập lại cùng UID trong lúc mở tab có thể khôi phục flow phiên cũ. Tab đã đóng được bỏ khỏi danh sách lượt đang mở. Không thêm Firestore listener/polling; cập nhật tiến độ qua sự kiện Chrome Storage, cache queue vẫn 60s và giữ chỗ lên đơn vẫn 5 phút.

### Kiểm thử thực tế trên PC

Windows, Node 22.22.2, Java 21.0.13.1 (chỉ đặt PATH trong tiến trình kiểm thử), Firebase CLI 15.28.1, Chromium Playwright. `npm ci` đạt, audit 0 vulnerabilities. `.env` hiện hữu cung cấp cấu hình production `khachoi`; không in/commit giá trị credential. Bản emulator dùng bản sao extension trong thư mục tạm và project `demo-khachoi-review`, không thay config build production.

| Kiểm tra | Kết quả |
|---|---|
| npm run test:extension | PASS 90/90, 0 skip |
| npm run lint | PASS |
| npm run build | PASS; cảnh báo chunk web >500 kB có sẵn |
| npm run build:extension | PASS, production khachoi |
| test:rules qua Auth + Firestore emulator | PASS 20/20, 0 skip |
| npm run test:smoke | PASS 25/25, 0 skip |
| npm run test:realtime qua emulator | PASS 3/3, 0 skip |

Browser smoke gồm 5 shop × 3 role, menu/lease/đổi hội thoại/lịch sử và hình học. Tích hợp gồm 1 SALE + 2 DESIGNER, web-session bridge cho 3 role và bài Deposit Queue mới: phạm vi mine/all, tab chọn task khác nhau, reload/đóng mở bảng, đổi hội thoại, đổi shop, hủy/xác nhận Đã cọc, hết lượt/reset và đổi tài khoản. Đã xem ảnh `releases/v1.6.3-screenshots/deposit-active.png`: bảng 320×520, không cuộn workspace và các nút nằm trong bảng. Log các lệnh ở `releases/v1.6.3-*.log` (local, không commit).

### Artifact và phần chưa nghiệm thu

- ZIP production: `E:\CODE\khachoi\releases\KhachOi-Extension-v1.6.3.zip`, **251078 bytes**, 6 file; manifest 1.6.3 ngay gốc. CRC ZIP và từng byte đối chiếu với extension-dist đều PASS. Thư mục giải nén: `releases/KhachOi-Extension-v1.6.3`.
- SHA256: `C6B3B9668EEA8EB34D04FD4D600B45C4D254D515FD31AE2DC346FDEC50CE32D5`; file `.zip.sha256` đi kèm. Public manifest key không đổi so với main 1.6.2, ID **mbeejbkbfeielheinnojjiniilgkoifa**; external login allowlist và cấu hình Firebase đã đối chiếu.
- Đã load chính thư mục giải nén ZIP bằng profile Chromium riêng, chặn mạng ngoài: version/ID đúng, nút kết nối phiên web xuất hiện, 0 page errors.
- Chưa thử trên Chrome/Edge cá nhân, hội thoại Sapo thật, tài khoản production thật hoặc nhiều máy nhân viên; không thực hiện thao tác ghi production. Chưa đo Usage/quota production hoặc reconnect trên mạng thực. Kết quả emulator không thay cho các bước nghiệm thu này. Workflow hiện không tự chạy trên nhánh deposit và nhãn artifact cũ vẫn là việc CI riêng; kết quả trên là kiểm thử/build trên PC.

Các phần dưới giữ snapshot 1.6.2 và lịch sử nghiệp vụ làm ngữ cảnh; trạng thái 1.6.3 ở trên được ưu tiên.

## 1. Điểm bắt đầu và tình trạng

Repo: litequang/khachoi. Baseline mã nguồn: main và feat/extension-handoff-notice cùng commit `8d3e12990cbaa098be8405f092334217cc42d20c` (feat: connect extension to the existing Khach Oi web session). Manifest 1.6.2. Các commit tài liệu sau baseline không thay đổi runtime. Khi tiếp nhận, fetch lại main và kiểm tra diff.

Mục tiêu: công cụ nội bộ xưởng in tạo task từ hội thoại Sapo, bàn giao Sale ↔ Thiết kế, quản lý lên đơn Sapo. Không gọi Sapo API, không tự đặt đơn Sapo, không scrape cookie/chat. Web React/TypeScript/Vite + Firebase Auth/Firestore/Hosting Spark; Chrome/Edge extension MV3 Chromium 120+. Không backend riêng. Website https://khachoi.web.app.

### Bằng chứng và giới hạn
- Đọc manifest, source worker/workspace/web-session, package.json, indexes, workflow và extension/README.md tại baseline.
- GitHub Actions baseline [47504553664](https://github.com/litequang/khachoi/actions/runs/47504553664) và [47504548845](https://github.com/litequang/khachoi/actions/runs/47504548845) đều success. CI chỉ test:extension, lint, build extension và kiểm tra output; không mặc định chạy browser/emulator.
- Theo biên bản Codex PC trong extension/README.md: V1.6.2 80/80 test:extension, 25/25 test:smoke, 2/2 test:realtime, lint/build web/extension đạt; Hosting deploy 05/12/2026 16:28 ICT, version sites/khachoi/versions/1de194e4a54a789e. Không deploy lại Rules/Indexes lần đó. Đây là số liệu bàn giao trước, không phải chạy lại ngày 09/12.
- ZIP PC releases/KhachOi-Extension-v1.6.2.zip: 247433 bytes, 6 file, SHA256 7953EE23F224769FAC067AEAB834E31F379EA82746AA76D638E5B625C659ADCC theo biên bản. ZIP bị gitignore, chưa xác minh bytes hay cài trên Chrome cá nhân trong lượt này. Không suy ra ZIP production từ CI.
- V1.5.0 index thiết kế đã được ghi nhận triển khai trong lịch sử README. Kiểm tra trạng thái READY thực tế trước phát hành khác; chưa truy cập Firebase Console trong lượt này.

## 2. Nghiệp vụ không được làm sai

| Trạng thái lưu | Hiển thị | Ý nghĩa |
|---|---|---|
| DESIGNING, linkClickCount = 0 | Mới tạo | Chưa được thiết kế mở |
| DESIGNING, linkClickCount > 0 | Đang thiết kế | Đã ghi nhận mở |
| WAITING_DEPOSIT | Đợi cọc | Chuyển về Sale |
| WAITING_ORDER | Đợi lên đơn | Chuyển về Sale |
| SAPO_ORDERED | Đã lên đơn | Có mã đơn Sapo, ẩn khỏi active |
| NO_ORDER | Đuổi khách | Kết thúc, ẩn khỏi active |

SALE tạo task, lên đơn, thao tác theo quyền; DESIGNER có quyền thiết kế, chuyển trạng thái bàn giao, lên đơn; ADMIN quản trị + luồng công việc. Nguồn quyền là profile active/role và Firestore Rules; UI không phải ranh giới bảo mật. Không cho tự nâng quyền. Của tôi/Tất cả dùng cùng nghiệp vụ phạm vi hiện tại; không tự mở rộng quyền.

Khóa hội thoại = hostname/tenant + conversationId. HTTPS; chấp nhận đúng social-channel/social hoặc socials-channel/facebook và các segment hợp lệ theo parser, dưới *.mysapo.net / *.mysapogo.com. Không trộn shop, không tin tenant khác hostname, từ chối tên miền giả. Không đổi URL/task ID cũ tùy tiện.

Thiết kế: ưu tiên task chưa mở, cũ nhất trước; sau đó task đã mở lâu nhất; loại hội thoại đang mở khi chọn tiếp. Transaction kiểm tra status/lượt mở. Chỉ DESIGNER tăng lượt mở. Không có khóa nhận thiết kế lâu dài.
Lên đơn: WAITING_ORDER theo waitingTime; giữ chỗ 5 phút tại orderClaims/{taskId}; kiểm tra UID/token/hết hạn/trạng thái/hội thoại trong transaction. Chọn task cụ thể bằng dropdown, nhập mã, xác nhận. Không tự tạo đơn trên Sapo, không gắn mã vào task khác; bỏ qua/gia hạn/đổi hội thoại an toàn.

## 3. UI đã duyệt

Khung nổi 320×520: header, tên, ô tạo task, Công việc của khách, tổng, Của tôi/Tất cả, 3 ô Task/Đợi cọc/Đợi lên đơn, chế độ/hàng đợi, Danh sách Task/Lịch sử. Giữ bố cục. Dòng khách: icon + tên ellipsis + trạng thái. Danh sách cuộn tối đa khoảng 120px; dropdown portal ngoài vùng cuộn, flip/clamp viewport, click ngoài/Esc/đổi hội thoại đóng. Mã Sapo chỉ nhập trong menu; Đuổi khách xác nhận. Chỉ active trong khung chính. Danh sách Task hiển thị active + terminal, Lịch sử terminal, chỉ mở bảng phụ khi bấm; không tự bật sau lên đơn. Lịch sử dùng chung trang 20/cursor; hiển thị mã Sapo. Không đổi chiều cao khi mở menu.

## 4. Realtime & quota

SALE: listener createdByUid == UID + status in WAITING_DEPOSIT/WAITING_ORDER. DESIGNER: status == DESIGNING + linkClickCount == 0. Một listener theo account/role mỗi trình duyệt, nhiều tab qua runtime port, heartbeat 20s nội bộ (không query task định kỳ), ngắt khi hết tab. Initial backlog silent; cập nhật mới từ account khác; không báo chính mình. Creator role không lưu trên task, nên DESIGNER có thể nhận task do ADMIN/DESIGNER khác tạo. Một DESIGNER mở thì task rời query tất cả máy. Legacy thiếu linkClickCount không khớp query. Badge/seen/announced lưu local theo UID; nhiều task cộng dồn; robot + 36 câu mỗi vai trò (72 tổng); chỉ dừng animation 5s, thông báo không tự ẩn theo thời gian; đóng/mở nhóm/hết unread thì ẩn. Không âm thanh. Chỉ trên tab Sapo đủ điều kiện; không phải OS push.

Cache profile/ready/active queue/conversation 60s; session storage, TTL gốc không gia hạn chỉ vì đọc cache; history theo nhu cầu. Đóng/mở nhiều tab không đồng nghĩa nhiều listener, nhưng mỗi profile/máy độc lập vẫn tính reads. Không hứa free vô hạn. Firestore free quota thường 50k reads/20k writes mỗi ngày, kiểm tra lại pricing chính thức: https://firebase.google.com/docs/firestore/pricing . Tính rule lookup, reconnect, profile, query rỗng, index reads, các web page dùng chung quota. Chưa có số Usage production.

## 5. Đăng nhập V1.6.2 (đặc biệt quan trọng)

Popup còn đăng nhập bằng username/password Khách Ơi (username được ánh xạ email @task.local). Có nút Dùng tài khoản trên web Khách Ơi; mở /extension-login ở origin web đang dùng. Kiểm tra đúng account rồi bấm Dùng tài khoản này. Nếu chưa có phiên, đăng nhập web tab khác rồi quay lại. Web logout không tự logout extension; đổi tài khoản cần logout extension và kết nối lại.

Manifest public key cố định ID mbeejbkbfeielheinnojjiniilgkoifa, externally_connectable chỉ hai Hosting origin/route. Nonce một lần TTL 2 phút, kiểm tra đúng tab top-level/origin/path/project/account trước khi commit; refresh token gửi trực tiếp runtime message sau xác nhận, không qua URL/DOM/log/database. Adapter dùng in-memory Auth tạm, server refresh kiểm claims UID/aud/iss, kiểm profile active/role; thất bại giữ phiên cũ. Pin firebase 12.19.0 và @firebase/auth 1.13.6, UserImpl._fromJSON là internal API; build alias web-extension-esm, cần test tương thích trước nâng SDK. Không private key cho unpacked. Không ghi token/log hay copy Firebase persistence keys. Đổi phiên xóa cache/flow cũ. Khi thay bản cũ ID khác, chỉ bật một extension.

## 6. Việc còn lại — thứ tự ưu tiên

P0: xác minh thực tế trên PC nhân viên: cài V1.6.2, chỉ một bản bật, kết nối web đúng account/host, tài khoản khóa không được vào, logout rõ ràng, Sapo hai shop và shop mới; Sale + hai Designer trên máy thực; lên đơn xóa khỏi active, lịch sử đúng mã. Không ghi task giả production nếu chưa duyệt.

P1: đo quota Firebase Usage trong ngày đại diện, kiểm cache hit và request count; kiểm profile nền 60s, reconnect, mở bảng từ alert có force reload active, đối chiếu dashboard/analytics. Analytics hiện đọc toàn bộ tasks khi mở, export backup đọc toàn bộ khi bấm; Dashboard lịch sử phân trang client. Đề xuất aggregate/server cursor và cập nhật cache từ snapshot nếu đo thấy cần; không đổi security/TTL tùy tiện. Đợt tối ưu chuyên sâu chưa hoàn thành.

P1: kiểm tra web-session internal SDK boundary (test replay, UID/project giả, inactive, wrong origin/tab, token hết hạn, account đổi giữa request), kiểm tính tương thích khi cập nhật Firebase. Xem xét giải pháp SDK public nếu có, không tự thay cơ chế auth production.

P2: sửa nhãn artifact workflow hiện vẫn là v1.6.1 dù manifest 1.6.2; dùng version từ manifest làm nguồn duy nhất, xin duyệt CI. README cũ có hướng dẫn admin mẫu yếu; luôn dùng mật khẩu riêng. Xem xét chuẩn hóa tài liệu release; không tự commit ZIP hay deploy.

## 7. Tiếp tục bằng Codex

Đọc AGENTS.md → FILE_MAP → source liên quan → RELEASE_CHECKLIST. Tạo nhánh mới từ main mới nhất. Trước sửa báo phạm vi và rủi ro; không trộn sửa UI, quota và auth một lần. Khi xong ghi test thực tế, commit, file thay đổi, vấn đề còn lại; merge/deploy chỉ sau duyệt. Mọi kết quả production cần tách với emulator và CI. Không lưu dữ liệu khách thật vào fixture.

Xem [hướng dẫn cài đặt](INSTALL_EXTENSION.md), [lịch sử phiên bản chi tiết](../extension/README.md).
