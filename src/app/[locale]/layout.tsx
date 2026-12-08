import { notFound } from 'next/navigation';
import { IntlProvider } from '@/i18n/IntlProvider';
import { getCatalogFallbacks, getMessages, isLocale } from '@/i18n/getMessages';
import { locales } from '@/i18n/config';
import { AuthProvider } from '@/lib/auth-context';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { CmsProvider } from '@/components/cms/CmsProvider';
import { PublicCmsRoute } from '@/components/cms/PublicCmsRoute';
import { CmsToolbar } from '@/components/cms/CmsToolbar';
import { headers } from 'next/headers';
import { publicPath } from '@/lib/seo';
import { readPageSeo } from '@/lib/seo-server';

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const messages = getMessages(locale);
  const route = (await headers()).get('x-site-path');
  const page = route ? publicPath(route) : null;
  // Reuse the same memoized public read as metadata. Only published public
  // content crosses this boundary; edit permissions still require verification.
  const [content, globalContent] = page === null ? [null, null] : await Promise.all([readPageSeo(page, locale), readPageSeo('global', locale)]);
  const initialData = route && page !== null && content ? { page: page || 'home', route, locale,
    globalComplete: !!globalContent,
    content: {...content, content_blocks: [...new Map([...(globalContent?.content_blocks ?? []), ...(content.content_blocks ?? [])].map(block=>[block.key,block])).values()]},
  } : undefined;

  return (
    <IntlProvider locale={locale} serializedMessages={Object.fromEntries(Object.entries(messages).map(([key, value]) => [key, JSON.stringify(value)]))} catalogFallbacks={getCatalogFallbacks(messages)}>
      <ToastProvider>
        <AuthProvider>
          <CmsProvider initialData={initialData}>
            <PublicCmsRoute />
            <CmsToolbar />
            {children}
          </CmsProvider>
        </AuthProvider>
      </ToastProvider>
    </IntlProvider>
  );
}
