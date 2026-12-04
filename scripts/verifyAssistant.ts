import assert from 'node:assert/strict';
import {
  composeContextualSalesReply,
  createInitialConversationMemory,
} from '../src/utils/conversationEngine.ts';
import {
  analyzeAvailableVoices,
  isLikelyAiEchoTranscript,
  selectNaturalFemaleEnglishVoice,
  splitIntoNaturalSpeechChunks,
} from '../src/utils/browserSpeech.ts';
import {
  clearInMemoryOfflineCacheForTests,
  enqueueLocalMessage,
  getPendingSyncSnapshot,
  markConversationSynced,
  markMessageSynced,
  upsertLocalConversation,
} from '../src/utils/offlineStorage.ts';
import { STARTER_SALES_LIBRARY } from '../src/data/salesLibrary.ts';

function fakeVoice(
  name: string,
  lang: string,
  localService: boolean,
  isDefault = false
): SpeechSynthesisVoice {
  return {
    name,
    lang,
    localService,
    default: isDefault,
    voiceURI: `${name}::${lang}`,
  } as SpeechSynthesisVoice;
}

async function runVerificationSuite() {
  console.log('Running W LORD AI verification suite...');

  // 1 & 3. Two-way contextual conversation without repeating answered questions
  let mem = createInitialConversationMemory();
  const t0 = performance.now();
  const r1 = composeContextualSalesReply(
    'Hi, I need fifty black football jerseys with my company logo.',
    mem,
    STARTER_SALES_LIBRARY
  );
  const latencyMs = performance.now() - t0;
  mem = r1.updatedMemory;
  assert.equal(mem.product, 'football jerseys');
  assert.equal(mem.quantity, '50 pieces');
  assert.equal(mem.color, 'black');
  assert.match(r1.responseEnglish, /50 pieces.*black.*football jerseys/i);
  assert.match(r1.responseEnglish, /team|club|business|brand/i);

  const r2 = composeContextualSalesReply('For my local football club.', mem, STARTER_SALES_LIBRARY);
  mem = r2.updatedMemory;
  assert.equal(mem.orderType, 'team');
  assert.doesNotMatch(r2.responseEnglish, /welcome to w lord market/i);
  assert.match(r2.responseEnglish, /logo|artwork|design/i);

  // 2. Customer asks several questions in one turn + changes quantity mid-conversation
  const r3 = composeContextualSalesReply(
    'Actually make it 75 jerseys instead, how much do they cost, and do you ship to the UK and accept Payoneer?',
    mem,
    STARTER_SALES_LIBRARY
  );
  mem = r3.updatedMemory;
  assert.equal(mem.quantity, '75 jerseys');
  assert.equal(mem.destinationCountry, 'the UK');
  assert.match(r3.responseEnglish, /75 jerseys/i);
  assert.match(r3.responseEnglish, /owner|quote|pricing/i);
  // Ensure zero invented prices or Payoneer emails
  assert.doesNotMatch(r3.responseEnglish, /\$\d+|@/);

  // 4. Paraphrased / repeated intent uses varied phrasing without repeating identical consecutive opener
  const memVar = createInitialConversationMemory();
  const v1 = composeContextualSalesReply('What is your MOQ for hoodies?', memVar, STARTER_SALES_LIBRARY);
  const v2 = composeContextualSalesReply('What is the minimum order quantity?', v1.updatedMemory, STARTER_SALES_LIBRARY);
  assert.notEqual(v1.responseEnglish, v2.responseEnglish);

  // 5. Unsupported product triggers honest factory scope response (never guesses)
  const unsup = composeContextualSalesReply(
    'Do you sell iPhones and cricket bats?',
    createInitialConversationMemory(),
    STARTER_SALES_LIBRARY
  );
  assert.match(unsup.responseEnglish, /sportswear|apparel|owner/i);

  // 6. Natural US female voice selection + offline local voice preference + no-female fallback
  const mixedVoices = [
    fakeVoice('Daniel', 'en-GB', true, true),
    fakeVoice('Google UK English Male', 'en-GB', false),
    fakeVoice('Samantha', 'en-US', true),
    fakeVoice('Microsoft Jenny Online (Natural) - English (United States)', 'en-US', false),
  ];
  const onlineBest = selectNaturalFemaleEnglishVoice(mixedVoices, { preferLocal: false });
  assert.ok(onlineBest?.name.includes('Jenny'), `Expected Jenny online, got ${onlineBest?.name}`);

  const offlineBest = selectNaturalFemaleEnglishVoice(mixedVoices, { preferLocal: true });
  assert.equal(offlineBest?.name, 'Samantha');

  const maleOnlyVoices = [fakeVoice('Daniel', 'en-GB', true, true), fakeVoice('David', 'en-US', true)];
  const analysisMaleOnly = analyzeAvailableVoices(maleOnlyVoices);
  assert.equal(analysisMaleOnly.hasSuitableFemaleVoice, false);
  assert.ok(analysisMaleOnly.recommendedVoice !== null);

  // 7. Natural sentence chunking + echo-bleed vs genuine barge-in differentiation
  const chunks = splitIntoNaturalSpeechChunks(
    'Got it, a team order for 50 black football jerseys. Do you already have a logo file ready?'
  );
  assert.equal(chunks.length, 2);
  assert.equal(
    isLikelyAiEchoTranscript(
      'black football jerseys',
      'Got it, a team order for 50 black football jerseys.'
    ),
    true
  );
  assert.equal(
    isLikelyAiEchoTranscript(
      'Wait change it to eighty white hoodies',
      'Got it, a team order for 50 black football jerseys.'
    ),
    false
  );

  // 8. Offline queue + deduplication on reconnect
  clearInMemoryOfflineCacheForTests();
  await upsertLocalConversation({
    id: 'conv_test_1',
    ownerUid: 'local_pending',
    channel: 'live_voice',
    status: 'live',
    startedAtMs: Date.now(),
    durationSeconds: 12,
    messageCount: 1,
    synced: false,
    updatedAtMs: Date.now(),
  });
  await enqueueLocalMessage({
    id: 'msg_test_1',
    conversationId: 'conv_test_1',
    ownerUid: 'local_pending',
    message: {
      id: 'msg_test_1',
      orderIndex: 0,
      speaker: 'customer',
      englishText: 'Hello',
      urduText: 'سلام',
      sourceMode: 'voice',
      timestampIso: new Date().toISOString(),
    },
    synced: false,
    createdAtMs: Date.now(),
  });
  // Enqueue same ID twice -> must deduplicate
  await enqueueLocalMessage({
    id: 'msg_test_1',
    conversationId: 'conv_test_1',
    ownerUid: 'local_pending',
    message: {
      id: 'msg_test_1',
      orderIndex: 0,
      speaker: 'customer',
      englishText: 'Hello',
      urduText: 'سلام',
      sourceMode: 'voice',
      timestampIso: new Date().toISOString(),
    },
    synced: false,
    createdAtMs: Date.now(),
  });

  let snap = await getPendingSyncSnapshot();
  assert.equal(snap.conversations.length, 1);
  assert.equal(snap.messages.length, 1);

  await markMessageSynced('msg_test_1');
  await markConversationSynced('conv_test_1');
  snap = await getPendingSyncSnapshot();
  assert.equal(snap.pendingCount, 0);

  console.log(`All assertions passed! First-turn composition latency: ${latencyMs.toFixed(2)}ms`);
}

void runVerificationSuite();
