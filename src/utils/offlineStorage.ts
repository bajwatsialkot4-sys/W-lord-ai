import type {
  ConversationSummaryData,
  LiveMessage,
  PersonalEngineMode,
  PersonalLanguageMode,
  PersonalMessage,
  SalesLibraryEntry,
  StoredPersonalConversation,
} from '../types.ts';
import type { SessionContinuitySnapshot } from '../voice/sessionContinuity.ts';

const DB_NAME = 'wlord_ai_offline_v1';
const DB_VERSION = 3;
const STORE_LIBRARY = 'library_cache';
const STORE_CONVERSATIONS = 'pending_conversations';
const STORE_MESSAGES = 'pending_messages';
const STORE_CHECKPOINTS = 'session_checkpoints';
const STORE_PERSONAL_CONVS = 'personal_conversations';
const STORE_PERSONAL_MSGS = 'personal_messages';

export interface SessionCheckpointRecord {
  id: string; // conversationId
  snapshot: SessionContinuitySnapshot;
  summary?: Partial<ConversationSummaryData>;
  updatedAtMs: number;
}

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
const memoryCheckpoints = new Map<string, SessionCheckpointRecord>();
const memoryPersonalConvs = new Map<string, OfflinePersonalConversationRecord>();
const memoryPersonalMsgs = new Map<string, OfflinePersonalMessageRecord>();
let memoryCachedLibrary: SalesLibraryEntry[] | null = null;
let memoryLibraryStats: OfflineLibraryCacheStats = {
  cached: false,
  entryCount: 0,
  phraseCount: 0,
  sizeBytes: 0,
  cachedAtMs: null,
  storageMode: 'memory',
};

export interface OfflinePersonalConversationRecord {
  id: string;
  ownerUid: string;
  title: string;
  languageMode: PersonalLanguageMode;
  lastEngineUsed: PersonalEngineMode;
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  remoteCreated?: boolean;
  synced: boolean;
}

export interface OfflinePersonalMessageRecord {
  id: string;
  conversationId: string;
  ownerUid: string;
  message: PersonalMessage;
  synced: boolean;
  createdAtMs: number;
}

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
        if (!db.objectStoreNames.contains(STORE_CHECKPOINTS)) {
          db.createObjectStore(STORE_CHECKPOINTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PERSONAL_CONVS)) {
          db.createObjectStore(STORE_PERSONAL_CONVS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PERSONAL_MSGS)) {
          db.createObjectStore(STORE_PERSONAL_MSGS, { keyPath: 'id' });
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

export async function enqueueLocalMessage(record: OfflineMessageRecord): Promise<boolean> {
  const existingMem = memoryMessages.get(record.id);
  if (existingMem) {
    // Preserve original synced status and never create duplicate queue entries for the same ID
    if (existingMem.synced || existingMem.message.englishText === record.message.englishText) {
      return false;
    }
  }
  memoryMessages.set(record.id, record);
  const db = await openOfflineDb();
  if (!db) return true;
  try {
    const tx = db.transaction(STORE_MESSAGES, 'readwrite');
    const store = tx.objectStore(STORE_MESSAGES);
    const existingDb = (await txRequest(store.get(record.id))) as OfflineMessageRecord | undefined;
    if (existingDb?.synced) {
      memoryMessages.set(record.id, existingDb);
      return false;
    }
    await txRequest(store.put(record));
    return true;
  } catch {
    return true;
  } finally {
    db.close();
  }
}

export async function saveSessionCheckpoint(
  record: SessionCheckpointRecord
): Promise<void> {
  memoryCheckpoints.set(record.id, record);
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_CHECKPOINTS, 'readwrite');
    await txRequest(tx.objectStore(STORE_CHECKPOINTS).put(record));
  } catch {
    // Keep memory checkpoint fallback
  } finally {
    db.close();
  }
}

