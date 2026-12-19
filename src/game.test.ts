import { describe, it, expect } from 'vitest';
import { tripBadges, xpOf, levelFor, dailyMission, photoChallengeFor, sameAnswer, globalStats, SUGGESTIONS } from './game';
import { buildIcs } from './services';
import { privacyFilter, makeZip, readImportFile, FORMAT } from './sync';
import type { Mission, Trip, Stop } from './db';

const trip: Trip = { id: 't', updatedAt: 1, name: 'Test', countries: 'Thaïlande', startDate: '2027-01-01', endDate: '2027-01-23', travelers: 2, currency: 'EUR', budgetPlanned: 0, archived: false, closed: false };
const m = (id: string, status: Mission['status'], family: Mission['family'] = 'exploration', by?: string[]): Mission =>
  ({ id, tripId: 't', family, title: id, difficulty: 'facile', xp: 30, status, updatedAt: 1, completedBy: by });
const base = { trip, stops: [] as Stop[], photos: [], vials: [], sharedPrayers: 0, prayerGoal: 230, answers: [], travelers: ['L', 'M'] };

describe('récompenses', () => {
  it('aucun badge sans action réelle', () => {
    expect(tripBadges({ ...base, missions: [m('a', 'a_faire'), m('b', 'en_cours')] }).filter((b) => b.ok)).toEqual([]);
  });
  it('les points ne comptent que les missions terminées, une fois chacune', () => {
    expect(xpOf([m('a', 'terminee'), m('b', 'en_cours'), m('c', 'a_faire')])).toBe(30);
  });
  it('premier défi + badges individuels', () => {
    const b = tripBadges({ ...base, missions: [m('a', 'terminee', 'culture', ['L'])] });
    const ok = b.filter((x) => x.ok).map((x) => x.key);
    expect(ok).toContain('premier_defi');
    expect(ok).toContain('premiere_culture');
    expect(ok).toContain('defi_L');
    expect(ok).not.toContain('defi_M');
  });
  it('défi spirituel seulement si l’objectif est atteint', () => {
    expect(tripBadges({ ...base, missions: [], sharedPrayers: 229 }).find((b) => b.key === 'defi_spirituel')!.ok).toBe(false);
    expect(tripBadges({ ...base, missions: [], sharedPrayers: 230 }).find((b) => b.key === 'defi_spirituel')!.ok).toBe(true);
  });
  it('niveaux', () => {
    expect(levelFor(0).n).toBe(1);
    expect(levelFor(300).n).toBe(2);
  });
  it('progression globale : pays comptés seulement pour les voyages clôturés', () => {
    const stops = [{ id: 's', tripId: 't', city: 'Bangkok', country: 'Thaïlande', start: '2027-01-02', end: '2027-01-05', updatedAt: 1 }];
    expect(globalStats({ trips: [trip], stops, missions: [], photos: [], vials: [], tripTrophies: 0 }).countries).toBe(0);
    expect(globalStats({ trips: [{ ...trip, closed: true }], stops, missions: [], photos: [], vials: [], tripTrophies: 0 }).countries).toBe(1);
  });
  it('défi du jour stable et jamais une mission terminée', () => {
    const ms = [m('a', 'terminee'), m('b', 'a_faire'), m('c', 'a_faire')];
    expect(dailyMission(ms, '2027-01-03')!.id).toBe(dailyMission(ms, '2027-01-03')!.id);
    expect(dailyMission(ms, '2027-01-03')!.status).not.toBe('terminee');
    expect(photoChallengeFor('2027-01-03')).toBe(photoChallengeFor('2027-01-03'));
    expect(SUGGESTIONS.length).toBeGreaterThan(20);
  });
  it('réponses identiques sans interprétation', () => {
    expect(sameAnswer('Le marché flottant !', 'le marche flottant')).toBe(true);
    expect(sameAnswer('', '')).toBe(false);
    expect(sameAnswer('plage', 'temple')).toBe(false);
  });
});

describe('confidentialité', () => {
  it('réponses et prières privées exclues sans partage', () => {
    const out = privacyFilter({
      profiles: [{ id: 'L', updatedAt: 1, sharePrayers: false } as never, { id: 'M', updatedAt: 1, sharePrayers: true } as never],
      prayers: [{ id: 'L|x|Fajr', traveler: 'L', updatedAt: 1 } as never, { id: 'M|x|Fajr', traveler: 'M', updatedAt: 1 } as never],
      answers: [{ id: 'a', shared: false, updatedAt: 1 } as never, { id: 'b', shared: true, updatedAt: 1 } as never]
    });
    expect(out.prayers!.map((p) => p.id)).toEqual(['M|x|Fajr']);
    expect(out.answers!.map((p) => p.id)).toEqual(['b']);
  });
});

