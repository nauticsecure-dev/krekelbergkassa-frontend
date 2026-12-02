'use client';
import { TranslatedText } from '@/components/cms/TranslatedText';

import * as React from 'react';
import Link from 'next/link';
import {
  Anchor,
  ArrowRight,
  Calendar,
  Droplets,
  Hammer,
  MapPin,
  Phone,
  Plus,
  Ship,
  Warehouse,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useIntl } from '@/i18n/IntlProvider';
import { CompanyText, useCompanyInfo } from '@/components/cms/CompanyText';
import { cn } from '@/lib/cn';
import { useQuery } from '@/lib/hooks/useAsync';
import {
  serviceCatalogService,
  type ServiceCatalogService,
} from '@/lib/services';
import { useCms, useRegisterCmsPage } from '@/components/cms/CmsProvider';
import { EditableText } from '@/components/cms/EditableText';
import { EditableImage } from '@/components/cms/EditableImage';
import { ServicePricing, YARD_SERVICES, type YardService } from '@/components/site/ServicePricing';
import { EditSafeLink } from '@/components/cms/EditSafeLink';

const CMS_PAGE = 'diensten';

interface ServiceSection {
  key: string;
  href: string;
  image: string;
  icon: React.ComponentType<{ className?: string }>;
  ctaPrimary: 'crane' | 'sale' | 'detail';
}

const SECTIONS: ServiceSection[] = [
  { key: 'crane',      href: '/kraanafspraak',           image: '/img/krek/kranen-hero.webp',   icon: Ship,      ctaPrimary: 'crane' },
  { key: 'wash',       href: '/diensten/afspuiten',      image: '/img/krek/portaalkraan.webp',  icon: Droplets,  ctaPrimary: 'detail' },
  { key: 'storage',    href: '/diensten/winterstalling', image: '/img/krek/winterstalling.webp',icon: Warehouse, ctaPrimary: 'detail' },
  { key: 'diy',        href: '/diensten/zelf-werken',    image: '/img/krek/werkzaamheden.webp', icon: Hammer,    ctaPrimary: 'detail' },
  { key: 'hall',       href: '/contact',                 image: '/img/krek/halverhuur.webp',    icon: Wrench,    ctaPrimary: 'detail' },
  { key: 'brokerage',  href: '/verkoop',                 image: '/img/krek/verkoop-schip.webp', icon: Anchor,    ctaPrimary: 'sale' },
];

const FAQS = ['faq1', 'faq2', 'faq3', 'faq4', 'faq5'] as const;

/** A service-catalog group with its public, visible services (Trello #100). */
interface LiveGroup {
  id?: string;
  key: string;
  name: string;
  services: ServiceCatalogService[];
}

/**
 * Group the flat list of catalog services by their `group`, keeping only
 * publicly visible entries. Returns `null` when there is nothing renderable
 * so the page can fall back to the static {@link SECTIONS} content.
 */
function groupLiveServices(services: ServiceCatalogService[] | undefined): LiveGroup[] | null {
  if (!services?.length) return null;
  const order: string[] = [];
  const byKey = new Map<string, LiveGroup>();

  for (const svc of services) {
    // Respect the public visibility flag when present; otherwise assume public.
    if (svc.visibility?.public === false) continue;
    const groupName = svc.group?.name?.trim();
    const key = svc.group?.code?.trim() || groupName || 'overig';
    let group = byKey.get(key);
    if (!group) {
      group = { id: svc.group?.id, key, name: groupName || svc.name || key, services: [] };
      byKey.set(key, group);
      order.push(key);
    }
    group.services.push(svc);
  }

  const groups = order
    .map((key) => byKey.get(key)!)
    .filter((g) => g.services.length > 0);
  return groups.length ? groups : null;
}

