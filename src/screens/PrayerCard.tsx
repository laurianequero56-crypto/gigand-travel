/**
 * « Nos étoiles de prière » : suivi individuel privé + jauge commune volontaire.
 * Aucune prière n'est cochée ou déduite automatiquement. Aucun classement.
 */
import { useState } from 'react';
import { db, now, patchSettings, PRAYERS, type Profile, type Stop, type Trip } from '../db';
import { usePrayers, useSettings } from '../data';
import { defaultGoal, prayerTimes, METHODS } from '../prayer';
import { Icon, todayISO } from '../ui';

export default function PrayerCard({ trip, stops, owner, profiles, method }: {
  trip?: Trip; stops: Stop[]; owner: string; profiles: Profile[]; method?: string;
}) {
  const marks = usePrayers();
  const [editGoal, setEditGoal] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const today = todayISO();
  const me = profiles.find((p) => p.id === owner);

  const isDone = (p: string) => marks.some((m) => m.id === `${owner}|${today}|${p}` && m.done);
  const toggle = async (p: (typeof PRAYERS)[number]) => {
    const id = `${owner}|${today}|${p}`;
    const cur = await db.prayers.get(id);
    await db.prayers.put({ id, traveler: owner, date: today, prayer: p, done: !(cur?.done && !cur.deleted), updatedAt: now() });
  };
  const doneToday = PRAYERS.filter(isDone).length;

  // Jauge commune : uniquement les validations des voyageurs qui ont accepté le partage.
  const sharing = new Set(profiles.filter((p) => p.sharePrayers).map((p) => p.id));
  const shared = trip
    ? marks.filter((m) => m.done && sharing.has(m.traveler) && m.date >= trip.startDate && m.date <= trip.endDate).length
    : 0;
  const goal = trip ? trip.prayerGoal ?? defaultGoal(trip.startDate, trip.endDate, trip.travelers || 2) : 0;
  const pct = goal ? Math.min(100, Math.round((shared / goal) * 100)) : 0;

  const settings = useSettings();
  const travelDay = !!settings?.travelDays?.includes(today);
  const toggleTravel = () => patchSettings({ travelDays: travelDay ? (settings?.travelDays ?? []).filter((d) => d !== today) : [...(settings?.travelDays ?? []).filter((d) => d >= today), today] });
  const stop = stops.find((s) => s.start <= today && today <= s.end && s.lat != null && s.lng != null);
  const times = stop && method ? prayerTimes(today, stop.lat!, stop.lng!, method, stop.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone) : null;

  const toggleShare = async () => {
    if (!me) return;
    await db.profiles.put({ ...me, sharePrayers: !me.sharePrayers, updatedAt: now() });
  };
  const saveGoal = async () => {
    const n = Math.round(Number(goalInput));
    if (trip && n > 0) await db.trips.put({ ...trip, prayerGoal: n, updatedAt: now() });
    setEditGoal(false);
  };

  return (
    <section className="card card-dark">
      <div className="row-between">
        <h2 className="h2 light">Nos étoiles de prière</h2>
        <span className="gold small strong">{doneToday} / 5 aujourd’hui</span>
      </div>
      <p className="small soft">Mon suivi · {owner} · privé</p>
      <div className="stars">
        {PRAYERS.map((p, i) => {
          const on = isDone(p);
          return (
            <button key={p} className="star-btn" aria-pressed={on} aria-label={`${on ? 'Décocher' : 'Cocher'} ${p}`} onClick={() => toggle(p)}>
              <Icon name="star" size={34} fill={on ? '#D6B77A' : 'none'} stroke={on ? '#D6B77A' : '#9FC9C4'} />
              <span className="strong small">{p}</span>
              {times && <span className="tiny soft">{times[i].time}</span>}
            </button>
          );
        })}
      </div>
      <button className="share-toggle" aria-pressed={travelDay} onClick={toggleTravel}>
        <span>Jour de voyage</span><span className="gold strong">{travelDay ? 'Oui' : 'Non'}</span>
      </button>
      {travelDay && <p className="tiny soft">Indication personnelle : jour de trajet, où les prières peuvent être raccourcies ou regroupées selon votre pratique. Les étoiles se cochent et se comptent comme d’habitude.</p>}
      {stop && !method && <p className="tiny soft">Choisissez une méthode de calcul dans Mon profil pour afficher les horaires.</p>}
      {times && method && <p className="tiny soft">Horaires calculés sur l’iPhone pour {stop!.city} · méthode {METHODS[method].label}.</p>}

      {trip && (
        <div className="divider-gold">
          <div className="row-between">
            <span className="strong">Notre défi spirituel</span>
            <span className="gold small strong">{shared} / {goal} · {pct} %</span>
          </div>
          <div className="bar"><div style={{ width: `${pct}%` }} /></div>
          {goal > 0 && shared >= goal && (
            <p className="gold strong small">Objectif commun atteint, bravo à vous deux ! Trophée symbolique ajouté à votre voyage.</p>
          )}
          <button className="share-toggle" aria-pressed={!!me?.sharePrayers} onClick={toggleShare}>
            <span>Partager mes validations avec la jauge commune</span>
            <span className="gold strong">{me?.sharePrayers ? 'Activé' : 'Désactivé'}</span>
          </button>
          <p className="tiny soft">
            Seules les étoiles partagées comptent dans la jauge et sont envoyées à l’autre iPhone.{' '}
            {editGoal ? null : (
              <button className="link-btn" onClick={() => { setGoalInput(String(goal)); setEditGoal(true); }}>Modifier l’objectif</button>
            )}
          </p>
          {editGoal && (
            <div className="row gap">
              <input className="input-dark" type="number" inputMode="numeric" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} aria-label="Objectif commun" />
              <button className="btn btn-gold" onClick={saveGoal}>OK</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Historique personnel (privé) des derniers jours. */
export function PrayerHistory({ owner }: { owner: string }) {
  const marks = usePrayers();
  const mine = marks.filter((m) => m.traveler === owner && m.done);
  const byDay = new Map<string, number>();
  for (const m of mine) byDay.set(m.date, (byDay.get(m.date) ?? 0) + 1);
  const days = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
  if (!days.length) return <p className="muted small">Aucune étoile cochée pour l’instant.</p>;
  return (
    <ul className="history">
      {days.map(([d, n]) => (
        <li key={d}><span>{new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          <span className="gold-dark strong">{'★'.repeat(n)}<span className="faint">{'★'.repeat(5 - n)}</span></span></li>
      ))}
    </ul>
  );
}
