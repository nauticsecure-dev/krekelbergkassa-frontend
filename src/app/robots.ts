import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  if (process.env.SITE_INDEXABLE !== 'true') return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/*/admin', '/*/dashboard', '/*/feed', '/*/planning', '/*/login', '/*/signup', '/*/forgot-password', '/*/portal/'] },
    sitemap: siteOrigin() + '/sitemap.xml',
  };
}
