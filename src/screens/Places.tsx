import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { db, save, remove, uid, VERIF_LABELS, type Place, type PlaceKind, type Verification } from '../db';
import { useSettings, type TripData } from '../data';
import { haversine, mapsLink, searchPlaces, type OsmPlace } from '../services';
import { Card, Empty, FormSheet, safeUrl, type FieldDef } from '../ui';

const KIND_LABELS: Record<PlaceKind, string> = { mosquee: 'Mosquée', restaurant_halal: 'Restaurant halal', autre: 'Autre lieu' };
const placeFields: FieldDef[] = [
  { key: 'name', label: 'Nom', required: true },
  { key: 'kind', label: 'Type', type: 'select', options: (Object.keys(KIND_LABELS) as PlaceKind[]).map((k) => ({ value: k, label: KIND_LABELS[k] })) },
  { key: 'verification', label: 'Niveau d’information (halal)', type: 'select', options: (Object.keys(VERIF_LABELS) as Verification[]).map((k) => ({ value: k, label: VERIF_LABELS[k] })) },
  { key: 'address', label: 'Adresse' },
  { key: 'link', label: 'Lien', type: 'url' },
  { key: 'lat', label: 'Latitude (facultatif)', type: 'number', step: 'any' },
  { key: 'lng', label: 'Longitude (facultatif)', type: 'number', step: 'any' },
  { key: 'note', label: 'Note', type: 'textarea' }
];

