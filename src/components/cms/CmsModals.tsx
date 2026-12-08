'use client';
import { CTA_ROUTES } from './cta-routes';
import { SearchSelect } from '@/components/ui/SearchSelect';

import * as React from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { Languages, Loader2, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useIntl } from '@/i18n/IntlProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { cn } from '@/lib/cn';
import { cmsService } from '@/lib/services';
import { saveTextDraft, validateTranslations } from './text-save';
import { RichTextField } from './RichTextField';
import { WritingAssistant } from './WritingAssistant';
import { unsupportedStaticVariables } from './static-copy';
import { isRichField, safeRichHtml } from './rich-text';
import { normalizeHeaderDestination } from './header-destination';
import { CmsImage } from './CmsImage';
import { CmsPageImagePreview } from './CmsPageImagePreview';
import {
  EDITABLE_LOCALE_TAGS,
  initialEditorLocale,
  useCms,
  type GlobalValue,
  type LocaleTag,
  type ImageStyle,
  type MediaBlock,
} from './CmsProvider';

// ---------------------------------------------------------------------------
// Shared building blocks
// ---------------------------------------------------------------------------

const TAG_LABEL: Record<LocaleTag, string> = {
  'nl-NL': 'NL',
  'en-GB': 'EN',
  'de-DE': 'DE',
  'fr-FR': 'FR',
};

type ByTag = Partial<Record<LocaleTag, string>>;

/** Language tabs returning the active tag. */
function LocaleTabs({
  active,
  onChange,
}: {
  active: LocaleTag;
  onChange: (tag: LocaleTag) => void;
}) {
  const { editorLocales } = useCms();
  React.useEffect(() => { if (editorLocales.length && !editorLocales.includes(active)) onChange(editorLocales[0]); }, [active, editorLocales, onChange]);
  return (
    <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Locale">
      {editorLocales.map((tag) => (
        <button
          key={tag}
          type="button"
          role="tab"
          aria-selected={active === tag}
          onClick={() => onChange(tag)}
          className={cn(
            'rounded-md px-3 py-1.5 text-xs font-semibold transition',
            active === tag
              ? 'bg-navy-900 text-white'
              : 'bg-navy-50 text-navy-600 hover:bg-navy-100',
          )}
        >
          {TAG_LABEL[tag]}
        </button>
      ))}
    </div>
  );
}

const fieldClass =
  'w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100';

function ModalHeader({ title, desc }: { title: string; desc?: string }) {
  return (
    <div className="border-b border-navy-100 px-6 py-5">
      <h2 className="text-lg font-semibold text-navy-900">{title}</h2>
      {desc ? <p className="mt-1 text-sm text-navy-500">{desc}</p> : null}
    </div>
  );
}

/** Footer with cancel + save; disables save while in-flight. */
function ModalFooter({
  onCancel,
  onSave,
  saving,
  disabled = false,
}: {
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
  disabled?: boolean;
}) {
  const { t } = useIntl();
  return (
    <div className="flex justify-end gap-2 border-t border-navy-100 px-6 py-4">
      <Button variant="ghost" onClick={onCancel} disabled={saving}>
        {t('cms.cancel')}
      </Button>
      <Button
        variant="primary"
        onClick={onSave}
        disabled={saving || disabled}
        leftIcon={saving ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}
        data-cms-save
      >
        {t('cms.save')}
      </Button>
    </div>
  );
}

