'use client';


import { TranslatedText } from '@/components/cms/TranslatedText';
import * as React from 'react';
import Link from 'next/link';
import { CheckSquare, Eye, FileText, Plus, Trash2 } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminShell';
import {
  AdminContent,
  AdminModalBody,
  AdminModalFooter,
  AdminModalHeader,
  AdminSearchInput,
  AdminSectionCard,
  AdminSelect,
  AdminTable,
  AdminTableCard,
  AdminTableCell,
  AdminTableFooter,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  AdminToolbar,
} from '@/components/admin/AdminUi';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { EmptyState, ErrorState, LoadingState } from '@/components/admin/DataState';
import { useMutation, useQuery } from '@/lib/hooks/useAsync';
import { formsService, type FormTemplate } from '@/lib/services';
import { formatDate, intlLocale } from '@/lib/format';
import { useIntl } from '@/i18n/IntlProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { getApiErrorMessage } from '@/lib/api-error';
import { usePermission } from '@/lib/permissions';

const CATEGORIES = [
  { value: 'stalling', label: 'Stalling' },
  { value: 'inspection', label: 'Inspectie' },
  { value: 'handover', label: 'Overdracht' },
  { value: 'crane', label: 'Kraanwerk' },
  { value: 'repair', label: 'Reparatie' },
  { value: 'general', label: 'Algemeen' },
];

const STATUSES = [
  { value: 'draft', label: 'Concept', tone: 'neutral' as const },
  { value: 'active', label: 'Actief', tone: 'success' as const },
  { value: 'archived', label: 'Gearchiveerd', tone: 'navy' as const },
];

function statusTone(s: string) {
  return STATUSES.find((x) => x.value === s)?.tone ?? 'neutral';
}

