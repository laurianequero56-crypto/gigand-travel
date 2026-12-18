import { useRef, useState } from 'react';
import { db, save, remove, uid, type Doc } from '../db';
import type { TripData } from '../data';
import { decryptBlob, encryptBlob } from '../media';
import { Card, Empty } from '../ui';

const CATS = ['Billets', 'Réservations', 'Confirmations', 'Assurances', 'Documents de voyage'];

export default function Docs({ data }: { data: TripData }) {
  const [adding, setAdding] = useState(false);
  const [opening, setOpening] = useState<Doc | null>(null);
  return (
    <>
      <Card>
        <h2 className="h2">Documents</h2>
        <p className="small">Billets, réservations, confirmations, assurances… enregistrés uniquement sur cet iPhone. Vous pouvez les protéger par un mot de passe (chiffrement AES-256) : sans lui, ils sont illisibles, et il ne peut pas être récupéré s’il est oublié.</p>
        <p className="tiny muted">Pensez à faire une sauvegarde (Mon profil) : elle inclut les documents, chiffrés s’ils sont protégés.</p>
        <button className="btn btn-primary" onClick={() => setAdding(true)}>+ Ajouter un document</button>
      </Card>
      {data.documents.length === 0 && <Empty>Aucun document.</Empty>}
      {CATS.map((c) => {
        const rows = data.documents.filter((d) => d.category === c);
        if (!rows.length) return null;
        return (
          <Card key={c}>
            <p className="label">{c}</p>
            {rows.map((d) => (
              <div key={d.id} className="list-row">
                <button className="grow left small" onClick={() => setOpening(d)}><strong>{d.name}</strong>{d.encrypted && <span className="tiny muted"> · protégé</span>}{d.note && <span className="block tiny muted">{d.note}</span>}</button>
                <button className="btn-text" onClick={async () => { if (confirm(`Supprimer « ${d.name} » ?`)) await remove(db.documents, d.id); }}>Supprimer</button>
              </div>
            ))}
          </Card>
        );
      })}
      {adding && <AddDoc tripId={data.trip.id} onClose={() => setAdding(false)} />}
      {opening && <OpenDoc d={opening} onClose={() => setOpening(null)} />}
    </>
  );
}

function AddDoc({ tripId, onClose }: { tripId: string; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [cat, setCat] = useState(CATS[0]);
  const [note, setNote] = useState('');
  const [protect, setProtect] = useState(false);
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [err, setErr] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const submit = async () => {
    if (!file) { setErr('Choisissez un fichier.'); return; }
    if (protect && (pass.length < 6 || pass !== pass2)) { setErr('Mot de passe : 6 caractères minimum, identique dans les deux champs.'); return; }
    const base = { id: uid(), tripId, name: name || file.name, category: cat, mime: file.type || 'application/octet-stream', note };
    if (protect) { const e = await encryptBlob(file, pass); await save(db.documents, { ...base, blob: e.blob, iv: e.iv, salt: e.salt, encrypted: true }); }
    else await save(db.documents, { ...base, blob: file, encrypted: false });
    onClose();
  };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Ajouter un document">
        <div className="sheet-head"><h2>Ajouter un document</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        <button className="btn" onClick={() => ref.current?.click()}>{file ? file.name : 'Choisir un fichier (PDF, image)'}</button>
        <input ref={ref} type="file" accept="application/pdf,image/*" hidden onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !name) setName(f.name.replace(/\.[^.]+$/, '')); }} />
        <label className="field"><span>Nom</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Catégorie</span><select value={cat} onChange={(e) => setCat(e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="field"><span>Note</span><input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="share-toggle light-toggle" aria-pressed={protect} onClick={() => setProtect((p) => !p)}><span>Protéger par un mot de passe</span><strong>{protect ? 'Oui' : 'Non'}</strong></button>
        {protect && (<>
          <label className="field"><span>Mot de passe (non enregistré)</span><input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
          <label className="field"><span>Confirmer</span><input type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} /></label>
        </>)}
        {err && <p className="error">{err}</p>}
        <button className="btn btn-primary" onClick={submit}>Enregistrer</button>
      </div>
    </div>
  );
}

function OpenDoc({ d, onClose }: { d: Doc; onClose: () => void }) {
  const [pass, setPass] = useState('');
  const [url, setUrl] = useState<string>();
  const [err, setErr] = useState('');
  const open = async () => {
    try {
      if (!d.blob) throw new Error('Fichier absent sur cet appareil.');
      const b = d.encrypted ? await decryptBlob(d.blob, pass, d.iv!, d.salt!, d.mime) : new Blob([d.blob], { type: d.mime });
      setUrl(URL.createObjectURL(b));
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="sheet-backdrop" onClick={() => { if (url) URL.revokeObjectURL(url); onClose(); }}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={d.name}>
        <div className="sheet-head"><h2>{d.name}</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        {d.encrypted && !url && (<label className="field"><span>Mot de passe du document</span><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} /></label>)}
        {!url && <button className="btn btn-primary" onClick={open}>{d.encrypted ? 'Déverrouiller' : 'Afficher'}</button>}
        {err && <p className="error">{err}</p>}
        {url && (d.mime.startsWith('image/') ? <img className="viewer-img" src={url} alt={d.name} /> : <a className="btn btn-primary" href={url} target="_blank" rel="noopener">Ouvrir le document</a>)}
      </div>
    </div>
  );
}
