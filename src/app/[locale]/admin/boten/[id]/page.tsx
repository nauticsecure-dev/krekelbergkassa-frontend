'use client';

import { TranslatedText } from '@/components/cms/TranslatedText';
import { tEnum } from '@/i18n/admin-enums';
import { SearchSelect } from '@/components/ui/SearchSelect';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { adminRecordHref } from '@/config/admin-routes';
import {
  Anchor,
  AlertTriangle,
  ArrowLeft,
  Camera,
  FileText,
  History,
  QrCode,
  Ship,
  Trash2,
  Upload,
  UserCog,
  Warehouse,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { AdminPageHeader } from '@/components/admin/AdminShell';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import {
  AdminContent,
  AdminModalBody,
  AdminModalFooter,
  AdminModalHeader,
  AdminSectionCard,
  AdminStatusStrip,
} from '@/components/admin/AdminUi';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { LoadingState, ErrorState } from '@/components/admin/DataState';
import { useMutation, useQuery } from '@/lib/hooks/useAsync';
import { auditService, boatsService, customersService } from '@/lib/services';
import { formatCurrency, formatDate, intlLocale } from '@/lib/format';
import { useIntl } from '@/i18n/IntlProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { getApiErrorMessage } from '@/lib/api-error';
import { usePermission } from '@/lib/permissions';

export default function BoatDossierPage() {
  const { t: adminText } = useIntl();
  const { locale, t } = useIntl();
  const { push } = useToast();
  const { can } = usePermission();
  const canWrite = can('boats.write');
  const params = useParams();
  const searchParams = useSearchParams();
  const id = String(params.id);
  const dateLocale = intlLocale(locale);

  const [showEdit, setShowEdit] = React.useState(false);
  const [showTransfer, setShowTransfer] = React.useState(false);
  const [transferForm, setTransferForm] = React.useState({ customer_id: '', transfer_reason: '', ownership_notes: '' });
  const emptyForm = {
    public_listing_url: '',
    name: '',
    length_cm: '',
    width_cm: '',
    location_code: '',
    type: 'motor',
    brand: '',
    model: '',
    build_year: '',
    hull_material: '',
    draft_cm: '',
    weight_kg: '',
    fuel_type: '',
    engine_brand: '',
    engine_type: '',
    engine_power: '',
    serial_numbers: '',
    call_sign: '',
    insurance_number: '',
    insurance_company: '',
    insurance_expiry_date: '',
    mmsi_number: '',
  };
  const [form, setForm] = React.useState(emptyForm);
  const photoInputRef = React.useRef<HTMLInputElement | null>(null);
  const docInputRef = React.useRef<HTMLInputElement | null>(null);
  const [photoFolder, setPhotoFolder] = React.useState('arrival');
  const [docCategory, setDocCategory] = React.useState('insurance');

  const dossier = useQuery([id], () => boatsService.dossier(id));
  const audit = useQuery([id, 'audit'], () =>
    boatsService.auditLog(id, { per_page: 25 }).catch(() => auditService.byEntity('boat', id).then((a) => ({ data: a })))
  );
  const customers = useQuery(['transfer-customers'], () => customersService.list({ per_page: 200 }));
  const updateBoat = useMutation((payload: Record<string, unknown>) =>
    boatsService.update(id, payload)
  );
  const transferBoat = useMutation((payload: { customer_id: string; transfer_reason?: string; ownership_notes?: string }) =>
    boatsService.transfer(id, payload)
  );
  const uploadPhoto = useMutation((fd: FormData) => boatsService.uploadPhoto(id, fd));
  const uploadDoc = useMutation((fd: FormData) => boatsService.uploadDocument(id, fd));
  const deletePhotoM = useMutation((fileId: string) => boatsService.deletePhoto(id, fileId));
  const deleteDocM = useMutation((fileId: string) => boatsService.deleteDocument(id, fileId));
  const [photoDeleteTarget, setPhotoDeleteTarget] = React.useState<string | null>(null);
  const [docDeleteTarget, setDocDeleteTarget] = React.useState<string | null>(null);

  React.useEffect(() => {
    const b = dossier.data?.boat as Record<string, unknown> | undefined;
    if (!b) return;
    setForm({
      public_listing_url: String(b.public_listing_url ?? ''),
      name: String(b.name ?? ''),
      length_cm: b.length_cm != null ? String(b.length_cm) : '',
      width_cm: b.width_cm != null ? String(b.width_cm) : '',
      location_code: String(b.location_code ?? ''),
      type: String(b.type ?? 'motor'),
      brand: String(b.brand ?? ''),
      model: String(b.model ?? ''),
      build_year: b.build_year != null ? String(b.build_year) : '',
      hull_material: String(b.hull_material ?? ''),
      draft_cm: b.draft_cm != null ? String(b.draft_cm) : '',
      weight_kg: b.weight_kg != null ? String(b.weight_kg) : '',
      fuel_type: String(b.fuel_type ?? ''),
      engine_brand: String(b.engine_brand ?? ''),
      engine_type: String(b.engine_type ?? ''),
      engine_power: String(b.engine_power ?? ''),
      serial_numbers: String(b.serial_numbers ?? ''),
      call_sign: String(b.call_sign ?? ''),
      insurance_number: String(b.insurance_number ?? ''),
      insurance_company: String(b.insurance_company ?? ''),
      insurance_expiry_date: b.insurance_expiry_date ? String(b.insurance_expiry_date).slice(0, 10) : '',
      mmsi_number: String(b.mmsi_number ?? ''),
    });
  }, [dossier.data]);

  const boat = (dossier.data?.boat ?? {}) as Record<string, unknown>;
  const owner = (dossier.data?.owner ?? {}) as Record<string, unknown>;
  const storage = (dossier.data?.storage_contracts ?? []) as Array<Record<string, unknown>>;
  const invoices = ((dossier.data?.financial as Record<string, unknown>)?.invoices ??
    []) as Array<Record<string, unknown>>;
  const workOrders = (dossier.data?.work_orders ?? []) as Array<Record<string, unknown>>;
  // Trello #87: stats, QR, ownership history, photos, documents, timeline.
  const stats = (dossier.data?.stats ?? {}) as Record<string, unknown>;
  const qr = (dossier.data?.qr ?? {}) as Record<string, unknown>;
  const ownershipHistory = (dossier.data?.ownership_history ?? []) as Array<Record<string, unknown>>;
  const photos = (dossier.data?.photos ?? []) as Array<Record<string, unknown>>;
  const documents = (dossier.data?.documents ?? []) as Array<Record<string, unknown>>;
  const timeline = (dossier.data?.timeline ?? []) as Array<Record<string, unknown>>;
  const auditRows = ((audit.data as unknown as { data?: Array<Record<string, unknown>> } | undefined)?.data ??
    []) as Array<Record<string, unknown>>;

  // Card #90: insurance expiry warning — flag when expiry is within 30 days (or already past).
  const insuranceExpiryRaw = boat.insurance_expiry_date ? String(boat.insurance_expiry_date) : '';
  const insuranceExpiry = insuranceExpiryRaw ? new Date(insuranceExpiryRaw) : null;
  const insuranceDaysLeft =
    insuranceExpiry && !Number.isNaN(insuranceExpiry.getTime())
      ? Math.ceil((insuranceExpiry.getTime() - Date.now()) / 86_400_000)
      : null;
  const insuranceExpiringSoon = insuranceDaysLeft != null && insuranceDaysLeft <= 30;

  type BoatTab =
    | 'overview'
    | 'ownership'
    | 'storage'
    | 'financial'
    | 'workOrders'
    | 'photos'
    | 'documents'
    | 'timeline'
    | 'history';
  const validTabs: BoatTab[] = [
    'overview',
    'ownership',
    'storage',
    'financial',
    'workOrders',
    'photos',
    'documents',
    'timeline',
    'history',
  ];
  const initialTab = (() => {
    const q = searchParams?.get('tab') ?? '';
    return (validTabs as string[]).includes(q) ? (q as BoatTab) : 'overview';
  })();
  const [tab, setTab] = React.useState<BoatTab>(initialTab);
  const tabs = [
    { id: 'overview' as const, label: t('adminNew.boats.tabs.overview') },
    { id: 'ownership' as const, label: t('adminNew.boats.tabs.ownership'), count: ownershipHistory.length },
    { id: 'storage' as const, label: t('adminNew.boats.tabs.storage'), count: storage.length },
    { id: 'financial' as const, label: t('adminNew.boats.tabs.financial'), count: invoices.length },
    { id: 'workOrders' as const, label: t('adminNew.boats.tabs.workOrders'), count: workOrders.length },
    { id: 'photos' as const, label: t('adminNew.boats.tabs.photos'), count: photos.length },
    { id: 'documents' as const, label: t('adminNew.boats.tabs.documents'), count: documents.length },
    { id: 'timeline' as const, label: t('adminNew.boats.tabs.timeline'), count: timeline.length },
    { id: 'history' as const, label: t('adminNew.boats.tabs.history') },
  ];

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    try {
      await updateBoat.mutate({
        public_listing_url: form.public_listing_url || null,
        name: form.name,
        type: form.type,
        length_cm: form.length_cm ? Number(form.length_cm) : null,
        width_cm: form.width_cm ? Number(form.width_cm) : null,
        location_code: form.location_code || null,
        brand: form.brand || null,
        model: form.model || null,
        build_year: form.build_year ? Number(form.build_year) : null,
        hull_material: form.hull_material || null,
        draft_cm: form.draft_cm ? Number(form.draft_cm) : null,
        weight_kg: form.weight_kg ? Number(form.weight_kg) : null,
        fuel_type: form.fuel_type || null,
        engine_brand: form.engine_brand || null,
        engine_type: form.engine_type || null,
        engine_power: form.engine_power || null,
        serial_numbers: form.serial_numbers || null,
        call_sign: form.call_sign || null,
        insurance_number: form.insurance_number || null,
        insurance_company: form.insurance_company || null,
        insurance_expiry_date: form.insurance_expiry_date || null,
        mmsi_number: form.mmsi_number || null,
      });
      setShowEdit(false);
      await dossier.refetch();
      window.dispatchEvent(new Event('boat-listing-updated'));
      push({ tone: 'success', title: t('adminNew.boats.toasts.updated') });
    } catch (err) {
      push({
        tone: 'error',
        title: t('adminNew.boats.toasts.updateFailed'),
        message: getApiErrorMessage(err),
      });
    }
  };

  const onTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    try {
      await transferBoat.mutate({
        customer_id: transferForm.customer_id,
        transfer_reason: transferForm.transfer_reason || undefined,
        ownership_notes: transferForm.ownership_notes || undefined,
      });
      setShowTransfer(false);
      setTransferForm({ customer_id: '', transfer_reason: '', ownership_notes: '' });
      await dossier.refetch();
      push({ tone: 'success', title: t('adminNew.boats.toasts.transferred') });
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  const onUpload = async (kind: 'photo' | 'document', file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    if (kind === 'photo') fd.append('folder', photoFolder);
    else fd.append('category', docCategory);
    try {
      if (kind === 'photo') await uploadPhoto.mutate(fd);
      else await uploadDoc.mutate(fd);
      await dossier.refetch();
      push({ tone: 'success', title: t('adminNew.boats.toasts.fileUploaded') });
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  return (
    <>
      <AdminPageHeader
        title={String(boat.name ?? t('adminNew.boats.title'))}
        subtitle={t('adminNew.boats.dossierSubtitle')}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            {insuranceExpiringSoon ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                <AlertTriangle className="h-3.5 w-3.5" />
                {insuranceDaysLeft != null && insuranceDaysLeft < 0
                  ? <TranslatedText textKey={'adminNew.boats.insuranceExpired'} />
                  : <TranslatedText textKey={'adminNew.boats.insuranceExpiringSoon'} vars={{ days: insuranceDaysLeft ?? 0 }} />}
              </span>
            ) : null}
            <Link href={`/${locale}/admin/boten`}>
              <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                {<TranslatedText textKey={'adminNew.common.back'} />}
              </Button>
            </Link>
            {canWrite ? (
              <Button variant="outline" size="sm" leftIcon={<UserCog className="h-4 w-4" />} onClick={() => setShowTransfer(true)}>
                {<TranslatedText textKey={'adminNew.boats.transfer'} />}
              </Button>
            ) : null}
            {canWrite ? (
              <Button variant="gold" size="sm" onClick={() => setShowEdit(true)}>
                {<TranslatedText textKey={'adminNew.common.edit'} />}
              </Button>
            ) : null}
          </div>
        }
        stats={[
          {
            label: t('adminNew.boats.stats.daysInStorage'),
            value: stats.days_in_storage != null ? String(stats.days_in_storage) : '—',
            icon: Warehouse,
            tone: 'marine',
            loading: dossier.loading,
          },
          {
            label: t('adminNew.boats.stats.revenue'),
            value: formatCurrency(Number(stats.revenue_cents ?? 0) / 100, dateLocale),
            icon: FileText,
            tone: 'gold',
          },
          {
            label: t('adminNew.workOrders.title'),
            value: stats.work_order_count != null ? String(stats.work_order_count) : workOrders.length,
            icon: Anchor,
            tone: 'navy',
          },
          {
            label: t('admin.sidebar.invoices'),
            value: stats.invoice_count != null ? String(stats.invoice_count) : invoices.length,
            icon: FileText,
            tone: 'success',
          },
        ]}
      />

      <AdminContent>
        {dossier.loading ? <LoadingState label={t('adminNew.common.loading')} /> : null}
        {dossier.error ? (
          <ErrorState message={dossier.error} onRetry={() => void dossier.refetch()} />
        ) : null}

        {!dossier.loading && !dossier.error ? (
          <>
            <div className="mb-5 flex flex-wrap gap-1 border-b border-navy-100">
              {tabs.map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setTab(tb.id)}
                  className={
                    '-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ' +
                    (tab === tb.id
                      ? 'border-marine-600 text-marine-700'
                      : 'border-transparent text-navy-500 hover:text-navy-800')
                  }
                >
                  {tb.label}
                  {typeof tb.count === 'number' ? (
                    <span
                      className={
                        'rounded-full px-1.5 py-0.5 text-[10px] font-semibold ' +
                        (tab === tb.id ? 'bg-marine-100 text-marine-700' : 'bg-navy-100 text-navy-500')
                      }
                    >
                      {tb.count}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            {tab === 'overview' ? (
              <div className="grid gap-5 lg:grid-cols-2">
                <AdminSectionCard title={t('adminNew.boats.columns.owner')} icon={Ship}>
                  <div className="space-y-2 text-sm">
                    <AdminStatusStrip label={t('adminNew.common.name')} value={String(owner.name ?? '—')} tone="marine" />
                    {owner.id ? (
                      <Link
                        href={adminRecordHref(locale, 'klanten', owner)}
                        className="text-sm font-semibold text-marine-700 hover:text-marine-900"
                      >
                        {<TranslatedText textKey={'adminNew.customers.details'} />} →
                      </Link>
                    ) : null}
                  </div>
                </AdminSectionCard>
                <AdminSectionCard title={t('adminNew.boats.tabs.overview')} icon={Anchor}>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <Field label={t('adminNew.boats.columns.type')} value={String(boat.type ?? '—')} />
                    <Field label={t('adminNew.boats.fields.brand')} value={String(boat.brand ?? '—')} />
                    <Field label={t('adminNew.boats.fields.model')} value={String(boat.model ?? '—')} />
                    <Field label={t('adminNew.boats.fields.buildYear')} value={String(boat.build_year ?? '—')} />
                    <Field label={t('adminNew.boats.columns.length')} value={boat.length_cm ? `${boat.length_cm} cm` : '—'} />
                    <Field label={t('adminNew.boats.fields.widthCm')} value={boat.width_cm ? `${boat.width_cm} cm` : '—'} />
                    <Field label={t('adminNew.boats.fields.draftCm')} value={boat.draft_cm ? `${boat.draft_cm} cm` : '—'} />
                    <Field label={t('adminNew.boats.fields.weightKg')} value={boat.weight_kg ? `${boat.weight_kg} kg` : '—'} />
                    <Field label={t('adminNew.boats.fields.hullMaterial')} value={String(boat.hull_material ?? '—')} />
                    <Field label={t('adminNew.boats.fields.fuelType')} value={String(boat.fuel_type ?? '—')} />
                    <Field label={t('adminNew.boats.fields.engineBrand')} value={String(boat.engine_brand ?? '—')} />
                    <Field label={t('adminNew.boats.fields.engineType')} value={String(boat.engine_type ?? '—')} />
                    <Field label={t('adminNew.boats.fields.enginePower')} value={String(boat.engine_power ?? '—')} />
                    <Field label={t('adminNew.boats.fields.serialNumbers')} value={String(boat.serial_numbers ?? '—')} />
                    <Field label={t('adminNew.boats.fields.callSign')} value={String(boat.call_sign ?? '—')} />
                    <Field label={t('adminNew.boats.fields.mmsi')} value={String(boat.mmsi_number ?? '—')} />
                    <Field label={t('adminNew.boats.fields.insuranceNumber')} value={String(boat.insurance_number ?? '—')} />
                    <Field label={t('adminNew.boats.fields.insuranceCompany')} value={String(boat.insurance_company ?? '—')} />
                    <Field
                      label={t('adminNew.boats.fields.insuranceExpiry')}
                      value={boat.insurance_expiry_date ? formatDate(String(boat.insurance_expiry_date), dateLocale) : '—'}
                    />
                    <Field label={t('adminNew.boats.columns.location')} value={String(boat.location_code ?? '—')} />
                  </div>
                </AdminSectionCard>

                {qr.payload || boat.qr_code ? (
                  <>
                    <style>{`
                      @media print {
                        body > * { display: none !important; }
                        #boat-qr-label { display: flex !important; }
                      }
                    `}</style>
                    <AdminSectionCard title={t('adminNew.boats.qrTitle')} icon={QrCode}>
                      <div className="flex flex-col items-center gap-3 text-center">
                        <div
                          id="boat-qr-label"
                          className="hidden flex-col items-center gap-2 rounded-xl border-2 border-navy-200 bg-white p-5 text-center print:flex"
                        >
                          <div className="text-base font-bold text-navy-900">{String(boat.name ?? '')}</div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
                              String(qr.scan_url ?? qr.dossier_url ?? qr.payload ?? boat.qr_code ?? '')
                            )}`}
                            alt={adminText('adminCopy.28a0bf92d43b7d9c')}
                            className="h-40 w-40"
                          />
                          <div className="font-mono text-xs text-navy-600">{String(qr.payload ?? boat.qr_code ?? '')}</div>
                          {boat.location_code ? (
                            <div className="text-sm font-semibold text-navy-700">{String(boat.location_code)}</div>
                          ) : null}
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                            String(qr.scan_url ?? qr.dossier_url ?? qr.payload ?? boat.qr_code ?? '')
                          )}`}
                          alt={adminText('adminCopy.28a0bf92d43b7d9c')}
                          className="rounded-lg border border-navy-100 print:hidden"
                        />
                        <div className="font-mono text-sm text-navy-700 print:hidden">
                          {String(qr.payload ?? boat.qr_code ?? '')}
                        </div>
                        <Button size="sm" variant="outline" className="print:hidden" onClick={() => window.print()}>
                          {<TranslatedText textKey={'adminNew.boats.printLabel'} />}
                        </Button>
                      </div>
                    </AdminSectionCard>
                  </>
                ) : null}
              </div>
            ) : null}

            {tab === 'ownership' ? (
              <AdminSectionCard title={t('adminNew.boats.tabs.ownership')} icon={UserCog}>
                <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  <Field label={t('adminNew.common.name')} value={String(owner.name ?? '—')} />
                  <Field label={t('adminNew.customers.columns.email')} value={String(owner.email ?? '—')} />
                  <Field label={t('adminNew.customers.columns.phone')} value={String(owner.phone ?? '—')} />
                </div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-widest text-navy-400">
                  {<TranslatedText textKey={'adminNew.boats.ownershipHistory'} />}
                </h4>
                {ownershipHistory.length === 0 ? (
                  <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.boats.noOwnershipHistory'} />}</p>
                ) : (
                  <ul className="space-y-2">
                    {ownershipHistory.map((o, i) => (
                      <li key={String(o.id ?? i)} className="flex items-center justify-between rounded-lg border border-navy-100 px-3 py-2 text-sm">
                        <span className="font-medium text-navy-900">
                          {String((o.customer as { name?: string } | undefined)?.name ?? o.customer_name ?? o.customer_id ?? '—')}
                        </span>
                        <span className="text-xs text-navy-500">
                          {o.started_on ? formatDate(String(o.started_on), dateLocale) : ''}
                          {o.is_current ? ` · ${t('adminNew.boats.currentOwner')}` : o.ended_on ? ` – ${formatDate(String(o.ended_on), dateLocale)}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </AdminSectionCard>
            ) : null}

            {tab === 'photos' ? (
              <AdminSectionCard
                title={t('adminNew.boats.tabs.photos')}
                icon={Camera}
                action={
                  <div className="flex items-center gap-2">
                    <SearchSelect className="input-base h-8 py-0 text-xs" value={photoFolder} onChange={(e) => setPhotoFolder(e.target.value)}>
                      {['arrival', 'inspection', 'maintenance', 'damage', 'departure'].map((f) => (
                        <option key={f} value={f}>{tEnum(t, 'adminNew.boats.photoFolders', f)}</option>
                      ))}
                    </SearchSelect>
                    <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void onUpload('photo', e.target.files?.[0]); e.target.value = ''; }} />
                    <Button size="sm" variant="outline" leftIcon={<Upload className="h-3.5 w-3.5" />} disabled={uploadPhoto.loading} onClick={() => photoInputRef.current?.click()}>
                      {<TranslatedText textKey={'adminNew.common.add'} />}
                    </Button>
                  </div>
                }
              >
                {photos.length === 0 ? (
                  <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.boats.noPhotos'} />}</p>
                ) : (
                  (() => {
                    const FOLDERS = ['arrival', 'inspection', 'maintenance', 'damage', 'departure'];
                    const grouped = FOLDERS.reduce<Record<string, Array<Record<string, unknown>>>>((acc, f) => {
                      acc[f] = photos.filter((p) => String(p.category ?? p.folder ?? '') === f);
                      return acc;
                    }, {});
                    const ungrouped = photos.filter((p) => {
                      const cat = String(p.category ?? p.folder ?? '');
                      return !FOLDERS.includes(cat);
                    });
                    if (ungrouped.length) grouped['other'] = ungrouped;
                    return Object.entries(grouped)
                      .filter(([, items]) => items.length > 0)
                      .map(([folder, items]) => {
                        const earliest = items.reduce((min, p) => {
                          const d = String(p.created_at ?? '');
                          return d && (!min || d < min) ? d : min;
                        }, '');
                        return (
                          <details key={folder} open className="mb-4">
                            <summary className="mb-2 flex cursor-pointer items-center gap-2 text-sm font-semibold text-navy-700 hover:text-navy-900">
                              <span>{tEnum(t, 'adminNew.boats.photoFolders', folder, { defaultValue: folder })}</span>
                              <span className="rounded-full bg-navy-100 px-1.5 py-0.5 text-[10px] font-semibold text-navy-500">{items.length}</span>
                              {earliest ? <span className="ml-auto text-xs font-normal text-navy-400">{new Date(earliest).toLocaleDateString(dateLocale)}</span> : null}
                            </summary>
                            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                              {items.map((p, i) => {
                                const url = String(p.signed_url ?? p.url ?? '');
                                const fileId = String(p.file_id ?? p.id ?? i);
                                return (
                                  <div key={fileId} className="group relative aspect-square overflow-hidden rounded-lg border border-navy-100 bg-sand-50">
                                    <a href={url} target="_blank" rel="noreferrer" className="block h-full w-full">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={url} alt="" className="h-full w-full object-cover" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => setPhotoDeleteTarget(fileId)}
                                      className="absolute right-1 top-1 hidden rounded-full bg-white/90 p-1 text-rose-600 shadow hover:bg-rose-50 group-hover:flex"
                                      aria-label={t('adminNew.common.delete')}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </details>
                        );
                      });
                  })()
                )}
              </AdminSectionCard>
            ) : null}

            {tab === 'documents' ? (
              <AdminSectionCard
                title={t('adminNew.boats.tabs.documents')}
                icon={FileText}
                action={
                  <div className="flex items-center gap-2">
                    <SearchSelect className="input-base h-8 py-0 text-xs" value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
                      {['insurance', 'registration', 'ce_certificate', 'purchase_agreement', 'survey', 'other'].map((c) => (
                        <option key={c} value={c}>{tEnum(t, 'adminNew.boats.docCategories', c)}</option>
                      ))}
                    </SearchSelect>
                    <input ref={docInputRef} type="file" className="hidden" onChange={(e) => { void onUpload('document', e.target.files?.[0]); e.target.value = ''; }} />
                    <Button size="sm" variant="outline" leftIcon={<Upload className="h-3.5 w-3.5" />} disabled={uploadDoc.loading} onClick={() => docInputRef.current?.click()}>
                      {<TranslatedText textKey={'adminNew.common.add'} />}
                    </Button>
                  </div>
                }
              >
                {documents.length === 0 ? (
                  <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.boats.noDocuments'} />}</p>
                ) : (
                  <ul className="divide-y divide-navy-100 rounded-xl border border-navy-100/70">
                    {documents.map((d, i) => {
                      const fileId = String(d.file_id ?? d.id ?? i);
                      return (
                        <li key={fileId} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                          <span className="min-w-0 flex-1 truncate text-navy-800">
                            {String(d.filename ?? d.name ?? `#${i + 1}`)}
                            {d.category ? <span className="ml-2 text-xs text-navy-400">{tEnum(t, 'adminNew.boats.docCategories', String(d.category))}</span> : null}
                            {d.version ? <span className="ml-2 text-xs text-navy-400"><TranslatedText textKey="siteCopy.313509a4da1be827" fallbackText={"v"} />{String(d.version)}</span> : null}
                          </span>
                          <div className="flex shrink-0 items-center gap-2">
                            <a href={String(d.signed_url ?? d.url ?? '')} target="_blank" rel="noreferrer" className="font-semibold text-marine-700 hover:text-marine-900">
                              {<TranslatedText textKey={'adminNew.invoiceDetail.actions.openPdf'} />}
                            </a>
                            <button
                              type="button"
                              onClick={() => setDocDeleteTarget(fileId)}
                              className="rounded p-1 text-navy-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label={t('adminNew.common.delete')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </AdminSectionCard>
            ) : null}

            {tab === 'timeline' ? (
              <AdminSectionCard title={t('adminNew.boats.tabs.timeline')} icon={History}>
                {timeline.length === 0 ? (
                  <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.boats.noTimeline'} />}</p>
                ) : (
                  <ol className="space-y-2">
                    {timeline.map((item, i) => (
                      <li key={String(item.id ?? i)} className="flex items-start gap-3 text-sm">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-marine-400" />
                        <div>
                          <div className="text-navy-800">{String(item.title ?? item.message ?? item.type ?? '—')}</div>
                          <div className="text-xs text-navy-400">{item.created_at ? formatDate(String(item.created_at), dateLocale) : ''}</div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </AdminSectionCard>
            ) : null}

            {tab === 'storage' ? (
              <AdminSectionCard title={t('adminNew.stalling.title')} icon={Warehouse}>
                <div className="space-y-2">
                  {storage.length === 0 ? (
                    <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.stalling.emptyMessage'} />}</p>
                  ) : (
                    storage.map((c) => {
                      const startDate = c.start_date ? new Date(String(c.start_date)) : null;
                      const endDate = c.end_date ? new Date(String(c.end_date)) : null;
                      const daysStored = startDate
                        ? Math.max(0, Math.ceil(((endDate ?? new Date()).getTime() - startDate.getTime()) / 86_400_000))
                        : null;
                      const statusTone = String(c.status) === 'active' ? 'success' as const
                        : String(c.status) === 'completed' ? 'navy' as const
                        : String(c.status) === 'cancelled' ? 'danger' as const
                        : 'sand' as const;
                      return (
                        <div key={String(c.id)} className="rounded-lg border border-navy-100 p-4 text-sm">
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <span className="font-semibold text-navy-900">{String(c.contract_number ?? '—')}</span>
                            <Badge tone={statusTone}>{String(c.status ?? '—')}</Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                            {c.location_code ? (
                              <Field label={t('adminNew.stalling.fields.hall', { defaultValue: 'Hal' })} value={String(c.location_code)} />
                            ) : null}
                            {c.bok_number ? (
                              <Field label={t('adminNew.stalling.fields.bok', { defaultValue: 'Bok' })} value={String(c.bok_number)} />
                            ) : null}
                            {startDate ? (
                              <Field label={t('adminNew.stalling.fields.arrivalDate', { defaultValue: 'Aankomst' })} value={startDate.toLocaleDateString(dateLocale)} />
                            ) : null}
                            {endDate ? (
                              <Field label={t('adminNew.stalling.fields.pickupDate', { defaultValue: 'Ophalen' })} value={endDate.toLocaleDateString(dateLocale)} />
                            ) : null}
                            {daysStored != null ? (
                              <Field label={t('adminNew.stalling.fields.daysStored', { defaultValue: 'Dagen opgeslagen' })} value={String(daysStored)} />
                            ) : null}
                          </div>
                          <div className="mt-3">
                            <Link href={adminRecordHref(locale, 'stalling', c)} className="text-xs font-semibold text-marine-700 hover:text-marine-900">
                              {<TranslatedText textKey={'adminNew.boats.openContract'} vars={{ defaultValue: 'Open contract →' }} />}
                            </Link>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </AdminSectionCard>
            ) : null}

            {tab === 'financial' ? (
              <AdminSectionCard title={t('admin.sidebar.invoices')} icon={FileText}>
                <div className="mb-5 grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-navy-100 bg-gradient-to-r from-white to-sand-50/40 px-4 py-3 text-sm">
                    <div className="text-xs font-semibold uppercase tracking-wider text-navy-400">{<TranslatedText textKey={'adminNew.boats.stats.revenue'} vars={{ defaultValue: 'Totale omzet' }} />}</div>
                    <div className="mt-1 text-lg font-semibold text-navy-900">{formatCurrency(Number(stats.revenue_cents ?? 0) / 100, dateLocale)}</div>
                  </div>
                  <div className="rounded-xl border border-emerald-100 bg-gradient-to-r from-emerald-50 to-white px-4 py-3 text-sm">
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-600">{<TranslatedText textKey={'adminNew.boats.stats.paid'} vars={{ defaultValue: 'Betaald' }} />}</div>
                    <div className="mt-1 text-lg font-semibold text-emerald-700">{formatCurrency(Number(stats.paid_cents ?? 0) / 100, dateLocale)}</div>
                  </div>
                  <div className="rounded-xl border border-rose-100 bg-gradient-to-r from-rose-50 to-white px-4 py-3 text-sm">
                    <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">{<TranslatedText textKey={'adminNew.boats.stats.openBalance'} vars={{ defaultValue: 'Open saldo' }} />}</div>
                    <div className="mt-1 text-lg font-semibold text-rose-700">{formatCurrency(Number(stats.open_balance_cents ?? 0) / 100, dateLocale)}</div>
                  </div>
                </div>
                <div className="space-y-2">
                  {invoices.length === 0 ? (
                    <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.invoices.emptyMessage'} />}</p>
                  ) : (
                    invoices.map((inv) => (
                      <Link
                        key={String(inv.id)}
                        href={`/${locale}/admin/facturen/${inv.id}`}
                        className="flex items-center justify-between rounded-lg border border-navy-100 px-3 py-2 text-sm hover:bg-sand-50"
                      >
                        <span className="font-semibold text-navy-900">{String(inv.invoice_number ?? inv.id)}</span>
                        <span>{formatCurrency(Number(inv.total_amount ?? 0) / 100, dateLocale)}</span>
                      </Link>
                    ))
                  )}
                </div>
              </AdminSectionCard>
            ) : null}

            {tab === 'workOrders' ? (
              <AdminSectionCard title={t('adminNew.workOrders.title')} icon={FileText}>
                <div className="space-y-2">
                  {workOrders.length === 0 ? (
                    <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.workOrders.emptyMessage'} />}</p>
                  ) : (
                    workOrders.map((wo) => (
                      <Link
                        key={String(wo.id)}
                        href={`/${locale}/admin/werkorders/${wo.id}`}
                        className="flex items-center justify-between rounded-lg border border-navy-100 px-3 py-2 text-sm hover:bg-sand-50"
                      >
                        <span className="font-semibold text-navy-900">
                          {String(wo.number ?? wo.id)}
                          <span className="ml-2 font-normal text-navy-500">{String(wo.type ?? '')}</span>
                        </span>
                        <span className="text-navy-500">{String(wo.status ?? '')}</span>
                      </Link>
                    ))
                  )}
                </div>
              </AdminSectionCard>
            ) : null}

            {tab === 'history' ? (
              <AdminSectionCard title={t('admin.sidebar.audit')} icon={Anchor}>
                <div className="space-y-2">
                  {auditRows.length === 0 ? (
                    <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.stalling.auditEmptyMessage'} />}</p>
                  ) : (
                    auditRows.slice(0, 25).map((log, i) => {
                      const explicitChanges =
                        (log.changes as Array<{ field_name?: string; old_value?: unknown; new_value?: unknown }> | undefined) ?? [];
                      // Trello #87: fall back to a before/after diff when `changes` is absent.
                      const changes =
                        explicitChanges.length > 0
                          ? explicitChanges
                          : diffData(
                              log.before_data as Record<string, unknown> | undefined,
                              log.after_data as Record<string, unknown> | undefined
                            );
                      return (
                        <div key={String(log.id ?? i)} className="rounded-lg border border-navy-100 px-3 py-2 text-sm">
                          <div className="font-medium text-navy-900">{String(log.title ?? log.action ?? '—')}</div>
                          {changes.map((c, j) => (
                            <div key={j} className="text-xs text-navy-600">
                              {c.field_name}: <span className="text-rose-600">{formatAuditValue(c.old_value)}</span> →{' '}
                              <span className="text-emerald-700">{formatAuditValue(c.new_value)}</span>
                            </div>
                          ))}
                          <div className="text-xs text-navy-400">
                            {log.created_at ? formatDate(String(log.created_at), dateLocale) : ''} ·{' '}
                            {(log.user as { name?: string } | undefined)?.name ?? '—'}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </AdminSectionCard>
            ) : null}
          </>
        ) : null}
      </AdminContent>

      <Modal open={showEdit && canWrite} onClose={() => setShowEdit(false)} size="lg">
        <form onSubmit={onSave}>
          <AdminModalHeader title={t('adminNew.boats.editTitle')} subtitle={t('adminNew.boats.editSubtitle')} />
          <AdminModalBody>
            <Input label={t('adminNew.boats.fields.publicListingUrl')} type="url" value={form.public_listing_url} onChange={(e) => setForm({ ...form, public_listing_url: e.target.value })} />
            <Input label={t('adminNew.common.name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={t('adminNew.boats.fields.brand')} value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
              <Input label={t('adminNew.boats.fields.model')} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
              <Input label={t('adminNew.boats.fields.buildYear')} type="number" value={form.build_year} onChange={(e) => setForm({ ...form, build_year: e.target.value })} />
              <Input label={t('adminNew.boats.columns.length')} value={form.length_cm} onChange={(e) => setForm({ ...form, length_cm: e.target.value })} type="number" />
              <Input label={t('adminNew.boats.fields.widthCm')} value={form.width_cm} onChange={(e) => setForm({ ...form, width_cm: e.target.value })} type="number" />
              <Input label={t('adminNew.boats.fields.draftCm')} value={form.draft_cm} onChange={(e) => setForm({ ...form, draft_cm: e.target.value })} type="number" />
              <Input label={t('adminNew.boats.fields.weightKg')} value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} type="number" />
              <Input label={t('adminNew.boats.fields.hullMaterial')} value={form.hull_material} onChange={(e) => setForm({ ...form, hull_material: e.target.value })} />
              <Input label={t('adminNew.boats.fields.fuelType')} value={form.fuel_type} onChange={(e) => setForm({ ...form, fuel_type: e.target.value })} />
              <Input label={t('adminNew.boats.columns.location')} value={form.location_code} onChange={(e) => setForm({ ...form, location_code: e.target.value })} />
              <Input label={t('adminNew.boats.fields.engineBrand')} value={form.engine_brand} onChange={(e) => setForm({ ...form, engine_brand: e.target.value })} />
              <Input label={t('adminNew.boats.fields.engineType')} value={form.engine_type} onChange={(e) => setForm({ ...form, engine_type: e.target.value })} />
              <Input label={t('adminNew.boats.fields.enginePower')} value={form.engine_power} onChange={(e) => setForm({ ...form, engine_power: e.target.value })} />
              <Input label={t('adminNew.boats.fields.serialNumbers')} value={form.serial_numbers} onChange={(e) => setForm({ ...form, serial_numbers: e.target.value })} />
              <Input label={t('adminNew.boats.fields.callSign')} value={form.call_sign} onChange={(e) => setForm({ ...form, call_sign: e.target.value })} />
              <Input label={t('adminNew.boats.fields.mmsi')} value={form.mmsi_number} onChange={(e) => setForm({ ...form, mmsi_number: e.target.value })} />
              <Input label={t('adminNew.boats.fields.insuranceNumber')} value={form.insurance_number} onChange={(e) => setForm({ ...form, insurance_number: e.target.value })} />
              <Input label={t('adminNew.boats.fields.insuranceCompany')} value={form.insurance_company} onChange={(e) => setForm({ ...form, insurance_company: e.target.value })} />
              <Input label={t('adminNew.boats.fields.insuranceExpiry')} type="date" value={form.insurance_expiry_date} onChange={(e) => setForm({ ...form, insurance_expiry_date: e.target.value })} />
            </div>
          </AdminModalBody>
          <AdminModalFooter>
            <Button type="button" variant="ghost" onClick={() => setShowEdit(false)}>{<TranslatedText textKey={'adminNew.common.cancel'} />}</Button>
            <Button type="submit" variant="gold" disabled={updateBoat.loading}>{<TranslatedText textKey={'adminNew.common.save'} />}</Button>
          </AdminModalFooter>
        </form>
      </Modal>

      <AdminConfirmModal
        open={!!photoDeleteTarget}
        onClose={() => setPhotoDeleteTarget(null)}
        onConfirm={async () => {
          if (!photoDeleteTarget) return;
          try {
            await deletePhotoM.mutate(photoDeleteTarget);
            await dossier.refetch();
            push({ tone: 'success', title: t('adminNew.boats.toasts.photoDeleted', { defaultValue: 'Foto verwijderd' }) });
          } catch (err) {
            push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
          }
          setPhotoDeleteTarget(null);
        }}
        title={t('adminNew.common.delete')}
        message={t('adminNew.boats.confirmDeletePhoto', { defaultValue: 'Foto definitief verwijderen?' })}
        confirmLabel={t('adminNew.common.delete')}
        cancelLabel={t('adminNew.common.cancel')}
        variant="danger"
        icon={Trash2}
        loading={deletePhotoM.loading}
      />

      <AdminConfirmModal
        open={!!docDeleteTarget}
        onClose={() => setDocDeleteTarget(null)}
        onConfirm={async () => {
          if (!docDeleteTarget) return;
          try {
            await deleteDocM.mutate(docDeleteTarget);
            await dossier.refetch();
            push({ tone: 'success', title: t('adminNew.boats.toasts.docDeleted', { defaultValue: 'Document verwijderd' }) });
          } catch (err) {
            push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
          }
          setDocDeleteTarget(null);
        }}
        title={t('adminNew.common.delete')}
        message={t('adminNew.boats.confirmDeleteDoc', { defaultValue: 'Document definitief verwijderen?' })}
        confirmLabel={t('adminNew.common.delete')}
        cancelLabel={t('adminNew.common.cancel')}
        variant="danger"
        icon={Trash2}
        loading={deleteDocM.loading}
      />

      <Modal open={showTransfer && canWrite} onClose={() => setShowTransfer(false)} size="md">
        <form onSubmit={onTransfer}>
          <AdminModalHeader title={t('adminNew.boats.transfer')} subtitle={t('adminNew.boats.transferSubtitle')} />
          <AdminModalBody>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-navy-800">{<TranslatedText textKey={'adminNew.boats.newOwner'} />}</label>
              <SearchSelect className="input-base w-full" value={transferForm.customer_id} onChange={(e) => setTransferForm({ ...transferForm, customer_id: e.target.value })} required>
                <option value="">{t('adminNew.kassa.selectCustomer')}</option>
                {(customers.data?.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </SearchSelect>
            </div>
            <Input label={t('adminNew.boats.transferReason')} value={transferForm.transfer_reason} onChange={(e) => setTransferForm({ ...transferForm, transfer_reason: e.target.value })} placeholder={adminText('adminCopy.1f7101fe71011ba0')} />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-navy-800">{<TranslatedText textKey={'adminNew.boats.ownershipNotes'} />}</label>
              <textarea className="input-base min-h-20 w-full" value={transferForm.ownership_notes} onChange={(e) => setTransferForm({ ...transferForm, ownership_notes: e.target.value })} />
            </div>
          </AdminModalBody>
          <AdminModalFooter>
            <Button type="button" variant="ghost" onClick={() => setShowTransfer(false)}>{<TranslatedText textKey={'adminNew.common.cancel'} />}</Button>
            <Button type="submit" variant="gold" disabled={transferBoat.loading}>{<TranslatedText textKey={'adminNew.boats.transfer'} />}</Button>
          </AdminModalFooter>
        </form>
      </Modal>
    </>
  );
}

// Trello #87: compute a field-by-field diff from before_data vs after_data when `changes` is absent.
function diffData(
  before?: Record<string, unknown>,
  after?: Record<string, unknown>
): Array<{ field_name: string; old_value?: unknown; new_value?: unknown }> {
  if (!before && !after) return [];
  const keys = new Set<string>([
    ...Object.keys(before ?? {}),
    ...Object.keys(after ?? {}),
  ]);
  const result: Array<{ field_name: string; old_value?: unknown; new_value?: unknown }> = [];
  for (const key of keys) {
    const oldValue = before?.[key];
    const newValue = after?.[key];
    if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
      result.push({ field_name: key, old_value: oldValue, new_value: newValue });
    }
  }
  return result;
}

function formatAuditValue(value: unknown): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-widest text-navy-400">{label}</div>
      <div className="mt-0.5 font-medium text-navy-900">{value}</div>
    </div>
  );
}
