import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getRedisConfig, runRedisPipeline } from './_redis.js';

const ALLOWED_EVENTS = new Set([
  'visit',
  'burn_clicked',
  'burn_completed',
  'png_downloaded',
  'mp4_downloaded',
  'share_clicked',
  'native_share_attempted',
  'native_share_completed',
  'copy_link_clicked',
]);

function sanitizeReferrer(raw: unknown): string {
  if (typeof raw !== 'string') return 'direct';
  const trimmed = raw.trim().toLowerCase().replace(/^www\./, '');
  if (!trimmed || trimmed.length > 80) return 'direct';
  if (!/^[a-z0-9.-]+$/.test(trimmed)) return 'direct';
  return trimmed;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let body: Record<string, unknown> = {};
  try {
    if (typeof req.body === 'string') {
      body = JSON.parse(req.body || '{}') as Record<string, unknown>;
    } else if (req.body && typeof req.body === 'object') {
      body = req.body as Record<string, unknown>;
    }
  } catch {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }

  const event = typeof body.event === 'string' ? body.event : '';
  if (!ALLOWED_EVENTS.has(event)) {
    return res.status(400).json({ error: 'Unsupported event' });
  }

  const redis = getRedisConfig();
  if (!redis) {
    return res.status(204).end();
  }

  const now = new Date();
  const dayKey = now.toISOString().slice(0, 10);
  const hourKey = now.toISOString().slice(11, 13);

  const commands: (string | number)[][] = [
    ['HINCRBY', 'burn2026:totals', event, 1],
    ['HINCRBY', `burn2026:day:${dayKey}`, event, 1],
    ['EXPIRE', `burn2026:day:${dayKey}`, 60 * 60 * 24 * 90],
  ];

  if (event === 'visit') {
    const referrer = sanitizeReferrer(body.referrer);
    commands.push(
      ['HINCRBY', `burn2026:hour:${dayKey}`, hourKey, 1],
      ['EXPIRE', `burn2026:hour:${dayKey}`, 60 * 60 * 24 * 30],
      ['HINCRBY', 'burn2026:referrers', referrer, 1]
    );
  }

  try {
    await runRedisPipeline(redis, commands);
    return res.status(204).end();
  } catch {
    return res.status(503).json({ error: 'Counter store unavailable' });
  }
}
