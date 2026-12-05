import assert from 'node:assert/strict';
import {
  composeContextualSalesReply,
  createInitialConversationMemory,
} from '../src/utils/conversationEngine.ts';
import {
  analyzeAvailableVoices,
  checkAndRequestMicrophone,
  isLikelyAiEchoTranscript,
  selectNaturalFemaleEnglishVoice,
  splitIntoNaturalSpeechChunks,
} from '../src/utils/browserSpeech.ts';
import { matchCustomerInput, retrieveRelevantLibraryFacts } from '../src/utils/matchingEngine.ts';
import {
  cacheSalesLibraryOffline,
  clearInMemoryOfflineCacheForTests,
  enqueueLocalMessage,
  getPendingSyncSnapshot,
  isConversationRemoteCreated,
  loadCachedSalesLibraryOffline,
  markConversationRemoteCreated,
  markConversationSynced,
  markMessageSynced,
  upsertLocalConversation,
} from '../src/utils/offlineStorage.ts';
import { getLibraryArchitectureMeta, STARTER_SALES_LIBRARY } from '../src/data/salesLibrary.ts';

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

async function runMicrophonePreflightTests() {
  const g = globalThis as unknown as {
    window?: Record<string, unknown>;
  };
  const origWindow = g.window;
  const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  const setMockNav = (val: Record<string, unknown>) => {
    Object.defineProperty(globalThis, 'navigator', {
      value: val,
      configurable: true,
      writable: true,
    });
  };

  try {
    // Test 1: Microphone permission granted (verifies tracks are immediately stopped so SpeechRecognition has uncontested hardware)
    let trackStopped = false;
    g.window = {
      isSecureContext: true,
      location: { hostname: 'w-lord-ai.netlify.app' },
    };
    setMockNav({
      permissions: {
        query: async () => ({ state: 'granted' }),
      },
      mediaDevices: {
        enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'mic-1', label: 'Built-in Mic' }],
        getUserMedia: async () => ({
          getAudioTracks: () => [{ stop: () => { trackStopped = true; } }],
          getTracks: () => [{ stop: () => { trackStopped = true; } }],
        }),
      },
    });
    const grantedRes = await checkAndRequestMicrophone();
    assert.equal(grantedRes.ok, true);
    assert.equal(grantedRes.status, 'granted');
    assert.equal(trackStopped, true, 'Probe MediaStream must stop tracks before SpeechRecognition starts');

    // Test 2: Microphone permission denied
    setMockNav({
      permissions: {
        query: async () => ({ state: 'denied' }),
      },
      mediaDevices: {
        enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'mic-1', label: '' }],
        getUserMedia: async () => {
          const err = new Error('Permission denied');
          err.name = 'NotAllowedError';
          throw err;
        },
      },
    });
    const deniedRes = await checkAndRequestMicrophone();
    assert.equal(deniedRes.ok, false);
    assert.equal(deniedRes.status, 'denied');
    assert.match(deniedRes.message, /permission|blocked|text chat/i);

    // Test 3: Microphone unavailable (zero audioinput devices)
    setMockNav({
      mediaDevices: {
        enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'cam-1', label: '' }],
        getUserMedia: async () => {
          const err = new Error('Requested device not found');
          err.name = 'NotFoundError';
          throw err;
        },
      },
    });
    const unavailRes = await checkAndRequestMicrophone();
    assert.equal(unavailRes.ok, false);
    assert.equal(unavailRes.status, 'unavailable');
    assert.match(unavailRes.message, /no microphone|text chat/i);
  } finally {
    g.window = origWindow;
    if (origNavDesc) {
      Object.defineProperty(globalThis, 'navigator', origNavDesc);
    }
  }
}

