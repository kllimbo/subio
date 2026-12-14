const STORAGE_KEY = 'subscription-prototype-v1';
const NOTIFIED_KEY_PREFIX = 'subscription-notified-';
const PUSH_DEVICE_KEY = 'subio-push-device-v1';
const PUSH_ACK_KEY = 'subio-push-ack-v1';
const PUSH_SYNC_URL = '/api/sync-reminders';
const PUSH_SECRET_KEY = 'subio-push-secret-v2';
const DAY = 86400000;
const SUPPORTED_CURRENCIES = ['RUB', 'USD', 'EUR'];
const previousKey = STORAGE_KEY + '-previous';
const exportKey = STORAGE_KEY + '-export';
const trashLifetime = 30 * DAY;

export {
  PUSH_SECRET_KEY,
  PUSH_ACK_KEY,
  PUSH_DEVICE_KEY,
  DAY,
  PUSH_SYNC_URL,
  NOTIFIED_KEY_PREFIX,
  SUPPORTED_CURRENCIES,
  STORAGE_KEY,
  previousKey,
  trashLifetime,
  exportKey,
};

export const ratesUrl = import.meta.env.VITE_RATES_URL || 'https://open.er-api.com/v6/latest/USD';
export const rateLifetime = 20 * 60 * 60 * 1000;
export const manualRefreshDelay = 60 * 60 * 1000;
