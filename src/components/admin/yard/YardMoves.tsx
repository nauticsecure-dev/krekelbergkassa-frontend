'use client';
import { useIntl } from '@/i18n/IntlProvider';
import { TranslatedText } from '@/components/cms/TranslatedText';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { usePermission } from '@/lib/permissions';
import { useAuth } from '@/lib/auth-context';
import { listOfflineChanges, queueYardChange, syncYardChanges } from '@/lib/offline-sync';
import { YardQuickPhoto } from './YardQuickPhoto';
import { control, yardEndpoint, type Page } from './YardHistory';

type Position = { x: number; y: number; rotation: number; scale: number; location_code?: string | null };
type Move = {
  id: string; entity_id: string; title: string; description: string | null; due_at: string;
  assigned_to: string | null; is_assignee: boolean; can_execute?: boolean; photo_url: string | null; boat_name: string;
  length_cm: number | null; width_cm: number | null; placement_version: number;
  metadata: { state: string; equipment?: string; reason?: string; blocked_reason?: string; from: Position; to: Position; final?: Position };
};
type Operation = 'accept' | 'start' | 'block' | 'complete';

const labels: Record<string, string> = {
  planned: 'Gepland', assigned: 'Toegewezen', accepted: 'Geaccepteerd',
  in_progress: 'Bezig', blocked: 'Geblokkeerd', done: 'Gereed', cancelled: 'Geannuleerd',
};

