import { CustomFont, CustomPreset, MediaAsset, Project } from '../types/editor';

const DB_NAME = 'eclipse_edit_db_v1';
const DB_VERSION = 1;

export interface CachedMediaEntry {
  asset: MediaAsset;
  blob: Blob;
  objectUrl: string;
}

// Instant synchronous in-memory cache so newly selected gallery files load in 0ms
const memoryMediaCache = new Map<string, CachedMediaEntry>();

export function cacheMediaInMemory(asset: MediaAsset, blob: Blob): CachedMediaEntry {
  const existing = memoryMediaCache.get(asset.id);
  if (existing) {
    existing.asset = asset;
    return existing;
  }
  const entry: CachedMediaEntry = {
    asset,
    blob,
    objectUrl: URL.createObjectURL(blob),
  };
  memoryMediaCache.set(asset.id, entry);
  return entry;
}

export function getCachedMediaRecord(id: string): CachedMediaEntry | undefined {
  return memoryMediaCache.get(id);
}

export function getCachedMediaUrl(id: string): string | undefined {
  return memoryMediaCache.get(id)?.objectUrl;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('mediaBlobs')) {
        db.createObjectStore('mediaBlobs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('customFonts')) {
        db.createObjectStore('customFonts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('customPresets')) {
        db.createObjectStore('customPresets', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectDraft(project: Project): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', 'readwrite');
    tx.objectStore('projects').put({ ...project, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listProjectDrafts(): Promise<Project[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', 'readonly');
    const req = tx.objectStore('projects').getAll();
    req.onsuccess = () => {
      const rows = (req.result as Project[]) || [];
      rows.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getProjectDraft(id: string): Promise<Project | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', 'readonly');
    const req = tx.objectStore('projects').get(id);
    req.onsuccess = () => resolve(req.result as Project | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteProjectDraft(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', 'readwrite');
    tx.objectStore('projects').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface StoredMediaRecord {
  id: string;
  blob: Blob;
  asset: MediaAsset;
}

export async function saveMediaRecord(asset: MediaAsset, blob: Blob): Promise<void> {
  cacheMediaInMemory(asset, blob);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('mediaBlobs', 'readwrite');
    tx.objectStore('mediaBlobs').put({ id: asset.id, blob, asset });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaRecord(id: string): Promise<StoredMediaRecord | undefined> {
  const cached = memoryMediaCache.get(id);
  if (cached) {
    return { id, blob: cached.blob, asset: cached.asset };
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('mediaBlobs', 'readonly');
    const req = tx.objectStore('mediaBlobs').get(id);
    req.onsuccess = () => {
      const rec = req.result as StoredMediaRecord | undefined;
      if (rec) cacheMediaInMemory(rec.asset, rec.blob);
      resolve(rec);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getAllMediaRecords(): Promise<StoredMediaRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('mediaBlobs', 'readonly');
    const req = tx.objectStore('mediaBlobs').getAll();
    req.onsuccess = () => resolve((req.result as StoredMediaRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomFont(font: CustomFont): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('customFonts', 'readwrite');
    tx.objectStore('customFonts').put(font);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listCustomFonts(): Promise<CustomFont[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('customFonts', 'readonly');
    const req = tx.objectStore('customFonts').getAll();
    req.onsuccess = () => resolve((req.result as CustomFont[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function registerCustomFontInDocument(font: CustomFont): Promise<void> {
  try {
    const face = new FontFace(font.fontFamily, `url(${font.dataUrl})`);
    const loaded = await face.load();
    document.fonts.add(loaded);
  } catch {
    // Ignore malformed font files gracefully
  }
}

export async function saveCustomPreset(preset: CustomPreset): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('customPresets', 'readwrite');
    tx.objectStore('customPresets').put(preset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listCustomPresets(): Promise<CustomPreset[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('customPresets', 'readonly');
    const req = tx.objectStore('customPresets').getAll();
    req.onsuccess = () => resolve((req.result as CustomPreset[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCustomPreset(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('customPresets', 'readwrite');
    tx.objectStore('customPresets').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
