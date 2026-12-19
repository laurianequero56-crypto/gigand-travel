import { useRef, useState } from 'react';
import {
  db, save, remove, uid, now, DIFF_XP, FAMILY_LABELS, MISSION_STATUS,
  type Family, type Mission, type MissionStatus, type Difficulty
} from '../db';
import { useGlobal, useSettings, useTripData } from '../data';
import { useTripFacts } from '../facts';
import { SUGGESTIONS, dailyMission, globalStats, levelFor, suggestionToMission, tripBadges, LEVEL_STEP, type Badge } from '../game';
import { compressPhoto } from '../media';
import { Card, Empty, FormSheet, Icon, todayISO, type FieldDef } from '../ui';
import { Celebration, Chest } from './Celebration';
import { THAI_MISSIONS } from '../info';
import Jeux from './Jeux';

const FAMILY_COLORS: Record<Family, string> = {
  exploration: '#42AFA9', complicite: '#D98A8A', culture: '#D6B77A', depassement: '#244C48', delire: '#E3A33B', spiritualite: '#7FA7C9'
};
const FAMILY_ICONS: Record<Family, string> = {
  exploration: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  complicite: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  culture: 'M4 10h16M6 10v8M10 10v8M14 10v8M18 10v8M3 20h18M12 3l9 5H3z',
  depassement: 'M4 20l6-12 4 7 2-3 4 8z',
  delire: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  spiritualite: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'
};

const missionFields: FieldDef[] = [
  { key: 'title', label: 'Mission', required: true },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'family', label: 'Famille', type: 'select', options: (Object.keys(FAMILY_LABELS) as Family[]).map((f) => ({ value: f, label: FAMILY_LABELS[f] })) },
  { key: 'difficulty', label: 'Difficulté', type: 'select', options: [{ value: 'facile', label: 'Facile (30 XP)' }, { value: 'moyen', label: 'Moyenne (50 XP)' }, { value: 'difficile', label: 'Difficile (80 XP)' }] }
];

