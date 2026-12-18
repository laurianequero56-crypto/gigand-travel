/** Lectures réactives : l'écran se met à jour dès qu'une donnée change. */
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings, type Base } from './db';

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
    if (!trip || trip.deleted) return null;
    stops.sort((a, b) => a.start.localeCompare(b.start));
    activities.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
    flights.sort((a, b) => (a.date + (a.depTime ?? '')).localeCompare(b.date + (b.depTime ?? '')));
    stays.sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    expenses.sort((a, b) => a.date.localeCompare(b.date));
    return { trip, stops, activities, flights, stays, expenses, checklist, inspirations };
  }, [tripId], undefined);
}
export type TripData = NonNullable<ReturnType<typeof useTripData>>;

export function usePrayers() {
  return useLiveQuery(async () => alive(await db.prayers.toArray()), [], []);
}
