// Sapo conversation identity. Never infer a customer from a list URL.
export function parseConversation(raw) {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !/^[a-z0-9-]+\.(mysapo\.net|mysapogo\.com)$/.test(host) ||
        !/^\/admin\/apps\/socials?-channel\/[a-z0-9-]+\/[a-z0-9-]+\/?$/i.test(url.pathname)) return null;
    const ids = url.searchParams.getAll('conversationId');
    const tenants = url.searchParams.getAll('tenant');
    if (ids.length !== 1 || tenants.length > 1 || !/^[a-zA-Z0-9_-]{1,128}$/.test(ids[0])) return null;
    const tenant = (tenants[0] ?? host).toLowerCase();
    if (tenant !== host) return null;
    return { source: 'SAPO', tenant, conversationId: ids[0], conversationKey: tenant + ':' + ids[0] };
  } catch { return null; }
}
export function taskMatches(task, conversation) {
  if (!conversation) return false;
  // URL is authoritative, including for old tasks and imported backups.
  return parseConversation(task.url)?.conversationKey === conversation.conversationKey;
}
export const isOpenTask = task => ['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(task.status);
export const normalizedName = name => String(name ?? '').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi');
export function historyTime(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000 + (value.nanoseconds || 0) / 1000000;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') { const time = Date.parse(value); if (Number.isFinite(time)) return time; }
  return 0;
}
export function conversationMetadata(task) {
  const conversation = parseConversation(task.url);
  return conversation ? {...conversation, conversationSortMs:historyTime(task.createdAt) || historyTime(task.updatedAt)} : null;
}
// Patch only index metadata; never overwrite legacy task business fields.
export function conversationPatch(task) {
  const meta = conversationMetadata(task);
  if (!meta) return null;
  const patch = {...meta, conversationSortMs: Number.isFinite(task.conversationSortMs) && task.conversationKey === meta.conversationKey ? task.conversationSortMs : meta.conversationSortMs};
  return Object.entries(patch).some(([key, value]) => task[key] !== value) ? patch : null;
}
export function makeTask(name, rawUrl, user, stamp, origin = 'WEB') {
  if (!user?.uid || user.active !== true || !['ADMIN','SALE','DESIGNER'].includes(user.role)) throw new Error('Tài khoản không có quyền.');
  const title = name.trim();
  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const parsed = new URL(url);
  if (!['https:','http:'].includes(parsed.protocol) || parsed.username || parsed.password || !title) throw new Error('Tên hoặc link không hợp lệ.');
  const label = user.displayName || user.name || user.username || null;
  return {name:title,url,status:'DESIGNING',linkClickCount:0,sapoOrderCode:null,
    createdAt:stamp,updatedAt:stamp,designCompletedAt:null,sapoOrderedAt:null,noOrderAt:null,
    createdByUid:user.uid,createdByName:label,updatedByUid:user.uid,updatedByName:label,
    ...(parseConversation(url) ? {...parseConversation(url), conversationSortMs:Date.now()} : {}), creationOrigin:origin};
}
