import { createClient } from '@sanity/client';

/**
 * Build-time-only Sanity client.
 *
 * Rules that must never change:
 *  - useCdn: false  → fetch directly from the API, not the CDN cache
 *  - perspective: 'published' → only include published documents
 *  - token is server-only (SANITY_API_READ_TOKEN, no PUBLIC_ prefix)
 *
 * This client is used by:
 *  - src/content/config.ts (Content Collection loaders)
 *  - src/lib/image.ts (imageUrlBuilder)
 *
 * It is intentionally NOT imported in any .astro page file.
 * Pages consume data through Astro Content Collections (getCollection / getEntry).
 */
export const sanityClient = createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID,
  dataset: import.meta.env.PUBLIC_SANITY_DATASET,
  // Fixed date version — never use 'latest' to prevent silent breaking changes
  apiVersion: '2024-01-01',
  useCdn: false,
  perspective: 'published',
  // The read token is required to fetch content reliably during build.
  // It is never included in the client-side bundle.
  token: import.meta.env.SANITY_API_READ_TOKEN,
});
