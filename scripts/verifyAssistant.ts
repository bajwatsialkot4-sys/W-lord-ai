import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  composeContextualSalesReply,
  createInitialConversationMemory,
} from '../src/utils/conversationEngine.ts';
import {
  analyzeAvailableVoices,
  checkAndRequestMicrophone,
  isLikelyAiEchoTranscript,
  isLikelyIncompleteSentence,
  pickBestSpeechAlternative,
  selectNaturalFemaleEnglishVoice,
  splitIntoNaturalSpeechChunks,
  stripLeadingAiEcho,
} from '../src/utils/browserSpeech.ts';
import { hydrateKbTuples, type KbCompactTuple, type KbManifest } from '../src/utils/knowledgeLoader.ts';
import { matchCustomerInput, retrieveRelevantLibraryFacts } from '../src/utils/matchingEngine.ts';
import {
  cacheSalesLibraryInBatches,
  clearInMemoryOfflineCacheForTests,
  enqueueLocalMessage,
  getBrowserStorageQuotaEstimate,
  getPendingSyncSnapshot,
  isConversationRemoteCreated,
  loadCachedSalesLibraryOffline,
  markConversationRemoteCreated,
  markConversationSynced,
  markMessageSynced,
  upsertLocalConversation,
} from '../src/utils/offlineStorage.ts';
import { getLibraryArchitectureMeta, STARTER_SALES_LIBRARY } from '../src/data/salesLibrary.ts';
import { BUSINESS_FACTS, SHARED_RESPONSE_TEMPLATES } from '../src/data/knowledgeTemplates.ts';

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

async function load50kLibraryFromDisk() {
  const kbDir = path.resolve(process.cwd(), 'public', 'kb');
  const manifestRaw = await fs.readFile(path.join(kbDir, 'kb-manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestRaw) as KbManifest;
  const batches: KbCompactTuple[][] = [];
  for (const ch of manifest.chunks) {
    const chunkRaw = await fs.readFile(path.join(kbDir, ch.file), 'utf8');
    batches.push(JSON.parse(chunkRaw) as KbCompactTuple[]);
  }
  const fullLibrary = hydrateKbTuples(manifest, batches);
  return { manifest, fullLibrary };
}

async function runMicrophoneAndAsrTests() {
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
    // Test 1: Microphone granted + constraint & getSettings verification + clean track stop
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
        getSupportedConstraints: () => ({
          autoGainControl: true,
          noiseSuppression: true,
          echoCancellation: true,
        }),
        enumerateDevices: async () => [
          { kind: 'audioinput', deviceId: 'mic-1', label: 'Android Headset Mic' },
        ],
        getUserMedia: async () => ({
          getAudioTracks: () => [
            {
              label: 'Android Headset Mic',
              muted: false,
              enabled: true,
              getSettings: () => ({
                autoGainControl: true,
                noiseSuppression: true,
                echoCancellation: true,
                sampleRate: 48000,
                channelCount: 1,
              }),
              stop: () => {
                trackStopped = true;
              },
            },
          ],
          getTracks: () => [
            {
              stop: () => {
                trackStopped = true;
              },
            },
          ],
        }),
      },
    });
    const grantedRes = await checkAndRequestMicrophone();
    assert.equal(grantedRes.ok, true);
    assert.equal(grantedRes.status, 'granted');
    assert.equal(grantedRes.deviceLabel, 'Android Headset Mic');
    assert.equal(grantedRes.supportedConstraints.autoGainControl, true);
    assert.equal(grantedRes.appliedSettings.autoGainControl, true);
    assert.equal(grantedRes.appliedSettings.noiseSuppression, true);
    assert.equal(grantedRes.appliedSettings.echoCancellation, true);
    assert.equal(trackStopped, true, 'Probe MediaStream must stop tracks before SpeechRecognition starts');

    // Test 2: Hardware-muted microphone detection
    let mutedTrackStopped = false;
    setMockNav({
      permissions: {
        query: async () => ({ state: 'granted' }),
      },
      mediaDevices: {
        getSupportedConstraints: () => ({ autoGainControl: true }),
        enumerateDevices: async () => [
          { kind: 'audioinput', deviceId: 'mic-1', label: 'Muted Built-in Mic' },
        ],
        getUserMedia: async () => ({
          getAudioTracks: () => [
            {
              label: 'Muted Built-in Mic',
              muted: true,
              enabled: true,
              getSettings: () => ({}),
              stop: () => {
                mutedTrackStopped = true;
              },
            },
          ],
          getTracks: () => [
            {
              stop: () => {
                mutedTrackStopped = true;
              },
            },
          ],
        }),
      },
    });
    const mutedRes = await checkAndRequestMicrophone();
    assert.equal(mutedRes.ok, false);
    assert.equal(mutedRes.status, 'muted');
    assert.equal(mutedRes.isMuted, true);
    assert.equal(mutedTrackStopped, true);

    // Test 3: Microphone permission denied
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

    // Test 4: Microphone unavailable (zero audioinput devices)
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

  // Test 5: 3-alternative ASR ranking recovers domain terms on quiet/accented speech
  const pickedAlt1 = pickBestSpeechAlternative({
    length: 3,
    0: { transcript: 'Can you make who dies and accept pay near?', confidence: 0.72 },
    1: { transcript: 'Can you make hoodies and accept Payoneer?', confidence: 0.69 },
    2: { transcript: 'Can you make who dyes and accept pay ear?', confidence: 0.61 },
  });
  assert.equal(pickedAlt1.transcript, 'Can you make hoodies and accept Payoneer?');

  const pickedAlt2 = pickBestSpeechAlternative({
    length: 2,
    0: { transcript: 'Are you shipping tea shirt from seal coat?', confidence: 0.7 },
    1: { transcript: 'Are you shipping t-shirt from Sialkot?', confidence: 0.68 },
  });
  assert.equal(pickedAlt2.transcript, 'Are you shipping t-shirt from Sialkot?');
}

