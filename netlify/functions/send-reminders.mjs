import { getStore } from "@netlify/blobs";

const MAX_SENDS_PER_RUN = 45;
const GRACE_PERIOD_MS = 12 * 60 * 60 * 1000;

async function sendOne(subscriptionId, job, appId, apiKey) {
  const response = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: {
      Authorization: `Key ${apiKey}`,
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({
      app_id: appId,
      include_subscription_ids: [subscriptionId],
      headings: { en: job.titleEn || job.title, ru: job.title },
      contents: { en: job.bodyEn || job.body, ru: job.body },
      url: job.url,
    }),
  });
  const raw = await response.text();
  let result;
  try { result = JSON.parse(raw); } catch { result = null; }
  if (!response.ok) throw new Error(`OneSignal ${response.status}: ${raw.slice(0, 500)}`);
  if (!result || typeof result.id !== "string" || !result.id.trim()) {
    const detail = result?.errors ?? raw;
    throw new Error(`OneSignal created no notification: ${JSON.stringify(detail).slice(0, 500)}`);
  }
  if (result.errors || (Number.isFinite(result.recipients) && result.recipients < 1)) {
    throw new Error(`OneSignal did not confirm the target subscription: ${JSON.stringify(result.errors ?? result.recipients).slice(0, 500)}`);
  }
  return { id: result.id, recipients: result.recipients };
}

export default async () => {
  const appId = process.env.ONESIGNAL_APP_ID || "be9a5cbe-fc03-4c48-a595-2195caf6cf95";
  const apiKey = process.env.ONESIGNAL_REST_API_KEY;
  if (!apiKey) {
    console.error("ONESIGNAL_REST_API_KEY is missing");
    return new Response("OneSignal server key is not configured", { status: 500 });
  }

  const schedules = getStore("subio-push-schedules-v1");
  const sentStore = getStore("subio-push-sent-v1");
  const { blobs } = await schedules.list({ prefix: "device-" });
  const now = Date.now();
  let sentCount = 0;
  let dueCount = 0;
  let failedCount = 0;

  for (const blob of blobs) {
    if (sentCount >= MAX_SENDS_PER_RUN) break;
    const record = await schedules.get(blob.key, { type: "json" });
    if (!record || !Array.isArray(record.jobs) || !record.subscriptionId) continue;
    const deviceId = blob.key.slice("device-".length);
    const sentKey = `device-${deviceId}`;
    const sentRecord = await sentStore.get(sentKey, { type: "json" }) || { ids: {} };
    const sentIds = sentRecord.ids && typeof sentRecord.ids === "object" ? sentRecord.ids : {};
    let changed = false;
    const remaining = [];

    for (const job of record.jobs) {
      if (sentCount >= MAX_SENDS_PER_RUN) { remaining.push(job); continue; }
      const dueAt = Date.parse(job.dueAt);
      if (!Number.isFinite(dueAt)) { changed = true; continue; }
      if (dueAt > now) { remaining.push(job); continue; }
      if (sentIds[job.id]) { changed = true; continue; }
      if (dueAt < now - GRACE_PERIOD_MS) { changed = true; continue; }
      dueCount++;

      try {
        const result = await sendOne(record.subscriptionId, job, appId, apiKey);
        console.info(`[send-reminders] OneSignal accepted notification ${result.id}; recipients=${result.recipients ?? "unknown"}`);
        sentIds[job.id] = now;
        await sentStore.setJSON(sentKey, { ids: sentIds });
        sentCount++;
        changed = true;
      } catch (error) {
        failedCount++;
        console.error(`Push send failed for ${blob.key}:`, error.message);
        remaining.push(job);
      }
    }

    if (changed) {
      if (remaining.length) await schedules.setJSON(blob.key, { ...record, jobs: remaining });
      else await schedules.delete(blob.key);
    }
  }

  console.info(`[send-reminders] devices=${blobs.length} due=${dueCount} sent=${sentCount} failed=${failedCount}`);
  return new Response(`Sent ${sentCount} reminder(s)`);
};

export const config = { schedule: "*/5 * * * *" };
