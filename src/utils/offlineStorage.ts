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
  cachedAtMs: number | null;
  storageMode: 'indexeddb' | 'memory';
}

// In-memory mirror so unit tests, SSR, or restricted browsers still get zero-duplicate queuing
const memoryConversations = new Map<string, OfflineConversationRecord>();
const memoryMessages = new Map<string, OfflineMessageRecord>();
let memoryLibraryStats: OfflineLibraryCacheStats = {
  cached: false,
  entryCount: 0,
  phraseCount: 0,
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

export async function cacheSalesLibraryOffline(
  entries: SalesLibraryEntry[]
): Promise<OfflineLibraryCacheStats> {
  const phraseCount = entries.reduce((sum, e) => sum + 1 + e.alternatives.length, 0);
  const now = Date.now();
  const db = await openOfflineDb();
  if (!db) {
    memoryLibraryStats = {
      cached: true,
      entryCount: entries.length,
      phraseCount,
      cachedAtMs: now,
      storageMode: 'memory',
    };
    return memoryLibraryStats;
  }

  try {
    const tx = db.transaction(STORE_LIBRARY, 'readwrite');
    const store = tx.objectStore(STORE_LIBRARY);
    const existingMeta = (await txRequest(store.get('meta'))) as
      | { entryCount?: number; phraseCount?: number; cachedAtMs?: number }
      | undefined;

    if (
      existingMeta &&
      existingMeta.entryCount === entries.length &&
      existingMeta.phraseCount === phraseCount
    ) {
      db.close();
      return {
        cached: true,
        entryCount: entries.length,
        phraseCount,
        cachedAtMs: existingMeta.cachedAtMs || now,
        storageMode: 'indexeddb',
      };
    }

    await txRequest(
      store.put({
        id: 'meta',
        entryCount: entries.length,
        phraseCount,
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
      cachedAtMs: now,
      storageMode: 'indexeddb',
    };
  } catch {
    db.close();
    return {
      cached: true,
      entryCount: entries.length,
      phraseCount,
      cachedAtMs: now,
      storageMode: 'memory',
    };
  }
}

export async function getOfflineLibraryStats(): Promise<OfflineLibraryCacheStats> {
  const db = await openOfflineDb();
  if (!db) return memoryLibraryStats;
  try {
    const tx = db.transaction(STORE_LIBRARY, 'readonly');
    const meta = (await txRequest(tx.objectStore(STORE_LIBRARY).get('meta'))) as
      | { entryCount?: number; phraseCount?: number; cachedAtMs?: number }
      | undefined;
    db.close();
    if (!meta) {
      return {
        cached: false,
        entryCount: 0,
        phraseCount: 0,
        cachedAtMs: null,
        storageMode: 'indexeddb',
      };
    }
    return {
      cached: true,
      entryCount: meta.entryCount || 0,
      phraseCount: meta.phraseCount || 0,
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
  memoryConversations.set(record.id, record);
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    await txRequest(tx.objectStore(STORE_CONVERSATIONS).put(record));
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

export async function markConversationSynced(conversationId: string): Promise<void> {
  const mem = memoryConversations.get(conversationId);
  if (mem) {
    memoryConversations.set(conversationId, { ...mem, synced: true });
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
      await txRequest(store.put({ ...existing, synced: true }));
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

export function clearInMemoryOfflineCacheForTests(): void {
  memoryConversations.clear();
  memoryMessages.clear();
}
