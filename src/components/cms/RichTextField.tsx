'use client';

import * as React from 'react';
import { hasRichText, safeLink, safeRichHtml } from './rich-text';

/** Small native editing surface inside the existing CMS modal. */
export function RichTextField({ value, onChange, disabled, label, id, fieldKey }: {
  value: string; onChange: (value: string) => void; disabled?: boolean; label: string; id?: string; fieldKey?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [url, setUrl] = React.useState('');
  const [error, setError] = React.useState('');
  const selection = React.useRef<Range | null>(null);
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (element && element.innerHTML !== safeRichHtml(value)) element.innerHTML = safeRichHtml(value);
  }, [value]);
  const emit = () => {
    if (ref.current) onChange(hasRichText(ref.current.innerHTML) ? ref.current.innerHTML : ref.current.innerText);
  };
  const command = (name: string, argument?: string) => {
    if (disabled) return;
    ref.current?.focus();
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(name, false, argument);
    if (name === 'removeFormat') {
      document.execCommand('unlink');
      for (const list of ['insertUnorderedList', 'insertOrderedList']) {
        if (document.queryCommandState(list)) document.execCommand(list);
      }
      document.execCommand('formatBlock', false, 'p');
    }
    emit();
  };
  const button = (label: string, name: string, argument?: string) => <button type="button" title={label}
    aria-label={label} disabled={disabled} className="rounded px-2 py-1.5 hover:bg-navy-100 disabled:opacity-40"
    onPointerDown={event => event.preventDefault()} onMouseDown={event => event.preventDefault()} onClick={() => command(name, argument)}>{label}</button>;
  return <div className="rounded-lg border border-navy-200 bg-white">
    <div role="toolbar" aria-label="Tekstopmaak" className="sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-t-lg border-b border-navy-100 bg-white p-2 text-sm text-navy-900">
      {button('Alinea', 'formatBlock', 'p')}
      {button('H2', 'formatBlock', 'h2')}{button('H3', 'formatBlock', 'h3')}{button('H4', 'formatBlock', 'h4')}
      {button('Vet', 'bold')}{button('Cursief', 'italic')}
      {button('• Lijst', 'insertUnorderedList')}{button('1. Lijst', 'insertOrderedList')}
      <button type="button" disabled={disabled} className="rounded px-2 py-1.5 hover:bg-navy-100" onPointerDown={event => event.preventDefault()} onMouseDown={event => event.preventDefault()} onClick={() => {
        const current = window.getSelection();
        selection.current = current?.rangeCount && ref.current?.contains(current.anchorNode) ? current.getRangeAt(0).cloneRange() : null;
        setLinkOpen(true); setError('');
      }}>Link</button>
      {button('↶', 'undo')}{button('↷', 'redo')}{button('Opmaak wissen', 'removeFormat')}
    </div>
    {linkOpen && <div className="flex flex-wrap gap-2 border-b p-2">
      <input aria-label="Linkadres" disabled={disabled} className="min-w-0 flex-1 rounded border px-2 py-1 text-sm" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://… of /diensten" />
      <button type="button" disabled={disabled} onClick={() => {
        if (!safeLink(url)) { setError('Gebruik een http(s)-link, /pagina of #anker.'); return; }
        ref.current?.focus();
        const current = window.getSelection();
        if (selection.current && current) { current.removeAllRanges(); current.addRange(selection.current); }
        if (!selection.current || current?.isCollapsed) {
          const link = document.createElement('a'); link.href = url; link.textContent = url;
          command('insertHTML', link.outerHTML);
        } else command('createLink', url);
        setLinkOpen(false); setUrl('');
      }}>Toepassen</button>
      <button type="button" onClick={() => setLinkOpen(false)}>Annuleren</button>
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </div>}
    <div ref={ref} id={id} data-cms-text-input={fieldKey} role="textbox" aria-label={label} aria-multiline="true" aria-disabled={disabled}
      data-cms-input contentEditable={!disabled} suppressContentEditableWarning
      className="cms-rich-text max-h-[45vh] min-h-[230px] overflow-y-auto p-4 outline-none focus:ring-2 focus:ring-inset focus:ring-navy-200"
      onInput={emit} onPaste={event => {
        event.preventDefault();
        // Paste text only: office/browser markup cannot introduce unsafe attributes.
        command('insertText', event.clipboardData.getData('text/plain'));
      }} onDrop={event => event.preventDefault()} />
  </div>;
}