export default function FormsPage() {
  const { t: adminText } = useIntl();
  const { locale, t } = useIntl();
  const { can } = usePermission();
  const canManage = can('settings.update');
  const { push } = useToast();
  const dateLocale = intlLocale(locale);

  const [search, setSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [showCreate, setShowCreate] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    name_nl: '',
    name_en: '',
    name_de: '',
    category: 'stalling',
    offline_enabled: false,
  });

  const templates = useQuery([search, categoryFilter, page], () =>
    formsService.list({
      search: search || undefined,
      category: categoryFilter || undefined,
      page,
      per_page: 25,
    })
  );

  const createTemplate = useMutation(formsService.create);
  const deleteTemplate = useMutation((id: string) => formsService.destroy(id));

  const rows = templates.data?.data ?? [];

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !form.name_nl.trim()) return;
    try {
      const created = await createTemplate.mutate({
        name_json: {
          nl: form.name_nl.trim(),
          ...(form.name_en.trim() ? { en: form.name_en.trim() } : {}),
          ...(form.name_de.trim() ? { de: form.name_de.trim() } : {}),
        },
        category: form.category,
        offline_enabled: form.offline_enabled,
        status: 'draft',
      });
      setShowCreate(false);
      setForm({ name_nl: '', name_en: '', name_de: '', category: 'stalling', offline_enabled: false });
      await templates.refetch();
      push({ tone: 'success', title: 'Formulier aangemaakt' });
      if (created?.id) window.location.href = `/${locale}/admin/forms/${created.id}`;
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  const onDelete = async () => {
    if (!canManage || !deleteTarget) return;
    try {
      await deleteTemplate.mutate(deleteTarget);
      setDeleteTarget(null);
      await templates.refetch();
      push({ tone: 'success', title: 'Formulier verwijderd' });
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  return (
    <>
      <AdminPageHeader
        title={adminText('adminCopy.eeb909de20bb8f6e')}
        subtitle={adminText('adminCopy.aa37415e53948af5')}
        rightSlot={canManage &&
          <Button variant="gold" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowCreate(true)}>
            <TranslatedText textKey="siteCopy.0cf2dcd0f75b6d94" fallbackText={"Nieuw formulier"} /></Button>
        }
        stats={[
          { label: 'Formulieren', value: templates.data?.meta?.total ?? rows.length, icon: FileText, tone: 'marine', loading: templates.loading },
          { label: 'Actief', value: rows.filter((r) => r.status === 'active').length, icon: CheckSquare, tone: 'success', loading: templates.loading },
          { label: 'Concept', value: rows.filter((r) => r.status === 'draft').length, icon: FileText, tone: 'warning', loading: templates.loading },
        ]}
      />

      <AdminContent>
        <AdminSectionCard title={adminText('adminCopy.74bc512b0d4abfef')} icon={FileText}>
          <AdminToolbar className="mb-4 border-0 bg-transparent p-0 shadow-none">
            <AdminSearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder={adminText('adminCopy.251eb6fba622930e')} />
            <AdminSelect value={categoryFilter} onChange={(v) => { setCategoryFilter(v); setPage(1); }}>
              <option value=""><TranslatedText textKey="siteCopy.3df80980ab5feaf9" fallbackText={"Alle categorieën"} inline={false} /></option>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </AdminSelect>
          </AdminToolbar>

          {templates.loading ? <LoadingState label={t('adminNew.common.loading')} variant="table" /> : null}
          {!templates.loading && templates.error ? <ErrorState message={templates.error} onRetry={() => void templates.refetch()} /> : null}

          {!templates.loading && !templates.error ? (
            rows.length === 0 ? (
              <EmptyState
                title={adminText('adminCopy.cb499ac67b255a58')}
                message="Maak een nieuw formulier aan om te beginnen."
                action={canManage ? <Button variant="gold" size="sm" onClick={() => setShowCreate(true)}><TranslatedText textKey="siteCopy.0cf2dcd0f75b6d94" fallbackText={"Nieuw formulier"} /></Button> : undefined}
              />
            ) : (
              <AdminTableCard footer={
                <AdminTableFooter
                  summary={`${templates.data?.meta?.total ?? rows.length} formulieren`}
                  meta={templates.data?.meta}
                  onPageChange={setPage}
                />
              }>
                <AdminTable minWidth={700}>
                  <AdminTableHead>
                    <tr>
                      <AdminTableHeaderCell><TranslatedText textKey="siteCopy.3fce1452bdac254b" fallbackText={"Naam"} /></AdminTableHeaderCell>
                      <AdminTableHeaderCell><TranslatedText textKey="siteCopy.ceadd1e8b7ce50f8" fallbackText={"Categorie"} /></AdminTableHeaderCell>
                      <AdminTableHeaderCell><TranslatedText textKey="siteCopy.4ac030da7fa52591" fallbackText={"Status"} /></AdminTableHeaderCell>
                      <AdminTableHeaderCell><TranslatedText textKey="siteCopy.dccae9ef322b6fac" fallbackText={"Vragen"} /></AdminTableHeaderCell>
                      <AdminTableHeaderCell><TranslatedText textKey="siteCopy.13a486f6554689e3" fallbackText={"Verstuurd"} /></AdminTableHeaderCell>
                      <AdminTableHeaderCell><TranslatedText textKey="siteCopy.719ceec69669ce79" fallbackText={"Bijgewerkt"} /></AdminTableHeaderCell>
                      <AdminTableHeaderCell>{''}</AdminTableHeaderCell>
                    </tr>
                  </AdminTableHead>
                  <tbody>
                    {rows.map((tmpl: FormTemplate) => (
                      <AdminTableRow key={tmpl.id}>
                        <AdminTableCell>
                          <Link
                            href={`/${locale}/admin/forms/${tmpl.id}`}
                            className="font-semibold text-marine-700 hover:text-marine-900"
                          >
                            {tmpl.name_json?.nl ?? tmpl.name_json?.en ?? '—'}
                          </Link>
                          {tmpl.offline_enabled ? (
                            <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-gold-600"><TranslatedText textKey="siteCopy.01a37d2a68f70a2f" fallbackText={"Offline"} /></span>
                          ) : null}
                        </AdminTableCell>
                        <AdminTableCell>
                          <span className="text-xs text-navy-600">{CATEGORIES.find((c) => c.value === tmpl.category)?.label ?? tmpl.category}</span>
                        </AdminTableCell>
                        <AdminTableCell>
                          <Badge tone={statusTone(tmpl.status)}>
                            {STATUSES.find((s) => s.value === tmpl.status)?.label ?? tmpl.status}
                          </Badge>
                        </AdminTableCell>
                        <AdminTableCell className="tabular-nums text-sm text-navy-700">
                          {tmpl.questions_count ?? '—'}
                        </AdminTableCell>
                        <AdminTableCell className="tabular-nums text-sm text-navy-700">
                          {tmpl.responses_count ?? '—'}
                        </AdminTableCell>
                        <AdminTableCell className="text-xs text-navy-400">
                          {tmpl.updated_at ? formatDate(tmpl.updated_at, dateLocale) : '—'}
                        </AdminTableCell>
                        <AdminTableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`/${locale}/admin/forms/${tmpl.id}`}>
                              <Button variant="outline" size="sm" leftIcon={<Eye className="h-3.5 w-3.5" />}>
                                <TranslatedText textKey="siteCopy.5d70bff28209a618" fallbackText={"Open"} /></Button>
                            </Link>
                            {canManage && <Button
                              variant="ghost"
                              size="sm"
                              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                              onClick={() => setDeleteTarget(tmpl.id)}
                            >
                              {<TranslatedText textKey={'adminNew.common.delete'} />}
                            </Button>}
                          </div>
                        </AdminTableCell>
                      </AdminTableRow>
                    ))}
                  </tbody>
                </AdminTable>
              </AdminTableCard>
            )
          ) : null}
        </AdminSectionCard>
      </AdminContent>

      {/* Create modal */}
      <Modal open={canManage && showCreate} onClose={() => setShowCreate(false)}>
        <form onSubmit={onCreate}>
          <AdminModalHeader title={adminText('adminCopy.68e0f8338262c16f')} />
          <AdminModalBody>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-widest text-navy-400"><TranslatedText textKey="siteCopy.53d0abee5d78740b" fallbackText={"Naam (NL) *"} /></label>
                <Input value={form.name_nl} onChange={(e) => setForm((f) => ({ ...f, name_nl: e.target.value }))} placeholder="Winterstalling checklist" required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-widest text-navy-400"><TranslatedText textKey="siteCopy.31f7100069f313fd" fallbackText={"Naam (EN)"} /></label>
                <Input value={form.name_en} onChange={(e) => setForm((f) => ({ ...f, name_en: e.target.value }))} placeholder="Winter storage checklist" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-widest text-navy-400"><TranslatedText textKey="siteCopy.b2f6d25f6a8b933e" fallbackText={"Naam (DE)"} /></label>
                <Input value={form.name_de} onChange={(e) => setForm((f) => ({ ...f, name_de: e.target.value }))} placeholder="Winterlager Checkliste" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-widest text-navy-400"><TranslatedText textKey="siteCopy.ceadd1e8b7ce50f8" fallbackText={"Categorie"} /></label>
                <AdminSelect value={form.category} onChange={(v) => setForm((f) => ({ ...f, category: v }))}>
                  {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </AdminSelect>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.offline_enabled} onChange={(e) => setForm((f) => ({ ...f, offline_enabled: e.target.checked }))} />
                <TranslatedText textKey="siteCopy.0a467e4e66e03c14" fallbackText={"Offline beschikbaar (PWA)"} /></label>
            </div>
          </AdminModalBody>
          <AdminModalFooter>
            <Button variant="outline" size="sm" type="button" onClick={() => setShowCreate(false)}><TranslatedText textKey="siteCopy.35c0046e79ff1fcd" fallbackText={"Annuleren"} /></Button>
            <Button variant="gold" size="sm" type="submit" disabled={createTemplate.loading || !form.name_nl.trim()}>
              {createTemplate.loading ? adminText('adminCopy.1c3745751cd90a3c') : adminText('adminCopy.20094fdb4eefdb03')}
            </Button>
          </AdminModalFooter>
        </form>
      </Modal>

      <AdminConfirmModal
        open={canManage && !!deleteTarget}
        title={adminText('adminCopy.5c166766bd977d80')}
        message="Weet je zeker dat je dit formulier wilt verwijderen? Alle vragen en logica worden ook verwijderd."
        confirmLabel="Verwijderen"
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
        loading={deleteTemplate.loading}
        variant="danger"
      />
    </>
  );
}
