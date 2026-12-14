import { reportError } from '../core/errors.js';

// Only manage the application worker. Never unregister or enumerate push workers.
export function startOfflineWorker(workers, warm) {
  let retry,
    delay = 5000,
    running = false,
    registration,
    installing,
    failed = false;
  const seen = new WeakSet();
  const notify = (state) => window.dispatchEvent(new CustomEvent('subio-install', { detail: state }));
  function fail(error) {
    failed = true;
    notify('failed');
    reportError('worker-install', error);
    clearTimeout(retry);
    if (navigator.onLine) {
      retry = setTimeout(() => attempt(), delay);
      delay = Math.min(300000, delay * 2);
    }
  }
  function success() {
    clearTimeout(retry);
    failed = false;
    delay = 5000;
    notify('ready');
  }
  function watch(worker) {
    if (!worker || seen.has(worker)) return;
    seen.add(worker);
    installing = worker;
    const change = () => {
      if (worker !== installing) return;
      if (worker.state === 'redundant') {
        installing = null;
        if (!registration?.waiting) fail(Error('Installation failed'));
      } else if (worker.state === 'activated' || (worker.state === 'installed' && workers.controller)) {
        success();
        if (worker.state === 'activated') {
          installing = null;
          warm();
        }
      } else notify('loading');
    };
    worker.addEventListener('statechange', change);
    change();
  }
  async function attempt() {
    if (running || registration?.installing || registration?.waiting) return;
    running = true;
    clearTimeout(retry);
    notify('loading');
    try {
      const reg = await workers.register('./service-worker.js', { updateViaCache: 'none' });
      if (reg !== registration) {
        registration = reg;
        reg.addEventListener('updatefound', () => watch(reg.installing));
        window.dispatchEvent(new CustomEvent('subio-registration', { detail: reg }));
      }
      if (reg.installing) watch(reg.installing);
      else if (reg.active || reg.waiting) {
        if (failed && navigator.onLine && !reg.waiting) await reg.update();
        if (reg.installing) watch(reg.installing);
        else {
          success();
          warm();
        }
      } else fail(Error('No active installation'));
    } catch (error) {
      fail(error);
    } finally {
      running = false;
    }
  }
  const recover = () => {
    if (failed || !workers.controller) attempt();
  };
  window.addEventListener('subio-retry-install', attempt);
  window.addEventListener('online', recover);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && navigator.onLine) recover();
  });
  attempt();
}
