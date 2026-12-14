import {
  defaultAppId,
  defaultOrigin,
  scheduleStore,
  receiptsStore,
  maxBytes,
  maxJobs,
  graceMs,
} from '../../config/push.js';
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

const origin = process.env.SUBIO_ORIGIN || defaultOrigin;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validId = (value) => typeof value === 'string' && uuid.test(value);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const equal = (a, b) =>
  typeof a === 'string' && /^[a-f0-9]{64}$/.test(a) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  Vary: 'Origin',
};
const reply = (status, error) =>
  new Response(JSON.stringify(typeof error === 'string' ? { error } : error), { status, headers });

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) throw Error();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function cleanJob(job, now) {
  if (!job || job.url !== origin + '/') return null;
  const result = { url: origin + '/' };
  for (const [key, max] of Object.entries({
    id: 240,
    title: 100,
    titleEn: 100,
    body: 240,
    bodyEn: 240,
    dueAt: 24,
  })) {
    const value = job[key];
    if (typeof value !== 'string' || !value.trim() || value.length > max) return null;
    result[key] = value;
  }
  const time = Date.parse(result.dueAt);
  if (
    !Number.isFinite(time) ||
    new Date(time).toISOString() !== result.dueAt ||
    time < now - graceMs - 60000 ||
    time > now + 367 * 86400000
  )
    return null;
  return result;
}

// Verify a new subscription against the provider. Never persist its push token.
async function verify(input) {
  const key = process.env.ONESIGNAL_REST_API_KEY;
  const app = process.env.ONESIGNAL_APP_ID || defaultAppId;
  if (!key) throw Error();
  if (!validId(input.userId) || !validId(input.subscriptionId) || typeof input.tokenHash !== 'string')
    return false;
  const res = await fetch(
    'https://api.onesignal.com/apps/' + app + '/users/by/onesignal_id/' + input.userId,
    { headers: { Authorization: 'Key ' + key }, signal: AbortSignal.timeout(7000) },
  );
  if (!res.ok) throw Error();
  const user = await res.json();
  return user.subscriptions?.some(
    (sub) =>
      sub.id === input.subscriptionId &&
      typeof sub.token === 'string' &&
      sub.token.length > 0 &&
      equal(input.tokenHash, hash(sub.token)),
  );
}

export async function sync(request, store = getStore, verifyOwner = verify) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, 'method');
  if (request.headers.get('origin') !== origin) return reply(403, 'origin');
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return reply(415, 'type');
  const secret = request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!secret) return reply(401, 'authorization');
  let input;
  try {
    input = await readBody(request);
  } catch {
    return reply(400, 'json');
  }
  if (input === null) return reply(413, 'size');
  if (!validId(input?.deviceId) || typeof input.enabled !== 'boolean') return reply(400, 'device');
  const jobs = new Map(),
    now = Date.now();
  if (input.enabled) {
    if (!validId(input.subscriptionId) || !Array.isArray(input.jobs) || input.jobs.length > maxJobs)
      return reply(400, 'schedule');
    for (const raw of input.jobs) {
      const job = cleanJob(raw, now);
      if (!job || jobs.has(job.id)) return reply(400, 'job');
      jobs.set(job.id, job);
    }
  }
  const schedules = store({ name: scheduleStore, consistency: 'strong' });
  const key = 'device-' + input.deviceId;
  const current = await schedules.getWithMetadata(key, { type: 'json' });
  const old = current?.data;
  const owner = hash(secret);
  if (old?.owner && !equal(old.owner, owner)) return reply(403, 'owner');
  if (!old?.owner && old?.subscriptionId && old.subscriptionId !== input.subscriptionId)
    return reply(403, 'legacy_owner');
  if (!old && !input.enabled) return reply(200, { ok: true, scheduled: 0 });
  if (!old?.owner || (input.enabled && old.subscriptionId !== input.subscriptionId)) {
    try {
      if (!(await verifyOwner(input))) return reply(403, 'subscription');
    } catch {
      return reply(503, 'verification_unavailable');
    }
  }
  const record = { owner, updatedAt: new Date(now).toISOString(), jobs: [...jobs.values()] };
  if (input.enabled) record.subscriptionId = input.subscriptionId;
  const result = await schedules.setJSON(
    key,
    record,
    current ? { onlyIfMatch: current.etag } : { onlyIfNew: true },
  );
  if (!result.modified) return reply(409, 'retry');
  if (!input.enabled) await store({ name: receiptsStore, consistency: 'strong' }).delete(key);
  return reply(200, { ok: true, scheduled: jobs.size });
}
export default (request) => sync(request);
export const config = {
  path: '/api/sync-reminders',
  rateLimit: { action: 'rate_limit', windowLimit: 30, windowSize: 60, aggregateBy: 'ip' },
};
