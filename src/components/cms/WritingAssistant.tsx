'use client';
import { useIntl } from '@/i18n/IntlProvider';
import * as React from 'react';
import { cmsService } from '@/lib/services';
import { RichTextField } from './RichTextField';
import { safeRichHtml } from './rich-text';
import { proposalPreservesFacts } from './proposal-safety';

const actions = [
  ['structure', 'Maak tekst netjes', 'Koppen, korte alinea’s en lijstjes'],
  ['improve', 'Maak tekst beter', 'Duidelijker en professioneler schrijven'],
  ['shorten', 'Maak korter', 'Overbodige tekst verwijderen'],
  ['lengthen', 'Maak langer', 'Meer uitleg met behoud van alle bedrijfsfeiten'],
  ['rewrite', 'Herschrijven', 'Een nieuwe formulering met dezelfde betekenis'],
  ['spelling', 'Spelling controleren', 'Spelling, grammatica en interpunctie'],
  ['seo', 'SEO verbeteren', 'Natuurlijke zoektermen en duidelijke koppen'],
] as const;

export function WritingAssistant({ value, locale, rich, disabled, onApply, onPendingChange }: {
  value: string; locale: string; rich: boolean; disabled: boolean;
  onApply: (text: string) => void; onPendingChange: (pending: boolean) => void;
}) {
  const { t } = useIntl();
  const [menu, setMenu] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [action, setAction] = React.useState<string>('structure');
  const [proposal, setProposal] = React.useState<{ original: string; text: string; warnings: string[] } | null>(null);
  const [error, setError] = React.useState('');
  const request = React.useRef(0);
  React.useEffect(() => () => { request.current++; }, []);
  React.useEffect(() => { onPendingChange(!!proposal || loading); }, [proposal, loading, onPendingChange]);
  const generate = async (next = action) => {
    const id = ++request.current;
    setLoading(true); setError(''); setAction(next); setMenu(false);
    try {
      const result = await cmsService.improve({ text: value, locale, action: next, rich_text: rich });
      if (id !== request.current) return;
      if (!result.text?.trim()) throw new Error('Leeg AI-voorstel. Probeer opnieuw.');
      setProposal({ original: value, text: result.text, warnings: result.warnings ?? [] });
    } catch (error) {
      if (id === request.current) setError(error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message : 'AI niet beschikbaar. U kunt handmatig blijven bewerken.');
    } finally { if (id === request.current) setLoading(false); }
  };
  const cancel = () => { request.current++; setLoading(false); setProposal(null); setError(''); };
  return <div className="space-y-3">
    <div className="relative">
      <button type="button" aria-expanded={menu} disabled={disabled || loading || !value.trim()} onClick={() => setMenu(!menu)}
        className="rounded-lg border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-800 disabled:opacity-50">
        {loading ? 'Voorstel maken…' : '✨ Verbeter met ChatGPT'} ▾
      </button>
      {menu && <div className="mt-2 grid gap-1 rounded-xl border border-violet-100 bg-white p-2 shadow-lg" aria-label="Schrijfacties">
        {actions.map(([id, label, description]) => <button key={id} type="button" onClick={() => void generate(id)} className="rounded-lg px-3 py-2 text-left hover:bg-violet-50">
          <span className="block text-sm font-semibold">{label}{id === 'structure' ? ' · Standaard' : ''}</span>
          <span className="text-xs text-navy-500">{description}</span>
        </button>)}
      </div>}
    </div>
    {loading && <div role="status" className="text-sm">{t('cmsEditorCopy.writing')} <button type="button" className="underline" onClick={cancel}>{t('cmsEditorCopy.cancel')}</button></div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {proposal && <section aria-label="AI-voorstel" className="space-y-3 rounded-xl border border-violet-200 p-3">
      <div className="grid gap-4 md:grid-cols-2">
        <div><h3 className="mb-2 font-semibold">{t('cmsEditorCopy.original')}</h3>
          {rich ? <div className="cms-rich-text rounded-lg bg-navy-50 p-3" dangerouslySetInnerHTML={{ __html: safeRichHtml(proposal.original) }} /> : <p className="whitespace-pre-wrap">{proposal.original}</p>}
        </div>
        <div><h3 className="mb-2 font-semibold">{t('cmsEditorCopy.suggestion')}</h3>
          {rich ? <RichTextField label="AI-voorstel bewerken" value={proposal.text} onChange={text => setProposal({ ...proposal, text })} />
            : <textarea aria-label="AI-voorstel bewerken" rows={8} className="w-full rounded border p-3" value={proposal.text} onChange={e => setProposal({ ...proposal, text: e.target.value })} />}
        </div>
      </div>
      <p className="text-xs text-navy-600">{t('cmsEditorCopy.reviewSuggestion')}</p>
      {proposal.warnings.map((warning, index) => <p key={index} role="status" className="text-sm text-amber-800">{warning}</p>)}
      <div className="flex flex-wrap gap-3 text-sm">
        <button type="button" disabled={loading || disabled || !proposal.text.trim()} className="rounded bg-navy-900 px-3 py-2 text-white" onClick={() => {
          if (value !== proposal.original) { setError('De tekst is ondertussen gewijzigd. Kies Opnieuw om uw wijzigingen te behouden.'); return; }
          if (!proposalPreservesFacts(proposal.original, proposal.text, rich)) {
            setError('Het bewerkte voorstel wijzigt cijfers, contactgegevens, links of variabelen. Herstel deze voordat u toepast.'); return;
          }
          onApply(proposal.text); setProposal(null); setError('');
        }}>✓ {t('cmsEditorCopy.apply')}</button>
        <button type="button" disabled={loading || disabled} onClick={() => void generate()}>↻ {t('cmsEditorCopy.retry')}</button>
        <button type="button" onClick={cancel}>{t('cmsEditorCopy.cancel')}</button>
      </div>
    </section>}
  </div>;
}
