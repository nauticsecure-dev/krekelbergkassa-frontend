import { PublicChat } from '@/components/site/PublicChat';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { isLocale } from '@/i18n/getMessages';
import { businessSchema, heroImagePreloads, pageMetadata, publicPath, safeJsonLd } from '@/lib/seo';
import { readCatalogTitle, readPageSeo, readPublicLocales } from '@/lib/seo-server';
import { Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { PublicJourneyTracker } from '@/components/site/PublicJourneyTracker';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const page = publicPath((await headers()).get('x-site-path') || `/${locale}`);
  if (page === null || !isLocale(locale)) return { robots: { index: false, follow: false } };
  const [data, config, catalogTitle] = await Promise.all([readPageSeo(page, locale), readPublicLocales(), readCatalogTitle(page, locale)]);
  return pageMetadata(page, locale, data?.seo, config.enabled, config.defaultLocale, catalogTitle);
}

export default async function PublicSiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const path = (await headers()).get('x-site-path') || '/nl';
  const data = await readPageSeo(publicPath(path) || '', path.split('/')[1]);
  return (
    <div className="public-site flex min-h-screen flex-col">
      {heroImagePreloads(data?.media_blocks).map(asset => <link key={asset.href + (asset.media || '')}
        rel="preload" as="image" href={asset.href} imageSrcSet={asset.imageSrcSet}
        imageSizes="100vw" media={asset.media} fetchPriority="high" />)}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(businessSchema(data?.global_settings || {})) }} />
      <PublicChat />
      <PublicJourneyTracker />
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
