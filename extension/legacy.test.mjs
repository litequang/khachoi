import test from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase/firestore';
import { conversationPatch, conversationMetadata } from '../src/lib/conversation.mjs';
import { restoreTaskData } from '../src/lib/backup.mjs';

const url = 'https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=A';
test('normalization is idempotent and preserves business fields and numeric sort time', () => {
  const task = { id: 'old', url, name: 'Old task', status: 'NO_ORDER', createdAt: { seconds: 12, nanoseconds: 500000000 }, custom: 'keep' };
  const patch = conversationPatch(task);
  const indexed = { ...task, ...patch };
  assert.equal(indexed.conversationSortMs, 12500);
  assert.equal(conversationPatch(indexed), null);
  assert.equal(indexed.name, task.name);
  assert.equal(indexed.createdAt, task.createdAt);
  assert.equal(conversationPatch({ ...indexed, conversationSortMs: 14000 }), null);
  assert.equal(conversationMetadata({ url, updatedAt: '2024-01-01T00:00:00Z' }).conversationSortMs, 1704067200000);
});
test('backup timestamp maps are restored as actual Timestamps without losing data', () => {
  const original = { id: 'old', url, status: 'SAPO_ORDERED', sapoOrderCode: '123', custom: ['keep'], createdAt: { seconds: 0, nanoseconds: 123456789 }, updatedAt: { seconds: 12, nanoseconds: 1 }, lastDesignOpenedAt: { seconds: 13, nanoseconds: 2 }, saleWaitingAt: { seconds: 14, nanoseconds: 3 }, conversationKey: 'wrong' };
  const restored = restoreTaskData(original);
  assert.ok(restored.data.createdAt instanceof Timestamp);
  assert.equal(restored.data.createdAt.nanoseconds, 123456789);
  assert.equal(restored.data.updatedAt.nanoseconds, 1);
  assert.ok(restored.data.lastDesignOpenedAt instanceof Timestamp);
  assert.ok(restored.data.saleWaitingAt instanceof Timestamp);
  assert.equal(restored.data.lastDesignOpenedAt.nanoseconds, 2);
  assert.equal(restored.data.saleWaitingAt.nanoseconds, 3);
  assert.equal(restored.data.conversationSortMs, 123.456789);
  assert.equal(restored.data.sapoOrderCode, '123');
  assert.deepEqual(restored.data.custom, ['keep']);
  assert.equal(original.conversationKey, 'wrong');
});
test('backup strips stale Sapo metadata from unrelated URLs and rejects malformed IDs/times', () => {
  const restored = restoreTaskData({ id: 'old', url: 'https://example.com', conversationKey: 'stale', source: 'SAPO' });
  assert.equal(restored.data.conversationKey, undefined);
  assert.throws(() => restoreTaskData({ id: 'tasks/wrong' }));
  assert.throws(() => restoreTaskData({ id: '..' }));
  assert.throws(() => restoreTaskData({ id: '__reserved__' }));
  assert.throws(() => restoreTaskData({ id: 'old', createdAt: { seconds: 0, nanoseconds: 1e9 } }));
});
