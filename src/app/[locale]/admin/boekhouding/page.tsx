'use client';


import { TranslatedText } from '@/components/cms/TranslatedText';
import { tEnum } from '@/i18n/admin-enums';
import * as React from 'react';
import Link from 'next/link';
import { Banknote, BookOpen, Building2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminShell';
import {
  AdminContent,
  AdminSectionCard,
  AdminTable,
  AdminTableCard,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
} from '@/components/admin/AdminUi';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/admin/DataState';
import { useMutation, useQuery } from '@/lib/hooks/useAsync';
import { accountingService, supplierPayablesService } from '@/lib/services';
import { useToast } from '@/components/ui/ToastProvider';
import { getApiErrorMessage } from '@/lib/api-error';
import { useIntl } from '@/i18n/IntlProvider';
import { formatCurrency, formatDate, intlLocale } from '@/lib/format';

type Rec = Record<string, unknown>;
const str = (r: Rec, ...keys: string[]): string => {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === 'string' && v.trim()) return v;
    if (typeof v === 'number') return String(v);
  }
  return '';
};
const num = (r: Rec, ...keys: string[]): number => {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  }
  return 0;
};

export default function AccountingPage() {
  const { t: adminText } = useIntl();
  const { locale, t } = useIntl();
  const { push } = useToast();
  const dateLocale = intlLocale(locale);
  const [payStatus, setPayStatus] = React.useState('');

  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');

  const dash = useQuery(['accounting-dash', dateFrom, dateTo], () =>
    accountingService.dashboard(dateFrom && dateTo ? { date_from: dateFrom, date_to: dateTo } : undefined)
  );
  const payables = useQuery(['payables', payStatus], () =>
    supplierPayablesService.list({ status: payStatus || undefined, per_page: 50 })
  );
  const markPaid = useMutation((id: string) => supplierPayablesService.markPaid(id));

  const d = (dash.data ?? {}) as Rec;
  const summary = ((d.summary ?? d) as Rec);
  const payRows = (payables.data?.data ?? []) as Rec[];

  const money = (cents: number) => formatCurrency(cents / 100, dateLocale);

  const onMarkPaid = async (id: string) => {
    try {
      await markPaid.mutate(id);
      push({ tone: 'success', title: t('adminNew.accounting.toasts.markedPaid') });
      await payables.refetch();
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  return (
    <>
      <AdminPageHeader
        title={t('adminNew.accounting.title')}
        subtitle={t('adminNew.accounting.subtitle')}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="input-base h-9 w-36 text-sm"
              aria-label={adminText('adminCopy.77abf179a4f534a6')}
            />
            <span className="text-navy-400">–</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="input-base h-9 w-36 text-sm"
              aria-label={adminText('adminCopy.5eb6c161f4dacc2e')}
            />
            <Link href={`/${locale}/admin/leveranciers`}>
              <Button variant="outline" size="sm" leftIcon={<Building2 className="h-4 w-4" />}>
                {<TranslatedText textKey={'adminNew.suppliers.title'} />}
              </Button>
            </Link>
          </div>
        }
        stats={[
          {
            label: t('adminNew.accounting.stats.revenue'),
            value: money(num(summary, 'revenue_cents', 'total_revenue_cents', 'revenue')),
            icon: TrendingUp,
            tone: 'success',
            loading: dash.loading,
          },
          {
            label: t('adminNew.accounting.stats.expenses'),
            value: money(num(summary, 'expenses_cents', 'total_expenses_cents', 'expenses')),
            icon: TrendingDown,
            tone: 'danger',
            loading: dash.loading,
          },
          {
            label: t('adminNew.accounting.stats.outstandingPayables'),
            value: money(num(summary, 'outstanding_payables_cents', 'payables_cents', 'outstanding_cents')),
            icon: Wallet,
            tone: 'warning',
            loading: dash.loading,
          },
          {
            label: t('adminNew.accounting.stats.vat'),
            value: money(num(summary, 'vat_cents', 'vat_payable_cents', 'btw_cents')),
            icon: Banknote,
            tone: 'navy',
            loading: dash.loading,
          },
        ]}
      />
      <AdminContent>
        {dash.error ? <ErrorState message={dash.error} onRetry={() => void dash.refetch()} /> : null}

        <AdminSectionCard title={t('adminNew.accounting.payablesTitle')} description={t('adminNew.accounting.payablesSubtitle')} icon={Building2}>
          <div className="mb-4 flex gap-2">
            {['', 'open', 'paid', 'overdue'].map((s) => (
              <button
                key={s || 'all'}
                type="button"
                onClick={() => setPayStatus(s)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${payStatus === s ? 'bg-navy-900 text-white' : 'bg-navy-50 text-navy-600 hover:bg-navy-100'}`}
              >
                {s ? tEnum(t, 'adminNew.status', s) : <TranslatedText textKey={'adminNew.common.all'} />}
              </button>
            ))}
          </div>
          <AdminTableCard>
            {payables.loading ? (
              <LoadingState label={t('adminNew.common.loading')} variant="table" />
            ) : payables.error ? (
              <ErrorState message={payables.error} onRetry={() => void payables.refetch()} />
            ) : payRows.length === 0 ? (
              <EmptyState title={t('adminNew.accounting.payablesEmptyTitle')} message={t('adminNew.accounting.payablesEmptyMessage')} />
            ) : (
              <AdminTable minWidth={860}>
                <AdminTableHead>
                  <tr>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.accounting.payColumns.supplier'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.accounting.payColumns.reference'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.accounting.payColumns.due'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.accounting.payColumns.amount'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell>{<TranslatedText textKey={'adminNew.accounting.payColumns.status'} />}</AdminTableHeaderCell>
                    <AdminTableHeaderCell className="text-right">&nbsp;</AdminTableHeaderCell>
                  </tr>
                </AdminTableHead>
                <tbody>
                  {payRows.map((row, i) => {
                    const id = str(row, 'id');
                    const st = str(row, 'status') || 'open';
                    const paid = /paid/i.test(st);
                    return (
                      <AdminTableRow key={id || i}>
                        <AdminTableCell className="font-medium text-navy-900">
                          {str(row, 'supplier_name') || str((row.supplier as Rec) ?? {}, 'name') || '—'}
                        </AdminTableCell>
                        <AdminTableCell className="text-sm text-navy-600">{str(row, 'reference', 'invoice_number', 'document_number') || '—'}</AdminTableCell>
                        <AdminTableCell className="whitespace-nowrap text-sm">{str(row, 'due_date') ? formatDate(str(row, 'due_date'), dateLocale) : '—'}</AdminTableCell>
                        <AdminTableCell className="font-semibold text-navy-900">{money(num(row, 'amount_cents', 'total_cents', 'amount'))}</AdminTableCell>
                        <AdminTableCell>
                          <Badge tone={paid ? 'success' : /overdue/i.test(st) ? 'danger' : 'gold'}>{st}</Badge>
                        </AdminTableCell>
                        <AdminTableCell>
                          <div className="flex justify-end">
                            {!paid ? (
                              <Button variant="outline" size="sm" disabled={markPaid.loading} onClick={() => void onMarkPaid(id)}>
                                {<TranslatedText textKey={'adminNew.accounting.markPaid'} />}
                              </Button>
                            ) : null}
                          </div>
                        </AdminTableCell>
                      </AdminTableRow>
                    );
                  })}
                </tbody>
              </AdminTable>
            )}
          </AdminTableCard>
        </AdminSectionCard>

        <AdminSectionCard title={t('adminNew.accounting.ledgerTitle')} description={t('adminNew.accounting.ledgerSubtitle')} icon={BookOpen} className="mt-5">
          {dash.loading ? (
            <LoadingState label={t('adminNew.common.loading')} variant="table" />
          ) : (
            <LedgerBreakdown data={d} money={money} t={t} />
          )}
        </AdminSectionCard>
      </AdminContent>
    </>
  );
}

function LedgerBreakdown({
  data,
  money,
  t,
}: {
  data: Rec;
  money: (c: number) => string;
  t: (k: string) => string;
}) {
  const revenueRows = (Array.isArray(data.revenue_by_ledger) ? data.revenue_by_ledger : []) as Rec[];
  const costRows = (Array.isArray(data.costs_by_ledger) ? data.costs_by_ledger : []) as Rec[];

  if (revenueRows.length === 0 && costRows.length === 0) {
    return <p className="text-sm text-navy-500">{<TranslatedText textKey={'adminNew.accounting.ledgerEmpty'} />}</p>;
  }

  const num = (r: Rec, ...keys: string[]) => {
    for (const k of keys) {
      const v = r[k];
      if (typeof v === 'number') return v;
      if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) return Number(v);
    }
    return 0;
  };

  const renderSection = (rows: Rec[], label: string) => (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-navy-400">{label}</p>
      <ul className="divide-y divide-navy-100 rounded-xl border border-navy-100/70">
        {rows.map((r, i) => (
          <li key={i} className="flex items-center justify-between px-4 py-2.5 text-sm">
            <span className="text-navy-800">
              {String(r.ledger_code ?? r.code ?? r.account_code ?? '')} {String(r.ledger_name ?? r.name ?? r.account_name ?? r.label ?? '')}
            </span>
            <span className="font-semibold text-navy-900">{money(num(r, 'total_cents', 'amount_cents', 'balance_cents', 'amount'))}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="space-y-4">
      {revenueRows.length > 0 ? renderSection(revenueRows, t('adminNew.accounting.ledgerRevenue')) : null}
      {costRows.length > 0 ? renderSection(costRows, t('adminNew.accounting.ledgerCosts')) : null}
    </div>
  );
}
