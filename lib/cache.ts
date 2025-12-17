import fs from 'fs';
import path from 'path';
import { buildHashKey } from './normalize';

const cachePath = path.join(process.cwd(), 'data', 'cache.json');

function ensureCacheFile() {
  const dir = path.dirname(cachePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(cachePath)) {
    fs.writeFileSync(cachePath, JSON.stringify({}), 'utf-8');
  }
}

export function readCache<T = any>(key: string): T | null {
  if (process.env.USE_CACHE === 'false') return null;
  ensureCacheFile();
  try {
    const raw = fs.readFileSync(cachePath, 'utf-8');
    const data = JSON.parse(raw);
    return data[key] as T | undefined || null;
  } catch (error) {
    return null;
  }
}

export function writeCache<T = any>(key: string, value: T) {
  if (process.env.USE_CACHE === 'false') return;
  ensureCacheFile();
  try {
    const raw = fs.readFileSync(cachePath, 'utf-8');
    const data = raw ? JSON.parse(raw) : {};
    data[key] = value;
    fs.writeFileSync(cachePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (error) {
    // ignore caching errors in MVP
  }
}

export function cacheKeyFromUrl(url: string) {
  return buildHashKey(url);
}