export default function DienstenPage() {
  const companyInfo = useCompanyInfo();
  const { t, locale } = useIntl();
  useRegisterCmsPage(CMS_PAGE);
  const [active, setActive] = React.useState<YardService>('kranen');
  const [openFaq, setOpenFaq] = React.useState<string | null>('faq1');

  // Trello #100: drive the service overview from the shared product DB, falling
  // back to the static SECTIONS content when the API is empty or unreachable.
  const catalogQuery = useQuery([locale], () =>
    serviceCatalogService.services(undefined, locale).then((res) => res.services),
  );
  const liveGroups = React.useMemo(
    () => groupLiveServices(catalogQuery.data ?? undefined),
    [catalogQuery.data],
  );

  return (
    <>
      {/* ───────── Hero ───────── */}
      <section className="relative isolate overflow-hidden bg-[#06223e]">
        <div className="absolute inset-y-0 right-0 w-full overflow-hidden sm:w-[66%] sm:[mask-image:linear-gradient(to_right,transparent,black_26%)]">
          <EditableImage
            blockKey="diensten.hero.image"
            page={CMS_PAGE}
            fallbackSrc="/img/krek/kranen-hero.webp"
            alt=""
            className="h-full w-full"
            sizes="(min-width: 640px) 66vw, 100vw"
          />
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#04223e_0%,#04223edb_23%,#04223e40_58%,transparent_88%)]" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#f7f9fb] to-transparent" />

        <div className="container-wide pointer-events-none relative pb-8 pt-9 text-white sm:pb-10 sm:pt-10 lg:px-[4.65%]">
          <p className="pointer-events-auto mb-1 text-sm font-bold uppercase tracking-widest">
            <EditableText blockKey="diensten.hero.badge" page={CMS_PAGE} section="hero">
              {t('werf.heroBadge')}
            </EditableText>
          </p>
          <h1 className="heading-display pointer-events-auto max-w-[38rem] text-4xl font-bold leading-none text-white sm:text-5xl">
            <EditableText blockKey="diensten.hero.title" page={CMS_PAGE} section="hero" type="heading">
              {t('werf.heroTitle')}
            </EditableText>
          </h1>
          <div className="pointer-events-auto mt-3 max-w-[30rem] text-white">
            <EditableText blockKey="diensten.hero.subtitle" page={CMS_PAGE} section="hero" type="paragraph">
              {t('werf.heroSubtitle')}
            </EditableText>
          </div>

          <div className="pointer-events-auto mt-6 grid max-w-[42rem] grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {YARD_SERVICES.map(({ code, icon: Icon }) => (
              <button key={code} type="button" aria-pressed={active === code} aria-controls="prijsberekening"
                onClick={() => setActive(code)}
                className={cn('flex min-h-[5.25rem] flex-col items-center justify-center gap-2 rounded-[.875rem] border-2 px-2 py-3 text-center text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300', active === code ? 'border-gold-200 bg-[#102b44]/90 text-gold-100' : 'border-white/50 bg-white/90 text-navy-950 hover:bg-white')}>
                <Icon aria-hidden="true" className={cn('h-7 w-7', active === code ? 'text-gold-300' : 'text-navy-600')} /><TranslatedText textKey={'yardPricing.' + code} />
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="bg-[linear-gradient(180deg,#f7f9fb_0%,#faf7f2_20rem,#f7f9fb_33rem)]">
        <ServicePricing services={catalogQuery.data ?? []} loading={catalogQuery.loading} catalogUnavailable={!!catalogQuery.error}
          active={active} onActiveChange={setActive} cmsPage={CMS_PAGE} />
      </div>

      {/* ───────── Intro paragraph ───────── */}
      <section className="container-wide py-12">
        <div className="mx-auto max-w-3xl text-center text-base leading-relaxed text-navy-700">
          <EditableText blockKey="diensten.intro" page={CMS_PAGE} section="intro" type="long_text">
            {t('werf.intro')}
          </EditableText>
        </div>
      </section>

      {/* ───────── Sections (alternating photo/text) ───────── */}
      <section id="meer-diensten" className="scroll-mt-24 bg-white py-6">
        <div className="container-wide space-y-20">
          {liveGroups ? (
            <div className="space-y-14">
              <div className="mx-auto max-w-2xl text-center">
                <Badge tone="gold" className="mb-3">
                  <TranslatedText textKey={'servicePage.pricesBadge'} />
                </Badge>
                <h2 className="heading-display text-3xl text-navy-900">
                  <TranslatedText textKey={'servicePage.overviewTitle'} />
                </h2>
                <p className="mt-2 text-sm text-navy-500">
                  <TranslatedText textKey={'servicePage.overviewSubtitle'} />
                </p>
              </div>
              {liveGroups.map((group) => (
                <LiveServiceGroup key={group.key} group={group} locale={locale} />
              ))}
            </div>
          ) : catalogQuery.error ? (
            SECTIONS.map((s, i) => (
              <ServiceBlock
                key={s.key}
                flip={i % 2 === 1}
                section={s}
                locale={locale}
                t={t}
              />
            ))
          ) : <p role="status" className="py-8 text-center text-navy-500">{<TranslatedText textKey={catalogQuery.loading ? 'adminNew.common.loading' : 'globalUx.servicesEmpty'} />}</p>}
        </div>
      </section>

      {/* ───────── FAQ accordion ───────── */}
      <section className="container-wide grid gap-10 py-20 lg:grid-cols-[1fr_2fr]">
        <div>
          <Badge tone="marine" className="mb-3">
            <EditableText blockKey="diensten.faq.badge" page={CMS_PAGE} section="faq">
              {t('werf.faqBadge')}
            </EditableText>
          </Badge>
          <h2 className="heading-display text-3xl text-navy-900">
            <EditableText blockKey="diensten.faq.title" page={CMS_PAGE} section="faq" type="heading">
              {t('werf.faqTitle')}
            </EditableText>
          </h2>
          <div className="mt-2 text-sm text-navy-500">
            <EditableText blockKey="diensten.faq.subtitle" page={CMS_PAGE} section="faq" type="paragraph">
              {t('werf.faqSubtitle')}
            </EditableText>
          </div>
          <Link
            href={`/${locale}/faq`}
            className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-navy-900 hover:text-marine-700"
          >
            <TranslatedText textKey={'werf.allFaq'} /> <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="space-y-2">
          {FAQS.map((id) => {
            const open = openFaq === id;
            return (
              <div
                key={id}
                className={cn(
                  'rounded-xl border bg-white transition',
                  open ? 'border-navy-200 shadow-card' : 'border-navy-100 hover:border-navy-200'
                )}
              >
                <button
                  onClick={() => setOpenFaq(open ? null : id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-semibold text-navy-900">
                    <TranslatedText textKey={`werf.faq.${id}.q`} />
                  </span>
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sand-100 text-navy-700 transition',
                      open && 'rotate-45 bg-navy-900 text-white'
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                </button>
                {open ? (
                  <div className="border-t border-navy-100 px-5 py-4 text-sm leading-relaxed text-navy-600">
                    <EditableText blockKey={`diensten.faq.${id}.a`} page={CMS_PAGE} section="faq" type="long_text">
                      {t(`werf.faq.${id}.a`)}
                    </EditableText>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* ───────── Maak een afspraak (footer CTA) ───────── */}
      <section className="container-wide pb-20">
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
          <div className="grid gap-0 lg:grid-cols-[1.1fr_1fr]">
            <div className="relative aspect-[5/3] overflow-hidden lg:aspect-auto">
              <EditableImage
                blockKey="diensten.cta.image"
                page={CMS_PAGE}
                fallbackSrc="/img/krek/jachthaven.webp"
                alt="Jachthaven Krekelberg Nautic"
                className="h-full w-full"
              />
            </div>
            <div className="p-8 sm:p-10">
              <Badge tone="navy" className="mb-3">
                <EditableText blockKey="diensten.cta.badge" page={CMS_PAGE} section="cta">
                  {t('werf.ctaBadge')}
                </EditableText>
              </Badge>
              <h2 className="heading-display text-3xl text-navy-900">
                <EditableText blockKey="diensten.cta.title" page={CMS_PAGE} section="cta" type="heading">
                  {t('werf.ctaTitle')}
                </EditableText>
              </h2>
              <div className="mt-2 text-sm leading-relaxed text-navy-600">
                <EditableText blockKey="diensten.cta.body" page={CMS_PAGE} section="cta" type="long_text">
                  {t('werf.ctaBody')}
                </EditableText>
              </div>
              <ul className="mt-5 space-y-2.5 text-sm text-navy-700">
                <li className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-marine-700" />
                  <CompanyText field="address" />
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-marine-700" />
                  <EditSafeLink href={companyInfo.phoneHref} className="hover:text-navy-900">
                    <CompanyText field="phone" />
                  </EditSafeLink>
                </li>
              </ul>
              <div className="mt-6 flex flex-wrap gap-2">
                <EditSafeLink
                  href={`/${locale}/kraanafspraak`}
                  button={{ variant: "primary", rightIcon: <ArrowRight className="h-4 w-4" /> }}
                >
                  <EditableText blockKey="diensten.cta.plan" page={CMS_PAGE} section="cta">
                    {t('werf.ctaPlan')}
                  </EditableText>
                </EditSafeLink>
                <EditSafeLink
                  href={`/${locale}/contact`}
                  button={{ variant: "outline", leftIcon: <Calendar className="h-4 w-4" /> }}
                >
                  <EditableText blockKey="diensten.cta.contact" page={CMS_PAGE} section="cta">
                    {t('werf.ctaContact')}
                  </EditableText>
                </EditSafeLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function ServiceBlock({
  section,
  flip,
  locale,
  t,
}: {
  section: ServiceSection;
  flip: boolean;
  locale: string;
  t: (key: string) => string;
}) {
  const Icon = section.icon;

  const primaryHref =
    section.ctaPrimary === 'crane'
      ? `/${locale}/kraanafspraak`
      : section.ctaPrimary === 'sale'
        ? 'https://www.schepenkring.nl/aanbod-boten/?kantoor=Roermond'
        : `/${locale}${section.href}`;

  const isExternal = primaryHref.startsWith('http');

  return (
    <article
      id={section.key}
      className="grid scroll-mt-24 gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center"
    >
      <EditableImage
        blockKey={`diensten.service.${section.key}.image`}
        page={CMS_PAGE}
        fallbackSrc={section.image}
        alt={t(`werf.s.${section.key}.title`)}
        className={cn(
          'aspect-[5/4] w-full overflow-hidden rounded-2xl bg-cover bg-center shadow-card',
          flip && 'lg:order-2'
        )}
      />
      <div className={cn(flip && 'lg:order-1')}>
        <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-marine-50 text-marine-700">
          <Icon className="h-5 w-5" />
        </div>
        <h2 className="heading-display text-3xl text-navy-900 sm:text-4xl">
          <TranslatedText textKey={`werf.s.${section.key}.title`} />
        </h2>
        <p className="mt-4 leading-relaxed text-navy-600">
          <TranslatedText textKey={`werf.s.${section.key}.p1`} />
        </p>
        <p className="mt-3 leading-relaxed text-navy-600">
          <TranslatedText textKey={`werf.s.${section.key}.p2`} />
        </p>
        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {(['b1', 'b2', 'b3', 'b4'] as const).map((b) => (
            <li key={b} className="flex items-start gap-2 text-sm text-navy-700">
              <span
                aria-hidden
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500"
              />
              <TranslatedText textKey={`werf.s.${section.key}.${b}`} />
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          {isExternal ? (
            <a href={primaryHref} target="_blank" rel="noreferrer">
              <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                <TranslatedText textKey={`werf.s.${section.key}.cta`} />
              </Button>
            </a>
          ) : (
            <Link href={primaryHref}>
              <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                <TranslatedText textKey={`werf.s.${section.key}.cta`} />
              </Button>
            </Link>
          )}
          <Link href={`/${locale}${section.href}`}>
            <Button variant="outline"><TranslatedText textKey={'werf.more'} /></Button>
          </Link>
        </div>
      </div>
    </article>
  );
}

function LiveServiceGroup({
  group,
  locale,
}: {
  group: LiveGroup;
  locale: string;
}) {
  const { isCmsEditing } = useCms();
  return (
    <article id={'service-' + group.key} className="scroll-mt-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h3 className="heading-display text-2xl text-navy-900 sm:text-3xl">{group.id
          ? <EditableText blockKey={`catalog.product_group.${group.id}.title`} page={CMS_PAGE} section="catalog">{group.name}</EditableText>
          : group.name}</h3>
        <Link
          href={`/${locale}/kraanafspraak`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-navy-900 hover:text-marine-700"
        >
          <TranslatedText textKey={'werf.ctaPlan'} /> <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {group.services.map((svc) => {
          const name = svc.name ?? svc.code;
          const title = svc.id ? <EditableText blockKey={`catalog.product.${svc.id}.title`} page={CMS_PAGE} section="catalog">{name}</EditableText> : name;
          return (
            <Card key={svc.code} className="flex flex-col p-6">
              <h4 className="text-base font-semibold text-navy-900">
                {svc.slug ? <EditSafeLink href={`/${locale}/diensten/${encodeURIComponent(svc.slug)}`} className="hover:text-marine-700">{title}</EditSafeLink> : title}
              </h4>
              {svc.description || (isCmsEditing && svc.id) ? (
                <p className="mt-1.5 text-sm leading-relaxed text-navy-500">
                  {svc.id ? <EditableText blockKey={`catalog.product.${svc.id}.tagline`} page={CMS_PAGE} section="catalog">{svc.description}</EditableText> : svc.description}
                </p>
              ) : null}

            </Card>
          );
        })}
      </div>
    </article>
  );
}
