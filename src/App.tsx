import { useEffect, useRef, useState } from 'react';
import { db, patchSettings, now, type Profile } from './db';
import { useProfiles, useSettings, useTrips } from './data';
import { Icon } from './ui';
import { importMerge, readImportFile } from './sync';
import Home from './screens/Home';
import Explorer from './screens/Explorer';
import Missions from './screens/Missions';
import Souvenirs from './screens/Souvenirs';
import ProfileScreen from './screens/Profile';

export type Tab = 'accueil' | 'explorer' | 'missions' | 'souvenirs' | 'profil';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'accueil', label: 'Accueil', icon: 'home' },
  { id: 'explorer', label: 'Explorer', icon: 'explore' },
  { id: 'missions', label: 'Missions', icon: 'flag' },
  { id: 'souvenirs', label: 'Souvenirs', icon: 'photo' },
  { id: 'profil', label: 'Mon profil', icon: 'user' }
];

export default function App() {
  const settings = useSettings();
  const profiles = useProfiles();
  const trips = useTrips();
  const [tab, setTab] = useState<Tab>('accueil');
  const mainRef = useRef<HTMLElement>(null);

  // Demande à iOS de conserver les données (stockage persistant), si possible.
  useEffect(() => { navigator.storage?.persist?.().catch(() => undefined); }, []);
  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [tab]);

  // Choisit automatiquement un voyage en cours s'il n'y en a pas de sélectionné.
  useEffect(() => {
    if (!settings || !trips.length) return;
    const cur = trips.find((t) => t.id === settings.currentTripId);
    if (!cur) {
      const active = trips.find((t) => !t.archived) ?? trips[0];
      patchSettings({ currentTripId: active.id });
    }
  }, [settings, trips]);

  if (settings === undefined) return <div className="splash">Gigand Travel</div>;
  if (!settings.owner || !profiles.some((p) => p.id === settings.owner)) return <Onboarding profiles={profiles} />;

  const go = (t: Tab) => setTab(t);
  return (
    <div className="app">
      <main ref={mainRef} className="main">
        {tab === 'accueil' && <Home go={go} />}
        {tab === 'explorer' && <Explorer />}
        {tab === 'missions' && <Missions />}
        {tab === 'souvenirs' && <Souvenirs />}
        {tab === 'profil' && <ProfileScreen />}
      </main>
      <nav className="tabbar" aria-label="Navigation principale">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Premier lancement : qui sommes-nous, et qui utilise cet iPhone ? */
function Onboarding({ profiles }: { profiles: Profile[] }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const create = async () => {
    const names = [a.trim(), b.trim()].filter(Boolean);
    if (names.length < 1) { setMsg('Indiquez au moins un prénom.'); return; }
    for (const n of names) {
      if (!(await db.profiles.get(n))) await db.profiles.put({ id: n, name: n, sharePrayers: false, updatedAt: now() });
    }
    setMsg('');
  };
  const onFile = async (f?: File) => {
    if (!f) return;
    try {
      const r = await importMerge(await readImportFile(f));
      setMsg(`Fichier importé : ${r.added} éléments ajoutés.`);
    } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <div className="onboard">
      <p className="eyebrow">Bienvenue dans</p>
      <h1 className="display">Gigand Travel</h1>
      <p>Votre carnet de voyage à deux. Tout est enregistré sur cet iPhone, sans compte ni abonnement.</p>

      {profiles.length === 0 ? (
        <>
          <div className="card">
            <h2 className="h2">Les deux voyageurs</h2>
            <label className="field"><span>Prénom 1</span><input value={a} onChange={(e) => setA(e.target.value)} autoComplete="off" /></label>
            <label className="field"><span>Prénom 2</span><input value={b} onChange={(e) => setB(e.target.value)} autoComplete="off" /></label>
            <button className="btn btn-primary wide" onClick={create}>Continuer</button>
          </div>
          <div className="card">
            <h2 className="h2">Vous avez déjà un fichier ?</h2>
            <p className="muted">Fichier de voyage, sauvegarde ou fichier envoyé par l’autre iPhone.</p>
            <button className="btn wide" onClick={() => fileRef.current?.click()}>Importer un fichier</button>
            <input ref={fileRef} type="file" accept=".zip,.json,application/zip,application/json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
        </>
      ) : (
        <div className="card">
          <h2 className="h2">Qui utilise cet iPhone ?</h2>
          <p className="muted">Votre suivi de prière et vos réponses personnelles seront liés à ce profil, et resteront privés.</p>
          <div className="grid2">
            {profiles.map((p) => (
              <button key={p.id} className="who" onClick={() => patchSettings({ owner: p.id })}>
                <span className="avatar">{p.name[0]}</span>{p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {msg && <p className="note" role="status">{msg}</p>}
    </div>
  );
}
