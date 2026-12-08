/** Cached signed URLs must be refreshed before replaying them into public images. */
export function cachedMediaIsFresh(media: {
  image_url?: string | null; mobile_image_url?: string | null;
  src_set?: string | null; mobile_src_set?: string | null;
  original_url?: string | null; mobile_original_url?: string | null;
}, now = Date.now()): boolean {
  return [media.image_url, media.mobile_image_url, media.src_set, media.mobile_src_set,
    media.original_url, media.mobile_original_url].every(value => {
    if (!value) return true;
    const expirations = Array.from(value.matchAll(/[?&]expires=(\d+)/gi), match => Number(match[1]) * 1000);
    return expirations.every(expires => Number.isFinite(expires) && expires > now + 60_000);
  });
}
