/**
 * Services en ligne GRATUITS et sans clé, utilisés seulement avec votre accord
 * (Mon profil → Services en ligne). Seules les coordonnées d'une ville sont envoyées.
 *  - Météo : Open-Meteo
 *  - Lieux (mosquées, halal) : OpenStreetMap via l'API Overpass
 * Et l'export des rappels vers le Calendrier iPhone (.ics), entièrement local.
 */
import type { Activity, Flight, Stay, Stop, Trip, PlaceKind } from './db';
import { prayerTimes } from './prayer';

export interface Weather { at: number; city: string; days: { date: string; code: number; tmax: number; tmin: number; rain: number }[] }

export async function fetchWeather(stop: Stop): Promise<Weather> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${stop.lat}&longitude=${stop.lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5`;
  const r = await fetch(u);
  if (!r.ok) throw new Error('Météo indisponible');
  const j = await r.json();
  const d = j.daily;
  const w: Weather = { at: Date.now(), city: stop.city, days: d.time.map((t: string, i: number) => ({ date: t, code: d.weather_code[i], tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], rain: d.precipitation_probability_max?.[i] ?? 0 })) };
  try { localStorage.setItem('gt-weather-' + stop.id, JSON.stringify(w)); } catch { /* stockage indisponible */ }
  return w;
}
export function cachedWeather(stopId: string): Weather | null {
  try { return JSON.parse(localStorage.getItem('gt-weather-' + stopId) ?? 'null'); } catch { return null; }
}
export function weatherLabel(code: number) {
  if (code === 0) return 'Ensoleillé';
  if (code <= 2) return 'Éclaircies';
  if (code === 3) return 'Couvert';
  if (code <= 48) return 'Brouillard';
  if (code <= 57) return 'Bruine';
  if (code <= 67) return 'Pluie';
  if (code <= 77) return 'Neige';
  if (code <= 82) return 'Averses';
  return 'Orages';
}

export interface OsmPlace { osmId: string; name: string; kind: PlaceKind; lat: number; lng: number; address?: string; dist: number }

export async function searchPlaces(lat: number, lng: number, kind: 'mosquee' | 'restaurant_halal', radius = 3000): Promise<OsmPlace[]> {
  const q = kind === 'mosquee'
    ? `nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${lat},${lng});`
    : `nwr["diet:halal"~"yes|only"](around:${radius},${lat},${lng});`;
  const body = `[out:json][timeout:20];(${q});out center 40;`;
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(body), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  if (!r.ok) throw new Error('Recherche indisponible pour le moment');
  const j = await r.json();
  return (j.elements as Array<{ type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }>)
    .map((e) => {
      const la = e.lat ?? e.center?.lat ?? lat, lo = e.lon ?? e.center?.lon ?? lng;
      const t = e.tags ?? {};
      return {
        osmId: `${e.type}/${e.id}`, name: t['name:fr'] || t.name || t['name:en'] || (kind === 'mosquee' ? 'Mosquée (sans nom)' : 'Établissement (sans nom)'),
        kind, lat: la, lng: lo, address: [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' ') || undefined,
        dist: haversine(lat, lng, la, lo)
      };
    })
    .sort((a, b) => a.dist - b.dist);
}
export function haversine(a: number, b: number, c: number, d: number) {
  const R = 6371000, r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const mapsLink = (lat: number, lng: number, name: string) => `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(name)}`;

/* ---------- Rappels .ics (Calendrier iPhone) ---------- */

const AIRPORT_TZ: [RegExp, string][] = [
  [/paris|cdg|orly/i, 'Europe/Paris'], [/muscat/i, 'Asia/Muscat'], [/doha/i, 'Asia/Qatar'],
  [/bangkok|samui|phuket|chiang|krabi/i, 'Asia/Bangkok'], [/dubai/i, 'Asia/Dubai'], [/istanbul/i, 'Europe/Istanbul']
];
export function tzForPlace(name: string, stops: Stop[], date: string) {
  for (const [re, tz] of AIRPORT_TZ) if (re.test(name)) return tz;
  const st = stops.find((s) => s.start <= date && date <= s.end && s.timeZone);
  return st?.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const dt = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
function addMin(date: string, time: string, min: number) {
  const [h, m] = time.split(':').map(Number);
  const base = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m + min));
  return { date: base.toISOString().slice(0, 10), time: base.toISOString().slice(11, 16) };
}
const inRest = (time: string, rest?: { start: string; end: string }) => {
  if (!rest) return false;
  return rest.start <= rest.end ? time >= rest.start && time < rest.end : time >= rest.start || time < rest.end;
};

export interface IcsOptions {
  flights: boolean; checkin?: boolean; tdac?: boolean; stays?: boolean; activities: boolean; bookings: boolean; prayers: boolean; challenge: boolean; photo: boolean;
  prayerMethod?: string; prayerOffset: number; challengeHour: string; photoHour: string; rest?: { start: string; end: string };
}

/** Fichier .ics : à ouvrir sur l'iPhone, « Tout ajouter » au Calendrier ; les alarmes fonctionnent application fermée. */
export function buildIcs(trip: Trip, stops: Stop[], flights: Flight[], stays: Stay[], acts: Activity[], o: IcsOptions) {
  const L: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gigand Travel//FR', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc('Gigand Travel · ' + trip.name)}`];
  let n = 0;
  const ev = (uid: string, title: string, date: string, time: string, tz: string, durMin: number, alarmMin: number | null, desc = '') => {
    if (alarmMin !== null && inRest(addMin(date, time, -alarmMin).time, o.rest)) alarmMin = null; // mode repos : pas d'alarme
    const end = addMin(date, time, durMin);
    L.push('BEGIN:VEVENT', `UID:${uid}@gigand-travel`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;TZID=${tz}:${dt(date, time)}`, `DTEND;TZID=${tz}:${dt(end.date, end.time)}`, `SUMMARY:${esc(title)}`);
    if (desc) L.push(`DESCRIPTION:${esc(desc)}`);
    if (alarmMin !== null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:-PT${alarmMin}M`, 'END:VALARM');
    L.push('END:VEVENT'); n++;
  };
  const days: string[] = [];
  for (let d = new Date(trip.startDate + 'T12:00:00Z'); d.toISOString().slice(0, 10) <= trip.endDate; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  if (o.flights) for (const f of flights) if (f.depTime && f.status !== 'annule') ev(`f-${f.id}`, `Vol ${f.number} · ${f.from} → ${f.to}`, f.date, f.depTime, tzForPlace(f.from, stops, f.date), 60, 180, [f.airline, f.bookingRef && 'Réf. ' + f.bookingRef, f.terminal && 'Terminal ' + f.terminal].filter(Boolean).join(' · '));
  if (o.checkin) for (const f of flights) if (f.depTime && f.status !== 'annule') {
    const tz = tzForPlace(f.from, stops, f.date);
    const at = addMin(f.date, f.depTime, -24 * 60);
    ev(`ci-${f.id}`, `Enregistrement en ligne · vol ${f.number}`, at.date, at.time, tz, 15, 0, `${f.airline} · ${f.from} → ${f.to}. L’enregistrement en ligne ouvre en général 24 à 48 h avant : vérifiez sur le site ou l’application de la compagnie.`);
  }
  if (o.tdac) {
    const first = stops.find((s) => /tha[iï]lande|thailand/i.test(s.country));
    if (first) {
      const at = addMin(first.start, '10:00', -2 * 24 * 60);
      ev(`tdac-${trip.id}`, 'Remplir la déclaration TDAC (Thaïlande)', at.date, '10:00', Intl.DateTimeFormat().resolvedOptions().timeZone, 15, 0, 'Obligatoire, gratuite, dans les 3 jours avant l’arrivée : https://tdac.immigration.go.th');
    }
  }
  if (o.stays) for (const s of stays) if (s.status !== 'annule') {
    const tz = tzForPlace(s.city ?? '', stops, s.checkIn);
    ev(`si-${s.id}`, `Arrivée · ${s.name}`, s.checkIn, s.arrivalTime ?? '14:00', tz, 30, 60, [s.address, s.bookingRef && 'Réf. ' + s.bookingRef].filter(Boolean).join(' · '));
    ev(`so-${s.id}`, `Départ · ${s.name}`, s.checkOut, s.departureTime ?? '11:00', tz, 30, 60);
  }
  if (o.activities) for (const a of acts) if (a.time && a.status !== 'annule') ev(`a-${a.id}`, a.title, a.date, a.time, tzForPlace('', stops, a.date), 60, 30, [a.address, a.note].filter(Boolean).join(' · '));
  if (o.bookings) {
    const todo = [...flights.map((f) => ({ id: f.id, date: f.date, s: f.status, t: `Vol ${f.number}` })), ...stays.map((s) => ({ id: s.id, date: s.checkIn, s: s.status, t: s.name })), ...acts.map((a) => ({ id: a.id, date: a.date, s: a.status, t: a.title }))]
      .filter((x) => x.s === 'a_reserver' || x.s === 'en_attente');
    for (const x of todo) { const r = addMin(x.date, '10:00', -7 * 24 * 60); ev(`r-${x.id}`, `À réserver : ${x.t}`, r.date, '10:00', Intl.DateTimeFormat().resolvedOptions().timeZone, 15, 0); }
  }
  for (const d of days) {
    const stop = stops.find((s) => s.start <= d && d <= s.end);
    const tz = stop?.timeZone || tzForPlace('', stops, d);
    if (o.challenge) ev(`c-${d}`, 'Gigand Travel · défi du jour', d, o.challengeHour, tz, 15, 0, 'Ouvrez Missions et défis pour découvrir le défi du jour (facultatif).');
    if (o.photo) ev(`p-${d}`, 'Gigand Travel · défi photo', d, o.photoHour, tz, 15, 0, 'Un défi photo facultatif vous attend dans Souvenirs.');
    if (o.prayers && o.prayerMethod && stop?.lat != null && stop.lng != null) {
      const times = prayerTimes(d, stop.lat, stop.lng, o.prayerMethod, tz);
      for (const t of times ?? []) {
        const at = addMin(d, t.time, o.prayerOffset);
        ev(`pr-${d}-${t.name}`, `${t.name} · ${stop.city}`, at.date, at.time, tz, 10, 0, 'Rappel facultatif. Horaire calculé sur l’iPhone : vérifiez auprès de la mosquée locale.');
      }
    }
  }
  L.push('END:VCALENDAR');
  return { text: L.map(fold).join('\r\n') + '\r\n', count: n };
}
function fold(line: string) {
  const out: string[] = [];
  let s = line;
  while (new TextEncoder().encode(s).length > 74) {
    let i = 74; while (new TextEncoder().encode(s.slice(0, i)).length > 74) i--;
    out.push(s.slice(0, i)); s = ' ' + s.slice(i);
  }
  out.push(s);
  return out.join('\r\n');
}
