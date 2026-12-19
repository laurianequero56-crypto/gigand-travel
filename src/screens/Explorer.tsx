import { useRef, useState } from 'react';
import {
  db, save, remove, uid, now, patchSettings, EXPENSE_LABELS, INSPI_LABELS, STATUS_LABELS,
  type Trip, type Stop, type Activity, type Flight, type Stay, type Expense, type CheckItem, type Inspiration, type ExpenseCat, type Status
} from '../db';
import { useProfiles, useSettings, useTripData, useTrips, type TripData } from '../data';
import { saveExpense, toTripCurrency, rateMissing, LEAVE_CAT } from '../forms';
import { activityFields, checkFields, CHECK_CATS, expenseDefaults, expenseFields, flightFields, inspiFields, stayFields, stopFields, tripFields } from '../forms';
import { Card, Empty, FormSheet, Icon, StatusPill, fmtDate, fmtRange, fmtTime, money, safeUrl, type FieldDef } from '../ui';
import { daysBetween } from '../prayer';
import { compressPhoto } from '../media';
import Places from './Places';
import Docs from './Docs';
import { Thumb } from './Souvenirs';

type Sheet = { title: string; fields: FieldDef[]; initial: Record<string, unknown>; onSave: (v: Record<string, unknown>) => Promise<void>; onDelete?: () => Promise<void> } | null;

