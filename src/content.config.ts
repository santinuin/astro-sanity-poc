/**
 * Astro Content Collections — build-time Sanity loaders
 *
 * Each collection's `loader` function runs ONCE during `astro build` (or `astro dev`).
 * It fetches data from Sanity and returns it as a plain array of objects with an `id`
 * field. Astro caches the result; no Sanity calls are made at runtime.
 *
 * Pages access data through `getCollection()` and `getEntry()` from 'astro:content',
 * never through direct sanityClient calls.
 *
 * SCHEMA DESIGN NOTES:
 * - Sanity returns `null` (not `undefined`) for empty optional fields.
 *   In JavaScript typeof null === "object", so Zod's .optional() fails.
 *   Use .nullish() for all optional scalar fields (accepts undefined AND null).
 * - Complex nested objects (images, author, body) use z.any() to avoid
 *   strict structural mismatches. Type safety for these is handled at the
 *   page level via the urlForImage() helper and PortableText component.
 */
import { defineCollection, z } from 'astro:content';
import { sanityClient } from './lib/sanity';
import { ALL_POSTS_QUERY, ALL_AUTHORS_QUERY } from './lib/queries';

// ─── Shared sub-schemas ───────────────────────────────────────────────────────

const SanitySlugSchema = z.object({
  _type: z.literal('slug'),
  current: z.string(),
});

const CategorySchema = z.object({
  _id: z.string(),
  title: z.string(),
});

// ─── Posts collection ─────────────────────────────────────────────────────────

const posts = defineCollection({
  /**
   * Custom loader: fetches all published posts from Sanity at build time.
   * The `id` field is set to `slug.current` so Astro routes can use it directly.
   */
  loader: async () => {
    type RawPost = {
      _id: string;
      slug: { _type: 'slug'; current: string };
      [key: string]: unknown;
    };

    const data = await sanityClient.fetch<RawPost[]>(ALL_POSTS_QUERY);

    return data.map((post) => ({
      id: post.slug.current,
      ...post,
    }));
  },

  schema: z.object({
    _id: z.string(),
    title: z.string(),
    slug: SanitySlugSchema,
    // .nullish() = accepts undefined AND null (Sanity returns null for empty fields)
    publishedAt: z.string().nullish(),
    excerpt: z.string().nullish(),
    // z.any() for complex nested objects — structural validation happens at runtime
    // via urlForImage() helper (images) and PortableText component (body)
    mainImage: z.any(),
    author: z.any(),
    categories: z.array(CategorySchema).nullish(),
    body: z.array(z.any()).nullish(),
  }),
});

// ─── Authors collection ───────────────────────────────────────────────────────

const authors = defineCollection({
  loader: async () => {
    type RawAuthor = {
      _id: string;
      slug?: { _type: 'slug'; current: string };
      [key: string]: unknown;
    };

    const data = await sanityClient.fetch<RawAuthor[]>(ALL_AUTHORS_QUERY);

    return data.map((author) => ({
      // Fall back to _id when slug is not set yet (new/draft authors)
      id: author.slug?.current ?? author._id,
      ...author,
    }));
  },

  schema: z.object({
    _id: z.string(),
    name: z.string(),
    slug: SanitySlugSchema.nullish(),
    image: z.any(),
    bio: z.array(z.any()).nullish(),
  }),
});

// ─── Exports ──────────────────────────────────────────────────────────────────

export const collections = { posts, authors };
