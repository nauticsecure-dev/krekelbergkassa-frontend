'use client';
import { CTA_ROUTES, isCtaRoute } from './cta-routes';
import { SearchSelect } from '@/components/ui/SearchSelect';

import * as React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Pencil } from 'lucide-react';
import { Button, buttonClassName } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/ToastProvider';
import { useIntl } from '@/i18n/IntlProvider';
import { cmsService } from '@/lib/services';
import { initialEditorLocale, useCms, useCmsEditorOpen, type LocaleTag } from './CmsProvider';
import { fieldSource } from './field-source';

type CtaLinkType = 'internal' | 'external' | 'phone' | 'email' | 'anchor';
type CtaStyle = 'primary' | 'secondary';

interface CtaConfig {
  link_type: CtaLinkType;
  route: string;
  url: string;
  target: '_self' | '_blank';
  style: CtaStyle;
  enabled: boolean;
}

const LOCALE_LABELS: Record<LocaleTag, string> = {
  'nl-NL': 'NL',
  'en-GB': 'EN',
  'de-DE': 'DE',
  'fr-FR': 'FR',
};

const inputClass =
  'w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100';

function parseConfig(value: string, fallbackHref: string, locale: string): CtaConfig {
  try {
    const parsed = JSON.parse(value) as Partial<CtaConfig>;
    if (parsed && typeof parsed === 'object' && parsed.link_type) {
      return {
        link_type: parsed.link_type,
        route: parsed.route ?? '',
        url: parsed.url ?? '',
        target: parsed.target === '_blank' ? '_blank' : '_self',
        style: parsed.style === 'secondary' ? 'secondary' : 'primary',
        enabled: parsed.enabled !== false,
      };
    }
  } catch {
    // Older blocks may contain a plain URL rather than the structured format.
    if (value.trim()) {
      const legacy = configFromHref(value.trim(), locale);
      if (isValidDestination(legacy)) return legacy;
    }
  }
  return configFromHref(fallbackHref, locale);
}

function configFromHref(href: string, locale: string): CtaConfig {
  if (href.startsWith('tel:')) {
    return { link_type: 'phone', route: '', url: href.slice(4), target: '_self', style: 'primary', enabled: true };
  }
  if (href.startsWith('mailto:')) {
    return { link_type: 'email', route: '', url: href.slice(7), target: '_self', style: 'primary', enabled: true };
  }
  if (href.startsWith('#')) {
    return { link_type: 'anchor', route: '', url: href.slice(1), target: '_self', style: 'primary', enabled: true };
  }
  if (/^https?:\/\//i.test(href)) {
    return { link_type: 'external', route: '', url: href, target: '_blank', style: 'primary', enabled: true };
  }
  const route = href.replace(new RegExp(`^/${locale}(?=/)`), '').replace(/^\/+/, '');
  return { link_type: 'internal', route, url: '', target: '_self', style: 'primary', enabled: true };
}

function resolveHref(config: CtaConfig, locale: string): string {
  switch (config.link_type) {
    case 'internal':
      return `/${locale}/${config.route.replace(/^\/+/, '')}`.replace(/\/$/, config.route ? '' : '/');
    case 'phone':
      return `tel:${config.url}`;
    case 'email':
      return `mailto:${config.url}`;
    case 'anchor':
      return `#${config.url.replace(/^#/, '')}`;
    case 'external':
      return config.url;
  }
}

