import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function resolveBaseSiteUrl(mode: string): string {
  const env = loadEnv(mode, process.cwd(), '');
  const explicit = (env.VITE_SITE_URL || process.env.VITE_SITE_URL || '').trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }
  const vercelProd = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  const vercelUrl = (process.env.VERCEL_URL || '').trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  return '';
}

function seoMetaPlugin(mode: string): Plugin {
  const baseUrl = resolveBaseSiteUrl(mode);
  let outDir = 'dist';

  return {
    name: 'burn2026-seo-meta',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    transformIndexHtml(html) {
      const ogImageUrl = baseUrl ? `${baseUrl}/og-image.png` : '/og-image.png';
      const canonicalTag = baseUrl
        ? `    <link rel="canonical" href="${baseUrl}/" />\n    <meta property="og:url" content="${baseUrl}/" />`
        : '';

      return html
        .replace('__OG_IMAGE_URL__', ogImageUrl)
        .replace('__TWITTER_IMAGE_URL__', ogImageUrl)
        .replace('    <!-- __CANONICAL_TAGS__ -->', canonicalTag);
    },
    closeBundle() {
      if (!baseUrl) return;
      const target = path.resolve(process.cwd(), outDir, 'sitemap.xml');
      if (!fs.existsSync(path.dirname(target))) return;
      const lastmod = new Date().toISOString().slice(0, 10);
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
      fs.writeFileSync(target, xml, 'utf8');
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), seoMetaPlugin(mode)],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
        },
      },
    },
  },
}));
