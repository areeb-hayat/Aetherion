/**
 * Where saves are kept: files in the game's own folder on the desktop, the browser's database when the game runs in one (development only).
 * A file is one line about the save, then the save itself, packed. Every write is a promise that fails out loud.
 */
import type { SaveBlob, SaveMeta } from '@/lib/saveSlots';

export interface SaveDisk {
  /** The first line of every file. */
  heads(): Promise<string[]>;
  read(id: string): Promise<Uint8Array>;
  write(id: string, bytes: Uint8Array): Promise<void>;
  remove(id: string): Promise<void>;
}

type Invoke = (cmd: string, args?: unknown, options?: { headers: Record<string, string> }) => Promise<unknown>;
export const shell = (): Invoke | null => (globalThis as { __TAURI_INTERNALS__?: { invoke: Invoke } }).__TAURI_INTERNALS__?.invoke ?? null;

const files = (call: Invoke): SaveDisk => ({
  heads: () => call('save_list') as Promise<string[]>,
  read: async (id) => new Uint8Array((await call('save_read', { id })) as ArrayBuffer),
  write: async (id, bytes) => { await call('save_write', bytes, { headers: { 'save-id': id } }); },
  remove: async (id) => { await call('save_delete', { id }); },
});

const base = (): SaveDisk => {
  const open = () => new Promise<IDBDatabase>((yes, no) => { const r = indexedDB.open('aetherion-saves', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
  const ask = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> => { const db = await open(); try { return await new Promise<T>((yes, no) => { const r = f(db.transaction('files', mode).objectStore('files')); r.onsuccess = () => yes(r.result as T); r.onerror = () => no(r.error); }); } finally { db.close(); } };
  return {
    heads: async () => (await ask<Uint8Array[]>('readonly', (s) => s.getAll())).map(headOf),
    read: async (id) => { const b = await ask<Uint8Array | undefined>('readonly', (s) => s.get(id)); if (!b) throw new Error('no such save'); return b; },
    write: async (id, bytes) => { await ask('readwrite', (s) => s.put(bytes, id)); },
    remove: async (id) => { await ask('readwrite', (s) => s.delete(id)); },
  };
};

let disk: SaveDisk | null = null;
export const saveDisk = (): SaveDisk => (disk ??= shell() ? files(shell()!) : base());
/** The checks keep saves in memory. */
export const useDisk = (d: SaveDisk | null): void => { disk = d; };

const NL = 10;
const headOf = (b: Uint8Array) => new TextDecoder().decode(b.subarray(0, Math.max(0, b.indexOf(NL))));
const through = async (b: Uint8Array, s: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(s)).arrayBuffer());

export async function pack(meta: SaveMeta, blob: SaveBlob): Promise<Uint8Array> {
  const head = new TextEncoder().encode(`${JSON.stringify(meta)}\n`), body = await through(new TextEncoder().encode(JSON.stringify(blob)), new CompressionStream('gzip'));
  const out = new Uint8Array(head.length + body.length); out.set(head); out.set(body, head.length);
  return out;
}
/** Null if the file is damaged. */
export async function unpack(b: Uint8Array): Promise<{ meta: SaveMeta; blob: SaveBlob } | null> {
  try {
    const at = b.indexOf(NL);
    if (at < 0) return null;
    return { meta: JSON.parse(headOf(b)) as SaveMeta, blob: JSON.parse(new TextDecoder().decode(await through(b.slice(at + 1), new DecompressionStream('gzip')))) as SaveBlob };
  } catch { return null; }
}

export async function listSaves(): Promise<SaveMeta[]> {
  return (await saveDisk().heads()).flatMap((h) => { try { const m = JSON.parse(h) as SaveMeta; return m.id && m.savedISO ? [m] : []; } catch { return []; } });
}
