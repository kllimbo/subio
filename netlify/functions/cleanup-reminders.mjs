import { receiptsStore } from '../../config/push.js';
import { getStore } from '@netlify/blobs';

export async function cleanup(store = getStore, now = Date.now()) {
  const sentStore = store({ name: receiptsStore, consistency: 'strong' });
  const receipts = await sentStore.list({ prefix: 'device-' });
  for (const { key } of receipts.blobs) {
    const item = await sentStore.getWithMetadata(key, { type: 'json' });
    if (!item) continue;
    const entries = Object.entries(item.data.ids || {});
    const ids = Object.fromEntries(entries.filter(([, time]) => time > now - 30 * 86400000));
    if (entries.length !== Object.keys(ids).length)
      await sentStore.setJSON(key, { ids }, { onlyIfMatch: item.etag });
  }

  return new Response(null, { status: 204 });
}

export default () => cleanup();
export const config = { schedule: '17 3 * * *' };
