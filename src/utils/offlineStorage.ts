import type { ConversationSummaryData, LiveMessage, SalesLibraryEntry } from '../types.ts';

const DB_NAME = 'wlord_ai_offline_v1';
const DB_VERSION = 1;
const STORE_LIBRARY = 'library_cache';
const STORE_CONVERSATIONS = 'pending_conversations';
const STORE_MESSAGES = 'pending_messages';

export interface OfflineConversationRecord {
  id: string;
  ownerUid: string;
  channel: 'live_voice' | 'text_chat';
  status: 'live' | 'ended';
  startedAtMs: number;
  durationSeconds: number;
  messageCount: number;
  summary?: Partial<ConversationSummaryData>;
  remoteCreated?: boolean;
  synced: boolean;
  updatedAtMs: number;
}

export interface OfflineMessageRecord {
  id: string;
  conversationId: string;
  ownerUid: string;
  message: LiveMessage;
  synced: boolean;
  createdAtMs: number;
}

export interface OfflineLibraryCacheStats {
  cached: boolean;
  entryCount: number;
  phraseCount: number;
  sizeBytes: number;
  cachedAtMs: number | null;
  storageMode: 'indexeddb' | 'memory';
}

// In-memory mirror so unit tests, SSR, or restricted browsers still get zero-duplicate queuing
const memoryConversations = new Map<string, OfflineConversationRecord>();
const memoryMessages = new Map<string, OfflineMessageRecord>();
let memoryCachedLibrary: SalesLibraryEntry[] | null = null;
let memoryLibraryStats: OfflineLibraryCacheStats = {
  cached: false,
  entryCount: 0,
  phraseCount: 0,
  sizeBytes: 0,
  cachedAtMs: null,
  storageMode: 'memory',
};

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDB()) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_LIBRARY)) {
          db.createObjectStore(STORE_LIBRARY, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
          db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
          db.createObjectStore(STORE_MESSAGES, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function txRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheSalesLibraryInBatches(
  entries: SalesLibraryEntry[],
  batchSize = 40
): Promise<OfflineLibraryCacheStats> {
  const phraseCount = entries.reduce((sum, e) => sum + 1 + e.alternatives.length, 0);
  const sizeBytes = JSON.stringify(entries).length;
  const now = Date.now();
  memoryCachedLibrary = entries;
  const db = await openOfflineDb();
  if (!db) {
    memoryLibraryStats = {
      cached: true,
      entryCount: entries.length,
      phraseCount,
      sizeBytes,
      cachedAtMs: now,
      storageMode: 'memory',
    };
    return memoryLibraryStats;
  }

  try {
    const checkTx = db.transaction(STORE_LIBRARY, 'readonly');
    const existingMeta = (await txRequest(checkTx.objectStore(STORE_LIBRARY).get('meta'))) as
      | { entryCount?: number; phraseCount?: number; sizeBytes?: number; cachedAtMs?: number }
      | undefined;

    if (
      existingMeta &&
      existingMeta.entryCount === entries.length &&
      existingMeta.phraseCount === phraseCount &&
      existingMeta.sizeBytes === sizeBytes
    ) {
      db.close();
      return {
        cached: true,
        entryCount: entries.length,
        phraseCount,
        sizeBytes,
        cachedAtMs: existingMeta.cachedAtMs || now,
        storageMode: 'indexeddb',
      };
    }

    // Write staged chunks into IndexedDB batches so partial failures never corrupt prior committed library state
    const totalBatches = Math.max(1, Math.ceil(entries.length / batchSize));
    for (let b = 0; b < totalBatches; b++) {
      const slice = entries.slice(b * batchSize, (b + 1) * batchSize);
      const batchTx = db.transaction(STORE_LIBRARY, 'readwrite');
      await txRequest(
        batchTx.objectStore(STORE_LIBRARY).put({
          id: `batch_v1_${b}`,
          entries: slice,
          batchIndex: b,
          cachedAtMs: now,
        })
      );
    }

    const commitTx = db.transaction(STORE_LIBRARY, 'readwrite');
    const store = commitTx.objectStore(STORE_LIBRARY);
    await txRequest(
      store.put({
        id: 'meta',
        entryCount: entries.length,
        phraseCount,
        sizeBytes,
        batchCount: totalBatches,
        cachedAtMs: now,
      })
    );
    await txRequest(
      store.put({
        id: 'entries_v1',
        entries,
        cachedAtMs: now,
      })
    );
    db.close();
    return {
      cached: true,
      entryCount: entries.length,
      phraseCount,
      sizeBytes,
      cachedAtMs: now,
      storageMode: 'indexeddb',
    };
  } catch {
    db.close();
    return {
      cached: true,
      entryCount: entries.length,
      phraseCount,
      sizeBytes,
      cachedAtMs: now,
      storageMode: 'memory',
    };
  }
}

export async function cacheSalesLibraryOffline(
  entries: SalesLibraryEntry[]
): Promise<OfflineLibraryCacheStats> {
  return cacheSalesLibraryInBatches(entries, 40);
}

export async function getBrowserStorageQuotaEstimate(): Promise<{
  supported: boolean;
  usageMB: number;
  quotaMB: number;
}> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== 'function'
  ) {
    return { supported: false, usageMB: 0, quotaMB: 0 };
  }
  try {
    const est = await navigator.storage.estimate();
    return {
      supported: true,
      usageMB: Number(((est.usage || 0) / (1024 * 1024)).toFixed(2)),
      quotaMB: Number(((est.quota || 0) / (1024 * 1024)).toFixed(1)),
    };
  } catch {
    return { supported: false, usageMB: 0, quotaMB: 0 };
  }
}

export async function loadCachedSalesLibraryOffline(): Promise<SalesLibraryEntry[] | null> {
  const db = await openOfflineDb();
  if (!db) return memoryCachedLibrary;
  try {
    const tx = db.transaction(STORE_LIBRARY, 'readonly');
    const record = (await txRequest(tx.objectStore(STORE_LIBRARY).get('entries_v1'))) as
      | { entries?: SalesLibraryEntry[] }
      | undefined;
    db.close();
    if (record && Array.isArray(record.entries) && record.entries.length > 0) {
      memoryCachedLibrary = record.entries;
      return record.entries;
    }
    return memoryCachedLibrary;
  } catch {
    db.close();
    return memoryCachedLibrary;
  }
}

export async function getOfflineLibraryStats(): Promise<OfflineLibraryCacheStats> {
  const db = await openOfflineDb();
  if (!db) return memoryLibraryStats;
  try {
    const tx = db.transaction(STORE_LIBRARY, 'readonly');
    const meta = (await txRequest(tx.objectStore(STORE_LIBRARY).get('meta'))) as
      | { entryCount?: number; phraseCount?: number; sizeBytes?: number; cachedAtMs?: number }
      | undefined;
    db.close();
    if (!meta) {
      return {
        cached: false,
        entryCount: 0,
        phraseCount: 0,
        sizeBytes: 0,
        cachedAtMs: null,
        storageMode: 'indexeddb',
      };
    }
    return {
      cached: true,
      entryCount: meta.entryCount || 0,
      phraseCount: meta.phraseCount || 0,
      sizeBytes: meta.sizeBytes || 0,
      cachedAtMs: meta.cachedAtMs || null,
      storageMode: 'indexeddb',
    };
  } catch {
    db.close();
    return memoryLibraryStats;
  }
}

export async function upsertLocalConversation(
  record: OfflineConversationRecord
): Promise<void> {
  const prevMem = memoryConversations.get(record.id);
  let mergedRecord: OfflineConversationRecord = {
    ...record,
    remoteCreated: Boolean(record.remoteCreated || prevMem?.remoteCreated),
  };
  memoryConversations.set(record.id, mergedRecord);
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    const store = tx.objectStore(STORE_CONVERSATIONS);
    const existing = (await txRequest(store.get(record.id))) as
      | OfflineConversationRecord
      | undefined;
    if (existing?.remoteCreated && !mergedRecord.remoteCreated) {
      mergedRecord = { ...mergedRecord, remoteCreated: true };
      memoryConversations.set(record.id, mergedRecord);
    }
    await txRequest(store.put(mergedRecord));
  } catch {
    // Keep in memory fallback
  } finally {
    db.close();
  }
}

