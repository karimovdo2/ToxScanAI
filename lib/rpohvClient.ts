import * as cheerio from 'cheerio';
import iconv from 'iconv-lite';
import { cacheKeyFromUrl, readCache, writeCache } from './cache';
import { RetrievalFragment } from './normalize';

const BASE_URL = 'https://www.rpohv.ru/online/';

function decodeBody(buffer: ArrayBuffer, contentType?: string | null): string {
  const raw = Buffer.from(buffer);
  const lower = contentType?.toLowerCase() ?? '';
  if (lower.includes('windows-1251') || lower.includes('cp1251')) {
    return iconv.decode(raw, 'windows-1251');
  }
  const headSnippet = raw.subarray(0, 2048).toString();
  if (/charset=(?:windows-1251|cp-1251|cp1251)/i.test(headSnippet)) {
    return iconv.decode(raw, 'windows-1251');
  }
  return raw.toString('utf-8');
}

async function fetchHtml(url: string): Promise<string> {
  const cached = readCache<string>(cacheKeyFromUrl(url));
  if (cached) return cached;

  const res = await fetch(url);
  const buffer = await res.arrayBuffer();
  const text = decodeBody(buffer, res.headers.get('content-type'));
  writeCache(cacheKeyFromUrl(url), text);
  return text;
}

export interface RpohvSearchItem {
  id: string;
  name: string;
  cas?: string;
  hazardClass?: string;
}

export interface RpohvDetail {
  id: string;
  name: string;
  cas?: string;
  hazardClass?: string;
  pdkWorkZone?: string;
  pdkAtmosphere?: string;
  obuv?: string;
  notes?: string;
  sourceUrl: string;
  rawText?: string;
}

export async function searchRpohv(query: string): Promise<RpohvSearchItem[]> {
  const url = `${BASE_URL}?on_mod=on&op=run&search=${encodeURIComponent(query)}`;
  const html = await fetchHtml(url);
  const $ = cheerio.load(html);
  const rows = $('table tr');
  const results: RpohvSearchItem[] = [];

  rows.each((_, row) => {
    const cells = $(row).find('td');
    if (cells.length >= 2) {
      const link = $(cells[0]).find('a');
      const href = link.attr('href');
      const idMatch = href?.match(/id=(\d+)/);
      const id = idMatch ? idMatch[1] : undefined;
      if (!id) return;
      const name = link.text().trim();
      const cas = $(cells[1]).text().trim();
      const hazardClass = $(cells[2]).text().trim();
      results.push({ id, name, cas, hazardClass });
    }
  });

  return results;
}

function textFromCell($: cheerio.CheerioAPI, label: string) {
  const row = $('tr').filter((_, el) => $(el).text().toLowerCase().includes(label.toLowerCase())).first();
  if (!row.length) return undefined;
  return row.find('td').last().text().trim() || undefined;
}

export async function getRpohvDetail(id: string): Promise<RpohvDetail | null> {
  const url = `${BASE_URL}detail.html?id=${encodeURIComponent(id)}`;
  const html = await fetchHtml(url);
  const $ = cheerio.load(html);

  const name = $('h1, h2').first().text().trim() || $('title').text().trim();
  const cas = textFromCell($, 'CAS');
  const hazardClass = textFromCell($, 'класс опасности');
  const pdkWorkZone = textFromCell($, 'ПДК р/з') || textFromCell($, 'ПДКрз');
  const pdkAtmosphere = textFromCell($, 'ПДКатм') || textFromCell($, 'ПДК атм');
  const obuv = textFromCell($, 'ОБУВ');
  const notes = textFromCell($, 'Примеч');
  const rawText = $('body').text().replace(/\s+/g, ' ').trim();

  if (!name) return null;

  return {
    id,
    name,
    cas,
    hazardClass,
    pdkWorkZone,
    pdkAtmosphere,
    obuv,
    notes,
    sourceUrl: url,
    rawText,
  };
}

export function detailToFragment(detail: RpohvDetail): RetrievalFragment {
  const parts = [
    detail.name,
    detail.cas ? `CAS: ${detail.cas}` : null,
    detail.hazardClass ? `Класс опасности: ${detail.hazardClass}` : null,
    detail.pdkWorkZone ? `ПДК р/з: ${detail.pdkWorkZone}` : null,
    detail.pdkAtmosphere ? `ПДК атм: ${detail.pdkAtmosphere}` : null,
    detail.obuv ? `ОБУВ: ${detail.obuv}` : null,
    detail.notes ? `Примечания: ${detail.notes}` : null,
  ].filter(Boolean);

  return {
    sourceName: 'РПОХВ',
    url: detail.sourceUrl,
    extractedText: parts.join(' | '),
    retrievedAt: new Date().toISOString(),
  };
}
