export interface RedisConfig {
  url: string;
  token: string;
}

export function getRedisConfig(): RedisConfig | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();

  if (!url || !token) {
    return null;
  }

  return { url, token };
}

export async function runRedisPipeline(
  config: RedisConfig,
  commands: (string | number)[][]
): Promise<Array<{ result?: unknown; error?: string }>> {
  const res = await fetch(`${config.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });

  if (!res.ok) {
    throw new Error(`Redis pipeline request failed (${res.status})`);
  }

  return (await res.json()) as Array<{ result?: unknown; error?: string }>;
}

export function parseRedisHash(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!Array.isArray(raw)) return out;

  for (let i = 0; i < raw.length; i += 2) {
    const key = raw[i];
    const val = raw[i + 1];
    if (typeof key === 'string') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) {
        out[key] = parsed;
      }
    }
  }
  return out;
}
