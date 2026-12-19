/**
 * Règles du jeu. Tout est CALCULÉ à partir de vos actions réelles :
 * aucun point ni trophée n'est attribué sans mission validée ou condition remplie.
 */
import { DIFF_XP, type Family, type Difficulty, type Mission, type Photo, type Vial, type Trip, type Stop, type Answers } from './db';

type Suggestion = { family: Family; title: string; description: string; difficulty: Difficulty };
export const SUGGESTIONS: Suggestion[] = [
  { family: 'exploration', title: 'Découvrir un endroit inconnu', description: 'Un lieu que ni l’un ni l’autre ne connaissait.', difficulty: 'facile' },
  { family: 'exploration', title: 'Se promener dans un quartier local', description: 'Loin des rues touristiques, à pied.', difficulty: 'facile' },
  { family: 'exploration', title: 'Découvrir un marché', description: 'Marché local, flottant ou de nuit.', difficulty: 'facile' },
  { family: 'exploration', title: 'Visiter un lieu emblématique', description: 'Le monument ou le panorama incontournable.', difficulty: 'facile' },
  { family: 'exploration', title: 'Trouver un endroit hors des sentiers battus', description: 'Un coin que peu de touristes connaissent.', difficulty: 'moyen' },
  { family: 'complicite', title: 'Faire une activité à deux', description: 'Une activité choisie ensemble.', difficulty: 'facile' },
  { family: 'complicite', title: 'Organiser une surprise', description: 'Une petite attention préparée en secret.', difficulty: 'moyen' },
  { family: 'complicite', title: 'Prendre une photo originale ensemble', description: 'Une photo de couple qui ne ressemble à aucune autre.', difficulty: 'facile' },
  { family: 'complicite', title: 'Partager un moment sans téléphone', description: 'Une heure rien que tous les deux.', difficulty: 'facile' },
  { family: 'complicite', title: 'Créer un souvenir particulier', description: 'Un moment qui n’appartient qu’à vous.', difficulty: 'moyen' },
  { family: 'culture', title: 'Goûter une spécialité locale', description: 'Un plat que vous n’avez jamais mangé.', difficulty: 'facile' },
  { family: 'culture', title: 'Découvrir une tradition', description: 'Une fête, un rituel, un savoir-faire.', difficulty: 'moyen' },
  { family: 'culture', title: 'Apprendre quelques mots de la langue locale', description: 'Bonjour, merci, au revoir… et les utiliser.', difficulty: 'facile' },
  { family: 'culture', title: 'Échanger avec des habitants', description: 'Une vraie conversation, même courte.', difficulty: 'moyen' },
  { family: 'culture', title: 'Visiter un lieu culturel', description: 'Musée, temple, palais, galerie.', difficulty: 'facile' },
  { family: 'depassement', title: 'Essayer une activité nouvelle', description: 'Quelque chose que vous n’avez jamais fait.', difficulty: 'moyen' },
  { family: 'depassement', title: 'Oser quelque chose d’inhabituel', description: 'Sortir un peu de vos habitudes.', difficulty: 'moyen' },
  { family: 'depassement', title: 'Sortir de sa zone de confort', description: 'Un petit défi personnel.', difficulty: 'difficile' },
  { family: 'depassement', title: 'Vivre une expérience jamais osée', description: 'Celle dont vous parlerez longtemps.', difficulty: 'difficile' },
  { family: 'delire', title: 'Faire une photo amusante', description: 'La plus drôle du séjour.', difficulty: 'facile' },
  { family: 'delire', title: 'Réaliser un défi insolite', description: 'Un défi complètement inattendu.', difficulty: 'moyen' },
  { family: 'delire', title: 'Tenter une expérience originale', description: 'Quelque chose d’un peu fou.', difficulty: 'moyen' },
  { family: 'delire', title: 'Créer un souvenir drôle', description: 'Un fou rire à raconter.', difficulty: 'facile' },
  { family: 'spiritualite', title: 'Découvrir une mosquée', description: 'Facultatif, dans le respect des lieux et des horaires.', difficulty: 'facile' },
  { family: 'spiritualite', title: 'Prendre un moment de calme', description: 'Un temps de recueillement ou de silence.', difficulty: 'facile' },
  { family: 'spiritualite', title: 'Découvrir un lieu spirituel', description: 'Facultatif et respectueux.', difficulty: 'facile' },
  { family: 'spiritualite', title: 'Activité culturelle et spirituelle', description: 'Comprendre l’histoire spirituelle du pays.', difficulty: 'moyen' }
];
export const suggestionToMission = (s: Suggestion, tripId: string, id: string, t: number): Mission => ({
  id, tripId, family: s.family, title: s.title, description: s.description, difficulty: s.difficulty,
  xp: DIFF_XP[s.difficulty], status: 'a_faire', updatedAt: t
});

