import { useEffect, useRef, useState } from 'react';
import { db, save, remove, uid, VIAL_LABELS, type Photo, type PhotoKind, type Vial, type VialStatus } from '../db';
import { useGlobal, useSettings, useTripData, type TripData } from '../data';
import { compressPhoto } from '../media';
import { photoChallengeFor } from '../game';
import { Card, Empty, fmtDate, todayISO } from '../ui';
import Ceremony from './Ceremony';
import WorldMap from './WorldMap';
import { FinalOutputs } from './Outputs';

export function useObjectURL(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) { setUrl(undefined); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function Thumb({ p, onClick, size = 104 }: { p: Photo; onClick?: () => void; size?: number }) {
  const url = useObjectURL(p.blob);
  return (
    <button className="thumb" style={{ width: size, height: size }} onClick={onClick} aria-label={p.caption || 'Photo'}>
      {url ? <img src={url} alt={p.caption || ''} loading="lazy" /> : <span className="tiny muted">Photo absente</span>}
    </button>
  );
}

export default function Souvenirs() {
  const settings = useSettings();
  const data = useTripData(settings?.currentTripId);
  const [adding, setAdding] = useState<null | { kind: PhotoKind; caption?: string; refId?: string }>(null);
  const [viewing, setViewing] = useState<Photo | null>(null);
  const [vial, setVial] = useState<Vial | null>(null);
  const [ceremony, setCeremony] = useState(false);

  if (data === undefined || !settings) return null;
  if (!data) return <div className="page"><h1 className="display">Souvenirs</h1><Card><Empty>Créez d’abord un voyage dans Explorer.</Empty></Card></div>;
  const { trip } = data;
  const today = todayISO();
  const inTrip = today >= trip.startDate && today <= trip.endDate;
  const journal = data.photos.filter((p) => p.kind !== 'fiole' && p.kind !== 'hebergement');
  const byDay = new Map<string, Photo[]>();
  for (const p of journal) byDay.set(p.date, [...(byDay.get(p.date) ?? []), p]);
  const dayChoice = data.days.find((d) => d.date === today);
  const challenge = photoChallengeFor(today);

  return (
    <div className="page">
      <div className="row-between end">
        <div><p className="eyebrow">Notre carnet</p><h1 className="display">Souvenirs</h1></div>
        <button className="fab" aria-label="Ajouter des photos" onClick={() => setAdding({ kind: 'journal' })}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
        </button>
      </div>

      <div className="stack">
        {(inTrip || dayChoice) && (
          <section className="card card-dark">
            <p className="label light">Défi photo du jour · facultatif</p>
            <p className="title-serif light">{challenge}</p>
            {!dayChoice?.photo ? (
              <div className="grid2 top-gap">
                <button className="btn btn-gold" onClick={async () => { await save(db.days, { id: `${trip.id}|${today}`, tripId: trip.id, date: today, photo: 'accepte' }); setAdding({ kind: 'defi', caption: challenge }); }}>Relever le défi</button>
                <button className="btn btn-ghost" onClick={() => save(db.days, { id: `${trip.id}|${today}`, tripId: trip.id, date: today, photo: 'ignore' })}>Pas aujourd’hui</button>
              </div>
            ) : dayChoice.photo === 'ignore' ? <p className="small soft">Défi ignoré pour aujourd’hui. Aucun souci.</p>
              : dayChoice.photo === 'fait' ? <p className="small soft">Défi réalisé, photo ajoutée au journal.</p>
              : <button className="btn btn-gold" onClick={() => setAdding({ kind: 'defi', caption: challenge })}>Ajouter la photo du défi</button>}
          </section>
        )}

        <DayNotes data={data} owner={settings.owner!} />

        <section>
          <h2 className="h2">Journal photo</h2>
          {journal.length === 0 && <Card><Empty>Aucune photo pour l’instant. Touchez l’appareil photo pour en ajouter : elles sont classées par journée et compressées pour économiser l’espace.</Empty></Card>}
          {[...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([d, ps]) => (
            <div key={d} className="album-day">
              <h3 className="day-title">{fmtDate(d, true)} <span className="tiny muted">· {ps.length} photo{ps.length > 1 ? 's' : ''}</span></h3>
              <div className="album">{ps.map((p) => <Thumb key={p.id} p={p} onClick={() => setViewing(p)} />)}</div>
            </div>
          ))}
        </section>

        <Sands data={data} onEdit={setVial} />

        <WorldMap currentTripId={trip.id} />

        <Passport />

        <Card>
          <h2 className="h2">Fin du voyage</h2>
          {trip.closed ? (
            <p className="small">Voyage clôturé le {trip.closedAt ? new Date(trip.closedAt).toLocaleDateString('fr-FR') : '—'}. Vous pouvez relancer la cérémonie pour revoir le bilan.</p>
          ) : (
            <p className="small">La cérémonie se lance quand vous le décidez : un voyage n’est jamais clôturé automatiquement, même après sa date de fin.</p>
          )}
          <button className="btn btn-primary" onClick={() => setCeremony(true)}>{trip.closed ? 'Revoir la cérémonie' : 'Lancer la cérémonie de fin'}</button>
        </Card>

        <FinalOutputs data={data} />
      </div>

      {adding && <AddPhotos data={data} kind={adding.kind} caption={adding.caption} refId={adding.refId} onClose={() => setAdding(null)} />}
      {viewing && <PhotoViewer p={viewing} onClose={() => setViewing(null)} />}
      {vial && <VialSheet vial={vial} tripId={trip.id} onClose={() => setVial(null)} />}
      {ceremony && <Ceremony data={data} onClose={() => setCeremony(false)} />}
    </div>
  );
}

function AddPhotos({ data, kind, caption: cap, refId, onClose }: { data: TripData; kind: PhotoKind; caption?: string; refId?: string; onClose: () => void }) {
  const today = todayISO();
  const def = today >= data.trip.startDate && today <= data.trip.endDate ? today : data.trip.startDate;
  const [files, setFiles] = useState<File[]>([]);
  const [date, setDate] = useState(def);
  const stopOf = (d: string) => data.stops.find((s) => s.start <= d && d <= s.end)?.city ?? '';
  const [place, setPlace] = useState(stopOf(def));
  const [caption, setCaption] = useState(cap ?? '');
  const [anecdote, setAnecdote] = useState('');
  const [busy, setBusy] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.click(); }, []);
  const submit = async () => {
    for (let i = 0; i < files.length; i++) {
      setBusy(`Compression ${i + 1} / ${files.length}…`);
      try {
        const p = await compressPhoto(files[i]);
        await save(db.photos, { id: uid(), tripId: data.trip.id, date, kind, refId, place, caption, anecdote, ...p });
      } catch { /* image illisible : on passe */ }
    }
    if (kind === 'defi') await save(db.days, { id: `${data.trip.id}|${today}`, tripId: data.trip.id, date: today, photo: 'fait' });
    onClose();
  };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Ajouter des photos">
        <div className="sheet-head"><h2>{kind === 'defi' ? 'Photo du défi' : 'Ajouter des photos'}</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        <button className="btn" onClick={() => ref.current?.click()}>{files.length ? `${files.length} photo(s) choisie(s)` : 'Choisir les photos'}</button>
        <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        <label className="field"><span>Date</span><input type="date" value={date} onChange={(e) => { setDate(e.target.value); setPlace(stopOf(e.target.value) || place); }} /></label>
        <label className="field"><span>Lieu</span><input value={place} onChange={(e) => setPlace(e.target.value)} /></label>
        <label className="field"><span>Légende</span><input value={caption} onChange={(e) => setCaption(e.target.value)} /></label>
        <label className="field"><span>Anecdote</span><textarea rows={3} value={anecdote} onChange={(e) => setAnecdote(e.target.value)} /></label>
        <button className="btn btn-primary" disabled={!files.length || !!busy} onClick={submit}>{busy || 'Enregistrer'}</button>
      </div>
    </div>
  );
}