async function runVerificationSuite() {
  console.log('Running W LORD AI verification suite...');

  // Verify all 41 original starter IDs are strictly preserved plus curated regional expansion
  const meta = getLibraryArchitectureMeta();
  assert.ok(meta.loadedStarterEntries >= 75, `Expected >=75 entries, got ${meta.loadedStarterEntries}`);
  for (let i = 1; i <= 41; i++) {
    const id = `WL-${String(i).padStart(4, '0')}`;
    assert.ok(
      STARTER_SALES_LIBRARY.some((e) => e.id === id),
      `Missing preserved original starter ID ${id}`
    );
  }

  // Verify no duplicate IDs or empty responses
  const seenIds = new Set<string>();
  for (const e of STARTER_SALES_LIBRARY) {
    assert.equal(seenIds.has(e.id), false, `Duplicate entry ID: ${e.id}`);
    seenIds.add(e.id);
    assert.ok(e.approvedResponseEnglish.trim().length > 10);
    assert.ok(e.responseUrdu.trim().length > 5);
  }

  // Tests 1-3: Microphone permission granted / denied / unavailable
  await runMicrophonePreflightTests();

  // Tests 4-6 & 8: Short sentence, long multi-intent sentence, contextual memory without repeating questions
  let mem = createInitialConversationMemory();
  const shortGreet = composeContextualSalesReply('Hi', mem, STARTER_SALES_LIBRARY);
  mem = shortGreet.updatedMemory;
  assert.match(shortGreet.responseEnglish, /welcome|help|hello|w lord market/i);

  const t0 = performance.now();
  const r1 = composeContextualSalesReply(
    'Hi, I need fifty black football jerseys with my company logo.',
    mem,
    STARTER_SALES_LIBRARY
  );
  const firstMatchLatencyMs = performance.now() - t0;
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

  // Long multi-part sentence + quantity update + regional shipping + payment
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
  assert.match(r3.responseEnglish, /payoneer/i);
  assert.doesNotMatch(r3.responseEnglish, /\$\d+|@/);

  // ASR speech recognition error resilience ("pay near", "who dies")
  const asrPay = matchCustomerInput('Do you accept pay near for payment?', STARTER_SALES_LIBRARY);
  assert.equal(asrPay.matched, true);
  assert.match(asrPay.responseEnglish, /payoneer/i);

  const asrHoodie = matchCustomerInput('Can you make custom who dies and tea shirts?', STARTER_SALES_LIBRARY);
  assert.equal(asrHoodie.matched, true);
  assert.match(asrHoodie.responseEnglish, /hoodies/i);

  // Regional US/UK/Canada/Europe coverage & multi-fact retrieval
  const euReply = matchCustomerInput(
    'Do you export sportswear to Germany, France, Netherlands, and Spain?',
    STARTER_SALES_LIBRARY
  );
  assert.equal(euReply.matched, true);
  assert.ok(euReply.confidence >= 80);

  const multiFacts = retrieveRelevantLibraryFacts(
    'Can you do sublimation printing on hoodies and ship to Canada?',
    STARTER_SALES_LIBRARY
  );
  assert.ok(multiFacts.length >= 1);

  // Honest AI disclosure only when directly asked
  const aiIdentity = composeContextualSalesReply(
    'Are you a real human or an AI?',
    createInitialConversationMemory(),
    STARTER_SALES_LIBRARY
  );
  assert.match(aiIdentity.responseEnglish, /\bAI\b/i);
  assert.doesNotMatch(r1.responseEnglish, /\bAI\b|\brobot\b/i);

  // Varied phrasing on repeated intent
  const memVar = createInitialConversationMemory();
  const v1 = composeContextualSalesReply('What is your MOQ for hoodies?', memVar, STARTER_SALES_LIBRARY);
  const v2 = composeContextualSalesReply(
    'What is the minimum order quantity?',
    v1.updatedMemory,
    STARTER_SALES_LIBRARY
  );
  assert.notEqual(v1.responseEnglish, v2.responseEnglish);

  // Test 9: Unknown / unsupported item triggers honest fallback (never guesses)
  const unsup = composeContextualSalesReply(
    'Do you sell iPhones and cricket bats?',
    createInitialConversationMemory(),
    STARTER_SALES_LIBRARY
  );
  assert.match(unsup.responseEnglish, /sportswear|apparel|owner/i);
  const unknownMatch = matchCustomerInput(
    'Can you repair my car engine tomorrow?',
    STARTER_SALES_LIBRARY
  );
  assert.equal(unknownMatch.matched, false);
  assert.equal(unknownMatch.isFallback, true);

  // Tests 14 & 15: Android Chrome + Desktop Female Voice Selection & Fallback
  const androidChromeVoices = [
    fakeVoice('English United States', 'en-US', true, true),
    fakeVoice('Google US English', 'en-US', false),
    fakeVoice('Google UK English Female', 'en-GB', false),
    fakeVoice('Google UK English Male', 'en-GB', false),
  ];
  const androidOnlineBest = selectNaturalFemaleEnglishVoice(androidChromeVoices, { preferLocal: false });
  assert.equal(androidOnlineBest?.name, 'Google US English');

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

  // Test 7: Natural sentence chunking + echo-bleed vs genuine barge-in differentiation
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

  // Tests 10-13: Offline library caching + load + queue deduplication + remoteCreated preservation
  clearInMemoryOfflineCacheForTests();
  const cacheStats = await cacheSalesLibraryOffline(STARTER_SALES_LIBRARY);
  assert.equal(cacheStats.cached, true);
  assert.equal(cacheStats.entryCount, STARTER_SALES_LIBRARY.length);
  const loadedLib = await loadCachedSalesLibraryOffline();
  assert.equal(loadedLib?.length, STARTER_SALES_LIBRARY.length);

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
  assert.equal(await isConversationRemoteCreated('conv_test_1'), false);

  await markConversationRemoteCreated('conv_test_1');
  assert.equal(await isConversationRemoteCreated('conv_test_1'), true);

  await upsertLocalConversation({
    id: 'conv_test_1',
    ownerUid: 'local_pending',
    channel: 'live_voice',
    status: 'live',
    startedAtMs: Date.now(),
    durationSeconds: 18,
    messageCount: 2,
    synced: false,
    updatedAtMs: Date.now(),
  });
  snap = await getPendingSyncSnapshot();
  assert.equal(snap.conversations[0]?.remoteCreated, true);

  await markMessageSynced('msg_test_1');
  await markConversationSynced('conv_test_1');
  snap = await getPendingSyncSnapshot();
  assert.equal(snap.pendingCount, 0);
  assert.equal(await isConversationRemoteCreated('conv_test_1'), true);

  // Benchmark warm query latency + library byte footprint for 50,000-entry feasibility assessment
  const warmStart = performance.now();
  for (let i = 0; i < 100; i++) {
    matchCustomerInput('How much for 50 custom hoodies shipped to the UK?', STARTER_SALES_LIBRARY);
  }
  const warmAvgMs = (performance.now() - warmStart) / 100;
  const avgBytesPerEntry = Math.round(cacheStats.sizeBytes / cacheStats.entryCount);
  const projected50kMB = ((avgBytesPerEntry * 50000) / (1024 * 1024)).toFixed(1);

  console.log(
    `All assertions passed! Entries: ${cacheStats.entryCount} (${(cacheStats.sizeBytes / 1024).toFixed(1)} KB JSON, ~${avgBytesPerEntry} B/entry, projected 50k raw JSON: ~${projected50kMB} MB), cold match: ${firstMatchLatencyMs.toFixed(2)}ms, warm avg match: ${warmAvgMs.toFixed(3)}ms`
  );
}

void runVerificationSuite();