export const PHOTO_CHALLENGES = [
  'Le plus beau paysage du jour', 'Notre plus beau moment', 'Le détail que personne ne remarque',
  'La meilleure découverte culinaire', 'Notre photo de couple', 'Le moment le plus drôle', 'Un lieu qui nous a surpris',
  'Une couleur qui résume la journée', 'Une rencontre', 'Le chemin du jour'
];

function hashStr(s: string) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

/** Défi photo du jour : toujours le même pour une date donnée. */
export const photoChallengeFor = (date: string) => PHOTO_CHALLENGES[hashStr(date) % PHOTO_CHALLENGES.length];

/** Défi du jour : une mission non terminée du voyage, choisie de façon stable pour la date. */
export function dailyMission(missions: Mission[], date: string) {
  const todo = missions.filter((m) => m.status !== 'terminee' && !m.deleted).sort((a, b) => a.id.localeCompare(b.id));
  return todo.length ? todo[hashStr(date) % todo.length] : undefined;
}

export const xpOf = (ms: Mission[]) => ms.filter((m) => m.status === 'terminee' && !m.deleted).reduce((s, m) => s + (m.xp || 0), 0);

const LEVELS = ['Apprentis explorateurs', 'Voyageurs curieux', 'Aventuriers confirmés', 'Grands explorateurs', 'Légendes du voyage'];
export const LEVEL_STEP = 300;
export function levelFor(xp: number) {
  const n = Math.floor(xp / LEVEL_STEP) + 1;
  return { n, name: LEVELS[Math.min(n - 1, LEVELS.length - 1)], into: xp % LEVEL_STEP, toNext: LEVEL_STEP - (xp % LEVEL_STEP) };
}

export interface Badge { key: string; name: string; desc: string; scope: 'commun' | 'individuel' | 'spirituel'; owner?: string; ok: boolean }

export interface TripFacts {
  trip: Trip; stops: Stop[]; missions: Mission[]; photos: Photo[]; vials: Vial[];
  sharedPrayers: number; prayerGoal: number; answers: Answers[]; travelers: string[];
}