export async function loadSessionCheckpoint(
  conversationId: string
): Promise<SessionCheckpointRecord | null> {
  const mem = memoryCheckpoints.get(conversationId);
  const db = await openOfflineDb();
  if (!db) return mem ?? null;
  try {
    const tx = db.transaction(STORE_CHECKPOINTS, 'readonly');
    const rec = (await txRequest(tx.objectStore(STORE_CHECKPOINTS).get(conversationId))) as
      | SessionCheckpointRecord
      | undefined;
    if (rec) {
      memoryCheckpoints.set(conversationId, rec);
      return rec;
    }
    return mem ?? null;
  } catch {
    return mem ?? null;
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

export async function upsertPersonalConversationLocal(
  record: OfflinePersonalConversationRecord
): Promise<void> {
  const prevMem = memoryPersonalConvs.get(record.id);
  let merged: OfflinePersonalConversationRecord = {
    ...record,
    remoteCreated: Boolean(record.remoteCreated || prevMem?.remoteCreated),
  };
  memoryPersonalConvs.set(record.id, merged);
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_PERSONAL_CONVS, 'readwrite');
    const store = tx.objectStore(STORE_PERSONAL_CONVS);
    const existing = (await txRequest(store.get(record.id))) as
      | OfflinePersonalConversationRecord
      | undefined;
    if (existing?.remoteCreated && !merged.remoteCreated) {
      merged = { ...merged, remoteCreated: true };
      memoryPersonalConvs.set(record.id, merged);
    }
    await txRequest(store.put(merged));
  } catch {
    // Keep memory mirror
  } finally {
    db.close();
  }
}

export async function enqueuePersonalMessageLocal(
  record: OfflinePersonalMessageRecord
): Promise<boolean> {
  const existingMem = memoryPersonalMsgs.get(record.id);
  if (existingMem && (existingMem.synced || existingMem.message.text === record.message.text)) {
    return false;
  }
  memoryPersonalMsgs.set(record.id, record);
  const db = await openOfflineDb();
  if (!db) return true;
  try {
    const tx = db.transaction(STORE_PERSONAL_MSGS, 'readwrite');
    const store = tx.objectStore(STORE_PERSONAL_MSGS);
    const existingDb = (await txRequest(store.get(record.id))) as
      | OfflinePersonalMessageRecord
      | undefined;
    if (existingDb?.synced) {
      memoryPersonalMsgs.set(record.id, existingDb);
      return false;
    }
    await txRequest(store.put(record));
    return true;
  } catch {
    return true;
  } finally {
    db.close();
  }
}

export async function listPersonalConversationsLocal(): Promise<StoredPersonalConversation[]> {
  const convMap = new Map<string, OfflinePersonalConversationRecord>();
  for (const c of memoryPersonalConvs.values()) convMap.set(c.id, c);

  const db = await openOfflineDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_PERSONAL_CONVS, 'readonly');
      const all = (await txRequest(
        tx.objectStore(STORE_PERSONAL_CONVS).getAll()
      )) as OfflinePersonalConversationRecord[];
      for (const c of all) convMap.set(c.id, c);
    } catch {
      // Fallback to memory mirror
    } finally {
      db.close();
    }
  }

  return Array.from(convMap.values())
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .map((c) => ({
      id: c.id,
      ownerUid: c.ownerUid,
      title: c.title,
      languageMode: c.languageMode,
      lastEngineUsed: c.lastEngineUsed,
      messageCount: c.messageCount,
      createdAtMs: c.createdAtMs,
      updatedAtMs: c.updatedAtMs,
    }));
}

export async function listPersonalMessagesLocal(
  conversationId: string
): Promise<PersonalMessage[]> {
  const msgMap = new Map<string, OfflinePersonalMessageRecord>();
  for (const m of memoryPersonalMsgs.values()) {
    if (m.conversationId === conversationId) msgMap.set(m.id, m);
  }

  const db = await openOfflineDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_PERSONAL_MSGS, 'readonly');
      const all = (await txRequest(
        tx.objectStore(STORE_PERSONAL_MSGS).getAll()
      )) as OfflinePersonalMessageRecord[];
      for (const m of all) {
        if (m.conversationId === conversationId) msgMap.set(m.id, m);
      }
    } catch {
      // Fallback to memory mirror
    } finally {
      db.close();
    }
  }

  return Array.from(msgMap.values())
    .sort((a, b) => a.message.orderIndex - b.message.orderIndex || a.createdAtMs - b.createdAtMs)
    .map((m) => m.message);
}

