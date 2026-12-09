'use client';
import { TranslatedText } from '@/components/cms/TranslatedText';
import * as React from 'react';
import { api } from '@/lib/api';
import { useIntl } from '@/i18n/IntlProvider';
import { formatCurrency, intlLocale } from '@/lib/format';
import { getApiErrorMessage } from '@/lib/api-error';
import { serviceCatalogService, type BookingQuote } from '@/lib/services';
import { Button } from '@/components/ui/Button';

export function AppointmentServiceEditor({ id, date, selected, saved }: { id: string; date: string; selected: string[]; saved: () => void }) {
  const { t, locale } = useIntl();
  const [services, setServices] = React.useState<{ service_code: string; name: string }[]>([]);
  const [codes, setCodes] = React.useState(selected);
  const [preview, setPreview] = React.useState<(BookingQuote & { snapshot_hash: string })>();
  const [reason, setReason] = React.useState(''); const [error, setError] = React.useState(''); const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { void serviceCatalogService.services(undefined, locale, { audience: 'booking', date }).then(r => setServices(r.services.flatMap(service => service.service_code ? [{ service_code: service.service_code, name: service.name ?? service.service_code }] : []))).catch(e => setError(getApiErrorMessage(e))); }, [date, locale]);
  const calculate = async () => { setBusy(true); setError(''); try {
    setPreview(await api<BookingQuote & { snapshot_hash: string }>(`/v1/appointments/${id}/services/preview`, { method: 'POST', body: { service_codes: codes } }));
  } catch (e) { setError(getApiErrorMessage(e)); } finally { setBusy(false); } };
  return <details className="mt-5 rounded-lg border p-3"><summary className="cursor-pointer font-semibold"><TranslatedText textKey="reservationEdit.title" /></summary>
    <div className="mt-3 space-y-3">
      {services.map(s => <label key={s.service_code} className="flex items-center gap-2"><input type="checkbox" checked={codes.includes(s.service_code)} onChange={() => { setPreview(undefined); setCodes(previous => previous.includes(s.service_code) ? previous.filter(c => c !== s.service_code) : [...previous, s.service_code]); }} />{s.name}</label>)}
      <Button disabled={!codes.length || busy} onClick={() => void calculate()}><TranslatedText textKey="reservationEdit.preview" /></Button>
      {preview && <><dl>{preview.services.map(line => <div className="flex justify-between" key={line.service_code}><dt>{services.find(s => s.service_code === line.service_code)?.name ?? line.service_code}</dt><dd>{line.is_on_request || line.is_manual ? t('yardPricing.priceOnRequest') : formatCurrency(line.price_incl_vat / 100, intlLocale(locale))}</dd></div>)}
        <div className="flex justify-between"><dt><TranslatedText textKey="yardPricing.vat" /></dt><dd>{formatCurrency((preview.total_vat ?? 0) / 100, intlLocale(locale))}</dd></div>
        <div className="flex justify-between font-bold"><dt><TranslatedText textKey="reservationEdit.total" /></dt><dd>{formatCurrency(preview.total_incl_vat / 100, intlLocale(locale))}</dd></div></dl>
        <label className="block"><TranslatedText textKey="smartServices.reason" /><input className="input-base mt-1 w-full" value={reason} onChange={e => setReason(e.target.value)} /></label>
        <Button disabled={busy || reason.trim().length < 3} onClick={async () => { setBusy(true); setError(''); try {
          await api(`/v1/appointments/${id}/services`, { method: 'PATCH', body: { service_codes: codes, reason, expected_snapshot_hash: preview.snapshot_hash, expected_total_cents: preview.total_incl_vat, expected_pricing_version: preview.pricing_version } }); setPreview(undefined); saved();
        } catch (e) { setError(getApiErrorMessage(e)); setPreview(undefined); } finally { setBusy(false); } }}><TranslatedText textKey="reservationEdit.save" /></Button>
      </>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>
  </details>;
}
