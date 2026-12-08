'use client';

import * as React from 'react';
import { Pencil } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useIntl } from '@/i18n/IntlProvider';
import { useCms, useCmsEditorOpen } from './CmsProvider';
import { TextEditModal } from './LazyCmsModals';
import { fieldSource } from './field-source';
import { hasRichText, isRichField, safeRichHtml } from './rich-text';
import { unsupportedStaticVariables } from './static-copy';

type AsTag = keyof React.JSX.IntrinsicElements;

const BLOCK_TAGS = new Set<string>([
  'p',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'li',
  'blockquote',
  'article',
  'section',
  'ul',
  'ol',
]);

/** Block text must not be wrapped in a span — browsers re-parent <p> out of <span>. */
function usesBlockWrapper(as: AsTag | undefined, className?: string) {
  if (as && BLOCK_TAGS.has(as)) return true;
  if (!className) return false;
  return /\b(block|line-clamp-\d+|flex|inline-flex|grid|w-full)\b/.test(className);
}

interface EditableTextProps {
  /** Stable content-block key, e.g. `diensten.winterstalling.hero.title`. */
  blockKey: string;
  /** Page slug this block belongs to (used in the upsert payload). */
  page: string;
  /** Optional logical section, e.g. `hero`. */
  section?: string;
  /** Block type — `short_text` for headings, `rich_text`/`long_text` for prose. */
  type?: string;
  /** Element to render the resolved text as. Defaults to `<span>`. */
  as?: AsTag;
  className?: string;
  /** Hardcoded fallback rendered when no CMS block exists (card item 9). */
  children: React.ReactNode;
}

/** Extract the plain-text default from `children` for seeding the editor. */
function childrenToText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(childrenToText).join('');
  if (React.isValidElement(node)) {
    return childrenToText((node.props as { children?: React.ReactNode }).children);
  }
  return '';
}

export function EditableText({
  blockKey,
  page,
  section,
  type = 'short_text',
  as,
  className,
  children,
}: EditableTextProps) {
  const { isCmsEditing, retainCmsDrafts, canEdit, getContentBlock, localeTag } = useCms();
  const { t } = useIntl();
  const [open, setOpen] = useCmsEditorOpen();
  const surface = React.useRef<HTMLDivElement & HTMLSpanElement>(null);
  const [nested, setNested] = React.useState(false);
  React.useLayoutEffect(() => {
    if (!isCmsEditing) return;
    const parent = surface.current?.parentElement?.closest('a, button, summary, [role="button"], [role="link"]');
    setNested(!!parent);
    if (!parent) return;
    const activate = (event: Event) => {
      if (event instanceof KeyboardEvent && !['Enter', ' '].includes(event.key)) return;
      const target = event.target instanceof Element ? event.target.closest('[data-cms-block]') : null;
      if (target !== surface.current && !(event instanceof KeyboardEvent && event.target === parent
        && parent.querySelector('[data-cms-block]') === surface.current)) return;
      event.preventDefault(); event.stopPropagation(); setOpen(true);
    };
    parent.addEventListener('click', activate, true);
    parent.addEventListener('keydown', activate, true);
    return () => { parent.removeEventListener('click', activate, true); parent.removeEventListener('keydown', activate, true); };
  }, [isCmsEditing]);

  const fallbackText = React.useMemo(() => childrenToText(children), [children]);
  const candidate = getContentBlock(blockKey)?.value;
  const stored = candidate && unsupportedStaticVariables(blockKey, candidate).length ? undefined : candidate;
  const source = fieldSource(blockKey, localeTag, getContentBlock(blockKey), canEdit);
  // Catalogue translations can reach this field through its translated fallback.
  const richValue = stored ?? (typeof children === 'string' ? children : '');
  const rich = isRichField(type, blockKey) && hasRichText(richValue);
  const Tag = (rich ? 'div' : as ?? 'span') as AsTag;
  const block = rich || usesBlockWrapper(as, className);
  const Wrap = block ? 'div' : 'span';

  // Render the stored value when present, otherwise the hardcoded children so
  // the public site is unchanged until a first edit upserts the key.
  const content: React.ReactNode = stored ?? children;
  const rendered = rich ? <div className="cms-rich-text" dangerouslySetInnerHTML={{ __html: safeRichHtml(richValue) }} /> : content;

  if (!isCmsEditing && !retainCmsDrafts) {
    return <Tag {...source} className={className}>{rendered}</Tag>;
  }

  const stopNav = (event: React.SyntheticEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const openEditor = (event: React.SyntheticEvent) => {
    stopNav(event);
    setOpen(true);
  };

  return (
    <>
      <Wrap
        ref={surface}
        role={isCmsEditing && !nested ? 'group' : undefined}
        tabIndex={isCmsEditing && !nested ? 0 : undefined}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') openEditor(event); }}
        data-cms-block={blockKey}
        {...source}
        className={cn(
          'group/cms pointer-events-auto relative cursor-text',
          block ? 'block' : 'inline-block',
        )}
        onClick={openEditor}
      >
        <Tag className={cn('outline-dashed outline-1 outline-gold-400/60', className)}>
          {rendered}
        </Tag>
        {nested ? <span data-cms-edit aria-hidden="true" className="ml-1 inline-flex text-gold-500"><Pencil className="h-3.5 w-3.5" /></span> : <button
          type="button"
          data-cms-edit
          style={!isCmsEditing ? { display: 'none' } : undefined}
          onClick={openEditor}
          aria-label={t('cms.editText')}
          title={t('cms.editText')}
          className="absolute -right-1 -top-1 z-20 inline-flex h-7 w-7 items-center justify-center rounded-full bg-gold-500 text-white shadow-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>}
      </Wrap>
      {/* Keep portal events outside the editable surface so typing and selecting
          text in the dialog cannot activate the trigger or cancel input focus. */}
      <TextEditModal
        open={open}
        onClose={() => setOpen(false)}
        blockKey={blockKey}
        page={page}
        section={section}
        type={type}
        fallbackText={fallbackText}
      />
    </>
  );
}
