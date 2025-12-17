import { cacheKeyFromUrl, readCache, writeCache } from './cache';
import { RetrievalFragment } from './normalize';

interface CidResponse {
  IdentifierList?: { CID?: number[] };
}

interface SummaryRecord {
  Record?: {
    RecordTitle?: string;
    Section?: any[];
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const cacheKey = cacheKeyFromUrl(url);
  const cached = readCache<T>(cacheKey);
  if (cached) return cached;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`PubChem error ${res.status}`);
  }
  const data: T = await res.json();
  writeCache(cacheKey, data);
  return data;
}

export async function resolveCID(query: string): Promise<number | null> {
  const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(query)}/cids/JSON`;
  const data = await fetchJson<CidResponse>(url);
  const cid = data.IdentifierList?.CID?.[0];
  return cid ?? null;
}

export async function fetchSummary(cid: number): Promise<SummaryRecord | null> {
  const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/${cid}/JSON`;
  try {
    const data = await fetchJson<SummaryRecord>(url);
    return data;
  } catch (error) {
    return null;
  }
}

function extractSections(section: any, accumulator: string[]) {
  if (!section) return;
  if (Array.isArray(section.Information)) {
    section.Information.forEach((info: any) => {
      if (info.Value?.StringWithMarkup) {
        info.Value.StringWithMarkup.forEach((s: any) => {
          if (s.String) accumulator.push(s.String as string);
        });
      }
    });
  }
  if (Array.isArray(section.Section)) {
    section.Section.forEach((sub: any) => extractSections(sub, accumulator));
  }
}

export function summaryToFragment(cid: number, summary: SummaryRecord | null): RetrievalFragment | null {
  if (!summary?.Record) return null;
  const snippets: string[] = [];
  if (Array.isArray(summary.Record.Section)) {
    summary.Record.Section.forEach((section: any) => {
      if (section.TOCHeading && ['GHS Classification', 'Toxicity', 'Pharmacology and Biochemistry'].includes(section.TOCHeading)) {
        extractSections(section, snippets);
      }
    });
  }

  const extractedText = snippets.slice(0, 6).join(' | ');
  if (!extractedText) return null;

  return {
    sourceName: `PubChem CID ${cid}`,
    url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
    extractedText,
    retrievedAt: new Date().toISOString(),
  };
}
