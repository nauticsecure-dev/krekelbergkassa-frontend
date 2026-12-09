'use client';
import { TranslatedText } from '@/components/cms/TranslatedText';
import * as React from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { useIntl } from '@/i18n/IntlProvider';
import { formatCurrency, intlLocale } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { tEnum } from '@/i18n/admin-enums';
type Quote = { id: string; reference: string; status: string; revision: number; customer_name: string; total_cents: number; vat_cents: number; appointment_id?: string; delivery_status?: string;
  lines: { id: string; description: string; net_cents: number; vat_cents: number; total_cents: number; manual: boolean }[] };

export function QuotationPanel({ id, portal = false }: { id: string; portal?: boolean }) {
  const { locale, t } = useIntl(); const [quote, setQuote] = React.useState<Quote>();
  const [prices, setPrices] = React.useState<Record<string, string>>({}); const [date, setDate] = React.useState(''); const [time, setTime] = React.useState('09:00');
  const [error, setError] = React.useState(''); const [busy, setBusy] = React.useState(false);
  const base = portal ? `/v1/portal/quotations/${id}` : `/v1/invoices/${id}/quotation`;
  const options = { auth: !portal, portalAuth: portal };
  const load = React.useCallback(async () => { const row = await api<Quote>(base, { auth: !portal, portalAuth: portal }); setQuote(row); setPrices(Object.fromEntries(row.lines.map(line => [line.id, (line.net_cents / 100).toFixed(2)]))); }, [base, portal]);
  React.useEffect(() => { void load().catch(e => setError(getApiErrorMessage(e))); }, [load]);
  const action = async (suffix: string, body: object, method = 'POST') => { setBusy(true); setError(''); try { await api(base + suffix, { ...options, method, body }); await load(); } catch (e) { setError(getApiErrorMessage(e)); } finally { setBusy(false); } };
  const money = (cents: number) => formatCurrency(cents / 100, intlLocale(locale));
  return <section className="space-y-5 rounded-xl border bg-white p-6">
    <h1 className="heading-display text-3xl"><TranslatedText textKey="quotation.title" /> · {quote?.reference}</h1>
    {quote && <><p>{quote.customer_name} · <strong>{tEnum(t, 'quotationStatuses', quote.status, { defaultValue: t('adminNew.common.unknown') })}</strong> · <TranslatedText textKey="quotation.version" /> {quote.revision}</p>
      <table className="w-full text-left"><thead><tr><th><TranslatedText textKey="quotation.service" /></th><th><TranslatedText textKey="quotation.net" /></th><th><TranslatedText textKey="yardPricing.vat" /></th><th><TranslatedText textKey="reservationEdit.total" /></th></tr></thead>
        <tbody>{quote.lines.map(line => <tr key={line.id} className="border-t"><td className="py-3">{line.description}</td><td>
          {!portal && quote.status === 'draft' && line.manual ? <input aria-label={line.description + ' ' + t('quotation.net')} className="input-base w-28" inputMode="decimal" value={prices[line.id] ?? ''} onChange={e => setPrices(p => ({ ...p, [line.id]: e.target.value }))} /> : money(line.net_cents)}
        </td><td>{money(line.vat_cents)}</td><td>{money(line.total_cents)}</td></tr>)}</tbody>
      </table><p className="text-lg font-semibold"><TranslatedText textKey="reservationEdit.total" />: {money(quote.total_cents)} · <TranslatedText textKey="yardPricing.vat" />: {money(quote.vat_cents)}</p>
      <p><TranslatedText textKey="quotation.conditions" /></p>
      {!portal && quote.status === 'draft' && <div className="flex gap-3"><Button disabled={busy} onClick={() => void action('', { expected_revision: quote.revision, lines: quote.lines.filter(line => line.manual).map(line => ({ id: line.id, net_cents: Math.round(Number((prices[line.id] ?? '').replace(',', '.')) * 100) })) }, 'PATCH')}><TranslatedText textKey="quotation.save" /></Button>
        <Button disabled={busy || quote.total_cents <= 0} onClick={() => void action('/send', { expected_revision: quote.revision })}><TranslatedText textKey="quotation.send" /></Button></div>}
      {portal && quote.status === 'sent' && <div className="flex gap-3"><Button disabled={busy} onClick={() => void action('/response', { expected_revision: quote.revision, decision: 'accept' })}><TranslatedText textKey="quotation.accept" /></Button><Button variant="outline" disabled={busy} onClick={() => void action('/response', { expected_revision: quote.revision, decision: 'reject' })}><TranslatedText textKey="quotation.reject" /></Button></div>}
      {!portal && quote.status === 'accepted' && <div className="space-y-3"><label className="block"><TranslatedText textKey="quotation.date" /><input className="input-base ml-2" type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label className="block"><TranslatedText textKey="quotation.time" /><input className="input-base ml-2" type="time" value={time} onChange={e => setTime(e.target.value)} /></label><Button disabled={busy || !date || !time} onClick={() => void action('/reservation', { expected_revision: quote.revision, date, start_time: time })}><TranslatedText textKey="quotation.convert" /></Button></div>}
      {quote.appointment_id && <Link className="block underline" href={`/${locale}/${portal ? 'dashboard/afspraken?appointment=' : 'admin/afspraken?appointment_id='}${quote.appointment_id}`}><TranslatedText textKey="quotation.reservation" /></Link>}
      {!portal && quote.delivery_status && <p><TranslatedText textKey="quotation.delivery" />: {quote.delivery_status}</p>}
      {!portal && ['failed', 'uncertain'].includes(quote.delivery_status ?? '') && <Button disabled={busy} onClick={() => { if (quote.delivery_status !== 'uncertain' || window.confirm(t('quotation.checkDelivery'))) void action('/retry', { confirm_uncertain_resend: quote.delivery_status === 'uncertain' }); }}><TranslatedText textKey="quotation.retry" /></Button>}
    </>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </section>;
}
