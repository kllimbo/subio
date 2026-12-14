import { changes, collections, same as equal } from './changes.js';
import { reportError } from '../core/errors.js';
import { STORAGE_KEY, previousKey } from '../core/config.js';
import { persistence } from '../core/state.js';
import { parseSaved } from './parse.js';

// The tabs exchange invalidations only. The read/compare/write cycle belongs
// to one IndexedDB transaction, including moves into and out of the trash.
const indexedDatabase = (() => {
  const stores = ['preferences', ...collections];
  const marker = 'subio-migrated-v1';
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('subio-records') : null;
  let revision;
  let db, legacyRaw;
  const conflict = () => new Error('record-conflict');
  const view = (data) => {
    const saved = { ...data };
    delete saved.tab;
    delete saved.query;
    delete saved.currentId;
    return saved;
  };

  // Only changed keys are read. The metadata token detects unrelated tab updates.
  function patch(base, next) {
    const edits = changes(base, next);
    return new Promise((resolve, reject) => {
      const tx = db.transaction([...new Set(['preferences', ...edits.map((e) => e.name)])], 'readwrite');
      const prefs = tx.objectStore('preferences');
      const metadata = prefs.get('state');
      const checks = edits.map((edit) => tx.objectStore(edit.name).get(edit.id));
      const token = crypto.randomUUID();
      let stale = false,
        failure;
      tx.onabort = () => reject(failure || tx.error || Error('abort'));
      tx.oncomplete = () => {
        if (!stale) revision = token;
        resolve(stale ? null : next);
      };
      (checks.at(-1) || metadata).onsuccess = () => {
        try {
          const meta = metadata.result;
          if (!meta) throw conflict();
          stale = meta.revision !== revision;
          for (const [i, { name, id, old, value }] of edits.entries()) {
            const current = checks[i].result;
            if (!equal(old, current) && (!value || !equal(value, current))) throw conflict();
            if (value) tx.objectStore(name).put(value);
            else tx.objectStore(name).delete(id);
          }
          for (const name of new Set(edits.map((e) => e.name))) {
            const ids = new Set(meta.order[name]);
            for (const e of edits)
              if (e.name === name) {
                if (e.value) ids.add(e.id);
                else ids.delete(e.id);
              }
            meta.order[name] = stale ? [...ids] : next[name].map((row) => row.id);
          }
          for (const key of Object.keys(next)) {
            if (!collections.includes(key) && !equal(next[key], base[key]))
              meta.settings[key] = next[key];
          }
          meta.revision = token;
          prefs.put(meta, 'state');
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  }
  function transact(update) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, update ? 'readwrite' : 'readonly');
      const prefs = tx.objectStore('preferences');
      const requests = [prefs.get('state'), ...collections.map((k) => tx.objectStore(k).getAll())];
      let result, failure, token;
      tx.oncomplete = () => {
        revision = token;
        resolve(result);
      };
      tx.onabort = () => reject(failure || tx.error || Error('abort'));
      requests.at(-1).onsuccess = () => {
        try {
          const meta = requests[0].result;
          token = meta?.revision;
          const current = meta ? { ...meta.settings } : null;
          if (current)
            collections.forEach((k, i) => {
              const index = new Map(requests[i + 1].result.map((row) => [row.id, row]));
              current[k] = meta.order[k].map((id) => index.get(id));
              if (index.size !== current[k].length || current[k].some((row) => !row))
                throw Error('Incomplete database');
            });
          result = update ? update(current) : current;
          if (!update || current === result) return;
          const settings = { ...result },
            order = {};
          for (const k of collections) {
            const bucket = tx.objectStore(k);
            const old = new Map((current?.[k] || []).map((row) => [row.id, row]));
            order[k] = result[k].map((row) => row.id);
            if (new Set(order[k]).size !== order[k].length) throw Error('Duplicate ID');
            for (const row of result[k]) {
              if (!equal(old.get(row.id), row)) bucket.put(row);
              old.delete(row.id);
            }
            for (const id of old.keys()) bucket.delete(id);
            delete settings[k];
          }
          token = crypto.randomUUID();
          prefs.put({ settings, order, revision: token }, 'state');
          if (!current) {
            // Verify the imported values before this transaction can commit.
            for (const k of collections) {
              const check = tx.objectStore(k).getAll();
              check.onsuccess = () => {
                const rows = new Map(check.result.map((row) => [row.id, row]));
                if (
                  rows.size !== result[k].length ||
                  result[k].some((row) => !equal(row, rows.get(row.id)))
                ) {
                  failure = Error('Migration failed');
                  tx.abort();
                }
              };
            }
            const check = prefs.get('state');
            check.onsuccess = () => {
              if (!equal(check.result, { settings, order, revision: token })) {
                failure = Error('Migration failed');
                tx.abort();
              }
            };
          }
        } catch (err) {
          failure = err;
          tx.abort();
        }
      };
    });
  }
  async function start(seed, blocked) {
    let migrated = false;
    try {
      migrated = localStorage.getItem(marker) === 'yes';
      legacyRaw = localStorage.getItem(STORAGE_KEY);
      db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('subio-local', 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore('preferences');
          for (const name of collections) req.result.createObjectStore(name, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.onversionchange = () => db.close();
      const initial = view(seed);
      const existing = await transact();
      if (!existing && (blocked || migrated)) throw Error('Missing data');
      if (!existing) await transact((current) => current || initial);
      else persistence.recovered = false;
      try {
        localStorage.setItem(marker, 'yes');
      } catch {
        /* The committed database remains authoritative. */
      }
      return existing || (await transact());
    } catch (error) {
      db?.close();
      db = null;
      if (migrated || blocked) throw error;
      return view(seed);
    }
  }
  async function commit(base, next, replace = false) {
    let saved;
    if (db && !replace) saved = await patch(base, next);
    else if (db)
      saved = await transact((current) => {
        if (!current) throw conflict();
        if (!equal(base, current)) throw conflict();
        return next;
      });
    else {
      const write = () => {
        if (localStorage.getItem(marker) === 'yes' || legacyRaw !== localStorage.getItem(STORAGE_KEY))
          throw conflict();
        const raw = JSON.stringify(next);
        localStorage.setItem(STORAGE_KEY, raw);
        legacyRaw = raw;
        return next;
      };
      saved = navigator.locks ? await navigator.locks.request('subio-legacy-write', write) : write();
    }
    // The migration snapshot must not resurrect trashed items on legacy startup.
    if (base.trash.length !== next.trash.length) {
      try {
        const removed = new Set([...base.trash, ...next.trash].map((row) => row.entry.id));
        for (const key of db ? [STORAGE_KEY, previousKey] : [previousKey]) {
          const old = JSON.parse(localStorage.getItem(key));
          if (!Array.isArray(old?.subscriptions)) continue;
          old.subscriptions = old.subscriptions.filter((row) => !removed.has(row.id));
          localStorage.setItem(key, JSON.stringify(old));
        }
      } catch {
        /* A disabled legacy store cannot affect the committed database. */
      }
    }
    if (channel) channel.postMessage('changed');
    else
      try {
        localStorage.setItem('subio-change', crypto.randomUUID());
      } catch (error) {
        reportError('storage/indexeddb', error);
      }
    return saved;
  }
  async function read() {
    if (db) return transact();
    const raw = localStorage.getItem(STORAGE_KEY);
    const data = parseSaved(raw);
    if (!data) return null;
    legacyRaw = raw;
    return view(data);
  }
  function listen(refresh) {
    if (channel) channel.onmessage = refresh;
    window.addEventListener('storage', (e) => {
      if (e.key === 'subio-change' || (!db && (e.key === STORAGE_KEY || e.key === marker))) refresh();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refresh();
    });
  }
  return {
    start,
    commit,
    read,
    listen,
    view,
    get active() {
      return !!db;
    },
  };
})();

export { indexedDatabase };
