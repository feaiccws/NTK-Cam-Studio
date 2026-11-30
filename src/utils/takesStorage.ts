import type {
  AspectRatio,
  CaptionCue,
  RecordedClip,
  RecordingPerformanceSummary,
  TakeMetadata,
  VideoResolutionPreset,
} from '../types/studio';

const DB_NAME = 'ntk-cam-studio-takes-v1';
const DB_VERSION = 1;
const STORE_NAME = 'takes';
const MAX_PERSISTED_TAKES = 20;

export interface PersistedTakeRecord {
  id: string;
  label?: string;
  blob: Blob;
  mimeType: string;
  extension: 'webm' | 'mp4' | 'mkv';
  durationSec: number;
  width: number;
  height: number;
  aspectRatio: AspectRatio;
  resolution: VideoResolutionPreset;
  createdAt: number;
  performanceSummary?: RecordingPerformanceSummary;
  captions?: CaptionCue[];
  metadata?: TakeMetadata;
}

export function serializeTakeRecord(clip: RecordedClip): PersistedTakeRecord {
  return {
    id: clip.id,
    label: clip.label,
    blob: clip.blob,
    mimeType: clip.mimeType,
    extension: clip.extension,
    durationSec: clip.durationSec,
    width: clip.width,
    height: clip.height,
    aspectRatio: clip.aspectRatio,
    resolution: clip.resolution,
    createdAt: clip.createdAt,
    performanceSummary: clip.performanceSummary,
    captions: clip.captions,
    metadata: clip.metadata,
  };
}

export function hydrateTakeRecord(
  record: PersistedTakeRecord,
  createObjectUrl: (blob: Blob) => string = (b) => URL.createObjectURL(b)
): RecordedClip {
  return {
    id: record.id,
    label: record.label,
    blob: record.blob,
    url: createObjectUrl(record.blob),
    mimeType: record.mimeType || record.blob.type || 'video/webm',
    extension:
      record.extension === 'mp4' || record.extension === 'mkv' ? record.extension : 'webm',
    durationSec: Number.isFinite(record.durationSec) ? Math.max(0, record.durationSec) : 0,
    width: Number.isFinite(record.width) && record.width > 0 ? record.width : 1920,
    height: Number.isFinite(record.height) && record.height > 0 ? record.height : 1080,
    aspectRatio:
      record.aspectRatio === '9:16' || record.aspectRatio === '1:1'
        ? record.aspectRatio
        : '16:9',
    resolution: record.resolution || '1080p',
    createdAt: Number.isFinite(record.createdAt) ? record.createdAt : Date.now(),
    performanceSummary: record.performanceSummary,
    captions: Array.isArray(record.captions) ? record.captions : undefined,
    metadata:
      record.metadata && typeof record.metadata === 'object' ? record.metadata : undefined,
  };
}

export function calculateTotalTakeBytes(takes: ReadonlyArray<Pick<RecordedClip, 'blob'>>): number {
  return takes.reduce((sum, take) => sum + Math.max(0, take.blob?.size || 0), 0);
}

export function formatStorageBytes(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openTakesDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadPersistedTakes(): Promise<RecordedClip[]> {
  const db = await openTakesDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (Array.isArray(req.result) ? req.result : []) as PersistedTakeRecord[];
        const valid = rows
          .filter((r) => r && typeof r.id === 'string' && r.blob instanceof Blob && r.blob.size > 0)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
          .slice(0, MAX_PERSISTED_TAKES)
          .map((row) => hydrateTakeRecord(row));
        db.close();
        resolve(valid);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function savePersistedTake(clip: RecordedClip): Promise<boolean> {
  const db = await openTakesDb();
  if (!db) return false;

  const record = serializeTakeRecord(clip);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function deletePersistedTake(takeId: string): Promise<boolean> {
  const db = await openTakesDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(takeId);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function clearPersistedTakes(): Promise<boolean> {
  const db = await openTakesDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}