/** Badges d'un voyage : chacun dépend d'une condition vérifiable. */
export function tripBadges(f: TripFacts): Badge[] {
  const done = f.missions.filter((m) => m.status === 'terminee' && !m.deleted);
  const fam = (x: Family) => done.filter((m) => m.family === x).length;
  const journal = f.photos.filter((p) => !p.deleted);
  const visited = f.stops.filter((s) => journal.some((p) => p.date >= s.start && p.date <= s.end));
  const list: Badge[] = [
    { key: 'premier_defi', name: 'Premier défi', desc: 'Une première mission terminée', scope: 'commun', ok: done.length >= 1 },
    { key: 'premiere_destination', name: 'Première destination', desc: 'Une photo enregistrée pendant une étape', scope: 'commun', ok: visited.length >= 1 },
    { key: 'premiere_culture', name: 'Première mission culturelle', desc: 'Une mission Culture terminée', scope: 'commun', ok: fam('culture') >= 1 },
    { key: 'premiere_insolite', name: 'Première expérience insolite', desc: 'Une mission Délire terminée', scope: 'commun', ok: fam('delire') >= 1 },
    { key: 'complices', name: 'Complices', desc: 'Trois missions Complicité terminées', scope: 'commun', ok: fam('complicite') >= 3 },
    { key: 'audacieux', name: 'Audacieux', desc: 'Une mission Dépassement de soi terminée', scope: 'commun', ok: fam('depassement') >= 1 },
    { key: 'photographes', name: 'Collection de souvenirs', desc: 'Dix photos dans le journal', scope: 'commun', ok: journal.length >= 10 },
    { key: 'sable', name: 'Les Sables du Monde', desc: 'Une fiole collectée', scope: 'commun', ok: f.vials.some((v) => v.status === 'collectee' && !v.deleted) },
    { key: 'toutes_missions', name: 'Séjour complet', desc: 'Toutes les missions du séjour terminées (au moins 5)', scope: 'commun', ok: f.missions.length >= 5 && done.length === f.missions.filter((m) => !m.deleted).length },
    { key: 'defi_spirituel', name: 'Notre défi spirituel', desc: 'Objectif commun d’étoiles atteint (récompense symbolique)', scope: 'spirituel', ok: f.prayerGoal > 0 && f.sharedPrayers >= f.prayerGoal }
  ];
  for (const t of f.travelers) {
    const mine = done.filter((m) => m.completedBy?.includes(t));
    list.push({ key: `defi_${t}`, name: `Premier défi de ${t}`, desc: 'Une mission terminée avec sa participation', scope: 'individuel', owner: t, ok: mine.length >= 1 });
    list.push({ key: `explorateur_${t}`, name: `${t}, explorateur`, desc: 'Cinq missions avec sa participation', scope: 'individuel', owner: t, ok: mine.length >= 5 });
    list.push({ key: `bilan_${t}`, name: `Le carnet de ${t}`, desc: 'Questionnaire de fin rempli', scope: 'individuel', owner: t, ok: f.answers.some((a) => a.traveler === t && Object.values(a.answers).some((v) => v.trim())) });
  }
  return list;
}

export interface GlobalFacts { trips: Trip[]; stops: Stop[]; missions: Mission[]; photos: Photo[]; vials: Vial[]; tripTrophies: number; visited?: { country: string; deleted?: boolean }[] }
export function globalStats(g: GlobalFacts) {
  const closed = g.trips.filter((t) => t.closed && !t.deleted);
  const closedIds = new Set(closed.map((t) => t.id));
  const countries = new Set(g.stops.filter((s) => closedIds.has(s.tripId) && s.country).map((s) => s.country.trim().toLowerCase()));
  for (const v of g.visited ?? []) if (!v.deleted && v.country) countries.add(v.country.trim().toLowerCase());
  const done = g.missions.filter((m) => m.status === 'terminee' && !m.deleted);
  return {
    trips: closed.length,
    countries: countries.size,
    missions: done.length,
    challenges: done.filter((m) => m.family === 'depassement' || m.family === 'delire').length,
    experiences: done.filter((m) => m.family === 'depassement').length,
    trophies: g.tripTrophies,
    photos: g.photos.filter((p) => !p.deleted).length,
    vials: g.vials.filter((v) => v.status === 'collectee' && !v.deleted).length,
    xp: xpOf(g.missions)
  };
}

export const QUESTIONS = [
  { key: 'q1', text: 'Quel a été ton meilleur souvenir ?' },
  { key: 'q2', text: 'Quelle expérience t’a le plus surpris ?' },
  { key: 'q3', text: 'Quel moment t’a fait le plus rire ?' },
  { key: 'q4', text: 'Qu’as-tu préféré découvrir ?' },
  { key: 'q5', text: 'Quelle activité aimerais-tu refaire ?' },
  { key: 'q6', text: 'De quoi es-tu le plus fier ?' },
  { key: 'q7', text: 'Qu’as-tu osé faire que tu n’aurais peut-être pas fait avant ?' },
  { key: 'q8', text: 'Quel moment aimerais-tu revivre ?' }
];

/** Réponses identiques (même texte, sans tenir compte des majuscules et de la ponctuation). Aucune interprétation. */
export function sameAnswer(a?: string, b?: string) {
  const n = (s?: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  return !!n(a) && n(a) === n(b);
}
