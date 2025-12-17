export function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ');
}

export interface RetrievalFragment {
  sourceName: string;
  url: string;
  extractedText: string;
  retrievedAt: string;
}

export function buildHashKey(value: string): string {
  const encoder = new TextEncoder();
  const data = encoder.encode(value);
  let hash = 0;
  for (let i = 0; i < data.length; i += 1) {
    hash = (hash << 5) - hash + data[i];
    hash |= 0;
  }
  return Math.abs(hash).toString(16);
}
