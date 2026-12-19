/**
 * Les trois souvenirs finaux, générés entièrement sur l'iPhone (aucune API) :
 * affiche (A4 / carré / téléphone), page de passeport, magazine PDF.
 */
import { jsPDF } from 'jspdf';
import { db, type Note, type Photo, type Trip, type Stop, type Mission, type Answers, type Vial, type Stay, type Activity, type Expense } from './db';
import { defaultGoal, daysBetween } from './prayer';
import { toTripCurrency } from './forms';
import { tripBadges, levelFor, xpOf, QUESTIONS, sameAnswer, type Badge } from './game';

const C = { turq: '#42AFA9', turqD: '#1F6B66', mint: '#DDF2ED', sand: '#F5EBDD', gold: '#D6B77A', green: '#244C48', white: '#FFFFFF', muted: '#5E6E6B' };
const SERIF = 'ui-serif, "New York", Georgia, serif';
const SANS = '-apple-system, "SF Pro Text", Helvetica, Arial, sans-serif';
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const fdate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const frange = (a: string, b: string) => `${fdate(a).replace(/ \d{4}$/, a.slice(0, 4) === b.slice(0, 4) ? '' : ' ' + a.slice(0, 4))} – ${fdate(b)}`;

export interface TripPack {
  trip: Trip; stops: Stop[]; stays: Stay[]; activities: Activity[]; expenses: Expense[]; missions: Mission[];
  photos: Photo[]; vials: Vial[]; answers: Answers[]; notes: Note[]; badges: Badge[]; sharedPrayers: number; goal: number; travelers: string[];
}

/** Rassemble tout ce qu'il faut pour un voyage, directement depuis la base locale. */
export async function loadPack(tripId: string): Promise<TripPack> {
  const alive = <T extends { deleted?: boolean }>(r: T[]) => r.filter((x) => !x.deleted);
  const by = <T extends { deleted?: boolean }>(t: { where(i: string): { equals(v: string): { toArray(): Promise<T[]> } } }) => t.where('tripId').equals(tripId).toArray().then(alive);
  const trip = (await db.trips.get(tripId))!;
  const [stops, stays, activities, expenses, missions, photos, vials, answers] = await Promise.all([
    by<Stop>(db.stops), by<Stay>(db.stays), by<Activity>(db.activities), by<Expense>(db.expenses), by<Mission>(db.missions),
    by<Photo>(db.photos), by<Vial>(db.vials), by<Answers>(db.answers)
  ]);
  const notes = (await by<Note>(db.notes)).filter((n) => n.shared && n.text.trim());
  stops.sort((a, b) => a.start.localeCompare(b.start));
  photos.sort((a, b) => a.date.localeCompare(b.date));
  const profiles = alive(await db.profiles.toArray());
  const sharing = new Set(profiles.filter((p) => p.sharePrayers).map((p) => p.id));
  const sharedPrayers = alive(await db.prayers.toArray()).filter((m) => m.done && sharing.has(m.traveler) && m.date >= trip.startDate && m.date <= trip.endDate).length;
  const goal = trip.prayerGoal ?? defaultGoal(trip.startDate, trip.endDate, trip.travelers || 2);
  const travelers = profiles.map((p) => p.id);
  const badges = tripBadges({ trip, stops, missions, photos: photos.filter((p) => p.kind !== 'hebergement'), vials, sharedPrayers, prayerGoal: goal, answers, travelers });
  return { trip, stops, stays, activities, expenses, missions, photos, vials, answers, notes, badges, sharedPrayers, goal, travelers };
}

