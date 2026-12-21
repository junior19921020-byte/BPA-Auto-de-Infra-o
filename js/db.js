/*
 * Persistência local offline-first — IndexedDB (com fallback para LocalStorage).
 * Store "autos": registros completos (incluindo fotos e assinaturas em dataURL).
 * Status de sincronização: "rascunho" | "pendente" | "sincronizado".
 */
(function () {
  const DB_NAME = "bpa-aie";
  const STORE = "autos";
  const LS_KEY = "bpa-aie-autos";
  let dbPromise = null;

  function openDB() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB indisponível"));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            const s = db.createObjectStore(STORE, { keyPath: "id" });
            s.createIndex("status", "status");
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  function tx(mode, fn) {
    return openDB().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      const out = fn(store);
      t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out);
      t.onerror = () => reject(t.error);
    }));
  }

  const ls = {
    all: () => JSON.parse(localStorage.getItem(LS_KEY) || "[]"),
    save(list) { localStorage.setItem(LS_KEY, JSON.stringify(list)); }
  };

  window.DB = {
    async list() {
      try {
        const all = await tx("readonly", (s) => s.getAll());
        return all.sort((a, b) => (b.atualizadoEm || "").localeCompare(a.atualizadoEm || ""));
      } catch {
        return ls.all();
      }
    },
    async get(id) {
      try { return await tx("readonly", (s) => s.get(id)); }
      catch { return ls.all().find((a) => a.id === id); }
    },
    async put(auto) {
      auto.atualizadoEm = new Date().toISOString();
      try { await tx("readwrite", (s) => s.put(auto)); }
      catch {
        const list = ls.all().filter((a) => a.id !== auto.id);
        list.push(auto); ls.save(list);
      }
      return auto;
    },
    async remove(id) {
      try { await tx("readwrite", (s) => s.delete(id)); }
      catch { ls.save(ls.all().filter((a) => a.id !== id)); }
    }
  };
})();
