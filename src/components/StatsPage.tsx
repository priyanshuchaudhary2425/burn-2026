import { useEffect, useState } from 'react';
import { SITE_CONFIG } from '../config/site';

interface DailyBucket {
  date: string;
  visits: number;
  burnClicked: number;
  burnCompleted: number;
  downloads: number;
  shareClicks: number;
}

interface HourlyBucket {
  label: string;
  visits: number;
}

interface ReferrerEntry {
  source: string;
  visits: number;
}

interface StatsResponse {
  configured: boolean;
  reason?: string;
  generatedAt?: string;
  totals?: {
    visits: number;
    burnClicked: number;
    burnCompleted: number;
    pngDownloaded: number;
    mp4Downloaded: number;
    shareClicked: number;
    nativeShareAttempted: number;
    nativeShareCompleted: number;
    copyLinkClicked: number;
  };
  daily?: DailyBucket[];
  hourly?: HourlyBucket[];
  referrers?: ReferrerEntry[];
}

function BarChart({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: Array<{ label: string; value: number; secondary?: number }>;
}) {
  const maxVal = Math.max(1, ...items.map((item) => item.value));

  return (
    <div className="rounded-xl border border-white/10 bg-[#121212] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-[0.18em] text-[#F5F5F5] uppercase">
          {title}
        </h2>
        <span className="text-[11px] text-[#999999]">{subtitle}</span>
      </div>

      <div className="mt-5 flex h-40 items-end gap-1.5 sm:gap-2">
        {items.map((item) => {
          const hPct = Math.round((item.value / maxVal) * 100);
          const sPct =
            typeof item.secondary === 'number'
              ? Math.round((item.secondary / maxVal) * 100)
              : null;

          return (
            <div
              key={item.label}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
              title={`${item.label}: ${item.value}${
                typeof item.secondary === 'number' ? ` (${item.secondary} burns)` : ''
              }`}
            >
              <div className="relative flex h-full w-full items-end justify-center gap-0.5">
                <div
                  className="w-full max-w-[14px] rounded-t bg-[#FF6A00]/65 transition-all group-hover:bg-[#FFB347]"
                  style={{ height: `${Math.max(item.value > 0 ? 4 : 1, hPct)}%` }}
                />
                {sPct !== null ? (
                  <div
                    className="w-full max-w-[8px] rounded-t bg-[#F5F5F5]/45"
                    style={{ height: `${Math.max(item.secondary ? 4 : 0, sPct)}%` }}
                  />
                ) : null}
              </div>
              <span className="max-w-full truncate text-[9px] text-[#999999]">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function StatsPage() {
  const [token, setToken] = useState('');
  const [activeToken, setActiveToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [configNotice, setConfigNotice] = useState('');
  const [data, setData] = useState<StatsResponse | null>(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${SITE_CONFIG.name} — Private Stats`;

    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);

    return () => {
      document.title = previousTitle;
      document.head.removeChild(meta);
    };
  }, []);

  const fetchStats = async (bearer: string) => {
    setLoading(true);
    setError('');
    setConfigNotice('');

    try {
      const response = await fetch('/api/stats', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${bearer}`,
        },
        cache: 'no-store',
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setConfigNotice(
          'Private /stats API is only active on Vercel deployments (or `vercel dev`). In pure static mode, view metrics in your Vercel Web Analytics dashboard.'
        );
        setData(null);
        return;
      }

      const payload = (await response.json()) as StatsResponse & { error?: string };

      if (response.status === 401) {
        setError('Invalid access token.');
        setActiveToken('');
        setData(null);
        return;
      }

      if (response.status === 503 || payload.configured === false) {
        setConfigNotice(
          payload.reason ||
            'Custom aggregate stats storage is not configured. Use Vercel Web Analytics or configure STATS_ACCESS_TOKEN and Upstash Redis.'
        );
        setData(null);
        return;
      }

      if (!response.ok) {
        setError(payload.error || 'Unable to load stats right now.');
        return;
      }

      setActiveToken(bearer);
      setData(payload);
    } catch {
      setError('Could not connect to /api/stats.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) {
      setError('Enter your STATS_ACCESS_TOKEN to continue.');
      return;
    }
    void fetchStats(trimmed);
  };

  const handleLock = () => {
    setToken('');
    setActiveToken('');
    setData(null);
    setError('');
  };

  return (
    <main className="min-h-[100dvh] bg-[#080808] px-5 py-8 text-[#F5F5F5] sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-[11px] tracking-[0.24em] text-[#FF6A00] uppercase">
              {SITE_CONFIG.name} · Private Operations
            </p>
            <h1 className="font-display mt-1 text-3xl font-semibold">Aggregate Metrics</h1>
          </div>

          <div className="flex items-center gap-3">
            {activeToken ? (
              <>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void fetchStats(activeToken)}
                  className="rounded-lg border border-white/15 bg-[#121212] px-3.5 py-2 text-xs text-[#F5F5F5] hover:border-[#FF6A00]/60 disabled:opacity-50"
                >
                  {loading ? 'Refreshing...' : 'Refresh'}
                </button>
                <button
                  type="button"
                  onClick={handleLock}
                  className="rounded-lg border border-white/10 px-3.5 py-2 text-xs text-[#999999] hover:text-[#F5F5F5]"
                >
                  Lock
                </button>
              </>
            ) : null}
          </div>
        </header>

        {!data?.totals ? (
          <section className="mx-auto mt-10 max-w-md rounded-2xl border border-white/10 bg-[#121212] p-6">
            <h2 className="text-sm font-semibold tracking-[0.16em] uppercase">
              Protected Access
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#999999]">
              This dashboard displays strictly anonymous aggregate counts only. No user notes,
              personal details, or visitor identities are ever collected or stored.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="stats-token" className="block text-xs text-[#999999]">
                  Access Token
                </label>
                <input
                  id="stats-token"
                  type="password"
                  autoComplete="off"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Enter STATS_ACCESS_TOKEN"
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-[#F5F5F5] placeholder:text-[#999999]/50 focus:border-[#FF6A00] focus:outline-none"
                />
              </div>

              {error ? (
                <p role="alert" className="text-xs text-[#FFB347]">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg border border-[#FF6A00]/75 bg-[#FF6A00]/20 py-2.5 text-xs font-semibold tracking-[0.2em] uppercase transition-colors hover:bg-[#FF6A00]/30 disabled:opacity-60"
              >
                {loading ? 'Verifying...' : 'Unlock Stats'}
              </button>
            </form>

            {configNotice ? (
              <div className="mt-5 rounded-xl border border-[#FFB347]/30 bg-black/40 p-4 text-xs leading-relaxed text-[#999999]">
                <p className="font-semibold text-[#FFB347]">Setup Required for Custom Store</p>
                <p className="mt-1.5">{configNotice}</p>
                <p className="mt-2">
                  Primary source of truth: enable <strong>Vercel Web Analytics</strong> in your
                  Vercel Project Dashboard for privacy-compliant unique visitors, page views, daily
                  &amp; hourly traffic, referrers, and custom burn/download/share events.
                </p>
              </div>
            ) : null}
          </section>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Primary KPIs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Total Visits', value: data.totals.visits },
                { label: 'Burn Clicks', value: data.totals.burnClicked },
                { label: 'Completed Burns', value: data.totals.burnCompleted },
                { label: 'MP4 Videos', value: data.totals.mp4Downloaded || 0 },
                { label: 'PNG Downloads', value: data.totals.pngDownloaded },
                { label: 'Share Button Clicks', value: data.totals.shareClicked },
                { label: 'Native Share Attempts', value: data.totals.nativeShareAttempted },
                { label: 'Native Share Completed', value: data.totals.nativeShareCompleted },
                { label: 'Copy Link Clicks', value: data.totals.copyLinkClicked },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-white/10 bg-[#121212] p-4"
                >
                  <p className="text-[11px] text-[#999999]">{stat.label}</p>
                  <p className="font-display mt-1 text-3xl font-semibold text-[#F5F5F5]">
                    {stat.value.toLocaleString()}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#121212] px-4 py-3 text-xs text-[#999999]">
              <strong className="text-[#F5F5F5]">Unique Visitors:</strong> To uphold strict
              zero-cookie / zero-fingerprinting guarantees, unique visitor counts are measured by{' '}
              <strong className="text-[#FFB347]">Vercel Web Analytics</strong> in your Vercel
              Project Dashboard rather than stored in custom counters.
            </div>

            {/* Charts */}
            <div className="grid gap-4 lg:grid-cols-2">
              {data.daily ? (
                <BarChart
                  title="Daily Traffic (UTC)"
                  subtitle="Orange = visits · White = completed burns"
                  items={data.daily.map((d) => ({
                    label: d.date.slice(5),
                    value: d.visits,
                    secondary: d.burnCompleted,
                  }))}
                />
              ) : null}

              {data.hourly ? (
                <BarChart
                  title="Hourly Traffic (Last 24h UTC)"
                  subtitle="Visits per hour"
                  items={data.hourly.map((h) => ({
                    label: h.label.slice(0, 2),
                    value: h.visits,
                  }))}
                />
              ) : null}
            </div>

            {/* Daily Table & Referrers */}
            <div className="grid gap-4 lg:grid-cols-2">
              {data.daily ? (
                <div className="rounded-xl border border-white/10 bg-[#121212] p-5">
                  <h2 className="text-xs font-semibold tracking-[0.18em] uppercase">
                    Daily Breakdown
                  </h2>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-[#999999]">
                          <th className="py-2 pr-3 font-medium">Date</th>
                          <th className="py-2 pr-3 font-medium">Visits</th>
                          <th className="py-2 pr-3 font-medium">Burns</th>
                          <th className="py-2 pr-3 font-medium">PNGs</th>
                          <th className="py-2 font-medium">Shares</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...data.daily].reverse().map((row) => (
                          <tr key={row.date} className="border-b border-white/5 text-[#F5F5F5]/90">
                            <td className="py-2 pr-3 text-[#999999]">{row.date}</td>
                            <td className="py-2 pr-3">{row.visits}</td>
                            <td className="py-2 pr-3">{row.burnCompleted}</td>
                            <td className="py-2 pr-3">{row.downloads}</td>
                            <td className="py-2">{row.shareClicks}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              <div className="rounded-xl border border-white/10 bg-[#121212] p-5">
                <h2 className="text-xs font-semibold tracking-[0.18em] uppercase">
                  Referring Sources
                </h2>
                {data.referrers && data.referrers.length > 0 ? (
                  <ul className="mt-3 divide-y divide-white/5 text-xs">
                    {data.referrers.map((ref) => (
                      <li key={ref.source} className="flex items-center justify-between py-2.5">
                        <span className="text-[#F5F5F5]/90">{ref.source}</span>
                        <span className="font-medium text-[#FFB347]">
                          {ref.visits.toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-[#999999]">No referrer visits recorded yet.</p>
                )}
              </div>
            </div>

            {data.generatedAt ? (
              <p className="text-right text-[11px] text-[#999999]/70">
                Updated {new Date(data.generatedAt).toUTCString()}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}
