import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  composeContextualSalesReply,
  createInitialConversationMemory,
} from '../src/brain/conversationalBrain.ts';
import {
  computeAdaptiveEndpointDelayMs,
  VoiceTurnManager,
} from '../src/voice/turnManager.ts';
import {
  buildRollingHandoffSummary,
  SessionContinuityManager,
} from '../src/voice/sessionContinuity.ts';
import {
  BrowserFemaleVoiceProvider,
  CustomClonedVoiceProvider,
} from '../src/voice/voiceIdentity.ts';
import {
  classifySpeakingPace,
  evaluateVadSpeechEnergy,
} from '../src/audio/voiceAudioController.ts';
import {
  analyzeAvailableVoices,
  checkAndRequestMicrophone,
  isIOSDevice,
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
  composePersonalLocalReply,
  createInitialPersonalMemory,
  detectOwnerLanguage,
} from '../src/brain/personalBrain.ts';
import {
  cacheSalesLibraryInBatches,
  clearInMemoryOfflineCacheForTests,
  deletePersonalConversationLocal,
  enqueueLocalMessage,
  enqueuePersonalMessageLocal,
  getBrowserStorageQuotaEstimate,
  getPendingPersonalSyncSnapshot,
  getPendingSyncSnapshot,
  isConversationRemoteCreated,
  listPersonalConversationsLocal,
  listPersonalMessagesLocal,
  loadCachedSalesLibraryOffline,
  loadSessionCheckpoint,
  markConversationRemoteCreated,
  markConversationSynced,
  markMessageSynced,
  markPersonalConversationSynced,
  markPersonalMessageSynced,
  saveSessionCheckpoint,
  upsertLocalConversation,
  upsertPersonalConversationLocal,
} from '../src/utils/offlineStorage.ts';
import { getLibraryArchitectureMeta, STARTER_SALES_LIBRARY } from '../src/data/salesLibrary.ts';
import { BUSINESS_FACTS, SHARED_RESPONSE_TEMPLATES } from '../src/data/knowledgeTemplates.ts';
import type { LiveMessage } from '../src/types.ts';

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

  // --- REBUILT LIVE BRAIN, FULL-DUPLEX TURN MANAGER & VOICE IDENTITY VERIFICATION ---

  // 1. Adaptive endpointing delays
  const fastQuestionDelay = computeAdaptiveEndpointDelayMs({
    bufferedText: 'How much are custom hoodies?',
    baseSilenceWindowMs: 1000,
    sensitivity: 'normal',
  });
  assert.ok(fastQuestionDelay <= 550, `Expected fast endpointing <=550ms, got ${fastQuestionDelay}`);

  const incompleteDelay = computeAdaptiveEndpointDelayMs({
    bufferedText: 'I want fifty',
    baseSilenceWindowMs: 1000,
    sensitivity: 'normal',
  });
  assert.ok(incompleteDelay >= 1400, `Expected incomplete wait >=1400ms, got ${incompleteDelay}`);

  // 2. Full-duplex TurnManager Overlap Case 1 (barge-in AFTER AI started speaking) & Case 2 (customer ALREADY speaking BEFORE AI playback begins)
  const cancelReasons: string[] = [];
  const committedTurns: string[] = [];
  const turnMgr = new VoiceTurnManager({
    onCancelAiPlayback: (reason) => cancelReasons.push(reason),
    onCommitUserTurn: (txt) => {
      committedTurns.push(txt);
    },
  });
  turnMgr.setConfig({ strictEchoGuard: false, sensitivity: 'normal', baseSilenceWindowMs: 1000 });
  turnMgr.startCall();

  // Case 1: AI is speaking -> customer interrupts -> cancels playback immediately, strips AI bleed, discards old generation, never resumes
  const gen1 = turnMgr.issueResponseGeneration();
  const play1 = turnMgr.requestStartAiPlayback(
    'Do you already have a logo file ready for your custom jerseys?',
    gen1,
    1000
  );
  assert.equal(play1.allowed, true);
  assert.equal(turnMgr.getPhase(), 'ai_speaking');

  // Self-echo alone is ignored (no false interruption)
  const echoEval = turnMgr.handleRecognitionTranscript({
    finalChunks: [],
    interimChunk: 'file ready for your custom jerseys',
    nowMs: 1200,
  });
  assert.equal(echoEval.shouldInterrupt, false);
  assert.equal(turnMgr.getPhase(), 'ai_speaking');

  // Genuine customer speech interrupts immediately and strips trailing bleed words
  const bargeEval = turnMgr.handleRecognitionTranscript({
    finalChunks: ['file ready wait actually make it red hoodies'],
    interimChunk: '',
    nowMs: 1600,
  });
  assert.equal(bargeEval.shouldInterrupt, true);
  assert.equal(bargeEval.cleanedTranscript, 'wait actually make it red hoodies');
  assert.equal(cancelReasons[cancelReasons.length - 1], 'case1_barge_in');
  assert.notEqual(turnMgr.getActiveGeneration(), gen1, 'Old AI generation must stay invalidated');

  turnMgr.flushNow();
  assert.equal(committedTurns[0], 'wait actually make it red hoodies');

  // Case 2a: Customer speaks WHILE phase is 'thinking' -> VAD onset immediately supersedes generation and yields floor
  turnMgr.handleRecognitionTranscript({
    finalChunks: ['How much are custom caps?'],
    interimChunk: '',
    nowMs: 2400,
  });
  turnMgr.flushNow(); // Phase is now 'thinking'
  const gen2a = turnMgr.issueResponseGeneration();
  turnMgr.handleVadSpeechStart(2500);
  const play2aBlocked = turnMgr.requestStartAiPlayback(
    'Got it, we manufacture caps right here in Sialkot.',
    gen2a,
    2550
  );
  assert.equal(play2aBlocked.allowed, false);
  assert.equal(play2aBlocked.reason, 'superseded_generation');
  assert.equal(cancelReasons[cancelReasons.length - 1], 'case2_pre_speech_yield');
  assert.equal(turnMgr.getPhase(), 'user_speaking');

  // Case 2b: Customer is ALREADY speaking when playback check fires on current token -> 'blocked_user_already_speaking'
  const gen2b = turnMgr.issueResponseGeneration();
  const play2bBlocked = turnMgr.requestStartAiPlayback(
    'Got it, we manufacture red hoodies right here in Sialkot.',
    gen2b,
    2580
  );
  assert.equal(play2bBlocked.allowed, false);
  assert.equal(play2bBlocked.reason, 'blocked_user_already_speaking');
  assert.equal(cancelReasons[cancelReasons.length - 1], 'case2_pre_speech_yield');
  assert.equal(turnMgr.getPhase(), 'user_speaking');
  turnMgr.endCall();

  // 3. VAD energy threshold evaluation
  assert.equal(evaluateVadSpeechEnergy({ dbfs: -52, noiseFloorDbfs: -62, sensitivity: 'quiet' }), true);
  assert.equal(evaluateVadSpeechEnergy({ dbfs: -52, noiseFloorDbfs: -62, sensitivity: 'noisy' }), false);
  assert.equal(evaluateVadSpeechEnergy({ dbfs: -78, noiseFloorDbfs: -79, sensitivity: 'quiet' }), false);

  // 4. Voice Identity Layer strict honesty verification
  const browserVoice = new BrowserFemaleVoiceProvider().getProfile();
  assert.equal(browserVoice.isClonedOwnerVoice, false);
  assert.equal(browserVoice.ready, true);

  const customSlotUnconfigured = new CustomClonedVoiceProvider();
  assert.equal(customSlotUnconfigured.getProfile().ready, false);
  assert.equal(customSlotUnconfigured.isSupported(), false);
  assert.equal(
    customSlotUnconfigured.speak({ text: 'Hello' }),
    false,
    'Unconfigured cloned voice slot must never fake speaking or claim active'
  );

  // 5. Conversational brain upgrades: multi-item cart, short contextual answers, hold/wait, repeat, & extended phonetic ASR
  let brainMem = createInitialConversationMemory();
  const b1 = composeContextualSalesReply('I need 75 football jerseys and 20 hoodies', brainMem, fullLibrary);
  brainMem = b1.updatedMemory;
  assert.equal(brainMem.itemsDiscussed.length, 2, 'Both jerseys and hoodies must remain in cart memory');

  const bRemove = composeContextualSalesReply('Forget the hoodies please', brainMem, fullLibrary);
  brainMem = bRemove.updatedMemory;
  assert.equal(brainMem.itemsDiscussed.length, 1);
  assert.equal(brainMem.itemsDiscussed[0].product, 'football jerseys');

  const bWait = composeContextualSalesReply('Hold on one second', brainMem, fullLibrary);
  brainMem = bWait.updatedMemory;
  assert.match(bWait.responseEnglish, /take your time|listening/i);

  const bAskDest = composeContextualSalesReply('Do you ship these?', brainMem, fullLibrary);
  brainMem = bAskDest.updatedMemory;
  // Walk or answer destination directly when destinationCountry was pending
  brainMem = { ...brainMem, lastAssistantQuestionTopic: 'destinationCountry' };
  const bShortCanada = composeContextualSalesReply('Canada', brainMem, fullLibrary);
  brainMem = bShortCanada.updatedMemory;
  assert.match(bShortCanada.responseEnglish, /Canada/i);

  const bRepeat = composeContextualSalesReply('Can you repeat that?', brainMem, fullLibrary);
  assert.match(bRepeat.responseEnglish, /Canada/i);

  // Phonetic ASR normalization probes against 50,000 entries
  const phoneticGersey = matchCustomerInput('Can you make custom gerseys with sub liminal print?', fullLibrary);
  assert.equal(phoneticGersey.matched, true);
  assert.match(phoneticGersey.responseEnglish, /sublimation|jersey|custom/i);

  const phoneticMoq = matchCustomerInput('What is your em oh cue for trex suit?', fullLibrary);
  assert.equal(phoneticMoq.matched, true);
  assert.match(phoneticMoq.responseEnglish, /moq|minimum|tracksuit|owner/i);

  // --- 12 REALISTIC CUSTOMER EXPERIENCE TESTS & LATENCY MEASUREMENTS ---

  // Scenario 2 & 4: Speaking-pace adaptation & hesitation filler wait
  assert.equal(classifySpeakingPace(10, 2200), 'fast');
  assert.equal(classifySpeakingPace(4, 3400), 'slow');
  assert.equal(
    computeAdaptiveEndpointDelayMs({
      bufferedText: 'How much are custom hoodies?',
      baseSilenceWindowMs: 1000,
      sensitivity: 'normal',
      speakingPace: 'fast',
    }) <= 340,
    true,
    'Fast speaker clear question must commit <=340ms'
  );
  assert.ok(
    computeAdaptiveEndpointDelayMs({
      bufferedText: 'I need hoodies um',
      baseSilenceWindowMs: 1000,
      sensitivity: 'normal',
    }) >= 1400,
    'Natural hesitation pause must wait patiently'
  );

  // Scenario 6 & 7: Manual stop + Post-TTS 1800ms self-echo tail immunity + genuine protected follow-up
  const echoMgr = new VoiceTurnManager({
    onCancelAiPlayback: () => {},
    onCommitUserTurn: () => {},
  });
  echoMgr.setConfig({ strictEchoGuard: false, sensitivity: 'normal', baseSilenceWindowMs: 800 });
  echoMgr.startCall();
  const echoGen = echoMgr.issueResponseGeneration();
  const playEcho = echoMgr.requestStartAiPlayback(
    'We ship to Canada and our owner will confirm the courier cost shortly.',
    echoGen,
    10_000
  );
  assert.equal(playEcho.allowed, true);
  // Playback completes cleanly at t=12_000ms
  echoMgr.finishAiPlayback(echoGen, 12_000);
  assert.equal(echoMgr.getPhase(), 'listening');

  // Trailing speakerphone bleed arrives 750ms AFTER TTS finished -> MUST be suppressed as self-echo!
  const postTtsEcho = echoMgr.handleRecognitionTranscript({
    finalChunks: ['confirm the courier cost shortly'],
    interimChunk: '',
    nowMs: 12_750,
  });
  assert.equal(postTtsEcho.reason, 'ignored_ai_echo');
  assert.equal(echoMgr.getBufferedPreview(), '');

  // Genuine customer short answer ("Canada" or "Wait") arrives right after TTS -> MUST NOT be swallowed!
  const genuineReplyAfterTts = echoMgr.handleRecognitionTranscript({
    finalChunks: ['Wait'],
    interimChunk: '',
    nowMs: 12_900,
  });
  assert.notEqual(genuineReplyAfterTts.reason, 'ignored_ai_echo');
  assert.equal(echoMgr.getBufferedPreview(), 'Wait');

  // Scenario 6: Immediate manual stop during playback returns cleanly to listening
  echoMgr.flushNow();
  const genManual = echoMgr.issueResponseGeneration();
  echoMgr.requestStartAiPlayback('Sure, I am listening.', genManual, 14_000);
  echoMgr.interruptAi('manual', 14_300);
  assert.equal(echoMgr.getPhase(), 'listening');
  assert.notEqual(echoMgr.getActiveGeneration(), genManual);
  echoMgr.endCall();

  // Scenario 8: Compound multi-intent + same-quantity switch + turnaround reasoning
  let semanticMem = createInitialConversationMemory();
  const compoundRes = composeContextualSalesReply(
    'do u guys make hoodies and ship to texas? how fast',
    semanticMem,
    fullLibrary
  );
  semanticMem = compoundRes.updatedMemory;
  assert.match(compoundRes.responseEnglish, /hoodie/i);
  assert.match(compoundRes.responseEnglish, /usa/i);
  assert.match(compoundRes.responseEnglish, /owner|delivery|production/i);
  assert.ok(semanticMem.unansweredQuestions.length >= 1, 'Pending owner questions must be recorded');

  const switchSameQty1 = composeContextualSalesReply(
    'Quote me 60 hoodies please',
    createInitialConversationMemory(),
    fullLibrary
  );
  const switchSameQty2 = composeContextualSalesReply(
    'What about tracksuits with the same quantity?',
    switchSameQty1.updatedMemory,
    fullLibrary
  );
  assert.equal(switchSameQty2.updatedMemory.itemsDiscussed.length, 2);
  assert.equal(switchSameQty2.updatedMemory.itemsDiscussed[1].product, 'tracksuits');
  assert.equal(switchSameQty2.updatedMemory.itemsDiscussed[1].quantity, '60 hoodies');
  assert.match(switchSameQty2.responseEnglish, /tracksuits/i);

  // Scenario 10 & 11: Context-preserving reconnect + Simulated 1-hour (3,600s) multi-rotation test + zero duplicates
  clearInMemoryOfflineCacheForTests();
  const simConvId = 'conv_1hr_sim_01';
  const simStartMs = 1_700_000_000_000;
  let continuity = new SessionContinuityManager(simConvId, simStartMs, {
    softRotateAfterMs: 270_000, // 4.5m proactive rotation
    hardRotateAfterMs: 480_000,
    idleQuietGapMs: 1_500,
  });
  let hourMem = createInitialConversationMemory();
  const hourMsgs: LiveMessage[] = [];
  let hourOrder = 0;

  // Verify duplicate turn suppression across ASR/network reconnect seams
  assert.equal(continuity.isDuplicateTurnText('I need 80 football jerseys', simStartMs + 1000), false);
  assert.equal(continuity.isDuplicateTurnText('I need 80 football jerseys', simStartMs + 2100), true);

  // Check rotation safety: must NEVER rotate while user is speaking or preview non-empty
  assert.equal(
    continuity.shouldProactivelyRotate({
      phase: 'user_speaking',
      bufferedPreview: '',
      nowMs: simStartMs + 300_000,
    }),
    false
  );
  assert.equal(
    continuity.shouldProactivelyRotate({
      phase: 'listening',
      bufferedPreview: 'wait I want',
      nowMs: simStartMs + 300_000,
    }),
    false
  );

  // Simulate 12 continuous 5-minute intervals = 3,600 seconds (60 minutes) across proactive rotations & 1 forced network drop
  const sampleHourPrompts = [
    'Hi, my name is Sarah Lee and I need 80 football jerseys',
    'How much do 80 football jerseys cost?',
    'Please ship them to London UK',
    'Can you also add 30 hoodies with the same logo?',
    'What fabric GSM do you recommend for UK hoodies?',
    'Can we use sublimation on the jerseys and embroidery on hoodies?',
    'What is your MOQ if we add tracksuits later?',
    'How fast is production and DHL delivery to London?',
    'Do you offer pre-production samples?',
    'Do you accept Payoneer payment?',
    'My email is sarah.lee@fcacademy.co.uk',
    'Thank you, please pass everything to the owner for confirmed quote.',
  ];

  for (let step = 0; step < 12; step++) {
    const turnMs = simStartMs + step * 300_000 + 5_000; // Every 5 minutes up to 55m+
    const prompt = sampleHourPrompts[step];
    const reply = composeContextualSalesReply(prompt, hourMem, fullLibrary);
    hourMem = reply.updatedMemory;

    const cMsg: LiveMessage = {
      id: `sim_msg_c_${step}`,
      orderIndex: hourOrder++,
      speaker: 'customer',
      englishText: prompt,
      urduText: reply.customerUrduTranslation,
      sourceMode: 'voice',
      timestampIso: new Date(turnMs).toISOString(),
    };
    const aMsg: LiveMessage = {
      id: `sim_msg_a_${step}`,
      orderIndex: hourOrder++,
      speaker: 'assistant',
      englishText: reply.responseEnglish,
      urduText: reply.responseUrdu,
      sourceMode: 'voice',
      timestampIso: new Date(turnMs + 120).toISOString(),
    };

    assert.equal(continuity.registerMessageId(cMsg.id, cMsg.orderIndex), true);
    assert.equal(continuity.registerMessageId(aMsg.id, aMsg.orderIndex), true);
    // Re-registering same ID must return false (zero duplicate protection)
    assert.equal(continuity.registerMessageId(cMsg.id, cMsg.orderIndex), false);

    hourMsgs.push(cMsg, aMsg);
    await enqueueLocalMessage({
      id: cMsg.id,
      conversationId: simConvId,
      ownerUid: 'sim_user',
      message: cMsg,
      synced: false,
      createdAtMs: turnMs,
    });
    // Simulate accidental duplicate enqueue on reconnect -> must return false
    const dupInsert = await enqueueLocalMessage({
      id: cMsg.id,
      conversationId: simConvId,
      ownerUid: 'sim_user',
      message: cMsg,
      synced: false,
      createdAtMs: turnMs,
    });
    assert.equal(dupInsert, false, 'Duplicate local message enqueue must be blocked');

    continuity.markActivity(turnMs + 2_000);

    // Trigger proactive rotation once quiet gap passes (after 4.5 min mark) or simulated network drop on step 5
    const checkMs = turnMs + 280_000;
    if (step === 5) {
      const dropSummary = continuity.rotateSegment({
        reason: 'network_drop',
        memory: hourMem,
        messages: hourMsgs,
        nowMs: checkMs,
      });
      await saveSessionCheckpoint({
        id: simConvId,
        snapshot: continuity.toSnapshot(checkMs),
        summary: dropSummary.summaryData,
        updatedAtMs: checkMs,
      });
      // Restore continuity from saved checkpoint (simulating browser/transport reconnect recovery)
      const loadedCp = await loadSessionCheckpoint(simConvId);
      assert.ok(loadedCp, 'Checkpoint must load after disconnect');
      continuity = SessionContinuityManager.fromCheckpoint(loadedCp.snapshot);
    } else if (
      continuity.shouldProactivelyRotate({
        phase: 'listening',
        bufferedPreview: '',
        nowMs: checkMs,
      })
    ) {
      const handoff = continuity.rotateSegment({
        reason: 'proactive_age',
        memory: hourMem,
        messages: hourMsgs,
        nowMs: checkMs,
      });
      await saveSessionCheckpoint({
        id: simConvId,
        snapshot: continuity.toSnapshot(checkMs),
        summary: handoff.summaryData,
        updatedAtMs: checkMs,
      });
    }
  }

  // Final checkpoint at exactly 3,600 seconds (60 minutes)
  const endHourMs = simStartMs + 3_600_000;
  const finalHourSnap = continuity.toSnapshot(endHourMs);
  const finalHandoff = buildRollingHandoffSummary({
    memory: hourMem,
    messages: hourMsgs,
    snapshot: finalHourSnap,
    nowMs: endHourMs,
  });
  assert.equal(continuity.getElapsedSeconds(endHourMs), 3600);
  assert.ok(finalHourSnap.proactiveRotationCount >= 10, 'Expected proactive segment rotations across 1 hour');
  assert.equal(finalHourSnap.reconnectCount, 1);
  assert.equal(finalHandoff.customerName, 'Sarah Lee');
  assert.equal(finalHandoff.customerContact, 'sarah.lee@fcacademy.co.uk');
  assert.equal(finalHandoff.destinationCountry, 'the UK');
  assert.match(finalHandoff.itemsSummary, /football jerseys/i);
  assert.match(finalHandoff.itemsSummary, /hoodies/i);
  assert.ok(finalHandoff.unansweredQuestions.length >= 2);
  assert.match(finalHandoff.continuityNote, /60m 0s/);

  // Scenario 12: Android Chrome vs iOS Safari SpeechRecognition continuous branching
  const origNavDesc2 = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile',
        platform: 'iPhone',
        maxTouchPoints: 5,
      },
      configurable: true,
      writable: true,
    });
    assert.equal(isIOSDevice(), true, 'iPhone UA must disable buggy continuous=true stream mode');

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/124.0 Mobile',
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
      },
      configurable: true,
      writable: true,
    });
    assert.equal(isIOSDevice(), false, 'Android Chrome must keep continuous=true listening enabled');
  } finally {
    if (origNavDesc2) Object.defineProperty(globalThis, 'navigator', origNavDesc2);
  }

  // Measure simulated turn commit -> AI decision -> TTS request invocation latency (fast speaker baseline)
  const fastEndpointWaitMs = computeAdaptiveEndpointDelayMs({
    bufferedText: 'How much for 50 hoodies?',
    baseSilenceWindowMs: 1000,
    sensitivity: 'normal',
    speakingPace: 'fast',
  });
  const tReplyStart = performance.now();
  const fastBrainOut = composeContextualSalesReply(
    'How much for 50 hoodies?',
    createInitialConversationMemory(),
    fullLibrary
  );
  const brainComputeMs = performance.now() - tReplyStart;
  assert.ok(fastBrainOut.responseEnglish.length > 10);
  const simulatedCommitToFirstAudioMs = fastEndpointWaitMs + brainComputeMs;
  assert.ok(
    simulatedCommitToFirstAudioMs < 500,
    `Expected simulated turn-to-audio start <500ms, got ${simulatedCommitToFirstAudioMs.toFixed(1)}ms`
  );

  // --- TWO-BRAIN UPGRADE VERIFICATION (FRIENDLY OPENING, SLANG, PERSONAL AI, ISOLATION) ---

  // Part A-1: Friendly human-style small-talk opening + natural transition
  let casualMem = createInitialConversationMemory();
  const c1 = composeContextualSalesReply('Hi', casualMem, fullLibrary);
  casualMem = c1.updatedMemory;
  assert.match(c1.responseEnglish, /how (?:are you|is your day|are things)/i);
  assert.equal(casualMem.smallTalkStage, 1);

  const c2 = composeContextualSalesReply("I'm good thanks, how are you?", casualMem, fullLibrary);
  casualMem = c2.updatedMemory;
  assert.match(c2.responseEnglish, /looking for something specific|exploring|browsing|work on/i);
  assert.equal(casualMem.smallTalkStage, 2);

  const c3 = composeContextualSalesReply('Just exploring for now', casualMem, fullLibrary);
  casualMem = c3.updatedMemory;
  assert.match(c3.responseEnglish, /hoodies|sportswear|jerseys|jackets/i);
  assert.equal(casualMem.smallTalkStage, 3);

  // Part A-2: Immediate business query bypasses small talk directly
  const directBiz = composeContextualSalesReply(
    'Hi, how much for 50 black hoodies shipped to UK?',
    createInitialConversationMemory(),
    fullLibrary
  );
  assert.doesNotMatch(directBiz.responseEnglish, /how are you doing today/i);
  assert.match(directBiz.responseEnglish, /hoodie|uk|owner|quote|price/i);

  // Part A-3: Streetwear slang & nuanced dialogue scenario matching
  const slangOut = composeContextualSalesReply(
    'Yo we tryna drop shoulder cut n sew merch hoodies, French terry vs fleece?',
    createInitialConversationMemory(),
    fullLibrary
  );
  assert.match(slangOut.responseEnglish, /french terry|fleece|hoodie/i);

  // Part B-1: Personal AI Bilingual (Urdu script + Roman Urdu + English + multi-turn refinement)
  assert.equal(detectOwnerLanguage('سلام، مجھے مدد چاہیے'), 'urdu_script');
  assert.equal(detectOwnerLanguage('Mujhe customer ke liye reply likh do'), 'roman_urdu');
  assert.equal(detectOwnerLanguage('Write a product description for hoodies'), 'english');

  let pMem = createInitialPersonalMemory();
  const pUrdu = composePersonalLocalReply(
    'سلام، کسٹمر کو 50 ہوڈیز کا جواب انگریزی میں لکھ دیں',
    pMem,
    { languageMode: 'auto', library: fullLibrary }
  );
  pMem = pUrdu.updatedMemory;
  assert.equal(pUrdu.detectedLanguage, 'urdu_script');
  assert.match(pUrdu.replyText, /W LORD MARKET/i);

  const pRefine = composePersonalLocalReply(
    'Isay aur chota kar do aur Payoneer add karo',
    pMem,
    { languageMode: 'auto', library: fullLibrary }
  );
  pMem = pRefine.updatedMemory;
  assert.match(pRefine.replyText, /Payoneer/i);

  const pTranslate = composePersonalLocalReply(
    'English mein translate karo: hum Payoneer accept karte hain aur 50 hoodies ke liye apna logo file bhej dein',
    pMem,
    { languageMode: 'auto', library: fullLibrary }
  );
  assert.match(pTranslate.replyText, /Payoneer/i);
  assert.match(pTranslate.replyText, /logo/i);

  const pDesc = composePersonalLocalReply(
    'Write a clean product description for football jerseys',
    createInitialPersonalMemory(),
    { languageMode: 'auto', library: fullLibrary }
  );
  assert.match(pDesc.replyText, /sublimation|polyester|football/i);
  assert.doesNotMatch(pDesc.replyText, /\$\d+/);

  const pTech = composePersonalLocalReply(
    'Netlify par Live Gemini server kyun nahi chalta?',
    createInitialPersonalMemory(),
    { languageMode: 'auto', library: fullLibrary }
  );
  assert.match(pTech.replyText, /Netlify/i);
  assert.match(pTech.replyText, /static|server|GEMINI_API_KEY/i);

  // Part B-2: Offline IndexedDB isolation between Customer queue and Personal AI queue
  clearInMemoryOfflineCacheForTests();
  await upsertPersonalConversationLocal({
    id: 'pconv_isolated_1',
    ownerUid: 'admin_uid_1',
    title: 'Owner private draft',
    languageMode: 'auto',
    lastEngineUsed: 'local_bilingual',
    messageCount: 1,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
    synced: false,
  });
  await enqueuePersonalMessageLocal({
    id: 'pmsg_isolated_1',
    conversationId: 'pconv_isolated_1',
    ownerUid: 'admin_uid_1',
    message: {
      id: 'pmsg_isolated_1',
      conversationId: 'pconv_isolated_1',
      orderIndex: 0,
      role: 'owner',
      text: 'Private note',
      sourceMode: 'text',
      engineMode: 'local_bilingual',
      timestampIso: new Date().toISOString(),
    },
    synced: false,
    createdAtMs: Date.now(),
  });

  const custSnap = await getPendingSyncSnapshot();
  assert.equal(custSnap.pendingCount, 0, 'Customer sync queue must stay 100% isolated from Personal AI');
  const persSnap = await getPendingPersonalSyncSnapshot();
  assert.equal(persSnap.conversations.length, 1);
  assert.equal(persSnap.messages.length, 1);
  assert.equal((await listPersonalConversationsLocal()).length, 1);
  assert.equal((await listPersonalMessagesLocal('pconv_isolated_1')).length, 1);

  await markPersonalMessageSynced('pmsg_isolated_1');
  await markPersonalConversationSynced('pconv_isolated_1');
  assert.equal((await getPendingPersonalSyncSnapshot()).pendingCount, 0);
  await deletePersonalConversationLocal('pconv_isolated_1');
  assert.equal((await listPersonalConversationsLocal()).length, 0);

  const kbRawBytes = manifest.chunks.reduce((acc, c) => acc + c.bytes, 0);
  const heapUsedMb = (process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(1);

  console.log(
    `All 12 customer-experience, Two-Brain & isolation checks passed! 50k Entries: ${fullLibrary.length}, Phrasings: ${meta.totalAlternativePhrases}, Categories: ${meta.categoriesCount}, Payload: ${(kbRawBytes / (1024 * 1024)).toFixed(2)} MB (${manifest.chunks.length} chunks), 50k Index Build: ${indexBuildMs.toFixed(1)}ms, Brain Reply: ${brainComputeMs.toFixed(2)}ms, Fast Endpoint+Brain Latency: ${simulatedCommitToFirstAudioMs.toFixed(1)}ms, Avg 30-turn reply: ${avgTurnLatencyMs.toFixed(2)}ms, Warm 50k match: ${warmAvgMs.toFixed(3)}ms, 1-hr Sim Rotations: ${finalHourSnap.proactiveRotationCount} (+${finalHourSnap.reconnectCount} reconnect), Heap: ${heapUsedMb} MB`
  );
}

void runVerificationSuite();
