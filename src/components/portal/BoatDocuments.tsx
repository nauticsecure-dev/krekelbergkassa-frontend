'use client';

import { TranslatedText } from '@/components/cms/TranslatedText';
import * as React from 'react';
import { Button } from '@/components/ui/Button';
import { portalService } from '@/lib/services';
import { useQuery } from '@/lib/hooks/useAsync';
import { useIntl } from '@/i18n/IntlProvider';
import { getApiErrorMessage } from '@/lib/api-error';

export function BoatDocuments({ id }: { id: string }) {
  const { t } = useIntl();
  const documents = useQuery([id], () => portalService.boatDocuments(id));
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    if (!(file instanceof File) || !file.size) return;
    setBusy(true); setError('');
    try { await portalService.uploadBoatDocument(id, file, String(data.get('category'))); await documents.refetch(); form.reset(); }
    catch (err) { setError(getApiErrorMessage(err, t('login.requestFailed'))); }
    finally { setBusy(false); }
  }
  async function download(file: { id: string; filename: string }) {
    setError('');
    try {
      const blob = await portalService.boatDocument(id, file.id);
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = file.filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) { setError(getApiErrorMessage(err, t('login.requestFailed'))); }
  }
  return <section className="mt-6 space-y-4 border-t border-navy-100 pt-4">
    <h3 className="text-lg font-semibold"><TranslatedText textKey="portalAccount.documents" /></h3>
    {documents.loading && <p role="status"><TranslatedText textKey="adminNew.portal.boats.loading" /></p>}
    {documents.error && <div role="alert" className="space-y-2">
      <p>{documents.error}</p>
      <Button variant="outline" onClick={() => void documents.refetch().catch(() => undefined)}><TranslatedText textKey="adminNew.states.retry" /></Button>
    </div>}
    {!documents.loading && !documents.error && !documents.data?.documents.length && <p><TranslatedText textKey="portalAccount.noDocuments" /></p>}
    {documents.data?.documents.map(file => <Button key={file.id} variant="outline" onClick={() => void download(file)}>{file.filename}</Button>)}
    <form onSubmit={upload} className="space-y-3">
      <label className="block text-sm font-semibold"><TranslatedText textKey="portalAccount.category" />
        <select name="category" className="mt-2 min-h-12 w-full rounded-lg border border-navy-200 px-3 text-base">
          {['insurance', 'registration', 'ce_certificate', 'purchase_agreement', 'survey', 'other'].map(value => <option key={value} value={value}>{t('portalAccount.categories.' + value)}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold"><TranslatedText textKey="portalAccount.file" />
        <input required name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="mt-2 block w-full text-base" />
      </label>
      <Button type="submit" variant="outline" disabled={busy}><TranslatedText textKey="portalAccount.upload" /></Button>
    </form>
    {error && <p role="alert" className="text-rose-700">{error}</p>}
  </section>;
}
