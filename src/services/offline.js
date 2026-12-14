import { reportError } from '../core/errors.js';
import { $, esc } from '../ui/dom.js';
import { toast, confirmDialog } from '../ui/dialogs.js';
import { translate } from '../locales/translate.js';
import { appLocale } from '../locales/format.js';
import { persistence } from '../core/state.js';
import { backupNote, exportBackup } from '../storage/backup.js';

function initOffline() {
  const sw = navigator.serviceWorker;

  let phase = import.meta.env.DEV || !sw ? 'unsupported' : 'loading',
    repairing = false,
    cacheIncomplete = false;
  let registration,
    applying = false,
    waiting,
    checking = false;
  const bar = $('#update-bar'),
    install = $('#install-update');
  const canReload = () =>
    !document.body.matches('.form-open,.catalog-open') && !$('#dialog-root').childElementCount;
  function showUpdate() {
    waiting = registration?.waiting || null;
    bar.classList.toggle('hidden', !waiting);
    install.disabled = applying;
  }
  function request(type, worker = sw?.controller, timeout = 60000) {
    return new Promise((resolve, reject) => {
      if (!worker) return reject(Error('No controller'));
      const channel = new MessageChannel();
      const timer = setTimeout(() => {
        channel.port1.close();
        reject(Error('Timeout'));
      }, timeout);
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timer);
        channel.port1.close();
        if (data.error) reject(Error('Cache operation failed'));
        else resolve(data.value);
      };
      worker.postMessage(type, [channel.port2]);
    });
  }
  function retryInstall() {
    if (!navigator.onLine || repairing) return;
    if (registration?.waiting) {
      showUpdate();
      panelMessage(translate('install_the_pending_update_first'));
      return;
    }
    if (!sw?.controller || (phase === 'failed' && !cacheIncomplete)) {
      window.dispatchEvent(new Event('subio-retry-install'));
    } else repair();
  }
  async function repair() {
    if (
      repairing ||
      !sw?.controller ||
      !navigator.onLine ||
      registration?.waiting ||
      registration?.installing
    )
      return;
    repairing = true;
    refreshPanel();
    try {
      await request('repair');
      cacheIncomplete = false;
      phase = 'ready';
    } catch (error) {
      reportError('worker-repair', error);
      phase = 'failed';
    } finally {
      repairing = false;
      refreshPanel();
    }
  }
  async function checkShell() {
    if (!navigator.onLine || !sw?.controller || repairing) return;
    try {
      cacheIncomplete = !(await request('check-shell', sw.controller, 5000));
      if (cacheIncomplete) await repair();
    } catch (error) {
      reportError('worker-check', error);
    }
  }
  window.addEventListener('subio-install', ({ detail }) => {
    phase = detail;
    refreshPanel();
    if (detail === 'ready') checkShell();
  });
  install.onclick = async () => {
    if (!waiting || applying) return;
    if (!canReload()) {
      toast(translate('finish_editing_or_close_the_dialog_first'));
      return;
    }
    applying = true;
    install.disabled = true;
    try {
      await request('activate', waiting);
    } catch {
      applying = false;
      showUpdate();
      toast(translate('update_failed'));
    }
  };
  sw?.addEventListener('controllerchange', () => {
    refreshPanel();
    if (applying && canReload()) {
      location.reload();
      return;
    }
    applying = false;
    showUpdate();
  });
  window.addEventListener('subio-registration', (event) => {
    registration = event.detail;
    if (!registration) return;
    const watch = () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' || worker.state === 'activated') showUpdate();
      });
      showUpdate();
    };
    registration.addEventListener('updatefound', watch);
    watch();
  });
  const formatSize = (bytes) =>
    new Intl.NumberFormat(appLocale(), { maximumFractionDigits: 1 }).format(bytes / 1048576) +
    ' ' +
    translate('mb');
  async function checkStorage() {
    if (checking) return;
    checking = true;
    try {
      const estimate = await navigator.storage?.estimate?.().catch(() => null);
      let localBytes = 0;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          localBytes += 2 * (key.length + (localStorage.getItem(key) || '').length);
        }
      } catch {
        localBytes = Infinity;
      }
      const low =
        persistence.storageBlocked ||
        localBytes > 4 * 1048576 ||
        (estimate?.quota > 0 && estimate.usage / estimate.quota > 0.85);
      const alert = $('#storage-alert');
      alert.classList.toggle('hidden', !low);
      alert.querySelector('span').textContent = persistence.storageBlocked
        ? backupNote()
        : translate('storage_is_running_low_export_a_backup');
    } finally {
      checking = false;
    }
  }
  $('#storage-alert button').onclick = exportBackup;
  checkStorage();
  $('[data-tab=settings]').addEventListener('click', checkStorage);
  window.addEventListener('online', () => {
    checkShell();
    registration?.update().catch((error) => reportError('worker-update', error));
    refreshPanel();
  });
  window.addEventListener('offline', refreshPanel);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (navigator.onLine) checkShell();
      if (navigator.onLine) registration?.update().catch((error) => reportError('worker-update', error));
      checkStorage();
    }
  });
  sw?.addEventListener('message', (event) => {
    if (event.data?.type === 'logos-ready') refreshPanel();
  });

  let busy = false,
    generation = 0;
  function panelMessage(message) {
    if ($('#offline-message')) $('#offline-message').textContent = message;
  }
  async function refreshPanel() {
    const panel = $('#offline-panel');
    if (!panel) return;
    const id = ++generation;
    const [info, estimate, persistent] = await Promise.all([
      request('status', sw?.controller, 12000).catch(() => null),
      navigator.storage?.estimate?.().catch(() => null),
      navigator.storage?.persisted?.().catch(() => null),
    ]);
    if (id !== generation || !panel.isConnected) return;
    const unavailable = translate('unavailable');
    let sync;
    try {
      sync = Number(localStorage.getItem('subio-last-push-sync'));
    } catch (error) {
      reportError('services/offline', error);
    }
    const loading = repairing || phase === 'loading';
    const problem = phase === 'failed' || (!loading && !info?.ready && phase !== 'unsupported');
    const state = !navigator.onLine
      ? 'offline'
      : loading
        ? 'loading'
        : problem
          ? 'failed'
          : info?.ready
            ? 'ready'
            : 'unsupported';
    panel.dataset.state = state;
    const retry = $('#offline-retry');
    retry.hidden = !problem || loading;
    retry.disabled = busy || !navigator.onLine;
    const rows = [
      [
        translate('offline_startup'),
        translate(
          {
            loading: 'offline_loading',
            failed: 'offline_failed',
            ready: 'ready',
            offline: 'offline',
            unsupported: 'unavailable',
          }[state],
        ),
      ],
      ...((state === 'offline' || state === 'failed') && info?.ready
        ? [[translate('cached_version'), translate('ready')]]
        : []),
      [translate('built_in_icons'), info ? info.count + ' / ' + info.total : unavailable],
      [translate('app_cache'), info ? formatSize(info.bytes) : '—'],
      [
        translate('estimated_available_space'),
        estimate?.quota ? formatSize(Math.max(0, estimate.quota - estimate.usage)) : '—',
      ],
      [
        translate('persistent_storage'),
        persistent == null ? unavailable : persistent ? translate('granted') : translate('not_granted'),
      ],
      [
        translate('last_push_sync'),
        sync > 0
          ? new Date(sync).toLocaleString(appLocale(), {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })
          : '—',
      ],
    ];
    $('#offline-stats').innerHTML = rows
      .map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>')
      .join('');
    $('#persist-storage').hidden = !!persistent || !navigator.storage?.persist;
    $('#logo-action').textContent = info?.disabled
      ? translate('download_icons')
      : translate('remove_built_in_icons');
    $('#logo-action').dataset.type = info?.disabled ? 'restore-logos' : 'remove-logos';
    for (const button of panel.querySelectorAll('[data-type]')) {
      button.disabled = busy || !info || (!navigator.onLine && button.dataset.type !== 'remove-logos');
    }
    $('#offline-policy').textContent = info?.disabled
      ? translate('automatic_downloads_are_off_built_in_icons_require')
      : translate('built_in_icons_download_in_the_background_your');
  }
  async function execute(type) {
    if (busy) return;
    busy = true;
    panelMessage(translate('working'));
    refreshPanel();
    try {
      if (type === 'refresh') await registration?.update();
      if ((type === 'refresh' || type === 'clear') && registration?.waiting) {
        panelMessage(translate('install_the_pending_update_first'));
        return;
      }
      const missing = await request(type);
      panelMessage(
        missing
          ? translate('some_icons_are_missing_retrying_later')
          : type === 'clear'
            ? translate('cache_cleared_startup_files_refreshed')
            : type === 'remove-logos'
              ? translate('built_in_icons_removed')
              : translate('offline_data_refreshed'),
      );
      if (missing) sw.controller?.postMessage('warm-logos');
    } catch {
      panelMessage(translate('could_not_finish_check_your_connection_and_available'));
    } finally {
      busy = false;
      refreshPanel();
      checkStorage();
    }
  }
  function openPanel() {
    const root = $('#dialog-root');
    root.innerHTML =
      '<div class="dialog-backdrop"><section class="dialog" id="offline-panel" role="dialog" aria-modal="true" aria-labelledby="offline-title">' +
      '<h3 id="offline-title">' +
      translate('offline_data') +
      '</h3><dl id="offline-stats"></dl>' +
      '<p id="offline-policy"></p><div role="status" id="offline-message"></div>' +
      '<button hidden class="outline-button" id="offline-retry">' +
      translate('offline_retry') +
      '</button>' +
      '<button hidden class="outline-button" id="persist-storage">' +
      translate('request_persistent_storage') +
      '</button>' +
      '<button class="outline-button" disabled data-type="refresh">' +
      translate('refresh_offline_data') +
      '</button>' +
      '<button class="outline-button" disabled data-type="remove-logos" id="logo-action"></button>' +
      '<button class="danger-button" disabled data-type="clear">' +
      translate('clear_cache') +
      '</button>' +
      '<button class="secondary-button" id="offline-close">' +
      translate('close') +
      '</button></section></div>';
    $('#offline-retry').onclick = retryInstall;
    $('#offline-close').onclick = () => root.replaceChildren();
    $('#offline-close').focus();
    root.firstChild.onclick = (e) => {
      if (e.target === e.currentTarget) root.replaceChildren();
    };
    $('#persist-storage').onclick = async () => {
      const allowed = await navigator.storage.persist().catch(() => false);
      panelMessage(
        allowed
          ? translate('storage_granted_keep_external_backups_too')
          : translate('permission_not_granted_export_backups_regularly'),
      );
      refreshPanel();
    };
    for (const b of root.querySelectorAll('[data-type]'))
      b.onclick = () => {
        const type = b.dataset.type;
        if (type === 'refresh' || type === 'restore-logos') return execute(type);
        const clear = type === 'clear';
        confirmDialog(
          clear ? translate('clear_cache_2') : translate('remove_built_in_icons_2'),
          (clear ? translate('startup_files_will_be_downloaded_again') : '') +
            translate('built_in_icons_will_be_removed_and_automatic'),
          clear ? translate('clear') : translate('remove'),
          () => {
            openPanel();
            execute(type);
          },
        );
        root.querySelector('.cancel').onclick = openPanel;
      };
    refreshPanel();
  }
  $('#offline-open').onclick = openPanel;
}

export { initOffline };
