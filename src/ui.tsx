/** Petits composants d'interface partagés. */
import { useState, type ReactNode } from 'react';
import { STATUS_LABELS, type Status } from './db';

const ICONS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  explore: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z',
  flag: 'M5 21V4h11l-2 4 2 4H5',
  photo: 'M3 5h18v14H3zM9 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4M21 16l-5-5-8 8',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  trash: 'M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plane: 'M2 13l8-1 5-8h2l-2 8 5 1 2-2h1l-1 4 1 4h-1l-2-2-5 1 2 8h-2l-5-8-8-1z',
  bed: 'M3 18V7M3 14h18v4M21 14v-3a3 3 0 0 0-3-3h-7v6M7 11a1.5 1.5 0 1 0 0-.1',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7l2 5-2 5-2-5z'
};

export function Icon({ name, size = 22, fill = 'none', stroke = 'currentColor', label }: { name: string; size?: number; fill?: string; stroke?: string; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      <path d={ICONS[name]} />
    </svg>
  );
}

export function StatusPill({ status }: { status: Status }) {
  return <span className={`pill pill-${status}`}>{STATUS_LABELS[status]}</span>;
}

export function Card({ children, className = '', dark }: { children: ReactNode; className?: string; dark?: boolean }) {
  return <section className={`card ${dark ? 'card-dark' : ''} ${className}`}>{children}</section>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export type FieldDef = {
  key: string; label: string;
  type?: 'text' | 'date' | 'time' | 'number' | 'select' | 'textarea' | 'url';
  options?: { value: string; label: string }[];
  required?: boolean; placeholder?: string; step?: string;
};

/** Feuille modale avec formulaire court. */
export function FormSheet({ title, fields, initial, onSave, onClose, onDelete, extra }: {
  title: string; fields: FieldDef[]; initial: Record<string, unknown>;
  onSave: (v: Record<string, unknown>) => void | Promise<void>; onClose: () => void; onDelete?: () => void; extra?: ReactNode;
}) {
  const [v, setV] = useState<Record<string, unknown>>(initial);
  const [err, setErr] = useState('');
  const set = (k: string, val: unknown) => setV((o) => ({ ...o, [k]: val }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of fields) if (f.required && !String(v[f.key] ?? '').trim()) { setErr(`« ${f.label} » est obligatoire.`); return; }
    const out: Record<string, unknown> = { ...v };
    for (const f of fields) if (f.type === 'number') out[f.key] = v[f.key] === '' || v[f.key] == null ? undefined : Number(v[f.key]);
    await onSave(out);
  };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="btn-text" onClick={onClose}>Fermer</button>
        </div>
        {fields.map((f) => (
          <label key={f.key} className="field">
            <span>{f.label}{f.required ? ' *' : ''}</span>
            {f.type === 'select' ? (
              <select value={String(v[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)}>
                {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea rows={3} value={String(v[f.key] ?? '')} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
            ) : (
              <input type={f.type === 'url' ? 'url' : f.type ?? 'text'} step={f.step} inputMode={f.type === 'number' ? 'decimal' : undefined}
                value={v[f.key] == null ? '' : String(v[f.key])} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
            )}
          </label>
        ))}
        {extra}
        {err && <p className="error" role="alert">{err}</p>}
        <div className="sheet-actions">
          {onDelete && <button type="button" className="btn btn-danger" onClick={() => { if (confirm('Supprimer cet élément ?')) onDelete(); }}>Supprimer</button>}
          <button type="submit" className="btn btn-primary">Enregistrer</button>
        </div>
      </form>
    </div>
  );
}

export const STATUS_OPTIONS = (Object.keys(STATUS_LABELS) as Status[]).map((s) => ({ value: s, label: STATUS_LABELS[s] }));

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
export function fmtDate(iso?: string, withDay = false) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${withDay ? DAYS[dt.getUTCDay()] + ' ' : ''}${d} ${MONTHS[m - 1]}`;
}
export function fmtRange(a: string, b: string) {
  if (!a || !b) return '';
  const ya = a.slice(0, 4), yb = b.slice(0, 4);
  return `${fmtDate(a)}${ya !== yb ? ' ' + ya : ''} – ${fmtDate(b)} ${yb}`;
}
export function fmtTime(t?: string) { return t ? t.replace(':', ' h ') : ''; }
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function money(n: number | undefined, cur: string) {
  if (n == null || isNaN(n)) return '—';
  try { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(n); }
  catch { return `${n.toFixed(2)} ${cur}`; }
}
export function safeUrl(u?: string) {
  if (!u) return undefined;
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : undefined; } catch { return undefined; }
}