async function runVerificationSuite() {
  console.log('Running W LORD AI 50,000-entry master verification suite...');

  const { manifest, fullLibrary } = await load50kLibraryFromDisk();

  // Verify exact 50,000 entries + starter library preservation
  assert.equal(STARTER_SALES_LIBRARY.length, 105, 'Starter library must preserve all 105 entries');
  assert.equal(fullLibrary.length, 50000, `Expected exactly 50000 total entries, got ${fullLibrary.length}`);
  assert.equal(manifest.totalEntries, 50000);

  const meta = getLibraryArchitectureMeta(fullLibrary);
  assert.equal(meta.targetCapacity, 50000);
  assert.equal(meta.loadedStarterEntries, 50000);

  // Verify WL-0001..WL-50000 contiguous IDs, zero duplicates, valid English/Urdu copy
  const seenIds = new Set<string>();
  const seenPrimary = new Set<string>();
  for (let i = 0; i < fullLibrary.length; i++) {
    const e = fullLibrary[i];
    const expectedId = `WL-${String(i + 1).padStart(4, '0')}`;
    assert.equal(e.id, expectedId, `Expected ID ${expectedId}, got ${e.id}`);
    assert.equal(seenIds.has(e.id), false, `Duplicate entry ID: ${e.id}`);
    seenIds.add(e.id);
    const primaryNorm = e.customerEnglish.toLowerCase().trim();
    assert.equal(seenPrimary.has(primaryNorm), false, `Duplicate primary question: ${e.customerEnglish}`);
    seenPrimary.add(primaryNorm);
    assert.ok(e.approvedResponseEnglish.trim().length > 10, `Short English reply on ${e.id}`);
    assert.ok(e.responseUrdu.trim().length > 5, `Empty Urdu reply on ${e.id}`);
  }

  assert.ok(Object.keys(BUSINESS_FACTS).length >= 6);
  assert.ok(Object.keys(SHARED_RESPONSE_TEMPLATES).length >= 50);

  await runMicrophoneAndAsrTests();

  // Measure cold 50k index build time on first match
  const idxStart = performance.now();
  const coldCheck = matchCustomerInput('How much for 50 hoodies shipped to the UK?', fullLibrary);
  const indexBuildMs = performance.now() - idxStart;
  assert.equal(coldCheck.matched, true);
  assert.match(coldCheck.responseEnglish, /price|pricing|quote|hoodie|owner/i);
  const ctxColdCheck = composeContextualSalesReply(
    'How much for 50 hoodies shipped to the UK?',
    createInitialConversationMemory(),
    fullLibrary
  );
  assert.match(ctxColdCheck.responseEnglish, /hoodie/i);

  // Verify broad coverage across all product, region, decoration, support, and edge-case categories against full 50k KB
  const categoryProbes: Array<{ query: string; expectedRegex: RegExp; forbiddenRegex?: RegExp }> = [
    {
      query: "Can y'all hook us up with custom collared polo shirts?",
      expectedRegex: /polo/i,
      forbiddenRegex: /\$\d+|minimum.*50\b/i,
    },
    {
      query: 'Do you make heavy crewneck sweatshirts without a hood?',
      expectedRegex: /sweatshirt|crewneck|fleece/i,
    },
    {
      query: 'Can we order embroidered baseball caps with our jerseys?',
      expectedRegex: /caps?|hats?|beanies?|accessories/i,
    },
    {
      query: 'Do you customize leather biker jackets with logo embossing?',
      expectedRegex: /leather/i,
    },
    {
      query: 'Alright mate, can you sort out custom trackies and footy kits to Leeds in England?',
      expectedRegex: /tracksuit|football|uk|owner/i,
    },
    {
      query: 'We are based in Toronto Ontario Canada and need hockey jerseys',
      expectedRegex: /canada|custom|owner|shipping|hockey/i,
    },
    {
      query: 'Do you export sportswear to Germany, France, Netherlands, and Spain?',
      expectedRegex: /europe|custom|owner|shipping/i,
    },
    {
      query: 'Can you do edge-to-edge full sublimation on polyester jerseys?',
      expectedRegex: /sublimation/i,
    },
    {
      query: 'Can you embroider our club crest with 3D puff embroidery?',
      expectedRegex: /embroidery|crest|3d/i,
    },
    {
      query: 'Do you use water-based screen printing ink on tees?',
      expectedRegex: /print|ink|screen|t-shirt|logo/i,
      forbiddenRegex: /leather\s+jacket/i,
    },
    {
      query: 'Walk me through your manufacturing process from start to finish',
      expectedRegex: /process|artwork|sample|sewing|owner/i,
    },
    {
      query: 'How do you control fabric quality, pilling, and shrinkage?',
      expectedRegex: /fabric|inspection|quality|owner/i,
    },
    {
      query: 'My budget is tight—can we negotiate a lower target price?',
      expectedRegex: /owner|price|quote|fabric|budget/i,
      forbiddenRegex: /\$\d+/,
    },
    {
      query: 'Do you offer volume discounts on repeat orders?',
      expectedRegex: /owner|discount|quantity|volume/i,
      forbiddenRegex: /\d+%/,
    },
    {
      query: 'Where is my order tracking update right now?',
      expectedRegex: /order|tracking|update|owner|team/i,
    },
    {
      query: 'My delivery is overdue and only two cartons showed up',
      expectedRegex: /tracking|order|team|delivery|delay/i,
    },
    {
      query: 'Some hoodies arrived with crooked printing and loose stitching',
      expectedRegex: /photo|order|defect|team|issue/i,
    },
    {
      query: 'Can I return defective shirts or exchange wrong sizes?',
      expectedRegex: /owner|team|issue|order|return|replacement/i,
    },
    {
      query: 'Can we talk on WhatsApp so I can send my logo photos?',
      expectedRegex: /whatsapp|contact|owner|logo/i,
    },
    {
      query: 'I saw your custom hoodies on Instagram and TikTok—how do I order?',
      expectedRegex: /instagram|social|w lord market|product|owner/i,
    },
    {
      query: 'How do I know I will not get scammed sending money to Pakistan?',
      expectedRegex: /sialkot|sample|video|payoneer|owner/i,
      forbiddenRegex: /@|100% guarantee delivery by friday/i,
    },
    {
      query: 'Interested, how much?',
      expectedRegex: /product|quantity|owner|quote|w lord market/i,
      forbiddenRegex: /\$\d+/,
    },
    // Hoodie pricing variations (never confuse or fabricate)
    {
      query: 'How much is a hoodie?',
      expectedRegex: /hoodie|price|quote|owner|quantity/i,
      forbiddenRegex: /\$\d+/,
    },
    {
      query: "What's the price of hoodies?",
      expectedRegex: /hoodie|price|quote|owner|quantity/i,
      forbiddenRegex: /\$\d+/,
    },
    {
      query: 'How much do you charge for hoodies?',
      expectedRegex: /hoodie|price|quote|owner|quantity/i,
      forbiddenRegex: /\$\d+/,
    },
    // New dedicated support & emotion handlers
    {
      query: "I'm ready to place my order now, how do we start?",
      expectedRegex: /product|quantity|logo|owner|order|quote/i,
      forbiddenRegex: /\$\d+/,
    },
    {
      query: 'Can I change my size breakdown and add 15 more hoodies before cutting?',
      expectedRegex: /change|size|quantity|order|owner|production/i,
    },
    {
      query: "Why hasn't anyone replied yet? I've been waiting hours!",
      expectedRegex: /sorry|apologize|wait|delay|help|order|owner/i,
    },
    {
      query: "I'm totally confused about sizes, fabrics, and how to order — guide me step by step",
      expectedRegex: /simple|step|product|quantity|help|owner/i,
    },
    {
      query: "This is ridiculous, I'm frustrated and nobody gave me a straight answer!",
      expectedRegex: /sorry|frustr|understand|help|clear|owner/i,
    },
  ];

  for (const probe of categoryProbes) {
    const res = composeContextualSalesReply(
      probe.query,
      createInitialConversationMemory(),
      fullLibrary
    );
    assert.match(
      res.responseEnglish,
      probe.expectedRegex,
      `Query "${probe.query}" returned unexpected reply: "${res.responseEnglish}"`
    );
    if (probe.forbiddenRegex) {
      assert.doesNotMatch(
        res.responseEnglish,
        probe.forbiddenRegex,
        `Query "${probe.query}" violated constraint: "${res.responseEnglish}"`
      );
    }
    assert.ok(res.responseUrdu.trim().length > 5, `Empty Urdu response for "${probe.query}"`);
  }

  // Simulate a 30-turn continuous conversation against 50,000 entries including pronoun follow-ups & context retention
  let mem = createInitialConversationMemory();
  const turns = [
    'Hi there',
    'I need fifty black football jerseys with my club logo',
    'How much does it cost?',
    'What fabric is best for that one?',
    'For my local football club in Manchester UK',
    'Actually make it 75 jerseys instead and add 20 custom hoodies',
    'What fabric do you use for hoodies?',
    'Can you do embroidery on the chest?',
    'Do you also make matching baseball caps?',
    'Do you offer samples before bulk production?',
    'How much will 75 jerseys and 20 hoodies cost?',
    'Any bulk discount if we reorder every season?',
    'Do you accept Payoneer payment?',
    'Can you share your WhatsApp so I can send the crest?',
    'What is your production process after logo approval?',
    'How do I check order tracking once shipped?',
    'What happens if a carton arrives with loose stitching?',
    'Do you ship those to Toronto Canada too for our partner academy?',
    'Wait can I change the size breakdown before production starts?',
    'I am a bit confused about sizing charts, can you guide me simply?',
    'Why is the shipping quote taking long? Please help me right away',
    'Sorry I got frustrated earlier, ready to move forward now',
    'Do you make custom leather jackets too?',
    'What about cotton T-shirts for summer training?',
    'Can you do custom neck labels and woven tags?',
    'What packaging options do you offer for retail?',
    'Are you ISO 9001 certified?',
    'Are you an AI assistant?',
    'My name is Alex Morgan and my email is alex@club.uk',
    'Thanks, goodbye for now',
  ];

  const t0 = performance.now();
  for (let i = 0; i < turns.length; i++) {
    const out = composeContextualSalesReply(turns[i], mem, fullLibrary);
    mem = out.updatedMemory;
    if (i > 0) {
      assert.doesNotMatch(
        out.responseEnglish,
        /^hello.*welcome to w lord market/i,
        `Repeated welcome greeting on turn ${i + 1}`
      );
    }
    assert.doesNotMatch(
      out.responseEnglish,
      /\$\d+|@gmail|@payoneer/i,
      `Fabricated price or Payoneer email leaked on turn ${i + 1}: "${out.responseEnglish}"`
    );
    // Verify context follow-up on turn 3/4 retained football jerseys
    if (i === 2) {
      assert.match(out.responseEnglish, /football jersey|price|quote|owner/i);
    }
  }
  const avgTurnLatencyMs = (performance.now() - t0) / turns.length;

  assert.equal(mem.quantity, '75 jerseys');
  assert.equal(mem.destinationCountry, 'Canada');
  assert.equal(mem.customerName, 'Alex Morgan');
  assert.equal(mem.customerContact, 'alex@club.uk');

  // Direct ASR mishearing resilience test against 50k KB
  const asrPay = matchCustomerInput('Do you accept pay near for payment?', fullLibrary);
  assert.equal(asrPay.matched, true);
  assert.match(asrPay.responseEnglish, /payoneer/i);

  const asrHoodie = matchCustomerInput('Can you make custom who dies and tea shirts?', fullLibrary);
  assert.equal(asrHoodie.matched, true);
  assert.match(asrHoodie.responseEnglish, /hoodies/i);

  const multiFacts = retrieveRelevantLibraryFacts(
    'Can you do sublimation printing on hoodies and ship to Canada?',
    fullLibrary
  );
  assert.ok(multiFacts.length >= 1);

  // Unknown item triggers honest fallback (never invents)
  const unknownMatch = matchCustomerInput('Can you repair my car engine tomorrow?', fullLibrary);
  assert.equal(unknownMatch.matched, false);
  assert.equal(unknownMatch.isFallback, true);

  const nonApparelMatch = matchCustomerInput('Do you manufacture wooden cricket bats?', fullLibrary);
  assert.equal(nonApparelMatch.matched, false);
  assert.equal(nonApparelMatch.isFallback, true);

  // Android Chrome & Desktop Female Voice Selection & Fallback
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

  // Natural chunking + echo bleed filtering + leading echo stripping + pause completeness check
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
  assert.equal(
    stripLeadingAiEcho(
      'logo file ready actually we need fifty red hoodies',
      'Do you already have a logo file ready?'
    ),
    'actually we need fifty red hoodies'
  );
  assert.equal(isLikelyIncompleteSentence('I need fifty'), true);
  assert.equal(isLikelyIncompleteSentence('Can you ship to'), true);
  assert.equal(isLikelyIncompleteSentence('How much are custom hoodies?'), false);

  // Batch IndexedDB cache + queue deduplication + storage quota check
  clearInMemoryOfflineCacheForTests();
  const cacheStats = await cacheSalesLibraryInBatches(STARTER_SALES_LIBRARY, 40);
  assert.equal(cacheStats.cached, true);
  assert.equal(cacheStats.entryCount, STARTER_SALES_LIBRARY.length);
  const loadedLib = await loadCachedSalesLibraryOffline();
  assert.equal(loadedLib?.length, STARTER_SALES_LIBRARY.length);

  const quotaEst = await getBrowserStorageQuotaEstimate();
  assert.equal(typeof quotaEst.supported, 'boolean');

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

  await markMessageSynced('msg_test_1');
  await markConversationSynced('conv_test_1');
  snap = await getPendingSyncSnapshot();
  assert.equal(snap.pendingCount, 0);

  // Measure real 50,000-entry warm matching speed across 100 diverse queries
  const sampleQueries = [
    'How much for 50 custom hoodies shipped to the UK?',
    'Do you accept Payoneer for bulk orders?',
    'Can I order 100 sublimated football jerseys with crest embroidery?',
    'What is the price of polo shirts?',
    'Can we change our order quantity before cutting starts?',
  ];
  const warmStart = performance.now();
  for (let i = 0; i < 100; i++) {
    matchCustomerInput(sampleQueries[i % sampleQueries.length], fullLibrary);
  }
  const warmAvgMs = (performance.now() - warmStart) / 100;
  assert.ok(warmAvgMs < 25, `Warm 50k matching too slow: ${warmAvgMs.toFixed(3)}ms`);

  const kbRawBytes = manifest.chunks.reduce((acc, c) => acc + c.bytes, 0);
  const heapUsedMb = (process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(1);

  console.log(
    `All assertions passed! 50k Entries: ${fullLibrary.length}, Phrasings: ${meta.totalAlternativePhrases}, Categories: ${meta.categoriesCount}, Chunk Payload: ${(kbRawBytes / (1024 * 1024)).toFixed(2)} MB (${manifest.chunks.length} chunks), 50k Index Build: ${indexBuildMs.toFixed(1)}ms, Avg 30-turn reply: ${avgTurnLatencyMs.toFixed(2)}ms, Warm 50k match: ${warmAvgMs.toFixed(3)}ms, Heap: ${heapUsedMb} MB`
  );
}

void runVerificationSuite();
