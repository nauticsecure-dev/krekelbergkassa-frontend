'use client';

import { TranslatedText } from '@/components/cms/TranslatedText';
import * as React from 'react';
import { localeLabels } from '@/i18n/config';
import { useIntl } from '@/i18n/IntlProvider';
import { Button } from '@/components/ui/Button';
import { portalService } from '@/lib/services';
import { getApiErrorMessage } from '@/lib/api-error';
import type { PortalCustomer } from '@/lib/api-types';

export function AccountDetailsForm({ customer, onSaved }: { customer: PortalCustomer; onSaved: () => unknown }) {
  const { t } = useIntl();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [saved, setSaved] = React.useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(''); setSaved(false);
    try {
      await portalService.updateProfile({ name: form.get('name'), phone: form.get('phone'), preferred_locale: form.get('preferred_locale'),
        address: Object.fromEntries(['street', 'house_number', 'postal_code', 'city', 'country'].map(key => [key, form.get(key)])) });
      await onSaved(); setSaved(true);
    } catch (err) { setError(getApiErrorMessage(err, t('login.requestFailed'))); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="space-y-4">
    <div className="grid gap-4 sm:grid-cols-2">
      {(['name', 'phone', 'street', 'house_number', 'postal_code', 'city', 'country'] as const).map(key => <label key={key} className="block text-sm font-semibold">
        <TranslatedText textKey={`portalAccount.${key}`} />
        <input name={key} required={key !== 'phone'} maxLength={key === 'country' ? 2 : 255}
          autoComplete={{ name: 'name', phone: 'tel', street: 'street-address', house_number: 'off', postal_code: 'postal-code', city: 'address-level2', country: 'country' }[key]}
          defaultValue={key === 'name' || key === 'phone' ? customer[key] ?? '' : customer.billing_address?.[key] ?? (key === 'country' ? 'NL' : '')}
          className="mt-2 min-h-12 w-full rounded-lg border border-navy-200 px-3 text-base" />
      </label>)}
      <label className="block text-sm font-semibold"><TranslatedText textKey="portalAccount.language" />
        <select name="preferred_locale" defaultValue={customer.preferred_locale} className="mt-2 min-h-12 w-full rounded-lg border border-navy-200 px-3 text-base">
          <option value="nl-NL">{localeLabels.nl}</option><option value="en-GB">{localeLabels.en}</option><option value="de-DE">{localeLabels.de}</option><option value="fr-FR">{localeLabels.fr}</option>
        </select>
      </label>
    </div>
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {saved && <p role="status" className="text-emerald-800"><TranslatedText textKey="portalAccount.saved" /></p>}
    <Button type="submit" variant="gold" disabled={busy}><TranslatedText textKey="portalAccount.save" /></Button>
  </form>;
}
