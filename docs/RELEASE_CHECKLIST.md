# Checklist kiểm thử, build, bàn giao

## 1. Trước khi làm
- [ ] git status, git fetch, git log; xác nhận main/branch, không ghi đè PC hoặc force push.
- [ ] Phạm vi thay đổi và quyền deploy đã được người dùng duyệt nếu có.
- [ ] Node 22, Java 21, Firebase CLI, Chromium Playwright; .env.local hiện có, không commit.
- [ ] Đọc test source và cấu hình emulator; không chạy thao tác ghi vào Firebase thật.

## 2. Lệnh kiểm thử
```powershell
npm ci
npm run test:extension
npm run lint
npm run build
npm run build:extension
npx playwright install chromium
firebase emulators:exec --project demo-khachoi-review --config firebase.emulator.json --only 'auth,firestore' "npm run test:rules"
npm run test:smoke
# test:realtime: theo preconditions của tests/realtime.browser.test.mjs và tests/webSession.browser.test.mjs.
# Dùng Auth + Firestore emulator local, project demo; không dùng production.
```
Không giả định mọi script dùng cùng project hoặc env: đọc đầu test trước khi chạy; test tích hợp từ chối cấu hình thật. Ghi số pass/fail/skip, lỗi và môi trường. CI hiện không chạy toàn bộ emulator/browser.

## 3. Nghiệm thu
- [ ] Chrome/Edge 120+, ZIP manifest ở gốc, duy nhất một bản bật; thử hai shop và shop mới.
- [ ] Username/password, phiên web V1.6.2, đúng UID, profile khóa, logout/đổi user, nonce/replay/origin, không log token.
- [ ] 0/1/3/10 task, tên dài, panel 320×520, menu flip/ngoài/Esc, đổi hội thoại, lịch sử không rò.
- [ ] Task active-only, terminal trong bảng phụ, mã Sapo, 20/trang, không fetch history khi mở khách.
- [ ] Sale và Designer notifications, nhiều tab, 2 Designer cùng thấy số giảm, không tự ẩn, không âm thanh, cache local.
- [ ] Đúng task/mã/lease, hết hạn/gia hạn/bỏ qua/đồng nghiệp giữ, không đổi task khi chuyển hội thoại.
- [ ] Đo read/write: cache TTL, reconnect, menu không query, không thêm polling.
- [ ] Không có secret, dữ liệu khách thật hoặc artifact sai version trong commit.

## 4. Đóng gói
Build production bằng config hiện hữu đã được phép dùng. Đọc version từ manifest, không hardcode.
```powershell
npm run build:extension
$v = (Get-Content extension-dist/manifest.json -Raw | ConvertFrom-Json).version
New-Item -ItemType Directory -Force releases | Out-Null
Compress-Archive -Path extension-dist/* -DestinationPath "releases/KhachOi-Extension-v$v.zip" -Force
Get-FileHash "releases/KhachOi-Extension-v$v.zip" -Algorithm SHA256
```
Kiểm danh sách ZIP và bytes khớp build; thử load unpacked thư mục có manifest. Không chứa .env, source, tests, node_modules. ZIP và sha256 local bị gitignore; chỉ phát hành artifact riêng theo duyệt. Workflow thiếu Firebase vars chỉ smoke; upload skipped không phải ZIP production.

## 5. Deploy nếu được duyệt
Nếu chỉ UI extension: không deploy Hosting/Rules/Indexes. Nếu web bridge đổi: build web và deploy Hosting sau backup release, kiểm cả hai domain. Rules/index/migration chỉ khi thực sự đổi và có duyệt; luôn explicit --project khachoi, không --force/xóa index. Kiểm READY và marker complete; không chạy migration/restore khi chưa backup và duyệt. Rollback: giữ ZIP cũ và Hosting version trước; không rollback dữ liệu bằng xóa task.

## 6. Bàn giao
Commit, branch, version, diff, checklist thực tế, CI URL, ZIP path/hash, môi trường, deployment (nếu có), rủi ro, next action. Cập nhật HANDOVER và lịch sử extension/README.md. Không khẳng định test máy thật nếu chỉ emulator.

## 7. Deposit Queue 1.6.3 — đã chạy PC ngày 12/12/2026
- [x] npm ci, extension 90/90, lint, build web và extension production khachoi.
- [x] Rules 20/20; browser smoke 25/25; test:realtime 3/3 (gồm tests/deposit.browser.test.mjs), tất cả ghi dữ liệu trên emulator demo.
- [x] Scope mine/all, ưu tiên chưa kiểm tra/lâu nhất, hết lượt/reset; không ghi task khi Chưa cọc.
- [x] Hủy/xác nhận Đã cọc, transaction đúng task/key/UID/lần chờ, chặn lease lên đơn.
- [x] Tab khác chọn task khác, không reset khi còn lượt ở tab khác, tab đóng không giữ lượt; đổi shop chuyển flow sang tab đích.
- [x] Reload/đóng mở bảng, đổi hội thoại/tài khoản, đăng nhập lại cùng UID lúc điều hướng; local history không rò UID.
- [x] ZIP CRC, 6 file khớp từng byte build, manifest 1.6.3 ở gốc, key/ID không đổi, SHA256 trong HANDOVER.
- [ ] Nghiệm thu Chrome/Edge cá nhân/Sapo thật và nhiều máy; đo quota production. Không ghi thử production trong đợt này.
