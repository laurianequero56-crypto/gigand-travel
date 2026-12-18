/**
 * Données locales de Gigand Travel (IndexedDB, via Dexie).
 * Tout reste sur l'appareil. Chaque enregistrement porte :
 *  - id : identifiant unique (sert à la fusion entre deux iPhone)
 *  - updatedAt : date de dernière modification (la plus récente gagne)
 *  - deleted : suppression « douce », pour que la fusion propage les suppressions
 */
import Dexie, { type Table } from 'dexie';

export type Status = 'a_organiser' | 'a_reserver' | 'en_attente' | 'reserve' | 'confirme' | 'annule';
export const STATUS_LABELS: Record<Status, string> = {
  a_organiser: 'À organiser',
  a_reserver: 'À réserver',
  en_attente: 'En attente',
  reserve: 'Réservé',
  confirme: 'Confirmé',
  annule: 'Annulé'
};

export interface Base { id: string; updatedAt: number; deleted?: boolean }

export interface Trip extends Base {
  name: string;
  countries: string;
  startDate: string; // AAAA-MM-JJ
  endDate: string;
  travelers: number;
  currency: string;
  budgetPlanned: number;
  archived: boolean;
  closed: boolean; // clôture uniquement manuelle (cérémonie)
  prayerGoal?: number; // objectif commun, modifiable
  notes?: string;
}

export interface Stop extends Base {
  tripId: string; city: string; country: string; area?: string;
  start: string; end: string; lat?: number; lng?: number; timeZone?: string;
}

export interface Activity extends Base {
  tripId: string; date: string; time?: string; title: string;
  address?: string; note?: string; link?: string; price?: number;
  status: Status; order: number;
}

export interface Flight extends Base {
  tripId: string; airline: string; number: string; from: string; to: string;
  date: string; depTime?: string; arrDate?: string; arrTime?: string; terminal?: string;
  bookingRef?: string; seat?: string; baggage?: string; notes?: string; price?: string; status: Status;
}

export interface Stay extends Base {
  tripId: string; name: string; city?: string; address?: string;
  checkIn: string; checkOut: string; arrivalTime?: string; departureTime?: string;
  bookingRef?: string; price?: number; status: Status; notes?: string;
}

export type ExpenseCat = 'transport' | 'hebergement' | 'restauration' | 'activites' | 'shopping' | 'autres';
export const EXPENSE_LABELS: Record<ExpenseCat, string> = {
  transport: 'Transport', hebergement: 'Hébergement', restauration: 'Restauration',
  activites: 'Activités', shopping: 'Shopping', autres: 'Autres'
};
export interface Expense extends Base {
  tripId: string; category: ExpenseCat; label: string; date: string;
  amount: number; currency: string; rate: number; // rate = valeur d'1 unité en devise du voyage (saisie manuelle)
}

export interface CheckItem extends Base {
  tripId: string; owner: 'commun' | string; category: string; label: string; done: boolean;
}

export type InspiStatus = 'inspiration' | 'a_organiser' | 'au_programme' | 'realise';
export const INSPI_LABELS: Record<InspiStatus, string> = {
  inspiration: 'Inspiration', a_organiser: 'À organiser', au_programme: 'Ajouté au programme', realise: 'Réalisé'
};
export interface Inspiration extends Base {
  tripId?: string; url: string; title: string; destination?: string;
  description?: string; category?: string; date?: string; status: InspiStatus;
}

export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
export type PrayerName = typeof PRAYERS[number];
export interface PrayerMark extends Base {
  // id = `${traveler}|${date}|${prayer}`
  traveler: string; date: string; prayer: PrayerName; done: boolean;
}

/** Réglages propres à l'appareil (jamais fusionnés tels quels). */
export interface DeviceSettings {
  key: 'device';
  owner?: string; // voyageur qui utilise cet iPhone
  currentTripId?: string;
  prayerMethod?: string;
  restMode?: boolean;
  lastBackup?: number;
}

/** Réglages partagés du couple (fusionnés). */
export interface Profile extends Base {
  // id = nom du voyageur
  name: string; food?: string; activities?: string; rhythm?: string;
  lodging?: string; interests?: string; info?: string;
  sharePrayers: boolean; // consentement au partage des validations de prière
}

class GigandDB extends Dexie {
  trips!: Table<Trip, string>;
  stops!: Table<Stop, string>;
  activities!: Table<Activity, string>;
  flights!: Table<Flight, string>;
  stays!: Table<Stay, string>;
  expenses!: Table<Expense, string>;
  checklist!: Table<CheckItem, string>;
  inspirations!: Table<Inspiration, string>;
  prayers!: Table<PrayerMark, string>;
  profiles!: Table<Profile, string>;
  settings!: Table<DeviceSettings, string>;
  constructor() {
    super('gigand-travel');
    this.version(1).stores({
      trips: 'id, updatedAt',
      stops: 'id, tripId',
      activities: 'id, tripId, date',
      flights: 'id, tripId, date',
      stays: 'id, tripId',
      expenses: 'id, tripId',
      checklist: 'id, tripId',
      inspirations: 'id, tripId',
      prayers: 'id, traveler, date',
      profiles: 'id',
      settings: 'key'
    });
  }
}

export const db = new GigandDB();

/** Tables synchronisables par export / import. */
export const SYNC_TABLES = ['trips', 'stops', 'activities', 'flights', 'stays', 'expenses', 'checklist', 'inspirations', 'prayers', 'profiles'] as const;
export type SyncTable = typeof SYNC_TABLES[number];

export const uid = () =>
  (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const now = () => Date.now();

export async function getSettings(): Promise<DeviceSettings> {
  return (await db.settings.get('device')) ?? { key: 'device' };
}
export async function patchSettings(p: Partial<DeviceSettings>) {
  const cur = await getSettings();
  await db.settings.put({ ...cur, ...p, key: 'device' });
}

/** Enregistre en mettant à jour la date de modification. */
export async function save<T extends Base>(table: Table<T, string>, rec: Omit<T, 'updatedAt'> & { updatedAt?: number }) {
  await table.put({ ...(rec as T), updatedAt: now() });
}
/** Suppression douce (propagée par la fusion). */
export async function remove<T extends Base>(table: Table<T, string>, id: string) {
  const r = await table.get(id);
  if (r) await table.put({ ...r, deleted: true, updatedAt: now() });
}
