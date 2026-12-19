import { useEffect, useState } from 'react';
import { db, save, uid, type Expense, type Activity } from '../db';
import { useProfiles, useSettings, useTripData, type TripData } from '../data';
import { daysBetween } from '../prayer';
import { activityFields, expenseDefaults, expenseFields, saveExpense, toTripCurrency, LEAVE_CAT } from '../forms';
import Infos from './Infos';
import { COUNTRIES, TDAC } from '../info';
import { shareText } from '../sync';
import { FormSheet, StatusPill, fmtDate, fmtRange, fmtTime, todayISO, Icon } from '../ui';
import PrayerCard from './PrayerCard';
import { placeLabels } from '../outputs';
import { useTripFacts } from '../facts';
import { dailyMission, levelFor } from '../game';
import { cachedWeather, fetchWeather, weatherLabel, type Weather } from '../services';
import type { Tab } from '../App';

export default function Home({ go }: { go: (t: Tab) => void }) {
  const settings = useSettings();
  const profiles = useProfiles();
  const data = useTripData(settings?.currentTripId);
  const [sheet, setSheet] = useState<'expense' | 'activity' | null>(null);
  const [infos, setInfos] = useState(false);
  const [summary, setSummary] = useState(false);

  if (data === undefined) return null;
  if (!data) {
    return (
      <div className="page">
        <h1 className="display">Notre aventure</h1>
        <div className="card">
          <p>Aucun voyage pour l’instant.</p>
          <button className="btn btn-primary wide" onClick={() => go('explorer')}>Créer ou importer un voyage</button>
        </div>
      </div>
    );
  }
  const { trip } = data;
  const today = todayISO();
  const before = daysBetween(today, trip.startDate);
  const total = daysBetween(trip.startDate, trip.endDate) + 1;
  const badge = before > 0 ? `J-${before} avant le départ` : today <= trip.endDate ? `Jour ${1 - before} sur ${total}` : trip.closed ? 'Voyage clôturé' : 'Voyage terminé';

  return (
    <div className="page no-top">
      <header className="hero">
        <HeroArt />
        <div className="hero-top">
          <span className="brand">GIGAND TRAVEL</span>
          <span className="chip-dark">{badge}</span>
        </div>
        <div className="hero-text">
          <p className="eyebrow">Notre aventure</p>
          <h1 className="display">{trip.name}</h1>
          <p className="strong small">{fmtRange(trip.startDate, trip.endDate)}{data.stops.length ? ' · ' + data.stops.map((s) => s.city).join(', ') : ''}</p>
        </div>
      </header>

      <div className="stack">
        <Clocks data={data} />
        <BackupNudge go={go} />
        <BeforeDeparture data={data} />
        <HotelDeparture data={data} />
        <NextSteps data={data} />
        {data.stops.length > 1 && <Route data={data} />}
        <PrayerCard trip={trip} stops={data.stops} owner={settings!.owner!} profiles={profiles} method={settings?.prayerMethod} />
        <Progress data={data} go={go} />
        <WeatherCard data={data} online={!!settings?.onlineServices} go={go} />

        <div className="grid2 quick-row">
          <button className="quick" onClick={() => setSheet('activity')}><Icon name="plus" /> Activité</button>
          <button className="quick" onClick={() => setSheet('expense')}><Icon name="plus" /> Dépense</button>
          <button className="quick" onClick={() => go('souvenirs')}><Icon name="photo" /> Photo</button>
          <button className="quick" onClick={() => setInfos(true)}><Icon name="compass" /> Urgences & lexique</button>
        </div>
        <button className="btn wide" onClick={() => setSummary(true)}>Envoyer le résumé du jour à la famille</button>

        <BudgetMini data={data} />
      </div>

      {infos && <Infos data={data} onClose={() => setInfos(false)} />}
      {summary && <DaySummary data={data} onClose={() => setSummary(false)} />}
      {sheet === 'expense' && (
        <FormSheet title="Nouvelle dépense" fields={expenseFields(trip)} initial={expenseDefaults(trip)} onClose={() => setSheet(null)}
          onSave={async (v) => { await saveExpense(trip, v as unknown as Expense); setSheet(null); }} />
      )}
      {sheet === 'activity' && (
        <FormSheet title="Nouvelle activité" fields={activityFields} initial={{ date: today >= trip.startDate && today <= trip.endDate ? today : trip.startDate, status: 'a_organiser' }} onClose={() => setSheet(null)}
          onSave={async (v) => { await save(db.activities, { ...(v as unknown as Activity), id: uid(), tripId: trip.id, order: Date.now() }); setSheet(null); }} />
      )}
    </div>
  );
}

