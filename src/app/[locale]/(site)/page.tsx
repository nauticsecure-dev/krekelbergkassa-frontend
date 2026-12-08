"use client";
import { DeferredSection } from '@/components/site/DeferredSection';

import Link from "next/link";
import {
  Anchor,
  ArrowRight,
  Award,
  Calendar,
  Clock,
  Droplets,
  Hammer,
  MapPin,
  Phone,
  Ship,
  Warehouse,
  Wrench,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { useIntl } from "@/i18n/IntlProvider";
import { cn } from "@/lib/cn";
import { EditSafeLink } from '@/components/cms/EditSafeLink';
import { CompanyHoursSummary } from '@/components/cms/CompanyHoursSummary';
import { CompanyText, useCompanyInfo } from '@/components/cms/CompanyText';
import { useCms, useRegisterCmsPage } from "@/components/cms/CmsProvider";
import { EditableText } from "@/components/cms/EditableText";
import { EditableImage } from "@/components/cms/EditableImage";
import { EditableHeroCta } from "@/components/cms/EditableHeroCta";
import { EditableCertificationBadge } from "@/components/cms/EditableCertificationBadge";

const CMS_PAGE = "home";

const SERVICES = [
  {
    key: "crane",
    href: "/kraanafspraak",
    img: "/img/krek/kranen-hero.webp",
    icon: Ship,
  },
  {
    key: "wash",
    href: "/diensten/afspuiten",
    img: "/img/krek/portaalkraan.webp",
    icon: Droplets,
  },
  {
    key: "storage",
    href: "/diensten/winterstalling",
    img: "/img/krek/winterstalling.webp",
    icon: Warehouse,
  },
  {
    key: "diy",
    href: "/diensten/zelf-werken",
    img: "/img/krek/werkzaamheden.webp",
    icon: Hammer,
  },
  {
    key: "sale",
    href: "/verkoop",
    img: "/img/krek/verkoop-schip.webp",
    icon: Anchor,
  },
  {
    key: "week",
    href: "/diensten/weekje-op-wal",
    img: "/img/krek/werkzaamheden.webp",
    icon: Calendar,
  },
] as const;

export default function HomePage() {
  const companyInfo = useCompanyInfo();
  const { t, locale } = useIntl();
  const { isCmsEditing } = useCms();
  const editingCards = isCmsEditing;
  useRegisterCmsPage(CMS_PAGE);

  return (
    <div className="public-home">
      {/* ---------- Hero ---------- */}
      <section className="relative isolate overflow-hidden bg-navy-950">
        <div className="absolute inset-0 overflow-hidden">
          <EditableImage defaultStyle={{gradient:'right',gradient_start:0.95,gradient_middle:0.75,gradient_end:0.35}}
            blockKey="home.hero.image"
            page={CMS_PAGE}
            fallbackSrc="/img/krek/werf-hero.webp"
            alt={t("mediaAlt.yard")}
            className="h-full w-full"
          />
        </div>

        <div className="container-wide pointer-events-none relative pb-24 pt-20 text-white sm:pb-32 sm:pt-28 lg:pb-40 lg:pt-36">
          <Badge tone="sand" dot className="pointer-events-auto mb-5">
            <EditableText blockKey="home.hero.badge" page={CMS_PAGE} section="hero">
              {t("home.heroBadge")}
            </EditableText>
          </Badge>
          <h1 className="heading-display pointer-events-auto max-w-2xl text-4xl text-white sm:text-5xl lg:text-6xl">
            <EditableText blockKey="home.hero.title" page={CMS_PAGE} section="hero">
              {t("home.heroTitle")}
            </EditableText>
          </h1>
          <div className="pointer-events-auto mt-4 max-w-xl text-base leading-relaxed text-sand-100/85">
            <EditableText blockKey="home.hero.subtitle" page={CMS_PAGE} section="hero" type="long_text">
              {t("home.heroSubtitle")}
            </EditableText>
          </div>
          <div className="pointer-events-none mt-8 flex w-fit flex-wrap gap-3">
            <EditableHeroCta
              page={CMS_PAGE}
              blockKey="home.hero.cta_primary"
              label={t("home.heroPrimary")}
              href={`/${locale}/verkoop`}
              variant="gold"
              rightIcon={<ArrowRight className="h-4 w-4" />}
            />
            <EditableHeroCta
              page={CMS_PAGE}
              blockKey="home.hero.cta_secondary"
              label={t("home.heroSecondary")}
              href={`/${locale}/diensten`}
              variant="outline"
              className="border-white/30 bg-white/5 text-white hover:bg-white/10"
            />
          </div>

          <div className="pointer-events-auto mt-12 flex w-fit max-w-3xl flex-wrap items-center gap-x-7 gap-y-3 text-sm text-sand-100/80">
            <Trust icon={Award}>
              <EditableText blockKey="home.trust.experience" page={CMS_PAGE} section="trust">
                {t("home.trustExperience")}
              </EditableText>
            </Trust>
            <Trust icon={Ship}>
              <EditableText blockKey="home.trust.crane" page={CMS_PAGE} section="trust">
                {t("home.trustCrane")}
              </EditableText>
            </Trust>
            <Trust icon={Warehouse}>
              <EditableText blockKey="home.trust.storage" page={CMS_PAGE} section="trust">
                {t("home.trustStorage")}
              </EditableText>
            </Trust>
            <Trust icon={Anchor}>
              <EditableText blockKey="home.trust.sale" page={CMS_PAGE} section="trust">
                {t("home.trustSale")}
              </EditableText>
            </Trust>
          </div>
        </div>
      </section>

      {/* ---------- Stats strip (overlapping cards) ---------- */}
      {/* <section className="container-wide mt-12 grid gap-4 sm:grid-cols-3 lg:mt-16">
        <StatCard big="52" label={t("home.stats.years")} />
        <StatCard big="200+" label={t("home.stats.storage")} />
        <StatCard big="30 t" label={t("home.stats.crane")} />
      </section> */}

      {/* ---------- Diensten grid ---------- */}
      <DeferredSection>{() => <section className="container-wide py-20">
        <div className="mb-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <Badge tone="gold" className="mb-3">
              <EditableText blockKey="home.services.badge" page={CMS_PAGE} section="services">
                {t("home.servicesBadge")}
              </EditableText>
            </Badge>
            <h2 className="heading-display text-3xl text-navy-900 sm:text-4xl">
              <EditableText blockKey="home.services.title" page={CMS_PAGE} section="services">
                {t("home.servicesTitle")}
              </EditableText>
            </h2>
            <div className="mt-2 max-w-xl text-sm text-navy-500">
              <EditableText blockKey="home.services.subtitle" page={CMS_PAGE} section="services" type="long_text">
                {t("home.servicesSubtitle")}
              </EditableText>
            </div>
          </div>
          <EditableHeroCta
            page={CMS_PAGE}
            blockKey="home.services.all"
            labelBlockKey="i18n.home.servicesAll"
            section="services"
            label={t("home.servicesAll")}
            href={`/${locale}/diensten`}
            variant="ghost"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s) => {
            const Icon = s.icon;
            const card = (
              <Card
                className={cn(
                  "group h-full p-0 transition hover:-translate-y-0.5 hover:shadow-elev",
                  editingCards ? "overflow-visible" : "overflow-hidden",
                )}
              >
                <div className="relative aspect-[4/3]">
                  <div className="absolute inset-0 overflow-hidden rounded-t-xl">
                    <EditableImage
                      defaultStyle={{ gradient: 'bottom', gradient_start: 0, gradient_middle: 0.3, gradient_end: 0.85 }}
                      blockKey={`home.svc.${s.key}.image`}
                      page={CMS_PAGE}
                      fallbackSrc={s.img}
                      alt={t(`home.svc.${s.key}.title`)}
                      className="absolute inset-0 transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div aria-hidden className="pointer-events-none absolute left-4 top-4">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/95 text-navy-800 backdrop-blur">
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <div
                    className={cn(
                      "absolute bottom-4 left-4 right-4 z-10 text-white",
                      editingCards ? "pointer-events-auto" : "pointer-events-none",
                    )}
                  >
                    <div className="text-lg font-semibold leading-tight">
                      <EditableText blockKey={`home.svc.${s.key}.title`} page={CMS_PAGE} section="services">
                        {t(`home.svc.${s.key}.title`)}
                      </EditableText>
                    </div>
                    <div className="mt-1 text-xs text-sand-100/85">
                      <EditableText blockKey={`home.svc.${s.key}.tagline`} page={CMS_PAGE} section="services">
                        {t(`home.svc.${s.key}.tagline`)}
                      </EditableText>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between overflow-visible p-5">
                  <EditableText blockKey={`home.svc.${s.key}.desc`} page={CMS_PAGE} section="services" type="paragraph" as="p" className="line-clamp-2 text-sm text-navy-600">
                    {t(`home.svc.${s.key}.desc`)}
                  </EditableText>
                  <ArrowRight className="ml-3 h-4 w-4 shrink-0 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-navy-700" />
                </div>
              </Card>
            );

            if (editingCards) {
              return <div key={s.key}>{card}</div>;
            }

            return (
              <Link prefetch={false} key={s.key} href={`/${locale}${s.href}`}>
                {card}
              </Link>
            );
          })}
        </div>
      </section>}</DeferredSection>

      {/* ---------- Werfactiviteiten feature row ---------- */}
      <DeferredSection>{() => <section className="bg-white py-20">
        <div className="container-wide grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:items-center">
          <div className="relative">
            <div className="aspect-[5/4] w-full overflow-hidden rounded-2xl shadow-elev">
              <EditableImage
                blockKey="home.werf.image"
                page={CMS_PAGE}
                fallbackSrc="/img/krek/boot-kranen.webp"
                alt={t("mediaAlt.boatLift")}
                className="h-full w-full"
              />
            </div>
            <EditableCertificationBadge />
          </div>
          <div>
            <Badge tone="marine" className="mb-3">
              <EditableText blockKey="home.werf.badge" page={CMS_PAGE} section="werf">
                {t("home.werf.badge")}
              </EditableText>
            </Badge>
            <h2 className="heading-display text-3xl text-navy-900 sm:text-4xl">
              <EditableText blockKey="home.werf.title" page={CMS_PAGE} section="werf">
                {t("home.werf.title")}
              </EditableText>
            </h2>
            <div className="mt-4 text-base leading-relaxed text-navy-600">
              <EditableText blockKey="home.werf.p1" page={CMS_PAGE} section="werf" type="long_text">
                {t("home.werf.p1")}
              </EditableText>
            </div>
            <div className="mt-3 text-base leading-relaxed text-navy-600">
              <EditableText blockKey="home.werf.p2" page={CMS_PAGE} section="werf" type="long_text">
                {t("home.werf.p2")}
              </EditableText>
            </div>
            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {(["lift", "wash", "storage", "diy"] as const).map((k) => (
                <li
                  key={k}
                  className="flex items-start gap-3 rounded-xl border border-navy-100 bg-sand-50/50 p-3"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-marine-50 text-marine-700">
                    {k === "lift" && <Ship className="h-4 w-4" />}
                    {k === "wash" && <Droplets className="h-4 w-4" />}
                    {k === "storage" && <Warehouse className="h-4 w-4" />}
                    {k === "diy" && <Wrench className="h-4 w-4" />}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-navy-900">
                      <EditableText blockKey={`home.werf.bullet.${k}.title`} page={CMS_PAGE} section="werf">
                        {t(`home.werf.bullet.${k}.title`)}
                      </EditableText>
                    </div>
                    <div className="text-xs text-navy-500">
                      <EditableText blockKey={`home.werf.bullet.${k}.desc`} page={CMS_PAGE} section="werf" type="paragraph">
                        {t(`home.werf.bullet.${k}.desc`)}
                      </EditableText>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <EditableHeroCta
                page={CMS_PAGE}
                blockKey="home.werf.cta"
                labelBlockKey="home.werf.cta"
                section="werf"
                label={t("home.werf.cta")}
                href={`/${locale}/diensten`}
                variant="primary"
                size="md"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              />
              <EditableHeroCta
                page={CMS_PAGE}
                blockKey="home.werf.book"
                labelBlockKey="home.werf.book"
                section="werf"
                label={t("home.werf.book")}
                href={`/${locale}/kraanafspraak`}
                variant="outline"
                size="md"
              />
            </div>
          </div>
        </div>
      </section>}</DeferredSection>

      {/* ---------- Verkoop uw boot (Schepenkring) ---------- */}
      <DeferredSection>{() => <section className="container-wide py-20">
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
          <div className="grid gap-0 lg:grid-cols-[1.1fr_1fr]">
            <div className="relative aspect-[5/3] overflow-hidden lg:aspect-auto">
              <div className="absolute inset-0 overflow-hidden">
                <EditableImage
                  defaultStyle={{ gradient: 'bottom', gradient_start: 0, gradient_middle: 0.1, gradient_end: 0.65 }}
                  blockKey="home.sale.image"
                  page={CMS_PAGE}
                  fallbackSrc="/img/krek/verkoop-schip.webp"
                  alt={t("mediaAlt.boatForSale")}
                  className="h-full w-full"
                />
              </div>
            </div>
            <div className="p-8 sm:p-12">
              <Badge tone="navy" className="mb-3">
                <EditableText blockKey="home.sale.badge" page={CMS_PAGE} section="sale">
                  {t("home.sale.badge")}
                </EditableText>
              </Badge>
              <h2 className="heading-display text-3xl text-navy-900 sm:text-4xl">
                <EditableText blockKey="home.sale.title" page={CMS_PAGE} section="sale">
                  {t("home.sale.title")}
                </EditableText>
              </h2>
              <div className="mt-3 text-base leading-relaxed text-navy-600">
                <EditableText blockKey="home.sale.body" page={CMS_PAGE} section="sale" type="long_text">
                  {t("home.sale.body")}
                </EditableText>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3">
                <Mini big="60+" label={t("home.sale.statShips")} />
                <Mini big={`3-6 ${{ nl: 'mnd', en: 'months', de: 'Mon.', fr: 'mois' }[locale]}`} label={t("home.sale.statTime")} />
                <Mini big="100%" label={t("home.sale.statTrust")} />
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <EditableHeroCta
                page={CMS_PAGE}
                blockKey="home.sale.cta"
                labelBlockKey="home.sale.cta"
                section="sale"
                label={t("home.sale.cta")}
                href="https://www.schepenkring.nl/aanbod-boten/?kantoor=Roermond"
                variant="primary"
                size="md"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              />
                <EditableHeroCta
                page={CMS_PAGE}
                blockKey="home.sale.sell"
                labelBlockKey="home.sale.sell"
                section="sale"
                label={t("home.sale.sell")}
                href={`/${locale}/verkoop`}
                variant="outline"
                size="md"
              />
              </div>
            </div>
          </div>
        </div>
      </section>}</DeferredSection>

      {/* ---------- Contact ---------- */}
      <DeferredSection>{() => <section className="container-wide pb-20">
        <Card className="overflow-hidden p-0">
          <div className="aspect-[16/10] w-full overflow-hidden">
            <EditableImage
              blockKey="home.contact.image"
              page={CMS_PAGE}
              fallbackSrc="/img/krek/jachthaven.webp"
              alt={t("mediaAlt.marina")}
              className="h-full w-full"
            />
          </div>
          <div className="p-6">
            <Badge tone="marine" className="mb-3">
              <EditableText blockKey="home.contact.badge" page={CMS_PAGE} section="contact">
                {t("home.contact.badge")}
              </EditableText>
            </Badge>
            <h3 className="heading-display text-2xl text-navy-900">
              <EditableText blockKey="home.contact.title" page={CMS_PAGE} section="contact">
                {t("home.contact.title")}
              </EditableText>
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-navy-700">
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-marine-700" /> <CompanyText field="address" />
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-marine-700" />{" "}
                <EditSafeLink href={companyInfo.phoneHref} className="hover:text-navy-900">
                  <CompanyText field="phone" />
                </EditSafeLink>
              </li>
              <li className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-marine-700" />{" "}
                <CompanyHoursSummary />
              </li>
            </ul>
            <div className="mt-5 flex flex-wrap gap-3">
              <EditableHeroCta
                page={CMS_PAGE}
                blockKey="home.contact.cta"
                labelBlockKey="home.contact.cta"
                section="contact"
                label={t("home.contact.cta")}
                href={`/${locale}/contact`}
                variant="primary"
                size="md"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              />
            </div>
          </div>
        </Card>
      </section>}</DeferredSection>

      {/* ---------- Final CTA strip ---------- */}
      <DeferredSection>{() => <section className="container-wide pb-24">
        <div className="relative overflow-hidden rounded-2xl bg-navy-950 px-8 py-12 text-white sm:px-12">
          <div className="absolute inset-0 opacity-25">
            <EditableImage
              blockKey="home.cta.image"
              page={CMS_PAGE}
              fallbackSrc="/img/krek/jachthaven.webp"
              alt=""
              className="h-full w-full"
            />
          </div>
          <div className="pointer-events-none relative grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-center">
            <div className="pointer-events-none">
              <Badge tone="sand" dot className="pointer-events-auto mb-3">
                <EditableText blockKey="home.cta.badge" page={CMS_PAGE} section="cta">
                  {t("home.cta.badge")}
                </EditableText>
              </Badge>
              <h3 className="heading-display pointer-events-auto text-2xl text-white sm:text-3xl">
                <EditableText blockKey="home.cta.title" page={CMS_PAGE} section="cta">
                  {t("home.cta.title")}
                </EditableText>
              </h3>
              <div className="pointer-events-auto mt-2 max-w-xl text-sm text-sand-100/80">
                <EditableText blockKey="home.cta.subtitle" page={CMS_PAGE} section="cta" type="long_text">
                  {t("home.cta.subtitle")}
                </EditableText>
              </div>
            </div>
            <div className="pointer-events-none flex flex-wrap gap-3 lg:justify-end">
              <EditableHeroCta
                page={CMS_PAGE}
                blockKey="home.cta.primary"
                labelBlockKey="home.cta.primary"
                section="cta"
                label={t("home.cta.primary")}
                href={`/${locale}/kraanafspraak`}
                variant="gold"
                size="lg"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              />
              <EditableHeroCta
                page={CMS_PAGE}
                blockKey="home.cta.secondary"
                labelBlockKey="home.cta.secondary"
                section="cta"
                label={t("home.cta.secondary")}
                href={`/${locale}/contact`}
                variant="outline"
                size="lg"
                className="border-white/30 bg-white/5 text-white hover:bg-white/10"
              />
            </div>
          </div>
        </div>
      </section>}</DeferredSection>
    </div>
  );
}

function Trust({
  icon: Icon,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className="h-3.5 w-3.5 text-gold-300" />
      {children}
    </span>
  );
}

function Mini({ big, label }: { big: string; label: string }) {
  return (
    <div className="rounded-lg border border-navy-100 bg-sand-50/40 p-3">
      <div className="text-lg font-semibold text-navy-900">{big}</div>
      <div className="text-[11px] text-navy-500">{label}</div>
    </div>
  );
}
