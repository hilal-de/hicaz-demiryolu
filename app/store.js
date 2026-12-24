// Kitap kayıtları ve notlar yalnızca bu cihazda, IndexedDB içinde durur.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('hicaz', 1);
  r.onupgradeneeded = () => { for (const s of ['books', 'notes']) r.result.createObjectStore(s, { keyPath: 'id' }); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
let db;
async function run(store, mode, fn) {
  db ||= await open();
  return new Promise((ok, no) => {
    const tx = db.transaction(store, mode), q = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error);
  });
}
export const all = (s) => run(s, 'readonly', (o) => o.getAll());
export const put = (s, v) => run(s, 'readwrite', (o) => o.put(v));
export const putAll = (s, vs) => run(s, 'readwrite', (o) => { for (const v of vs) o.put(v); });
export const del = (s, id) => run(s, 'readwrite', (o) => o.delete(id));
export const get = (k) => run('kv', 'readonly', (o) => o.get(k));
export const set = (k, v) => run('kv', 'readwrite', (o) => o.put(v, k));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