/** Compute the subset of `draft` that differs from the original `base`. */
function changedByLocale(draft: ByTag, base: ByTag): ByTag {
  const out: ByTag = {};
  for (const tag of EDITABLE_LOCALE_TAGS) {
    const next = draft[tag] ?? '';
    if (next !== (base[tag] ?? '')) out[tag] = next;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Text edit modal
// ---------------------------------------------------------------------------

export function TextEditModal({
  open,
  onClose,
  blockKey,
  page,
  section,
  type = 'short_text',
  fallbackText,
}: {
  open: boolean;
  onClose: () => void;
  blockKey: string;
  page: string;
  section?: string;
  type?: string;
  fallbackText: string;
}) {
  const { t } = useIntl();
  const { push, pushError } = useToast();
  const { saveText, getContentBlock, localeTag, editorLocales } = useCms();

  const [active, setActive]           = React.useState<LocaleTag>(localeTag);
  const [values, setValues]           = React.useState<ByTag>({});
  const [base, setBase]               = React.useState<ByTag>({});
  const [saving, setSaving]           = React.useState(false);
  const [autoTranslate, setAutoTranslate] = React.useState(false);
  const [translating, setTranslating] = React.useState(false);
  const [loadingLocales, setLoadingLocales] = React.useState(false);
  const [revision, setRevision] = React.useState<string | null>(null);
  const [textVersions, setTextVersions] = React.useState<NonNullable<Awaited<ReturnType<typeof cmsService.contentBlock>>['versions']>>([]);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [preview, setPreview] = React.useState(false);
  const [aiPending, setAiPending] = React.useState(false);
  const [selectedLocales, setSelectedLocales] = React.useState<LocaleTag[]>([]);
  const [translationPrompt, setTranslationPrompt] = React.useState(false);
  const [fieldType, setFieldType] = React.useState(type);
  const [reviewLocales, setReviewLocales] = React.useState<string[]>([]);

  React.useLayoutEffect(() => {
    if (!open) return;
    const stored = getContentBlock(blockKey)?.value ?? '';
    const seeded: ByTag = { [localeTag]: stored || fallbackText };
    setValues(seeded);
    setBase(seeded);
    setActive(initialEditorLocale(localeTag, editorLocales));
    setAutoTranslate(false);
    setFieldType(type);
    setPreview(false); setAiPending(false); setSelectedLocales([]); setTranslationPrompt(false);
    let cancelled = false;
    setLoadingLocales(true);
    setTextVersions([]);
    setReviewLocales([]);
    setLoadFailed(false);
    void cmsService.contentBlock(blockKey).then((response) => {
      if (cancelled) return;
      setRevision(response.cms_revision);
      setReviewLocales((response as typeof response & { translation_review_locales?: string[] }).translation_review_locales ?? []);
      setFieldType(response.type ?? type);
      setTextVersions(response.versions ?? []);
      const loaded = Object.fromEntries(editorLocales.map(tag => [tag, response.value_by_locale[tag] ?? seeded[tag] ?? '']));
      setValues(loaded); setBase(loaded);
    }).catch((error) => { if (!cancelled) { setLoadFailed(true); pushError(error, t('cms.loadError')); } })
      .finally(() => { if (!cancelled) setLoadingLocales(false); });
    return () => { cancelled = true; };
    // Seed once per opening rather than resetting the draft on a CMS update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, blockKey, page, localeTag]);

  const isLong = isRichField(fieldType, blockKey);

  // All locale tabs except the one currently being edited
  const otherLocales = editorLocales.filter((tag) => tag !== active);

  const onSave = async (publication: 'draft' | 'publish' = 'publish') => {
    if (saving || translating || loadingLocales || loadFailed || aiPending) return;
    if (Object.values(values).some(value => unsupportedStaticVariables(blockKey, value ?? '').length)) return;
    setSaving(true);
    try {
      const outcome = await saveTextDraft({
        values, base, source: active, locales: editorLocales, autoTranslate: false, targetLocales: selectedLocales,
        translate: async (payload) => {
          setTranslating(true);
          try { return await cmsService.translate(payload); }
          finally { setTranslating(false); }
        },
        save: (value_by_locale) => saveText(blockKey, { page, section, type: isLong ? 'rich_text' : fieldType, value_by_locale, expected_revision: revision, publication }),
        onTranslated: setValues,
      });
      if (outcome === 'unchanged' && publication === 'publish' && revision) {
        await saveText(blockKey, { page, section, type: isLong ? 'rich_text' : fieldType, value_by_locale: {}, expected_revision: revision, publication, publish_locales: [active] });
      }
      if (outcome !== 'unchanged') {
        push({
          tone: outcome.startsWith('translationFailed') ? 'info' : 'success',
          title: t(outcome === 'translated' ? 'cms.savedWithTranslations'
            : outcome === 'translationFailed' ? 'cms.savedWithoutTranslations'
            : outcome === 'translationFailedUnchanged' ? 'cms.translationFailed' : 'cms.saved'),
        });
      }
      if (outcome !== 'translationFailedUnchanged') onClose();
    } catch (err) {
      pushError(err, t('cms.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const submitting = saving || translating;
  const busy = submitting || loadingLocales || loadFailed;
  const translateDraft = async () => {
    if (busy || aiPending || !values[active]?.trim()) return;
    const targets = selectedLocales.filter(tag => tag !== active && (values[tag] ?? '') === (base[tag] ?? ''));
    if (!targets.length) return;
    const existing = targets.filter(tag => base[tag]?.trim());
    if (existing.length && !window.confirm(`Bestaande vertalingen voor ${existing.map(tag => TAG_LABEL[tag]).join(', ')} vervangen in dit concept? Publiceren blijft een aparte stap.`)) return;
    setTranslating(true);
    try {
      const translations = validateTranslations(await cmsService.translate({ text: values[active]!, source_locale: active, target_locales: targets }), targets);
      setValues(current => ({ ...current, ...translations }));
      setTranslationPrompt(false);
      push({ tone: 'success', title: 'Vertalingen staan klaar. Controleer de taaltabs voordat u opslaat.' });
    } catch (error) {
      pushError(error, t('cms.translationFailed'));
    } finally { setTranslating(false); }
  };
  const closeEditor = () => {
    if (submitting) return;
    if ((Object.keys(changedByLocale(values, base)).length || aiPending) && !window.confirm('Niet-opgeslagen wijzigingen weggooien?')) return;
    onClose();
  };
  React.useEffect(() => {
    if (!open) return;
    const protect = (event: BeforeUnloadEvent) => {
      if (Object.keys(changedByLocale(values, base)).length || aiPending) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [open, values, base, aiPending]);

  return (
    <Modal open={open} onClose={closeEditor} size={isLong ? 'xl' : 'lg'}>
      <ModalHeader title={t('cms.editText')} desc={blockKey} />
      <div className="space-y-4 overflow-y-auto px-6 py-5">
        {reviewLocales.length > 0 && <p role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {blockKey}: controleer de vertalingen ({reviewLocales.join(', ')}) tegen de huidige Nederlandse brontekst. Bestaande publicaties blijven behouden.
        </p>}
        {Object.entries(values).map(([tag, value]) => {
          const tokens = unsupportedStaticVariables(blockKey, value ?? '');
          return tokens.length ? <p key={tag} role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {blockKey} ({tag}): niet-ondersteunde variabelen {tokens.join(', ')}. Corrigeer deze tekst voordat u opslaat of publiceert.
          </p> : null;
        })}
        <LocaleTabs active={active} onChange={(tag) => {
          if (busy || tag === active) return;
          if (aiPending && !window.confirm('AI-voorstel sluiten en van taal wisselen?')) return;
          setAiPending(false); setActive(tag);
        }} />
        <div className="flex gap-1" aria-label="Weergave">
          <button type="button" aria-pressed={!preview} className={cn('rounded px-3 py-1 text-sm', !preview && 'bg-navy-100')} onClick={() => setPreview(false)}>Bewerken</button>
          <button type="button" aria-pressed={preview} className={cn('rounded px-3 py-1 text-sm', preview && 'bg-navy-100')} onClick={() => setPreview(true)}>Voorbeeld</button>
        </div>
        {preview && (isLong ? <div data-cms-preview className="cms-rich-text min-h-[230px] rounded-lg border p-4" dangerouslySetInnerHTML={{ __html: safeRichHtml(values[active] ?? '') }} />
          : <p data-cms-preview className="whitespace-pre-wrap rounded-lg border p-4">{values[active] ?? ''}</p>)}
        {/* Keep the editing DOM alive so preview does not discard native undo history. */}
        <div hidden={preview}>
        {isLong ? <RichTextField key={`${blockKey}:${active}`} value={values[active] ?? ''} disabled={busy}
          label={`${t('cms.editText')} ${TAG_LABEL[active]}`} onChange={text => setValues(v => ({ ...v, [active]: text }))} /> : <textarea
          key={active}
          data-cms-input
          disabled={busy}
          value={values[active] ?? ''}
          onChange={(e) => setValues((v) => ({ ...v, [active]: e.target.value }))}
          rows={isLong ? 8 : 3}
          className={fieldClass}
          placeholder={t('cms.textPlaceholder')}
          aria-label={`${t('cms.editText')} ${TAG_LABEL[active]}`}
        />}
        </div>
        <WritingAssistant key={`assistant:${blockKey}:${active}`} value={values[active] ?? ''} locale={active} rich={isLong} disabled={busy}
          onPendingChange={setAiPending} onApply={text => { setValues(v => ({ ...v, [active]: text })); if (active === 'nl-NL') setTranslationPrompt(true); }} />
        {translationPrompt && <p className="text-sm font-semibold">Ook vertalen naar andere talen? Selecteer hieronder de gewenste talen.</p>}

        {/* Auto-translate checkbox */}
        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-navy-100 bg-navy-50 px-3 py-2.5 text-sm text-navy-700 transition hover:bg-navy-100">
          <input
            type="checkbox"
            checked={autoTranslate}
            disabled={busy}
            onChange={(e) => setAutoTranslate(e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-navy-900"
          />
          <Languages className="h-4 w-4 shrink-0 text-navy-500" />
          <span>Vertalen naar andere talen</span>
          {autoTranslate && (
            <span className="ml-auto rounded bg-gold-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold-700">
              {t('cms.aiLabel')}
            </span>
          )}
        </label>
        {autoTranslate && <fieldset className="space-y-2 rounded-lg border p-3 text-sm">
          <legend>Vertalen met ChatGPT</legend>
          <p className="text-xs text-navy-500">Selecteer talen en vertaal. Controleer daarna de taaltabs. Zelf bewerkte teksten blijven behouden; opslaan en publiceren blijven aparte stappen.</p>
          {otherLocales.map(tag => <label key={tag} className="mr-4 inline-flex items-center gap-2">
            <input type="checkbox" disabled={busy} checked={selectedLocales.includes(tag)} onChange={e => setSelectedLocales(current => e.target.checked ? [...current, tag] : current.filter(value => value !== tag))} />
            {TAG_LABEL[tag]}{base[tag] ? ' (bestaand)' : ''}
          </label>)}
          <div><Button variant="outline" disabled={busy || aiPending || !values[active]?.trim() || !selectedLocales.some(tag => tag !== active && (values[tag] ?? '') === (base[tag] ?? ''))} onClick={() => void translateDraft()}>{translating ? t('cms.translating') : 'Vertalen'}</Button></div>
        </fieldset>}

        <p className="text-xs text-navy-400">{t('cms.localeHint')}</p>
        {textVersions.length > 0 && (
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-semibold">{t('crane.templateHistory')}</summary>
            {textVersions.map((version) => (
              <details key={version.id} className="mt-2">
                <summary className="cursor-pointer">{version.version ?? '—'} · {new Date(version.created_at).toLocaleString(active)}</summary>
                <p className="mt-1 whitespace-pre-wrap">{version.value_by_locale[active] ?? '—'}</p>
              </details>
            ))}
          </details>
        )}
      </div>

      {/* Footer — shows spinner while translating */}
      <div className="flex justify-end gap-2 border-t border-navy-100 px-6 py-4">
        <Button variant="ghost" onClick={closeEditor} disabled={submitting}>
          {t('cms.cancel')}
        </Button>
        {!/^(?:(?:i18n\.)?home\.svc\.|catalog\.(?:product|product_group)\.)/.test(blockKey) && <Button data-cms-save-draft variant="outline" onClick={() => onSave('draft')} disabled={busy || aiPending}>{t('cms.saveDraft')}</Button>}
        <Button
          variant="primary"
          data-cms-publish
          onClick={() => onSave('publish')}
          disabled={busy || aiPending}
          leftIcon={
            busy ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined
          }
        >
          {translating ? t('cms.translating') : t('cms.publish')}
        </Button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 2. Image edit modal
// ---------------------------------------------------------------------------

export function ImageEditModal({
  open,
  onClose,
  blockKey,
  page,
  fallbackSrc,
  aspect = 16 / 9,
  defaultStyle,
}: {
  open: boolean;
  onClose: () => void;
  blockKey: string;
  /** Page slug stored on the media block so public page-content can load it. */
  page?: string;
  fallbackSrc: string;
  /** Cropper aspect ratio (width/height). Defaults to 16/9 for hero images. */
  aspect?: number;
  defaultStyle?: ImageStyle;
}) {
  const { t } = useIntl();
  const { push, pushError } = useToast();
  const { getMedia, saveMediaMeta, localeTag, currentPage, editorLocales, guardCms } = useCms();
  const resolvedPage = page || currentPage || undefined;

  const [active, setActive] = React.useState<LocaleTag>(localeTag);
  const [altValues, setAltValues] = React.useState<ByTag>({});
  const [altBase, setAltBase] = React.useState<ByTag>({});
  const [seoTitleValues, setSeoTitleValues] = React.useState<ByTag>({});
  const [seoTitleBase, setSeoTitleBase] = React.useState<ByTag>({});
  const [previewSrc, setPreviewSrc] = React.useState(fallbackSrc);
  const [focal, setFocal] = React.useState({ x: 50, y: 50 });
  const [imageStyle, setImageStyle] = React.useState<ImageStyle>({});
  const [mobileFocal, setMobileFocal] = React.useState({ x: 50, y: 50 });
  const [pendingMobileFile, setPendingMobileFile] = React.useState<File | null>(null);
  const [mobilePreviewUrl, setMobilePreviewUrl] = React.useState<string | null>(null);
  const [pendingProcessing, setPendingProcessing] = React.useState<string | null>(null);
  const [pagePreview, setPagePreview] = React.useState(false);
  const [rotation, setRotation] = React.useState(0);
  const [mobileRotation, setMobileRotation] = React.useState(0);
  const [decorative, setDecorative] = React.useState(false);
  const [cropAspect, setCropAspect] = React.useState(aspect);
  const [cropPreset, setCropPreset] = React.useState('component');
  const [uploadProgress, setUploadProgress] = React.useState<number | null>(null);
  const [versions, setVersions] = React.useState<Array<{revision:number;created_at:string}>>([]);
  const [restoreRevision, setRestoreRevision] = React.useState('');
  const expectedRevision = React.useRef(0);
  const [textRevision, setTextRevision] = React.useState<number | null>(null);
  const publication = React.useRef<{signature:string;id:string} | null>(null);
  const [mobileCrop, setMobileCrop] = React.useState<MediaBlock['crop_data']>(null);
  const [mobilePan, setMobilePan] = React.useState({x:0,y:0});
  const [mobileZoom, setMobileZoom] = React.useState(1);
  const [initialMobileCrop, setInitialMobileCrop] = React.useState<Area | undefined>();
  const [initialMobilePixels, setInitialMobilePixels] = React.useState<Area | undefined>();
  const [mobileFileId, setMobileFileId] = React.useState<string | null>(null);
  const [selectedFileId, setSelectedFileId] = React.useState<string | undefined>();
  const [library, setLibrary] = React.useState<Array<{id: string; filename: string; url: string; usage: Array<{key: string; page: string}>}>>([]);
  const [overlay, setOverlay] = React.useState(0);
  const [crop, setCrop] = React.useState({ x: 0, y: 0 });
  const [zoom, setZoom] = React.useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = React.useState<Area | null>(null);
  const [croppedArea, setCroppedArea] = React.useState<Area | null>(null);
  const [initialCrop, setInitialCrop] = React.useState<Area | undefined>();
  const [initialPixels, setInitialPixels] = React.useState<Area | undefined>();
  const [pendingFile, setPendingFile] = React.useState<File | null>(null);
  const [loadingMeta, setLoadingMeta] = React.useState(false);
  const previewUrl = React.useRef<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const block = getMedia(blockKey);
    const seededAlt: ByTag = { [localeTag]: block?.alt ?? '' };
    const seededSeoTitle: ByTag = { [localeTag]: block?.seo_title ?? '' };
    setAltValues(seededAlt);
    setAltBase(seededAlt);
    setSeoTitleValues(seededSeoTitle);
    setSeoTitleBase(seededSeoTitle);
    setTextRevision(null);
    setPreviewSrc(block?.original_url || block?.image_url || fallbackSrc);
    try { setPendingProcessing(localStorage.getItem('cms-media-pending:'+blockKey)); } catch { setPendingProcessing(null); }
    expectedRevision.current = block?.revision ?? 0; publication.current = null;
    setRotation(block?.rotation ?? 0); setMobileRotation(block?.mobile_rotation ?? 0);
    setPagePreview(false); setDecorative(block?.decorative ?? false); setUploadProgress(null);
    const savedAspect = block?.crop_data?.aspect ?? aspect;
    setCropAspect(savedAspect);
    const preset = [16/9,4/3,1,3/4].find(value => Math.abs(value - savedAspect) < .0001);
    setCropPreset(Math.abs(savedAspect - aspect) < .0001 ? 'component' : preset !== undefined ? String(preset) : 'free'); setRestoreRevision('');
    setFocal(block?.image_style?.alignment ? {x:block.image_style.alignment === 'left' ? 0 : block.image_style.alignment === 'right' ? 100 : 50, y:block.focal_point?.y ?? 50} : block?.focal_point ?? { x: 50, y: 50 });
    setOverlay(block?.overlay ?? 0);
    setImageStyle({ ...defaultStyle, ...block?.image_style });
    setMobileFocal(block?.mobile_focal_point ?? block?.focal_point ?? {x:50,y:50});
    setMobileFileId(block?.mobile_uses_desktop ? null : block?.mobile_file_id ?? null);
    setMobileCrop(block?.mobile_crop_data ?? null);
    setInitialMobileCrop(block?.mobile_crop_data?.unit === 'percent' ? block.mobile_crop_data : undefined);
    setInitialMobilePixels(block?.mobile_crop_data && block.mobile_crop_data.unit !== 'percent' ? block.mobile_crop_data : undefined);
    setMobilePan({x:0,y:0}); setMobileZoom(1);
    setSelectedFileId(undefined);
    setPendingFile(null);
    setPendingMobileFile(null);
    setInitialCrop(block?.crop_data?.unit === 'percent' ? block.crop_data : undefined);
    setInitialPixels(block?.crop_data && block.crop_data.unit !== 'percent' ? block.crop_data : undefined);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    setCroppedArea(null);
    setActive(initialEditorLocale(localeTag, editorLocales));
    // Seed on opening; provider updates during Save must not reset the draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, blockKey, fallbackSrc, localeTag]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLibrary([]);
    void guardCms(() => cmsService.mediaVersions(blockKey)).then(r => { if (!cancelled) setVersions(r.data); }).catch(() => { if (!cancelled) setVersions([]); });
    void guardCms(() => cmsService.mediaLibrary()).then(r => {
      if (!cancelled) setLibrary(r.data);
    }).catch(error => { if (!cancelled) pushError(error, t('cms.loadError')); });
    return () => { cancelled = true; };
    // Session recovery must preserve the draft and not restart this request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, blockKey]);

  React.useEffect(() => {
    if (!open || !pendingMobileFile) { setMobilePreviewUrl(null); return; }
    const url = URL.createObjectURL(pendingMobileFile);
    setMobilePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [open, pendingMobileFile]);

  React.useEffect(() => {
    if (!open || !resolvedPage) return;
    let cancelled = false;
    setLoadingMeta(true);
    void Promise.all([
      guardCms(() => cmsService.mediaBlock(blockKey)).catch(error => { if (error?.status === 404) return null; throw error; }),
      Promise.all(editorLocales.map(async (tag) => {
      const response = await cmsService.pageContent(resolvedPage, tag) as {
        media_blocks?: Array<{ key: string; alt?: string; seo_title?: string }>;
      };
      return { tag, block: response.media_blocks?.find((item) => item.key === blockKey) };
    }))]).then(([record, entries]) => {
      if (cancelled) return;
      const alts = Object.fromEntries(entries.map(({ tag, block }) => [tag, record?.key ? record.alt_by_locale?.[tag] ?? '' : block?.alt ?? '']));
      const titles = Object.fromEntries(entries.map(({ tag, block }) => [tag, record?.key ? record.seo_title_by_locale?.[tag] ?? '' : block?.seo_title ?? '']));
      setAltValues(alts);
      setAltBase(alts);
      setSeoTitleValues(titles);
      setSeoTitleBase(titles);
      setTextRevision(record?.revision ?? 0);
    }).catch((error) => {
      if (!cancelled) pushError(error, t('cms.loadError'));
    }).finally(() => {
      if (!cancelled) setLoadingMeta(false);
    });
    return () => { cancelled = true; };
    // The draft belongs to this modal opening, not subsequent provider updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, blockKey, resolvedPage, localeTag]);

  React.useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);
  React.useEffect(() => {
    if (!open && previewUrl.current) {
      URL.revokeObjectURL(previewUrl.current);
      previewUrl.current = null;
      setPendingFile(null);
    }
  }, [open]);

  const validateImage = (file: File): File | null => {
    // Some browser/OS combinations provide no MIME type for a local WebP.
    // Only infer recognized extensions when the reported type is unspecified;
    // the publication endpoint still validates the actual image contents.
    const extensionTypes: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
    const extension = file.name.match(/\.([^.]+)$/)?.[1].toLowerCase() ?? '';
    const type = !file.type || file.type === 'application/octet-stream' ? extensionTypes[extension] : file.type;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
      push({ tone: 'error', title: t('cms.uploadError'), message: t('cms.imageFormats') });
      return null;
    }
    if (file.size > 10 * 1024 * 1024) {
      push({ tone: 'error', title: t('cms.uploadError'), message: t('cms.imageSizeLimit') });
      return null;
    }
    return type === file.type ? file : new File([file], file.name, { type, lastModified: file.lastModified });
  };

  const uploadFile = async (file?: File) => {
    if (!file) return;
    const validated = validateImage(file);
    if (!validated) return;
    if (saving) return;
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = URL.createObjectURL(validated);
    setPendingFile(validated);
    setSelectedFileId(undefined);
    setPreviewSrc(previewUrl.current);
    setInitialCrop(undefined);
    setInitialPixels(undefined);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedArea(null);
    setCroppedAreaPixels(null);
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await uploadFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const onDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    await uploadFile(event.dataTransfer.files?.[0]);
  };

  const onSave = async () => {
    if (saving || loadingMeta) return;
    setSaving(true);
    try {
      const alt_by_locale = changedByLocale(altValues, altBase);
      const seo_title_by_locale = changedByLocale(seoTitleValues, seoTitleBase);
      const metadata = {
        page: resolvedPage,
        image_url: fallbackSrc,
        file_id: selectedFileId,
        mobile_file_id: mobileFileId,
        rotation, mobile_rotation: mobileRotation, decorative,
        expected_revision: expectedRevision.current,
        mobile_focal_point: mobileFocal,
        mobile_crop_data: mobileCrop,
        image_style: imageStyle,
        alt_by_locale: Object.keys(alt_by_locale).length ? alt_by_locale : undefined,
        seo_title_by_locale: Object.keys(seo_title_by_locale).length ? seo_title_by_locale : undefined,
        focal_x: focal.x,
        focal_y: focal.y,
        overlay,
        crop_data: croppedArea
          ? { ...croppedArea, unit: 'percent' as const, aspect: cropAspect }
          : croppedAreaPixels
          ? {
              x: croppedAreaPixels.x,
              y: croppedAreaPixels.y,
              width: croppedAreaPixels.width,
              height: croppedAreaPixels.height,
            }
          : undefined,
      };
      const signature = JSON.stringify(metadata) + (pendingFile?.name ?? '') + (pendingFile?.lastModified ?? '') + (pendingMobileFile?.name ?? '') + (pendingMobileFile?.lastModified ?? '');
      if (publication.current?.signature !== signature) publication.current = {signature, id:crypto.randomUUID()};
      setUploading(!!pendingFile || !!pendingMobileFile); setUploadProgress(0);
      await saveMediaMeta(blockKey, {...metadata, request_id:publication.current.id, image:pendingFile, mobile_image:pendingMobileFile, onProgress:setUploadProgress});

      push({ tone: 'success', title: t('cms.saved') });
      onClose();
    } catch (err) {
      pushError(err, t('cms.saveError'));
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  const altByLocale = changedByLocale(altValues, altBase);
  const seoTitleByLocale = changedByLocale(seoTitleValues, seoTitleBase);
  const hasTextEdits = Object.keys(altByLocale).length + Object.keys(seoTitleByLocale).length > 0;

  const publishImageText = async () => {
    if (saving || loadingMeta || textRevision === null || !hasTextEdits) return;
    setSaving(true);
    try {
      const revision = await saveMediaMeta(blockKey, {
        page: resolvedPage,
        expected_revision: textRevision,
        request_id: crypto.randomUUID(),
        alt_by_locale: Object.keys(altByLocale).length ? altByLocale : undefined,
        seo_title_by_locale: Object.keys(seoTitleByLocale).length ? seoTitleByLocale : undefined,
      }, true);
      if (expectedRevision.current === textRevision) expectedRevision.current = revision;
      setTextRevision(revision);
      setAltBase(altValues);
      setSeoTitleBase(seoTitleValues);
      push({ tone: 'success', title: t('cms.saved') });
    } catch (error) {
      pushError(error, t('cms.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const resetMobileCrop = () => {
    setMobileCrop(null); setInitialMobileCrop(undefined); setInitialMobilePixels(undefined);
    setMobilePan({x:0,y:0}); setMobileZoom(1);
  };
  const block = getMedia(blockKey);
  const mobileSource = mobilePreviewUrl || (mobileFileId ? library.find(file => file.id === mobileFileId)?.url || (mobileFileId === block?.mobile_file_id ? block.mobile_original_url || block.mobile_image_url : null) : null) || previewSrc;

  return (
    <Modal open={open} onClose={() => { if (!saving) onClose(); }} size="lg">
      <ModalHeader title={t('cms.editImage')} desc={blockKey} />
      <div className="space-y-5 overflow-y-auto px-6 py-5">
        {pendingProcessing && <Button variant="outline" disabled={saving} onClick={async () => {
          setSaving(true);
          try { await guardCms(() => cmsService.resumeMediaProcessing(pendingProcessing)); localStorage.removeItem('cms-media-pending:'+blockKey); window.location.reload(); }
          catch(error) { pushError(error, t('cms.saveError')); setSaving(false); }
        }}>{t('cms.resumeProcessing')}</Button>}
        <fieldset disabled={saving} className="flex flex-wrap items-center gap-3">
          <label>{t('cms.cropPreset')} <select aria-label={t('cms.cropPreset')} value={cropPreset} onChange={event => {
            const value = event.target.value; setCropPreset(value);
            setInitialCrop(undefined); setInitialPixels(undefined); setCrop({x:0,y:0}); setZoom(1);
            setCropAspect(value === 'component' ? aspect : value === 'free' ? cropAspect : Number(value));
          }}><option value="component">{t('cms.componentRatio')}</option><option value="free">{t('cms.freeCrop')}</option>
            {[[16/9,'16:9'],[4/3,'4:3'],[1,'1:1'],[3/4,'3:4']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {cropPreset === 'free' && <input aria-label={t('cms.cropRatio')} type="range" min="0.25" max="4" step="0.01" value={cropAspect} onChange={e => setCropAspect(Number(e.target.value))} />}
          <Button variant="outline" onClick={() => {setRotation(v => (v + 270) % 360); setInitialCrop(undefined); setInitialPixels(undefined); setCrop({x:0,y:0}); setZoom(1);}}>{t('cms.rotateLeft')}</Button>
          <Button variant="outline" onClick={() => {setRotation(v => (v + 90) % 360); setInitialCrop(undefined); setInitialPixels(undefined); setCrop({x:0,y:0}); setZoom(1);}}>{t('cms.rotateRight')}</Button>
          <output>{rotation}°</output>
        </fieldset>
        {uploadProgress !== null && saving && <div role="status"><progress max="100" value={uploadProgress} /> {uploadProgress < 100 ? t('cms.uploadProgress', {percent:uploadProgress}) : t('cms.processingImage')}</div>}
        {/* Focal-point picker */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-navy-500">
              {t('cms.focalPoint')}
            </span>
            <span className="text-xs text-navy-400">
              {t('cms.coordinateX')} {focal.x} · {t('cms.coordinateY')} {focal.y}
            </span>
          </div>
          <div
            className="relative w-full overflow-hidden rounded-lg bg-navy-950"
            style={{ aspectRatio: String(aspect) }}
          >
            <Cropper
              key={previewSrc}
              image={previewSrc}
              crop={crop}
              zoom={zoom}
              aspect={cropAspect}
              rotation={rotation}
              onCropChange={value => { if (!saving) setCrop(value); }}
              onZoomChange={value => { if (!saving) setZoom(value); }}
              initialCroppedAreaPercentages={initialCrop}
              initialCroppedAreaPixels={initialPixels}
              onCropComplete={(area, pixels) => { setCroppedArea(area); setCroppedAreaPixels(pixels); }}
              onCropAreaChange={(area, pixels) => { setCroppedArea(area); setCroppedAreaPixels(pixels); }}
            />
          </div>
          <label className="mt-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-navy-500">
            {t('cms.zoom')}
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-gold-500"
              aria-label={t('cms.zoom')}
              disabled={saving}
            />
          </label>
          <p className="mt-1.5 text-xs text-navy-400">{t('cms.focalHint')}</p>
        </div>

        {/* Upload */}
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => void onDrop(event)}
          className="rounded-xl border border-dashed border-navy-200 p-4"
        >
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm font-medium text-navy-800 hover:bg-navy-50">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {t('cms.uploadImage')}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={onFileChange}
              disabled={saving || uploading}
            />
          </label>
          <p className="mt-2 text-xs text-navy-400">{t('cms.imageDropHint')} {t('cms.imageSizeLimit')}</p>
        </div>

        <fieldset disabled={saving} className="space-y-3">
          <legend className="text-sm font-semibold">{t('cms.mediaLibrary')}</legend>
          <SearchSelect className={fieldClass} aria-label={t('cms.existingImage')} value={selectedFileId ?? ''} onChange={e => {
            const file = library.find(file => file.id === e.target.value);
            if (!file) {
              const block = getMedia(blockKey);
              setSelectedFileId(undefined); setPreviewSrc(block?.image_url || fallbackSrc); setPendingFile(null);
              setInitialCrop(block?.crop_data?.unit === 'percent' ? block.crop_data : undefined);
              setInitialPixels(block?.crop_data && block.crop_data.unit !== 'percent' ? block.crop_data : undefined);
              setCrop({x:0,y:0}); setZoom(1); setCroppedArea(null); setCroppedAreaPixels(null);
              return;
            }
            setSelectedFileId(file.id); setPreviewSrc(file.url); setPendingFile(null);
            setInitialCrop(undefined); setInitialPixels(undefined); setCrop({x:0,y:0}); setZoom(1); setCroppedArea(null); setCroppedAreaPixels(null);
          }}>
            <option value="">{t('cms.keepCurrentImage')}</option>
            {library.map(file => <option key={file.id} value={file.id}>{file.filename} ({file.usage.length})</option>)}
          </SearchSelect>
          {selectedFileId && <p className="text-xs">{library.find(f => f.id === selectedFileId)?.usage.map(u => u.page || u.key).join(', ') || t('cms.unusedImage')}</p>}
          {selectedFileId && library.find(f => f.id === selectedFileId)?.usage.length === 0 && <Button variant="ghost" onClick={async () => {
            try { await guardCms(() => cmsService.deleteLibraryMedia(selectedFileId)); setLibrary(items => items.filter(f => f.id !== selectedFileId)); setSelectedFileId(undefined); setPreviewSrc(getMedia(blockKey)?.image_url || fallbackSrc); setInitialCrop(undefined); setInitialPixels(undefined); setCrop({x:0,y:0}); setZoom(1); setCroppedArea(null); setCroppedAreaPixels(null); }
            catch(error) { pushError(error, t('cms.saveError')); }
          }}>{t('cms.deleteUnusedImage')}</Button>}
          <label className="block text-sm">{t('cms.mobileImage')}
            <SearchSelect className={fieldClass} value={mobileFileId ?? ''} onChange={e => { setMobileFileId(e.target.value || null); setPendingMobileFile(null); resetMobileCrop(); }}>
              <option value="">{t('cms.useDesktopImage')}</option>
              {library.map(file => <option key={file.id} value={file.id}>{file.filename}</option>)}
            </SearchSelect>
          </label>
          <label className="block text-sm">{t('cms.uploadMobileImage')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={saving || uploading} onChange={e => {
            const file = e.target.files?.[0];
            const validated = file && validateImage(file);
            if (validated) { setPendingMobileFile(validated); resetMobileCrop(); }
            e.target.value = '';
          }} /></label>
          {(['x','y'] as const).map(axis => {
            const label = t('cms.desktopFocal', { axis });
            return <label key={axis} className="block text-sm">{label}: {focal[axis]}
              <input aria-label={label} className="w-full" type="range" min="0" max="100" value={focal[axis]} onChange={e => { setFocal(v => ({...v,[axis]:Number(e.target.value)})); setImageStyle(v => ({...v, alignment:undefined})); }} />
            </label>;
          })}
          {(['x','y'] as const).map(axis => {
            const label = t('cms.mobileFocal', { axis });
            return <label key={axis} className="block text-sm">{label}: {mobileFocal[axis]}
              <input aria-label={label} className="w-full" type="range" min="0" max="100" value={mobileFocal[axis]} onChange={e => setMobileFocal(v => ({...v,[axis]:Number(e.target.value)}))} />
            </label>;
          })}
          {([
            ['brightness', 'cms.brightness'],
            ['contrast', 'cms.contrast'],
            ['saturation', 'cms.saturation'],
          ] as const).map(([field, labelKey]) => <label key={field} className="block text-sm">{t(labelKey)}: {imageStyle[field] ?? 100}%
            <input aria-label={t(labelKey)} className="w-full" type="range" min="0" max="200" value={imageStyle[field] ?? 100} onChange={e => setImageStyle(v => ({...v,[field]:Number(e.target.value)}))} />
          </label>)}
          <label className="block text-sm">{t('cms.alignment')}<SearchSelect className={fieldClass} value={imageStyle.alignment ?? ''} onChange={e => { const alignment = (e.target.value || undefined) as ImageStyle['alignment']; setImageStyle(v => ({...v, alignment})); if (alignment) setFocal(v => ({...v,x:alignment === 'left' ? 0 : alignment === 'right' ? 100 : 50})); }}>
            <option value="">{t('cms.customAlignment')}</option>
            <option value="left">{t('cms.alignLeft')}</option>
            <option value="center">{t('cms.alignCenter')}</option>
            <option value="right">{t('cms.alignRight')}</option>
          </SearchSelect></label>
          <label className="block text-sm">{t('cms.gradient')}<SearchSelect className={fieldClass} value={imageStyle.gradient ?? 'none'} onChange={e => setImageStyle(v => ({...v, gradient:e.target.value as ImageStyle['gradient']}))}>
            <option value="none">{t('cms.gradientNone')}</option>
            <option value="right">{t('cms.gradientRight')}</option>
            <option value="bottom">{t('cms.gradientBottom')}</option>
          </SearchSelect></label>
          {([
            ['gradient_start', 'cms.gradientStart'],
            ['gradient_middle', 'cms.gradientMiddle'],
            ['gradient_end', 'cms.gradientEnd'],
          ] as const).map(([field, labelKey]) => <label key={field} className="block text-sm">{t(labelKey)}
            <input aria-label={t(labelKey)} className="w-full" type="range" min="0" max="1" step=".05" value={imageStyle[field] ?? 0} onChange={e => setImageStyle(v => ({...v,[field]:Number(e.target.value)}))} />
          </label>)}
        </fieldset>
        <fieldset disabled={saving} data-cms-mobile-crop className="space-y-3">
          <legend className="text-sm font-semibold">{t('cms.mobileCrop')}</legend>
          <Button variant="outline" onClick={() => {setMobileRotation(v => (v + 90) % 360); resetMobileCrop();}}>{t('cms.rotateRight')} ({mobileRotation}°)</Button>
          <div className="relative mx-auto w-full max-w-xs overflow-hidden rounded-lg bg-navy-950" style={{aspectRatio:'3 / 4'}}>
            <Cropper key={mobileSource} image={mobileSource} crop={mobilePan} zoom={mobileZoom} aspect={3/4} rotation={mobileRotation}
              initialCroppedAreaPercentages={initialMobileCrop} initialCroppedAreaPixels={initialMobilePixels}
              onCropChange={value => { if (!saving) setMobilePan(value); }}
              onZoomChange={value => { if (!saving) setMobileZoom(value); }}
              onCropAreaChange={area => setMobileCrop({...area,unit:'percent'})} />
          </div>
          <label className="block text-sm">{t('cms.mobileZoom')}
            <input aria-label={t('cms.mobileZoom')} className="w-full" type="range" min="1" max="3" step=".05" value={mobileZoom} onChange={e => setMobileZoom(Number(e.target.value))} />
          </label>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          {(['desktop', 'mobile'] as const).map(device => {
            const block = getMedia(blockKey);
            const mobileSrc = mobilePreviewUrl || (mobileFileId ? library.find(file => file.id === mobileFileId)?.url || (mobileFileId === block?.mobile_file_id ? block.mobile_image_url : null) : null);
            const separateMobile = device === 'mobile' && !!mobileSrc;
            const desktopCrop = croppedArea ? { ...croppedArea, unit: 'percent' as const } : initialCrop ?? initialPixels;
            const previewCrop = device === 'mobile' ? mobileCrop ?? (separateMobile ? null : desktopCrop) : desktopCrop;
            return <figure key={device}>
              <figcaption className="mb-2 text-xs font-semibold text-navy-500">{t(device === 'desktop' ? 'cms.desktopPreview' : 'cms.mobilePreview')}</figcaption>
              <div data-cms-image-preview={device} className="relative overflow-hidden rounded-lg bg-navy-950" style={{aspectRatio: device === 'mobile' ? '3 / 4' : String(aspect)}}
                onClick={event => {
                  if (saving) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  const point = { x: Math.round((event.clientX - rect.left) / rect.width * 100), y: Math.round((event.clientY - rect.top) / rect.height * 100) };
                  if (device === 'mobile') setMobileFocal(point);
                  else { setFocal(point); setImageStyle(style => ({...style, alignment: undefined})); }
                }}>
                <CmsImage src={separateMobile ? mobileSrc! : previewSrc} alt={altValues[active] ?? ''} title={seoTitleValues[active] ?? ''}
                  rotation={device === 'mobile' ? mobileRotation : rotation} crop={previewCrop} focal={device === 'mobile' ? mobileFocal : focal} imageStyle={device === 'mobile' ? {...imageStyle, alignment:undefined} : imageStyle} overlay={overlay}
                  dimensions={separateMobile ? block?.mobile_image_dimensions : null} />
              </div>
            </figure>;
          })}
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={pagePreview} onChange={e => setPagePreview(e.target.checked)} />{t('cms.pageContextPreview')}</label>
        {pagePreview && <div className="grid gap-4 sm:grid-cols-2">{(['desktop','mobile'] as const).map(device => <CmsPageImagePreview key={device} device={device} title={t(device === 'desktop' ? 'cms.desktopPreview' : 'cms.mobilePreview')} draft={{
          key:blockKey, image_url:previewSrc, mobile_image_url:mobileSource, alt:decorative ? '' : altValues[active] ?? '',
          focal_point:focal, mobile_focal_point:mobileFocal, crop_data:croppedArea ? {...croppedArea, unit:'percent'} : initialCrop ?? initialPixels,
          mobile_crop_data:mobileCrop, rotation, mobile_rotation:mobileRotation, image_style:imageStyle, overlay,
        }} />)}</div>}
        <Button variant="ghost" disabled={saving} onClick={() => {
          setInitialCrop(undefined); setInitialPixels(undefined); setCrop({x:0,y:0}); setZoom(1);
          setCroppedArea(null); setCroppedAreaPixels(null); setFocal({x:50,y:50}); setMobileFocal({x:50,y:50});
          resetMobileCrop(); setRotation(0); setMobileRotation(0); setCropAspect(aspect); setCropPreset('component');
          setImageStyle({...defaultStyle}); setOverlay(0);
        }}>{t('cms.resetImageAdjustments')}</Button>
        {/* Overlay slider */}
        <div>
          <label className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-navy-500">
            {t('cms.overlay')}
            <span className="font-normal normal-case text-navy-400">
              {overlay.toFixed(2)}
            </span>
          </label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={overlay}
            onChange={(e) => setOverlay(Number(e.target.value))}
            className="w-full accent-gold-500"
            aria-label={t('cms.overlay')}
            disabled={saving}
          />
        </div>

        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={decorative} disabled={saving} onChange={e => setDecorative(e.target.checked)} />{t('cms.decorativeImage')}</label>
        {versions.length > 0 && <fieldset disabled={saving} className="flex gap-2">
          <select aria-label={t('cms.previousVersion')} value={restoreRevision} onChange={e => setRestoreRevision(e.target.value)}><option value="">{t('cms.previousVersion')}</option>{versions.map(v => <option key={v.revision} value={v.revision}>{v.revision} · {v.created_at}</option>)}</select>
          <Button variant="outline" disabled={!restoreRevision} onClick={async () => {
            setSaving(true);
            try { await guardCms(() => cmsService.restoreMedia(blockKey, Number(restoreRevision), expectedRevision.current)); window.location.reload(); }
            catch(error) { pushError(error, t('cms.saveError')); setSaving(false); }
          }}>{t('cms.restoreVersion')}</Button>
        </fieldset>}
        {/* Alt text (per locale) */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-500">
            {t('cms.altText')}
          </label>
          <div className="mb-2">
            <LocaleTabs active={active} onChange={setActive} />
          </div>
          <input
            key={active}
            data-cms-media-text="alt_by_locale"
            type="text"
            value={altValues[active] ?? ''}
            disabled={loadingMeta || saving}
            onChange={(e) => setAltValues((v) => ({ ...v, [active]: e.target.value }))}
            className={fieldClass}
            placeholder={t('cms.altPlaceholder')}
            aria-label={`${t('cms.altText')} ${TAG_LABEL[active]}`}
          />
          <label className="mb-1.5 mt-4 block text-xs font-semibold uppercase tracking-wide text-navy-500">
            {t('cms.imageSeoTitle')}
          </label>
          <input
            key={`seo-${active}`}
            data-cms-media-text="seo_title_by_locale"
            type="text"
            value={seoTitleValues[active] ?? ''}
            disabled={loadingMeta || saving}
            onChange={(e) => setSeoTitleValues((v) => ({ ...v, [active]: e.target.value }))}
            className={fieldClass}
            placeholder={t('cms.imageSeoTitle')}
            aria-label={`${t('cms.imageSeoTitle')} ${TAG_LABEL[active]}`}
          />
          <Button type="button" variant="outline" className="mt-3" data-cms-publish-image-text
            onClick={publishImageText} disabled={saving || loadingMeta || textRevision === null || !hasTextEdits}>
            {t('cms.publishImageText')}
          </Button>
        </div>
      </div>
      <ModalFooter onCancel={onClose} onSave={onSave} saving={saving || uploading || loadingMeta} />
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 3. SEO edit modal
// ---------------------------------------------------------------------------

const ROBOTS_OPTIONS = ['index,follow', 'noindex,nofollow'] as const;

export function SeoEditModal({
  open,
  onClose,
  pageSlug,
}: {
  open: boolean;
  onClose: () => void;
  pageSlug: string | null;
}) {
  const { t } = useIntl();
  const { push, pushError } = useToast();
  const { getSeo, saveSeo, localeTag, editorLocales } = useCms();

  const [active, setActive] = React.useState<LocaleTag>(localeTag);
  const [titles, setTitles] = React.useState<ByTag>({});
  const [titleBase, setTitleBase] = React.useState<ByTag>({});
  const [descs, setDescs] = React.useState<ByTag>({});
  const [descBase, setDescBase] = React.useState<ByTag>({});
  const [robots, setRobots] = React.useState<string>('index,follow');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const seo = getSeo();
    const seedTitle: ByTag = { [localeTag]: seo?.title ?? '' };
    const seedDesc: ByTag = { [localeTag]: seo?.description ?? '' };
    setTitles(seedTitle);
    setTitleBase(seedTitle);
    setDescs(seedDesc);
    setDescBase(seedDesc);
    setRobots(seo?.robots ?? 'index,follow');
    setActive(initialEditorLocale(localeTag, editorLocales));
  }, [open, localeTag, getSeo, editorLocales]);

  const onSave = async () => {
    if (!pageSlug) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      const title_by_locale = changedByLocale(titles, titleBase);
      const description_by_locale = changedByLocale(descs, descBase);
      await saveSeo(pageSlug, {
        title_by_locale: Object.keys(title_by_locale).length ? title_by_locale : undefined,
        description_by_locale: Object.keys(description_by_locale).length
          ? description_by_locale
          : undefined,
        robots,
      });
      push({ tone: 'success', title: t('cms.saved') });
      onClose();
    } catch (err) {
      pushError(err, t('cms.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <ModalHeader title={t('cms.seoTitle')} desc={pageSlug ?? t('cms.noPage')} />
      <div className="space-y-4 overflow-y-auto px-6 py-5">
        <LocaleTabs active={active} onChange={setActive} />
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-500">
            {t('cms.metaTitle')}
          </label>
          <input
            key={`title-${active}`}
            type="text"
            value={titles[active] ?? ''}
            onChange={(e) => setTitles((v) => ({ ...v, [active]: e.target.value }))}
            className={fieldClass}
            aria-label={`${t('cms.metaTitle')} ${TAG_LABEL[active]}`}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-500">
            {t('cms.metaDescription')}
          </label>
          <textarea
            key={`desc-${active}`}
            value={descs[active] ?? ''}
            onChange={(e) => setDescs((v) => ({ ...v, [active]: e.target.value }))}
            rows={3}
            className={fieldClass}
            aria-label={`${t('cms.metaDescription')} ${TAG_LABEL[active]}`}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-500">
            {t('cms.robots')}
          </label>
          <SearchSelect
            value={robots}
            onChange={(e) => setRobots(e.target.value)}
            className={fieldClass}
            aria-label={t('cms.robots')}
          >
            {ROBOTS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </SearchSelect>
        </div>
        {!pageSlug ? (
          <p className="text-xs text-rose-500">{t('cms.noPageHint')}</p>
        ) : null}
      </div>
      <ModalFooter onCancel={onClose} onSave={onSave} saving={saving} />
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 4. Global settings modal
// ---------------------------------------------------------------------------

interface GlobalKeyDef {
  key: string;
  /** When true the value is a per-locale map; otherwise a plain string. */
  perLocale?: boolean;
  labelKey: string;
  placeholder?: string;
}

const GLOBAL_KEYS: GlobalKeyDef[] = [
  { key: 'header.cta.label', perLocale: true, labelKey: 'cms.global.headerCtaLabel' },
  { key: 'header.cta.path', labelKey: 'cms.global.headerCtaPath', placeholder: 'diensten/winterstalling' },
  { key: 'company.email', labelKey: 'cms.global.email' },
  { key: 'company.phone', labelKey: 'cms.global.phone' },
  { key: 'company.address.street', labelKey: 'cms.global.street' },
  { key: 'company.address.postal_code', labelKey: 'cms.global.postalCode' },
  { key: 'company.address.city', labelKey: 'cms.global.city' },
  { key: 'footer.tagline', perLocale: true, labelKey: 'cms.global.tagline' },
  { key: 'social.facebook_url', labelKey: 'cms.global.facebook' },
  { key: 'social.instagram_url', labelKey: 'cms.global.instagram' },
];

export function GlobalSettingsModal({
  open,
  onClose,
  headerOnly = false,
  onlyKeys,
  fallbackValues,
}: {
  open: boolean;
  onClose: () => void;
  headerOnly?: boolean;
  onlyKeys?: string[];
  fallbackValues?: Record<string, GlobalValue>;
}) {
  const { t } = useIntl();
  const { push, pushError } = useToast();
  const { saveGlobal, localeTag, editorLocales } = useCms();

  const [active, setActive] = React.useState<LocaleTag>(localeTag);
  // Plain string values, keyed by global key.
  const [strings, setStrings] = React.useState<Record<string, string>>({});
  // Per-locale values, keyed by global key then locale tag.
  const [maps, setMaps] = React.useState<Record<string, ByTag>>({});
  const dirty = React.useRef(new Set<string>());
  const dirtyLocales = React.useRef(new Map<string, Set<LocaleTag>>());
  const revisions = React.useRef<Record<string, string | null>>({});
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const headerCtaFallback = t('yardPricing.winterstalling');
  const defaults = React.useRef(fallbackValues);
  defaults.current = fallbackValues;

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    dirty.current.clear();
    dirtyLocales.current.clear();
    setLoading(true);
    setFailed(false);
    void cmsService.globalSettings().then(result => {
      if (cancelled) return;
      const { settings, revisions: loaded } = result;
      if (!settings || !loaded) throw new Error('Settings revisions are missing.');
      revisions.current = loaded;
      const nextStrings: Record<string, string> = {};
      const nextMaps: Record<string, ByTag> = {};
      for (const def of GLOBAL_KEYS) {
        const raw = settings[def.key] ?? defaults.current?.[def.key];
        if (def.perLocale) {
          nextMaps[def.key] = Object.fromEntries(editorLocales.map(tag => [
            tag, typeof raw === 'string' ? raw : raw?.[tag] ??
              (def.key === 'header.cta.label' && tag === localeTag ? headerCtaFallback : ''),
          ]));
        } else {
          nextStrings[def.key] = typeof raw === 'string' ? raw : def.placeholder ?? '';
        }
      }
      setStrings(nextStrings);
      setMaps(nextMaps);
      setActive(initialEditorLocale(localeTag, editorLocales));
    }).catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, localeTag, editorLocales, headerCtaFallback]);

  const onSave = async () => {
    setSaving(true);
    try {
      let headerPath = strings['header.cta.path'];
      try { if (dirty.current.has('header.cta.path')) headerPath = normalizeHeaderDestination(headerPath ?? ''); }
      catch { push({ tone: 'error', title: t('cms.invalidCtaLink') }); return; }
      for (const def of GLOBAL_KEYS.filter((def) => (!headerOnly || def.key.startsWith('header.cta.')) && (!onlyKeys || onlyKeys.includes(def.key)))) {
        if (dirty.current.has(def.key)) {
          const value: GlobalValue = def.perLocale
            ? Object.fromEntries([...(dirtyLocales.current.get(def.key) ?? [])].map(tag => [tag, maps[def.key]?.[tag] ?? '']))
            : (def.key === 'header.cta.path' ? headerPath : strings[def.key]) ?? '';
          revisions.current[def.key] = await saveGlobal(def.key, value, revisions.current[def.key], !!def.perLocale);
          dirty.current.delete(def.key);
          dirtyLocales.current.delete(def.key);
        }
      }
      push({ tone: 'success', title: t('cms.saved') });
      onClose();
    } catch (err) {
      pushError(err, t('cms.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <ModalHeader title={t('cms.globalTitle')} desc={t('cms.globalDesc')} />
      {failed && <p role="alert" className="px-6 pt-4 text-sm text-red-700">{t('cms.loadError')}</p>}
      <fieldset disabled={loading || failed || saving} className="min-w-0 space-y-4 overflow-y-auto px-6 py-5">
        {GLOBAL_KEYS.filter((def) => (!headerOnly || def.key.startsWith('header.cta.')) && (!onlyKeys || onlyKeys.includes(def.key))).map((def) => (
          <div key={def.key} data-cms-setting-editor={def.key}>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-navy-500">
              {t(def.labelKey)}
              {def.perLocale ? (
                <span className="font-normal normal-case text-navy-400">
                  {TAG_LABEL[active]}
                </span>
              ) : null}
            </label>
            {def.perLocale ? (
              <>
                <div className="mb-2">
                  <LocaleTabs active={active} onChange={setActive} />
                </div>
                <input
                  key={`${def.key}-${active}`}
                  data-cms-setting-input={def.key}
                  type="text"
                  value={maps[def.key]?.[active] ?? ''}
                  onChange={(e) => { dirty.current.add(def.key);
                    const locales = dirtyLocales.current.get(def.key) ?? new Set<LocaleTag>();
                    locales.add(active);
                    dirtyLocales.current.set(def.key, locales);
                    setMaps((m) => ({
                      ...m,
                      [def.key]: { ...m[def.key], [active]: e.target.value },
                    })); }
                  }
                  className={fieldClass}
                  aria-label={`${t(def.labelKey)} ${TAG_LABEL[active]}`}
                />
              </>
            ) : def.key === 'header.cta.path' ? (
            <SearchSelect className={fieldClass} aria-label={t(def.labelKey)} value={strings[def.key] ?? ''} onChange={e => { dirty.current.add(def.key); setStrings(s => ({...s,[def.key]:e.target.value})); }}>
                {CTA_ROUTES.map(route => <option key={route} value={route}>{route || 'Home'}</option>)}
              </SearchSelect>
            ) : (
              <input
                data-cms-setting-input={def.key}
                type="text"
                value={strings[def.key] ?? ''}
                onChange={(e) => { dirty.current.add(def.key);
                  setStrings((s) => ({ ...s, [def.key]: e.target.value })); }
                }
                className={fieldClass}
                placeholder={def.placeholder}
                aria-label={t(def.labelKey)}
              />
            )}
          </div>
        ))}
      </fieldset>
      <ModalFooter onCancel={onClose} onSave={onSave} saving={saving} disabled={loading || failed} />
    </Modal>
  );
}
