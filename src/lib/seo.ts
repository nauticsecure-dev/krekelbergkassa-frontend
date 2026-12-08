import type { Metadata } from 'next';
import { locales, type Locale } from '@/i18n/config';

// Keep public URLs independent of proxy/Host headers and preview deployments.
export function siteOrigin(): string {
  const url = new URL(process.env.SITE_URL || 'https://www.krekelberg-nautic.nl');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('SITE_URL must be a public HTTP(S) origin.');
  return url.origin;
}

export const publicPages = [
  '', 'diensten', 'diensten/winterstalling', 'diensten/afspuiten',
  'diensten/weekje-op-wal', 'diensten/zelf-werken', 'over-ons', 'verkoop',
  'contact', 'faq', 'kraanafspraak', 'voorwaarden', 'privacy', 'cookies',
] as const;

const labels: Record<string, readonly [string, string, string, string]> = {
  '': ['Jachtwerf in Roermond', 'Boatyard in Roermond', 'Bootswerft in Roermond', 'Chantier naval à Roermond'],
  diensten: ['Diensten en tarieven', 'Services and rates', 'Leistungen und Preise', 'Services et tarifs'],
  'diensten/winterstalling': ['Winterstalling', 'Winter storage', 'Winterlager', 'Hivernage'],
  'diensten/afspuiten': ['Boot afspuiten', 'Hull washing', 'Bootsreinigung', 'Nettoyage de coque'],
  'diensten/weekje-op-wal': ['Weekje op de wal', 'Week ashore', 'Eine Woche an Land', 'Une semaine à terre'],
  'diensten/zelf-werken': ['Zelf aan uw boot werken', 'Work on your boat', 'Am eigenen Boot arbeiten', 'Travailler sur votre bateau'],
  'over-ons': ['Over ons', 'About us', 'Über uns', 'À propos'],
  verkoop: ['Bootverkoop en jachtmakelaardij', 'Boat sales and brokerage', 'Bootsverkauf und Yachtvermittlung', 'Vente de bateaux et courtage'],
  contact: ['Contact en openingstijden', 'Contact and opening hours', 'Kontakt und Öffnungszeiten', 'Contact et horaires'],
  faq: ['Veelgestelde vragen', 'Frequently asked questions', 'Häufige Fragen', 'Questions fréquentes'],
  kraanafspraak: ['Kraanafspraak maken', 'Request a boat lift', 'Krantermin anfragen', 'Demander un levage'],
  voorwaarden: ['Algemene voorwaarden', 'Terms and conditions', 'Allgemeine Geschäftsbedingungen', 'Conditions générales'],
  privacy: ['Privacyverklaring', 'Privacy policy', 'Datenschutzerklärung', 'Politique de confidentialité'],
  cookies: ['Cookiebeleid', 'Cookie policy', 'Cookie-Richtlinie', 'Politique de cookies'],
};

export function publicPath(pathname: string): string | null {
  const page = pathname.replace(/^\/(nl|en|de|fr)(?=\/|$)/, '').replace(/^\/|\/$/g, '');
  return publicPages.some(item => item === page) || /^diensten\/[a-z0-9-]+$/.test(page) ? page : null;
}

export function languageAlternates(page: string, enabled: readonly Locale[] = locales, defaultLocale: Locale = 'nl') {
  const path = page ? '/' + page : '';
  return Object.fromEntries([
    ...enabled.map(locale => [locale, `${siteOrigin()}/${locale}${path}`]),
    ['x-default', `${siteOrigin()}/${enabled.includes(defaultLocale) ? defaultLocale : enabled[0]}${path}`],
  ]);
}

export interface PublicSeo {
  title?: string | null; description?: string | null; canonical_url?: string | null;
  robots?: string | null; og_title?: string | null; og_description?: string | null; og_image_url?: string | null;
}

