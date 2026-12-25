import { track as vercelTrack } from '@vercel/analytics';

/**
 * Strict allowlist of aggregate events.
 * By design, this module NEVER accepts written note text, names, or identifiers.
 */
export type AnalyticsEventName =
  | 'visit'
  | 'burn_clicked'
  | 'burn_completed'
  | 'png_downloaded'
  | 'mp4_downloaded'
  | 'share_clicked'
  | 'native_share_attempted'
  | 'native_share_completed'
  | 'copy_link_clicked';

const CUSTOM_STATS_ENABLED =
  import.meta.env.VITE_ENABLE_CUSTOM_STATS === 'true';

function getSanitizedReferrerDomain(): string {
  if (typeof document === 'undefined' || !document.referrer) {
    return 'direct';
  }
  try {
    const refUrl = new URL(document.referrer);
    const hostname = refUrl.hostname.toLowerCase().replace(/^www\./, '');
    if (!hostname) return 'direct';
    if (
      typeof window !== 'undefined' &&
      hostname === window.location.hostname.toLowerCase().replace(/^www\./, '')
    ) {
      return 'direct';
    }
    return hostname.slice(0, 80);
  } catch {
    return 'direct';
  }
}

function sendToCustomAggregateCounter(event: AnalyticsEventName): void {
  if (!CUSTOM_STATS_ENABLED || typeof window === 'undefined') {
    return;
  }

  const payload = JSON.stringify({
    event,
    referrer: event === 'visit' ? getSanitizedReferrerDomain() : undefined,
  });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/track', blob);
      if (sent) return;
    }

    void fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Analytics must never interrupt the ritual experience.
    });
  } catch {
    // Fail silently.
  }
}

export function trackEvent(event: AnalyticsEventName): void {
  try {
    if (event !== 'visit') {
      vercelTrack(event);
    }
  } catch {
    // Vercel Analytics may be blocked by content blockers; continue gracefully.
  }

  sendToCustomAggregateCounter(event);
}
