'use client';

import { TranslatedText } from '@/components/cms/TranslatedText';
import * as React from 'react';
import { useIntl } from '@/i18n/IntlProvider';
import { Button } from '@/components/ui/Button';
import { portalService } from '@/lib/services';
import { getApiErrorMessage } from '@/lib/api-error';
import type { PortalBoat } from '@/lib/api-types';

export function BoatDetailsForm({ boat, onSaved, onCancel }: { boat?: PortalBoat; onSaved: (boat: PortalBoat) => unknown; onCancel: () => void }) {
  const { t } = useIntl();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const fields = ['name', 'registration_number', 'brand', 'model', 'build_year', 'length_cm', 'width_cm', 'draft_cm', 'weight_kg'] as const;
  const limits: Record<string, [number, number]> = { build_year: [1800, new Date().getFullYear() + 1], length_cm: [1, 10000], width_cm: [1, 5000], draft_cm: [1, 5000], weight_kg: [1, 200000] };
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body: Record<string, unknown> = Object.fromEntries(fields.map(key => [key, data.get(key) || null]));
    body.type = data.get('type');
    setBusy(true); setError('');
    try { await onSaved(await portalService.saveBoat(body, boat?.id)); }
    catch (err) { setError(getApiErrorMessage(err, t('login.requestFailed'))); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="space-y-4">
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map(key => <label key={key} className="block text-sm font-semibold"><TranslatedText textKey={`portalAccount.${key}`} />
        <input name={key} defaultValue={boat?.[key] ?? ''} type={limits[key] ? 'number' : 'text'}
          min={limits[key]?.[0]} max={limits[key]?.[1]} step={limits[key] ? 1 : undefined} maxLength={key === 'name' ? 255 : 100}
          required={['name', 'length_cm', 'width_cm'].includes(key)}
          className="mt-2 min-h-12 w-full rounded-lg border border-navy-200 px-3 text-base" />
      </label>)}
      <label className="block text-sm font-semibold"><TranslatedText textKey="portalAccount.type" />
        <select name="type" defaultValue={boat?.type ?? 'motor'} className="mt-2 min-h-12 w-full rounded-lg border border-navy-200 px-3 text-base">
          {['motor', 'sail', 'rib', 'trailer', 'other'].map(type => <option key={type} value={type}>{t('portalAccount.types.' + type)}</option>)}
        </select>
      </label>
    </div>
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    <div className="flex flex-wrap gap-3">
      <Button type="submit" variant="gold" disabled={busy}><TranslatedText textKey="portalAccount.save" /></Button>
      <Button type="button" variant="outline" onClick={onCancel} disabled={busy}><TranslatedText textKey="adminNew.common.cancel" /></Button>
    </div>
  </form>;
}
