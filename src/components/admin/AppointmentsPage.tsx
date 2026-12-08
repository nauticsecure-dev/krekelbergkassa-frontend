'use client';
import { AppointmentServiceEditor } from './AppointmentServiceEditor';

import { TranslatedText } from '@/components/cms/TranslatedText';
import { tEnum } from '@/i18n/admin-enums';
import { SearchSelect } from '@/components/ui/SearchSelect';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  CalendarClock,
  CheckCircle2,
  CircleCheck,
  Plus,
  Wrench,
  XCircle,
} from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminShell';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { AppointmentCreateModal } from '@/components/admin/AppointmentCreateModal';
import type { SchedulerMove, SchedulerSelection } from '@/components/admin/AppointmentScheduler';
import {
  AdminContent,
  AdminSectionCard,
  AdminToolbar,
} from '@/components/admin/AdminUi';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { appointmentsService, workOrdersService, serviceCatalogService } from '@/lib/services';
import { useAuth } from '@/lib/auth-context';
import { usePermission } from '@/lib/permissions';
import { useMutation, useQuery } from '@/lib/hooks/useAsync';
import { EmptyState, ErrorState, LoadingState } from '@/components/admin/DataState';
import { useToast } from '@/components/ui/ToastProvider';
import { getApiErrorMessage } from '@/lib/api-error';
import { useIntl } from '@/i18n/IntlProvider';
import { formatCurrency, formatDate, formatDateTime, intlLocale } from '@/lib/format';
import {
  appointmentToEvent,
  calendarQueryRange,
  formatLocalTime,
  localDateKey,
  normalizeDateKey,
  normalizeView,
  parseDateKey,
  addDays,
  type CalendarView,
} from '@/lib/appointment-calendar';
import type { Appointment } from '@/lib/api-types';

const AppointmentScheduler = dynamic(
  () => import('@/components/admin/AppointmentScheduler').then((mod) => mod.AppointmentScheduler),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[640px] items-center justify-center rounded-xl border border-navy-100 bg-white">
        <LoadingState />
      </div>
    ),
  }
);

const WORK_ORDER_PRIORITY_STYLES: Record<string, string> = {
  urgent: 'border-rose-200 bg-rose-50 text-rose-700',
  high: 'border-amber-200 bg-amber-50 text-amber-700',
  normal: 'border-marine-200 bg-marine-50 text-marine-700',
};

const STATUS_OPTIONS = [
  'pending_manual_review',
  'confirmed',
  'planned',
  'started',
  'completed',
  'cancelled',
] as const;

function workOrderPriorityStyle(priority: unknown): string {
  return WORK_ORDER_PRIORITY_STYLES[String(priority ?? 'normal')] ?? WORK_ORDER_PRIORITY_STYLES.normal;
}

function statusLabelKey(status: string): string {
  if (status === 'pending_manual_review') return 'adminNew.appointments.statusPending';
  if (status === 'confirmed') return 'adminNew.appointments.statusConfirmed';
  if (status === 'planned') return 'adminNew.appointments.statusPlanned';
  if (status === 'started') return 'adminNew.appointments.statusStarted';
  if (status === 'completed') return 'adminNew.appointments.statusCompleted';
  if (status === 'cancelled') return 'adminNew.appointments.statusCancelled';
  return 'adminNew.appointments.columns.status';
}

function appointmentStatusTone(status: string): 'success' | 'danger' | 'warning' | 'neutral' {
  if (status === 'completed') return 'success';
  if (status === 'cancelled' || status === 'no_show') return 'danger';
  if (status === 'pending_manual_review' || status === 'requested') return 'warning';
  return 'neutral';
}

function conflictDetail(conflicts: Array<Record<string, unknown>>): string {
  const first = conflicts[0];
  if (!first) return '';
  const time = String(first.start_time ?? '').slice(0, 5);
  const label = String(first.boat_name ?? first.customer_name ?? '').trim();
  return [time, label].filter(Boolean).join(' · ');
}

export default function AppointmentsPage({ embedded = false }: { embedded?: boolean }) {
  return (
    <React.Suspense fallback={<AdminContent><div className="py-16"><LoadingState /></div></AdminContent>}>
      <AppointmentsSchedulerPage embedded={embedded} />
    </React.Suspense>
  );
}

