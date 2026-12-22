import type { Edit, Photo } from "./types";

type Row = Omit<Photo, "thumb"> & { blob: Blob; small: Blob; added: number };
type Saved = { id: string; edit: Edit; small: Blob | null };

let opening: Promise<IDBDatabase> | null = null;
const open = () =>
  (opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("revelado", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("photos", { keyPath: "id" });
      r.result.createObjectStore("edits", { keyPath: "id" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));

async function run<T>(store: string, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const r = work(db.transaction(store, mode).objectStore(store));
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } catch {
    // private windows may refuse storage: the editor works the same, it only forgets
    return undefined;
  }
}

export const allPhotos = async () => ((await run<Row[]>("photos", "readonly", (s) => s.getAll())) ?? []).sort((a, b) => a.added - b.added);
export const savePhoto = (row: Row) => run("photos", "readwrite", (s) => s.put(row));
export const getPhoto = (id: string) => run<Row>("photos", "readonly", (s) => s.get(id));
export const dropPhoto = async (id: string) => {
  await run("photos", "readwrite", (s) => s.delete(id));
  await run("edits", "readwrite", (s) => s.delete(id));
};
export const allEdits = async () => (await run<Saved[]>("edits", "readonly", (s) => s.getAll())) ?? [];
export const saveEdit = (e: Saved) => run("edits", "readwrite", (s) => s.put(e));
export const dropEdit = (id: string) => run("edits", "readwrite", (s) => s.delete(id));
