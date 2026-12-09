# Khách Ơi — chỉ dẫn cho AI/Codex

Đọc trước khi sửa: [Bàn giao hiện tại](docs/HANDOVER.md), [bản đồ mã nguồn](docs/FILE_MAP.md), [checklist phát hành](docs/RELEASE_CHECKLIST.md), [lịch sử kỹ thuật](extension/README.md). Kiểm tra HEAD/branch thực tế; tài liệu là snapshot, mã nguồn mới hơn có ưu tiên.

- Làm việc từ main mới nhất, checkout sạch hoặc worktree riêng. Kiểm tra git status, git fetch, git log; không reset/force push, không ghi đè stash/thay đổi PC. Một người/agent giữ một phạm vi, commit nhỏ, không merge khi chưa được chủ dự án duyệt.
- Giữ giao diện 320×520 đã duyệt. Công việc của khách chỉ task active; task kết thúc chỉ trong bảng phụ do người dùng bấm. Dropdown nổi không đổi layout, click ngoài/Esc đóng. Không tự ý đổi UI hay nghiệp vụ.
- Firebase Spark là ràng buộc: không thêm polling/full scan/Cloud Functions hoặc Blaze nếu chưa duyệt. Giữ cache 60s, cursor 20, một listener theo vai trò/trình duyệt. Đo reads, writes, rule reads và reconnect trước đề xuất.
- Không thay quyền, rules/index, schema, migration, Hosting production hoặc dữ liệu thật nếu chưa duyệt. Không đọc/ghi token hay secrets vào log, tài liệu, commit. Chỉ dùng emulator cho test ghi dữ liệu.
- Giữ public manifest key/extension ID và web-session handshake; không đổi pin Firebase/Auth mà chưa chạy test tích hợp. Không dùng phiên Sapo hay token qua URL/DOM.
- Kiểm thử trước bàn giao: npm ci; npm run test:extension; npm run lint; npm run build; npm run build:extension; test:rules, test:smoke, test:realtime theo checklist. Báo PASS/FAIL/SKIP thực tế, commit, artifact/hash, blockers. Không gọi smoke build là production.
- Khi kết thúc: cập nhật docs/HANDOVER.md với thay đổi, test và việc còn lại; giữ lịch sử extension/README.md; đừng lưu ZIP/secret/node_modules vào Git.
