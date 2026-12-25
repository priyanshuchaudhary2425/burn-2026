import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import trackHandler from '../../api/track';
import statsHandler from '../../api/stats';

function createMockResponse() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = undefined;
  let ended = false;

  const res = {
    setHeader(key: string, value: string) {
      headers[key.toLowerCase()] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      ended = true;
      return res;
    },
    end() {
      ended = true;
      return res;
    },
  } as unknown as VercelResponse;

  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get headers() {
      return headers;
    },
    get ended() {
      return ended;
    },
  };
}

describe('Vercel aggregate stats API endpoints', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.STATS_ACCESS_TOKEN;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it('rejects non-POST or unsupported events on /api/track', async () => {
    const res1 = createMockResponse();
    await trackHandler({ method: 'GET' } as VercelRequest, res1.res);
    expect(res1.statusCode).toBe(405);

    const res2 = createMockResponse();
    await trackHandler(
      { method: 'POST', body: { event: 'unknown_custom_text' } } as VercelRequest,
      res2.res
    );
    expect(res2.statusCode).toBe(400);
  });

  it('accepts valid allowlisted aggregate event gracefully even when Redis is unconfigured', async () => {
    const res = createMockResponse();
    await trackHandler(
      {
        method: 'POST',
        body: { event: 'burn_completed', referrer: 'instagram.com' },
      } as VercelRequest,
      res.res
    );
    expect(res.statusCode).toBe(204);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('enforces server-side token authentication and 503 unconfigured checks on /api/stats', async () => {
    const resUnconfigured = createMockResponse();
    await statsHandler({ method: 'GET', headers: {} } as VercelRequest, resUnconfigured.res);
    expect(resUnconfigured.statusCode).toBe(503);

    process.env.STATS_ACCESS_TOKEN = 'super-secret-burn-2026-token';

    const resUnauthorized = createMockResponse();
    await statsHandler(
      { method: 'GET', headers: { authorization: 'Bearer wrong-token' } } as VercelRequest,
      resUnauthorized.res
    );
    expect(resUnauthorized.statusCode).toBe(401);

    const resAuthorizedNoRedis = createMockResponse();
    await statsHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer super-secret-burn-2026-token' },
      } as VercelRequest,
      resAuthorizedNoRedis.res
    );
    expect(resAuthorizedNoRedis.statusCode).toBe(503);
  });

  it('returns aggregate stats cleanly when authorized and Redis store responds', async () => {
    process.env.STATS_ACCESS_TOKEN = 'super-secret-burn-2026-token';
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.test';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'redis-token';

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        { result: ['visit', '42', 'burn_completed', '31', 'png_downloaded', '18'] },
        { result: ['instagram.com', '25', 'direct', '17'] },
        ...Array.from({ length: 14 }, () => ({ result: ['visit', '3', 'burn_completed', '2'] })),
        { result: ['10', '5'] },
        { result: ['14', '9'] },
      ],
    });
    vi.stubGlobal('fetch', mockFetch);

    const resOk = createMockResponse();
    await statsHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer super-secret-burn-2026-token' },
      } as VercelRequest,
      resOk.res
    );

    expect(resOk.statusCode).toBe(200);
    expect(resOk.body).toMatchObject({
      configured: true,
      totals: {
        visits: 42,
        burnCompleted: 31,
        pngDownloaded: 18,
      },
      referrers: [
        { source: 'instagram.com', visits: 25 },
        { source: 'direct', visits: 17 },
      ],
    });
  });
});