function AppointmentsSchedulerPage({ embedded = false }: { embedded?: boolean }) {
  const { can } = usePermission();
  const canManage = can('planning.manage');
  const canWrite = can('planning.write');
  const canViewWorkOrders = can('work_orders.view');
  const { t, locale } = useIntl();
  const { push } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsRef = React.useRef(searchParams);
  searchParamsRef.current = searchParams;
  const dateLocale = intlLocale(locale);

  const planningTab = embedded ? searchParams.get('tab') : null;
  const view = planningTab === 'vandaag' ? 'day' : planningTab === 'week' ? 'week' : normalizeView(searchParams.get('view'));
  const date = normalizeDateKey(planningTab === 'vandaag' ? null : searchParams.get('date'));
  const statusParam = searchParams.get('status') ?? '';
  const status = (STATUS_OPTIONS as readonly string[]).includes(statusParam) ? statusParam : '';
  const createOpen = searchParams.get('create') === '1';
  const serviceCode = searchParams.get('service_code') ?? '';
  const locationId = searchParams.get('location_id') ?? '';
  const employeeId = searchParams.get('assigned_to') ?? '';
  const options = useQuery(['appointment-options'], () => appointmentsService.options());
  const catalog = useQuery(['appointment-services', locale], () => serviceCatalogService.services());
  const [draft, setDraft] = React.useState<SchedulerSelection | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<string | null>(null);

  const updateUrl = React.useCallback((patch: Record<string, string | null | undefined>) => {
    const next = new URLSearchParams(searchParamsRef.current.toString());
    let changed = false;
    for (const [key, value] of Object.entries(patch)) {
      const existing = next.get(key);
      if (!value) {
        if (existing !== null) {
          next.delete(key);
          changed = true;
        }
        continue;
      }
      if (existing !== value) {
        next.set(key, value);
        changed = true;
      }
    }
    if (!changed) return;
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router]);

  const range = React.useMemo(() => calendarQueryRange(date, view), [date, view]);
  const inclusiveTo = localDateKey(addDays(parseDateKey(range.to), -1));

  const appointments = useQuery(
    ['afspraken-calendar', range.from, range.to, status, serviceCode, locationId, employeeId],
    () => appointmentsService.calendar({
      from: range.from,
      to: range.to,
      status: status || undefined,
      service_code: serviceCode || undefined,
      location_id: locationId || undefined,
      assigned_to: employeeId || undefined,
    })
  );
  const stats = useQuery(['afspraken-stats'], () => appointmentsService.stats());
  const workOrders = useQuery(
    ['afspraken-work-orders', range.from, inclusiveTo, canViewWorkOrders],
    () => canViewWorkOrders ? workOrdersService.list({ due_from: range.from, due_to: inclusiveTo, per_page: 100 }) : Promise.resolve({ data: [] })
  );

  const rows = React.useMemo(() => appointments.data?.data ?? [], [appointments.data?.data]);
  const events = React.useMemo(() => rows.map((row) => appointmentToEvent(row, canManage)), [rows, canManage]);
  const sourceId = searchParams.get('appointment_id');
  const decision = selectedId === sourceId ? searchParams.get('decision') : null;
  React.useEffect(() => {
    if (sourceId) setSelectedId(sourceId);
  }, [sourceId]);
  const appointmentDetail = useQuery(['appointment-detail', selectedId], () => selectedId ? appointmentsService.get(selectedId) : Promise.resolve(null));
  const selected = appointmentDetail.data?.id === selectedId
    ? appointmentDetail.data
    : rows.find((row) => row.id === selectedId) ?? null;
  const workOrderRows = (workOrders.data?.data ?? []) as Array<Record<string, unknown>>;

  const confirm = useMutation(appointmentsService.confirm);
  const reject = useMutation(({ id, reason }: { id: string; reason: string }) => appointmentsService.reject(id, reason));
  const cancel = useMutation((id: string) =>
    appointmentsService.cancel(id, t('adminNew.appointments.cancelReason'))
  );
  const updateStatus = useMutation(
    ({ id, next }: { id: string; next: string }) =>
      appointmentsService.updateStatus(id, { status: next })
  );

  const pendingCount = Number(stats.data?.pending_review ?? rows.filter((row) =>
    ['pending_manual_review', 'requested'].includes(row.status)
  ).length);
  const todayCount = Number(stats.data?.today ?? rows.filter((row) =>
    row.appointment_date?.slice(0, 10) === localDateKey(new Date())
  ).length);

  const refresh = async () => {
    // A failed refresh must not revert a move already accepted by the server.
    await Promise.allSettled([appointments.refetch(), stats.refetch(), ...(selectedId ? [appointmentDetail.refetch()] : [])]);
  };

  const onConfirm = async (id: string, amounts: ApprovalAmounts) => {
    if (!canManage) return;
    try {
      await confirm.mutate(id, amounts);
      await refresh();
      push({ tone: 'success', title: t('adminNew.appointments.toasts.confirmed') });
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  const onRetryEmail = async (id: string, emailId: number, resend: boolean) => {
    try {
      await appointmentsService.retryEmail(id, emailId, resend);
      await refresh();
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  const onReject = async (id: string, reason: string) => {
    try {
      await reject.mutate({ id, reason });
      await refresh();
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  const onCancel = async (id: string) => {
    if (!canManage) return;
    try {
      await cancel.mutate(id);
      await refresh();
      setSelectedId(null);
      push({ tone: 'success', title: t('adminNew.appointments.toasts.cancelled') });
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  const onAdvance = async (id: string, nextStatus: string) => {
    if (!canWrite) return;
    try {
      await updateStatus.mutate({ id, next: nextStatus });
      await refresh();
      push({
        tone: 'success',
        title: t('adminNew.appointments.toasts.advanced', { status: nextStatus }) ||
          t('adminNew.appointments.toasts.completed'),
      });
    } catch (err) {
      push({ tone: 'error', title: t('adminNew.common.operationFailed'), message: getApiErrorMessage(err) });
    }
  };

  const onMove = async (change: SchedulerMove) => {
    if (!canManage) { change.revert(); return; }
    const startDate = localDateKey(change.start);
    const endDate = localDateKey(new Date(change.end.getTime() - 1));
    const duration = Math.round((change.end.getTime() - change.start.getTime()) / 60000);
    if (startDate !== endDate || duration < 15) {
      change.revert();
      push({ tone: 'error', title: t('adminNew.appointments.toasts.moveFailed') });
      return;
    }
    try {
      const conflicts = await appointmentsService.checkConflicts({
        date: startDate,
        start_time: formatLocalTime(change.start),
        duration_minutes: duration,
        ignore_appointment_id: change.id,
      });
      if (conflicts.has_conflicts) {
        change.revert();
        push({
          tone: 'error',
          title: t('adminNew.appointments.toasts.conflict'),
          message: conflictDetail(conflicts.conflicts ?? []),
        });
        return;
      }
      const plan = await appointmentsService.schedulePlan(change.id);
      const affected = [...plan.tasks, ...plan.work_orders];
      if (affected.length && !window.confirm(`Afspraak en gekoppeld werk verplaatsen naar ${startDate} ${formatLocalTime(change.start)}?\nDe onderlinge tijden en statussen blijven behouden.\n\n${affected.map(item => `${item.title} · ${item.status} · ${item.start ?? 'Geen tijd'} · ${item.employee ?? 'Niet toegewezen'}`).join('\n')}`)) {
        change.revert();
        return;
      }
      await appointmentsService.schedule(change.id, {
        date: startDate,
        start_time: formatLocalTime(change.start),
        duration_minutes: duration,
        notify_customer: true,
        linked_schedule_hash: plan.hash,
        staff_note: 'Verplaatst via afsprakenplanning.',
      });
      push({ tone: 'success', title: t('adminNew.appointments.toasts.moved') });
      await refresh();
    } catch (err) {
      change.revert();
      push({
        tone: 'error',
        title: t('adminNew.appointments.toasts.moveFailed'),
        message: getApiErrorMessage(err),
      });
    }
  };

  const openCreate = (selection?: SchedulerSelection) => {
    if (!canManage) return;
    setDraft(selection ?? {
      date,
      startTime: '09:00',
      endTime: '10:00',
      durationMinutes: 60,
    });
    updateUrl({ create: '1' });
  };

  const onViewDateChange = React.useCallback((next: { view: CalendarView; date: string }) => {
    updateUrl({ view: next.view, date: next.date });
  }, [updateUrl]);

  React.useEffect(() => {
    const currentView = searchParams.get('view');
    const currentDate = searchParams.get('date');
    if (currentView === view && currentDate === date) return;
    updateUrl({ view, date });
  }, [date, searchParams, updateUrl, view]);

  return (
    <>
      {embedded ? null : (
      <AdminPageHeader
        title={t('adminNew.appointments.title')}
        subtitle={t('adminNew.appointments.subtitle')}
        stats={[
          {
            label: t('adminNew.appointments.total', { count: rows.length }),
            value: rows.length,
            icon: CalendarClock,
            tone: 'marine',
            loading: appointments.loading && rows.length === 0,
          },
          {
            label: t('adminNew.appointments.statusPending'),
            value: pendingCount,
            icon: CheckCircle2,
            tone: pendingCount > 0 ? 'warning' : 'success',
            loading: stats.loading && stats.data == null,
          },
          {
            label: t('adminNew.appointments.today'),
            value: todayCount,
            icon: CircleCheck,
            tone: 'gold',
            loading: stats.loading && stats.data == null,
          },
        ]}
      />
      )}
      <AdminContent>
        <AdminSectionCard
          title={t('adminNew.appointments.title')}
          description={t('adminNew.appointments.listOverview')}
          icon={CalendarClock}
        >
          <AdminToolbar className="mb-4 border-0 bg-transparent p-0 shadow-none">
            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <label className="flex items-center gap-2 text-sm font-medium text-navy-700">
                <span className="sr-only">{<TranslatedText textKey={'adminNew.appointments.columns.date'} />}</span>
                <input
                  type="date"
                  className="input-base w-full sm:w-auto"
                  value={date}
                  onChange={(event) => {
                    if (event.target.value) updateUrl({ date: event.target.value });
                  }}
                />
              </label>
              <label className="sr-only" htmlFor="appointment-status-filter">
                {<TranslatedText textKey={'adminNew.appointments.columns.status'} />}
              </label>
              <SearchSelect
                id="appointment-status-filter"
                className="input-base w-full min-w-0 sm:w-auto sm:min-w-[180px]"
                value={status}
                onChange={(event) => updateUrl({ status: event.target.value || null })}
              >
                <option value="">{t('adminNew.appointments.allStatuses')}</option>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>{tEnum(t, 'appointmentStatuses', statusLabelKey(option))}</option>
                ))}
              </SearchSelect>
              {[
                { key: 'service_code', label: t('planning.fieldService'), value: serviceCode,
                  items: Array.from(new Map((catalog.data?.services ?? []).map((s) => [s.service_code || s.code, { id: s.service_code || s.code, name: s.name || s.code }])).values()) },
                { key: 'location_id', label: t('planning.fieldLocation'), value: locationId,
                  items: (options.data?.locations ?? []).map((l) => ({ id: l.id, name: l.code })) },
                { key: 'assigned_to', label: t('planning.fieldAssignee'), value: employeeId, items: options.data?.employees ?? [] },
              ].map((filter) => (
                <label key={filter.key} className="text-sm text-navy-700">
                  <span className="sr-only">{filter.label}</span>
                  <SearchSelect aria-label={filter.label} className="input-base w-full sm:w-48" value={filter.value}
                    onChange={(event) => updateUrl({ [filter.key]: event.target.value || null })}>
                    <option value="">{filter.label}</option>
                    {filter.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </SearchSelect>
                </label>
              ))}
            </div>
            {canManage && <Button
              variant="gold"
              className="w-full shrink-0 sm:ml-auto sm:w-auto"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => openCreate()}
            >
              {<TranslatedText textKey={'planning.createAppointment'} />}
            </Button>}
          </AdminToolbar>

          {appointments.error ? (
            <div className="mb-3">
              <ErrorState message={appointments.error} onRetry={() => void appointments.refetch()} />
            </div>
          ) : null}

          <div className="relative">
            {appointments.loading && rows.length === 0 ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/70">
                <LoadingState label={t('adminNew.appointments.loading')} />
              </div>
            ) : null}
            <AppointmentScheduler
              events={events}
              view={view}
              date={date}
              canManage={canManage}
              onViewDateChange={onViewDateChange}
              onMove={(change) => void onMove(change)}
              onSelect={openCreate}
              onEventClick={setSelectedId}
            />
          </div>
        </AdminSectionCard>

        {canViewWorkOrders && <AdminSectionCard
          title={t('adminNew.workOrders.overlay.title')}
          description={t('adminNew.workOrders.overlay.toggle')}
          icon={Wrench}
        >
          {workOrders.loading ? (
            <LoadingState label={t('adminNew.common.loading')} />
          ) : workOrders.error ? (
            <ErrorState message={workOrders.error} onRetry={() => void workOrders.refetch()} />
          ) : workOrderRows.filter((workOrder) => workOrder.due_date).length === 0 ? (
            <EmptyState
              title={t('adminNew.workOrders.overlay.emptyTitle')}
              message={t('adminNew.workOrders.overlay.emptyMessage')}
            />
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {workOrderRows
                .filter((workOrder) => workOrder.due_date)
                .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
                .map((workOrder) => (
                  <li key={String(workOrder.id)}>
                    <Link
                      href={`/${locale}/admin/werkorders/${workOrder.id}`}
                      className={`flex h-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm transition hover:brightness-95 ${workOrderPriorityStyle(workOrder.priority)}`}
                    >
                      <span className="min-w-0 truncate font-medium">
                        #{String(workOrder.number ?? workOrder.id)} ·{' '}
                        {String(
                          workOrder.boat_name ??
                            (workOrder.boat as { name?: string } | undefined)?.name ??
                            workOrder.type ??
                            '—'
                        )}
                      </span>
                      <span className="shrink-0 text-xs font-semibold">
                        {formatDate(String(workOrder.due_date), dateLocale)}
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          )}
        </AdminSectionCard>}
      </AdminContent>

      <AppointmentCreateModal
        open={createOpen && canManage}
        defaultDate={draft?.date || date}
        defaultStart={draft?.startTime || '09:00'}
        defaultDuration={draft?.durationMinutes || 60}
        onClose={() => updateUrl({ create: null })}
        onCreated={refresh}
      />

      <AppointmentDetailModal
        appointment={selected}
        decision={decision}
        deciding={confirm.loading || reject.loading}
        onReject={onReject}
        onRetryEmail={onRetryEmail}
        onServicesSaved={refresh}
        dateLocale={dateLocale}
        onClose={() => {
          setSelectedId(null);
          if (selectedId === sourceId) updateUrl({ appointment_id: null, decision: null });
        }}
        onConfirm={onConfirm}
        onAdvance={onAdvance}
        onCancel={setCancelTarget}
      />

      <AdminConfirmModal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={async () => {
          if (!cancelTarget) return;
          await onCancel(cancelTarget);
          setCancelTarget(null);
        }}
        title={t('adminNew.appointments.cancel')}
        message={t('adminNew.appointments.confirmCancel')}
        confirmLabel={t('adminNew.appointments.cancel')}
        cancelLabel={t('adminNew.common.cancel')}
        variant="danger"
        icon={XCircle}
        loading={cancel.loading}
      />
    </>
  );
}

type ApprovalAmounts = { approved_quote_net_cents?: number; initial_payment_cents?: number };

function euroInputCents(input: string): number | undefined {
  const value = input.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) return undefined;
  const cents = Math.round(Number(value) * 100);
  return cents >= 1 && cents <= 100000000 ? cents : undefined;
}

function AppointmentDetailModal({
  appointment,
  decision,
  deciding,
  onReject,
  onRetryEmail,
  onServicesSaved,
  dateLocale,
  onClose,
  onConfirm,
  onAdvance,
  onCancel,
}: {
  appointment: Appointment | null;
  decision: string | null;
  deciding: boolean;
  onReject: (id: string, reason: string) => void;
  onRetryEmail: (id: string, emailId: number, resend: boolean) => void;
  onServicesSaved: () => Promise<void>;
  dateLocale: string;
  onClose: () => void;
  onConfirm: (id: string, amounts: ApprovalAmounts) => void;
  onAdvance: (id: string, next: string) => void;
  onCancel: (id: string) => void;
}) {
  const { t } = useIntl();
  const { can } = usePermission();
  const { user } = useAuth();
  const [reason, setReason] = React.useState('');
  const [quote, setQuote] = React.useState('');
  const [deposit, setDeposit] = React.useState('');
  React.useEffect(() => {
    setReason('');
    setQuote('');
    setDeposit('');
  }, [appointment?.id]);
  const amounts: ApprovalAmounts = {
    approved_quote_net_cents: euroInputCents(quote),
    initial_payment_cents: euroInputCents(deposit),
  };
  const invalidAmounts = (appointment?.requires_approved_quote && !amounts.approved_quote_net_cents)
    || (!!deposit && !amounts.initial_payment_cents);
  const isSuperAdmin = user?.role === 'super_admin';
  const isPending = appointment ? ['pending_manual_review', 'requested'].includes(appointment.status) : false;
  const nextStep = appointment?.next_status ?? null;
  const canCancel = appointment && !(isPending && appointment.public_request)
    && !['completed', 'cancelled', 'no_show', 'rejected'].includes(appointment.status);

  return (
    <Modal open={!!appointment} onClose={onClose} size="md" className="p-6">
      {appointment ? (
        <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-xl text-navy-900">{appointment.boat?.name ?? '—'}</h3>
              <p className="mt-1 text-sm text-navy-500">{appointment.customer?.name ?? '—'}</p>
            </div>
            <Badge tone={appointmentStatusTone(appointment.status)}>
              {appointment.status_label ?? tEnum(t, 'appointmentStatuses', statusLabelKey(appointment.status))}
            </Badge>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-navy-400">{<TranslatedText textKey={'adminNew.appointments.columns.date'} />}</dt>
              <dd className="font-medium text-navy-900">
                {formatDate(appointment.appointment_date?.slice(0, 10), dateLocale)}
              </dd>
            </div>
            <div>
              <dt className="text-navy-400">{<TranslatedText textKey={'adminNew.appointments.columns.time'} />}</dt>
              <dd className="font-medium text-navy-900">
                {(appointment.start_time ?? '').slice(0, 5)}–{(appointment.end_time ?? '').slice(0, 5)}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-navy-400">{<TranslatedText textKey={'adminNew.appointments.columns.services'} />}</dt>
              <dd className="font-medium text-navy-900">{appointment.service_codes?.join(', ') || '—'}</dd>
            </div>
            {appointment.assigned_to?.name ? (
              <div className="col-span-2">
                <dt className="text-navy-400">{<TranslatedText textKey={'planning.fieldAssignee'} />}</dt>
                <dd className="font-medium text-navy-900">{appointment.assigned_to.name}</dd>
              </div>
            ) : null}
          </dl>
          {isPending && can('planning.manage') && !appointment.price_snapshot?.quotation_id && <AppointmentServiceEditor key={appointment.id} id={appointment.id} date={appointment.appointment_date.slice(0, 10)} selected={appointment.service_codes ?? []} saved={() => { void onServicesSaved(); onClose(); }} />}
          {appointment.photo_ids?.filter((photo): photo is string => typeof photo === 'string' && /^https?:\/\//i.test(photo)).map((photo, index) => (
            <a key={photo} className="mt-2 block text-sm underline" href={photo} target="_blank" rel="noreferrer"><TranslatedText textKey="siteCopy.77dd28617b3c573b" fallbackText={"Foto"} />{' '}{index + 1}</a>
          ))}
          {appointment.payment_status && (
            <section className="mt-5 space-y-1 text-sm">
              <h4 className="font-semibold"><TranslatedText textKey="crane.paymentDetails" /></h4>
              <p><TranslatedText textKey="crane.paymentStatus" vars={{ status: tEnum(t, 'crane.payment', appointment.payment_status) }} /></p>
              {appointment.payment_mode && <p><TranslatedText textKey="crane.paymentRequirement" vars={{ mode: tEnum(t, 'crane.mode', appointment.payment_mode) }} /></p>}
              {appointment.invoice && (
                <p><TranslatedText textKey="crane.invoiceTotal" vars={{ amount: formatCurrency(appointment.invoice.total_amount / 100, dateLocale, appointment.invoice.currency) }} /></p>
              )}
              {appointment.initial_payment_cents ? (
                <p><TranslatedText textKey="crane.depositAmount" vars={{ amount: formatCurrency(appointment.initial_payment_cents / 100, dateLocale, appointment.invoice?.currency) }} /></p>
              ) : null}
              {appointment.invoice?.payments?.map((payment) => (
                <p key={payment.id} className="break-all">
                  {tEnum(t, 'crane.payment', payment.status)} · {formatCurrency(payment.amount / 100, dateLocale, payment.currency)}
                  {payment.provider_payment_id ? ` · ${payment.provider_payment_id}` : ''}
                  {payment.refunded_cents > 0 ? ` · ${t('crane.refundedAmount', { amount: formatCurrency(payment.refunded_cents / 100, dateLocale, payment.currency) })}` : ''}
                </p>
              ))}
            </section>
          )}
          {!!appointment.notification_deliveries?.length && (
            <section className="mt-5 space-y-1 text-sm">
              <h4 className="font-semibold"><TranslatedText textKey="crane.notifications" /></h4>
              {appointment.notification_deliveries.map((delivery) => {
                const resend = ['accepted', 'delivered'].includes(delivery.status);
                return (
                  <p key={delivery.id} className="break-words">
                    {tEnum(t, 'crane.mailType', delivery.type.replace(/^(reminder_\d+)_.*$/, '$1'), { defaultValue: delivery.type })} · {delivery.recipient}
                    {' · '}{tEnum(t, 'crane.delivery', delivery.status)}
                    {delivery.sent_at ? ` · ${formatDateTime(delivery.sent_at, dateLocale)}` : ''}
                    {isSuperAdmin && (resend || delivery.status === 'failed') && (
                      <Button size="sm" variant="ghost" onClick={() => {
                        if (!resend || window.confirm(t('crane.confirmResend', { recipient: delivery.recipient }))) {
                          onRetryEmail(appointment.id, delivery.id, resend);
                        }
                      }}><TranslatedText textKey={resend ? 'crane.resend' : 'crane.retry'} /></Button>
                    )}
                  </p>
                );
              })}
            </section>
          )}
          {!!appointment.audit_history?.length && (
            <details className="mt-5 text-sm">
              <summary className="cursor-pointer font-semibold"><TranslatedText textKey="crane.auditHistory" /></summary>
              <ul className="mt-2 space-y-1">
                {appointment.audit_history.map((event) => (
                  <li key={event.id}>{formatDateTime(event.created_at, dateLocale)} · {event.action} · {event.actor_type}</li>
                ))}
              </ul>
            </details>
          )}
          {isPending && isSuperAdmin && appointment.public_request && decision !== 'reject' && (
            <div className="mt-4 space-y-3 text-sm">
              {appointment.requires_approved_quote && (
                <label className="block"><TranslatedText textKey="crane.approvedQuote" />
                  <input className="mt-1 block w-full rounded border p-2" inputMode="decimal" value={quote} onChange={(event) => setQuote(event.target.value)} />
                </label>
              )}
              {appointment.payment_mode && appointment.payment_mode !== 'none' && (
                <label className="block"><TranslatedText textKey="crane.initialPayment" />
                  <input className="mt-1 block w-full rounded border p-2" inputMode="decimal" value={deposit} onChange={(event) => setDeposit(event.target.value)} />
                </label>
              )}
            </div>
          )}
          {isPending && isSuperAdmin && decision !== 'approve' ? (
            <label className="mt-4 block text-sm"><TranslatedText textKey="siteCopy.2f6b9c42e1790868" fallbackText={"Reden voor afwijzing (optioneel)"} /><input className="mt-1 block w-full rounded border p-2" value={reason} maxLength={255} onChange={(event) => setReason(event.target.value)} />
            </label>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            {isPending && decision !== 'reject' && can('planning.manage') && (!appointment.public_request || isSuperAdmin) ? (
              <Button size="sm" variant="secondary" leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />} disabled={deciding || invalidAmounts} onClick={() => onConfirm(appointment.id, amounts)}>
                {<TranslatedText textKey={'adminNew.appointments.confirm'} />}
              </Button>
            ) : nextStep && !isPending && can('planning.write') ? (
              <Button size="sm" variant="secondary" leftIcon={<CircleCheck className="h-3.5 w-3.5" />} onClick={() => onAdvance(appointment.id, nextStep)}>
                {nextStep.replace(/_/g, ' ')}
              </Button>
            ) : null}
            {isPending && isSuperAdmin && decision !== 'approve' ? (
              <Button size="sm" variant="ghost" disabled={deciding} onClick={() => onReject(appointment.id, reason)}><TranslatedText textKey="siteCopy.32467f9c4e7727b6" fallbackText={"NEE — Afwijzen"} /></Button>
            ) : null}
            {canCancel && !decision && can('planning.manage') ? (
              <Button size="sm" variant="ghost" leftIcon={<XCircle className="h-3.5 w-3.5" />} onClick={() => onCancel(appointment.id)}>
                {<TranslatedText textKey={'adminNew.appointments.cancel'} />}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
    </Modal>
  );
}
