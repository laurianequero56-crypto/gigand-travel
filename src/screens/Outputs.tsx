import { useState } from 'react';
import { db, save } from '../db';
import type { TripData } from '../data';
import { buildMagazine, drawPassport, drawPoster, loadPack, passportPdf, posterPdf, POSTER_SIZES } from '../outputs';
import { shareBlob } from '../sync';
import { Card } from '../ui';
import { useObjectURL } from './Souvenirs';

type Result = { blob: Blob; name: string; type: string; label: string };

export function FinalOutputs({ data }: { data: TripData }) {
  const [phrase, setPhrase] = useState(data.trip.phrase ?? '');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState('');
  const slug = data.trip.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim();

  const run = async (label: string, fn: () => Promise<Result>) => {
    setErr(''); setBusy(label);
    try {
      if (phrase !== (data.trip.phrase ?? '')) await save(db.trips, { ...data.trip, phrase });
      setResult(await fn());
    } catch (e) { setErr('Génération impossible : ' + (e as Error).message); }
    setBusy('');
  };
  const poster = (f: keyof typeof POSTER_SIZES, label: string) => run(label, async () => ({ blob: await drawPoster(await loadPack(data.trip.id), f), name: `Affiche ${slug} ${label}.jpg`, type: 'image/jpeg', label }));

  return (
    <Card>
      <h2 className="h2">Nos trois souvenirs</h2>
      <p className="small">Créés sur l’iPhone à partir de vos photos, missions et trophées. Idéal après la cérémonie de fin, mais disponible à tout moment.</p>
      <label className="field"><span>Phrase souvenir</span><input value={phrase} placeholder="Notre plus belle aventure, ensemble." onChange={(e) => setPhrase(e.target.value)} /></label>
      <p className="label top-gap">Affiche</p>
      <div className="grid2">
        <button className="btn" disabled={!!busy} onClick={() => run('A4 à imprimer', async () => ({ blob: await posterPdf(await loadPack(data.trip.id)), name: `Affiche ${slug} A4.pdf`, type: 'application/pdf', label: 'Affiche A4' }))}>A4 (PDF)</button>
        <button className="btn" disabled={!!busy} onClick={() => poster('carre', 'carrée')}>Carrée</button>
        <button className="btn" disabled={!!busy} onClick={() => poster('telephone', 'téléphone')}>Format téléphone</button>
        <button className="btn" disabled={!!busy} onClick={() => run('Page de passeport', async () => ({ blob: await drawPassport(await loadPack(data.trip.id)), name: `Passeport ${slug}.jpg`, type: 'image/jpeg', label: 'Page de passeport' }))}>Page de passeport</button>
      </div>
      <p className="label top-gap">Magazine et passeport</p>
      <div className="grid2">
        <button className="btn btn-primary" disabled={!!busy} onClick={() => run('Magazine', async () => ({ blob: await buildMagazine(await loadPack(data.trip.id)), name: `Magazine ${slug}.pdf`, type: 'application/pdf', label: 'Magazine PDF' }))}>Magazine PDF</button>
        <button className="btn" disabled={!!busy} onClick={() => run('Passeport complet', async () => {
          const r = await passportPdf();
          if (!r.pages) throw new Error('aucun voyage clôturé pour l’instant');
          return { blob: r.blob, name: 'Passeport Gigand Travel.pdf', type: 'application/pdf', label: `Passeport complet (${r.pages} page${r.pages > 1 ? 's' : ''})` };
        })}>Passeport complet</button>
      </div>
      {busy && <p className="note" role="status">Création en cours : {busy}…</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {result && <Preview r={result} onClose={() => setResult(null)} />}
    </Card>
  );
}

function Preview({ r, onClose }: { r: Result; onClose: () => void }) {
  const url = useObjectURL(r.blob);
  const isImg = r.type.startsWith('image/');
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={r.label}>
        <div className="sheet-head"><h2>{r.label}</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        {isImg && url && <img className="viewer-img" src={url} alt={r.label} />}
        {!isImg && url && <a className="btn" href={url} target="_blank" rel="noopener">Ouvrir l’aperçu du PDF</a>}
        <p className="tiny muted">{(r.blob.size / 1024 / 1024).toFixed(1)} Mo · le bouton ci-dessous ouvre le partage iPhone : Enregistrer dans Fichiers, Imprimer, AirDrop…</p>
        <button className="btn btn-primary" onClick={() => shareBlob(r.blob, r.name, r.type)}>Enregistrer / partager / imprimer</button>
      </div>
    </div>
  );
}
