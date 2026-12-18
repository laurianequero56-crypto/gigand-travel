/** Retour visuel de déblocage : étoiles dorées + coffre qui s'ouvre (animation légère, désactivée si « Réduire les animations »). */

export function Celebration({ title, text, chest, onClose }: { title: string; text: string; chest?: boolean; onClose: () => void }) {
  const stars = Array.from({ length: 14 }, (_, i) => i);
  return (
    <div className="celebrate" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="celebrate-box" onClick={(e) => e.stopPropagation()}>
        <div className="burst" aria-hidden="true">
          {stars.map((i) => <span key={i} style={{ ['--a' as string]: `${(360 / stars.length) * i}deg`, ['--d' as string]: `${60 + (i % 3) * 22}px` }}>★</span>)}
        </div>
        {chest ? <Chest openState /> : <span className="big-star" aria-hidden="true">★</span>}
        <p className="title-serif">{title}</p>
        <p className="small">{text}</p>
        <button className="btn btn-primary wide" onClick={onClose}>Continuer</button>
      </div>
    </div>
  );
}

export function Chest({ openState }: { openState: boolean }) {
  return (
    <svg width="72" height="64" viewBox="0 0 72 64" aria-hidden="true" className={openState ? 'chest open' : 'chest'}>
      <rect x="6" y="26" width="60" height="34" rx="6" fill="#D6B77A" stroke="#244C48" strokeWidth="2" />
      <path className="lid" d="M6 30 Q6 8 36 8 Q66 8 66 30 Z" fill="#E8CF9C" stroke="#244C48" strokeWidth="2" />
      <rect x="30" y="26" width="12" height="14" rx="3" fill="#F5EBDD" stroke="#244C48" strokeWidth="2" />
    </svg>
  );
}

