import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  ConversationSummaryData,
  LiveMessage,
  PersonalEngineMode,
  PersonalLanguageMode,
  PersonalMessage,
} from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const BOOTSTRAPPED_ADMIN_EMAIL = 'ukusa2439@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{
  reachable: boolean;
  offline: boolean;
  message: string;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { reachable: true, offline: false, message: 'Connected to Firestore' };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      return {
        reachable: false,
        offline: true,
        message: 'Firestore client is offline. Check Firebase configuration or network.',
      };
    }
    // A permission-denied response from Firestore still confirms live server connectivity.
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      return {
        reachable: true,
        offline: false,
        message: 'Firestore server reachable (sign in to sync)',
      };
    }
    return { reachable: false, offline: false, message: msg };
  }
}

function clampStr(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

export function makeFirestoreId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function withTimeout<T>(promise: Promise<T>, timeoutMs = 15000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Network request timed out while syncing to Firebase.'));
    }, timeoutMs);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function isPermissionOrNotFoundError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('permission') ||
    msg.includes('insufficient') ||
    msg.includes('not-found') ||
    msg.includes('no document to update')
  );
}

function buildConversationCreatePayload(params: {
  ownerUid: string;
  channel: 'live_voice' | 'text_chat';
  status?: 'live' | 'ended';
  durationSeconds?: number;
  messageCount?: number;
  summary?: Partial<ConversationSummaryData>;
}): Record<string, unknown> {
  const status = params.status || 'live';
  const payload: Record<string, unknown> = {
    ownerUid: clampStr(params.ownerUid, 128),
    status,
    channel: params.channel,
    startedAt: serverTimestamp(),
    durationSeconds: Math.max(0, Math.min(86400, Math.round(params.durationSeconds ?? 0))),
    customerName: clampStr(params.summary?.customerName, 150),
    customerContact: clampStr(params.summary?.customerContact, 200),
    destinationCountry: clampStr(params.summary?.destinationCountry, 120),
    productDiscussed: clampStr(params.summary?.productDiscussed, 300),
    customerRequirements: clampStr(params.summary?.customerRequirements, 2000),
    orderDiscussionSummary: clampStr(params.summary?.orderDiscussionSummary, 2000),
    messageCount: Math.max(0, Math.min(5000, params.messageCount ?? 0)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (status === 'ended') {
    payload.endedAt = serverTimestamp();
  }
  return payload;
}

function buildMessageCreatePayload(params: {
  conversationId: string;
  ownerUid: string;
  message: LiveMessage;
}): Record<string, unknown> {
  const { conversationId, ownerUid, message } = params;
  return {
    conversationId: clampStr(conversationId, 128),
    ownerUid: clampStr(ownerUid, 128),
    orderIndex: Math.max(0, Math.min(5000, message.orderIndex)),
    speaker: message.speaker,
    englishText: clampStr(message.englishText, 8000) || '(empty)',
    urduText: clampStr(message.urduText, 8000),
    sourceMode: message.sourceMode,
    timestamp: serverTimestamp(),
  };
}

export async function createFirestoreConversation(params: {
  conversationId: string;
  ownerUid: string;
  channel: 'live_voice' | 'text_chat';
}): Promise<void> {
  const path = `conversations/${params.conversationId}`;
  const convRef = doc(db, 'conversations', params.conversationId);
  try {
    await withTimeout(setDoc(convRef, buildConversationCreatePayload(params)));
  } catch (error) {
    // Only treat as already created if the SERVER actually has the parent document
    try {
      const existingSnap = await withTimeout(getDocFromServer(convRef), 6000);
      if (existingSnap.exists()) {
        return;
      }
    } catch {
      // Fall through to structured error reporting
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function ensureFirestoreConversationExists(params: {
  conversationId: string;
  ownerUid: string;
  channel: 'live_voice' | 'text_chat';
}): Promise<boolean> {
  const path = `conversations/${params.conversationId}`;
  const convRef = doc(db, 'conversations', params.conversationId);
  try {
    const snap = await withTimeout(getDocFromServer(convRef), 6000);
    if (snap.exists()) {
      return true;
    }
  } catch {
    // Fall through and try creating if missing
  }
  try {
    await withTimeout(setDoc(convRef, buildConversationCreatePayload(params)));
    return true;
  } catch (error) {
    try {
      const recheck = await withTimeout(getDocFromServer(convRef), 6000);
      if (recheck.exists()) {
        return true;
      }
    } catch {
      // Fall through
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncConversationBatchToFirestore(params: {
  conversationId: string;
  ownerUid: string;
  channel: 'live_voice' | 'text_chat';
  status: 'live' | 'ended';
  durationSeconds: number;
  messageCount: number;
  summary?: Partial<ConversationSummaryData>;
  messages: LiveMessage[];
}): Promise<{ createdAtomically: boolean; syncedMessageIds: string[] }> {
  const { conversationId, ownerUid, messages } = params;
  const convPath = `conversations/${conversationId}`;
  const convRef = doc(db, 'conversations', conversationId);
  const firstChunk = messages.slice(0, 400);
  const syncedMessageIds: string[] = [];

  try {
    const batch = writeBatch(db);
    batch.set(
      convRef,
      buildConversationCreatePayload({
        ownerUid,
        channel: params.channel,
        status: params.status,
        durationSeconds: params.durationSeconds,
        messageCount: params.messageCount,
        summary: params.summary,
      })
    );
    for (const msg of firstChunk) {
      const msgRef = doc(db, 'conversations', conversationId, 'messages', msg.id);
      batch.set(msgRef, buildMessageCreatePayload({ conversationId, ownerUid, message: msg }));
    }
    await withTimeout(batch.commit());
    for (const msg of firstChunk) {
      syncedMessageIds.push(msg.id);
    }

    // Commit any remaining messages in 400-write chunks if a long offline conversation queued >400 items
    for (let i = 400; i < messages.length; i += 400) {
      const chunk = messages.slice(i, i + 400);
      const nextBatch = writeBatch(db);
      for (const msg of chunk) {
        const msgRef = doc(db, 'conversations', conversationId, 'messages', msg.id);
        nextBatch.set(msgRef, buildMessageCreatePayload({ conversationId, ownerUid, message: msg }));
      }
      await withTimeout(nextBatch.commit());
      for (const msg of chunk) {
        syncedMessageIds.push(msg.id);
      }
    }

    return { createdAtomically: true, syncedMessageIds };
  } catch (error) {
    // If parent conversation already exists on the server, batch.set(convRef) hits update rules; let caller use incremental sync
    try {
      const serverConv = await withTimeout(getDocFromServer(convRef), 6000);
      if (serverConv.exists()) {
        return { createdAtomically: false, syncedMessageIds: [] };
      }
    } catch {
      // Fall through to structured error reporting
    }
    handleFirestoreError(error, OperationType.WRITE, convPath);
  }
}

export async function appendFirestoreMessage(params: {
  conversationId: string;
  ownerUid: string;
  message: LiveMessage;
  channel?: 'live_voice' | 'text_chat';
}): Promise<void> {
  const { conversationId, ownerUid, message, channel } = params;
  const msgPath = `conversations/${conversationId}/messages/${message.id}`;
  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(db, 'conversations', conversationId, 'messages', message.id);
  const payload = buildMessageCreatePayload({ conversationId, ownerUid, message });

  try {
    await withTimeout(setDoc(msgRef, payload));
  } catch (error) {
    // Idempotency check against the SERVER (never local cache)
    try {
      const existingMsg = await withTimeout(getDocFromServer(msgRef), 6000);
      if (existingMsg.exists()) {
        return;
      }
    } catch {
      // Continue recovery check below
    }

    // Self-heal missing parent conversation on server (e.g. stale IndexedDB remoteCreated or timed-out create)
    if (isPermissionOrNotFoundError(error)) {
      try {
        const parentSnap = await withTimeout(getDocFromServer(convRef), 6000);
        if (!parentSnap.exists()) {
          const batch = writeBatch(db);
          batch.set(
            convRef,
            buildConversationCreatePayload({
              ownerUid,
              channel: channel || (message.sourceMode === 'voice' ? 'live_voice' : 'text_chat'),
            })
          );
          batch.set(msgRef, payload);
          await withTimeout(batch.commit());
          return;
        }
      } catch (recoveryError) {
        handleFirestoreError(recoveryError, OperationType.CREATE, msgPath);
      }
    }

    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function updateFirestoreConversation(params: {
  conversationId: string;
  status?: 'live' | 'ended';
  durationSeconds?: number;
  messageCount?: number;
  summary?: Partial<ConversationSummaryData>;
  fallbackOwnerUid?: string;
  fallbackChannel?: 'live_voice' | 'text_chat';
}): Promise<void> {
  const {
    conversationId,
    status,
    durationSeconds,
    messageCount,
    summary,
    fallbackOwnerUid,
    fallbackChannel,
  } = params;
  const path = `conversations/${conversationId}`;
  const convRef = doc(db, 'conversations', conversationId);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (status) {
    payload.status = status;
    if (status === 'ended') {
      payload.endedAt = serverTimestamp();
    }
  }
  if (typeof durationSeconds === 'number') {
    payload.durationSeconds = Math.max(0, Math.min(86400, Math.round(durationSeconds)));
  }
  if (typeof messageCount === 'number') {
    payload.messageCount = Math.max(0, Math.min(5000, messageCount));
  }
  if (summary) {
    if (summary.customerName !== undefined) {
      payload.customerName = clampStr(summary.customerName, 150);
    }
    if (summary.customerContact !== undefined) {
      payload.customerContact = clampStr(summary.customerContact, 200);
    }
    if (summary.destinationCountry !== undefined) {
      payload.destinationCountry = clampStr(summary.destinationCountry, 120);
    }
    if (summary.productDiscussed !== undefined) {
      payload.productDiscussed = clampStr(summary.productDiscussed, 300);
    }
    if (summary.customerRequirements !== undefined) {
      payload.customerRequirements = clampStr(summary.customerRequirements, 2000);
    }
    if (summary.orderDiscussionSummary !== undefined) {
      payload.orderDiscussionSummary = clampStr(summary.orderDiscussionSummary, 2000);
    }
  }

  try {
    await withTimeout(updateDoc(convRef, payload));
  } catch (error) {
    if (isPermissionOrNotFoundError(error)) {
      try {
        const serverConv = await withTimeout(getDocFromServer(convRef), 6000);
        if (!serverConv.exists() && fallbackOwnerUid) {
          await withTimeout(
            setDoc(
              convRef,
              buildConversationCreatePayload({
                ownerUid: fallbackOwnerUid,
                channel: fallbackChannel || 'live_voice',
                status,
                durationSeconds,
                messageCount,
                summary,
              })
            )
          );
          return;
        }
        // If already marked ended on server during an earlier flush, treat repeat end update idempotently
        if (serverConv.exists() && serverConv.data()?.status === 'ended' && status === 'ended') {
          return;
        }
      } catch {
        // Fall through to structured error reporting
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreConversation(conversationId: string): Promise<void> {
  const convPath = `conversations/${conversationId}`;
  try {
    const msgsSnap = await getDocs(collection(db, 'conversations', conversationId, 'messages'));
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    await batch.commit();
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}

function buildPersonalConversationPayload(params: {
  ownerUid: string;
  title: string;
  languageMode?: PersonalLanguageMode;
  lastEngineUsed?: PersonalEngineMode;
  messageCount?: number;
}): Record<string, unknown> {
  return {
    ownerUid: clampStr(params.ownerUid, 128),
    title: clampStr(params.title, 200) || 'Personal Chat',
    languageMode: params.languageMode || 'auto',
    lastEngineUsed: params.lastEngineUsed || 'local_bilingual',
    messageCount: Math.max(0, Math.min(5000, params.messageCount ?? 0)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildPersonalMessagePayload(params: {
  conversationId: string;
  ownerUid: string;
  message: PersonalMessage;
}): Record<string, unknown> {
  const { conversationId, ownerUid, message } = params;
  return {
    conversationId: clampStr(conversationId, 128),
    ownerUid: clampStr(ownerUid, 128),
    orderIndex: Math.max(0, Math.min(5000, message.orderIndex)),
    role: message.role,
    text: clampStr(message.text, 16000) || '(empty)',
    sourceMode: message.sourceMode,
    engineMode: message.engineMode,
    timestamp: serverTimestamp(),
  };
}

export async function createPersonalFirestoreConversation(params: {
  conversationId: string;
  ownerUid: string;
  title: string;
  languageMode?: PersonalLanguageMode;
  lastEngineUsed?: PersonalEngineMode;
}): Promise<void> {
  const path = `personalConversations/${params.conversationId}`;
  const convRef = doc(db, 'personalConversations', params.conversationId);
  try {
    await withTimeout(setDoc(convRef, buildPersonalConversationPayload(params)));
  } catch (error) {
    try {
      const existingSnap = await withTimeout(getDocFromServer(convRef), 6000);
      if (existingSnap.exists()) return;
    } catch {
      // Fall through
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncPersonalConversationBatchToFirestore(params: {
  conversationId: string;
  ownerUid: string;
  title: string;
  languageMode: PersonalLanguageMode;
  lastEngineUsed: PersonalEngineMode;
  messageCount: number;
  messages: PersonalMessage[];
}): Promise<{ createdAtomically: boolean; syncedMessageIds: string[] }> {
  const { conversationId, ownerUid, messages } = params;
  const convPath = `personalConversations/${conversationId}`;
  const convRef = doc(db, 'personalConversations', conversationId);
  const firstChunk = messages.slice(0, 400);
  const syncedMessageIds: string[] = [];

  try {
    const batch = writeBatch(db);
    batch.set(
      convRef,
      buildPersonalConversationPayload({
        ownerUid,
        title: params.title,
        languageMode: params.languageMode,
        lastEngineUsed: params.lastEngineUsed,
        messageCount: params.messageCount,
      })
    );
    for (const msg of firstChunk) {
      const msgRef = doc(db, 'personalConversations', conversationId, 'messages', msg.id);
      batch.set(msgRef, buildPersonalMessagePayload({ conversationId, ownerUid, message: msg }));
    }
    await withTimeout(batch.commit());
    for (const msg of firstChunk) syncedMessageIds.push(msg.id);

    for (let i = 400; i < messages.length; i += 400) {
      const chunk = messages.slice(i, i + 400);
      const nextBatch = writeBatch(db);
      for (const msg of chunk) {
        const msgRef = doc(db, 'personalConversations', conversationId, 'messages', msg.id);
        nextBatch.set(msgRef, buildPersonalMessagePayload({ conversationId, ownerUid, message: msg }));
      }
      await withTimeout(nextBatch.commit());
      for (const msg of chunk) syncedMessageIds.push(msg.id);
    }

    return { createdAtomically: true, syncedMessageIds };
  } catch (error) {
    try {
      const serverConv = await withTimeout(getDocFromServer(convRef), 6000);
      if (serverConv.exists()) {
        return { createdAtomically: false, syncedMessageIds: [] };
      }
    } catch {
      // Fall through
    }
    handleFirestoreError(error, OperationType.WRITE, convPath);
  }
}

export async function appendPersonalFirestoreMessage(params: {
  conversationId: string;
  ownerUid: string;
  message: PersonalMessage;
  title?: string;
}): Promise<void> {
  const { conversationId, ownerUid, message, title } = params;
  const msgPath = `personalConversations/${conversationId}/messages/${message.id}`;
  const convRef = doc(db, 'personalConversations', conversationId);
  const msgRef = doc(db, 'personalConversations', conversationId, 'messages', message.id);
  const payload = buildPersonalMessagePayload({ conversationId, ownerUid, message });

  try {
    await withTimeout(setDoc(msgRef, payload));
  } catch (error) {
    try {
      const existingMsg = await withTimeout(getDocFromServer(msgRef), 6000);
      if (existingMsg.exists()) return;
    } catch {
      // Fall through
    }
    if (isPermissionOrNotFoundError(error)) {
      try {
        const parentSnap = await withTimeout(getDocFromServer(convRef), 6000);
        if (!parentSnap.exists()) {
          const batch = writeBatch(db);
          batch.set(
            convRef,
            buildPersonalConversationPayload({
              ownerUid,
              title: title || message.text.slice(0, 60),
              lastEngineUsed: message.engineMode,
            })
          );
          batch.set(msgRef, payload);
          await withTimeout(batch.commit());
          return;
        }
      } catch (recoveryError) {
        handleFirestoreError(recoveryError, OperationType.CREATE, msgPath);
      }
    }
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function updatePersonalFirestoreConversation(params: {
  conversationId: string;
  title?: string;
  languageMode?: PersonalLanguageMode;
  lastEngineUsed?: PersonalEngineMode;
  messageCount?: number;
  fallbackOwnerUid?: string;
}): Promise<void> {
  const { conversationId, title, languageMode, lastEngineUsed, messageCount, fallbackOwnerUid } =
    params;
  const path = `personalConversations/${conversationId}`;
  const convRef = doc(db, 'personalConversations', conversationId);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (title !== undefined) payload.title = clampStr(title, 200) || 'Personal Chat';
  if (languageMode !== undefined) payload.languageMode = languageMode;
  if (lastEngineUsed !== undefined) payload.lastEngineUsed = lastEngineUsed;
  if (typeof messageCount === 'number') {
    payload.messageCount = Math.max(0, Math.min(5000, messageCount));
  }

  try {
    await withTimeout(updateDoc(convRef, payload));
  } catch (error) {
    if (isPermissionOrNotFoundError(error)) {
      try {
        const serverConv = await withTimeout(getDocFromServer(convRef), 6000);
        if (!serverConv.exists() && fallbackOwnerUid) {
          await withTimeout(
            setDoc(
              convRef,
              buildPersonalConversationPayload({
                ownerUid: fallbackOwnerUid,
                title: title || 'Personal Chat',
                languageMode,
                lastEngineUsed,
                messageCount,
              })
            )
          );
          return;
        }
      } catch {
        // Fall through
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePersonalFirestoreConversation(conversationId: string): Promise<void> {
  const convPath = `personalConversations/${conversationId}`;
  try {
    const msgsSnap = await getDocs(
      collection(db, 'personalConversations', conversationId, 'messages')
    );
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    await batch.commit();
    await deleteDoc(doc(db, 'personalConversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}