export async function getPendingPersonalSyncSnapshot(): Promise<{
  conversations: OfflinePersonalConversationRecord[];
  messages: OfflinePersonalMessageRecord[];
  pendingCount: number;
}> {
  const convMap = new Map<string, OfflinePersonalConversationRecord>();
  for (const c of memoryPersonalConvs.values()) convMap.set(c.id, c);
  const msgMap = new Map<string, OfflinePersonalMessageRecord>();
  for (const m of memoryPersonalMsgs.values()) msgMap.set(m.id, m);

  const db = await openOfflineDb();
  if (db) {
    try {
      const tx = db.transaction([STORE_PERSONAL_CONVS, STORE_PERSONAL_MSGS], 'readonly');
      const allConvs = (await txRequest(
        tx.objectStore(STORE_PERSONAL_CONVS).getAll()
      )) as OfflinePersonalConversationRecord[];
      const allMsgs = (await txRequest(
        tx.objectStore(STORE_PERSONAL_MSGS).getAll()
      )) as OfflinePersonalMessageRecord[];
      for (const c of allConvs) convMap.set(c.id, c);
      for (const m of allMsgs) msgMap.set(m.id, m);
    } catch {
      // Fallback to memory mirror
    } finally {
      db.close();
    }
  }

  const conversations = Array.from(convMap.values()).filter((c) => !c.synced);
  const messages = Array.from(msgMap.values())
    .filter((m) => !m.synced)
    .sort((a, b) => a.createdAtMs - b.createdAtMs || a.message.orderIndex - b.message.orderIndex);

  return {
    conversations,
    messages,
    pendingCount: conversations.length + messages.length,
  };
}

export async function markPersonalConversationRemoteCreated(conversationId: string): Promise<void> {
  const mem = memoryPersonalConvs.get(conversationId);
  if (mem) memoryPersonalConvs.set(conversationId, { ...mem, remoteCreated: true });
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_PERSONAL_CONVS, 'readwrite');
    const store = tx.objectStore(STORE_PERSONAL_CONVS);
    const existing = (await txRequest(store.get(conversationId))) as
      | OfflinePersonalConversationRecord
      | undefined;
    if (existing) await txRequest(store.put({ ...existing, remoteCreated: true }));
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function isPersonalConversationRemoteCreated(conversationId: string): Promise<boolean> {
  const mem = memoryPersonalConvs.get(conversationId);
  if (mem?.remoteCreated) return true;
  const db = await openOfflineDb();
  if (!db) return false;
  try {
    const tx = db.transaction(STORE_PERSONAL_CONVS, 'readonly');
    const existing = (await txRequest(tx.objectStore(STORE_PERSONAL_CONVS).get(conversationId))) as
      | OfflinePersonalConversationRecord
      | undefined;
    return Boolean(existing?.remoteCreated);
  } catch {
    return false;
  } finally {
    db.close();
  }
}

export async function markPersonalConversationSynced(conversationId: string): Promise<void> {
  const mem = memoryPersonalConvs.get(conversationId);
  if (mem) memoryPersonalConvs.set(conversationId, { ...mem, remoteCreated: true, synced: true });
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_PERSONAL_CONVS, 'readwrite');
    const store = tx.objectStore(STORE_PERSONAL_CONVS);
    const existing = (await txRequest(store.get(conversationId))) as
      | OfflinePersonalConversationRecord
      | undefined;
    if (existing) await txRequest(store.put({ ...existing, remoteCreated: true, synced: true }));
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function markPersonalMessageSynced(messageId: string): Promise<void> {
  const mem = memoryPersonalMsgs.get(messageId);
  if (mem) memoryPersonalMsgs.set(messageId, { ...mem, synced: true });
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_PERSONAL_MSGS, 'readwrite');
    const store = tx.objectStore(STORE_PERSONAL_MSGS);
    const existing = (await txRequest(store.get(messageId))) as
      | OfflinePersonalMessageRecord
      | undefined;
    if (existing) await txRequest(store.put({ ...existing, synced: true }));
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function deletePersonalConversationLocal(conversationId: string): Promise<void> {
  memoryPersonalConvs.delete(conversationId);
  for (const [id, m] of memoryPersonalMsgs.entries()) {
    if (m.conversationId === conversationId) memoryPersonalMsgs.delete(id);
  }
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction([STORE_PERSONAL_CONVS, STORE_PERSONAL_MSGS], 'readwrite');
    tx.objectStore(STORE_PERSONAL_CONVS).delete(conversationId);
    const msgStore = tx.objectStore(STORE_PERSONAL_MSGS);
    const allMsgs = (await txRequest(msgStore.getAll())) as OfflinePersonalMessageRecord[];
    for (const m of allMsgs) {
      if (m.conversationId === conversationId) {
        msgStore.delete(m.id);
      }
    }
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export function clearInMemoryOfflineCacheForTests(): void {
  memoryConversations.clear();
  memoryMessages.clear();
  memoryCheckpoints.clear();
  memoryPersonalConvs.clear();
  memoryPersonalMsgs.clear();
}