async function img(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const i = new Image();
  i.src = url;
  await i.decode();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return i;
}
function cover(ctx: CanvasRenderingContext2D, i: HTMLImageElement, x: number, y: number, w: number, h: number, r = 0) {
  const s = Math.max(w / i.naturalWidth, h / i.naturalHeight);
  const sw = w / s, sh = h / s;
  ctx.save();
  if (r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip(); }
  ctx.drawImage(i, (i.naturalWidth - sw) / 2, (i.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines = 6) {
  const words = text.split(/\s+/);
  let line = '', n = 0;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) {
      ctx.fillText(line, x, y + n * lh); n++; line = w;
      if (n >= maxLines - 1) { line = words.slice(words.indexOf(w)).join(' '); break; }
    } else line = t;
  }
  if (line) {
    while (ctx.measureText(line).width > maxW && line.length > 3) line = line.slice(0, -2).trimEnd() + '…';
    ctx.fillText(line, x, y + n * lh); n++;
  }
  return n * lh;
}
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, fill: string) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? R * 0.45 : R; ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
/** Place les noms des étapes sans chevauchement (essaie dessus, dessous, droite, gauche). */
export function placeLabels(pts: { x: number; y: number; w: number; h: number }[], gap: number, bounds?: { w: number; h: number }) {
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  const r = gap * 0.7;
  const hit = (a: { x: number; y: number; w: number; h: number }) => boxes.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
    || pts.some((q) => q.x + r > a.x && q.x - r < a.x + a.w && q.y + r > a.y && q.y - r < a.y + a.h);
  return pts.map((p) => {
    const cands = [
      { x: p.x - p.w / 2, y: p.y - gap - p.h }, { x: p.x - p.w / 2, y: p.y + gap },
      { x: p.x + gap, y: p.y - p.h / 2 }, { x: p.x - gap - p.w, y: p.y - p.h / 2 },
      { x: p.x + gap, y: p.y - gap - p.h }, { x: p.x - gap - p.w, y: p.y + gap },
      { x: p.x - gap - p.w, y: p.y - gap - p.h }, { x: p.x + gap, y: p.y + gap },
      { x: p.x - gap - p.w, y: p.y + p.h + gap }, { x: p.x - gap - p.w, y: p.y - 2 * p.h - gap }
    ].map((c) => ({ ...c, w: p.w, h: p.h }));
    const inside = (c: { x: number; y: number; w: number; h: number }) => !bounds || (c.x >= 2 && c.y >= 2 && c.x + c.w <= bounds.w - 2 && c.y + c.h <= bounds.h - 2);
    const pick = cands.find((c) => inside(c) && !hit(c)) ?? cands.find(inside) ?? cands[0];
    boxes.push(pick);
    return pick;
  });
}

