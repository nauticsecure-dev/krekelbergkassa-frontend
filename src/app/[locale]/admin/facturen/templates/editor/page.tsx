'use client';

import { TranslatedText } from '@/components/cms/TranslatedText';
import { SearchSelect } from '@/components/ui/SearchSelect';

import * as React from 'react';
import InvoiceLayoutTemplatePage from '../layout/page';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, History, ScanText } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminShell';
import { AdminContent, AdminSectionCard } from '@/components/admin/AdminUi';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/admin/DataState';
import { DocumentZoneEditor } from '@/components/admin/DocumentZoneEditor';
import { extractionTemplatesService, invoiceImportsService, type ExtractionZone } from '@/lib/services';
import { useMutation, useQuery } from '@/lib/hooks/useAsync';
import { useIntl } from '@/i18n/IntlProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { getApiErrorMessage } from '@/lib/api-error';

function EditorRouter() {
  const params = useSearchParams();
  return params.has('id') || params.has('importId') || params.get('mode') === 'extraction' ? <EditorInner /> : <InvoiceLayoutTemplatePage />;
}

function EditorInner() {
  const { t: adminText } = useIntl();
  const { locale, t } = useIntl();
  const { push } = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id');
  const importId = params.get('importId');

  const [name, setName] = React.useState('');
  const [vendorName, setVendorName] = React.useState('');
  const [documentType, setDocumentType] = React.useState('purchase_invoice');
  const [supplierEmail, setSupplierEmail] = React.useState('');
  const [keywords, setKeywords] = React.useState('');
  const [zones, setZones] = React.useState<ExtractionZone[]>([]);

  const existing = useQuery([id ?? 'new'], () =>
    id ? extractionTemplatesService.get(id) : Promise.resolve(null)
  );

  // Trello #70/#81: when arriving from a saved import, load its source PDF
  // into the zone editor so staff can tag fields against the real document.
  const sourcePdf = useQuery([importId ?? 'no-import'], () =>
    importId ? invoiceImportsService.sourcePdf(importId).catch(() => null) : Promise.resolve(null)
  );
  const sourceUrl = sourcePdf.data?.signed_url ?? null;

  // Trello #81: version history / OCR metrics for an existing template.
  const metrics = useQuery([id ?? 'no-metrics', 'metrics'], () =>
    id ? extractionTemplatesService.metrics(id).catch(() => null) : Promise.resolve(null)
  );
  const m = (metrics.data ?? null) as Record<string, unknown> | null;
  const metricNum = (...keys: string[]): string => {
    if (!m) return '—';
    for (const k of keys) {
      const v = m[k];
      if (v != null && v !== '') return String(v);
    }
    return '—';
  };
  const metricPct = (...keys: string[]): string => {
    if (!m) return '—';
    for (const k of keys) {
      const v = m[k];
      if (v == null || v === '') continue;
      const n = Number(v);
      if (Number.isNaN(n)) continue;
      return `${n <= 1 ? Math.round(n * 100) : Math.round(n)}%`;
    }
    return '—';
  };

  React.useEffect(() => {
    const tpl = existing.data;
    if (!tpl) return;
    setName(tpl.name ?? '');
    setVendorName(tpl.vendor_name ?? '');
    setDocumentType(tpl.document_type ?? 'purchase_invoice');
    setSupplierEmail(tpl.supplier_email ?? '');
    setKeywords([...(tpl.match_rules?.keywords ?? tpl.match_keywords ?? [])].join(', '));
    setZones(tpl.field_zones ?? []);
  }, [existing.data]);

  const save = useMutation((payload: Record<string, unknown>) =>
    id ? extractionTemplatesService.update(id, payload) : extractionTemplatesService.create(payload)
  );

  const onSave = async () => {
    if (!name.trim()) {
      push({ tone: 'error', title: t('adminNew.templates.nameRequired') });
      return;
    }
    try {
      await save.mutate({
        name: name.trim(),
        vendor_name: vendorName.trim() || undefined,
        document_type: documentType || undefined,
        supplier_email: supplierEmail || undefined,
        match_rules: keywords
          ? { keywords: keywords.split(',').map((k) => k.trim()).filter(Boolean) }
          : undefined,
        field_zones: zones,
      });
      push({ tone: 'success', title: t('adminNew.templates.saved') });
      router.push(`/${locale}/admin/facturen/templates`);
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  if (id && existing.loading) {
    return (
      <AdminContent>
        <LoadingState label={t('adminNew.common.loading')} />
      </AdminContent>
    );
  }

  return (
    <>
      <AdminPageHeader
        title={id ? t('adminNew.templates.editExtraction', { defaultValue: 'Extractiesjabloon bewerken' }) : t('adminNew.templates.newExtraction', { defaultValue: 'Extractiesjabloon' })}
        subtitle={t('adminNew.templates.editorSubtitle')}
        rightSlot={
          <div className="flex gap-2">
            <Link href={`/${locale}/admin/facturen/templates`}>
              <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                {<TranslatedText textKey={'adminNew.common.back'} />}
              </Button>
            </Link>
            <Button variant="gold" size="sm" disabled={save.loading} onClick={() => void onSave()}>
              {<TranslatedText textKey={'adminNew.common.save'} />}
            </Button>
          </div>
        }
      />
      <AdminContent>
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-navy-700">
          {<TranslatedText textKey={'adminNew.templates.extractionNotice'} vars={{ defaultValue: 'Dit sjabloon hoort bij import en OCR: veldzones en matchregels. De opmaak van een gegenereerde factuur (logo, totalen, footer, voorwaarden) staat apart.' }} />}
          {' '}
          <Link href={`/${locale}/admin/facturen/templates/layout`} className="font-semibold text-marine-700">
            {<TranslatedText textKey={'adminNew.templates.layout'} vars={{ defaultValue: 'Factuuropmaak' }} />}
          </Link>
        </p>
        <AdminSectionCard title={t('adminNew.templates.detailsTitle')} icon={ScanText}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('adminNew.templates.fieldsMeta.name')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label={adminText('adminCopy.8bb1493bd085f4e8')}
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder={adminText('adminCopy.6af572e67e284381')}
            />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-navy-800">
                {<TranslatedText textKey={'adminNew.templates.fieldsMeta.documentType'} />}
              </label>
              <SearchSelect
                className="input-base w-full"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
              >
                <option value="supplier_invoice"><TranslatedText textKey="siteCopy.a435c33b4145aac0" fallbackText={"Leveranciersfactuur"} inline={false} /></option>
                <option value="purchase_invoice"><TranslatedText textKey="siteCopy.7eed7e669dce94c8" fallbackText={"Inkoopfactuur"} inline={false} /></option>
                <option value="sales_invoice"><TranslatedText textKey="siteCopy.7b0ead92a1dc4977" fallbackText={"Verkoopfactuur"} inline={false} /></option>
                <option value="delivery_note"><TranslatedText textKey="siteCopy.7cba417c3ac21843" fallbackText={"Pakbon / leveringsbon"} inline={false} /></option>
                <option value="workbon"><TranslatedText textKey="siteCopy.bf881d0d69a81231" fallbackText={"Werkbon"} inline={false} /></option>
                <option value="receipt"><TranslatedText textKey="siteCopy.c4d4ed4c44b3638d" fallbackText={"Bon / kassabon"} inline={false} /></option>
                <option value="quote"><TranslatedText textKey="siteCopy.31d491b8e575974a" fallbackText={"Offerte"} inline={false} /></option>
                <option value="contract"><TranslatedText textKey="siteCopy.25a44b50ab22ccad" fallbackText={"Contract"} inline={false} /></option>
                <option value="document"><TranslatedText textKey="siteCopy.d72646ad3b6fe798" fallbackText={"Overig document"} inline={false} /></option>
                <option value="unknown"><TranslatedText textKey="siteCopy.e7cee2fa4328d132" fallbackText={"Onbekend"} inline={false} /></option>
              </SearchSelect>
            </div>
            <Input
              label={t('adminNew.templates.fieldsMeta.supplierEmail')}
              type="email"
              value={supplierEmail}
              onChange={(e) => setSupplierEmail(e.target.value)}
              placeholder="supplier@example.com"
            />
            <Input
              label={t('adminNew.templates.fieldsMeta.keywords')}
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder={t('adminNew.templates.keywordsPlaceholder')}
            />
          </div>
        </AdminSectionCard>

        <AdminSectionCard
          title={t('adminNew.templates.zonesTitle')}
          description={t('adminNew.templates.zonesSubtitle')}
          icon={ScanText}
          className="mt-5"
        >
          <DocumentZoneEditor zones={zones} onChange={setZones} sourceUrl={sourceUrl} />
        </AdminSectionCard>

        {id ? (
          <AdminSectionCard
            title={t('adminNew.templates.history.title')}
            description={t('adminNew.templates.history.subtitle')}
            icon={History}
            className="mt-5"
          >
            {metrics.loading ? (
              <LoadingState label={t('adminNew.common.loading')} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: t('adminNew.templates.history.version'), value: metricNum('version', 'current_version') },
                  { label: t('adminNew.templates.history.usedCount'), value: metricNum('used_count', 'usage_count') },
                  { label: t('adminNew.templates.history.successCount'), value: metricNum('success_count') },
                  { label: t('adminNew.templates.history.correctionCount'), value: metricNum('correction_count') },
                  {
                    label: t('adminNew.templates.history.averageConfidence'),
                    value: metricPct('average_confidence', 'avg_confidence'),
                  },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-navy-100 bg-white px-4 py-3">
                    <div className="text-[11px] font-semibold uppercase tracking-widest text-navy-400">
                      {stat.label}
                    </div>
                    <div className="mt-1 text-xl font-bold text-navy-900">{stat.value}</div>
                  </div>
                ))}
              </div>
            )}
          </AdminSectionCard>
        ) : null}
      </AdminContent>
    </>
  );
}

export default function TemplateEditorPage() {
  return (
    <React.Suspense fallback={<AdminContent><LoadingState label="…" /></AdminContent>}>
      <EditorRouter />
    </React.Suspense>
  );
}
