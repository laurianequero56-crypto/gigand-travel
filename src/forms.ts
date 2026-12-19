/** Définitions des formulaires (courts) et valeurs par défaut. */
import { db, save, uid, EXPENSE_LABELS, INSPI_LABELS, type Expense, type ExpenseCat, type InspiStatus, type Trip } from './db';
import { STATUS_OPTIONS, todayISO, type FieldDef } from './ui';

export const tripFields: FieldDef[] = [
  { key: 'name', label: 'Nom du voyage', required: true },
  { key: 'countries', label: 'Pays', placeholder: 'Thaïlande, Qatar' },
  { key: 'startDate', label: 'Date de départ', type: 'date', required: true },
  { key: 'endDate', label: 'Date de retour', type: 'date', required: true },
  { key: 'travelers', label: 'Nombre de voyageurs', type: 'number' },
  { key: 'currency', label: 'Devise du budget (code)', placeholder: 'EUR' },
  { key: 'budgetPlanned', label: 'Budget prévisionnel', type: 'number' },
  { key: 'notes', label: 'Notes', type: 'textarea' }
];

export const stopFields: FieldDef[] = [
  { key: 'city', label: 'Ville / destination', required: true },
  { key: 'country', label: 'Pays' },
  { key: 'area', label: 'Secteur / quartier' },
  { key: 'start', label: 'Arrivée', type: 'date', required: true },
  { key: 'end', label: 'Départ', type: 'date', required: true },
  { key: 'timeZone', label: 'Fuseau horaire', placeholder: 'Asia/Bangkok' },
  { key: 'lat', label: 'Latitude (pour les horaires de prière)', type: 'number', step: 'any' },
  { key: 'lng', label: 'Longitude', type: 'number', step: 'any' }
];

export const activityFields: FieldDef[] = [
  { key: 'title', label: 'Activité', required: true },
  { key: 'date', label: 'Date', type: 'date', required: true },
  { key: 'time', label: 'Heure', type: 'time' },
  { key: 'address', label: 'Adresse' },
  { key: 'price', label: 'Prix', type: 'number' },
  { key: 'status', label: 'Statut', type: 'select', options: STATUS_OPTIONS },
  { key: 'link', label: 'Lien', type: 'url', placeholder: 'https://' },
  { key: 'note', label: 'Note', type: 'textarea' }
];

export const flightFields: FieldDef[] = [
  { key: 'airline', label: 'Compagnie', required: true },
  { key: 'number', label: 'Numéro de vol', required: true },
  { key: 'from', label: 'Départ (aéroport)', required: true },
  { key: 'to', label: 'Arrivée (aéroport)', required: true },
  { key: 'date', label: 'Date', type: 'date', required: true },
  { key: 'depTime', label: 'Heure de départ', type: 'time' },
  { key: 'arrDate', label: 'Date d’arrivée (si différente)', type: 'date' },
  { key: 'arrTime', label: 'Heure d’arrivée', type: 'time' },
  { key: 'terminal', label: 'Terminal' },
  { key: 'bookingRef', label: 'Numéro de réservation' },
  { key: 'seat', label: 'Sièges' },
  { key: 'baggage', label: 'Bagages' },
  { key: 'price', label: 'Prix' },
  { key: 'status', label: 'Statut', type: 'select', options: STATUS_OPTIONS },
  { key: 'notes', label: 'Notes', type: 'textarea' }
];

export const stayFields: FieldDef[] = [
  { key: 'name', label: 'Établissement', required: true },
  { key: 'city', label: 'Ville' },
  { key: 'address', label: 'Adresse' },
  { key: 'checkIn', label: 'Arrivée', type: 'date', required: true },
  { key: 'checkOut', label: 'Départ', type: 'date', required: true },
  { key: 'arrivalTime', label: 'Heure d’arrivée', type: 'time' },
  { key: 'departureTime', label: 'Heure de départ', type: 'time' },
  { key: 'bookingRef', label: 'Numéro de réservation' },
  { key: 'price', label: 'Prix', type: 'number' },
  { key: 'status', label: 'Statut', type: 'select', options: STATUS_OPTIONS },
  { key: 'notes', label: 'Notes', type: 'textarea' }
];