export default function Missions() {
  const settings = useSettings();
  const data = useTripData(settings?.currentTripId);
  const tf = useTripFacts(data);
  const [scope, setScope] = useState<'trip' | 'global' | 'jeux'>('trip');
  const [fam, setFam] = useState<Family | 'toutes'>('toutes');
  const [sheet, setSheet] = useState<null | { kind: 'edit'; m?: Mission } | { kind: 'done'; m: Mission } | { kind: 'view'; m: Mission }>(null);
  const [celebrate, setCelebrate] = useState<string | null>(null);

  if (data === undefined || !settings) return null;
  if (!data || !tf) return <div className="page"><h1 className="display">Missions et défis</h1><Card><Empty>Créez d’abord un voyage dans Explorer.</Empty></Card></div>;
  const { trip, missions } = data;
  const xp = tf.xp;
  const lvl = levelFor(xp);
  const done = missions.filter((m) => m.status === 'terminee').length;
  const daily = dailyMission(missions, todayISO());
  const shown = missions.filter((m) => fam === 'toutes' || m.family === fam);

  const loadSuggestions = async () => {
    const existing = new Set(missions.map((m) => m.title));
    const t = now();
    const rows = SUGGESTIONS.filter((s) => !existing.has(s.title)).map((s, i) => suggestionToMission(s, trip.id, `${trip.id}-m-${i}-${uid().slice(0, 6)}`, t));
    await db.missions.bulkPut(rows);
  };
  const thai = /tha[iï]|qatar|doha/i.test(trip.countries + ' ' + data.stops.map((x) => x.country).join(' '));
  const thaiLeft = THAI_MISSIONS.filter((t) => !missions.some((m) => m.title === t.title));
  const loadThai = async () => {
    const t = now();
    await db.missions.bulkPut(thaiLeft.map((x, i) => ({ id: `${trip.id}-th-${i}-${uid().slice(0, 6)}`, tripId: trip.id, family: x.family as Family, title: x.title, description: x.description, difficulty: x.difficulty as Difficulty, xp: DIFF_XP[x.difficulty as Difficulty], status: 'a_faire' as const, updatedAt: t })));
  };
  const setStatus = async (m: Mission, st: MissionStatus) => {
    if (st === 'terminee') { setSheet({ kind: 'done', m }); return; }
    // Repasser une mission « terminée » à « à faire » retire ses points : jamais de double gain.
    if (m.status === 'terminee' && !confirm('Annuler la validation ? Les points de cette mission seront retirés.')) return;
    await save(db.missions, { ...m, status: st, completedAt: undefined });
    setSheet(null);
  };

  return (
    <div className="page">
      <p className="eyebrow">L’aventure</p>
      <h1 className="display">Missions et défis</h1>
      <div className="segmented" role="group" aria-label="Progression">
        <button aria-pressed={scope === 'trip'} onClick={() => setScope('trip')}>Ce voyage</button>
        <button aria-pressed={scope === 'global'} onClick={() => setScope('global')}>Progression</button>
        <button aria-pressed={scope === 'jeux'} onClick={() => setScope('jeux')}>Jeux</button>
      </div>

      {scope === 'jeux' ? <Jeux players={tf.profiles.map((p) => p.name)} /> : scope === 'global' ? <GlobalProgress /> : (
        <div className="stack">
          <section className="card card-dark row gap">
            <Ring value={lvl.into} max={LEVEL_STEP} label={`${xp}`} sub="XP" />
            <div className="grow">
              <p className="label light">{trip.name}</p>
              <p className="title-serif light">Niveau {lvl.n} · {lvl.name}</p>
              <p className="small soft">{done} / {missions.length} missions terminées · {lvl.toNext} XP avant le niveau suivant</p>
            </div>
          </section>

          {daily && (
            <section className="card dashed">
              <p className="label">Défi du jour</p>
              <p className="title-serif">{daily.title}</p>
              <p className="small">{FAMILY_LABELS[daily.family]} · +{daily.xp} XP{daily.family === 'spiritualite' ? ' · facultatif' : ''}</p>
              <div className="row gap top-gap"><button className="btn btn-primary" onClick={() => setSheet({ kind: 'done', m: daily })}>Défi relevé</button><span className="tiny muted">À relever quand vous voulez, ou pas du tout.</span></div>
            </section>
          )}

          {missions.length === 0 ? (
            <Card>
              <p className="strong">Aucune mission pour ce voyage.</p>
              <p className="small muted">Chargez les missions suggérées (vous pourrez en retirer), ou créez les vôtres.</p>
              <div className="row gap wrap top-gap">
                <button className="btn btn-primary" onClick={loadSuggestions}>Charger les {SUGGESTIONS.length} missions suggérées</button>
                <button className="btn" onClick={() => setSheet({ kind: 'edit' })}>Créer une mission</button>
              </div>
            </Card>
          ) : (
            <>
              <div className="chips">
                {(['toutes', ...Object.keys(FAMILY_LABELS)] as (Family | 'toutes')[]).map((f) => (
                  <button key={f} className={fam === f ? 'chip on' : 'chip'} onClick={() => setFam(f)}>
                    {f !== 'toutes' && <span className="dot" style={{ background: FAMILY_COLORS[f] }} />}{f === 'toutes' ? 'Toutes' : FAMILY_LABELS[f]}
                  </button>
                ))}
              </div>
              {thai && thaiLeft.length > 0 && (
                <button className="card dashed left" onClick={loadThai}>
                  <span className="label">Nouveau</span>
                  <span className="title-serif block">Ajouter {thaiLeft.length} missions spéciales Thaïlande &amp; Doha</span>
                  <span className="small">Mango sticky rice, bateau longtail, marché de nuit, souq Waqif…</span>
                </button>
              )}
              <div className="row-between"><h2 className="h2">Missions du séjour</h2><button className="btn-text" onClick={() => setSheet({ kind: 'edit' })}>+ Créer</button></div>
              {shown.map((m) => (
                <article key={m.id} className="mission">
                  <button className="row gap grow left" onClick={() => setSheet({ kind: 'view', m })}>
                    <span className="mission-ico" style={{ background: m.status === 'terminee' ? '#DDF2ED' : '#F5EBDD' }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#244C48" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d={FAMILY_ICONS[m.family]} /></svg>
                    </span>
                    <span className="grow">
                      <span className="tiny muted strong upper">{FAMILY_LABELS[m.family]} · {m.difficulty}</span>
                      <span className="block strong">{m.title}</span>
                      <span className="tiny gold-dark strong">+{m.xp} XP · {MISSION_STATUS[m.status]}</span>
                    </span>
                  </button>
                  <button className={`round-check ${m.status === 'terminee' ? 'on' : ''}`} aria-label={m.status === 'terminee' ? 'Mission terminée' : `Valider ${m.title}`}
                    onClick={() => m.status === 'terminee' ? setSheet({ kind: 'view', m }) : setSheet({ kind: 'done', m })}>
                    <Icon name="check" size={20} stroke={m.status === 'terminee' ? '#fff' : '#C9BBA3'} />
                  </button>
                </article>
              ))}
              <p className="tiny muted">Les points ne sont ajoutés qu’à la validation, une seule fois par mission.</p>
            </>
          )}

          <Rewards badges={tf.badges} />
        </div>
      )}

      {sheet?.kind === 'edit' && (
        <FormSheet title={sheet.m ? 'Modifier la mission' : 'Nouvelle mission'} fields={missionFields}
          initial={sheet.m ? { ...sheet.m } : { family: 'exploration', difficulty: 'facile' }} onClose={() => setSheet(null)}
          onDelete={sheet.m ? async () => { await remove(db.missions, sheet.m!.id); setSheet(null); } : undefined}
          onSave={async (v) => {
            const d = (v.difficulty as Difficulty) ?? 'facile';
            await save(db.missions, { status: 'a_faire', ...(sheet.m ?? {}), ...(v as Partial<Mission>), xp: DIFF_XP[d], id: sheet.m?.id ?? uid(), tripId: trip.id, custom: sheet.m?.custom ?? true } as Mission);
            setSheet(null);
          }} />
      )}
      {sheet?.kind === 'view' && (
        <MissionView m={missions.find((x) => x.id === sheet.m.id) ?? sheet.m} onClose={() => setSheet(null)} onStatus={setStatus} onEdit={(m) => setSheet({ kind: 'edit', m })} />
      )}
      {sheet?.kind === 'done' && (
        <CompleteSheet m={sheet.m} tripId={trip.id} travelers={tf.profiles.map((p) => p.id)} onClose={() => setSheet(null)}
          onDone={(m) => { setSheet(null); setCelebrate(`+${m.xp} XP · ${m.title}`); }} />
      )}
      {celebrate && <Celebration title="Mission accomplie !" text={celebrate} onClose={() => setCelebrate(null)} />}
    </div>
  );
}

export function Ring({ value, max, label, sub }: { value: number; max: number; label: string; sub: string }) {
  const c = 2 * Math.PI * 40;
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label={`${label} ${sub}`} className="ring">
      <circle cx="48" cy="48" r="40" fill="none" stroke="rgba(245,235,221,.18)" strokeWidth="9" />
      <circle cx="48" cy="48" r="40" fill="none" stroke="#D6B77A" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(c * value) / max} ${c}`} transform="rotate(-90 48 48)" />
      <text x="48" y="48" fontSize="22" fontWeight="700" fill="#F5EBDD" textAnchor="middle" fontFamily="ui-serif, Georgia, serif">{label}</text>
      <text x="48" y="64" fontSize="10" fill="#D6B77A" textAnchor="middle">{sub}</text>
    </svg>
  );
}

function MissionView({ m, onClose, onStatus, onEdit }: { m: Mission; onClose: () => void; onStatus: (m: Mission, s: MissionStatus) => void; onEdit: (m: Mission) => void }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={m.title}>
        <div className="sheet-head"><h2>{m.title}</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        <p className="small">{FAMILY_LABELS[m.family]} · {m.difficulty} · +{m.xp} XP</p>
        {m.description && <p>{m.description}</p>}
        {m.status === 'terminee' && <p className="note">Terminée{m.completedBy?.length ? ` par ${m.completedBy.join(' et ')}` : ''}{m.completedAt ? ` le ${new Date(m.completedAt).toLocaleDateString('fr-FR')}` : ''}.{m.anecdote ? ` « ${m.anecdote} »` : ''}</p>}
        <div className="segmented">
          {(Object.keys(MISSION_STATUS) as MissionStatus[]).map((s) => (
            <button key={s} aria-pressed={m.status === s} onClick={() => m.status !== s && onStatus(m, s)}>{MISSION_STATUS[s]}</button>
          ))}
        </div>
        <button className="btn" onClick={() => onEdit(m)}>Modifier ou supprimer</button>
      </div>
    </div>
  );
}

function CompleteSheet({ m, tripId, travelers, onClose, onDone }: { m: Mission; tripId: string; travelers: string[]; onClose: () => void; onDone: (m: Mission) => void }) {
  const [who, setWho] = useState<string[]>(travelers);
  const [anecdote, setAnecdote] = useState(m.anecdote ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const submit = async () => {
    setBusy(true);
    const cur = (await db.missions.get(m.id)) ?? m;
    if (cur.status === 'terminee') { onClose(); return; } // déjà validée : pas de double gain
    if (file) {
      const p = await compressPhoto(file);
      await save(db.photos, { id: uid(), tripId, date: todayISO(), kind: 'mission', refId: m.id, caption: m.title, anecdote, ...p });
    }
    const updated = { ...cur, status: 'terminee' as const, completedAt: Date.now(), completedBy: who, anecdote };
    await save(db.missions, updated);
    onDone(updated);
  };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Valider la mission">
        <div className="sheet-head"><h2>Valider la mission</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        <p className="strong">{m.title} · +{m.xp} XP</p>
        <p className="small muted">Ne validez que si la mission a vraiment été réalisée.</p>
        <p className="label">Réalisée par</p>
        <div className="row gap wrap">
          {travelers.map((t) => (
            <button key={t} className={who.includes(t) ? 'chip on' : 'chip'} aria-pressed={who.includes(t)} onClick={() => setWho((w) => w.includes(t) ? w.filter((x) => x !== t) : [...w, t])}>{t}</button>
          ))}
        </div>
        <label className="field"><span>Anecdote (facultatif)</span><textarea rows={3} value={anecdote} onChange={(e) => setAnecdote(e.target.value)} /></label>
        <button className="btn" onClick={() => fileRef.current?.click()}>{file ? 'Photo choisie ✓' : 'Ajouter une photo (facultatif)'}</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button className="btn btn-primary" disabled={busy || !who.length} onClick={submit}>{busy ? 'Enregistrement…' : 'Mission accomplie'}</button>
      </div>
    </div>
  );
}

/** Badges + coffres : un coffre apparaît pour chaque badge réellement débloqué. */
export function Rewards({ badges }: { badges: Badge[] }) {
  const data = useTripData(useSettings()?.currentTripId);
  const [reveal, setReveal] = useState<Badge | null>(null);
  const opened = new Set((data?.chests ?? []).filter((c) => c.opened).map((c) => c.id));
  const key = (b: Badge) => `${data?.trip.id}|${b.key}`;
  const closed = badges.filter((b) => b.ok && !opened.has(key(b)));
  const open = async (b: Badge) => { await db.chests.put({ id: key(b), opened: true, updatedAt: now() }); setReveal(b); };
  return (
    <>
      {closed.length > 0 && (
        <section className="stack">
          <h2 className="h2">Coffres à ouvrir</h2>
          {closed.map((b) => (
            <button key={b.key} className="chest-card" onClick={() => open(b)}>
              <Chest openState={false} />
              <span className="grow left"><span className="title-serif block">Coffre débloqué</span><span className="small">Touchez pour l’ouvrir</span></span>
            </button>
          ))}
        </section>
      )}
      <h2 className="h2">Badges &amp; trophées</h2>
      <div className="badges">
        {badges.map((b) => (
          <div key={b.key} className={`badge ${b.ok ? 'ok' : ''}`} title={b.desc}>
            <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" fill={b.ok ? (b.scope === 'spirituel' ? '#1F6B66' : '#244C48') : '#F5EBDD'} stroke="#D6B77A" strokeWidth="2" /><path d="M22 11l3.2 6.6 7.2 1-5.2 5 1.2 7.2L22 27.4l-6.4 3.4 1.2-7.2-5.2-5 7.2-1z" fill={b.ok ? '#D6B77A' : '#D9CBB3'} /></svg>
            <span className="tiny strong">{b.name}</span>
            <span className="tiny muted">{b.ok ? (b.scope === 'individuel' ? 'Individuel' : b.scope === 'spirituel' ? 'Symbolique' : 'Commun') : b.desc}</span>
          </div>
        ))}
      </div>
      {reveal && <Celebration title={reveal.name} text={`${reveal.desc}. Ajouté à votre passeport de voyage.`} chest onClose={() => setReveal(null)} />}
    </>
  );
}

function GlobalProgress() {
  const g = useGlobal();
  if (!g) return null;
  const trophies = g.trips.reduce((n, t) => n + tripBadges({
    trip: t, stops: g.stops.filter((s) => s.tripId === t.id), missions: g.missions.filter((m) => m.tripId === t.id),
    photos: g.photos.filter((p) => p.tripId === t.id && p.kind !== 'hebergement'), vials: g.vials.filter((v) => v.tripId === t.id),
    sharedPrayers: 0, prayerGoal: 0, answers: g.answers.filter((a) => a.tripId === t.id), travelers: []
  }).filter((b) => b.ok).length, 0);
  const s = globalStats({ ...g, tripTrophies: trophies });
  const lvl = levelFor(s.xp);
  const items: [string, number][] = [['voyages clôturés', s.trips], ['pays découverts', s.countries], ['missions réalisées', s.missions], ['défis accomplis', s.challenges], ['expériences tentées', s.experiences], ['trophées obtenus', s.trophies], ['photos souvenirs', s.photos], ['fioles de sable', s.vials]];
  return (
    <div className="stack">
      <section className="card card-dark row gap">
        <Ring value={lvl.into} max={LEVEL_STEP} label={`${s.xp}`} sub="XP total" />
        <div className="grow"><p className="label light">Tous nos voyages</p><p className="title-serif light">Niveau {lvl.n} · {lvl.name}</p><p className="small soft">Cette progression n’est jamais remise à zéro.</p></div>
      </section>
      <div className="grid2">
        {items.map(([l, n]) => <div key={l} className="stat"><strong>{n}</strong><span className="tiny muted">{l}</span></div>)}
      </div>
      <p className="tiny muted">Les pays comptent une fois le voyage clôturé lors de la cérémonie de fin. Les trophées spirituels symboliques s’affichent dans chaque voyage.</p>
      <XpNote />
    </div>
  );
}
const XpNote = () => <p className="tiny muted">Un nouveau niveau tous les {LEVEL_STEP} XP.</p>;