function PositionComparison({ move }: { move: Move }) {
  const { t: adminText } = useIntl();
  const [view, setView] = useState('Beide');
  const from = move.metadata.from;
  const to = move.metadata.final ?? move.metadata.to;
  const length = (move.length_cm || 700) / 100;
  const width = (move.width_cm || 250) / 100;
  const margin = length * Math.max(from.scale, to.scale) + 2;
  const describe = (p: Position) => [p.location_code, `${p.x.toFixed(1)} / ${p.y.toFixed(1)} m`, `${p.rotation}°`].filter(Boolean).join(' · ');
  return <figure className="space-y-1">
    <div className="flex flex-wrap gap-1" aria-label={adminText('adminCopy.8e455d490a6d0a9c')} role="group">
      {['Voor', 'Na', 'Beide'].map((mode) => <button key={mode} type="button" aria-pressed={view === mode}
        className={`${control} ${view === mode ? '!bg-blue-800' : ''}`} onClick={() => setView(mode)}>{mode}</button>)}
    </div>
    <svg className="h-28 w-full rounded bg-slate-950" role="img" aria-label={adminText('adminCopy.e1336e0a20004a5b')}
      viewBox={`${Math.min(from.x, to.x) - margin} ${Math.min(from.y, to.y) - margin} ${Math.abs(from.x - to.x) + margin * 2} ${Math.abs(from.y - to.y) + margin * 2}`}>
      {view === 'Beide' && <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#facc15" strokeWidth=".35" strokeDasharray=".8 .5" />}
      {[from, to].map((p, index) => (view === 'Beide' || view === (index ? 'Na' : 'Voor')) && <ellipse key={index} transform={`translate(${p.x} ${p.y}) rotate(${p.rotation}) scale(${p.scale})`}
        rx={length / 2} ry={width / 2} fill={index ? '#854d0e' : '#1d4ed8'}
        stroke={index ? '#facc15' : '#bfdbfe'} strokeWidth=".35" strokeDasharray={index && !move.metadata.final ? '.7 .4' : undefined} />)}
    </svg>
    <figcaption className="grid grid-cols-2 gap-2 text-xs">
      <span><TranslatedText textKey="siteCopy.4ab6e7c8492c6a4a" fallbackText={"Voor ·"} />{' '}{describe(from)}</span><span>{move.metadata.final ? adminText('adminCopy.3ef2b528c871c2e8') : adminText('adminCopy.2ee5238f6347910b')} · {describe(to)}</span>
    </figcaption>
  </figure>;
}

export function YardMoves({ mine, taskId, refreshRevision, onChange }: { mine: boolean; taskId?: string; refreshRevision: number; onChange: () => void }) {
  const { t: adminText } = useIntl();
  const { can } = usePermission();
  const { user } = useAuth();
  const owner = useRef(user?.id);
  owner.current = user?.id;
  const canSeePlanning = can('planning.view');
  const canSeeFinance = can('invoice.view');
  const [filters, setFilters] = useState({ from: '', to: '', state: '', priority: '', group_id: '', service_code: '', payment_state: '' });
  const [page, setPage] = useState(1);
  const [moves, setMoves] = useState<Page<Move>>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<Move>();
  const [action, setAction] = useState<{ move: Move; operation: Operation }>();
  const [offlineMessage, setOfflineMessage] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const ownerId = user.id;
    const sync = async () => {
      if (!navigator.onLine) return;
      try {
        await syncYardChanges(ownerId, () => active && owner.current === ownerId);
        const remaining = (await listOfflineChanges()).filter(item => item.ownerId === ownerId && item.id.startsWith('yard:'));
        if (!active) return;
        setOfflineMessage(remaining.some(item => item.status === 'failed')
          ? 'Een offline actie is geweigerd of gewijzigd. Bekijk de actie in Synchronisatie en controleer de actuele opdracht.'
          : remaining.length ? 'Offline acties wachten op synchronisatie.' : '');
        setRevision(value => value + 1);
        onChange();
      } catch { if (active) setOfflineMessage('Synchronisatie is nog niet gelukt. De actie blijft lokaal bewaard.'); }
    };
    void sync();
    window.addEventListener('online', sync);
    return () => { active = false; window.removeEventListener('online', sync); };
    // Refresh callbacks may change on render; only account changes restart synchronization.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    let loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const result = await api<Page<Move>>(`${yardEndpoint}/moves`, { query: { ...filters, mine: mine ? 1 : 0, page, task_id: taskId } });
        if (active) setMoves(result);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err));
      } finally {
        loading = false;
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [mine, page, revision, taskId, refreshRevision, filters]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setFilters({ from: String(form.get('from') ?? ''), to: String(form.get('to') ?? ''), state: String(form.get('state') ?? ''),
      priority: String(form.get('priority') ?? ''), group_id: String(form.get('group_id') ?? ''),
      service_code: String(form.get('service_code') ?? ''), payment_state: String(form.get('payment_state') ?? '') });
    setPage(1);
    setAction(undefined);
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    const { move, operation } = action;
    const fields = new FormData(event.currentTarget);
    const complete = operation === 'complete';
    setBusy(true);
    setError('');
    const endpoint = `${yardEndpoint}/moves/${move.entity_id}`;
    const payload = {
          task_id: move.id, version: move.placement_version, operation,
          reason: fields.get('reason'), notes: fields.get('notes'),
          confirmed: complete ? fields.get('confirmed') === 'on' : undefined,
          position: complete ? {
            ...move.metadata.to, x: Number(fields.get('x')), y: Number(fields.get('y')),
            rotation: Number(fields.get('rotation')), location_code: fields.get('location_code') || null,
          } : undefined,
        };
    try {
      if (!navigator.onLine && user?.id) {
        await queueYardChange(user.id, endpoint, payload);
        setOfflineMessage('Actie lokaal bewaard. De opdracht is pas afgerond na succesvolle synchronisatie.');
      } else {
        await api(endpoint, { method: 'PATCH', body: payload, queueWhenOffline: false });
      }
      setAction(undefined);
      setRevision((value) => value + 1);
      onChange();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return <section className="relative space-y-3 rounded-xl border border-slate-700 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">{mine ? adminText('adminCopy.6b74c749cfb3a94d') : adminText('adminCopy.ffba888d3bf36b03')}</h2>
      <button className={control} onClick={() => { setAction(undefined); setError(''); setRevision((value) => value + 1); }}><TranslatedText textKey="siteCopy.d5b1379caf95e894" fallbackText={"Opdrachten vernieuwen"} /></button>
    </div>
    {!taskId && <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-2">
      <label className="grid"><TranslatedText textKey="siteCopy.2f8126eb84c8af9e" fallbackText={"Van"} /><input name="from" type="date" className={control} /></label>
      <label className="grid"><TranslatedText textKey="siteCopy.3bfc1b68faf24a53" fallbackText={"Tot en met"} /><input name="to" type="date" className={control} /></label>
      <label className="grid"><TranslatedText textKey="siteCopy.1a332859a2edf366" fallbackText={"Status"} /><select name="state" className={control}><option value=""><TranslatedText textKey="siteCopy.85a40f20c2e9bba8" fallbackText={"Alle"} inline={false} /></option>
        {Object.entries(labels).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
      <label className="grid"><TranslatedText textKey="siteCopy.9cb598dff8ced7b8" fallbackText={"Prioriteit"} /><select name="priority" className={control}><option value=""><TranslatedText textKey="siteCopy.85a40f20c2e9bba8" fallbackText={"Alle"} inline={false} /></option>
        {Object.entries({ low: 'Laag', normal: 'Normaal', high: 'Hoog', urgent: 'Dringend' }).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
      <label className="grid"><TranslatedText textKey="siteCopy.d743efeb613a0ac9" fallbackText={"Groep-ID"} /><input name="group_id" className={control} /></label>
      {canSeePlanning && <label className="grid"><TranslatedText textKey="siteCopy.52b3f51521c99a65" fallbackText={"Dienstcode"} /><input name="service_code" className={control} maxLength={100} /></label>}
      {canSeeFinance && <label className="grid"><TranslatedText textKey="siteCopy.9525e8bd947a0b64" fallbackText={"Afspraakbetaling"} /><select name="payment_state" className={control}><option value=""><TranslatedText textKey="siteCopy.85a40f20c2e9bba8" fallbackText={"Alle"} inline={false} /></option>
        {Object.entries({ not_invoiced: 'Geen factuur', open: 'Open', partial: 'Deels betaald', overdue: 'Te laat', paid: 'Betaald', outstanding: 'Openstaand' })
          .map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>}
      <button className={control}><TranslatedText textKey="siteCopy.729c7f700389d094" fallbackText={"Filteren"} /></button>
    </form>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {offlineMessage && <p role="status">{offlineMessage}</p>}
    {action && moves && !moves.data.some(move => move.id === action.move.id) && <p role="status" className="text-amber-200">
      <TranslatedText textKey="siteCopy.a334af84d21633ed" fallbackText={"Deze opdracht staat niet meer in je lijst. Controleer de huidige toewijzing."} /></p>}
    {!moves && !error && <p role="status"><TranslatedText textKey="siteCopy.4739949e6e80ff9a" fallbackText={"Opdrachten laden…"} /></p>}
    {moves?.total === 0 && <p><TranslatedText textKey="siteCopy.776336e2116ee5ef" fallbackText={"Geen verplaatsingen gevonden."} /></p>}
    <div className="grid gap-3 md:grid-cols-2">
      {moves?.data.map((move) => {
        const state = move.metadata.state;
        const staleAction = action?.move.id === move.id && action.move.placement_version !== move.placement_version;
        const actions: [Operation, string][] = [];
        if (state === 'assigned') actions.push(['accept', 'Accepteren']);
        if (['accepted', 'blocked'].includes(state)) actions.push(['start', 'Starten']);
        if (['accepted', 'in_progress'].includes(state)) actions.push(['block', 'Probleem melden']);
        if (state === 'in_progress') actions.push(['complete', 'Voltooien']);
        return <article key={move.id} className="space-y-3 rounded-lg border border-slate-700 bg-slate-900 p-3">
          <header className="flex gap-3">
            {move.photo_url && <img className="h-14 w-20 rounded object-cover" src={move.photo_url} alt={move.boat_name} />}
            <div><h3 className="font-medium">{move.title}</h3>
              <p className="text-sm text-slate-300">{labels[state] ?? state} · {move.assigned_to ?? adminText('adminCopy.3720a5726ac3ffb2')}</p>
              <time className="text-sm text-amber-200" dateTime={move.due_at}>
                {new Date(move.due_at).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam', dateStyle: 'medium', timeStyle: 'short' })}
              </time>
            </div>
          </header>
          <PositionComparison move={move} />
          {move.metadata.equipment && <p className="text-sm"><TranslatedText textKey="siteCopy.c1be23d5b2b09c4d" fallbackText={"Materieel ·"} />{' '}{move.metadata.equipment}</p>}
          {move.metadata.reason && <p className="text-sm">{move.metadata.reason}</p>}
          {move.description && <p className="whitespace-pre-line text-sm">{move.description}</p>}
          {state === 'blocked' && <p className="text-sm text-amber-200">{move.metadata.blocked_reason}</p>}
          {(move.can_execute ?? move.is_assignee) && <div className="flex flex-wrap gap-2">
            {state !== 'cancelled' && <button className={`${control} min-h-11`} onClick={() => setPhoto(move)}><TranslatedText textKey="siteCopy.9acd0798360586d8" fallbackText={"Foto toevoegen"} /></button>}
            {actions.map(([operation, label]) => <button key={operation} type="button" className={`${control} min-h-11`} disabled={busy}
              onClick={() => setAction({ move, operation })}>{label}</button>)}
          </div>}
          {staleAction && <p role="status" className="text-amber-200"><TranslatedText textKey="siteCopy.bd729893f65a8a3b" fallbackText={"De werfopdracht is gewijzigd. Controleer de actuele instructies en open de actie opnieuw."} /></p>}
          {(move.can_execute ?? move.is_assignee) && !staleAction && action?.move.id === move.id && <form key={action.operation} className="grid gap-2 border-t border-slate-700 pt-3" onSubmit={submit}>
            {action.operation === 'block' && <label className="grid gap-1"><TranslatedText textKey="siteCopy.705a1b36a73dd736" fallbackText={"Reden"} /><textarea className={control} name="reason" maxLength={500} required /></label>}
            {action.operation === 'complete' && <>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid min-w-0 gap-1"><TranslatedText textKey="siteCopy.b26819e5e28a5245" fallbackText={"X (m)"} /><input className={`${control} min-w-0 w-full`} name="x" type="number" step="any" defaultValue={move.metadata.to.x} required /></label>
                <label className="grid min-w-0 gap-1"><TranslatedText textKey="siteCopy.3d5f225ed7b0bca4" fallbackText={"Y (m)"} /><input className={`${control} min-w-0 w-full`} name="y" type="number" step="any" defaultValue={move.metadata.to.y} required /></label>
                <label className="grid min-w-0 gap-1"><TranslatedText textKey="siteCopy.d02b0a58132db682" fallbackText={"Rotatie"} /><input className={`${control} min-w-0 w-full`} name="rotation" type="number" step="any" min={0} max={360} defaultValue={move.metadata.to.rotation} required /></label>
                <label className="grid min-w-0 gap-1"><TranslatedText textKey="siteCopy.1c27d26d9899930e" fallbackText={"Locatiecode"} /><input className={`${control} min-w-0 w-full`} name="location_code" defaultValue={move.metadata.to.location_code ?? ''} /></label>
              </div>
              <label className="grid gap-1"><TranslatedText textKey="siteCopy.3bf10c0c8429e5dc" fallbackText={"Notities"} /><textarea className={control} name="notes" maxLength={2000} /></label>
              <label className="flex items-center gap-2"><input type="checkbox" name="confirmed" required />{' '}<TranslatedText textKey="siteCopy.58b8af9c29e9079f" fallbackText={"De boot staat fysiek op deze locatie."} /></label>
            </>}
            <div className="flex gap-2">
              <button className={`${control} min-h-11 !bg-blue-800`} disabled={busy}><TranslatedText textKey="siteCopy.aa9facdc0d1ed7ca" fallbackText={"Bevestigen"} /></button>
              <button type="button" className={control} disabled={busy} onClick={() => setAction(undefined)}><TranslatedText textKey="siteCopy.0377b4a45c52deea" fallbackText={"Annuleren"} /></button>
            </div>
          </form>}
        </article>;
      })}
    </div>
    {photo && <YardQuickPhoto boat={{ id: photo.entity_id, name: photo.boat_name }} taskId={photo.id} onClose={() => setPhoto(undefined)} />}
    {moves && moves.last_page > 1 && <div className="flex items-center gap-2">
      <button className={control} disabled={page <= 1 || busy} onClick={() => { setAction(undefined); setPage(page - 1); }}><TranslatedText textKey="siteCopy.7c45ecfadb9bd8f2" fallbackText={"Vorige"} /></button>
      <span>{page} / {moves.last_page}</span>
      <button className={control} disabled={page >= moves.last_page || busy} onClick={() => { setAction(undefined); setPage(page + 1); }}><TranslatedText textKey="siteCopy.084be3022b972ee9" fallbackText={"Volgende"} /></button>
    </div>}
  </section>;
}
