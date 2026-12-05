import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { ConversationSummaryData, LiveMessage } from './types';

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

function withTimeout<T>(promise: Promise<T>, timeoutMs = 8000): Promise<T> {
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

export async function createFirestoreConversation(params: {
  conversationId: string;
  ownerUid: string;
  channel: 'live_voice' | 'text_chat';
}): Promise<void> {
  const path = `conversations/${params.conversationId}`;
  const convRef = doc(db, 'conversations', params.conversationId);
  try {
    await withTimeout(
      setDoc(convRef, {
        ownerUid: clampStr(params.ownerUid, 128),
        status: 'live',
        channel: params.channel,
        startedAt: serverTimestamp(),
        durationSeconds: 0,
        customerName: '',
        customerContact: '',
        destinationCountry: '',
        productDiscussed: '',
        customerRequirements: '',
        orderDiscussionSummary: '',
        messageCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    // If the document was already created in a prior flush, allow callers to proceed to update
    try {
      const existingSnap = await withTimeout(getDoc(convRef), 4000);
      if (existingSnap.exists()) {
        return;
      }
    } catch {
      // Fall through to structured error reporting
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function appendFirestoreMessage(params: {
  conversationId: string;
  ownerUid: string;
  message: LiveMessage;
}): Promise<void> {
  const { conversationId, ownerUid, message } = params;
  const msgPath = `conversations/${conversationId}/messages/${message.id}`;
  const msgRef = doc(db, 'conversations', conversationId, 'messages', message.id);
  try {
    await withTimeout(
      setDoc(msgRef, {
        conversationId: clampStr(conversationId, 128),
        ownerUid: clampStr(ownerUid, 128),
        orderIndex: Math.max(0, Math.min(5000, message.orderIndex)),
        speaker: message.speaker,
        englishText: clampStr(message.englishText, 8000) || '(empty)',
        urduText: clampStr(message.urduText, 8000),
        sourceMode: message.sourceMode,
        timestamp: serverTimestamp(),
      })
    );
  } catch (error) {
    // Messages are immutable (allow update: if false); if already saved, treat idempotently
    try {
      const existingMsg = await withTimeout(getDoc(msgRef), 4000);
      if (existingMsg.exists()) {
        return;
      }
    } catch {
      // Fall through to structured error reporting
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
}): Promise<void> {
  const { conversationId, status, durationSeconds, messageCount, summary } = params;
  const path = `conversations/${conversationId}`;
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
    await updateDoc(doc(db, 'conversations', conversationId), payload);
  } catch (error) {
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
