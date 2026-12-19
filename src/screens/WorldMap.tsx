/**
 * Notre carte du monde : les lieux de nos voyages Gigand Travel + les lieux déjà visités avant.
 * Dessinée sur l'iPhone à partir de données cartographiques libres (Natural Earth), consultable hors ligne.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath, geoGraticule10, type GeoPermissibleObjects } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { db, save, remove, uid } from '../db';
import { useGlobal } from '../data';
import { placeLabels } from '../outputs';

const W = 358, H = 220;
type Pt = { id: string; city: string; country: string; lat: number; lng: number; kind: 'courant' | 'termine' | 'avant'; tripId?: string; start?: string };
const COLORS = { courant: '#D6B77A', termine: '#1F6B66', avant: '#D98A8A' };

export default function WorldMap({ currentTripId }: { currentTripId?: string }) {
  const g = useGlobal();
  const [land, setLand] = useState<GeoPermissibleObjects | null>(null);
  const [zoom, setZoom] = useState(true);
  const [adding, setAdding] = useState<null | { lat: number; lng: number }>(null);
  const [pick, setPick] = useState(false);
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [showList, setShowList] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    import('world-atlas/land-50m.json').then((m) => {
      const topo = (m.default ?? m) as unknown as Topology;
      setLand(feature(topo, topo.objects.land) as unknown as GeoPermissibleObjects);
    });
  }, []);

  const trips = useMemo(() => (g?.trips ?? []).filter((t) => t.closed || t.id === currentTripId), [g, currentTripId]);
  const pts: Pt[] = useMemo(() => [
    ...(g?.visited ?? []).map((v) => ({ id: v.id, city: v.city, country: v.country, lat: v.lat, lng: v.lng, kind: 'avant' as const })),
    ...(g?.stops ?? []).filter((s) => s.lat != null && s.lng != null && trips.some((t) => t.id === s.tripId))
      .map((s) => ({ id: s.id, city: s.city, country: s.country, lat: s.lat!, lng: s.lng!, kind: (s.tripId === currentTripId ? 'courant' : 'termine') as Pt['kind'], tripId: s.tripId, start: s.start }))
  ], [g, trips, currentTripId]);
  const countries = new Set(pts.map((p) => p.country.trim().toLowerCase()).filter(Boolean));

  const projection = useMemo(() => {
    const p = geoNaturalEarth1();
    if (zoom && pts.length && !pick) {
      p.fitExtent([[30, 28], [W - 30, H - 28]], { type: 'MultiPoint', coordinates: pts.map((s) => [s.lng, s.lat]) });
      if (p.scale() > 2600) p.scale(2600);
    } else p.fitSize([W, H], { type: 'Sphere' });
    return p;
  }, [zoom, pts, pick]);
  const path = geoPath(projection);
  const xy = pts.map((p) => projection([p.lng, p.lat]) ?? [-99, -99]);
  const labels = zoom && !pick ? placeLabels(pts.map((p, i) => ({ x: xy[i][0], y: xy[i][1], w: p.city.length * 5.6, h: 10 })), 7, { w: W, h: H }) : [];

  const onTap = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pick || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const ll = projection.invert?.([((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]);
    if (ll) { setAdding({ lng: ll[0], lat: ll[1] }); setPick(false); }
  };
  const saveVisited = async () => {
    if (!adding || !city.trim()) return;
    await save(db.visited, { id: uid(), city: city.trim(), country: country.trim(), lat: Math.round(adding.lat * 1000) / 1000, lng: Math.round(adding.lng * 1000) / 1000 });
    setAdding(null); setCity(''); setCountry(''); setZoom(true);
  };

  if (!g) return null;
  return (
    <section className="card worldmap">
      <div className="row-between">
        <h2 className="h2">Notre carte du monde</h2>
        {!pick && !adding && <button className="btn-text" onClick={() => setZoom((z) => !z)}>{zoom ? 'Voir le monde' : 'Zoomer'}</button>}
      </div>
      {pick && <p className="note small">Touchez la carte à l’endroit du lieu visité.</p>}
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className={`map-svg ${pick ? 'picking' : ''}`} onClick={onTap}
        role="img" aria-label={`Carte des lieux visités : ${pts.map((p) => p.city).join(', ')}`}>
        <rect width={W} height={H} rx="14" fill="#DDF2ED" />
        <path d={path({ type: 'Sphere' }) ?? ''} fill="#CFEAE5" />
        <path d={path(geoGraticule10()) ?? ''} fill="none" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="0.5" />
        {land && <path d={path(land) ?? ''} fill="#F5EBDD" stroke="#D9CBB3" strokeWidth="0.5" />}
        {trips.map((t) => {
          const ts = pts.filter((p) => p.tripId === t.id).sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
          if (ts.length < 2) return null;
          return <path key={t.id} d={path({ type: 'LineString', coordinates: ts.map((s) => [s.lng, s.lat]) }) ?? ''} fill="none" stroke={t.id === currentTripId ? '#42AFA9' : '#1F6B66'} strokeWidth="1.6" strokeDasharray="4 3" />;
        })}
        {pts.map((p, i) => <circle key={p.id} cx={xy[i][0]} cy={xy[i][1]} r={zoom && !pick ? 4.5 : 3.2} fill={COLORS[p.kind]} stroke="#244C48" strokeWidth="1.4" />)}
        {labels.map((l, i) => (
          <text key={pts[i].id} x={l.x} y={l.y + 8.5} fontSize="9.5" fontWeight="600" fill="#244C48" stroke="#F5EBDD" strokeWidth="3" paintOrder="stroke">{pts[i].city}</text>
        ))}
        {adding && (() => { const a = projection([adding.lng, adding.lat]); return a ? <circle cx={a[0]} cy={a[1]} r="5" fill="#D98A8A" stroke="#fff" strokeWidth="2" /> : null; })()}
      </svg>
      <p className="tiny muted">
        {pts.length} lieux · {countries.size} pays · <span style={{ color: COLORS.courant }}>●</span> voyage en cours
        {trips.some((t) => t.closed) && <> · <span style={{ color: COLORS.termine }}>●</span> voyages Gigand Travel</>}
        {(g.visited ?? []).length > 0 && <> · <span style={{ color: COLORS.avant }}>●</span> déjà visités</>}
      </p>

      {adding ? (
        <div className="stack-tight gap-s">
          <label className="field"><span>Ville ou lieu</span><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ex. : Lisbonne" /></label>
          <label className="field"><span>Pays</span><input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Ex. : Portugal" /></label>
          <div className="row gap"><button className="btn" onClick={() => setAdding(null)}>Annuler</button><button className="btn btn-primary grow" onClick={saveVisited}>Ajouter à la carte</button></div>
        </div>
      ) : (
        <div className="row gap wrap">
          <button className="btn" onClick={() => { setPick((x) => !x); setZoom(false); }}>{pick ? 'Annuler' : '+ Lieu déjà visité'}</button>
          {(g.visited ?? []).length > 0 && <button className="btn-text" onClick={() => setShowList((x) => !x)}>Lieux déjà visités ({g.visited.length}) {showList ? '▲' : '▼'}</button>}
        </div>
      )}
      {showList && (g.visited ?? []).map((v) => (
        <div key={v.id} className="list-row">
          <span className="grow small"><strong>{v.city}</strong> <span className="muted">· {v.country}</span></span>
          <button className="btn-text" onClick={async () => { if (confirm(`Retirer ${v.city} de la carte ?`)) await remove(db.visited, v.id); }}>Retirer</button>
        </div>
      ))}
    </section>
  );
}
