import { defaultAppId, scheduleStore, receiptsStore, graceMs } from '../../config/push.js';
import { getStore } from '@netlify/blobs';

import { createHash } from 'node:crypto';

const MAX_SENDS_PER_RUN = 45;

function deliveryKey(subscriptionId, jobId) {
  const bytes = createHash('sha256')
    .update(subscriptionId + ':' + jobId)
    .digest();
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

async function sendOne(subscriptionId, job, appId, apiKey) {
  const response = await fetch('https://api.onesignal.com/notifications', {
    method: 'POST',
    signal: AbortSignal.timeout(7000),
    headers: {
      Authorization: `Key ${apiKey}`,
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify({
      app_id: appId,
      idempotency_key: deliveryKey(subscriptionId, job.id),
      include_subscription_ids: [subscriptionId],
      headings: { en: job.titleEn || job.title, ru: job.title },
      contents: { en: job.bodyEn || job.body, ru: job.body },
      url: job.url,
    }),
  });
  const raw = await response.text();
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    result = null;
  }
  if (!response.ok) throw new Error(`OneSignal ${response.status}: ${raw.slice(0, 500)}`);
  if (!result || typeof result.id !== 'string' || !result.id.trim()) {
    const detail = result?.errors ?? raw;
    throw new Error(`OneSignal created no notification: ${JSON.stringify(detail).slice(0, 500)}`);
  }
  if (result.errors || (Number.isFinite(result.recipients) && result.recipients < 1)) {
    throw new Error(
      `OneSignal did not confirm the target subscription: ${JSON.stringify(result.errors ?? result.recipients).slice(0, 500)}`,
    );
  }
  return { id: result.id, recipients: result.recipients };
}

export async function run(store = getStore, deliver = sendOne) {
  const appId = process.env.ONESIGNAL_APP_ID || defaultAppId;
  const apiKey = process.env.ONESIGNAL_REST_API_KEY;
  if (!apiKey) {
    console.error('ONESIGNAL_REST_API_KEY is missing');
    return new Response('OneSignal server key is not configured', { status: 500 });
  }

  const schedules = store({ name: scheduleStore, consistency: 'strong' });
  const sentStore = store({ name: receiptsStore, consistency: 'strong' });
  const { blobs } = await schedules.list({ prefix: 'device-' });
  const now = Date.now();
  let sentCount = 0;
  let dueCount = 0;
  let failedCount = 0;

  for (const blob of blobs) {
    if (sentCount >= MAX_SENDS_PER_RUN) break;
    const snapshot = await schedules.getWithMetadata(blob.key, { type: 'json' });
    const record = snapshot?.data;
    if (!record || !Array.isArray(record.jobs) || !record.jobs.length || !record.subscriptionId)
      continue;
    const deviceId = blob.key.slice('device-'.length);
    const sentKey = `device-${deviceId}`;
    const sentRecord = (await sentStore.get(sentKey, { type: 'json' })) || { ids: {} };
    const sentIds = Object.assign(Object.create(null), sentRecord.ids || {});
    let changed = false;
    const remaining = [];

    for (const job of record.jobs) {
      if (sentCount >= MAX_SENDS_PER_RUN) {
        remaining.push(job);
        continue;
      }
      const dueAt = Date.parse(job.dueAt);
      if (!Number.isFinite(dueAt)) {
        changed = true;
        continue;
      }
      if (dueAt > now) {
        remaining.push(job);
        continue;
      }
      if (Object.hasOwn(sentIds, job.id)) {
        changed = true;
        continue;
      }
      if (dueAt < now - graceMs) {
        changed = true;
        continue;
      }
      dueCount++;

      try {
        const latest = await schedules.getMetadata(blob.key);
        if (!latest || !snapshot.etag || latest.etag !== snapshot.etag) break;
        await deliver(record.subscriptionId, job, appId, apiKey);
        sentIds[job.id] = now;
        await sentStore.setJSON(sentKey, { ids: sentIds });
        sentCount++;
        changed = true;
      } catch (error) {
        failedCount++;
        console.error('Push delivery failed');
        remaining.push(job);
      }
    }

    if (changed) {
      const next = { ...record, jobs: remaining };
      if (!remaining.length && record.owner) delete next.subscriptionId;
      await schedules.setJSON(blob.key, next, { onlyIfMatch: snapshot.etag });
    }
  }

  console.info(
    `[send-reminders] devices=${blobs.length} due=${dueCount} sent=${sentCount} failed=${failedCount}`,
  );
  return new Response(`Sent ${sentCount} reminder(s)`);
}

export default () => run();
export const config = { schedule: '*/5 * * * *' };
