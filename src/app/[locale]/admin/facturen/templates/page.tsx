'use client';


import { TranslatedText } from '@/components/cms/TranslatedText';
import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, FileText, Mail, Plus, PowerOff, ScanText, Trash2 } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminShell';
import {
  AdminContent,
  AdminSectionCard,
  AdminStatusStrip,
  AdminTable,
  AdminTableCard,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
} from '@/components/admin/AdminUi';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { EmptyState, ErrorState, LoadingState } from '@/components/admin/DataState';
import { extractionTemplatesService, type ExtractionTemplate } from '@/lib/services';
import { useCompanyContact } from '@/lib/hooks/useCompanyContact';
import { useMutation, useQuery } from '@/lib/hooks/useAsync';
import { formatDate, intlLocale } from '@/lib/format';
import { useIntl } from '@/i18n/IntlProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { getApiErrorMessage } from '@/lib/api-error';

export default function ExtractionTemplatesPage() {
  const { t: adminText } = useIntl();
  const companyInfo = useCompanyContact();
  const { locale, t } = useIntl();
  const { push } = useToast();
  const dateLocale = intlLocale(locale);
  const [deleteTarget, setDeleteTarget] = React.useState<ExtractionTemplate | null>(null);

  const templates = useQuery(['extraction-templates'], () =>
    extractionTemplatesService.list().catch(() => [])
  );
  const rows = (templates.data ?? []) as ExtractionTemplate[];

  const toggleActiveM = useMutation(({ id, active }: { id: string; active: boolean }) =>
    extractionTemplatesService.update(id, { active })
  );
  const deleteM = useMutation((id: string) =>
    extractionTemplatesService.delete(id)
  );

  const act = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      push({ tone: 'success', title: label });
      await templates.refetch();
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  // Email-import address: configurable convention based on the company domain.
  const importEmail = `facturen@${(companyInfo.email?.split('@')[1] ?? 'krekelbergnautic.nl')}`;

  return (
    <>
      <AdminPageHeader
        title={t('adminNew.templates.title')}
        subtitle={t('adminNew.templates.subtitle')}
        rightSlot={
          <div className="flex gap-2">
            <Link href={`/${locale}/admin/facturen/import`}>
              <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                {<TranslatedText textKey={'adminNew.invoiceImports.title'} />}
              </Button>
            </Link>
            <Link href={`/${locale}/admin/facturen/templates/layout`}>
              <Button variant="outline" size="sm" leftIcon={<FileText className="h-4 w-4" />}>
                {<TranslatedText textKey={'adminNew.templates.layout'} vars={{ defaultValue: 'Factuuropmaak' }} />}
              </Button>
            </Link>
            <Link href={`/${locale}/admin/facturen/templates/editor?mode=extraction`}>
              <Button variant="gold" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
                {<TranslatedText textKey={'adminNew.templates.newExtraction'} vars={{ defaultValue: 'Extractiesjabloon' }} />}
              </Button>
            </Link>
          </div>
        }
      />
      <AdminContent>
        <AdminSectionCard
          title={t('adminNew.templates.emailTitle')}
          description={t('adminNew.templates.emailSubtitle')}
          icon={Mail}
        >
          <div className="flex flex-wrap items-center gap-3">
            <AdminStatusStrip
              label={t('adminNew.templates.emailAddress')}
              value={importEmail}
              tone="marine"
            />
            <p className="flex-1 text-sm text-navy-500">{<TranslatedText textKey={'adminNew.templates.emailHint'} />}</p>
          </div>
        </AdminSectionCard>

        <AdminSectionCard
          title={t('adminNew.templates.listTitle')}
          description={t('adminNew.templates.listSubtitle')}
          icon={ScanText}
          className="mt-5"
        >
          <AdminTableCard>
            {templates.loading ? (
              <LoadingState label={t('adminNew.common.loading')} variant="table" />
            ) : templates.error ? (
              <ErrorState message={templates.error} onRetry={() => void templates.refetch()} />
            ) : rows.length === 0 ? (
              <EmptyState
                title={t('adminNew.templates.emptyTitle')}
                message={t('adminNew.templates.emptyMessage')}
              />
            ) : (
              <AdminTable minWidth={860}>
                <AdminTableHead>
                  <tr>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.templates.columns.name'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.templates.columns.supplier'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell><TranslatedText textKey="siteCopy.0ae04a7bf15230a0" fallbackText={"Status"} /></AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.templates.columns.zones'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.templates.columns.usage'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.templates.columns.confidence'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.templates.columns.lastUsed'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell className="text-right">&nbsp;</AdminTableHeaderCell>
                  </tr>
                </AdminTableHead>
                <tbody>
                  {rows.map((tpl) => (
                    <AdminTableRow key={tpl.id}>
                      <AdminTableCell className="font-semibold text-navy-900">
                        {tpl.name}
                        {tpl.document_type ? (
                          <div className="text-xs text-navy-400">{tpl.document_type}</div>
                        ) : null}
                      </AdminTableCell>
                      <AdminTableCell className="text-sm text-navy-600">
                        {tpl.supplier_email ?? '—'}
                      </AdminTableCell>
                      <AdminTableCell>
                        <Badge tone={tpl.active !== false ? 'success' : 'neutral'}>
                          {tpl.active !== false ? adminText('adminCopy.de9f5d2dd16fa56b') : adminText('adminCopy.4a36690353147158')}
                        </Badge>
                      </AdminTableCell>
                      <AdminTableCell>{tpl.field_zones?.length ?? 0}</AdminTableCell>
                      <AdminTableCell>
                        {tpl.usage_count ?? 0}
                        {typeof tpl.success_count === 'number' ? (
                          <span className="ml-1 text-xs text-emerald-600">
                            · {tpl.success_count} ✓
                          </span>
                        ) : null}
                      </AdminTableCell>
                      <AdminTableCell>
                        {tpl.average_confidence != null ? (
                          <Badge tone={tpl.average_confidence >= 80 ? 'success' : 'warning'}>
                            {Math.round(tpl.average_confidence)}%
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </AdminTableCell>
                      <AdminTableCell className="whitespace-nowrap text-sm text-navy-600">
                        {tpl.last_used_at ? formatDate(tpl.last_used_at, dateLocale) : '—'}
                      </AdminTableCell>
                      <AdminTableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Link href={`/${locale}/admin/facturen/templates/editor?id=${tpl.id}`}>
                            <Button variant="ghost" size="sm">
                              {<TranslatedText textKey={'adminNew.common.edit'} />}
                            </Button>
                          </Link>
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<PowerOff className="h-3.5 w-3.5" />}
                            disabled={toggleActiveM.loading}
                            onClick={() => void act(
                              tpl.active !== false ? 'Template gedeactiveerd' : 'Template geactiveerd',
                              () => toggleActiveM.mutate({ id: tpl.id, active: tpl.active === false })
                            )}
                          >
                            {tpl.active !== false ? adminText('adminCopy.1278d385c003d2a4') : adminText('adminCopy.aaf8ae68c6a33ef0')}
                          </Button>
                          {tpl.active === false ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-rose-600"
                              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                              onClick={() => setDeleteTarget(tpl)}
                            >
                              <TranslatedText textKey="siteCopy.c8224da799cac3b8" fallbackText={"Verwijderen"} /></Button>
                          ) : null}
                        </div>
                      </AdminTableCell>
                    </AdminTableRow>
                  ))}
                </tbody>
              </AdminTable>
            )}
          </AdminTableCard>
        </AdminSectionCard>
      </AdminContent>

      <AdminConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await act('Template verwijderd', () => deleteM.mutate(deleteTarget.id));
          setDeleteTarget(null);
        }}
        title={adminText('adminCopy.bc3300e2c1c45d4e')}
        message={`Weet u zeker dat u template "${deleteTarget?.name ?? ''}" wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.`}
        confirmLabel="Verwijderen"
        cancelLabel={t('adminNew.common.cancel')}
        variant="danger"
        icon={Trash2}
        loading={deleteM.loading}
      />
    </>
  );
}
