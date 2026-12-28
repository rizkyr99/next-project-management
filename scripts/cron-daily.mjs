// Replaces Vercel Cron on a VPS: calls /api/cron/daily every day at 08:00 UTC
// (the schedule in vercel.json), with the same Bearer CRON_SECRET Vercel sends.
// Runs as the `cron` service in compose.yaml.

const target = process.env.CRON_TARGET ?? 'http://app:3000/api/cron/daily';
const secret = process.env.CRON_SECRET;
const HOUR_UTC = 8;

if (!secret) {
  console.error('[cron] CRON_SECRET is not set; the cron route would refuse every call.');
  process.exit(1);
}

function msUntilNextRun(now = new Date()) {
  const next = new Date(now);
  next.setUTCHours(HOUR_UTC, 0, 0, 0);
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
  return next.getTime() - now.getTime();
}

async function run() {
  const started = Date.now();
  try {
    const res = await fetch(target, {
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(5 * 60_000),
    });
    console.log(`[cron] ${new Date().toISOString()} ${res.status} in ${Date.now() - started}ms: ${await res.text()}`);
  } catch (error) {
    console.error(`[cron] ${new Date().toISOString()} failed:`, error);
  }
}

function schedule() {
  const wait = msUntilNextRun();
  console.log(`[cron] next run at ${new Date(Date.now() + wait).toISOString()}`);
  setTimeout(async () => {
    await run();
    schedule();
  }, wait);
}

schedule();