function route(ctx: CanvasRenderingContext2D, stops: Stop[], x: number, y: number, w: number, h: number, s: number) {
  const pts = stops.filter((p) => p.lat != null && p.lng != null);
  ctx.fillStyle = C.mint; ctx.beginPath(); ctx.roundRect(x, y, w, h, 18 * s); ctx.fill();
  if (pts.length < 2) return;
  const P = 40 * s;
  const xs = pts.map((p) => p.lng!), ys = pts.map((p) => p.lat!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = (v: number) => x + P + ((v - x0) / (x1 - x0 || 1)) * (w - 2 * P);
  const sy = (v: number) => y + h - P - ((v - y0) / (y1 - y0 || 1)) * (h - 2 * P);
  ctx.setLineDash([10 * s, 8 * s]); ctx.strokeStyle = C.turq; ctx.lineWidth = 4 * s; ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(sx(p.lng!), sy(p.lat!)) : ctx.moveTo(sx(p.lng!), sy(p.lat!)))); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = `600 ${20 * s}px ${SANS}`;
  const labels = placeLabels(pts.map((p) => ({ x: sx(p.lng!), y: sy(p.lat!), w: ctx.measureText(p.city).width, h: 20 * s })), 14 * s);
  pts.forEach((p) => {
    ctx.fillStyle = C.gold; ctx.strokeStyle = C.green; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(sx(p.lng!), sy(p.lat!), 9 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
  ctx.fillStyle = C.green; ctx.textBaseline = 'top';
  pts.forEach((p, i) => ctx.fillText(p.city, labels[i].x, labels[i].y));
  ctx.textBaseline = 'alphabetic';
}
const toBlob = (c: HTMLCanvasElement, type = 'image/jpeg', q = 0.92) => new Promise<Blob>((r) => c.toBlob((b) => r(b!), type, q));
const journal = (p: TripPack) => p.photos.filter((x) => x.blob && (x.kind === 'journal' || x.kind === 'defi' || x.kind === 'mission'));

export const POSTER_SIZES = { a4: [1240, 1754], carre: [1600, 1600], telephone: [1170, 2532] } as const;

/** Affiche souvenir. */
export async function drawPoster(p: TripPack, format: keyof typeof POSTER_SIZES) {
  const [W, H] = POSTER_SIZES[format];
  const s = W / 1240;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = C.sand; ctx.fillRect(0, 0, W, H);
  const M = 80 * s;
  // Bandeau titre
  const headH = (format === 'carre' ? 330 : 400) * s;
  ctx.fillStyle = C.green; ctx.fillRect(0, 0, W, headH);
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(W - 170 * s, 150 * s, 80 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.gold; ctx.font = `600 ${26 * s}px ${SANS}`; ctx.fillText('GIGAND TRAVEL · NOTRE AVENTURE', M, 90 * s);
  ctx.fillStyle = C.sand; ctx.font = `700 ${96 * s}px ${SERIF}`;
  wrap(ctx, p.trip.name, M, 200 * s, W - 2 * M - 160 * s, 100 * s, 2);
  ctx.font = `500 ${32 * s}px ${SANS}`; ctx.fillStyle = '#CFE3DF';
  ctx.fillText(frange(p.trip.startDate, p.trip.endDate), M, headH - 90 * s);
  ctx.fillText(p.stops.map((x) => x.city).join(' · '), M, headH - 44 * s);
  let y = headH + 50 * s;
  // Photos
  const ph = journal(p).slice(0, 3);
  const routeH = 300 * s;
  const footer = 470 * s;
  const photoH = Math.max(200 * s, H - y - routeH - footer - 60 * s);
  if (ph.length) {
    const ims = await Promise.all(ph.map((x) => img(x.blob!)));
    if (ims.length === 1) cover(ctx, ims[0], M, y, W - 2 * M, photoH, 24 * s);
    else {
      const bigW = (W - 2 * M) * 0.62, gap = 20 * s;
      cover(ctx, ims[0], M, y, bigW, photoH, 24 * s);
      const sw = W - 2 * M - bigW - gap, sh = ims.length === 3 ? (photoH - gap) / 2 : photoH;
      cover(ctx, ims[1], M + bigW + gap, y, sw, sh, 24 * s);
      if (ims[2]) cover(ctx, ims[2], M + bigW + gap, y + sh + gap, sw, sh, 24 * s);
    }
  } else {
    ctx.fillStyle = C.mint; ctx.beginPath(); ctx.roundRect(M, y, W - 2 * M, photoH, 24 * s); ctx.fill();
    ctx.fillStyle = C.turq; ctx.fillRect(M, y + photoH * 0.6, W - 2 * M, photoH * 0.4);
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(W / 2, y + photoH * 0.45, photoH * 0.16, 0, Math.PI * 2); ctx.fill();
  }
  y += photoH + 30 * s;
  route(ctx, p.stops, M, y, W - 2 * M, routeH, s);
  y += routeH + 50 * s;
  // Phrase souvenir
  ctx.fillStyle = C.green; ctx.font = `italic 600 ${40 * s}px ${SERIF}`;
  y += wrap(ctx, `« ${p.trip.phrase || 'Notre plus belle aventure, ensemble.'} »`, M, y, W - 2 * M, 50 * s, 2) + 30 * s;
  // Statistiques
  const done = p.missions.filter((m) => m.status === 'terminee').length;
  const stats: [string, string][] = [[String(daysBetween(p.trip.startDate, p.trip.endDate) + 1), 'jours'], [String(p.stops.length), 'étapes'], [String(done), 'missions'], [String(journal(p).length), 'photos']];
  const cw = (W - 2 * M) / stats.length;
  stats.forEach(([n, l], i) => {
    ctx.fillStyle = C.green; ctx.font = `700 ${58 * s}px ${SERIF}`; ctx.fillText(n, M + i * cw, y + 50 * s);
    ctx.fillStyle = C.muted; ctx.font = `500 ${24 * s}px ${SANS}`; ctx.fillText(l, M + i * cw, y + 86 * s);
  });
  y += 130 * s;
  // Trophées
  const tro = p.badges.filter((b) => b.ok).slice(0, 6);
  ctx.font = `600 ${22 * s}px ${SANS}`;
  let x = M;
  for (const b of tro) {
    const tw = ctx.measureText(b.name).width + 64 * s;
    if (x + tw > W - M) { x = M; y += 54 * s; }
    if (y > H - 60 * s) break;
    ctx.fillStyle = C.green; ctx.beginPath(); ctx.roundRect(x, y, tw, 44 * s, 22 * s); ctx.fill();
    star(ctx, x + 24 * s, y + 22 * s, 11 * s, C.gold);
    ctx.fillStyle = C.sand; ctx.fillText(b.name, x + 44 * s, y + 30 * s);
    x += tw + 12 * s;
  }
  return toBlob(c);
}

/** Page de passeport à collectionner. */
export async function drawPassport(p: TripPack, pageNo = 1) {
  const W = 1056, H = 1500, s = 1;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FBF5EA'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(66,175,169,.12)'; ctx.lineWidth = 2;
  for (let i = -H; i < W; i += 28) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.stroke(); }
  ctx.strokeStyle = C.gold; ctx.lineWidth = 4; ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.fillStyle = C.green; ctx.font = `600 26px ${SANS}`; ctx.fillText('PASSEPORT GIGAND TRAVEL', 80, 110);
  ctx.textAlign = 'right'; ctx.fillText(`PAGE ${pageNo}`, W - 80, 110); ctx.textAlign = 'left';
  ctx.font = `700 64px ${SERIF}`; wrap(ctx, p.trip.name, 80, 200, W - 160, 70, 2);
  ctx.font = `500 30px ${SANS}`; ctx.fillStyle = C.muted;
  ctx.fillText(frange(p.trip.startDate, p.trip.endDate), 80, 320);
  wrap(ctx, p.stops.map((x) => x.city).join(' · '), 80, 362, W - 160, 38, 2);
  // Tampon
  ctx.save(); ctx.translate(W / 2, 640); ctx.rotate(-0.12);
  ctx.strokeStyle = C.turqD; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, 200, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.arc(0, 0, 170, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = C.turqD; ctx.textAlign = 'center';
  const label = (p.trip.countries || p.trip.name).toUpperCase();
  let fs = 40; ctx.font = `700 ${fs}px ${SERIF}`;
  while (ctx.measureText(label).width > 270 && fs > 18) { fs -= 2; ctx.font = `700 ${fs}px ${SERIF}`; }
  ctx.fillText(label, 0, -40);
  ctx.font = `600 28px ${SANS}`; ctx.fillText(`${p.trip.startDate.split('-').reverse().join('.')}`, 0, 20);
  ctx.fillText(`${p.trip.endDate.split('-').reverse().join('.')}`, 0, 58);
  star(ctx, 0, -100, 20, C.gold); star(ctx, -60, 110, 12, C.gold); star(ctx, 60, 110, 12, C.gold);
  ctx.restore(); ctx.textAlign = 'left';
  // Illustration (soleil, mer, palmier)
  const iy = 900;
  ctx.fillStyle = C.mint; ctx.beginPath(); ctx.roundRect(80, iy, 560, 240, 20); ctx.fill();
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(540, iy + 80, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.turq; ctx.fillRect(80, iy + 150, 560, 60);
  ctx.fillStyle = C.sand; ctx.beginPath(); ctx.moveTo(80, iy + 200); ctx.quadraticCurveTo(360, iy + 180, 640, iy + 200); ctx.lineTo(640, iy + 240); ctx.lineTo(80, iy + 240); ctx.fill();
  ctx.strokeStyle = C.green; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(180, iy + 210); ctx.quadraticCurveTo(190, iy + 130, 220, iy + 70); ctx.stroke();
  ctx.lineWidth = 7; for (const [dx, dy] of [[-60, 10], [60, -10], [30, -50], [-40, -40]]) { ctx.beginPath(); ctx.moveTo(220, iy + 70); ctx.quadraticCurveTo(220 + dx / 2, iy + 70 + dy - 20, 220 + dx, iy + 70 + dy); ctx.stroke(); }
  // Fiole
  const vial = p.vials.find((v) => v.status === 'collectee');
  const vx = 720, vy = iy;
  ctx.fillStyle = '#B08A57'; ctx.fillRect(vx + 70, vy, 60, 34);
  ctx.fillStyle = C.white; ctx.strokeStyle = C.green; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(vx + 30, vy + 34, 140, 200, 30); ctx.fill(); ctx.stroke();
  if (vial) { ctx.fillStyle = '#D6B77A'; ctx.beginPath(); ctx.roundRect(vx + 36, vy + 130, 128, 98, 24); ctx.fill(); }
  ctx.fillStyle = C.green; ctx.font = `600 22px ${SANS}`; ctx.textAlign = 'center';
  ctx.fillText(vial ? `Sable · ${vial.place}` : 'Fiole à venir', vx + 100, vy + 270); ctx.textAlign = 'left';
  // Trophées
  let ty = 1230;
  ctx.font = `600 24px ${SANS}`; ctx.fillStyle = C.green; ctx.fillText('TROPHÉES', 80, ty); ty += 20;
  let tx = 80;
  for (const b of p.badges.filter((x) => x.ok).slice(0, 8)) {
    const tw = ctx.measureText(b.name).width + 56;
    if (tx + tw > W - 80) { tx = 80; ty += 50; }
    if (ty > 1340) break;
    ctx.fillStyle = C.green; ctx.beginPath(); ctx.roundRect(tx, ty, tw, 40, 20); ctx.fill();
    star(ctx, tx + 22, ty + 20, 10, C.gold); ctx.fillStyle = C.sand; ctx.fillText(b.name, tx + 40, ty + 28);
    tx += tw + 10;
  }
  ctx.fillStyle = C.green; ctx.font = `italic 600 32px ${SERIF}`;
  wrap(ctx, `« ${p.trip.phrase || 'Notre plus belle aventure, ensemble.'} »`, 80, 1410, W - 160, 38, 2);
  return toBlob(c);
}

/** Recadre une photo pour le PDF. */
async function photoData(blob: Blob, aspect: number, maxW = 1400) {
  const i = await img(blob);
  const w = Math.min(maxW, i.naturalWidth), h = Math.round(w / aspect);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  cover(c.getContext('2d')!, i, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.85);
}
const pdfText = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/[^\x00-\xFF]/g, '');
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Magazine de voyage A4, imprimable. */
export async function buildMagazine(p: TripPack) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 18;
  const T = (s: string) => pdfText(s);
  const bg = (hex: string) => { doc.setFillColor(...rgb(hex)); doc.rect(0, 0, W, H, 'F'); };
  const title = (s: string, y: number, size = 26, color = C.green) => { doc.setFont('times', 'bold'); doc.setFontSize(size); doc.setTextColor(...rgb(color)); doc.text(T(s), M, y); };
  const body = (s: string, y: number, size = 11, color = C.green, width = W - 2 * M) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(...rgb(color));
    const lines = doc.splitTextToSize(T(s), width); doc.text(lines, M, y); return lines.length * size * 0.42;
  };
  const kicker = (s: string, y: number, color = C.muted) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...rgb(color)); doc.text(T(s.toUpperCase()), M, y); };
  const footer = (n: number) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...rgb(C.muted)); doc.text(T(`Gigand Travel · ${p.trip.name} · ${n}`), W / 2, H - 8, { align: 'center' }); };
  let page = 1;
  const next = () => { doc.addPage(); page++; bg(C.sand); footer(page); };
  const phs = journal(p);

  // 1. Couverture
  bg(C.green);
  if (phs[0]) doc.addImage(await photoData(phs[0].blob!, 210 / 190), 'JPEG', 0, 0, 210, 190);
  else { doc.setFillColor(...rgb(C.turq)); doc.rect(0, 0, W, 190, 'F'); doc.setFillColor(...rgb(C.gold)); doc.circle(150, 70, 30, 'F'); }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...rgb(C.gold)); doc.text(T('LE MAGAZINE DE NOTRE VOYAGE'), M, 208);
  doc.setFont('times', 'bold'); doc.setFontSize(40); doc.setTextColor(...rgb(C.sand)); doc.text(doc.splitTextToSize(T(p.trip.name), W - 2 * M), M, 226);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(13); doc.setTextColor(207, 227, 223);
  doc.text(T(frange(p.trip.startDate, p.trip.endDate)), M, 262); doc.text(T(p.stops.map((s) => s.city).join(' · ')), M, 270);

  // 2. Présentation
  next();
  kicker('Présentation du séjour', 28); title(p.trip.name, 42);
  let y = 54;
  if (p.trip.phrase) { doc.setFont('times', 'italic'); doc.setFontSize(16); doc.setTextColor(...rgb(C.turqD)); const l = doc.splitTextToSize(T(`"${p.trip.phrase}"`), W - 2 * M); doc.text(l, M, y); y += l.length * 7 + 6; }
  const done = p.missions.filter((m) => m.status === 'terminee');
  const stats: [string, string][] = [[String(daysBetween(p.trip.startDate, p.trip.endDate) + 1), 'jours'], [String(p.stops.length), 'étapes'], [String(done.length), 'missions'], [String(phs.length), 'photos']];
  stats.forEach(([n, l], i) => { const x = M + i * 44; doc.setFillColor(255, 255, 255); doc.roundedRect(x, y, 40, 26, 4, 4, 'F'); doc.setFont('times', 'bold'); doc.setFontSize(20); doc.setTextColor(...rgb(C.green)); doc.text(n, x + 4, y + 12); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...rgb(C.muted)); doc.text(T(l), x + 4, y + 20); });
  y += 40;
  kicker('Les destinations', y); y += 8;
  for (const s of p.stops) {
    const stay = p.stays.find((x) => x.checkIn >= s.start && x.checkIn < s.end) ?? p.stays.find((x) => x.checkIn === s.start);
    doc.setFont('times', 'bold'); doc.setFontSize(15); doc.setTextColor(...rgb(C.green)); doc.text(T(s.city), M, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...rgb(C.muted));
    doc.text(T(`${fdate(s.start)} - ${fdate(s.end)}${s.area ? ' · ' + s.area : ''}${stay ? ' · ' + stay.name : ''}`), M, y + 6);
    y += 15; if (y > 270) { next(); y = 30; }
  }

  // 3. Les journées
  const dates = [...new Set([...phs.map((x) => x.date), ...p.activities.map((a) => a.date), ...p.notes.map((n) => n.date)])].filter((d) => d >= p.trip.startDate && d <= p.trip.endDate).sort();
  for (const d of dates) {
    next();
    const stop = p.stops.find((s) => s.start <= d && d <= s.end);
    kicker(stop ? `${stop.city} · ${stop.country}` : 'Journée', 26); title(fdate(d), 38, 22);
    let yy = 48;
    const acts = p.activities.filter((a) => a.date === d && a.status !== 'annule');
    for (const a of acts) { yy += body(`• ${a.time ? a.time.replace(':', 'h') + ' - ' : ''}${a.title}${a.note ? ' : ' + a.note : ''}`, yy, 10) + 1.5; }
    const dp = phs.filter((x) => x.date === d).slice(0, 4);
    if (dp.length) {
      yy += 4;
      const gw = (W - 2 * M - 6) / 2, gh = gw * 0.75;
      for (let i = 0; i < dp.length; i++) {
        const x = M + (i % 2) * (gw + 6), py = yy + Math.floor(i / 2) * (gh + 14);
        if (dp.length === 1) { doc.addImage(await photoData(dp[0].blob!, (W - 2 * M) / 110), 'JPEG', M, yy, W - 2 * M, 110); yy += 112; body(dp[0].caption || '', yy + 4, 9, C.muted); yy += 8; break; }
        doc.addImage(await photoData(dp[i].blob!, 4 / 3, 900), 'JPEG', x, py, gw, gh);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...rgb(C.muted)); doc.text(T((dp[i].caption || dp[i].place || '').slice(0, 60)), x, py + gh + 4);
      }
      if (dp.length > 1) yy += Math.ceil(dp.length / 2) * (gh + 14);
    }
    for (const n of p.notes.filter((x) => x.date === d)) { if (yy > 255) break; yy += body(`${n.traveler} : ${n.text}`, yy + 4, 10, C.green) + 4; }
    const anec = phs.filter((x) => x.date === d && x.anecdote).map((x) => x.anecdote!);
    for (const a of anec) { if (yy > 260) break; doc.setFont('times', 'italic'); doc.setFontSize(12); doc.setTextColor(...rgb(C.turqD)); const l = doc.splitTextToSize(T(`"${a}"`), W - 2 * M); doc.text(l, M, yy + 4); yy += l.length * 5.5 + 3; }
  }

  // 4. Moments forts
  next(); kicker('Missions et défis', 26); title('Nos moments forts', 40);
  y = 52;
  if (!done.length) body('Aucune mission terminée pendant ce voyage.', y);
  for (const m of done) {
    if (y > 270) { next(); y = 30; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...rgb(C.green)); doc.text(T(`${m.title}  (+${m.xp} XP)`), M, y);
    y += 5; if (m.anecdote) y += body(`"${m.anecdote}"`, y, 10, C.turqD) + 1; y += 4;
  }

  // 5. Nos réponses (seulement si partagées par chacun)
  const shared = p.answers.filter((a) => a.shared);
  if (shared.length) {
    next(); kicker('Questionnaire de fin', 26); title('Nos réponses', 40);
    y = 52;
    for (const q of QUESTIONS) {
      if (y > 255) { next(); y = 30; }
      doc.setFont('times', 'bold'); doc.setFontSize(13); doc.setTextColor(...rgb(C.green)); doc.text(T(q.text), M, y); y += 6;
      for (const a of shared) { const v = a.answers[q.key]; if (v?.trim()) y += body(`${a.traveler} : ${v}`, y, 10) + 1.5; }
      if (shared.length === 2 && sameAnswer(shared[0].answers[q.key], shared[1].answers[q.key])) { y += body('Même réponse pour vous deux.', y, 9, C.turqD); }
      y += 4;
    }
  }

  // 6. Trophées + bilan
  next(); kicker('Récompenses', 26); title('Nos trophées', 40);
  y = 52;
  const ok = p.badges.filter((b) => b.ok);
  if (!ok.length) y += body('Aucun trophée débloqué pendant ce voyage.', y);
  for (const b of ok) { doc.setFillColor(...rgb(C.gold)); doc.circle(M + 1.5, y - 1.2, 1.5, 'F'); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...rgb(C.green)); doc.text(T(`${b.name} - ${b.desc}`), M + 5, y); y += 5.5; }
  y += 8; kicker('Bilan final', y); y += 8;
  const spent = p.expenses.reduce((s, e) => s + toTripCurrency(e, p.trip), 0);
  const cur = p.trip.currency || 'EUR';
  const lines = [
    `Durée : ${daysBetween(p.trip.startDate, p.trip.endDate) + 1} jours`,
    `Missions terminées : ${done.length} / ${p.missions.length} · ${xpOf(p.missions)} XP · niveau ${levelFor(xpOf(p.missions)).n}`,
    p.trip.budgetPlanned ? `Budget prévu : ${p.trip.budgetPlanned.toFixed(0)} ${cur} · dépensé : ${spent.toFixed(0)} ${cur}` : spent ? `Dépenses enregistrées : ${spent.toFixed(0)} ${cur}` : '',
    p.sharedPrayers ? `Notre défi spirituel : ${p.sharedPrayers} / ${p.goal} étoiles partagées` : '',
    `Fioles de sable : ${p.vials.filter((v) => v.status === 'collectee').map((v) => v.place).join(', ') || 'aucune'}`
  ].filter(Boolean);
  for (const l of lines) y += body(l, y, 11) + 2;

  // 7. Dernière page
  doc.addPage(); page++; bg(C.green);
  const last = phs[phs.length - 1];
  if (last && phs.length > 1) doc.addImage(await photoData(last.blob!, 174 / 130), 'JPEG', M, 40, 174, 130);
  doc.setFont('times', 'italic'); doc.setFontSize(22); doc.setTextColor(...rgb(C.sand));
  doc.text(doc.splitTextToSize(T(`"${p.trip.phrase || 'Notre plus belle aventure, ensemble.'}"`), W - 2 * M), W / 2, 200, { align: 'center' });
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...rgb(C.gold)); doc.text(T('À NOTRE PROCHAINE AVENTURE'), W / 2, 250, { align: 'center' });
  return doc.output('blob');
}

/** Affiche A4 en PDF (impression). */
export async function posterPdf(p: TripPack) {
  const jpg = await drawPoster(p, 'a4');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.addImage(await blobToData(jpg), 'JPEG', 0, 0, 210, 297);
  return doc.output('blob');
}

/** Passeport complet : une page par voyage clôturé. */
export async function passportPdf() {
  const trips = (await db.trips.toArray()).filter((t) => t.closed && !t.deleted).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const doc = new jsPDF({ unit: 'mm', format: [88, 125] });
  for (let i = 0; i < trips.length; i++) {
    if (i) doc.addPage([88, 125]);
    const jpg = await drawPassport(await loadPack(trips[i].id), i + 1);
    doc.addImage(await blobToData(jpg), 'JPEG', 0, 0, 88, 125);
  }
  return { blob: doc.output('blob'), pages: trips.length };
}
function blobToData(b: Blob) { return new Promise<string>((r) => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(b); }); }
