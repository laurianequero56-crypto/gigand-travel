/**
 * Export, import, fusion et restauration.
 * Aucune synchronisation automatique : les données passent d'un iPhone à l'autre
 * uniquement par un fichier que vous envoyez vous-mêmes (AirDrop, Messages…).
 * Format : un fichier .zip contenant data.json + les photos et documents.
 * Les anciens fichiers .json (version 1, fichier de voyage) restent lisibles.
 */
import JSZip from 'jszip';
import { db, SYNC_TABLES, BLOB_TABLES, type Base, type SyncTable, getSettings, patchSettings } from './db';

export const FORMAT = 'gigand-travel';
export const FORMAT_VERSION = 2;

export interface Bundle {
  format: typeof FORMAT;
  version: number;
  exportedAt: number;
  kind: 'sauvegarde' | 'partage' | 'voyage';
  from?: string;
  data: Partial<Record<SyncTable, Base[]>>;
}
type WithBlob = Base & { blob?: Blob };

/**
 * Fusion pure : pour chaque id, la version la plus récente gagne.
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

/** Filtre de confidentialité pour l'envoi à l'autre iPhone. */
export function privacyFilter(data: Bundle['data']): Bundle['data'] {
  const out = { ...data };
  const profiles = (data.profiles ?? []) as Array<Base & { sharePrayers?: boolean }>;
  const sharing = new Set(profiles.filter((p) => p.sharePrayers).map((p) => p.id));
  out.prayers = (data.prayers ?? []).filter((p) => sharing.has((p as Base & { traveler: string }).traveler));
  out.answers = (data.answers ?? []).filter((a) => (a as Base & { shared?: boolean }).shared);
  out.notes = (data.notes ?? []).filter((a) => (a as Base & { shared?: boolean }).shared);
  return out;
}

export async function buildBundle(kind: 'sauvegarde' | 'partage'): Promise<{ bundle: Bundle; files: { table: string; id: string; blob: Blob }[] }> {
  const s = await getSettings();
  let data: Bundle['data'] = {};
  const files: { table: string; id: string; blob: Blob }[] = [];
  for (const t of SYNC_TABLES) {
    const rows = await (db[t] as unknown as { toArray(): Promise<WithBlob[]> }).toArray();
    data[t] = rows.map((r) => {
      if ((BLOB_TABLES as readonly string[]).includes(t) && r.blob) {
        files.push({ table: t, id: r.id, blob: r.blob });
        const { blob: _b, ...rest } = r;
        return rest;
      }
      return r;
    });
  }
  if (kind === 'partage') data = privacyFilter(data);
  const keep = new Set((data.photos ?? []).map((r) => r.id).concat((data.documents ?? []).map((r) => r.id)));
  return { bundle: { format: FORMAT, version: FORMAT_VERSION, exportedAt: Date.now(), kind, from: s.owner, data }, files: files.filter((f) => keep.has(f.id)) };
}

export async function makeZip(bundle: Bundle, files: { table: string; id: string; blob: Blob }[]) {
  const zip = new JSZip();
  zip.file('data.json', JSON.stringify(bundle));
  for (const f of files) zip.file(`files/${f.table}/${f.id}`, f.blob);
  return zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' });
}

export function parseBundle(text: string): Bundle {
  let obj: unknown;
  try { obj = JSON.parse(text); } catch { throw new Error('Ce fichier n’est pas lisible.'); }
  const b = obj as Bundle;
  if (!b || b.format !== FORMAT || typeof b.data !== 'object') throw new Error('Ce fichier n’est pas une sauvegarde Gigand Travel.');
  if (b.version > FORMAT_VERSION) throw new Error('Ce fichier vient d’une version plus récente de l’application. Rouvrez l’application pour la mettre à jour.');
  return b;
}

