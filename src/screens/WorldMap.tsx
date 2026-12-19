/**
 * Notre carte du monde : tous les lieux de tous nos voyages, dessinée sur l'iPhone
 * à partir de données cartographiques libres (Natural Earth), consultable hors ligne.
 */
import { useEffect, useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath, geoGraticule10, type GeoPermissibleObjects } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { useGlobal } from '../data';

const W = 358, H = 210;

export default function WorldMap({ currentTripId }: { currentTripId?: string }) {
  const g = useGlobal();
  const [land, setLand] = useState<GeoPermissibleObjects | null>(null);
  const [zoom, setZoom] = useState(true);
  useEffect(() => {
    // Chargé à la demande (et gardé hors ligne par l'application).
    import('world-atlas/land-50m.json').then((m) => {
      const topo = (m.default ?? m) as unknown as Topology;
      setLand(feature(topo, topo.objects.land) as unknown as GeoPermissibleObjects);
    });
  }, []);

  const trips = useMemo(() => (g?.trips ?? []).filter((t) => t.closed || t.id === currentTripId), [g, currentTripId]);
  const stops = useMemo(() => (g?.stops ?? []).filter((s) => s.lat != null && s.lng != null && trips.some((t) => t.id === s.tripId)), [g, trips]);
  const countries = new Set(stops.map((s) => s.country.trim().toLowerCase()).filter(Boolean));

  const projection = useMemo(() => {
    const p = geoNaturalEarth1();
    if (zoom && stops.length) {
      const pts: GeoPermissibleObjects = { type: 'MultiPoint', coordinates: stops.map((s) => [s.lng!, s.lat!]) };
      p.fitExtent([[36, 30], [W - 36, H - 30]], pts);
      if (p.scale() > 2600) p.scale(2600);
    } else {
      p.fitSize([W, H], { type: 'Sphere' });
    }
    return p;
  }, [zoom, stops]);
  const path = geoPath(projection);

  if (!g) return null;
  return (
    <section className="card worldmap">
      <div className="row-between">
        <h2 className="h2">Notre carte du monde</h2>
        <button className="btn-text" onClick={() => setZoom((z) => !z)}>{zoom ? 'Voir le monde' : 'Zoomer'}</button>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="map-svg" role="img" aria-label={`Carte des lieux visités : ${stops.map((s) => s.city).join(', ')}`}>
        <rect width={W} height={H} rx="14" fill="#DDF2ED" />
        <path d={path({ type: 'Sphere' }) ?? ''} fill="#CFEAE5" />
        <path d={path(geoGraticule10()) ?? ''} fill="none" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="0.5" />
        {land && <path d={path(land) ?? ''} fill="#F5EBDD" stroke="#D9CBB3" strokeWidth="0.5" />}
        {trips.map((t) => {
          const ts = stops.filter((s) => s.tripId === t.id).sort((a, b) => a.start.localeCompare(b.start));
          if (ts.length < 2) return null;
          const line = path({ type: 'LineString', coordinates: ts.map((s) => [s.lng!, s.lat!]) });
          return <path key={t.id} d={line ?? ''} fill="none" stroke={t.id === currentTripId ? '#42AFA9' : '#1F6B66'} strokeWidth="1.6" strokeDasharray="4 3" />;
        })}
        {stops.map((s) => {
          const xy = projection([s.lng!, s.lat!]);
          if (!xy) return null;
          const cur = s.tripId === currentTripId;
          return (
            <g key={s.id}>
              <circle cx={xy[0]} cy={xy[1]} r={zoom ? 5 : 3.5} fill={cur ? '#D6B77A' : '#1F6B66'} stroke="#244C48" strokeWidth="1.5" />
              {zoom && <text x={xy[0] > W * 0.72 ? xy[0] - 8 : xy[0] + 8} y={xy[1] + 4} textAnchor={xy[0] > W * 0.72 ? 'end' : 'start'} fontSize="10" fontWeight="600" fill="#244C48" stroke="#F5EBDD" strokeWidth="3" paintOrder="stroke">{s.city}</text>}
            </g>
          );
        })}
      </svg>
      <p className="tiny muted">
        {stops.length} lieu{stops.length > 1 ? 'x' : ''} · {countries.size} pays · <span className="gold-dark">●</span> voyage en cours{trips.some((t) => t.closed) ? ' · ● voyages terminés' : ''}. Chaque nouveau voyage clôturé ajoute ses points.
      </p>
    </section>
  );
}
