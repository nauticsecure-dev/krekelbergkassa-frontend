'use client';

import { useIntl } from '@/i18n/IntlProvider';
import * as React from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Fragment, Slice } from '@tiptap/pm/model';
import { safeLink, safeRichHtml } from './rich-text';

/** Compact Simple Editor controls inside the existing CMS popup, using MIT Tiptap. */
export function RichTextField({ value, onChange, disabled, label, id, fieldKey }: {
  value: string; onChange: (value: string) => void; disabled?: boolean; label: string; id?: string; fieldKey?: string;
}) {
  const { t } = useIntl();
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [url, setUrl] = React.useState('');
  const [error, setError] = React.useState('');
  const lastEmitted = React.useRef<string | null>(null);
  const pendingEmitted = React.useRef<string[]>([]);
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      blockquote: false, codeBlock: false, code: false, horizontalRule: false,
      strike: false, underline: false, trailingNode: false,
      link: { openOnClick: false, autolink: false, linkOnPaste: false,
        HTMLAttributes: { target: null, rel: null, class: null }, isAllowedUri: url => safeLink(url) },
    })],
    content: safeRichHtml(value),
    editable: !disabled,
    editorProps: {
      attributes: { role: 'textbox', 'aria-label': label, 'aria-multiline': 'true', 'data-cms-input': '',
        ...(id ? { id } : {}), ...(fieldKey ? { 'data-cms-text-input': fieldKey } : {}),
        class: 'cms-rich-text max-h-[45vh] min-h-[230px] overflow-y-auto p-4 outline-none focus:ring-2 focus:ring-inset focus:ring-navy-200' },
      handlePaste: (view, event) => {
        if (disabled) return true;
        event.preventDefault();
        const text = (event.clipboardData?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n');
        if (text.includes('\n')) {
          // Word styles are discarded, while paragraph boundaries remain editable.
          const paragraphs = text.split('\n').map(line => view.state.schema.nodes.paragraph.create(
            null, line ? view.state.schema.text(line) : undefined,
          ));
          view.dispatch(view.state.tr.replaceSelection(new Slice(Fragment.fromArray(paragraphs), 1, 1)).scrollIntoView());
        } else {
          view.dispatch(view.state.tr.insertText(text));
        }
        return true;
      },
      handleDrop: () => true,
    },
    onUpdate: ({ editor }) => {
      const html = editor.isEmpty ? '' : editor.getHTML();
      lastEmitted.current = html;
      pendingEmitted.current.push(html);
      if (pendingEmitted.current.length > 128) pendingEmitted.current.shift();
      onChangeRef.current(html);
    },
  });
  React.useEffect(() => { editor?.setEditable(!disabled, false); }, [editor, disabled]);
  React.useEffect(() => {
    if (!editor) return;
    // A parent render can acknowledge an earlier keystroke after the editor
    // has already accepted another. Never replay that acknowledgement into
    // the document or it will replace newer text and reset the caret.
    const acknowledged = pendingEmitted.current.indexOf(value);
    if (acknowledged >= 0) {
      pendingEmitted.current.splice(0, acknowledged + 1);
      return;
    }
    if (value === lastEmitted.current || safeRichHtml(value) === editor.getHTML()) return;
    pendingEmitted.current = [];
    editor.commands.setContent(safeRichHtml(value), { emitUpdate: false });
  }, [editor, value]);
  const button = (text: string, run: (editor: Editor) => void, active = false) => <button type="button" title={text}
    aria-label={text} aria-pressed={active} disabled={disabled || !editor}
    className={`rounded px-2 py-1.5 hover:bg-navy-100 disabled:opacity-40 ${active ? 'bg-navy-100 font-semibold' : ''}`}
    onMouseDown={event => event.preventDefault()} onClick={() => { if (editor && !disabled) run(editor); }}>{text}</button>;
  return <div className="rounded-lg border border-navy-200 bg-white" data-cms-editor="tiptap">
    <div role="toolbar" aria-label="Tekstopmaak" className="sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-t-lg border-b border-navy-100 bg-white p-2 text-sm text-navy-900">
      {button('Alinea', e => e.chain().focus().setParagraph().run(), editor?.isActive('paragraph'))}
      {([2, 3, 4] as const).map(level => <React.Fragment key={level}>{button(`H${level}`, e => e.chain().focus().setHeading({ level }).run(), editor?.isActive('heading', { level }))}</React.Fragment>)}
      {button('Vet', e => e.chain().focus().toggleBold().run(), editor?.isActive('bold'))}
      {button('Cursief', e => e.chain().focus().toggleItalic().run(), editor?.isActive('italic'))}
      {button('• Lijst', e => e.chain().focus().toggleBulletList().run(), editor?.isActive('bulletList'))}
      {button('1. Lijst', e => e.chain().focus().toggleOrderedList().run(), editor?.isActive('orderedList'))}
      {button('Link', e => { setUrl(e.getAttributes('link').href ?? ''); setError(''); setLinkOpen(true); }, editor?.isActive('link'))}
      {button('Regeleinde', e => e.chain().focus().setHardBreak().run())}
      {button('↶', e => e.chain().focus().undo().run())}
      {button('↷', e => e.chain().focus().redo().run())}
      {button('Opmaak wissen', e => e.chain().focus().unsetAllMarks().clearNodes().run())}
    </div>
    {linkOpen && <div className="flex flex-wrap gap-2 border-b p-2">
      <input aria-label="Linkadres" disabled={disabled} className="min-w-0 flex-1 rounded border px-2 py-1 text-sm" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://… of /diensten" />
      <button type="button" disabled={disabled || !editor} onClick={() => {
        if (!safeLink(url)) { setError('Gebruik een http(s)-link, /pagina of #anker.'); return; }
        if (!editor) return;
        const chain = editor.chain().focus();
        if (editor.state.selection.empty && !editor.isActive('link')) chain.insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
        else chain.extendMarkRange('link').setLink({ href: url }).run();
        setLinkOpen(false); setUrl('');
      }}>{t('cmsEditorCopy.apply')}</button>
      <button type="button" onClick={() => setLinkOpen(false)}>{t('cmsEditorCopy.cancel')}</button>
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </div>}
    <EditorContent editor={editor} />
  </div>;
}
