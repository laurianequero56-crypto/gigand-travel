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
  phrase?: string; // phrase souvenir (affiche, passeport, magazine)
  closedAt?: number;
  rates?: Record<string, number>; // taux saisis une fois : 1 unité = ? devise du voyage
  assistance?: string; // numéro d'assistance de l'assurance, etc.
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
  restStart?: string; // « 22:00 »
  restEnd?: string;   // « 07:00 »
  prayerOffset?: number; // minutes après l'horaire pour le rappel
  challengeHour?: string; // heure du rappel « défi du jour »
  photoHour?: string;     // heure du rappel « défi photo »
  onlineServices?: boolean; // consentement : météo, carte, recherche de lieux
  lastBackup?: number;
  lastShare?: number;      // dernier envoi à l'autre iPhone
  travelDays?: string[];   // jours de voyage marqués par cet utilisateur (indication facultative)
  lastCurrency?: string;
}

/** Réglages partagés du couple (fusionnés). */
export interface Profile extends Base {
  // id = nom du voyageur
  name: string; food?: string; activities?: string; rhythm?: string;
  lodging?: string; interests?: string; info?: string;
  sharePrayers: boolean; // consentement au partage des validations de prière
}

export type Family = 'exploration' | 'complicite' | 'culture' | 'depassement' | 'delire' | 'spiritualite';
export const FAMILY_LABELS: Record<Family, string> = {
  exploration: 'Exploration', complicite: 'Complicité', culture: 'Culture',
  depassement: 'Dépassement de soi', delire: 'Délire', spiritualite: 'Spiritualité'
};
export type Difficulty = 'facile' | 'moyen' | 'difficile';
export const DIFF_XP: Record<Difficulty, number> = { facile: 30, moyen: 50, difficile: 80 };
export type MissionStatus = 'a_faire' | 'en_cours' | 'terminee';
export const MISSION_STATUS: Record<MissionStatus, string> = { a_faire: 'À faire', en_cours: 'En cours', terminee: 'Terminée' };
export interface Mission extends Base {
  tripId: string; family: Family; title: string; description?: string;
  difficulty: Difficulty; xp: number; status: MissionStatus;
  completedAt?: number; completedBy?: string[]; anecdote?: string; custom?: boolean;
}

/** Photo compressée. Le fichier (blob) n'est jamais envoyé ailleurs que dans vos exports. */
export type PhotoKind = 'journal' | 'mission' | 'fiole' | 'defi' | 'hebergement';
export interface Photo extends Base {
  tripId: string; date: string; kind: PhotoKind; refId?: string;
  place?: string; caption?: string; anecdote?: string;
  blob?: Blob; w?: number; h?: number; hash?: string;
}

export interface Doc extends Base {
  tripId: string; name: string; category: string; mime: string; note?: string;
  blob?: Blob; encrypted?: boolean; iv?: string; salt?: string;
}

export type PlaceKind = 'mosquee' | 'restaurant_halal' | 'autre';
export type Verification = 'certifie' | 'declare' | 'utilisateurs' | 'non_verifie';
export const VERIF_LABELS: Record<Verification, string> = {
  certifie: 'Certification halal vérifiée',
  declare: 'Déclaré par l’établissement',
  utilisateurs: 'Communiqué par des utilisateurs',
  non_verifie: 'Information non vérifiée'
};
export interface Place extends Base {
  tripId?: string; name: string; kind: PlaceKind; address?: string; lat?: number; lng?: number;
  verification: Verification; source: 'manuel' | 'osm'; note?: string; link?: string;
}

export type VialStatus = 'a_collecter' | 'collectee' | 'non_autorise' | 'pas_de_plage';
export const VIAL_LABELS: Record<VialStatus, string> = {
  a_collecter: 'À collecter', collectee: 'Collectée', non_autorise: 'Non autorisé ici', pas_de_plage: 'Pas de plage'
};
export interface Vial extends Base {
  tripId: string; stopId: string; place: string; country: string;
  status: VialStatus; date?: string; anecdote?: string; photoId?: string;
}

/** Réponses au questionnaire de fin : privées tant que « shared » est faux. */
export interface Answers extends Base {
  tripId: string; traveler: string; answers: Record<string, string>; shared: boolean;
}

/** Coffres ouverts (le contenu est calculé à partir de vos actions réelles). */
export interface Chest extends Base { opened: boolean }

/** Carnet écrit du jour : privé tant que « shared » est faux. id = trip|voyageur|date */
export interface Note extends Base { tripId: string; traveler: string; date: string; text: string; shared: boolean }

/** Cadeaux et souvenirs à ramener. */
export interface Gift extends Base { tripId: string; forWhom: string; item: string; budget?: number; bought: boolean; note?: string }

/** Lieux visités avant ou en dehors de Gigand Travel (pour la carte du monde). */
export interface Visited extends Base { city: string; country: string; lat: number; lng: number; note?: string }

/** Choix du jour : défi photo accepté / ignoré. */
export interface DayChoice extends Base { tripId: string; date: string; photo?: 'accepte' | 'ignore' | 'fait' }

class GigandDB extends Dexie {
  missions!: Table<Mission, string>;
  photos!: Table<Photo, string>;
  documents!: Table<Doc, string>;
  places!: Table<Place, string>;
  vials!: Table<Vial, string>;
  answers!: Table<Answers, string>;
  chests!: Table<Chest, string>;
  days!: Table<DayChoice, string>;
  notes!: Table<Note, string>;
  gifts!: Table<Gift, string>;
  visited!: Table<Visited, string>;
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
    // Version 2 : ajout des tables, sans toucher aux données existantes.
    this.version(2).stores({
      missions: 'id, tripId', photos: 'id, tripId, date', documents: 'id, tripId', places: 'id, tripId',
      vials: 'id, tripId', answers: 'id, tripId', chests: 'id', days: 'id, tripId'
    });
    this.version(3).stores({ notes: 'id, tripId', gifts: 'id, tripId' });
    this.version(4).stores({ visited: 'id' });
  }
}

export const db = new GigandDB();

/** Tables synchronisables par export / import. */
export const SYNC_TABLES = ['trips', 'stops', 'activities', 'flights', 'stays', 'expenses', 'checklist', 'inspirations', 'prayers', 'profiles',
  'missions', 'photos', 'documents', 'places', 'vials', 'answers', 'chests', 'days', 'notes', 'gifts', 'visited'] as const;
/** Tables dont les enregistrements portent un fichier (exporté à part dans le .zip). */
export const BLOB_TABLES = ['photos', 'documents'] as const;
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