export default function Explorer() {
  const trips = useTrips();
  const settings = useSettings();
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [showArchived, setShowArchived] = useState(false);

  if (openId) return <TripDetail tripId={openId} onBack={() => setOpenId(null)} />;

  const active = trips.filter((t) => !t.archived);
  const archived = trips.filter((t) => t.archived);
  const newTrip = () => setSheet({
    title: 'Nouveau voyage', fields: tripFields, initial: { travelers: 2, currency: 'EUR' },
    onSave: async (v) => {
      const id = uid();
      await save(db.trips, { ...(v as unknown as Trip), id, archived: false, closed: false, travelers: Number(v.travelers) || 2, budgetPlanned: Number(v.budgetPlanned) || 0, currency: String(v.currency || 'EUR').toUpperCase() });
      await patchSettings({ currentTripId: id });
      setSheet(null); setOpenId(id);
    }
  });

  return (
    <div className="page">
      <div className="row-between end">
        <div><p className="eyebrow">Nos voyages</p><h1 className="display">Explorer</h1></div>
        <button className="btn btn-primary" onClick={newTrip}>+ Nouveau voyage</button>
      </div>
      <div className="stack">
        {active.length === 0 && <Card><Empty>Aucun voyage. Créez-en un, ou importez un fichier depuis Mon profil.</Empty></Card>}
        {active.map((t) => <TripCard key={t.id} trip={t} current={t.id === settings?.currentTripId} onOpen={() => setOpenId(t.id)} />)}
        <button className="btn-text" onClick={() => setShowArchived((s) => !s)}>Voyages archivés ({archived.length}) {showArchived ? '▲' : '▼'}</button>
        {showArchived && archived.map((t) => <TripCard key={t.id} trip={t} onOpen={() => setOpenId(t.id)} />)}
      </div>
      {sheet && <FormSheet {...sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

function TripCard({ trip, current, onOpen }: { trip: Trip; current?: boolean; onOpen: () => void }) {
  return (
    <button className="trip-card" onClick={onOpen}>
      <div className="trip-card-head">
        <span className="eyebrow light">{trip.archived ? 'Archivé' : current ? 'Voyage sélectionné' : 'Voyage'}</span>
        <span className="display-sm light">{trip.name}</span>
        <span className="small light">{fmtRange(trip.startDate, trip.endDate)} · {trip.travelers} voyageurs</span>
      </div>
      <div className="trip-card-foot small">{trip.countries || 'Pays à préciser'} <span>Ouvrir →</span></div>
    </button>
  );
}

const SECTIONS = ['Vue d’ensemble', 'Itinéraire & calendrier', 'Vols', 'Hébergements', 'Réservations', 'Budget', 'Checklist', 'Cadeaux', 'Inspirations', 'Lieux halal & mosquées', 'Documents'] as const;
type Section = typeof SECTIONS[number];

function TripDetail({ tripId, onBack }: { tripId: string; onBack: () => void }) {
  const data = useTripData(tripId);
  const settings = useSettings();
  const [sec, setSec] = useState<Section>('Vue d’ensemble');
  const [sheet, setSheet] = useState<Sheet>(null);
  if (data === undefined) return null;
  if (!data) return <div className="page"><button className="btn-text" onClick={onBack}>← Retour</button><Empty>Ce voyage n’existe plus.</Empty></div>;
  const { trip } = data;
  const open = (s: NonNullable<Sheet>) => setSheet({ ...s, onSave: async (v) => { await s.onSave(v); setSheet(null); }, onDelete: s.onDelete && (async () => { await s.onDelete!(); setSheet(null); }) });

  return (
    <div className="page">
      <button className="btn-text back" onClick={onBack}><Icon name="back" size={18} /> Nos voyages</button>
      <h1 className="display">{trip.name}</h1>
      <p className="small">{fmtRange(trip.startDate, trip.endDate)}{trip.id === settings?.currentTripId ? ' · voyage sélectionné' : ''}</p>
      <div className="chips" role="tablist">
        {SECTIONS.map((s) => <button key={s} role="tab" aria-selected={sec === s} className={sec === s ? 'chip on' : 'chip'} onClick={() => setSec(s)}>{s}</button>)}
      </div>
      <div className="stack">
        {sec === 'Vue d’ensemble' && <Overview data={data} open={open} isCurrent={trip.id === settings?.currentTripId} onBack={onBack} />}
        {sec === 'Itinéraire & calendrier' && <Itinerary data={data} open={open} />}
        {sec === 'Vols' && <Flights data={data} open={open} />}
        {sec === 'Hébergements' && <Stays data={data} open={open} />}
        {sec === 'Réservations' && <Bookings data={data} />}
        {sec === 'Budget' && <Budget data={data} open={open} />}
        {sec === 'Checklist' && <Checklist data={data} open={open} />}
        {sec === 'Inspirations' && <Inspirations data={data} open={open} />}
        {sec === 'Cadeaux' && <Gifts data={data} open={open} />}
        {sec === 'Lieux halal & mosquées' && <Places data={data} />}
        {sec === 'Documents' && <Docs data={data} />}
      </div>
      {sheet && <FormSheet {...sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

type Open = (s: NonNullable<Sheet>) => void;

function Overview({ data, open, isCurrent, onBack }: { data: TripData; open: Open; isCurrent: boolean; onBack: () => void }) {
  const { trip, stops } = data;
  const editTrip = () => open({
    title: 'Modifier le voyage', fields: tripFields, initial: { ...trip },
    onSave: async (v) => { await save(db.trips, { ...trip, ...(v as Partial<Trip>), travelers: Number(v.travelers) || 2, budgetPlanned: Number(v.budgetPlanned) || 0, currency: String(v.currency || 'EUR').toUpperCase() }); },
    onDelete: async () => { await remove(db.trips, trip.id); onBack(); }
  });
  const editStop = (s?: Stop) => open({
    title: s ? 'Modifier l’étape' : 'Nouvelle étape', fields: stopFields,
    initial: s ? { ...s } : { start: trip.startDate, end: trip.endDate, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    onSave: async (v) => { await save(db.stops, { ...(s ?? {}), ...(v as unknown as Stop), id: s?.id ?? uid(), tripId: trip.id }); },
    onDelete: s ? async () => remove(db.stops, s.id) : undefined
  });
  const duplicate = async () => {
    if (!confirm('Dupliquer ce voyage ? Les étapes, le programme et la checklist seront copiés (sans réservations ni dépenses).')) return;
    const id = uid();
    await save(db.trips, { ...trip, id, name: trip.name + ' (copie)', archived: false, closed: false, prayerGoal: undefined });
    for (const s of stops) await save(db.stops, { ...s, id: uid(), tripId: id });
    for (const a of data.activities) await save(db.activities, { ...a, id: uid(), tripId: id, status: 'a_organiser' as Status });
    for (const c of data.checklist) await save(db.checklist, { ...c, id: uid(), tripId: id, done: false });
    alert('Voyage dupliqué. Pensez à modifier ses dates.');
  };
  const archive = async () => { await save(db.trips, { ...trip, archived: !trip.archived }); };
  const days = daysBetween(trip.startDate, trip.endDate) + 1;

  return (
    <>
      <Card>
        <div className="grid3 small">
          <div><span className="muted">Durée</span><strong className="block">{days} jours</strong></div>
          <div><span className="muted">Voyageurs</span><strong className="block">{trip.travelers}</strong></div>
          <div><span className="muted">Budget</span><strong className="block">{trip.budgetPlanned ? money(trip.budgetPlanned, trip.currency || 'EUR') : 'À renseigner'}</strong></div>
        </div>
        {trip.notes && <p className="small">{trip.notes}</p>}
        <div className="row gap wrap top-gap">
          <button className="btn" onClick={editTrip}>Modifier</button>
          <button className="btn" onClick={duplicate}>Dupliquer</button>
          <button className="btn" onClick={archive}>{trip.archived ? 'Désarchiver' : 'Archiver'}</button>
          {!isCurrent && <button className="btn btn-primary" onClick={() => patchSettings({ currentTripId: trip.id })}>Afficher sur l’accueil</button>}
        </div>
      </Card>
      <div className="row-between"><h2 className="h2">Étapes</h2><button className="btn-text" onClick={() => editStop()}>+ Ajouter</button></div>
      {stops.length === 0 && <Empty>Aucune étape.</Empty>}
      {stops.map((s) => (
        <button key={s.id} className="list-card" onClick={() => editStop(s)}>
          <span className="nights"><strong>{daysBetween(s.start, s.end)}</strong><span className="tiny">nuits</span></span>
          <span className="grow">
            <span className="row-between"><strong className="serif">{s.city}</strong><span className="tiny muted">{fmtDate(s.start)} → {fmtDate(s.end)}</span></span>
            <span className="small block">{[s.area, s.country].filter(Boolean).join(' · ')}</span>
          </span>
        </button>
      ))}
    </>
  );
}

function Itinerary({ data, open }: { data: TripData; open: Open }) {
  const { trip } = data;
  const n = daysBetween(trip.startDate, trip.endDate);
  const days: string[] = [];
  for (let i = 0; i <= n && i < 120; i++) {
    const d = new Date(Date.UTC(+trip.startDate.slice(0, 4), +trip.startDate.slice(5, 7) - 1, +trip.startDate.slice(8, 10) + i));
    days.push(d.toISOString().slice(0, 10));
  }
  const edit = (a?: Activity, date?: string) => open({
    title: a ? 'Modifier l’activité' : 'Nouvelle activité', fields: activityFields,
    initial: a ? { ...a } : { date, status: 'a_organiser' },
    onSave: async (v) => { await save(db.activities, { ...(a ?? { order: Date.now() }), ...(v as unknown as Activity), id: a?.id ?? uid(), tripId: trip.id }); },
    onDelete: a ? async () => remove(db.activities, a.id) : undefined
  });
  const move = async (list: Activity[], i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const a = list[i], b = list[j];
    const oa = a.order, ob = b.order === oa ? oa + dir : b.order;
    await db.activities.bulkPut([{ ...a, order: ob, updatedAt: now() }, { ...b, order: oa, updatedAt: now() }]);
  };
  return (
    <>
      <p className="small muted">Votre programme jour par jour. Rien n’est modifié sans votre action.</p>
      {days.map((d) => {
        const acts = data.activities.filter((a) => a.date === d).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.order - b.order);
        const fl = data.flights.filter((f) => f.date === d);
        const stIn = data.stays.filter((s) => s.checkIn === d);
        const stOut = data.stays.filter((s) => s.checkOut === d);
        const stop = data.stops.find((s) => s.start <= d && d < s.end);
        return (
          <section key={d} className="day">
            <div className="row-between">
              <h3 className="day-title">{fmtDate(d, true)}{stop ? <span className="muted small"> · {stop.city}</span> : null}</h3>
              <button className="btn-text" aria-label={`Ajouter une activité le ${fmtDate(d)}`} onClick={() => edit(undefined, d)}>+ Activité</button>
            </div>
            {fl.map((f) => <div key={f.id} className="event"><Icon name="plane" size={18} /><span className="grow small"><strong>{f.from} → {f.to}</strong> · {f.number} · {fmtTime(f.depTime)}</span><StatusPill status={f.status} /></div>)}
            {stOut.map((s) => <div key={s.id + 'o'} className="event"><Icon name="bed" size={18} /><span className="grow small">Départ de {s.name}{s.departureTime ? ' · ' + fmtTime(s.departureTime) : ''}</span></div>)}
            {stIn.map((s) => <div key={s.id} className="event"><Icon name="bed" size={18} /><span className="grow small">Arrivée à <strong>{s.name}</strong></span><StatusPill status={s.status} /></div>)}
            {acts.map((a, i) => (
              <div key={a.id} className="activity">
                <button className="grow left" onClick={() => edit(a)}>
                  <span className="strong">{a.time ? fmtTime(a.time) + ' · ' : ''}{a.title}</span>
                  <span className="block tiny muted">{[a.address, a.price != null ? money(a.price, trip.currency || 'EUR') : '', a.note].filter(Boolean).join(' · ')}</span>
                  <StatusPill status={a.status} />
                </button>
                {safeUrl(a.link) && <a className="icon-btn" href={safeUrl(a.link)} target="_blank" rel="noopener noreferrer" aria-label="Ouvrir le lien"><Icon name="link" size={18} /></a>}
                <button className="icon-btn" aria-label="Monter" onClick={() => move(acts, i, -1)}><Icon name="up" size={18} /></button>
                <button className="icon-btn" aria-label="Descendre" onClick={() => move(acts, i, 1)}><Icon name="down" size={18} /></button>
              </div>
            ))}
            {!acts.length && !fl.length && !stIn.length && !stOut.length && <p className="tiny faint-text">Journée libre</p>}
          </section>
        );
      })}
    </>
  );
}

function Flights({ data, open }: { data: TripData; open: Open }) {
  const edit = (f?: Flight) => open({
    title: f ? 'Modifier le vol' : 'Nouveau vol', fields: flightFields, initial: f ? { ...f } : { date: data.trip.startDate, status: 'a_reserver' },
    onSave: async (v) => { await save(db.flights, { ...(f ?? {}), ...(v as unknown as Flight), id: f?.id ?? uid(), tripId: data.trip.id }); },
    onDelete: f ? async () => remove(db.flights, f.id) : undefined
  });
  return (
    <>
      <div className="row-between"><h2 className="h2">Vols et transports</h2><button className="btn-text" onClick={() => edit()}>+ Ajouter</button></div>
      {data.flights.length === 0 && <Empty>Aucun vol enregistré.</Empty>}
      {data.flights.map((f) => (
        <button key={f.id} className="list-card col" onClick={() => edit(f)}>
          <span className="row-between"><strong>{f.from} → {f.to}</strong><span className="tiny muted">{fmtDate(f.date, true)}</span></span>
          <span className="small">{f.airline} {f.number} · {fmtTime(f.depTime)}{f.arrTime ? ' – ' + fmtTime(f.arrTime) : ''}{f.arrDate && f.arrDate !== f.date ? ` (${fmtDate(f.arrDate)})` : ''}{f.terminal ? ' · terminal ' + f.terminal : ''}</span>
          {(f.bookingRef || f.seat || f.baggage) && <span className="tiny muted">{[f.bookingRef && 'Réf. ' + f.bookingRef, f.seat && 'Siège ' + f.seat, f.baggage].filter(Boolean).join(' · ')}</span>}
          {f.notes && <span className="tiny muted">{f.notes}</span>}
          <StatusPill status={f.status} />
        </button>
      ))}
    </>
  );
}

function Stays({ data, open }: { data: TripData; open: Open }) {
  const edit = (s?: Stay) => open({
    title: s ? 'Modifier l’hébergement' : 'Nouvel hébergement', fields: stayFields, initial: s ? { ...s } : { checkIn: data.trip.startDate, checkOut: data.trip.endDate, status: 'a_reserver' },
    onSave: async (v) => { await save(db.stays, { ...(s ?? {}), ...(v as unknown as Stay), id: s?.id ?? uid(), tripId: data.trip.id }); },
    onDelete: s ? async () => remove(db.stays, s.id) : undefined
  });
  return (
    <>
      <div className="row-between"><h2 className="h2">Hébergements</h2><button className="btn-text" onClick={() => edit()}>+ Ajouter</button></div>
      {data.stays.length === 0 && <Empty>Aucun hébergement enregistré.</Empty>}
      {data.stays.map((s) => (
        <div key={s.id} className="stack-tight">
        <button className="list-card col" onClick={() => edit(s)}>
          <span className="row-between"><strong className="serif">{s.name}</strong><span className="tiny muted">{daysBetween(s.checkIn, s.checkOut)} nuits</span></span>
          <span className="small">{[s.city, s.address].filter(Boolean).join(' · ')}</span>
          <span className="tiny muted">{fmtDate(s.checkIn)} → {fmtDate(s.checkOut)}{s.bookingRef ? ' · Réf. ' + s.bookingRef : ''}{s.price != null ? ' · ' + money(s.price, data.trip.currency || 'EUR') : ''}</span>
          <StatusPill status={s.status} />
        </button>
        <StayPhotos data={data} stayId={s.id} />
        </div>
      ))}
    </>
  );
}

function StayPhotos({ data, stayId }: { data: TripData; stayId: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const ps = data.photos.filter((p) => p.kind === 'hebergement' && p.refId === stayId);
  const add = async (files: FileList | null) => {
    for (const f of [...(files ?? [])]) {
      try { const p = await compressPhoto(f); await save(db.photos, { id: uid(), tripId: data.trip.id, date: data.trip.startDate, kind: 'hebergement', refId: stayId, ...p }); } catch { /* ignorée */ }
    }
  };
  return (
    <div className="stay-photos">
      {ps.map((p) => <Thumb key={p.id} p={p} size={64} onClick={async () => { if (confirm('Supprimer cette photo ?')) await remove(db.photos, p.id); }} />)}
      <button className="btn-text" onClick={() => ref.current?.click()}>+ Photo</button>
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
    </div>
  );
}

function Bookings({ data }: { data: TripData }) {
  const rows: { k: string; date: string; label: string; status: Status }[] = [
    ...data.flights.map((f) => ({ k: f.id, date: f.date, label: `Vol ${f.number} · ${f.from} → ${f.to}`, status: f.status })),
    ...data.stays.map((s) => ({ k: s.id, date: s.checkIn, label: `Hébergement · ${s.name}`, status: s.status })),
    ...data.activities.filter((a) => a.status !== 'a_organiser').map((a) => ({ k: a.id, date: a.date, label: a.title, status: a.status }))
  ].sort((a, b) => a.date.localeCompare(b.date));
  const count = (s: Status[]) => rows.filter((r) => s.includes(r.status)).length;
  return (
    <>
      <Card>
        <div className="grid3 small center">
          <div><strong className="block big">{count(['reserve', 'confirme'])}</strong>réservés / confirmés</div>
          <div><strong className="block big">{count(['a_reserver', 'en_attente'])}</strong>à réserver / en attente</div>
          <div><strong className="block big">{count(['annule'])}</strong>annulés</div>
        </div>
      </Card>
      {rows.length === 0 && <Empty>Aucune réservation.</Empty>}
      {rows.map((r) => <div key={r.k} className="list-row"><span className="tiny muted w60">{fmtDate(r.date)}</span><span className="grow small">{r.label}</span><StatusPill status={r.status} /></div>)}
      <p className="tiny muted">Statuts possibles : {Object.values(STATUS_LABELS).join(', ')}.</p>
    </>
  );
}

function Budget({ data, open }: { data: TripData; open: Open }) {
  const { trip, expenses } = data;
  const cur = trip.currency || 'EUR';
  const conv = (e: Expense) => toTripCurrency(e, trip);
  const total = expenses.reduce((s, e) => s + conv(e), 0);
  const cats = Object.keys(EXPENSE_LABELS) as ExpenseCat[];
  const edit = (e?: Expense) => open({
    title: e ? 'Modifier la dépense' : 'Nouvelle dépense', fields: expenseFields(trip), initial: e ? { ...e } : expenseDefaults(trip),
    onSave: async (v) => { await saveExpense(trip, v as unknown as Expense, e); },
    onDelete: e ? async () => remove(db.expenses, e.id) : undefined
  });
  const diff = trip.budgetPlanned ? trip.budgetPlanned - total : undefined;
  return (
    <>
      <Card>
        <div className="grid3 small">
          <div><span className="muted">Prévu</span><strong className="block">{trip.budgetPlanned ? money(trip.budgetPlanned, cur) : '—'}</strong></div>
          <div><span className="muted">Réel</span><strong className="block">{money(total, cur)}</strong></div>
          <div><span className="muted">Écart</span><strong className={`block ${diff != null && diff < 0 ? 'neg' : ''}`}>{diff != null ? money(diff, cur) : '—'}</strong></div>
        </div>
        <ul className="cat-list">
          {cats.map((c) => { const s = expenses.filter((e) => e.category === c).reduce((a, e) => a + conv(e), 0); return <li key={c}><span>{EXPENSE_LABELS[c]}</span><span>{money(s, cur)}</span></li>; })}
        </ul>
        {expenses.some((e) => rateMissing(e, trip)) && <p className="tiny neg">Certaines dépenses n’ont pas de taux de change : elles comptent pour 0 tant que vous n’ajoutez pas le taux ci-dessous.</p>}
      </Card>
      <Rates trip={trip} used={[...new Set(expenses.map((e) => (e.currency || '').toUpperCase()).filter((c) => c && c !== cur))]} />
      <div className="row-between"><h2 className="h2">Dépenses</h2><button className="btn-text" onClick={() => edit()}>+ Ajouter</button></div>
      {expenses.length === 0 && <Empty>Aucune dépense enregistrée.</Empty>}
      {[...expenses].reverse().map((e) => (
        <button key={e.id} className="list-row btn-row" onClick={() => edit(e)}>
          <span className="tiny muted w60">{fmtDate(e.date)}</span>
          <span className="grow small left">{e.label}<span className="block tiny muted">{EXPENSE_LABELS[e.category]}{e.currency !== cur ? ` · ${e.amount} ${e.currency}` : ''}{rateMissing(e, trip) ? ' · taux manquant' : ''}</span></span>
          <strong className="small">{money(conv(e), cur)}</strong>
        </button>
      ))}
    </>
  );
}

function Checklist({ data, open }: { data: TripData; open: Open }) {
  const profiles = useProfiles();
  const owners = profiles.map((p) => p.id);
  const [who, setWho] = useState<string>('tous');
  const items = data.checklist.filter((c) => c.category !== LEAVE_CAT && (who === 'tous' || c.owner === who || c.owner === 'commun'));
  const edit = (c?: CheckItem) => open({
    title: c ? 'Modifier' : 'Ajouter à la checklist', fields: checkFields(owners), initial: c ? { ...c } : { category: CHECK_CATS[0], owner: who === 'tous' ? 'commun' : who },
    onSave: async (v) => { await save(db.checklist, { ...(c ?? {}), ...(v as unknown as CheckItem), done: c?.done ?? false, id: c?.id ?? uid(), tripId: data.trip.id }); },
    onDelete: c ? async () => remove(db.checklist, c.id) : undefined
  });
  const toggle = (c: CheckItem) => save(db.checklist, { ...c, done: !c.done });
  const done = items.filter((c) => c.done).length;
  return (
    <>
      <div className="chips">
        {['tous', ...owners].map((o) => <button key={o} className={who === o ? 'chip on' : 'chip'} onClick={() => setWho(o)}>{o === 'tous' ? 'Tout' : o}</button>)}
      </div>
      <div className="row-between"><span className="small">{done} / {items.length} prêts</span><button className="btn-text" onClick={() => edit()}>+ Ajouter</button></div>
      {items.length === 0 && <Empty>Checklist vide. Ajoutez vos indispensables.</Empty>}
      {[...CHECK_CATS, ...[...new Set(items.map((c) => c.category))].filter((c) => !CHECK_CATS.includes(c))].map((cat) => {
        const rows = items.filter((c) => c.category === cat);
        if (!rows.length) return null;
        return (
          <Card key={cat}>
            <h3 className="label">{cat}</h3>
            {rows.map((c) => (
              <div key={c.id} className="check-row">
                <button className={`check ${c.done ? 'on' : ''}`} aria-pressed={c.done} aria-label={`${c.done ? 'Décocher' : 'Cocher'} ${c.label}`} onClick={() => toggle(c)}>{c.done && <Icon name="check" size={16} stroke="#fff" />}</button>
                <button className="grow left small" onClick={() => edit(c)}><span className={c.done ? 'struck' : ''}>{c.label}</span> {c.owner !== 'commun' && <span className="tiny muted">· {c.owner}</span>}</button>
              </div>
            ))}
          </Card>
        );
      })}
    </>
  );
}

function Inspirations({ data, open }: { data: TripData; open: Open }) {
  const [quick, setQuick] = useState('');
  const edit = (i?: Inspiration, url?: string) => open({
    title: i ? 'Modifier l’inspiration' : 'Nouvelle inspiration', fields: inspiFields, initial: i ? { ...i } : { url, status: 'inspiration' },
    onSave: async (v) => { await save(db.inspirations, { ...(i ?? {}), ...(v as unknown as Inspiration), id: i?.id ?? uid(), tripId: data.trip.id }); },
    onDelete: i ? async () => remove(db.inspirations, i.id) : undefined
  });
  const toActivity = async (i: Inspiration) => {
    const date = i.date && i.date >= data.trip.startDate && i.date <= data.trip.endDate ? i.date : data.trip.startDate;
    if (!confirm(`Ajouter « ${i.title} » au programme du ${fmtDate(date)} ? Vous pourrez ensuite changer la date et l’horaire.`)) return;
    await save(db.activities, { id: uid(), tripId: data.trip.id, date, title: i.title, link: i.url, note: i.description, status: 'a_organiser', order: Date.now() });
    await save(db.inspirations, { ...i, status: 'au_programme' });
  };
  return (
    <>
      <Card dark>
        <h2 className="h2 light">Inspirations</h2>
        <p className="tiny soft">TikTok, Instagram, blogs… Le lien est conservé et s’ouvre dans l’application d’origine. Il n’y a pas d’analyse automatique des vidéos.</p>
        <label className="field dark"><span>Coller un lien</span>
          <div className="row gap"><input type="url" value={quick} placeholder="https://www.tiktok.com/…" onChange={(e) => setQuick(e.target.value)} />
            <button className="btn btn-gold" onClick={() => { if (quick.trim()) { edit(undefined, quick.trim()); setQuick(''); } }}>Ajouter</button></div>
        </label>
      </Card>
      {data.inspirations.length === 0 && <Empty>Aucune inspiration enregistrée pour l’instant.</Empty>}
      {data.inspirations.map((i) => (
        <Card key={i.id}>
          <div className="row-between"><strong>{i.title}</strong><span className="pill pill-gold">{INSPI_LABELS[i.status]}</span></div>
          <p className="tiny muted">{[i.destination, i.category, i.date && fmtDate(i.date)].filter(Boolean).join(' · ')}</p>
          {i.description && <p className="small">{i.description}</p>}
          <div className="row gap wrap">
            {safeUrl(i.url) && <a className="btn" href={safeUrl(i.url)} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>}
            {i.status !== 'au_programme' && i.status !== 'realise' && <button className="btn btn-primary" onClick={() => toActivity(i)}>Ajouter au programme</button>}
            <button className="btn" onClick={() => edit(i)}>Modifier</button>
          </div>
        </Card>
      ))}
    </>
  );
}

function Rates({ trip, used }: { trip: Trip; used: string[] }) {
  const cur = trip.currency || 'EUR';
  const [code, setCode] = useState(used.find((u) => !trip.rates?.[u]) ?? '');
  const [val, setVal] = useState('');
  const rates = trip.rates ?? {};
  const add = async () => {
    const c = code.trim().toUpperCase(), r = Number(val.replace(',', '.'));
    if (!c || !(r > 0)) return;
    await save(db.trips, { ...trip, rates: { ...rates, [c]: r } });
    setCode(''); setVal('');
  };
  return (
    <Card>
      <h3 className="label">Taux de change du voyage</h3>
      <p className="tiny muted">À saisir une seule fois : chaque dépense dans cette devise est convertie automatiquement. Exemple : 1 THB = 0,026 {cur}.</p>
      {Object.entries(rates).map(([c, r]) => (
        <div key={c} className="list-row"><span className="grow small">1 {c} = <strong>{r}</strong> {cur}</span>
          <button className="btn-text" onClick={async () => { const n = { ...rates }; delete n[c]; await save(db.trips, { ...trip, rates: n }); }}>Retirer</button></div>
      ))}
      <div className="row gap">
        <input className="select narrow" value={code} placeholder="THB" aria-label="Code devise" onChange={(e) => setCode(e.target.value)} />
        <input className="select grow" inputMode="decimal" value={val} placeholder={`valeur en ${cur}`} aria-label="Taux" onChange={(e) => setVal(e.target.value)} />
        <button className="btn btn-primary" onClick={add}>Ajouter</button>
      </div>
    </Card>
  );
}

const giftFields: FieldDef[] = [
  { key: 'forWhom', label: 'Pour qui ?', required: true },
  { key: 'item', label: 'Idée de cadeau', required: true },
  { key: 'budget', label: 'Budget', type: 'number' },
  { key: 'note', label: 'Note', type: 'textarea' }
];
function Gifts({ data, open }: { data: TripData; open: Open }) {
  const cur = data.trip.currency || 'EUR';
  const edit = (g?: import('../db').Gift) => open({
    title: g ? 'Modifier le cadeau' : 'Nouveau cadeau', fields: giftFields, initial: g ? { ...g } : {},
    onSave: async (v) => { await save(db.gifts, { bought: false, ...(g ?? {}), ...(v as object), id: g?.id ?? uid(), tripId: data.trip.id } as import('../db').Gift); },
    onDelete: g ? async () => remove(db.gifts, g.id) : undefined
  });
  const total = data.gifts.reduce((s, g) => s + (g.budget ?? 0), 0);
  const bought = data.gifts.filter((g) => g.bought).length;
  const people = [...new Set(data.gifts.map((g) => g.forWhom))].sort();
  return (
    <>
      <div className="row-between"><span className="small">{bought} / {data.gifts.length} achetés{total ? ` · budget ${money(total, cur)}` : ''}</span><button className="btn-text" onClick={() => edit()}>+ Ajouter</button></div>
      {data.gifts.length === 0 && <Empty>Aucun cadeau prévu. Ajoutez vos idées de souvenirs à ramener.</Empty>}
      {people.map((who) => (
        <Card key={who}>
          <h3 className="label">{who}</h3>
          {data.gifts.filter((g) => g.forWhom === who).map((g) => (
            <div key={g.id} className="check-row">
              <button className={`check ${g.bought ? 'on' : ''}`} aria-pressed={g.bought} aria-label={`${g.bought ? 'Pas encore acheté' : 'Acheté'} : ${g.item}`} onClick={() => save(db.gifts, { ...g, bought: !g.bought })}>{g.bought && <Icon name="check" size={16} stroke="#fff" />}</button>
              <button className="grow left small" onClick={() => edit(g)}><span className={g.bought ? 'struck' : ''}>{g.item}</span>{g.budget != null && <span className="tiny muted"> · {money(g.budget, cur)}</span>}</button>
            </div>
          ))}
        </Card>
      ))}
    </>
  );
}
