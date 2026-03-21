import imageUrlBuilder from '@sanity/image-url';
import type { SanityImageSource } from '@sanity/image-url/lib/types/types';
import { sanityClient } from './sanity';

/**
 * Configured imageUrlBuilder instance.
 * Used to construct Sanity CDN URLs, which are then consumed by Astro's
 * <Image> component to download and optimise images at build time.
 *
 * The resulting HTML will reference /_astro/... paths, NOT cdn.sanity.io.
 */
const builder = imageUrlBuilder(sanityClient);

/**
 * Returns a fluid ImageUrlBuilder for chaining (e.g. .width(800).url()).
 *
 * @example
 * const url = urlForImage(post.mainImage).width(1200).format('webp').url();
 * // Pass `url` to <Image src={url} width={1200} height={630} alt="…" />
 */
export function urlForImage(source: SanityImageSource) {
  return builder.image(source);
}

/**
 * Convenience helper: returns a ready-to-use string URL at the given dimensions.
 * Applies auto format selection (WebP where supported by the CDN).
 *
 * Note: The URL points to cdn.sanity.io and is ONLY used as the `src` prop
 * passed to Astro's <Image> component, which downloads and re-optimises it
 * at build time. It never appears verbatim in the final HTML.
 */
export function getImageUrl(
  source: SanityImageSource,
  options: { width?: number; height?: number } = {},
): string {
  let ref = builder.image(source).auto('format');
  if (options.width) ref = ref.width(options.width);
  if (options.height) ref = ref.height(options.height);
  return ref.url();
}