export async function enqueueLocalMessage(record: OfflineMessageRecord): Promise<void> {
  memoryMessages.set(record.id, record);
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_MESSAGES, 'readwrite');
    await txRequest(tx.objectStore(STORE_MESSAGES).put(record));
  } catch {
    // Keep in memory fallback
  } finally {
    db.close();
  }
}

export async function getPendingSyncSnapshot(): Promise<{
  conversations: OfflineConversationRecord[];
  messages: OfflineMessageRecord[];
  pendingCount: number;
}> {
  const db = await openOfflineDb();
  if (!db) {
    const conversations = Array.from(memoryConversations.values()).filter((c) => !c.synced);
    const messages = Array.from(memoryMessages.values())
      .filter((m) => !m.synced)
      .sort((a, b) => a.message.orderIndex - b.message.orderIndex);
    return {
      conversations,
      messages,
      pendingCount: conversations.length + messages.length,
    };
  }

  try {
    const tx = db.transaction([STORE_CONVERSATIONS, STORE_MESSAGES], 'readonly');
    const allConvs = (await txRequest(
      tx.objectStore(STORE_CONVERSATIONS).getAll()
    )) as OfflineConversationRecord[];
    const allMsgs = (await txRequest(
      tx.objectStore(STORE_MESSAGES).getAll()
    )) as OfflineMessageRecord[];
    db.close();

    // Merge memory + IDB safely by deterministic ID
    const convMap = new Map<string, OfflineConversationRecord>();
    for (const c of memoryConversations.values()) convMap.set(c.id, c);
    for (const c of allConvs) convMap.set(c.id, c);

    const msgMap = new Map<string, OfflineMessageRecord>();
    for (const m of memoryMessages.values()) msgMap.set(m.id, m);
    for (const m of allMsgs) msgMap.set(m.id, m);

    const conversations = Array.from(convMap.values()).filter((c) => !c.synced);
    const messages = Array.from(msgMap.values())
      .filter((m) => !m.synced)
      .sort((a, b) => a.createdAtMs - b.createdAtMs || a.message.orderIndex - b.message.orderIndex);

    return {
      conversations,
      messages,
      pendingCount: conversations.length + messages.length,
    };
  } catch {
    db.close();
    const conversations = Array.from(memoryConversations.values()).filter((c) => !c.synced);
    const messages = Array.from(memoryMessages.values()).filter((m) => !m.synced);
    return {
      conversations,
      messages,
      pendingCount: conversations.length + messages.length,
    };
  }
}

