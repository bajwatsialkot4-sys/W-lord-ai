import type { ConversationMemory } from '../brain/conversationalBrain.ts';
import type { ConversationSummaryData, LiveMessage } from '../types.ts';
import type { TurnPhase } from './turnManager.ts';

export interface RotationHistoryEvent {
  atSeconds: number;
  segmentIndex: number;
  reason: 'proactive_age' | 'network_drop' | 'asr_error';
  preservedMessages: number;
}

export interface SessionContinuitySnapshot {
  conversationId: string;
  sessionStartedAtMs: number;
  segmentIndex: number;
  segmentStartedAtMs: number;
  proactiveRotationCount: number;
  reconnectCount: number;
  lastHeartbeatMs: number;
  lastOrderIndex: number;
  seenMessageIds: string[];
  handoffDigest: string;
  unansweredQuestions: string[];
  rotationHistory: RotationHistoryEvent[];
}

export interface ContinuityConfig {
  /** Soft threshold (default 4.5 min) to rotate browser ASR cleanly during an idle listening pause */
  softRotateAfterMs: number;
  /** Hard ceiling (default 8 min) if session ran continuously without an early idle rotation */
  hardRotateAfterMs: number;
  /** Minimum idle gap after AI or user finished speaking before triggering proactive rotation */
  idleQuietGapMs: number;
}

export const DEFAULT_CONTINUITY_CONFIG: ContinuityConfig = {
  softRotateAfterMs: 270_000, // 4m 30s — safely below Chrome Web Speech ~5-8m stream timeouts
  hardRotateAfterMs: 480_000, // 8m 00s
  idleQuietGapMs: 1_800,
};

export interface RollingHandoffSummary {
  customerName: string;
  customerContact: string;
  destinationCountry: string;
  itemsSummary: string;
  unansweredQuestions: string[];
  recentTurnDigest: string;
  continuityNote: string;
  summaryData: Partial<ConversationSummaryData>;
}

/**
 * Generates a compact structured rolling summary from active conversation memory and messages.
 * Preserves customer details, multi-item cart, unanswered questions, and continuity metrics
 * across proactive segment rotations or unexpected reconnects.
 */
export function buildRollingHandoffSummary(params: {
  memory: ConversationMemory;
  messages: LiveMessage[];
  snapshot: SessionContinuitySnapshot;
  nowMs?: number;
}): RollingHandoffSummary {
  const { memory, messages, snapshot } = params;
  const nowMs = params.nowMs ?? Date.now();
  const elapsedSec = Math.max(0, Math.round((nowMs - snapshot.sessionStartedAtMs) / 1000));

  const itemsSummary =
    memory.itemsDiscussed.length > 0
      ? memory.itemsDiscussed
          .map((it) =>
            [it.quantity, it.color, it.product].filter(Boolean).join(' ')
          )
          .join(', ')
      : [memory.quantity, memory.color, memory.product].filter(Boolean).join(' ') || 'General apparel inquiry';

  const openQuestions = Array.from(
    new Set([
      ...(memory.unansweredQuestions || []),
      ...(snapshot.unansweredQuestions || []),
    ])
  ).slice(0, 6);

  const recentMsgs = messages.slice(-4);
  const recentTurnDigest = recentMsgs
    .map((m) => `${m.speaker === 'customer' ? 'C' : 'AI'}: ${m.englishText.slice(0, 95)}`)
    .join(' | ');

  const reqParts: string[] = [];
  if (itemsSummary) reqParts.push(`Items: ${itemsSummary}`);
  if (memory.orderType) reqParts.push(`Order type: ${memory.orderType}`);
  if (memory.logoStatus) reqParts.push(`Logo: ${memory.logoStatus}`);
  if (memory.decorationMethod) reqParts.push(`Method: ${memory.decorationMethod}`);
  if (memory.fabricPreference) reqParts.push(`Fabric: ${memory.fabricPreference}`);
  if (openQuestions.length > 0) {
    reqParts.push(`Open follow-ups: ${openQuestions.join('; ')}`);
  }

  const continuityNote = `Continuous session (${Math.floor(elapsedSec / 60)}m ${elapsedSec % 60}s · segment #${snapshot.segmentIndex} · proactive rotations: ${snapshot.proactiveRotationCount} · reconnects: ${snapshot.reconnectCount})`;

  const summaryParts: string[] = [
    `${messages.filter((m) => m.speaker === 'customer').length} customer turn(s) handled.`,
    `Discussed: ${itemsSummary}.`,
  ];
  if (memory.destinationCountry) summaryParts.push(`Ship to: ${memory.destinationCountry}.`);
  if (openQuestions.length > 0) {
    summaryParts.push(`Pending owner/customer items: ${openQuestions.join('; ')}.`);
  }
  summaryParts.push(`${continuityNote}.`);

  const summaryData: Partial<ConversationSummaryData> = {
    customerName: memory.customerName || '',
    customerContact: memory.customerContact || '',
    destinationCountry: memory.destinationCountry || '',
    productDiscussed: itemsSummary.slice(0, 290),
    customerRequirements: reqParts.join(' · ').slice(0, 1950),
    orderDiscussionSummary: summaryParts.join(' ').slice(0, 1950),
  };

  return {
    customerName: memory.customerName || '',
    customerContact: memory.customerContact || '',
    destinationCountry: memory.destinationCountry || '',
    itemsSummary,
    unansweredQuestions: openQuestions,
    recentTurnDigest,
    continuityNote,
    summaryData,
  };
}