function PhotoViewer({ p, onClose }: { p: Photo; onClose: () => void }) {
  const url = useObjectURL(p.blob);
  const [caption, setCaption] = useState(p.caption ?? '');
  const [anecdote, setAnecdote] = useState(p.anecdote ?? '');
  const [place, setPlace] = useState(p.place ?? '');
  const [date, setDate] = useState(p.date);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Photo">
        <div className="sheet-head"><h2>Souvenir</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        {url && <img className="viewer-img" src={url} alt={caption} />}
        <label className="field"><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Lieu</span><input value={place} onChange={(e) => setPlace(e.target.value)} /></label>
        <label className="field"><span>Légende</span><input value={caption} onChange={(e) => setCaption(e.target.value)} /></label>
        <label className="field"><span>Anecdote</span><textarea rows={3} value={anecdote} onChange={(e) => setAnecdote(e.target.value)} /></label>
        <div className="sheet-actions">
          <button className="btn btn-danger" onClick={async () => { if (confirm('Supprimer cette photo ?')) { await remove(db.photos, p.id); onClose(); } }}>Supprimer</button>
          <button className="btn btn-primary" onClick={async () => { await save(db.photos, { ...p, caption, anecdote, place, date }); onClose(); }}>Enregistrer</button>
        </div>
      </div>
    </div>
  );
}

