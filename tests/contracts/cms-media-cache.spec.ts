import { test, expect } from '@playwright/test';
import { cachedMediaIsFresh } from '../../src/components/cms/media-cache';

test('expired and soon-expiring signed media cannot be replayed from session cache', () => {
  const now = 1_800_000_000_000;
  expect(cachedMediaIsFresh({ image_url: '/storage/image.webp' }, now)).toBe(true);
  expect(cachedMediaIsFresh({ image_url: '/storage/image.webp?expires=1799999999&signature=test' }, now)).toBe(false);
  expect(cachedMediaIsFresh({ image_url: '/storage/image.webp?expires=1800000030&signature=test' }, now)).toBe(false);
  expect(cachedMediaIsFresh({ image_url: '/storage/image.webp?expires=1800086400&signature=test' }, now)).toBe(true);
  expect(cachedMediaIsFresh({ image_url: '/storage/image.webp', mobile_image_url: '/mobile.webp?expires=0&signature=test' }, now)).toBe(false);
  expect(cachedMediaIsFresh({ image_url: '/storage/image.webp', src_set: '/small.webp 320w, /large.webp?expires=1799999999&signature=test 1440w' }, now)).toBe(false);
});