/**
 * Manages long-running (up to 60+ minutes) voice sessions safely:
 * - Tracks ASR/transport segment age
 * - Schedules proactive seamless rotations ONLY during idle listening pauses
 * - Handles network/ASR drop recovery with full context handoff
 * - Deduplicates messages by both deterministic ID and recent duplicate guard
 */
export class SessionContinuityManager {
  private readonly config: ContinuityConfig;
  private conversationId: string;
  private sessionStartedAtMs: number;
  private segmentIndex = 1;
  private segmentStartedAtMs: number;
  private proactiveRotationCount = 0;
  private reconnectCount = 0;
  private lastActivityMs: number;
  private lastOrderIndex = 0;
  private seenMessageIds = new Set<string>();
  private recentCommitKey = '';
  private recentCommitAtMs = 0;
  private handoffDigest = '';
  private unansweredQuestions: string[] = [];
  private rotationHistory: RotationHistoryEvent[] = [];

  constructor(conversationId: string, nowMs = Date.now(), config?: Partial<ContinuityConfig>) {
    this.config = { ...DEFAULT_CONTINUITY_CONFIG, ...(config || {}) };
    this.conversationId = conversationId;
    this.sessionStartedAtMs = nowMs;
    this.segmentStartedAtMs = nowMs;
    this.lastActivityMs = nowMs;
  }

  getConversationId(): string {
    return this.conversationId;
  }

  getSegmentIndex(): number {
    return this.segmentIndex;
  }

  getElapsedSeconds(nowMs = Date.now()): number {
    return Math.max(0, Math.floor((nowMs - this.sessionStartedAtMs) / 1000));
  }

  markActivity(nowMs = Date.now()): void {
    this.lastActivityMs = nowMs;
  }

