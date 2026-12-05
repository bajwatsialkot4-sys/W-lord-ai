import { SHARED_RESPONSE_TEMPLATES } from '../data/knowledgeTemplates.ts';
import { STARTER_SALES_LIBRARY } from '../data/salesLibrary.ts';
import type { SalesLibraryCategory, SalesLibraryEntry } from '../types.ts';
import { loadChunkedKbFromIndexedDB, saveChunkedKbToIndexedDB } from './offlineStorage.ts';

export type KbCompactTuple = [
  idNum: number,
  catIdx: number,
  tplIdx: number,
  customerEnglish: string,
  alternative: string,
  keywordsCsv: string,
  urduHintIdx: number,
];

export interface KbManifest {
  version: string;
  generatedAt: string;
  starterCount: number;
  chunkEntriesCount: number;
  totalEntries: number;
  totalPhrases: number;
  categories: SalesLibraryCategory[];
  templateIds: string[];
  urduHints: string[];
  chunks: Array<{ file: string; count: number; bytes: number }>;
}

const EXPECTED_KB_VERSION = '50k-v1';

export function hydrateKbTuples(
  manifest: KbManifest,
  tupleBatches: KbCompactTuple[][]
): SalesLibraryEntry[] {
  const hydrated: SalesLibraryEntry[] = [...STARTER_SALES_LIBRARY];
  const tplCache = manifest.templateIds.map((id) => SHARED_RESPONSE_TEMPLATES[id]);

  for (const batch of tupleBatches) {
    for (let i = 0; i < batch.length; i++) {
      const row = batch[i];
      const tpl = tplCache[row[2]];
      if (!tpl) continue;
      const category = manifest.categories[row[1]] || tpl.category;
      const alt = row[4] ? [row[4]] : [];
      const keywords = row[5] ? row[5].split(',') : [];
      const customerInputUrduHint = manifest.urduHints[row[6]] || '';

      hydrated.push({
        id: `WL-${String(row[0]).padStart(4, '0')}`,
        category,
        customerEnglish: row[3],
        alternatives: alt,
        keywords,
        canonicalIntent: tpl.canonicalIntent,
        factIds: tpl.factIds,
        followUpQuestion: tpl.followUpQuestion,
        approvedResponseEnglish: tpl.approvedResponseEnglish,
        responseUrdu: tpl.responseUrdu,
        customerInputUrduHint,
      });
    }
  }

  return hydrated;
}

export async function loadFullKnowledgeBaseInBackground(options?: {
  onProgress?: (loadedEntries: number, totalEntries: number) => void;
}): Promise<{ entries: SalesLibraryEntry[]; fromCache: boolean; totalEntries: number }> {
  // 1. Try IndexedDB first so offline / repeat boots load in milliseconds without network
  try {
    const cached = await loadChunkedKbFromIndexedDB(EXPECTED_KB_VERSION);
    if (cached && cached.manifest && cached.chunks.length > 0) {
      const manifest = cached.manifest as KbManifest;
      const batches = cached.chunks.map((c) => c.tuples as KbCompactTuple[]);
      const entries = hydrateKbTuples(manifest, batches);
      options?.onProgress?.(entries.length, manifest.totalEntries);
      return { entries, fromCache: true, totalEntries: entries.length };
    }
  } catch {
    // Fall back to static asset fetch
  }

  // 2. Fetch static manifest + compact chunks cleanly (precached by Service Worker when installed)
  if (typeof fetch !== 'function') {
    return {
      entries: STARTER_SALES_LIBRARY,
      fromCache: false,
      totalEntries: STARTER_SALES_LIBRARY.length,
    };
  }

  try {
    const manifestRes = await fetch('/kb/kb-manifest.json');
    if (!manifestRes.ok) {
      return {
        entries: STARTER_SALES_LIBRARY,
        fromCache: false,
        totalEntries: STARTER_SALES_LIBRARY.length,
      };
    }
    const manifest = (await manifestRes.json()) as KbManifest;
    const fetchedChunks: Array<{ file: string; tuples: KbCompactTuple[] }> = [];
    let runningCount = STARTER_SALES_LIBRARY.length;

    // Fetch 2 chunks concurrently per wave to keep UI thread smooth on Android phones
    for (let i = 0; i < manifest.chunks.length; i += 2) {
      const slice = manifest.chunks.slice(i, i + 2);
      const responses = await Promise.all(
        slice.map(async (ch) => {
          const res = await fetch(`/kb/${ch.file}`);
          if (!res.ok) throw new Error(`Failed loading KB chunk ${ch.file}`);
          const tuples = (await res.json()) as KbCompactTuple[];
          return { file: ch.file, tuples };
        })
      );
      for (const item of responses) {
        fetchedChunks.push(item);
        runningCount += item.tuples.length;
      }
      options?.onProgress?.(runningCount, manifest.totalEntries);
      // Yield back to UI event loop cleanly
      await new Promise((r) => setTimeout(r, 0));
    }

    const entries = hydrateKbTuples(
      manifest,
      fetchedChunks.map((c) => c.tuples)
    );

    // Persist asynchronously to IndexedDB for instant offline access
    void saveChunkedKbToIndexedDB(manifest.version, manifest, fetchedChunks);

    return { entries, fromCache: false, totalEntries: entries.length };
  } catch {
    return {
      entries: STARTER_SALES_LIBRARY,
      fromCache: false,
      totalEntries: STARTER_SALES_LIBRARY.length,
    };
  }
}