export default function Places({ data }: { data: TripData }) {
  const settings = useSettings();
  const online = !!settings?.onlineServices;
  const stops = data.stops.filter((s) => s.lat != null && s.lng != null);
  const [stopId, setStopId] = useState(stops[0]?.id ?? '');
  const [kind, setKind] = useState<'mosquee' | 'restaurant_halal'>('mosquee');
  const [results, setResults] = useState<OsmPlace[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState<Partial<Place> | null>(null);
  const stop = stops.find((s) => s.id === stopId);

  const search = async () => {
    if (!stop) return;
    setBusy(true); setErr(''); setResults(null);
    try { setResults(await searchPlaces(stop.lat!, stop.lng!, kind)); }
    catch (e) { setErr((e as Error).message + '. Vérifiez la connexion ou réessayez plus tard.'); }
    setBusy(false);
  };
  const keep = async (r: OsmPlace) => {
    await save(db.places, {
      id: 'osm-' + r.osmId.replace('/', '-') + '-' + data.trip.id, tripId: data.trip.id, name: r.name, kind: r.kind, lat: r.lat, lng: r.lng, address: r.address,
      verification: r.kind === 'restaurant_halal' ? 'utilisateurs' : 'non_verifie', source: 'osm',
      note: 'Source : OpenStreetMap (informations saisies par des contributeurs, non vérifiées par Gigand Travel).'
    });
  };

  return (
    <>
      <Card>
        <h2 className="h2">Mosquées et restaurants halal</h2>
        <p className="small">Pour les restaurants, le niveau d’information est toujours affiché : certification vérifiée, déclaré par l’établissement, communiqué par des utilisateurs, ou non vérifié. L’application n’affirme jamais qu’un lieu est certifié sans preuve.</p>
        <button className="btn" onClick={() => setEdit({ kind: 'restaurant_halal', verification: 'non_verifie', source: 'manuel' })}>+ Ajouter un lieu manuellement</button>
      </Card>

      {online ? (
        <Card>
          <p className="label">Rechercher autour d’une étape (OpenStreetMap)</p>
          {stops.length === 0 ? <Empty>Ajoutez des coordonnées à vos étapes pour rechercher autour.</Empty> : (
            <>
              <div className="row gap wrap">
                <select className="select" value={stopId} onChange={(e) => setStopId(e.target.value)} aria-label="Étape">{stops.map((s) => <option key={s.id} value={s.id}>{s.city}</option>)}</select>
                <select className="select" value={kind} onChange={(e) => setKind(e.target.value as 'mosquee')} aria-label="Type">
                  <option value="mosquee">Mosquées</option><option value="restaurant_halal">Restaurants halal</option>
                </select>
                <button className="btn btn-primary" disabled={busy} onClick={search}>{busy ? 'Recherche…' : 'Rechercher'}</button>
              </div>
              <p className="tiny muted">Rayon de 3 km autour du centre de l’étape. Données ouvertes saisies par des contributeurs : à vérifier sur place.</p>
              {err && <p className="error">{err}</p>}
              {results && results.length === 0 && <Empty>Aucun résultat dans OpenStreetMap ici. Vous pouvez ajouter un lieu manuellement.</Empty>}
              {results?.slice(0, 20).map((r) => (
                <div key={r.osmId} className="list-row">
                  <span className="grow small"><strong>{r.name}</strong><span className="block tiny muted">{(r.dist / 1000).toFixed(1)} km{r.address ? ' · ' + r.address : ''}{r.kind === 'restaurant_halal' ? ' · ' + VERIF_LABELS.utilisateurs : ''}</span></span>
                  <a className="btn" href={mapsLink(r.lat, r.lng, r.name)} target="_blank" rel="noopener noreferrer">Plans</a>
                  <button className="btn" onClick={() => keep(r)} disabled={data.places.some((p) => p.id.startsWith('osm-' + r.osmId.replace('/', '-')))}>{data.places.some((p) => p.id.startsWith('osm-' + r.osmId.replace('/', '-'))) ? 'Gardé' : 'Garder'}</button>
                </div>
              ))}
            </>
          )}
        </Card>
      ) : (
        <Card><p className="small">La recherche et la carte utilisent des services en ligne gratuits (OpenStreetMap). Activez-les dans Mon profil → Services en ligne. Les lieux enregistrés restent consultables hors connexion.</p></Card>
      )}

      {online && data.places.some((p) => p.lat != null) && <PlacesMap places={data.places} />}

      <div className="row-between"><h2 className="h2">Nos lieux enregistrés</h2></div>
      {data.places.length === 0 && <Empty>Aucun lieu enregistré.</Empty>}
      {data.places.map((p) => (
        <button key={p.id} className="list-card col" onClick={() => setEdit(p)}>
          <span className="row-between"><strong>{p.name}</strong><span className="tiny muted">{KIND_LABELS[p.kind]}</span></span>
          {p.kind !== 'mosquee' && <span className={`pill verif-${p.verification}`}>{VERIF_LABELS[p.verification]}</span>}
          {p.address && <span className="tiny muted">{p.address}</span>}
          {stop && p.lat != null && <span className="tiny muted">{(haversine(stop.lat!, stop.lng!, p.lat, p.lng!) / 1000).toFixed(1)} km de {stop.city}</span>}
          {p.note && <span className="tiny muted">{p.note}</span>}
        </button>
      ))}
      {edit && (
        <FormSheet title={edit.id ? 'Modifier le lieu' : 'Nouveau lieu'} fields={placeFields} initial={edit as Record<string, unknown>} onClose={() => setEdit(null)}
          onDelete={edit.id ? async () => { await remove(db.places, edit.id!); setEdit(null); } : undefined}
          onSave={async (v) => { await save(db.places, { source: 'manuel', ...edit, ...(v as Partial<Place>), id: edit.id ?? uid(), tripId: data.trip.id } as Place); setEdit(null); }}
          extra={edit.lat != null && edit.lng != null ? <a className="btn" href={mapsLink(edit.lat, edit.lng, edit.name ?? '')} target="_blank" rel="noopener noreferrer">Ouvrir dans Plans</a>
            : safeUrl(edit.link) ? <a className="btn" href={safeUrl(edit.link)} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a> : undefined} />
      )}
    </>
  );
}

function PlacesMap({ places }: { places: Place[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const pts = places.filter((p) => p.lat != null && p.lng != null);
    const map = L.map(ref.current, { attributionControl: true, zoomControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    const group = L.featureGroup(pts.map((p) => L.circleMarker([p.lat!, p.lng!], { radius: 9, color: '#244C48', weight: 2, fillColor: p.kind === 'mosquee' ? '#42AFA9' : '#D6B77A', fillOpacity: 1 }).bindPopup(p.name))).addTo(map);
    map.fitBounds(group.getBounds().pad(0.3), { maxZoom: 15 });
    return () => { map.remove(); };
  }, [places]);
  return <div ref={ref} className="map" role="region" aria-label="Carte des lieux enregistrés" />;
}
