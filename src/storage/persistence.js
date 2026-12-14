import { capture, same } from './changes.js';
import { reportError, storageFailure } from '../core/errors.js';
import { persistence, model } from '../core/state.js';

import { localDatabase } from './repository.js';
import { trashLifetime } from '../core/config.js';

let hooks;
export function bindPersistence(callbacks) {
  hooks = callbacks;
}
function editorActive() {
  return hooks.editorActive();
}
function save(replace = false) {
  if (!persistence.ready || persistence.storageBlocked) {
    if (persistence.storageBlocked) queueMicrotask(hooks.blocked);
    return Promise.resolve(false);
  }
  const base = persistence.lastGood;
  const next = capture(base, model.snapshot);
  if (same(base, next)) return persistence.writing;
  const changed = hooks.scheduleChanged(base, next);
  if (changed) model.device.pushRevision = next.pushRevision = crypto.randomUUID();
  persistence.lastGood = next;
  persistence.writeCount++;
  persistence.writing = persistence.writing.then(async () => {
    try {
      const result = await localDatabase.commit(base, next, replace);
      if (!result) persistence.refreshQueued = true;
    } catch (error) {
      if (persistence.writeCount === 1) persistence.lastGood = base;
      persistence.refreshQueued = true;
      const reason = storageFailure(error);
      if (reason !== 'conflict') reportError(reason, error);
      hooks.failed(reason);
      return false;
    } finally {
      persistence.writeCount--;
    }
    if (persistence.refreshQueued && !editorActive()) queueMicrotask(pullUpdates);
    // UI notification failures must never roll back an already committed transaction.
    try {
      hooks.saved(changed);
    } catch (error) {
      reportError('after-save', error);
    }
    return true;
  });
  return persistence.writing;
}
async function pullUpdates() {
  if (!persistence.ready || persistence.storageBlocked) return;
  persistence.refreshQueued = true;
  if (persistence.writeCount || editorActive()) return;
  const baseline = persistence.lastGood;
  const snapshot = await localDatabase.read().catch((error) => {
    reportError('storage-read', error);
    return null;
  });
  if (!snapshot || persistence.writeCount || baseline !== persistence.lastGood || editorActive()) return;
  persistence.refreshQueued = false;
  if (same(snapshot, persistence.lastGood)) return;
  persistence.lastGood = structuredClone(snapshot);
  model.snapshot = snapshot;
  hooks.reloaded();
}
function expireTrash() {
  const keep = model.user.trash.filter((item) => item.deletedAt + trashLifetime > Date.now());
  if (keep.length === model.user.trash.length) return;
  model.user.trash = keep;
  save();
}

export { save, expireTrash, pullUpdates, editorActive };