describe('archive .zip', () => {
  it('aller-retour avec photo', async () => {
    const bundle = { format: FORMAT, version: 2, exportedAt: 1, kind: 'sauvegarde' as const, data: { photos: [{ id: 'p1', updatedAt: 1, tripId: 't', date: '2027-01-03', kind: 'journal' } as never] } };
    const zip = await makeZip(bundle, [{ table: 'photos', id: 'p1', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }) }]);
    const back = await readImportFile(zip);
    const p = back.data.photos![0] as unknown as { blob: Blob };
    expect(new Uint8Array(await p.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });
});

describe('rappels calendrier', () => {
  it('vols en heure locale, mode repos respecté', () => {
    const stops: Stop[] = [{ id: 's', tripId: 't', city: 'Bangkok', country: 'Thaïlande', start: '2027-01-02', end: '2027-01-05', lat: 13.75, lng: 100.5, timeZone: 'Asia/Bangkok', updatedAt: 1 }];
    const r = buildIcs(trip, stops, [{ id: 'f', tripId: 't', airline: 'Oman Air', number: 'WY132', from: 'Paris CDG', to: 'Muscat', date: '2027-01-01', depTime: '21:10', status: 'reserve', updatedAt: 1 }], [], [],
      { flights: true, activities: false, bookings: false, prayers: true, challenge: false, photo: false, prayerMethod: 'MuslimWorldLeague', prayerOffset: 0, challengeHour: '09:00', photoHour: '18:00', rest: { start: '22:00', end: '07:00' } });
    expect(r.text).toContain('DTSTART;TZID=Europe/Paris:20270101T211000');
    expect(r.text).toContain('TRIGGER:-PT180M');
    // Fajr (~05h26) tombe dans le mode repos : événement présent, sans alarme
    const fajr = r.text.split('BEGIN:VEVENT').find((e) => e.includes('Fajr · Bangkok'))!;
    expect(fajr).toBeTruthy();
    expect(fajr).not.toContain('VALARM');
    const dhuhr = r.text.split('BEGIN:VEVENT').find((e) => e.includes('Dhuhr · Bangkok'))!;
    expect(dhuhr).toContain('VALARM');
    expect(r.count).toBe(1 + 4 * 5);
  });
});

import { toTripCurrency, rateMissing } from './forms';
describe('devises', () => {
  const t = { ...trip, rates: { THB: 0.026 } };
  it('taux du voyage appliqué automatiquement', () => {
    expect(toTripCurrency({ id: 'e', tripId: 't', updatedAt: 1, category: 'autres', label: 'x', date: '2027-01-03', amount: 400, currency: 'THB', rate: 0 }, t)).toBeCloseTo(10.4);
  });
  it('taux propre à la dépense prioritaire', () => {
    expect(toTripCurrency({ id: 'e', tripId: 't', updatedAt: 1, category: 'autres', label: 'x', date: '2027-01-03', amount: 100, currency: 'THB', rate: 0.03 }, t)).toBeCloseTo(3);
  });
  it('taux manquant signalé, jamais inventé', () => {
    const e = { id: 'e', tripId: 't', updatedAt: 1, category: 'autres' as const, label: 'x', date: '2027-01-22', amount: 50, currency: 'QAR', rate: 0 };
    expect(toTripCurrency(e, t)).toBe(0);
    expect(rateMissing(e, t)).toBe(true);
  });
});
describe('confidentialité du carnet', () => {
  it('notes privées exclues de l’envoi', () => {
    const out = privacyFilter({ notes: [{ id: 'a', shared: false, updatedAt: 1 } as never, { id: 'b', shared: true, updatedAt: 1 } as never] });
    expect(out.notes!.map((n) => n.id)).toEqual(['b']);
  });
});
describe('rappels supplémentaires', () => {
  it('enregistrement 24 h avant et TDAC 2 jours avant l’arrivée', () => {
    const stops: Stop[] = [{ id: 's', tripId: 't', city: 'Bangkok', country: 'Thaïlande', start: '2027-01-02', end: '2027-01-05', updatedAt: 1, timeZone: 'Asia/Bangkok' }];
    const r = buildIcs(trip, stops, [{ id: 'f', tripId: 't', airline: 'Qatar Airways', number: 'QR841', from: 'Phuket', to: 'Doha', date: '2027-01-21', depTime: '00:25', status: 'reserve', updatedAt: 1 }], [], [],
      { flights: false, checkin: true, tdac: true, activities: false, bookings: false, prayers: false, challenge: false, photo: false, prayerOffset: 0, challengeHour: '09:00', photoHour: '18:00' });
    expect(r.text).toContain('DTSTART;TZID=Asia/Bangkok:20270120T002500');
    expect(r.text).toContain('Remplir la déclaration TDAC');
    expect(r.text).toMatch(/DTSTART;TZID=[^:]+:20261231T100000/);
  });
});