export const expenseFields = (trip: Trip): FieldDef[] => [
  { key: 'label', label: 'Dépense', required: true },
  { key: 'amount', label: 'Montant', type: 'number', required: true },
  { key: 'currency', label: 'Devise (code)', placeholder: trip.currency || 'EUR' },
  { key: 'rate', label: `Taux pour cette dépense (vide = taux du voyage)`, type: 'number', step: 'any', placeholder: trip.rates && Object.keys(trip.rates).length ? Object.entries(trip.rates).map(([c, r]) => `1 ${c} = ${r} ${trip.currency || 'EUR'}`).join(' · ') : `1 unité = ? ${trip.currency || 'EUR'}` },
  { key: 'category', label: 'Catégorie', type: 'select', options: (Object.keys(EXPENSE_LABELS) as ExpenseCat[]).map((k) => ({ value: k, label: EXPENSE_LABELS[k] })) },
  { key: 'date', label: 'Date', type: 'date' }
];
const lastCur = () => { try { return localStorage.getItem('gt-last-currency') ?? undefined; } catch { return undefined; } };
export const expenseDefaults = (trip: Trip) => ({ category: 'restauration', currency: lastCur() ?? trip.currency ?? 'EUR', date: todayISO() });

/** Montant converti dans la devise du voyage : taux saisi sur la dépense, sinon taux du voyage. 0 si aucun taux connu. */
export function toTripCurrency(e: Expense, trip: Trip) {
  const cur = (trip.currency || 'EUR').toUpperCase();
  if ((e.currency || cur).toUpperCase() === cur) return e.amount;
  const r = e.rate || trip.rates?.[(e.currency || '').toUpperCase()];
  return r ? e.amount * r : 0;
}
export const rateMissing = (e: Expense, trip: Trip) => (e.currency || '').toUpperCase() !== (trip.currency || 'EUR').toUpperCase() && !e.rate && !trip.rates?.[(e.currency || '').toUpperCase()];

export async function saveExpense(trip: Trip, v: Expense, existing?: Expense) {
  const currency = String(v.currency || trip.currency || 'EUR').toUpperCase().trim();
  try { localStorage.setItem('gt-last-currency', currency); } catch { /* ignoré */ }
  const rate = v.rate != null && Number(v.rate) > 0 ? Number(v.rate) : 0;
  await save(db.expenses, { ...(existing ?? {}), ...v, id: existing?.id ?? uid(), tripId: trip.id, currency, rate, amount: Number(v.amount) || 0 });
}

export const inspiFields: FieldDef[] = [
  { key: 'url', label: 'Lien (TikTok, Instagram…)', type: 'url', required: true, placeholder: 'https://' },
  { key: 'title', label: 'Titre', required: true },
  { key: 'destination', label: 'Destination' },
  { key: 'category', label: 'Catégorie', placeholder: 'Plage, restaurant, activité…' },
  { key: 'date', label: 'Date envisagée', type: 'date' },
  { key: 'status', label: 'Statut', type: 'select', options: (Object.keys(INSPI_LABELS) as InspiStatus[]).map((k) => ({ value: k, label: INSPI_LABELS[k] })) },
  { key: 'description', label: 'Ma description', type: 'textarea' }
];

export const checkFields = (owners: string[]): FieldDef[] => [
  { key: 'label', label: 'Élément', required: true },
  { key: 'category', label: 'Catégorie', type: 'select', options: CHECK_CATS.map((c) => ({ value: c, label: c })) },
  { key: 'owner', label: 'Pour', type: 'select', options: [{ value: 'commun', label: 'Les deux' }, ...owners.map((o) => ({ value: o, label: o }))] }
];
export const LEAVE_CAT = 'Départ de l’hôtel';
export const CHECK_CATS = ['Vêtements', 'Accessoires', 'Électronique', 'Pharmacie', 'Santé', 'Toilette', 'Produits personnels', 'Documents', 'Affaires de voyage'];
