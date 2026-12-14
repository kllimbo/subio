import { reportError } from '../core/errors.js';
import { defaultAppId } from '../../config/push.js';
function initConnections() {
  let sdk,
    script,
    starting = false,
    loadTimer,
    retryTimer,
    delay = 5000;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.SubioOneSignalStatus = 'loading';

  function failed(reason) {
    if (window.SubioOneSignal) return;
    clearTimeout(loadTimer);
    window.SubioOneSignalStatus = 'error';
    window.SubioOneSignalError = reason;
    window.dispatchEvent(new Event('subio-onesignal-error'));
    clearTimeout(retryTimer);
    if (navigator.onLine) {
      retryTimer = setTimeout(connect, delay);
      delay = Math.min(delay * 2, 300000);
    }
  }

  async function initialize(instance) {
    if (starting || window.SubioOneSignal) return;
    sdk = instance;
    starting = true;
    clearTimeout(loadTimer);
    try {
      await sdk.init({
        appId: import.meta.env.VITE_ONESIGNAL_APP_ID || defaultAppId,
        serviceWorkerPath: '/push/onesignal/OneSignalSDKWorker.js',
        serviceWorkerParam: { scope: '/push/onesignal/' },
        welcomeNotification: { disable: true },
      });
      window.SubioOneSignal = sdk;
      window.SubioOneSignalStatus = 'ready';
      clearTimeout(retryTimer);
      delete window.SubioOneSignalError;
      sdk.User.PushSubscription.addEventListener('change', () => {
        window.dispatchEvent(new Event('subio-onesignal-change'));
      });
      window.dispatchEvent(new Event('subio-onesignal-ready'));
      try {
        window.SubioPushSupported = await sdk.Notifications.isPushSupported();
      } catch {
        window.SubioPushSupported = null;
      }
    } catch (error) {
      failed(error?.message || 'initialization-failed');
    } finally {
      starting = false;
    }
  }

  function connect() {
    if (window.SubioOneSignal || starting || script) return;
    clearTimeout(retryTimer);
    if (!navigator.onLine) {
      failed('offline');
      return;
    }
    window.SubioOneSignalStatus = 'loading';
    delete window.SubioOneSignalError;
    if (sdk) {
      initialize(sdk);
      return;
    }
    const tag = document.createElement('script');
    script = tag;
    tag.id = 'onesignal-sdk';
    tag.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    function abandon(reason) {
      if (tag !== script || sdk) return;
      tag.remove();
      script = null;
      failed(reason);
    }
    tag.onerror = () => abandon('sdk-load-failed');
    loadTimer = setTimeout(() => abandon('sdk-timeout'), 20000);
    document.head.append(tag);
  }

  window.OneSignalDeferred.push((instance) => {
    script = null;
    return initialize(instance);
  });
  window.addEventListener('offline', () => {
    if (script && !sdk) {
      script.remove();
      script = null;
      failed('offline');
    }
  });
  if (
    (import.meta.env.DEV || import.meta.env.MODE === 'staging') &&
    !import.meta.env.VITE_ONESIGNAL_APP_ID
  ) {
    window.SubioOneSignalStatus = 'error';
    window.SubioOneSignalError = 'sdk-disabled';
    window.dispatchEvent(new Event('subio-onesignal-error'));
  } else {
    window.addEventListener('online', connect);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && navigator.onLine) connect();
    });
    window.subioReady.then(connect);
  }

  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;
  let logoTimer,
    logoDelay = 10000;
  function warm() {
    clearTimeout(logoTimer);
    if (navigator.onLine) workers.controller?.postMessage('warm-logos');
  }
  workers.addEventListener('message', (event) => {
    if (event.data?.type !== 'logos-ready') return;
    clearTimeout(logoTimer);
    if (event.data.missing && navigator.onLine) {
      logoTimer = setTimeout(warm, logoDelay);
      logoDelay = Math.min(logoDelay * 2, 300000);
    } else logoDelay = 10000;
  });
  workers.addEventListener('controllerchange', warm);
  window.addEventListener('online', warm);
  workers
    .register('./service-worker.js', { updateViaCache: 'none' })
    .then((reg) => {
      window.dispatchEvent(new CustomEvent('subio-registration', { detail: reg }));
      return workers.ready;
    })
    .then(warm)
    .catch((error) => reportError('worker-registration', error));
}

export { initConnections };
