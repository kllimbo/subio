import { getStore } from "@netlify/blobs";

const SITE_ORIGIN = "https://cute-cat-e823d8.netlify.app";
const GRACE_PERIOD_MS = 12 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const responseHeaders = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  Vary: "Origin",
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: responseHeaders });

function validJob(job, now) {
  if (!job || typeof job !== "object") return false;
  if (typeof job.id !== "string" || !job.id || job.id.length > 240) return false;
  if (typeof job.title !== "string" || !job.title.trim() || job.title.length > 100) return false;
  if (typeof job.body !== "string" || !job.body.trim() || job.body.length > 240) return false;
  if (typeof job.url !== "string") return false;
  try { if (new URL(job.url).origin !== SITE_ORIGIN) return false; } catch { return false; }
  if (typeof job.dueAt !== "string") return false;
  const due = Date.parse(job.dueAt);
  return Number.isFinite(due) && new Date(due).toISOString() === job.dueAt && due > now - GRACE_PERIOD_MS && due < now + 367 * 86_400_000;
}

export default async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: responseHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (request.headers.get("origin") !== SITE_ORIGIN) return json(403, { error: "origin_not_allowed" });
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 500_000) return json(413, { error: "request_too_large" });

  let input;
  try { input = await request.json(); } catch { return json(400, { error: "invalid_json" }); }
  if (!input || !UUID.test(input.deviceId || "")) return json(400, { error: "invalid_device" });
  if (input.enabled !== true) {
    const schedules = getStore("subio-push-schedules-v1");
    await schedules.delete(`device-${input.deviceId}`);
    return json(200, { ok: true, scheduled: 0 });
  }
  if (!UUID.test(input.subscriptionId || "") || !Array.isArray(input.jobs) || input.jobs.length > 1600) {
    return json(400, { error: "invalid_schedule" });
  }

  const now = Date.now();
  if (!input.jobs.every((job) => validJob(job, now))) return json(400, { error: "invalid_job" });
  const uniqueJobs = [...new Map(input.jobs.map((job) => [job.id, job])).values()];
  const schedules = getStore("subio-push-schedules-v1");
  await schedules.setJSON(`device-${input.deviceId}`, {
    subscriptionId: input.subscriptionId,
    jobs: uniqueJobs,
    updatedAt: new Date(now).toISOString(),
  });
  return json(200, { ok: true, scheduled: uniqueJobs.length });
};

export const config = {
  path: "/api/sync-reminders",
  rateLimit: { action: "rate_limit", windowLimit: 30, windowSize: 60, aggregateBy: "ip" },
};