export interface PublicMedia {
  key: string; image_url?: string | null; src_set?: string | null;
  mobile_image_url?: string | null; mobile_src_set?: string | null;
}

/** Match the existing picture sources so the CMS hero downloads before hydration. */
export function heroImagePreloads(media: PublicMedia[] = []) {
  const hero = media.find(item => /\.hero\./.test(item.key));
  if (!hero) return [];
  const imageUrl = (value?: string | null) => value?.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
    ? value : value && /^https?:\/\//i.test(value) ? httpUrl(value) : undefined;
  const desktop = imageUrl(hero.image_url);
  if (!desktop) return [];
  const mobile = imageUrl(hero.mobile_image_url);
  return [
    ...(mobile ? [{ href: mobile, imageSrcSet: hero.mobile_src_set || undefined, media: '(max-width: 767px)' }] : []),
    { href: desktop, imageSrcSet: hero.src_set || undefined, media: mobile ? '(min-width: 768px)' : undefined },
  ];
}

export function publicCatalogPages(services: Array<{ slug?: string | null }>) {
  return [...new Set(services.map(item => item.slug).filter((slug): slug is string =>
    typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug !== 'aanvraag',
  ))].map(slug => 'diensten/' + slug);
}

function httpUrl(value?: string | null): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value, siteOrigin());
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Ignore invalid legacy SEO values. */ }
}

export function pageMetadata(page: string, locale: Locale, seo?: PublicSeo | null, enabled: readonly Locale[] = locales, defaultLocale: Locale = 'nl', catalogTitle?: string | null): Metadata {
  const label = catalogTitle?.trim() || (labels[page] ?? labels.diensten)[locales.indexOf(locale)];
  const suffix = [
    'Bekijk informatie over onze jachtwerf in Roermond en neem contact op met Krekelberg Nautic.',
    'Find information about our boatyard in Roermond and contact Krekelberg Nautic.',
    'Informationen zu unserer Bootswerft in Roermond und Kontakt zu Krekelberg Nautic.',
    'Découvrez notre chantier naval à Roermond et contactez Krekelberg Nautic.',
  ][locales.indexOf(locale)];
  const title = seo?.title?.trim() || `${label} · Krekelberg Nautic`;
  const description = seo?.description?.trim() || `${label}. ${suffix}`;
  const index = process.env.SITE_INDEXABLE === 'true' && !seo?.robots?.includes('noindex');
  const alternates = languageAlternates(page, enabled, defaultLocale);
  const canonical = httpUrl(seo?.canonical_url) || `${siteOrigin()}/${locale}${page ? '/' + page : ''}`;
  const image = httpUrl(seo?.og_image_url);
  return {
    title: { absolute: title }, description,
    alternates: { canonical, languages: alternates },
    robots: { index, follow: !seo?.robots?.includes('nofollow') },
    openGraph: {
      type: 'website', siteName: 'Krekelberg Nautic', url: canonical,
      locale: { nl: 'nl_NL', en: 'en_GB', de: 'de_DE', fr: 'fr_FR' }[locale],
      title: seo?.og_title?.trim() || title, description: seo?.og_description?.trim() || description,
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}

export function businessSchema(settings: Record<string, unknown>) {
  // Only use canonical CMS facts; missing address/telephone are never fabricated.
  const text = (key: string) => typeof settings[key] === 'string' && settings[key] ? settings[key] as string : undefined;
  return {
    '@context': 'https://schema.org', '@type': 'LocalBusiness', '@id': siteOrigin() + '/#business',
    name: text('company.name') || 'Krekelberg Nautic', url: siteOrigin(),
    telephone: text('company.phone'), email: text('company.email'),
    address: text('company.address.street') ? {
      '@type': 'PostalAddress', streetAddress: text('company.address.street'),
      postalCode: text('company.address.postal_code'), addressLocality: text('company.address.city'),
      addressCountry: text('company.address.country'),
    } : undefined,
  };
}

export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
