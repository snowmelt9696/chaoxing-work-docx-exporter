const INDEX_KEY = "cx_ckpt_v1_idx";
const ENTRY_PREFIX = "cx_ckpt_v1_w_";
const DEFAULT_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_CHECKPOINT_ENTRIES = 80;
const MAX_SINGLE_ENTRY_CHARS = 180_000;

function getDefaultStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function hashKey(raw) {
  const str = String(raw ?? "");
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}_${str.length}`;
}

function buildEntryKey(listKind, itemId) {
  return `${ENTRY_PREFIX}${hashKey(`${listKind || "work"}|${itemId}`)}`;
}

function readIndex(storage) {
  try {
    const raw = storage.getItem(INDEX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((e) => e?.key && Number.isFinite(e.ts)) : [];
  } catch {
    return [];
  }
}

function writeIndex(storage, entries) {
  try {
    storage.setItem(INDEX_KEY, JSON.stringify(entries));
  } catch {
    // 忽略索引写入异常
  }
}

function evictOldest(storage, index, count) {
  const removed = index.splice(0, Math.max(1, count));
  for (const entry of removed) {
    try { storage.removeItem(entry.key); } catch {}
  }
}

export function pruneExpiredCheckpoints(options = {}) {
  const storage = options.storage ?? getDefaultStorage();
  if (!storage) return 0;
  const now = options.now ?? Date.now();
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const index = readIndex(storage);
  const kept = [];
  let removedCount = 0;

  for (const entry of index) {
    if (now - entry.ts > ttlMs) {
      try { storage.removeItem(entry.key); } catch {}
      removedCount += 1;
    } else {
      kept.push(entry);
    }
  }
  if (removedCount > 0) writeIndex(storage, kept);
  return removedCount;
}

export function saveWorkCheckpoint(listKind, itemId, work, options = {}) {
  const storage = options.storage ?? getDefaultStorage();
  if (!storage || !itemId || !work?.questions?.length) return false;

  const now = options.now ?? Date.now();
  const key = buildEntryKey(listKind, itemId);
  let serialized = "";
  try {
    serialized = JSON.stringify({ ts: now, itemId, work });
  } catch {
    return false;
  }
  if (serialized.length > MAX_SINGLE_ENTRY_CHARS) return false;

  const index = readIndex(storage).filter((e) => e.key !== key);
  while (index.length >= MAX_CHECKPOINT_ENTRIES) evictOldest(storage, index, 1);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      storage.setItem(key, serialized);
      index.push({ key, ts: now });
      writeIndex(storage, index);
      return true;
    } catch {
      if (!index.length) return false;
      evictOldest(storage, index, Math.min(10, index.length));
    }
  }
  return false;
}

export function restoreWorkCheckpoints(listKind, items = [], options = {}) {
  const restored = new Map();
  const storage = options.storage ?? getDefaultStorage();
  if (!storage || !items?.length) return restored;

  const now = options.now ?? Date.now();
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  pruneExpiredCheckpoints({ storage, now, ttlMs });

  for (const item of items) {
    if (!item?.id) continue;
    const key = buildEntryKey(listKind, item.id);
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed?.work?.questions?.length || now - Number(parsed.ts || 0) > ttlMs) {
        storage.removeItem(key);
        continue;
      }
      if (parsed.itemId && parsed.itemId !== item.id) continue;
      restored.set(item.id, parsed.work);
    } catch {
      // 忽略单条损坏缓存
    }
  }
  return restored;
}
