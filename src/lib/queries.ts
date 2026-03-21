// In @sanity/client v6 the `groq` tag template was extracted to the standalone
// `groq` package (default export in v3.x).
import groq from 'groq';

// ─── Post queries ─────────────────────────────────────────────────────────────

/**
 * All published posts with full data for the Content Collection loader.
 * Sorted newest-first.
 *
 * NOTE: images are returned as reference stubs { asset: { _ref, _type } }.
 * Do NOT use `asset->` here — it dereferences the asset into a full document
 * which breaks the Zod schema in content.config.ts and is unnecessary because
 * @sanity/image-url works with reference stubs.
 */
export const ALL_POSTS_QUERY = groq`
  *[_type == "post" && defined(slug.current)] | order(publishedAt desc) {
    _id,
    title,
    slug,
    publishedAt,
    excerpt,
    mainImage,
    "author": author-> {
      name,
      slug,
      image
    },
    categories[]-> {
      _id,
      title
    },
    body
  }
`;

/**
 * Single post by slug — kept as the source of truth for GROQ syntax.
 * Actual fetching goes through Content Collections (getEntry).
 */
export const POST_BY_SLUG_QUERY = groq`
  *[_type == "post" && slug.current == $slug][0] {
    _id,
    title,
    slug,
    publishedAt,
    excerpt,
    mainImage,
    "author": author-> {
      name,
      slug,
      image
    },
    categories[]-> {
      _id,
      title
    },
    body
  }
`;

// ─── Author queries ───────────────────────────────────────────────────────────

/**
 * All authors with full data for the Content Collection loader.
 */
export const ALL_AUTHORS_QUERY = groq`
  *[_type == "author"] | order(name asc) {
    _id,
    name,
    slug,
    image,
    bio
  }
`;

// ─── Blog index query ─────────────────────────────────────────────────────────

/**
 * Lightweight post list for the /blog index page — omits the heavy `body` field.
 */
export const POST_LIST_QUERY = groq`
  *[_type == "post" && defined(slug.current)] | order(publishedAt desc) {
    _id,
    title,
    slug,
    publishedAt,
    excerpt,
    mainImage,
    "author": author-> {
      name,
      slug
    },
    categories[]-> {
      _id,
      title
    }
  }
`;