/** Lit un fichier .zip (version finale) ou .json (version 1 / fichier de voyage). */
export async function readImportFile(f: File | Blob): Promise<Bundle> {
  const head = new Uint8Array(await f.slice(0, 2).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const zip = await JSZip.loadAsync(f);
    const dj = zip.file('data.json');
    if (!dj) throw new Error('Archive incomplète : data.json introuvable.');
    const b = parseBundle(await dj.async('string'));
    for (const t of BLOB_TABLES) {
      for (const r of (b.data[t] ?? []) as WithBlob[]) {
        const entry = zip.file(`files/${t}/${r.id}`);
        if (entry) {
          const mime = (r as WithBlob & { mime?: string }).mime ?? (t === 'photos' ? 'image/jpeg' : 'application/octet-stream');
          r.blob = new Blob([await entry.async('arraybuffer')], { type: mime });
        }
      }
    }
    return b;
  }
  return parseBundle(await f.text());
}

export interface MergeReport { added: number; updated: number; kept: number; duplicates: number }

/** Fusionne un fichier dans les données locales, sans rien effacer. */
export async function importMerge(b: Bundle): Promise<MergeReport> {
  const total: MergeReport = { added: 0, updated: 0, kept: 0, duplicates: 0 };
  const localHashes = new Map((await db.photos.toArray()).filter((p) => p.hash).map((p) => [p.hash!, p.id]));
  await db.transaction('rw', SYNC_TABLES.map((t) => db[t]), async () => {
    for (const t of SYNC_TABLES) {
      let incoming = (b.data[t] ?? []) as WithBlob[];
      if (!incoming.length) continue;
      if (t === 'photos') {
        // Même photo enregistrée deux fois sous des identifiants différents : on ne la duplique pas.
        incoming = incoming.filter((p) => {
          const h = (p as WithBlob & { hash?: string }).hash;
          const other = h ? localHashes.get(h) : undefined;
          if (other && other !== p.id) { total.duplicates++; return false; }
          return true;
        });
      }
      const table = db[t] as unknown as { bulkGet(ids: string[]): Promise<(WithBlob | undefined)[]>; bulkPut(r: Base[]): Promise<unknown> };
      const local = (await table.bulkGet(incoming.map((r) => r.id))).filter(Boolean) as WithBlob[];
      const r = mergeRecords(local, incoming);
      // Ne jamais perdre un fichier local si la version reçue n'en contient pas.
      const localById = new Map(local.map((x) => [x.id, x]));
      const rows = r.toWrite.map((x) => (x.blob || !localById.get(x.id)?.blob ? x : { ...x, blob: localById.get(x.id)!.blob }));
      if (rows.length) await table.bulkPut(rows);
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

export async function wipeAll() {
  await db.delete();
  await db.open();
}

/** Partage un fichier : feuille de partage iOS si possible, sinon téléchargement. */
export async function shareBlob(blob: Blob, filename: string, type: string) {
  const file = new File([blob], filename, { type });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if ((e as Error).name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

export async function exportAndShare(kind: 'sauvegarde' | 'partage', owner: string) {
  const { bundle, files } = await buildBundle(kind);
  const zip = await makeZip(bundle, files);
  const ok = await shareBlob(zip, `gigand-${kind}-${owner}-${fileStamp()}.zip`, 'application/zip');
  if (ok) await patchSettings(kind === 'sauvegarde' ? { lastBackup: Date.now() } : { lastShare: Date.now() });
  return { ok, photos: files.length, size: zip.size };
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

/** Partage un texte (WhatsApp, Messages…) ; sinon le copie. */
export async function shareText(text: string) {
  try {
    if (navigator.share) { await navigator.share({ text }); return 'Partagé.'; }
  } catch (e) { if ((e as Error).name === 'AbortError') return ''; }
  try { await navigator.clipboard.writeText(text); return 'Texte copié : collez-le dans WhatsApp ou Messages.'; }
  catch { return 'Partage indisponible : sélectionnez le texte pour le copier.'; }
}
