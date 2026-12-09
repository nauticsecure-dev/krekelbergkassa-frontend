import 'server-only';
import { cache } from 'react';
import { locales, type Locale } from '@/i18n/config';
import { publicCatalogPages, publicPages } from './seo';
import type { PageContentResponse } from '@/components/cms/CmsProvider';

const backend = () => (process.env.API_PROXY_TARGET || 'http://127.0.0.1:8000').replace(/\/$/, '');

async function read<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${backend()}/api/v1/${path}`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    return response.ok ? await response.json() as T : null;
  } catch { return null; }
}

export const readPageSeo = cache((page: string, locale: string) => read<PageContentResponse>(`cms/page-content?${new URLSearchParams({ page: page || 'home', locale })}`));

export const readPublicCatalogPages = cache(async () => {
  const data = await read<{ services?: Array<{ slug?: string | null }> }>('service-catalog/services?audience=public');
  return publicCatalogPages(data?.services ?? []);
});

export const readCatalogTitle = cache(async (page: string, locale: string) => {
  if (!page.startsWith('diensten/') || publicPages.some(known => known === page)) return null;
  const data = await read<{ page?: { title?: string }; services?: Array<{ name?: string }> }>(
    `service-catalog/pages/${encodeURIComponent(page.slice('diensten/'.length))}?${new URLSearchParams({ locale })}`,
  );
  return data?.page?.title || data?.services?.[0]?.name || null;
});

export const readPublicLocales = cache(async (): Promise<{ enabled: Locale[]; defaultLocale: Locale }> => {
  const config = await read<{ supported_locales?: { code: string; enabled: boolean }[]; default_locale?: string }>('i18n/locales');
  const enabled = config?.supported_locales?.filter(item => item.enabled).map(item => item.code.split('-')[0]).filter((item): item is Locale => locales.includes(item as Locale));
  return { enabled: enabled?.length ? enabled : [...locales], defaultLocale: (config?.default_locale?.split('-')[0] || 'nl') as Locale };
});
