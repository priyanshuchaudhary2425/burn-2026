import { createHash, timingSafeEqual } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getRedisConfig, parseRedisHash, runRedisPipeline } from './_redis.js';

function verifyToken(provided: string, expected: string): boolean {
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function getLastNDaysUtc(n: number): string[] {
  const days: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const configuredToken = (process.env.STATS_ACCESS_TOKEN || '').trim();
  if (configuredToken.length < 12) {
    return res.status(503).json({
      configured: false,
      reason:
        'STATS_ACCESS_TOKEN (minimum 12 characters) is not configured in Vercel Environment Variables.',
    });
  }

  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedToken = match?.[1]?.trim() || '';

  if (!providedToken || !verifyToken(providedToken, configuredToken)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const redis = getRedisConfig();
  if (!redis) {
    return res.status(503).json({
      configured: false,
      reason:
        'Aggregate Redis store is not configured (set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN, or Vercel KV equivalents).',
    });
  }

  const days = getLastNDaysUtc(14);
  const today = days[days.length - 1];
  const yesterday = days[days.length - 2];

  const commands: string[][] = [
    ['HGETALL', 'burn2026:totals'],
    ['HGETALL', 'burn2026:referrers'],
    ...days.map((day) => ['HGETALL', `burn2026:day:${day}`]),
    ['HGETALL', `burn2026:hour:${yesterday}`],
    ['HGETALL', `burn2026:hour:${today}`],
  ];

  try {
    const results = await runRedisPipeline(redis, commands);
    const totalsHash = parseRedisHash(results[0]?.result);
    const referrersHash = parseRedisHash(results[1]?.result);

    const daily = days.map((day, idx) => {
      const counts = parseRedisHash(results[2 + idx]?.result);
      return {
        date: day,
        visits: counts.visit || 0,
        burnClicked: counts.burn_clicked || 0,
        burnCompleted: counts.burn_completed || 0,
        downloads: counts.png_downloaded || 0,
        shareClicks: counts.share_clicked || 0,
      };
    });

    const yesterdayHours = parseRedisHash(results[2 + days.length]?.result);
    const todayHours = parseRedisHash(results[3 + days.length]?.result);
    const currentUtcHour = new Date().getUTCHours();

    const hourly: Array<{ label: string; visits: number }> = [];
    for (let offset = 23; offset >= 0; offset--) {
      const hourOffset = currentUtcHour - offset;
      const isYesterday = hourOffset < 0;
      const hourNum = ((hourOffset % 24) + 24) % 24;
      const hourKey = String(hourNum).padStart(2, '0');
      const source = isYesterday ? yesterdayHours : todayHours;
      hourly.push({
        label: `${hourKey}:00`,
        visits: source[hourKey] || 0,
      });
    }

    const referrers = Object.entries(referrersHash)
      .map(([source, visits]) => ({ source, visits }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 15);

    return res.status(200).json({
      configured: true,
      generatedAt: new Date().toISOString(),
      totals: {
        visits: totalsHash.visit || 0,
        burnClicked: totalsHash.burn_clicked || 0,
        burnCompleted: totalsHash.burn_completed || 0,
        pngDownloaded: totalsHash.png_downloaded || 0,
        mp4Downloaded: totalsHash.mp4_downloaded || 0,
        shareClicked: totalsHash.share_clicked || 0,
        nativeShareAttempted: totalsHash.native_share_attempted || 0,
        nativeShareCompleted: totalsHash.native_share_completed || 0,
        copyLinkClicked: totalsHash.copy_link_clicked || 0,
      },
      daily,
      hourly,
      referrers,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to retrieve aggregate metrics' });
  }
}