function isValidDestination(config: CtaConfig): boolean {
  if (config.link_type === 'internal') {
    const rawRoute = config.route.trim();
    const route = rawRoute.replace(/^\/+/, '');
    return isCtaRoute(route) && !rawRoute.startsWith('//') &&
      !route.split('/').includes('..') &&
      !/^https?:/i.test(route);
  }
  if (config.link_type === 'external') {
    try {
      const url = new URL(config.url);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }
  if (config.link_type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.url);
  if (config.link_type === 'phone') return /^[+0-9().\-\s]+$/.test(config.url) && /\d/.test(config.url);
  return /^[A-Za-z0-9_-]+$/.test(config.url.replace(/^#/, ''));
}

export function EditableHeroCta({
  page,
  blockKey,
  label,
  href,
  variant = 'gold',
  size = 'lg',
  section = 'hero',
  labelBlockKey,
  className,
  rightIcon,
  leftIcon,
}: {
  page: string;
  blockKey: string;
  label: string;
  href: string;
  variant?: React.ComponentProps<typeof Button>['variant'];
  size?: React.ComponentProps<typeof Button>['size'];
  /** Content section stored with the label and link. */
  section?: string;
  /** Existing text key to keep, when it is not `${blockKey}.label`. */
  labelBlockKey?: string;
  className?: string;
  rightIcon?: React.ReactNode;
  leftIcon?: React.ReactNode;
}) {
  const { t, locale } = useIntl();
  const { push, pushError } = useToast();
  const { isCmsEditing, retainCmsDrafts, localeTag, editorLocales, getText, getContentBlock, canEdit, saveTextBatch } = useCms();
  const configKey = `${blockKey}.link`;
  const labelKey = labelBlockKey ?? `${blockKey}.label`;
  const config = React.useMemo(
    () => parseConfig(getText(configKey, ''), href, locale),
    [configKey, getText, href, locale],
  );
  const text = getText(labelKey, label);
  const [open, setOpen] = useCmsEditorOpen();
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [revisions, setRevisions] = React.useState<Record<string, string | null>>({});
  const [active, setActive] = React.useState<LocaleTag>(localeTag);
  const [labels, setLabels] = React.useState<Partial<Record<LocaleTag, string>>>({});
  const [baseLabels, setBaseLabels] = React.useState<Partial<Record<LocaleTag, string>>>({});
  const [draft, setDraft] = React.useState<CtaConfig>(config);
  const [baseConfig, setBaseConfig] = React.useState<CtaConfig>(config);
  const editing = isCmsEditing || retainCmsDrafts;
  const destination = resolveHref(config, locale);
  const linkSource = fieldSource(configKey, localeTag, getContentBlock(configKey), canEdit);

  React.useLayoutEffect(() => {
    if (!open) return;
    let cancelled = false;
    setActive(initialEditorLocale(localeTag, editorLocales));
    setDraft(config);
    setLoading(true);
    setLoadFailed(false);
    void Promise.all([cmsService.contentBlock(labelKey), cmsService.contentBlock(configKey)]).then(([textBlock, linkBlock]) => {
      if (cancelled) return;
      setRevisions({ [labelKey]: textBlock.cms_revision, [configKey]: linkBlock.cms_revision });
      const loadedConfig = parseConfig(linkBlock.value_by_locale[localeTag] ?? '', href, locale);
      setDraft(loadedConfig); setBaseConfig(loadedConfig);
      const loaded = Object.fromEntries(editorLocales.map(tag => [tag, textBlock.value_by_locale[tag] ?? (tag === localeTag ? label : '')]));
      setLabels(loaded); setBaseLabels(loaded);
    }).catch((error) => {
      if (!cancelled) { setLoadFailed(true); pushError(error, t('cms.loadError')); }
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [open, localeTag, config, configKey, href, locale, page, labelKey, label, pushError, t, editorLocales]);

  const onSave = async () => {
    if (draft.enabled && !isValidDestination(draft)) {
      push({ tone: 'error', title: t('cms.invalidCtaLink') });
      return;
    }
    setSaving(true);
    try {
      const changedLabels: Partial<Record<LocaleTag, string>> = {};
      for (const tag of editorLocales) {
        if ((labels[tag] ?? '') !== (baseLabels[tag] ?? '')) changedLabels[tag] = labels[tag] ?? '';
      }
      const blocks = [
        ...(Object.keys(changedLabels).length ? [{ key: labelKey, page, section, value_by_locale: changedLabels, expected_revision: revisions[labelKey] }] : []),
        ...(JSON.stringify(draft) !== JSON.stringify(baseConfig) ? [{ key: configKey, page, section, type: 'short_text', value_by_locale: { [localeTag]: JSON.stringify(draft) }, expected_revision: revisions[configKey] }] : []),
      ];
      if (blocks.length) await saveTextBatch(blocks);
      push({ tone: 'success', title: t('cms.saved') });
      setOpen(false);
    } catch (error) {
      pushError(error, t('cms.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const buttonVariant = config.style === 'secondary' ? 'outline' : variant;
  const extraClass = className ?? (config.style === 'secondary'
    ? 'border-white/30 bg-white/5 text-white hover:bg-white/10'
    : undefined);

  if (!config.enabled && !editing) return null;
  if (editing) {
    return (
      <>
        <div
          {...linkSource}
          data-cms-block={blockKey}
          className="group/cms pointer-events-auto relative inline-flex cursor-text"
          onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(true); }}
        >
          <div
            className={buttonClassName({
              variant: config.enabled ? buttonVariant : 'gold',
              size,
              className: extraClass,
            })}
          >
            {leftIcon ? <span className="-ml-0.5">{leftIcon}</span> : null}
            <span {...fieldSource(labelKey, localeTag, getContentBlock(labelKey), canEdit)}>{config.enabled ? text : t('cms.disabledCta')}</span>
            {rightIcon ? <span className="-mr-0.5">{rightIcon}</span> : null}
          </div>
          <button
            type="button"
            data-cms-edit
            style={!isCmsEditing ? { display: 'none' } : undefined}
            onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(true); }}
            aria-label={t('cms.editCta')}
            title={t('cms.editCta')}
            className="absolute -right-2 -top-2 z-20 inline-flex h-7 w-7 items-center justify-center rounded-full bg-gold-500 text-white opacity-70 shadow transition hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
        <CtaEditModal
          open={open}
          onClose={() => setOpen(false)}
          labelKey={labelKey}
          labels={labels}
          active={active}
          setActive={setActive}
          onLabelChange={(value) => setLabels((prev) => ({ ...prev, [active]: value }))}
          config={draft}
          setConfig={setDraft}
          loading={loading || loadFailed}
          saving={saving}
          onSave={onSave}
        />
      </>
    );
  }

  const classes = buttonClassName({
    variant: buttonVariant,
    size,
    className: cn('pointer-events-auto', extraClass),
  });
  const icon = rightIcon ?? (config.target === '_blank' ? <ArrowUpRight className="h-4 w-4" /> : undefined);
  const labelContent = (
    <>
      {leftIcon ? <span className="-ml-0.5">{leftIcon}</span> : null}
      <span {...fieldSource(labelKey, localeTag, getContentBlock(labelKey), canEdit)} className="whitespace-pre-line">{text}</span>
      {icon ? <span className="-mr-0.5">{icon}</span> : null}
    </>
  );
  return config.link_type === 'internal' && config.target === '_self' ? (
    <Link prefetch={false} {...linkSource} href={destination} className={classes}>{labelContent}</Link>
  ) : (
    <a
      {...linkSource}
      href={destination}
      className={classes}
      target={config.target}
      rel={config.target === '_blank' ? 'noopener noreferrer' : undefined}
    >
      {labelContent}
    </a>
  );
}

function CtaEditModal({
  open,
  onClose,
  labelKey,
  labels,
  active,
  setActive,
  onLabelChange,
  config,
  setConfig,
  loading,
  saving,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  labelKey: string;
  labels: Partial<Record<LocaleTag, string>>;
  active: LocaleTag;
  setActive: (tag: LocaleTag) => void;
  onLabelChange: (value: string) => void;
  config: CtaConfig;
  setConfig: React.Dispatch<React.SetStateAction<CtaConfig>>;
  loading: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  const { t } = useIntl();
  const { editorLocales } = useCms();
  React.useEffect(() => {
    if (editorLocales.length && !editorLocales.includes(active)) setActive(editorLocales[0]);
  }, [active, editorLocales, setActive]);
  const set = <K extends keyof CtaConfig>(key: K, value: CtaConfig[K]) =>
    setConfig((prev) => ({ ...prev, [key]: value }));

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <div className="border-b border-navy-100 px-6 py-5">
        <h2 className="text-lg font-semibold text-navy-900">{t('cms.editCta')}</h2>
        <p className="mt-1 text-sm text-navy-500">{t('cms.ctaDescription')}</p>
      </div>
      <fieldset disabled={loading || saving} className="min-w-0 space-y-4 overflow-y-auto px-6 py-5">
        <div className="flex gap-2" role="tablist" aria-label={t('cms.ctaLabel')}>
          {editorLocales.map((tag) => (
            <button
              key={tag}
              type="button"
              role="tab"
              aria-selected={active === tag}
              onClick={() => setActive(tag)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                active === tag ? 'bg-navy-900 text-white' : 'bg-navy-50 text-navy-600'
              }`}
            >
              {LOCALE_LABELS[tag]}
            </button>
          ))}
        </div>
        <label className="block space-y-1 text-sm font-medium text-navy-700">
          {t('cms.ctaLabel')}
          <textarea data-cms-text-input={labelKey} rows={2} className={inputClass} value={labels[active] ?? ''} onChange={(e) => onLabelChange(e.target.value)} />
        </label>
        <label className="block space-y-1 text-sm font-medium text-navy-700">
          {t('cms.ctaLinkType')}
          <SearchSelect
            id="cms-cta-link-type"
            className={inputClass}
            value={config.link_type}
            onChange={(e) => set('link_type', e.target.value as CtaLinkType)}
          >
            <option value="internal">{t('cms.ctaInternal')}</option>
            <option value="external">{t('cms.ctaExternal')}</option>
            <option value="email">{t('cms.ctaEmail')}</option>
            <option value="phone">{t('cms.ctaPhone')}</option>
            <option value="anchor">{t('cms.ctaAnchor')}</option>
          </SearchSelect>
        </label>
        {config.link_type === 'internal' ? (
          <label className="block space-y-1 text-sm font-medium text-navy-700">
            {t('cms.ctaRoute')}
            <SearchSelect
              id="cms-cta-route"
              className={inputClass}
              value={config.route}
              onChange={(e) => set('route', e.target.value)}
            >
              {!isCtaRoute(config.route) && <option value={config.route} disabled>{t('cms.selectValidPage')}</option>}
              {CTA_ROUTES.map(route => <option key={route} value={route}>{route || t('cms.homeRoute')}</option>)}
            </SearchSelect>
          </label>
        ) : (
          <label className="block space-y-1 text-sm font-medium text-navy-700">
            {config.link_type === 'external' ? t('cms.ctaUrl') : config.link_type === 'phone' ? t('cms.ctaPhone') : config.link_type === 'email' ? t('cms.ctaEmail') : t('cms.ctaAnchor')}
            <input
              data-cms-cta-url
              className={inputClass}
              value={config.url}
              onChange={(e) => set('url', e.target.value)}
              placeholder={config.link_type === 'email' ? t('cms.placeholderEmail') : config.link_type === 'phone' ? t('cms.placeholderPhone') : config.link_type === 'anchor' ? t('cms.placeholderAnchor') : t('cms.placeholderUrl')}
            />
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm font-medium text-navy-700">
            {t('cms.ctaTarget')}
            <SearchSelect className={inputClass} value={config.target} onChange={(e) => set('target', e.target.value as CtaConfig['target'])}>
              <option value="_self">{t('cms.ctaSameTab')}</option>
              <option value="_blank">{t('cms.ctaNewTab')}</option>
            </SearchSelect>
          </label>
          <label className="block space-y-1 text-sm font-medium text-navy-700">
            {t('cms.ctaStyle')}
            <SearchSelect className={inputClass} value={config.style} onChange={(e) => set('style', e.target.value as CtaStyle)}>
              <option value="primary">{t('cms.ctaPrimaryStyle')}</option>
              <option value="secondary">{t('cms.ctaSecondaryStyle')}</option>
            </SearchSelect>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-navy-700">
          <input type="checkbox" checked={config.enabled} onChange={(e) => set('enabled', e.target.checked)} />
          {t('cms.ctaEnabled')}
        </label>
        {loading ? <p className="text-xs text-navy-400">{t('cms.loadingLocales')}</p> : null}
      </fieldset>
      <div className="flex justify-end gap-2 border-t border-navy-100 px-6 py-4">
        <Button variant="ghost" onClick={onClose} disabled={saving}>{t('cms.cancel')}</Button>
        <Button data-cms-publish variant="primary" onClick={onSave} disabled={saving || loading}>{t('cms.publish')}</Button>
      </div>
    </Modal>
  );
}
