import type { MetadataRoute } from 'next';
import { languageAlternates, publicPages } from '@/lib/seo';
import { readPageSeo, readPublicLocales, readPublicCatalogPages } from '@/lib/seo-server';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (process.env.SITE_INDEXABLE !== 'true') return [];
  const [{ enabled, defaultLocale }, catalogPages] = await Promise.all([readPublicLocales(), readPublicCatalogPages()]);
  const inventory = [...new Set([...publicPages, ...catalogPages])];
  const pages = await Promise.all(inventory.map(async page => {
    const content = await Promise.all(enabled.map(locale => readPageSeo(page, locale)));
    const indexable = enabled.filter((_, i) => !content[i]?.seo?.robots?.includes('noindex') && !content[i]?.seo?.canonical_url);
    const languages = languageAlternates(page, indexable, defaultLocale);
    return indexable.map(locale => ({ url: languages[locale], alternates: { languages } }));
  }));
  return pages.flat();
}
