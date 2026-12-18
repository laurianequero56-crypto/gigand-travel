/**
 * Horaires de prière calculés localement (bibliothèque libre « adhan »), sans Internet.
 * Aucun horaire n'est affiché tant qu'aucune méthode n'a été choisie.
 */
import { Coordinates, CalculationMethod, PrayerTimes, Qibla, CalculationParameters } from 'adhan';

export const METHODS: Record<string, { label: string; params: () => CalculationParameters }> = {
  MuslimWorldLeague: { label: 'Ligue islamique mondiale', params: () => CalculationMethod.MuslimWorldLeague() },
  UmmAlQura: { label: 'Umm al-Qura (La Mecque)', params: () => CalculationMethod.UmmAlQura() },
  Qatar: { label: 'Qatar', params: () => CalculationMethod.Qatar() },
  Singapore: { label: 'Singapour (Asie du Sud-Est)', params: () => CalculationMethod.Singapore() },
  Egyptian: { label: 'Autorité égyptienne', params: () => CalculationMethod.Egyptian() },
  Karachi: { label: 'Université de Karachi', params: () => CalculationMethod.Karachi() },
  Dubai: { label: 'Dubaï', params: () => CalculationMethod.Dubai() },
  France12: {
    label: 'France (angles 12°)',
    params: () => { const p = CalculationMethod.Other(); p.fajrAngle = 12; p.ishaAngle = 12; return p; }
  },
  France15: {
    label: 'France (angles 15°)',
    params: () => { const p = CalculationMethod.Other(); p.fajrAngle = 15; p.ishaAngle = 15; return p; }
  }
};

export interface TimesResult { name: string; time: string }

/** Calcule les 5 horaires pour une date (AAAA-MM-JJ), un lieu et un fuseau horaire. */
export function prayerTimes(dateISO: string, lat: number, lng: number, method: string, timeZone: string): TimesResult[] | null {
  const m = METHODS[method];
  if (!m) return null;
  const [y, mo, d] = dateISO.split('-').map(Number);
  const pt = new PrayerTimes(new Coordinates(lat, lng), new Date(y, mo - 1, d), m.params());
  const fmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone });
  return [
    { name: 'Fajr', time: fmt.format(pt.fajr) },
    { name: 'Dhuhr', time: fmt.format(pt.dhuhr) },
    { name: 'Asr', time: fmt.format(pt.asr) },
    { name: 'Maghrib', time: fmt.format(pt.maghrib) },
    { name: 'Isha', time: fmt.format(pt.isha) }
  ];
}

/** Direction de la Qibla en degrés depuis le nord géographique. */
export function qiblaBearing(lat: number, lng: number) {
  return Qibla(new Coordinates(lat, lng));
}

/** Objectif commun par défaut : jours du voyage × 5 prières × nombre de voyageurs. */
export function defaultGoal(startISO: string, endISO: string, travelers: number) {
  const days = daysBetween(startISO, endISO) + 1;
  return Math.max(0, days) * 5 * Math.max(1, travelers);
}

export function daysBetween(aISO: string, bISO: string) {
  const a = Date.UTC(+aISO.slice(0, 4), +aISO.slice(5, 7) - 1, +aISO.slice(8, 10));
  const b = Date.UTC(+bISO.slice(0, 4), +bISO.slice(5, 7) - 1, +bISO.slice(8, 10));
  return Math.round((b - a) / 86400000);
}
