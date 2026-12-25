# BURN 2026 — Leave It in 2026

A cinematic, privacy-first digital ritual where visitors can write down what they want to leave behind in 2026, watch it burn organically on a procedural 2D Canvas fire simulation, and download or share a custom `1080 × 1920` story graphic before stepping into 2027.

---

## Core Architecture

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS v4
- **Typography:** Self-hosted Latin subsets via `@fontsource/cormorant-garamond`, `@fontsource/inter`, and `@fontsource/caveat` (zero external Google Fonts requests)
- **Burn List:** Add 1 to 10 items to burn together (memory-only, never stored)
- **Burn Simulation:** Pure HTML5 2D Canvas (`requestAnimationFrame`) with FBM noise burn thresholds, heat-scorch browning, incandescent ember rims, curling slices, underlit smoke plumes, rising ash flakes, motion-streaked sparks, automatic low-power adaptation, and `prefers-reduced-motion` support
- **Share Artwork & Video:** Client-side `9:16` H.264 `.mp4` video generator (WebCodecs + `mp4-muxer` with `MediaRecorder` fallback) and `1080 × 1920` PNG generator (Instagram Stories, Reels & WhatsApp Status safe margins)
- **Analytics & Private Stats:** `@vercel/analytics` for privacy-compliant site metrics, plus optional serverless aggregate-only counters (`api/track.ts`, `api/stats.ts`) protected by `STATS_ACCESS_TOKEN`

---

## Privacy & Data Policy (What Is Collected vs. Never Stored)

### Never Collected or Stored
- **Your written text** is kept strictly in ephemeral React memory during your session and wiped on refresh, tab close, or starting another burn.
- **Zero browser storage for user notes:** never saved to `localStorage`, `sessionStorage`, `IndexedDB`, cookies, URL query strings, or URL hashes.
- **Zero personal data:** no names, emails, phone numbers, IP logging in custom counters, cross-session tracking identifiers, ad trackers, or browser fingerprinting.

### Aggregate Metrics Collected (When Analytics Are Enabled)
When deployed with Vercel Web Analytics (and optionally the custom aggregate store):
- Total website visits and privacy-compliant unique visitor counts (handled by Vercel Web Analytics without cookies or persistent user profiles)
- Aggregate action counts:
  - `burn_clicked`
  - `burn_completed`
  - `png_downloaded`
  - `mp4_downloaded`
  - `share_clicked`
  - `native_share_attempted`
  - `native_share_completed`
  - `copy_link_clicked`
- Daily and hourly aggregate traffic counts
- Sanitized referring hostname (e.g. `instagram.com`, `direct` — never full referrer URLs or query parameters)

The application remains 100% functional even if analytics are blocked or fail.

---

## Local Development

```bash
npm install
npm run dev
```

Run checks and production build:

```bash
npm run typecheck
npm test
npm run build
```

---

## Environment Variables

Copy `.env.example` to `.env.local` for local overrides, or configure these in **Vercel → Project Settings → Environment Variables**:

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `VITE_SITE_URL` | Public (Build + Client) | Recommended | Your canonical custom domain without trailing slash (e.g. `https://burn2026.yourdomain.com`). Controls canonical tags, Open Graph URLs, `sitemap.xml`, share URLs, and PNG artwork domain footer. If omitted on Vercel, build metadata falls back to `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` and runtime falls back to `window.location.origin`. |
| `VITE_ENABLE_CUSTOM_STATS` | Public (Build + Client) | Optional (`false` default) | Set to `true` only if you want to record aggregate counters to `/api/track` for the private `/stats` page. Keep `false` to run purely statically on Vercel CDN + Vercel Web Analytics with zero serverless invocations. |
| `STATS_ACCESS_TOKEN` | Server-only (Never `VITE_`) | Optional (for `/stats`) | Secret passphrase (minimum 12 characters, recommended 24+ random characters) required to unlock `GET /api/stats` via `/stats`. Verified server-side using SHA-256 + `crypto.timingSafeEqual`. |
| `UPSTASH_REDIS_REST_URL` (or `KV_REST_API_URL`) | Server-only | Optional (for `/stats`) | REST URL for Upstash Redis / Vercel KV aggregate counter store. |
| `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_TOKEN`) | Server-only | Optional (for `/stats`) | REST token for Upstash Redis / Vercel KV aggregate counter store. |

---

## Vercel Deployment Guide

### Option A: Pure Static + Vercel Web Analytics (Recommended Default for Traffic Spikes)
1. Push this project to a Git repository (or deploy directly with `npx vercel`).
2. Import the repository in **Vercel → Add New Project** (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
3. Set `VITE_SITE_URL` to your custom domain (e.g. `https://yourdomain.com`).
4. Leave `VITE_ENABLE_CUSTOM_STATS` unset or `false`.
5. In Vercel Project Dashboard, open **Analytics** and click **Enable Web Analytics** (tracks visits, unique visitors, daily/hourly traffic, referrers, and custom events with zero serverless function load).
6. Attach your custom domain under **Settings → Domains** and redeploy once so `index.html` canonical/OG metadata and `sitemap.xml` match your custom domain.

### Option B: Enabling the Private `/stats` Route with Aggregate Counters
1. In Vercel Marketplace / Integrations, add **Upstash Redis** (or connect an existing Upstash Redis REST database) so `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are present in your project environment variables.
2. Add `STATS_ACCESS_TOKEN` in **Vercel → Settings → Environment Variables** (Production & Preview as needed).
3. Set `VITE_ENABLE_CUSTOM_STATS=true` and redeploy.
4. Visit `https://yourdomain.com/stats` (unlisted in public navigation and blocked from crawlers via `robots.txt` and `X-Robots-Tag: noindex, nofollow`) and enter your `STATS_ACCESS_TOKEN`.

---

## High-Traffic & Vercel Plan Limits Check

Before expecting 100,000+ visitors:
- Static files in `dist/` are served directly from Vercel's Edge CDN without invoking serverless functions.
- **Verify your current Vercel plan quotas** prior to launch:
  - **Vercel Web Analytics** includes a monthly event allowance on Hobby vs. Pro plans (exceeding the Hobby allowance can pause or require upgrading analytics event volume).
  - **Bandwidth & Function Invocations:** If `VITE_ENABLE_CUSTOM_STATS=true`, every visit/burn/download/share triggers a lightweight `POST /api/track` function + 1 Upstash Redis `/pipeline` request. Check your active Vercel function invocation quota and Upstash Redis monthly command quota before launch if expecting 100k+ visitors (~400k–600k events depending on completion/share rate). Leaving `VITE_ENABLE_CUSTOM_STATS=false` eliminates all serverless & Redis load while keeping Vercel Web Analytics active.

---

Created by [@priyanshuchaudhary2425](https://www.instagram.com/priyanshuchaudhary2425/).