export async function markConversationRemoteCreated(conversationId: string): Promise<void> {
  const mem = memoryConversations.get(conversationId);
  if (mem) {
    memoryConversations.set(conversationId, { ...mem, remoteCreated: true });
  }
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    const store = tx.objectStore(STORE_CONVERSATIONS);
    const existing = (await txRequest(store.get(conversationId))) as
      | OfflineConversationRecord
      | undefined;
    if (existing) {
      await txRequest(store.put({ ...existing, remoteCreated: true }));
    }
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function isConversationRemoteCreated(conversationId: string): Promise<boolean> {
  const mem = memoryConversations.get(conversationId);
  if (mem?.remoteCreated) return true;
  const db = await openOfflineDb();
  if (!db) return false;
  try {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
    const existing = (await txRequest(tx.objectStore(STORE_CONVERSATIONS).get(conversationId))) as
      | OfflineConversationRecord
      | undefined;
    if (existing?.remoteCreated) {
      if (mem) {
        memoryConversations.set(conversationId, { ...mem, remoteCreated: true });
      }
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

export async function markConversationSynced(conversationId: string): Promise<void> {
  const mem = memoryConversations.get(conversationId);
  if (mem) {
    memoryConversations.set(conversationId, { ...mem, remoteCreated: true, synced: true });
  }
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    const store = tx.objectStore(STORE_CONVERSATIONS);
    const existing = (await txRequest(store.get(conversationId))) as
      | OfflineConversationRecord
      | undefined;
    if (existing) {
      await txRequest(store.put({ ...existing, remoteCreated: true, synced: true }));
    }
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function markMessageSynced(messageId: string): Promise<void> {
  const mem = memoryMessages.get(messageId);
  if (mem) {
    memoryMessages.set(messageId, { ...mem, synced: true });
  }
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_MESSAGES, 'readwrite');
    const store = tx.objectStore(STORE_MESSAGES);
    const existing = (await txRequest(store.get(messageId))) as
      | OfflineMessageRecord
      | undefined;
    if (existing) {
      await txRequest(store.put({ ...existing, synced: true }));
    }
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function saveChunkedKbToIndexedDB(
  version: string,
  manifestPayload: unknown,
  chunkPayloads: Array<{ file: string; tuples: unknown[] }>
): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;
  try {
    const now = Date.now();
    for (const chunk of chunkPayloads) {
      const tx = db.transaction(STORE_LIBRARY, 'readwrite');
      await txRequest(
        tx.objectStore(STORE_LIBRARY).put({
          id: `kb50k_chunk_${chunk.file}`,
          version,
          tuples: chunk.tuples,
          cachedAtMs: now,
        })
      );
    }
    const commitTx = db.transaction(STORE_LIBRARY, 'readwrite');
    await txRequest(
      commitTx.objectStore(STORE_LIBRARY).put({
        id: 'kb50k_manifest',
        version,
        manifest: manifestPayload,
        cachedAtMs: now,
      })
    );
    db.close();
    return true;
  } catch {
    db.close();
    return false;
  }
}

export async function loadChunkedKbFromIndexedDB(expectedVersion: string): Promise<{
  manifest: unknown;
  chunks: Array<{ file: string; tuples: unknown[] }>;
} | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE_LIBRARY, 'readonly');
    const store = tx.objectStore(STORE_LIBRARY);
    const metaRec = (await txRequest(store.get('kb50k_manifest'))) as
      | { version?: string; manifest?: { chunks?: Array<{ file: string }> } }
      | undefined;

    if (!metaRec || metaRec.version !== expectedVersion || !metaRec.manifest?.chunks) {
      db.close();
      return null;
    }

    const chunks: Array<{ file: string; tuples: unknown[] }> = [];
    for (const ch of metaRec.manifest.chunks) {
      const rec = (await txRequest(store.get(`kb50k_chunk_${ch.file}`))) as
        | { version?: string; tuples?: unknown[] }
        | undefined;
      if (!rec || rec.version !== expectedVersion || !Array.isArray(rec.tuples)) {
        db.close();
        return null;
      }
      chunks.push({ file: ch.file, tuples: rec.tuples });
    }

    db.close();
    return { manifest: metaRec.manifest, chunks };
  } catch {
    db.close();
    return null;
  }
}

export function clearInMemoryOfflineCacheForTests(): void {
  memoryConversations.clear();
  memoryMessages.clear();
}
