'use client';

import { TranslatedText } from '@/components/cms/TranslatedText';
import * as React from 'react';
import { Button } from '@/components/ui/Button';
import { portalService } from '@/lib/services';
import { useIntl } from '@/i18n/IntlProvider';
import { getApiErrorMessage } from '@/lib/api-error';

export function SignedContractButton({ id }: { id: string }) {
  const { t } = useIntl();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  async function download() {
    setBusy(true); setError('');
    try {
      const blob = await portalService.signedContract(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'signed-contract.pdf'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) { setError(getApiErrorMessage(err, t('login.requestFailed'))); }
    finally { setBusy(false); }
  }
  return <div><Button variant="gold" disabled={busy} onClick={() => void download()}><TranslatedText textKey="portalAccount.signedPdf" /></Button>
    {error && <p role="alert" className="mt-2 text-rose-700">{error}</p>}</div>;
}
