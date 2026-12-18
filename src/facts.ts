import { useProfiles, usePrayers, sharedPrayerCount, type TripData } from './data';
import { defaultGoal } from './prayer';
import { tripBadges, xpOf, type TripFacts } from './game';

/** Faits vérifiables d'un voyage + badges qui en découlent. */
export function useTripFacts(data: TripData | null | undefined) {
  const profiles = useProfiles();
  const marks = usePrayers();
  if (!data) return null;
  const goal = data.trip.prayerGoal ?? defaultGoal(data.trip.startDate, data.trip.endDate, data.trip.travelers || 2);
  const facts: TripFacts = {
    trip: data.trip, stops: data.stops, missions: data.missions, photos: data.photos.filter((p) => p.kind !== 'hebergement'),
    vials: data.vials, sharedPrayers: sharedPrayerCount(marks, profiles, data.trip), prayerGoal: goal,
    answers: data.answers, travelers: profiles.map((p) => p.id)
  };
  const badges = tripBadges(facts);
  return { facts, badges, xp: xpOf(data.missions), profiles };
}
