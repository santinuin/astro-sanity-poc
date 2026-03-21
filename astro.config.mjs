import { defineConfig } from 'astro/config';
// @sanity/astro ships both CJS (.js) and ESM (.mjs). When Vite's SSR module
// runner resolves the CJS file, the default import becomes the module.exports
// object { default: fn, useSanityClient }. The interop guard below ensures
// `sanity` is always the actual integration factory function.
import _sanityPkg from '@sanity/astro';
const sanity = /** @type {Function} */ (_sanityPkg.default ?? _sanityPkg);
import react from '@astrojs/react';
import { loadEnv } from 'vite';

// Load env vars at config time so the integration receives them even before
// Vite's own env injection runs (required for static SSG builds).
const {
  PUBLIC_SANITY_PROJECT_ID,
  PUBLIC_SANITY_DATASET,
} = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

export default defineConfig({
  // ─── SSG: 100% static output, no server runtime ───────────────────────────
  output: 'static',

  integrations: [
    sanity({
      projectId: PUBLIC_SANITY_PROJECT_ID,
      dataset: PUBLIC_SANITY_DATASET,
      // useCdn: false → always fetch fresh data from the API at build time
      useCdn: false,
      apiVersion: '2024-01-01',
      // Only serve published content (never drafts) at build time
      perspective: 'published',
      // NOTE: studioBasePath is intentionally omitted.
      // @sanity/astro injects the Studio route with `prerender: false`, which
      // forces Astro into hybrid/server mode and requires an adapter — this
      // breaks `output: 'static'`.
      // For a 100% static build the Studio is accessed via:
      //   • locally:    bunx sanity dev  →  http://localhost:3333
      //   • production: sanity.io/manage (hosted Sanity dashboard)
      // Extension point: to embed the Studio, switch to `output: 'hybrid'`,
      // install @astrojs/netlify, and re-add `studioBasePath: '/studio'`.
    }),
    // @astrojs/react is kept as a dependency for potential future Studio
    // embedding or other React-based Astro islands.
    react(),
  ],

  image: {
    // Allow Astro's <Image> to download and optimise remote Sanity images at
    // build time. The resulting <img> tags will reference /_astro/... paths,
    // never cdn.sanity.io, satisfying the build-time-only data strategy.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
      },
    ],
  },
});
