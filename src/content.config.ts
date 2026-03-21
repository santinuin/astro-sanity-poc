/**
 * Astro Content Collections — build-time Sanity loaders
 *
 * Each collection's `loader` function runs ONCE during `astro build` (or `astro dev`).
 * It fetches data from Sanity and returns it as a plain array of objects with an `id`
 * field. Astro caches the result; no Sanity calls are made at runtime.
 *
 * Pages access data through `getCollection()` and `getEntry()` from 'astro:content',
 * never through direct sanityClient calls.
 */
import { defineCollection, z } from 'astro:content';
import { sanityClient } from './lib/sanity';
import { ALL_POSTS_QUERY, ALL_AUTHORS_QUERY } from './lib/queries';

// ─── Shared sub-schemas ───────────────────────────────────────────────────────

const SanityAssetSchema = z.object({
  _id: z.string(),
  _type: z.string(),
  url: z.string().optional(),
  metadata: z
    .object({
      dimensions: z
        .object({ width: z.number(), height: z.number(), aspectRatio: z.number() })
        .optional(),
      lqip: z.string().optional(),
    })
    .optional(),
});

const SanityImageSchema = z.object({
  _type: z.literal('image'),
  asset: z.object({
    _ref: z.string(),
    _type: z.literal('reference'),
  }),
  hotspot: z
    .object({ x: z.number(), y: z.number(), height: z.number(), width: z.number() })
    .optional(),
  alt: z.string().optional(),
  // Resolved asset fields (when using `asset->` in GROQ)
  // asset can be either a reference stub or the fully resolved document
}).catchall(z.unknown());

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
    publishedAt: z.string().optional(),
    excerpt: z.string().optional(),
    mainImage: SanityImageSchema.optional(),
    author: z
      .object({
        name: z.string(),
        slug: SanitySlugSchema.optional(),
        image: SanityImageSchema.optional(),
      })
      .optional(),
    categories: z.array(CategorySchema).optional(),
    // Portable Text — kept as z.array(z.any()) because the PortableText
    // renderer handles the complex nested structure at render time.
    body: z.array(z.any()).optional(),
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
    slug: SanitySlugSchema.optional(),
    image: SanityImageSchema.optional(),
    bio: z.array(z.any()).optional(),
  }),
});

// ─── Exports ──────────────────────────────────────────────────────────────────

export const collections = { posts, authors };
