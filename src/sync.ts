/**
 * Export, import, fusion et restauration.
 * Aucune synchronisation automatique : les données passent d'un iPhone à l'autre
 * uniquement par un fichier que vous envoyez vous-mêmes (AirDrop, Messages…).
 */
import { db, SYNC_TABLES, type Base, type SyncTable, getSettings, patchSettings } from './db';

export const FORMAT = 'gigand-travel';
export const FORMAT_VERSION = 1;

export interface Bundle {
  format: typeof FORMAT;
  version: number;
  exportedAt: number;
  kind: 'sauvegarde' | 'partage' | 'voyage';
  from?: string;
  data: Partial<Record<SyncTable, Base[]>>;
}

/**
 * Fusion pure : pour chaque id, la version la plus récente gagne.
 * Renvoie les enregistrements à écrire et un petit bilan.
 */
export function mergeRecords<T extends Base>(local: T[], incoming: T[]) {
  const byId = new Map(local.map((r) => [r.id, r]));
  const toWrite: T[] = [];
  let added = 0, updated = 0, kept = 0;
  for (const rec of incoming) {
    if (!rec || typeof rec.id !== 'string') continue;
    const cur = byId.get(rec.id);
    if (!cur) { toWrite.push(rec); added++; }
    else if ((rec.updatedAt ?? 0) > (cur.updatedAt ?? 0)) { toWrite.push(rec); updated++; }
    else kept++;
  }
  return { toWrite, added, updated, kept };
}

/**
 * Prépare un fichier.
 * - 'sauvegarde' : tout, y compris votre suivi de prière privé (pour restaurer votre propre iPhone).
 * - 'partage' : pour l'autre iPhone ; votre suivi de prière n'est inclus que si vous avez accepté de le partager.
 */
export async function buildBundle(kind: 'sauvegarde' | 'partage'): Promise<Bundle> {
  const s = await getSettings();
  const data: Bundle['data'] = {};
  for (const t of SYNC_TABLES) data[t] = await (db[t] as unknown as { toArray(): Promise<Base[]> }).toArray();
  if (kind === 'partage') {
    const profiles = (data.profiles ?? []) as Array<Base & { name?: string; sharePrayers?: boolean }>;
    const sharing = new Set(profiles.filter((p) => p.sharePrayers).map((p) => p.id));
    // On n'envoie que les validations des voyageurs qui ont accepté le partage.
    data.prayers = (data.prayers ?? []).filter((p) => sharing.has((p as Base & { traveler: string }).traveler));
  }
  return { format: FORMAT, version: FORMAT_VERSION, exportedAt: Date.now(), kind, from: s.owner, data };
}

export function parseBundle(text: string): Bundle {
  let obj: unknown;
  try { obj = JSON.parse(text); } catch { throw new Error('Ce fichier n’est pas lisible (JSON invalide).'); }
  const b = obj as Bundle;
  if (!b || b.format !== FORMAT || typeof b.data !== 'object') throw new Error('Ce fichier n’est pas une sauvegarde Gigand Travel.');
  if (b.version > FORMAT_VERSION) throw new Error('Ce fichier vient d’une version plus récente de l’application. Mettez-la à jour.');
  return b;
}

export interface MergeReport { added: number; updated: number; kept: number }

/** Fusionne un fichier dans les données locales, sans rien effacer. */
export async function importMerge(b: Bundle): Promise<MergeReport> {
  const total: MergeReport = { added: 0, updated: 0, kept: 0 };
  await db.transaction('rw', SYNC_TABLES.map((t) => db[t]), async () => {
    for (const t of SYNC_TABLES) {
      const incoming = (b.data[t] ?? []) as Base[];
      if (!incoming.length) continue;
      const table = db[t] as unknown as { bulkGet(ids: string[]): Promise<(Base | undefined)[]>; bulkPut(r: Base[]): Promise<unknown> };
      const local = (await table.bulkGet(incoming.map((r) => r.id))).filter(Boolean) as Base[];
      const r = mergeRecords(local, incoming);
      if (r.toWrite.length) await table.bulkPut(r.toWrite);
      total.added += r.added; total.updated += r.updated; total.kept += r.kept;
    }
  });
  return total;
}

/** Restauration : remplace toutes les données par celles du fichier. */
export async function restoreAll(b: Bundle) {
  await db.transaction('rw', SYNC_TABLES.map((t) => db[t]), async () => {
    for (const t of SYNC_TABLES) {
      const table = db[t] as unknown as { clear(): Promise<void>; bulkPut(r: Base[]): Promise<unknown> };
      await table.clear();
      const rows = (b.data[t] ?? []) as Base[];
      if (rows.length) await table.bulkPut(rows);
    }
  });
}

/** Supprime toutes les données de cet appareil. */
export async function wipeAll() {
  await db.delete();
  await db.open();
}

/** Envoie le fichier : feuille de partage iOS si possible, sinon téléchargement. */
export async function shareOrDownload(b: Bundle, filename: string) {
  const blob = new Blob([JSON.stringify(b)], { type: 'application/json' });
  const file = new File([blob], filename, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Gigand Travel' }); }
    catch (e) { if ((e as Error).name !== 'AbortError') throw e; else return false; }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  if (b.kind === 'sauvegarde') await patchSettings({ lastBackup: Date.now() });
  return true;
}

export function fileStamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}h${p(d.getMinutes())}`;
}

/** Repère les doublons probables d'activités (même voyage, même jour, même titre). */
export function findDuplicates<T extends Base & { tripId: string; date: string; title: string }>(rows: T[]) {
  const seen = new Map<string, T>();
  const dups: T[] = [];
  for (const r of rows.filter((x) => !x.deleted).sort((a, b) => a.updatedAt - b.updatedAt)) {
    const k = `${r.tripId}|${r.date}|${r.title.trim().toLowerCase()}`;
    if (seen.has(k)) dups.push(r); else seen.set(k, r);
  }
  return dups;
}