type Ev = { key: string; date: string; time?: string; title: string; sub: string; status?: import('../db').Status };
export function timeline(d: TripData): Ev[] {
  const ev: Ev[] = [];
  for (const f of d.flights) ev.push({ key: f.id, date: f.date, time: f.depTime, title: `${f.from} → ${f.to}`, sub: `${f.airline} · ${f.number}${f.depTime ? ' · ' + fmtTime(f.depTime) : ''}${f.arrTime ? ' – ' + fmtTime(f.arrTime) : ''}`, status: f.status });
  for (const s of d.stays) ev.push({ key: s.id, date: s.checkIn, time: s.arrivalTime ?? '14:00', title: s.name, sub: `Arrivée à l’hébergement${s.city ? ' · ' + s.city : ''} · jusqu’au ${fmtDate(s.checkOut)}`, status: s.status });
  for (const a of d.activities) ev.push({ key: a.id, date: a.date, time: a.time, title: a.title, sub: [a.time ? fmtTime(a.time) : '', a.address ?? ''].filter(Boolean).join(' · ') || 'Activité', status: a.status });
  return ev.sort((a, b) => (a.date + (a.time ?? '99')).localeCompare(b.date + (b.time ?? '99')));
}

function NextSteps({ data }: { data: TripData }) {
  const today = todayISO();
  const upcoming = timeline(data).filter((e) => e.date >= today && e.status !== 'annule');
  if (!upcoming.length) return null;
  const [first, ...rest] = upcoming;
  return (
    <section className="card">
      <div className="row-between">
        <h2 className="label">Prochaine étape</h2>
        {first.status && <StatusPill status={first.status} />}
      </div>
      <p className="title-serif">{first.title}</p>
      <p className="small">{fmtDate(first.date, true)} · {first.sub}</p>
      {rest.length > 0 && (
        <ul className="mini-timeline">
          {rest.slice(0, 3).map((e) => (
            <li key={e.key}><span className="muted strong tiny-w">{fmtDate(e.date)}</span><span>{e.title} {e.status && <StatusPill status={e.status} />}</span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Route({ data }: { data: TripData }) {
  const pts = data.stops.filter((s) => s.lat != null && s.lng != null);
  if (pts.length < 2) return null;
  const W = 300, H = 150, P = 26;
  const xs = pts.map((p) => p.lng!), ys = pts.map((p) => p.lat!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = (x: number) => P + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * P);
  const sy = (y: number) => H - P - ((y - y0) / (y1 - y0 || 1)) * (H - 2 * P);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.lng!).toFixed(1)} ${sy(p.lat!).toFixed(1)}`).join(' ');
  return (
    <section className="card">
      <h2 className="label">Notre tracé</h2>
      <svg viewBox={`0 0 ${W} ${H}`} className="route" role="img" aria-label={'Trajet : ' + pts.map((p) => p.city).join(', ')}>
        <rect width={W} height={H} rx="14" fill="#DDF2ED" />
        <path d={path} stroke="#42AFA9" strokeWidth="2.5" strokeDasharray="6 5" fill="none" />
        {pts.map((p) => <circle key={p.id} cx={sx(p.lng!)} cy={sy(p.lat!)} r="6" fill="#D6B77A" stroke="#244C48" strokeWidth="2" />)}
        {placeLabels(pts.map((p) => ({ x: sx(p.lng!), y: sy(p.lat!), w: p.city.length * 6.2, h: 11 })), 9, { w: W, h: H }).map((l, i) => (
          <text key={pts[i].id} x={l.x} y={l.y + 9} fontSize="11" fontWeight="600" fill="#244C48">{pts[i].city}</text>
        ))}
      </svg>
      <p className="tiny muted">Schéma des étapes, consultable hors ligne.</p>
    </section>
  );
}

function BudgetMini({ data }: { data: TripData }) {
  const { trip, expenses } = data;
  const spent = expenses.reduce((s, e) => s + toTripCurrency(e, trip), 0);
  if (!trip.budgetPlanned && !spent) return null;
  const cur = trip.currency || 'EUR';
  const f = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n);
  return (
    <section className="card">
      <h2 className="label">Budget</h2>
      <p className="title-serif">{f(spent)} <span className="small muted">dépensés{trip.budgetPlanned ? ` sur ${f(trip.budgetPlanned)}` : ''}</span></p>
      {trip.budgetPlanned > 0 && <div className="bar light"><div style={{ width: `${Math.min(100, (spent / trip.budgetPlanned) * 100)}%` }} /></div>}
    </section>
  );
}

function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 390 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="390" height="300" fill="#DDF2ED" />
      <circle cx="300" cy="96" r="42" fill="#D6B77A" opacity="0.9" />
      <path d="M0 190 L70 140 L130 175 L200 118 L270 168 L330 140 L390 170 L390 230 L0 230 Z" fill="#9FD3CE" />
      <rect y="200" width="390" height="70" fill="#42AFA9" />
      <path d="M0 214 Q40 208 80 214 T160 214 T240 214 T320 214 T400 214" stroke="#DDF2ED" strokeWidth="2" fill="none" opacity="0.7" />
      <path d="M0 262 Q120 248 230 258 T390 254 L390 300 L0 300 Z" fill="#F5EBDD" />
      <path d="M62 262 Q70 200 92 150" stroke="#244C48" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M92 150 Q60 136 36 150 Q64 146 90 154 M92 150 Q120 128 146 138 Q118 140 94 154 M92 150 Q96 118 120 104 Q104 124 95 152 M92 150 Q70 116 50 112 Q72 126 90 153" stroke="#244C48" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M220 222 L290 222 L280 234 L232 234 Z" fill="#244C48" />
      <path d="M254 222 L254 196" stroke="#244C48" strokeWidth="2" />
    </svg>
  );
}

function Progress({ data, go }: { data: TripData; go: (t: Tab) => void }) {
  const tf = useTripFacts(data);
  if (!tf) return null;
  const done = data.missions.filter((m) => m.status === 'terminee').length;
  const lvl = levelFor(tf.xp);
  const daily = dailyMission(data.missions, todayISO());
  return (
    <>
      <div className="grid2">
        <button className="card left" onClick={() => go('missions')}>
          <span className="label">Missions</span>
          <span className="title-serif block">{tf.xp} XP</span>
          <span className="tiny block">{data.missions.length ? `${done} / ${data.missions.length} terminées` : 'Aucune mission chargée'}</span>
          <span className="bar light"><span style={{ width: `${data.missions.length ? (done / data.missions.length) * 100 : 0}%` }} /></span>
        </button>
        <button className="card left" onClick={() => go('missions')}>
          <span className="label">Notre couple</span>
          <span className="title-serif block">Niveau {lvl.n}</span>
          <span className="tiny block">{lvl.name} · {tf.badges.filter((b) => b.ok).length} trophée(s)</span>
          <span className="bar light"><span style={{ width: `${(lvl.into / 300) * 100}%` }} /></span>
        </button>
      </div>
      {daily && (
        <button className="card dashed left" onClick={() => go('missions')}>
          <span className="label">Défi du jour · facultatif</span>
          <span className="title-serif block">{daily.title}</span>
          <span className="small">+{daily.xp} XP · touchez pour le relever</span>
        </button>
      )}
    </>
  );
}

function WeatherCard({ data, online, go }: { data: TripData; online: boolean; go: (t: Tab) => void }) {
  const today = todayISO();
  const stop = data.stops.find((s) => s.start <= today && today <= s.end && s.lat != null) ?? data.stops.find((s) => s.lat != null && s.end >= today);
  const [w, setW] = useState<Weather | null>(stop ? cachedWeather(stop.id) : null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (!online || !stop) return;
    const c = cachedWeather(stop.id);
    if (c && Date.now() - c.at < 3 * 3600e3) { setW(c); return; }
    fetchWeather(stop).then(setW).catch(() => setErr(true));
  }, [online, stop?.id]);
  if (!stop) return null;
  if (!online) return <button className="card left" onClick={() => go('profil')}><span className="label">Météo · {stop.city}</span><span className="small">Activez les services en ligne gratuits dans Mon profil pour l’afficher.</span></button>;
  return (
    <section className="card">
      <span className="label">Météo · {stop.city}</span>
      {!w ? <span className="small">{err ? 'Météo indisponible hors connexion.' : 'Chargement…'}</span> : (
        <>
          <div className="weather">
            {w.days.slice(0, 5).map((d) => (
              <div key={d.date}><span className="tiny muted">{fmtDate(d.date)}</span><strong>{Math.round(d.tmax)}°</strong><span className="tiny">{Math.round(d.tmin)}°</span><span className="tiny muted">{weatherLabel(d.code)}</span></div>
            ))}
          </div>
          <span className="tiny muted">Open-Meteo · mis à jour {new Date(w.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{err ? ' (hors connexion)' : ''}</span>
        </>
      )}
    </section>
  );
}

/** Heure locale de l'étape et heure de Paris. */
function Clocks({ data }: { data: TripData }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t); }, []);
  const today = todayISO();
  const stop = data.stops.find((s) => s.start <= today && today <= s.end) ?? data.stops.find((s) => s.end >= today);
  const tz = stop?.timeZone;
  if (!stop || !tz) return null;
  const now = new Date();
  const f = (z: string) => new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: z }).format(now);
  const off = (z: string) => { const d = new Date(now.toLocaleString('en-US', { timeZone: z })); return d.getTime(); };
  const diff = Math.round((off(tz) - off('Europe/Paris')) / 3600e3);
  if (diff === 0) return null;
  return (
    <section className="card row-between clocks">
      <div><span className="label">À {stop.city}</span><strong className="title-serif block">{f(tz)}</strong></div>
      <span className="pill pill-gold">{diff > 0 ? '+' : ''}{diff} h</span>
      <div className="right"><span className="label">À Paris</span><strong className="title-serif block">{f('Europe/Paris')}</strong></div>
    </section>
  );
}

/** Rappel doux : sauvegarde et envoi à l'autre iPhone. */
function BackupNudge({ go }: { go: (t: Tab) => void }) {
  const s = useSettings();
  if (!s) return null;
  const week = 7 * 864e5, now = Date.now();
  const late = (t?: number) => !t || now - t > week;
  if (!late(s.lastBackup) && !late(s.lastShare)) return null;
  const ago = (t?: number) => (t ? `il y a ${Math.floor((now - t) / 864e5)} jours` : 'jamais');
  return (
    <button className="card left nudge" onClick={() => go('profil')}>
      <span className="label">Pensez à vos données</span>
      {late(s.lastBackup) && <span className="small block">Dernière sauvegarde : {ago(s.lastBackup)}.</span>}
      {late(s.lastShare) && <span className="small block">Dernier envoi à l’autre iPhone : {ago(s.lastShare)}.</span>}
      <span className="tiny muted">Touchez pour ouvrir Mon profil.</span>
    </button>
  );
}

/** Avant le départ : TDAC pour la Thaïlande (dans les 3 jours avant l'arrivée). */
function BeforeDeparture({ data }: { data: TripData }) {
  const today = todayISO();
  const thai = COUNTRIES.find((c) => c.country === 'Thaïlande')!;
  const first = data.stops.find((s) => thai.match.test(s.country));
  if (!first || today > first.start) return null;
  const left = daysBetween(today, first.start);
  if (left > 14) return null;
  const open = left <= 2;
  const from = new Date(Date.UTC(+first.start.slice(0, 4), +first.start.slice(5, 7) - 1, +first.start.slice(8, 10) - 2)).toISOString().slice(0, 10);
  return (
    <section className={`card ${open ? 'dashed' : ''}`}>
      <span className="label">Avant d’arriver en Thaïlande</span>
      <p className="strong">Déclaration TDAC {open ? '— à remplir maintenant' : `— à partir du ${fmtDate(from)}`}</p>
      <p className="tiny muted">Arrivée prévue le {fmtDate(first.start)}. {TDAC.text}</p>
      {open && <a className="btn btn-primary" href={TDAC.url} target="_blank" rel="noopener noreferrer">Remplir sur le site officiel</a>}
    </section>
  );
}

export const HOTEL_LEAVE = ['Coffre-fort vidé', 'Passeports et billets', 'Chargeurs et câbles', 'Batterie externe', 'Salle de bain vérifiée', 'Sous le lit et dans les tiroirs', 'Vêtements dans le placard', 'Clé ou badge rendu'];

/** Le jour d'un départ d'hôtel : petite checklist qui revient à chaque fois. */
function HotelDeparture({ data }: { data: TripData }) {
  const today = todayISO();
  const stay = data.stays.find((s) => s.checkOut === today);
  if (!stay) return null;
  const items = HOTEL_LEAVE.map((label, i) => {
    const id = `${stay.id}-depart-${i}`;
    return { id, label, done: !!data.checklist.find((c) => c.id === id)?.done };
  });
  const toggle = (it: { id: string; label: string; done: boolean }) =>
    save(db.checklist, { id: it.id, tripId: data.trip.id, owner: 'commun', category: LEAVE_CAT, label: it.label, done: !it.done });
  return (
    <section className="card">
      <span className="label">Départ de {stay.name}{stay.departureTime ? ` · ${fmtTime(stay.departureTime)}` : ''}</span>
      {items.map((it) => (
        <div key={it.id} className="check-row">
          <button className={`check ${it.done ? 'on' : ''}`} aria-pressed={it.done} aria-label={`${it.done ? 'Décocher' : 'Cocher'} ${it.label}`} onClick={() => toggle(it)}>{it.done && <Icon name="check" size={16} stroke="#fff" />}</button>
          <span className={`small ${it.done ? 'struck' : ''}`}>{it.label}</span>
        </div>
      ))}
      <p className="tiny muted">{items.filter((i) => i.done).length} / {items.length} vérifiés</p>
    </section>
  );
}

/** Résumé du jour, modifiable, à envoyer soi-même (rien ne part automatiquement). */
function DaySummary({ data, onClose }: { data: TripData; onClose: () => void }) {
  const today = todayISO();
  const stop = data.stops.find((s) => s.start <= today && today <= s.end);
  const acts = data.activities.filter((a) => a.date === today && a.status !== 'annule').map((a) => a.title);
  const done = data.missions.filter((m) => m.status === 'terminee' && m.completedAt && new Date(m.completedAt).toISOString().slice(0, 10) === today).map((m) => m.title);
  const photos = data.photos.filter((p) => p.date === today && p.kind !== 'hebergement').length;
  const lines = [
    `${data.trip.name} · ${fmtDate(today, true)}`,
    stop ? `Nous sommes à ${stop.city} 🌴` : '',
    acts.length ? `Au programme : ${acts.join(', ')}.` : '',
    done.length ? `Défis relevés : ${done.join(', ')}.` : '',
    photos ? `${photos} photo${photos > 1 ? 's' : ''} souvenir aujourd’hui.` : '',
    'Bisous !'
  ].filter(Boolean);
  const [text, setText] = useState(lines.join('\n'));
  const [msg, setMsg] = useState('');
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Résumé du jour">
        <div className="sheet-head"><h2>Résumé du jour</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        <p className="tiny muted">Modifiez le texte si vous voulez, puis choisissez WhatsApp, Messages… Rien n’est envoyé sans votre action.</p>
        <label className="field"><span>Message</span><textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button className="btn btn-primary" onClick={async () => setMsg(await shareText(text))}>Partager</button>
        {msg && <p className="note">{msg}</p>}
      </div>
    </div>
  );
}
