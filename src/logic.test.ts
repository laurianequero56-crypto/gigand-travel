import { describe, it, expect } from 'vitest';
import { mergeRecords, findDuplicates, parseBundle } from './sync';
import { defaultGoal, prayerTimes, daysBetween } from './prayer';

describe('fusion', () => {
  it('garde la version la plus récente et ajoute les nouveaux', () => {
    const local = [{ id: 'a', updatedAt: 10, v: 1 }, { id: 'b', updatedAt: 20, v: 1 }];
    const inc = [{ id: 'a', updatedAt: 15, v: 2 }, { id: 'b', updatedAt: 5, v: 0 }, { id: 'c', updatedAt: 1, v: 3 }];
    const r = mergeRecords(local, inc);
    expect(r.added).toBe(1); expect(r.updated).toBe(1); expect(r.kept).toBe(1);
    expect(r.toWrite.map((x) => x.id).sort()).toEqual(['a', 'c']);
  });
  it('propage une suppression plus récente', () => {
    const r = mergeRecords([{ id: 'a', updatedAt: 1 }], [{ id: 'a', updatedAt: 2, deleted: true }]);
    expect(r.toWrite[0].deleted).toBe(true);
  });
  it('réimporter le même fichier ne crée aucun doublon', () => {
    const rows = [{ id: 'x', updatedAt: 3 }];
    expect(mergeRecords(rows, rows).toWrite.length).toBe(0);
  });
});

describe('doublons', () => {
  it('repère deux activités identiques le même jour', () => {
    const d = findDuplicates([
      { id: '1', updatedAt: 1, tripId: 't', date: '2027-01-03', title: 'Marché flottant' },
      { id: '2', updatedAt: 2, tripId: 't', date: '2027-01-03', title: ' marché flottant ' },
      { id: '3', updatedAt: 3, tripId: 't', date: '2027-01-04', title: 'Marché flottant' }
    ]);
    expect(d.map((x) => x.id)).toEqual(['2']);
  });
});

describe('fichier', () => {
  it('refuse un fichier étranger', () => {
    expect(() => parseBundle('{"a":1}')).toThrow();
    expect(() => parseBundle('pas du json')).toThrow();
  });
});

describe('prière', () => {
  it('objectif = jours × 5 × voyageurs', () => {
    expect(daysBetween('2027-01-01', '2027-01-23')).toBe(22);
    expect(defaultGoal('2027-01-01', '2027-01-23', 2)).toBe(230);
  });
  it('pas d’horaires sans méthode choisie', () => {
    expect(prayerTimes('2027-01-03', 13.7563, 100.5018, '', 'Asia/Bangkok')).toBeNull();
  });
  it('horaires plausibles à Bangkok', () => {
    const t = prayerTimes('2027-01-03', 13.7563, 100.5018, 'MuslimWorldLeague', 'Asia/Bangkok')!;
    const h = (s: string) => Number(s.split(':')[0]);
    expect(t.map((x) => x.name)).toEqual(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    expect(h(t[0].time)).toBe(5);   // Fajr vers 5 h
    expect(h(t[1].time)).toBe(12);  // Dhuhr vers midi
    expect(h(t[3].time)).toBe(18);  // Maghrib vers 18 h
    console.log('Bangkok 3 janv.', t);
  });
});
