// Signs saved in the browser.
import type { Doc } from "./model";

const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open("trazo", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("docs", { keyPath: "id" });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise((ok, no) => {
      const r = f(db.transaction("docs", mode).objectStore("docs"));
      r.onsuccess = () => { ok(r.result); db.close(); };
      r.onerror = () => { no(r.error); db.close(); };
    });
  } catch {
    return null;
  }
}
export const saveDoc = (d: Doc) => run("readwrite", (s) => s.put(d));
export const dropDoc = (id: string) => run("readwrite", (s) => s.delete(id));
export const allDocs = async () => ((await run("readonly", (s) => s.getAll() as IDBRequest<Doc[]>)) ?? []).sort((a, b) => b.at - a.at);