  /**
   * Checks whether a turn just arrived as a duplicate across an ASR/network reconnect seam.
   */
  isDuplicateTurnText(rawText: string, nowMs = Date.now(), windowMs = 2600): boolean {
    const norm = rawText.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!norm) return true;
    if (norm === this.recentCommitKey && nowMs - this.recentCommitAtMs < windowMs) {
      return true;
    }
    this.recentCommitKey = norm;
    this.recentCommitAtMs = nowMs;
    return false;
  }

  /**
   * Registers a committed message ID idempotently; returns false if already stored/emitted.
   */
  registerMessageId(messageId: string, orderIndex: number): boolean {
    if (this.seenMessageIds.has(messageId)) {
      return false;
    }
    this.seenMessageIds.add(messageId);
    if (orderIndex >= this.lastOrderIndex) {
      this.lastOrderIndex = orderIndex + 1;
    }
    return true;
  }

  /**
   * Determines whether it is safe and beneficial to proactively rotate the underlying
   * ASR / live transport segment so a 1-hour call never dies at Chrome's ~5-8 minute cap.
   */
  shouldProactivelyRotate(params: {
    phase: TurnPhase;
    bufferedPreview: string;
    nowMs?: number;
  }): boolean {
    const nowMs = params.nowMs ?? Date.now();
    const segmentAge = nowMs - this.segmentStartedAtMs;
    const idleGap = nowMs - this.lastActivityMs;

    if (params.phase !== 'listening') return false;
    if (params.bufferedPreview.trim().length > 0) return false;

    if (segmentAge >= this.config.hardRotateAfterMs && idleGap >= 400) {
      return true;
    }
    if (segmentAge >= this.config.softRotateAfterMs && idleGap >= this.config.idleQuietGapMs) {
      return true;
    }
    return false;
  }

  rotateSegment(params: {
    reason: 'proactive_age' | 'network_drop' | 'asr_error';
    memory: ConversationMemory;
    messages: LiveMessage[];
    nowMs?: number;
  }): RollingHandoffSummary {
    const nowMs = params.nowMs ?? Date.now();
    this.segmentIndex += 1;
    this.segmentStartedAtMs = nowMs;
    if (params.reason === 'proactive_age') {
      this.proactiveRotationCount += 1;
    } else {
      this.reconnectCount += 1;
    }

    this.rotationHistory.push({
      atSeconds: this.getElapsedSeconds(nowMs),
      segmentIndex: this.segmentIndex,
      reason: params.reason,
      preservedMessages: params.messages.length,
    });

    const summary = buildRollingHandoffSummary({
      memory: params.memory,
      messages: params.messages,
      snapshot: this.toSnapshot(nowMs),
      nowMs,
    });
    this.handoffDigest = summary.recentTurnDigest;
    this.unansweredQuestions = summary.unansweredQuestions;
    return summary;
  }

  toSnapshot(nowMs = Date.now()): SessionContinuitySnapshot {
    return {
      conversationId: this.conversationId,
      sessionStartedAtMs: this.sessionStartedAtMs,
      segmentIndex: this.segmentIndex,
      segmentStartedAtMs: this.segmentStartedAtMs,
      proactiveRotationCount: this.proactiveRotationCount,
      reconnectCount: this.reconnectCount,
      lastHeartbeatMs: nowMs,
      lastOrderIndex: this.lastOrderIndex,
      seenMessageIds: Array.from(this.seenMessageIds),
      handoffDigest: this.handoffDigest,
      unansweredQuestions: [...this.unansweredQuestions],
      rotationHistory: [...this.rotationHistory],
    };
  }

  static fromCheckpoint(
    snapshot: SessionContinuitySnapshot,
    config?: Partial<ContinuityConfig>
  ): SessionContinuityManager {
    const mgr = new SessionContinuityManager(
      snapshot.conversationId,
      snapshot.sessionStartedAtMs,
      config
    );
    mgr.segmentIndex = snapshot.segmentIndex;
    mgr.segmentStartedAtMs = snapshot.segmentStartedAtMs;
    mgr.proactiveRotationCount = snapshot.proactiveRotationCount;
    mgr.reconnectCount = snapshot.reconnectCount;
    mgr.lastActivityMs = snapshot.lastHeartbeatMs;
    mgr.lastOrderIndex = snapshot.lastOrderIndex;
    mgr.seenMessageIds = new Set(snapshot.seenMessageIds || []);
    mgr.handoffDigest = snapshot.handoffDigest || '';
    mgr.unansweredQuestions = [...(snapshot.unansweredQuestions || [])];
    mgr.rotationHistory = [...(snapshot.rotationHistory || [])];
    return mgr;
  }
}
