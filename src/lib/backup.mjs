import { Timestamp } from 'firebase/firestore';
import { conversationMetadata } from './conversation.mjs';

export function restoreTaskData(task) {
  if (!task || typeof task !== 'object' || typeof task.id !== 'string' || !task.id || task.id.includes('/') || ['.', '..'].includes(task.id) || /^__.*__$/.test(task.id) || new TextEncoder().encode(task.id).length > 1500) {
    throw new Error('Backup chứa task có ID không hợp lệ. Chưa ghi dữ liệu.');
  }
  const { id, ...data } = task;
  // JSON maps are not Firestore Timestamps. Preserve original precision,
  // including seconds === 0, for date queries and legacy Dashboard rendering.
  for (const field of ['createdAt', 'updatedAt', 'designCompletedAt', 'sapoOrderedAt', 'noOrderAt', 'lastDesignOpenedAt', 'saleWaitingAt']) {
    const value = data[field];
    if (value && typeof value === 'object' && 'seconds' in value) {
      data[field] = new Timestamp(value.seconds, value.nanoseconds ?? 0);
    }
  }
  for (const key of ['source', 'tenant', 'conversationId', 'conversationKey', 'conversationSortMs']) delete data[key];
  Object.assign(data, conversationMetadata(data) || {});
  return { id, data };
}