export function VialSvg({ status, size = 56 }: { status: VialStatus; size?: number }) {
  const full = status === 'collectee';
  return (
    <svg width={size} height={size * 1.7} viewBox="0 0 56 96" aria-hidden="true">
      <rect x="20" y="4" width="16" height="10" rx="2" fill="#B08A57" />
      <path d="M18 14 H38 V20 Q46 26 46 38 V82 Q46 92 36 92 H20 Q10 92 10 82 V38 Q10 26 18 20 Z" fill="#FFFFFF" stroke="#244C48" strokeWidth="2" />
      {full && <path d="M12 56 Q28 48 44 56 V82 Q44 90 36 90 H20 Q12 90 12 82 Z" fill="#E3C995" />}
      {full && <path d="M12 70 Q28 64 44 70 V82 Q44 90 36 90 H20 Q12 90 12 82 Z" fill="#D6B77A" />}
      <path d="M16 30 Q14 50 16 70" stroke="#DDF2ED" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Sands({ data, onEdit }: { data: TripData; onEdit: (v: Vial) => void }) {
  const g = useGlobal();
  const vialFor = (stopId: string) => data.vials.find((v) => v.stopId === stopId);
  const total = (g?.vials ?? []).filter((v) => v.status === 'collectee').length;
  return (
    <section>
      <h2 className="h2">Les Sables du Monde</h2>
      <p className="small">Une fiole par destination, seulement là où c’est légal et autorisé. Collection totale : {total} fiole{total > 1 ? 's' : ''}.</p>
      {data.stops.length === 0 ? <Empty>Ajoutez des étapes au voyage pour créer leurs fioles.</Empty> : (
        <div className="shelf">
          {data.stops.map((s) => {
            const v = vialFor(s.id) ?? { id: `${data.trip.id}|${s.id}`, tripId: data.trip.id, stopId: s.id, place: s.city, country: s.country, status: 'a_collecter' as VialStatus, updatedAt: 0 };
            return (
              <button key={s.id} className="vial" onClick={() => onEdit(v)} aria-label={`Fiole ${s.city} : ${VIAL_LABELS[v.status]}`}>
                <VialSvg status={v.status} />
                <span className="tiny strong">{s.city}</span>
                <span className="tiny muted">{VIAL_LABELS[v.status]}</span>
              </button>
            );
          })}
        </div>
      )}
      <p className="tiny muted top-gap">Ne prélevez jamais de sable dans un espace protégé ou là où la réglementation l’interdit (renseignez-vous sur place, certaines plages et îles l’interdisent). La fiole virtuelle peut se débloquer avec une simple photo de la plage.</p>
    </section>
  );
}

function VialSheet({ vial, tripId, onClose }: { vial: Vial; tripId: string; onClose: () => void }) {
  const [status, setStatus] = useState<VialStatus>(vial.status);
  const [date, setDate] = useState(vial.date ?? todayISO());
  const [anecdote, setAnecdote] = useState(vial.anecdote ?? '');
  const [file, setFile] = useState<File | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const existing = useTripData(tripId)?.photos.find((p) => p.id === vial.photoId);
  const submit = async () => {
    let photoId = vial.photoId;
    if (file) {
      const p = await compressPhoto(file);
      photoId = uid();
      await save(db.photos, { id: photoId, tripId, date, kind: 'fiole', refId: vial.id, caption: `Fiole · ${vial.place}`, ...p });
    }
    await save(db.vials, { ...vial, status, date, anecdote, photoId });
    onClose();
  };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Fiole ${vial.place}`}>
        <div className="sheet-head"><h2>Fiole · {vial.place}</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        <p className="small muted">{vial.country}</p>
        <div className="segmented wrap">
          {(Object.keys(VIAL_LABELS) as VialStatus[]).map((s) => <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{VIAL_LABELS[s]}</button>)}
        </div>
        <label className="field"><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Anecdote</span><textarea rows={3} value={anecdote} onChange={(e) => setAnecdote(e.target.value)} /></label>
        {existing && <Thumb p={existing} size={120} />}
        <button className="btn" onClick={() => ref.current?.click()}>{file ? 'Photo choisie ✓' : existing ? 'Changer la photo de la fiole' : 'Photo de notre vraie fiole (facultatif)'}</button>
        <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button className="btn btn-primary" onClick={submit}>Enregistrer</button>
      </div>
    </div>
  );
}

function Passport() {
  const g = useGlobal();
  if (!g) return null;
  const closed = g.trips.filter((t) => t.closed).sort((a, b) => a.startDate.localeCompare(b.startDate));
  return (
    <section className="passport-section">
      <h2 className="h2">Notre passeport</h2>
      {closed.length === 0 ? <p className="small muted">Chaque voyage clôturé ajoute une page tamponnée à votre passeport.</p> : (
        <div className="stamps">
          {closed.map((t) => (
            <div key={t.id} className="stamp" aria-label={`Tampon ${t.name}`}>
              <span className="tiny strong">{t.countries || t.name}</span>
              <span className="tiny">{t.startDate.slice(0, 7).split('-').reverse().join('/')}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Carnet écrit du jour : privé par défaut, partageable. Les notes partagées vont dans le magazine. */
function DayNotes({ data, owner }: { data: TripData; owner: string }) {
  const today = todayISO();
  const [date, setDate] = useState(today >= data.trip.startDate && today <= data.trip.endDate ? today : data.trip.startDate);
  const id = `${data.trip.id}|${owner}|${date}`;
  const mine = data.notes.find((n) => n.id === id);
  const [text, setText] = useState(mine?.text ?? '');
  const [shared, setShared] = useState(mine?.shared ?? false);
  const [saved, setSaved] = useState(false);
  // Changement de date : on recharge la note de ce jour (sans écraser la saisie en cours).
  useEffect(() => { setText(mine?.text ?? ''); setShared(mine?.shared ?? false); setSaved(false); }, [id]);
  const others = data.notes.filter((n) => n.date === date && n.traveler !== owner && n.shared && n.text.trim());
  const store = async (sh = shared) => { await save(db.notes, { id, tripId: data.trip.id, traveler: owner, date, text, shared: sh }); setSaved(true); };
  return (
    <Card>
      <div className="row-between"><h2 className="h2">Mon carnet du jour</h2><input type="date" className="select" value={date} aria-label="Date" onChange={(e) => setDate(e.target.value)} /></div>
      <textarea className="note-area" rows={4} value={text} placeholder="Quelques lignes sur la journée…" aria-label="Mon carnet du jour" onChange={(e) => { setText(e.target.value); setSaved(false); }} />
      <button className="share-toggle light-toggle" aria-pressed={shared} onClick={() => { setShared(!shared); store(!shared); }}>
        <span>Partager cette note (bilan et magazine)</span><strong>{shared ? 'Oui' : 'Non, privée'}</strong>
      </button>
      <button className="btn btn-primary" onClick={() => store()}>{saved ? 'Enregistré ✓' : 'Enregistrer'}</button>
      {others.map((n) => <p key={n.id} className="note small"><strong>{n.traveler} :</strong> {n.text}</p>)}
    </Card>
  );
}
