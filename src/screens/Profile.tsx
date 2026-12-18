import { useRef, useState } from 'react';
import { db, now, patchSettings, type Profile as P } from '../db';
import { useProfiles, useSettings, useTripData } from '../data';
import { buildBundle, fileStamp, findDuplicates, importMerge, parseBundle, restoreAll, shareOrDownload, wipeAll } from '../sync';
import { METHODS, qiblaBearing } from '../prayer';
import { Card, FormSheet, todayISO, type FieldDef } from '../ui';
import { PrayerHistory } from './PrayerCard';

const profileFields: FieldDef[] = [
  { key: 'food', label: 'Préférences alimentaires' },
  { key: 'activities', label: 'Activités préférées' },
  { key: 'interests', label: 'Centres d’intérêt' },
  { key: 'rhythm', label: 'Rythme souhaité', placeholder: 'Tranquille, équilibré, intense…' },
  { key: 'lodging', label: 'Hébergement préféré' },
  { key: 'info', label: 'Informations utiles', type: 'textarea' }
];

export default function Profile() {
  const settings = useSettings();
  const profiles = useProfiles();
  const trip = useTripData(settings?.currentTripId);
  const [edit, setEdit] = useState<P | null>(null);
  const [msg, setMsg] = useState('');
  const [mode, setMode] = useState<'merge' | 'restore'>('merge');
  const fileRef = useRef<HTMLInputElement>(null);
  const [heading, setHeading] = useState<number | null>(null);
  if (!settings) return null;
  const owner = settings.owner!;

  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
  const today = todayISO();
  const stop = trip?.stops.find((s) => s.start <= today && today <= s.end && s.lat != null) ?? trip?.stops.find((s) => s.lat != null);

  const doExport = async (kind: 'sauvegarde' | 'partage') => {
    try {
      const b = await buildBundle(kind);
      const ok = await shareOrDownload(b, `gigand-${kind}-${owner}-${fileStamp()}.json`);
      if (ok) setMsg(kind === 'sauvegarde' ? 'Sauvegarde créée. Rangez-la dans Fichiers > iCloud Drive.' : 'Fichier prêt : ouvrez-le sur l’autre iPhone avec « Importer et fusionner ».');
    } catch (e) { setMsg('Export impossible : ' + (e as Error).message); }
  };
  const onFile = async (f?: File) => {
    if (!f) return;
    try {
      const b = parseBundle(await f.text());
      if (mode === 'restore') {
        if (!confirm('Restaurer remplace TOUTES les données de cet iPhone par celles du fichier. Continuer ?')) return;
        await restoreAll(b);
        setMsg('Restauration terminée.');
      } else {
        const r = await importMerge(b);
        setMsg(`Fusion terminée : ${r.added} ajoutés, ${r.updated} mis à jour, ${r.kept} déjà à jour.`);
      }
    } catch (e) { setMsg((e as Error).message); }
    if (fileRef.current) fileRef.current.value = '';
  };
  const dupCheck = async () => {
    const d = findDuplicates((await db.activities.toArray()));
    if (!d.length) { setMsg('Aucun doublon trouvé.'); return; }
    if (confirm(`${d.length} activité(s) en double trouvée(s) (même jour, même titre). Supprimer les doublons ?`)) {
      for (const r of d) await db.activities.put({ ...r, deleted: true, updatedAt: now() });
      setMsg(`${d.length} doublon(s) supprimé(s).`);
    }
  };
  const wipe = async () => {
    if (!confirm('Supprimer définitivement toutes les données de cet iPhone ? Faites d’abord une sauvegarde.')) return;
    if (!confirm('Dernière confirmation : tout sera effacé de cet iPhone.')) return;
    await wipeAll();
    location.reload();
  };
  const startCompass = async () => {
    const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    try {
      if (DOE.requestPermission && (await DOE.requestPermission()) !== 'granted') { setMsg('Accès à la boussole refusé.'); return; }
      window.addEventListener('deviceorientation', (e) => {
        const h = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
        if (h != null) setHeading(h);
      });
    } catch { setMsg('Boussole indisponible sur cet appareil.'); }
  };
  const qibla = stop ? qiblaBearing(stop.lat!, stop.lng!) : null;

  return (
    <div className="page">
      <p className="eyebrow">Réglages</p>
      <h1 className="display">Mon profil</h1>
      <div className="stack">
        {!standalone && (
          <Card><p className="strong">Installer l’application</p><p className="small">Dans Safari : bouton Partager → « Sur l’écran d’accueil ». Utilisez ensuite toujours l’icône : Safari et l’application ne partagent pas leurs données.</p></Card>
        )}

        <Card>
          <h2 className="h2">Qui utilise cet iPhone ?</h2>
          <div className="grid2">
            {profiles.map((p) => (
              <button key={p.id} className={`who ${p.id === owner ? 'on' : ''}`} aria-pressed={p.id === owner}
                onClick={() => { if (p.id !== owner && confirm(`Passer au profil de ${p.name} sur cet iPhone ?`)) patchSettings({ owner: p.id }); }}>
                <span className="avatar">{p.name[0]}</span>{p.name}
              </button>
            ))}
          </div>
          <p className="tiny muted">Le suivi de prière reste lié à ce profil et privé tant que vous ne le partagez pas.</p>
        </Card>

        <Card>
          <h2 className="h2">Préférences de voyage</h2>
          {profiles.map((p) => (
            <button key={p.id} className="list-row btn-row" onClick={() => setEdit(p)}>
              <span className="grow left"><strong>{p.name}</strong><span className="block tiny muted">{[p.food, p.rhythm, p.activities].filter(Boolean).join(' · ') || 'À compléter'}</span></span>
              <span className="small">Modifier</span>
            </button>
          ))}
        </Card>

        <Card dark>
          <h2 className="h2 light">Prière</h2>
          <label className="field dark"><span>Méthode de calcul des horaires</span>
            <select value={settings.prayerMethod ?? ''} onChange={(e) => patchSettings({ prayerMethod: e.target.value || undefined })}>
              <option value="">— Ne pas afficher d’horaires —</option>
              {Object.entries(METHODS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
          </label>
          <p className="tiny soft">Calcul fait sur l’iPhone, sans Internet, selon l’étape du jour et son fuseau horaire. Vérifiez auprès de la mosquée locale en cas de doute.</p>
          {qibla != null && (
            <div className="qibla">
              <p className="small">Qibla depuis {stop!.city} : <strong className="gold">{Math.round(qibla)}°</strong> par rapport au nord.</p>
              {heading == null ? <button className="btn btn-gold" onClick={startCompass}>Activer la boussole</button> : (
                <div className="compass" aria-label="Boussole Qibla">
                  <div className="needle" style={{ transform: `rotate(${qibla - heading}deg)` }} />
                  <span className="tiny soft">Pointez le haut de l’iPhone vers l’aiguille dorée.</span>
                </div>
              )}
            </div>
          )}
          <h3 className="label light top-gap">Mon historique (privé)</h3>
          <PrayerHistory owner={owner} />
        </Card>

        <Card>
          <h2 className="h2">Rappels</h2>
          <p className="small">Les notifications automatiques ne sont pas disponibles dans cette version : sur iPhone, elles demandent un serveur. L’export des rappels vers votre Calendrier iPhone arrive en version 2.</p>
        </Card>

        <Card>
          <h2 className="h2">Nos données</h2>
          <div className="note-box small">
            <strong>Stockées uniquement sur cet iPhone.</strong> Aucune synchronisation automatique avec l’autre téléphone : pour partager, envoyez un fichier (AirDrop, Messages) et importez-le de l’autre côté. Dernière sauvegarde : {settings.lastBackup ? new Date(settings.lastBackup).toLocaleString('fr-FR') : 'jamais'}.
          </div>
          <div className="grid2 top-gap">
            <button className="btn btn-primary" onClick={() => doExport('partage')}>Envoyer à l’autre iPhone</button>
            <button className="btn btn-teal" onClick={() => { setMode('merge'); fileRef.current?.click(); }}>Importer et fusionner</button>
            <button className="btn" onClick={() => doExport('sauvegarde')}>Sauvegarder</button>
            <button className="btn" onClick={() => { setMode('restore'); fileRef.current?.click(); }}>Restaurer</button>
            <button className="btn" onClick={dupCheck}>Vérifier les doublons</button>
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button className="btn btn-danger wide top-gap" onClick={wipe}>Supprimer toutes les données…</button>
          {msg && <p className="note" role="status">{msg}</p>}
        </Card>
        <p className="tiny muted center">Gigand Travel · version 1</p>
      </div>
      {edit && (
        <FormSheet title={`Préférences de ${edit.name}`} fields={profileFields} initial={{ ...edit }} onClose={() => setEdit(null)}
          onSave={async (v) => {
            const cur = (await db.profiles.get(edit.id)) ?? edit;
            await db.profiles.put({ ...cur, ...(v as Partial<P>), id: cur.id, name: cur.name, sharePrayers: cur.sharePrayers, updatedAt: now() });
            setEdit(null);
          }} />
      )}
    </div>
  );
}
