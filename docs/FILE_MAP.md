# Bản đồ mã nguồn — V1.6.3

| Vị trí | Trách nhiệm |
|---|---|
| extension/manifest.json | MV3, version, public key/ID, host permissions, external login allowlist |
| extension/build.mjs, buildConfig.mjs | Build popup/worker/content; Firebase extension alias; copy manifest/icon |
| extension/content.js | Nút nổi, Shadow DOM, SPA URL, vị trí, hội thoại, cache badge, history |
| extension/popup.html, popup.js | Đăng nhập/password/web session, settings, workspace, diagnostics |
| extension/workspace.js | Tổng công việc, scope/mode, queue, bảng phụ, action và lease |
| extension/depositQueue.mjs | Ưu tiên kiểm tra cọc, dấu local theo lần chờ và phạm vi, tiến độ/reset |
| extension/conversationMenu.js | Portal dropdown, ngoài/Esc, focus, mã Sapo, viewport |
| extension/conversationStatus.mjs | Status hiển thị, quyền UI, stale selection, vị trí menu |
| extension/conversationLists.mjs | Active/terminal, hợp nhất history, tải lần đầu theo nhu cầu |
| extension/worker.js | Auth/profile, Sapo context, cache, CRUD, queue, order lease, external login dispatch |
| extension/handoffWorker.js | Listener theo vai trò, epoch, retry, delivery, diagnostics |
| extension/handoffClient.js | Ports giữa Sapo tab và worker, ping local |
| extension/handoffState.mjs | Reconcile seen/announced, event key |
| extension/handoffNotice.js, handoffMessages.mjs | Robot, UI, 72 câu, local animation |
| extension/webSessionLogin.mjs | Nonce/tab/origin/project validation và one-use handshake |
| extension/webSessionAdapter.mjs | Isolated SDK internal UserImpl, server refresh + profile check |
| src/lib/extensionSessionConfig.mjs | Public extension ID, route, message type, Hosting origins |
| src/pages/ExtensionLogin.tsx | Web confirmation screen; explicit runtime message |
| src/lib/conversation.mjs | URL parser, identity, task creation, migration metadata |
| src/lib/workQueue.mjs | Status transition, priority, patches, timestamp helpers |
| src/lib/auth.tsx, firebase.ts, login.mjs | Web auth/config/profile |
| src/pages/Dashboard.tsx | Web active/terminal view, count/sum statistics |
| src/pages/Analytics.tsx | Reporting; full collection listener when page open |
| src/pages/AdminUsers.tsx, AdminBackup.tsx | Account admin, backup/restore |
| src/components/ConversationMigration.tsx, src/lib/backup.mjs | Legacy metadata migration, backup hydration |
| firestore.rules, firestore.indexes.json | Server-side authorization and query support |
| firebase.json, firebase.emulator.json | Hosting/emulator config |
| extension/*.test.mjs | Pure logic, worker mocks, cache, status, session handshake |
| tests/firebase.test.mjs | Auth/Firestore emulator rules |
| tests/browser.test.mjs | Chromium smoke/geometry/workflows |
| tests/realtime.browser.test.mjs | Multi-role MV3 realtime emulator |
| tests/webSession.browser.test.mjs | Web session bridge + actual emulators |
| tests/deposit.browser.test.mjs | Chrome MV3 + emulator: hàng đợi cọc, scope/tab/shop/UID, xác nhận và 320×520 |
| .github/workflows/build-extension.yml | CI smoke/prod-config gate, artifact |
| extension/README.md | Release/deploy history and verified PC evidence |

## Dữ liệu và cache

users/{uid}: username, displayName, role, active. tasks/{id}: name/url/status, creator/updater UID/name, timestamps, linkClickCount, lastDesignOpenedAt, saleWaitingAt, sapoOrderCode, metadata source/tenant/conversationId/conversationKey/conversationSortMs/creationOrigin. orderClaims/{taskId}: uid/token/expiresAt. system/conversationIndexV1: marker complete cho truy vấn hội thoại legacy. Nguồn chuẩn: rules, makeTask, statusPatch, worker và migration. Không tự suy ra schema mới.

Composite indexes: conversationKey+status; conversationKey+status+conversationSortMs DESC; createdByUid+status; status+linkClickCount. Truy vấn lịch sử cursor theo sortMs + documentId; không full scan fallback. Session storage lưu cache/flow và pending handshake; local storage settings, workRevision/authRevision, read/announced theo UID. Không lưu token vào cache nghiệp vụ. Kiểm source trước đổi tên key.

## Luồng kiểm lỗi

- Không hiện extension: manifest host, supportedPage/parseConversation, settings floating, reload Sapo, một bản bật.
- Không đăng nhập: web Hosting route, ID cố định, đúng origin, nonce 2 phút, profile active, SDK pin; kiểm diagnostic không chứa token.
- Không thông báo: role, creator UID, server snapshot, index READY, tab Sapo, initial baseline, listener error; thử preview không chứng minh realtime.
- Task sai khách: tenant+conversation key, epoch stale response, context recheck, không sửa bằng scan.
- Lên đơn lỗi: flow/lease token, expiry, status, scope, đúng conversation, không bypass transaction.
- Task đã kết thúc còn ở khung: conversationLists/current filter, invalidation, cache refresh; không xóa document.
