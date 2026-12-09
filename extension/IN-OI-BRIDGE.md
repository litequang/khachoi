# In Ơi bridge (development only)
- inOiBridge.mjs: account-scoped durable outbox, opt-in target extension ID, ACK/retry on subsequent observations or explicit flush.
- worker.js: observes already-read HISTORY documents with matching conversation and authoritative updatedAt. No extra Firebase query.
- Disabled by default; no pairing UI yet. Do not enable until receiver verifies sender and business workspace/account, and ACK includes matching revision/identity. Current ACK only matches task ID/status.
- Existing worker uses Firestore Lite; no live listener. HISTORY only sees opened pages. Need inspect web app listener and integrate confirmed snapshots through authenticated web-extension channel if appropriate. For local writes serverTimestamp sentinel is not authoritative; reuse confirmed snapshot or explicitly budget a point read. Never fabricate revision.
- Need retry scheduling, queue overflow visibility, pairing target isolation (do not replay old target data to new target), sender tests, receiver external listener and reconciliation, manifest/build review, browser integration. No tests run. No production deploy.
- In Ơi branch: https://github.com/litequang/indongduong/tree/feature/in-oi-local-first-links
