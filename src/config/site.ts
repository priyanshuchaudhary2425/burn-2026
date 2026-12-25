export const SITE_CONFIG = {
  name: 'BURN 2026',
  title: 'Burn 2026 — Leave It in 2026',
  description:
    "A cinematic digital ritual to let go of the things you don't want to carry into 2027. Write it, burn it, and start fresh.",
  mainTagline: 'LEAVE IT IN 2026.',
  supportingTagline: "Some things don't deserve to come with you into 2027.",
  creatorHandle: '@priyanshuchaudhary2425',
  creatorInstagramUrl: 'https://www.instagram.com/priyanshuchaudhary2425/',
  maxItems: 10,
  maxItemLength: 90,
  placeholderExamples: [
    'My overthinking',
    'My fear of failure',
    'That relationship',
    'My bad habits',
    'My regrets',
    'The version of me I outgrew',
  ] as const,
} as const;

function parseConfiguredOrigin(): URL | null {
  const configured = (import.meta.env.VITE_SITE_URL || '').trim();
  if (!configured) return null;
  try {
    const withProtocol = /^https?:\/\//i.test(configured)
      ? configured
      : `https://${configured}`;
    return new URL(withProtocol);
  } catch {
    return null;
  }
}

export function getSiteOrigin(): string {
  const parsed = parseConfiguredOrigin();
  if (parsed) {
    return parsed.origin;
  }
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin;
  }
  return '';
}

export function getDisplayDomain(): string {
  const parsed = parseConfiguredOrigin();
  if (parsed) {
    return parsed.host;
  }
  if (typeof window !== 'undefined') {
    const host = window.location.host;
    const hostname = window.location.hostname;
    if (
      host &&
      hostname !== 'localhost' &&
      hostname !== '127.0.0.1' &&
      hostname !== '0.0.0.0'
    ) {
      return host;
    }
  }
  return '';
}

export function getShareUrl(): string {
  const origin = getSiteOrigin();
  return origin ? `${origin}/` : '';
}

export function getShareMessage(shareUrl = getShareUrl()): string {
  const lines = [
    'I left something behind in 2026.',
    '',
    'What are you leaving behind?',
  ];
  if (shareUrl) {
    lines.push('', shareUrl);
  }
  return lines.join('\n');
}
