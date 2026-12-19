/** Lectures réactives : l'écran se met à jour dès qu'une donnée change. */
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings, type Base, type PrayerMark, type Profile, type Trip } from './db';

const alive = <T extends Base>(rows: T[]) => rows.filter((r) => !r.deleted);

export function useSettings() {
  return useLiveQuery(() => getSettings(), [], undefined);
}

export function useTrips() {
  return useLiveQuery(async () => alive(await db.trips.toArray()).sort((a, b) => a.startDate.localeCompare(b.startDate)), [], []);
}

export function useProfiles() {
  return useLiveQuery(async () => alive(await db.profiles.toArray()).sort((a, b) => a.name.localeCompare(b.name)), [], []);
}

export function useTripData(tripId?: string) {
  return useLiveQuery(async () => {
    if (!tripId) return null;
    const trip = await db.trips.get(tripId);
    const stops = alive(await db.stops.where('tripId').equals(tripId).toArray());
    const activities = alive(await db.activities.where('tripId').equals(tripId).toArray());
    const flights = alive(await db.flights.where('tripId').equals(tripId).toArray());
    const stays = alive(await db.stays.where('tripId').equals(tripId).toArray());
    const expenses = alive(await db.expenses.where('tripId').equals(tripId).toArray());
    const checklist = alive(await db.checklist.where('tripId').equals(tripId).toArray());
    const inspirations = alive(await db.inspirations.where('tripId').equals(tripId).toArray());
    const missions = alive(await db.missions.where('tripId').equals(tripId).toArray());
    const photos = alive(await db.photos.where('tripId').equals(tripId).toArray());
    const documents = alive(await db.documents.where('tripId').equals(tripId).toArray());
    const places = alive(await db.places.where('tripId').equals(tripId).toArray());
    const vials = alive(await db.vials.where('tripId').equals(tripId).toArray());
    const answers = alive(await db.answers.where('tripId').equals(tripId).toArray());
    const days = alive(await db.days.where('tripId').equals(tripId).toArray());
    const chests = alive(await db.chests.toArray());
    const notes = alive(await db.notes.where('tripId').equals(tripId).toArray());
    const gifts = alive(await db.gifts.where('tripId').equals(tripId).toArray());
    if (!trip || trip.deleted) return null;
    stops.sort((a, b) => a.start.localeCompare(b.start));
    activities.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
    flights.sort((a, b) => (a.date + (a.depTime ?? '')).localeCompare(b.date + (b.depTime ?? '')));
    stays.sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    expenses.sort((a, b) => a.date.localeCompare(b.date));
    photos.sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
    missions.sort((a, b) => a.family.localeCompare(b.family) || a.title.localeCompare(b.title));
    return { trip, stops, activities, flights, stays, expenses, checklist, inspirations, missions, photos, documents, places, vials, answers, days, chests, notes, gifts };
  }, [tripId], undefined);
}
export type TripData = NonNullable<ReturnType<typeof useTripData>>;

export function usePrayers() {
  return useLiveQuery(async () => alive(await db.prayers.toArray()), [], []);
}

/** Toutes les données utiles à la progression globale (jamais remise à zéro). */
export function useGlobal() {
  return useLiveQuery(async () => ({
    trips: alive(await db.trips.toArray()),
    stops: alive(await db.stops.toArray()),
    missions: alive(await db.missions.toArray()),
    photos: alive(await db.photos.toArray()),
    vials: alive(await db.vials.toArray()),
    answers: alive(await db.answers.toArray()),
    visited: alive(await db.visited.toArray())
  }), [], undefined);
}

/** Étoiles partagées pendant les dates du voyage (seulement les voyageurs qui ont accepté le partage). */
export function sharedPrayerCount(marks: PrayerMark[], profiles: Profile[], trip: Trip) {
  const sharing = new Set(profiles.filter((p) => p.sharePrayers).map((p) => p.id));
  return marks.filter((m) => m.done && !m.deleted && sharing.has(m.traveler) && m.date >= trip.startDate && m.date <= trip.endDate).length;
}
