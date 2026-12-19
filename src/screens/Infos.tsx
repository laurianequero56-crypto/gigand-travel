/** Infos pratiques hors ligne : urgences, carte pour le chauffeur, lexique, TDAC. */
import { useState } from 'react';
import { db, save } from '../db';
import type { TripData } from '../data';
import { COUNTRIES, INFO_CHECKED, LEXIQUE, TDAC } from '../info';
import { Card, fmtDate, todayISO } from '../ui';

const fmtTel = (t: string) => t.startsWith('+') ? t.replace(/^(\+\d{2,3})(\d)/, '$1 $2').replace(/(\d{2})(?=(\d{2})+$)/g, '$1 ') : t;

export default function Infos({ data, onClose, start = 'urgences' }: { data: TripData; onClose: () => void; start?: 'urgences' | 'chauffeur' | 'lexique' }) {
  const [tab, setTab] = useState(start);
  const [driver, setDriver] = useState<string | null>(null);
  const [assist, setAssist] = useState(data.trip.assistance ?? '');
  const countries = COUNTRIES.filter((c) => c.match.test(data.trip.countries) || data.stops.some((s) => c.match.test(s.country)));
  const today = todayISO();
  const hasThai = countries.some((c) => c.country === 'Thaïlande');
  const stayNow = data.stays.find((s) => s.checkIn <= today && today < s.checkOut);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet tall" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Infos pratiques">
        <div className="sheet-head"><h2>Infos pratiques</h2><button className="btn-text" onClick={onClose}>Fermer</button></div>
        <div className="segmented">
          <button aria-pressed={tab === 'urgences'} onClick={() => setTab('urgences')}>Urgences</button>
          <button aria-pressed={tab === 'chauffeur'} onClick={() => setTab('chauffeur')}>Chauffeur</button>
          <button aria-pressed={tab === 'lexique'} onClick={() => setTab('lexique')}>Lexique</button>
        </div>

        {tab === 'urgences' && (
          <>
            {countries.length === 0 && <p className="small">Aucune information enregistrée pour les pays de ce voyage.</p>}
            {countries.map((c) => (
              <Card key={c.country}>
                <h3 className="h2">{c.country}</h3>
                {c.emergency.map((e) => (
                  <a key={e.label} className="tel-row" href={`tel:${e.tel}`}>
                    <span className="grow"><strong>{e.label}</strong>{e.note && <span className="block tiny muted">{e.note}</span>}</span>
                    <span className="tel">{e.tel}</span>
                  </a>
                ))}
                <p className="label top-gap">{c.embassy.name}</p>
                <p className="tiny muted">{c.embassy.address}</p>
                {c.embassy.contacts.map((e) => (
                  <a key={e.label} className="tel-row" href={`tel:${e.tel}`}>
                    <span className="grow"><strong>{e.label}</strong>{e.note && <span className="block tiny muted">{e.note}</span>}</span>
                    <span className="tel small">{fmtTel(e.tel!)}</span>
                  </a>
                ))}
              </Card>
            ))}
            {hasThai && (
              <Card>
                <p className="label">Déclaration d’arrivée TDAC</p>
                <p className="small">{TDAC.text}</p>
                <a className="btn" href={TDAC.url} target="_blank" rel="noopener noreferrer">Ouvrir le site officiel</a>
              </Card>
            )}
            <Card>
              <label className="field"><span>Assistance de notre assurance (numéro, contrat…)</span>
                <input value={assist} placeholder="Ex. : +33 1 23 45 67 89 · contrat n°…" onChange={(e) => setAssist(e.target.value)} onBlur={() => save(db.trips, { ...data.trip, assistance: assist })} />
              </label>
              {data.trip.assistance && /\+?\d[\d\s]{6,}/.test(data.trip.assistance) && (
                <a className="btn" href={`tel:${data.trip.assistance.match(/\+?\d[\d\s]{6,}/)![0].replace(/\s/g, '')}`}>Appeler l’assistance</a>
              )}
            </Card>
            <p className="tiny muted">Informations vérifiées le {INFO_CHECKED} sur les sites officiels (diplomatie.gouv.fr, autorités thaïlandaises). Consultables hors connexion.</p>
          </>
        )}

        {tab === 'chauffeur' && (
          <>
            <p className="small">Touchez un hébergement pour l’afficher en grand et le montrer au chauffeur. Astuce : demandez à la réception une carte avec l’adresse écrite en thaï, puis ajoutez-la dans l’adresse de l’hébergement (Explorer › Hébergements).</p>
            {data.stays.map((s) => (
              <button key={s.id} className={`list-card col ${stayNow?.id === s.id ? 'now' : ''}`} onClick={() => setDriver(s.id)}>
                <strong className="serif">{s.name}</strong>
                <span className="tiny muted">{s.city} · {fmtDate(s.checkIn)} → {fmtDate(s.checkOut)}{stayNow?.id === s.id ? ' · hébergement actuel' : ''}</span>
                {!s.address && <span className="tiny neg">Adresse non renseignée</span>}
              </button>
            ))}
          </>
        )}

        {tab === 'lexique' && LEXIQUE.map((g) => (
          <Card key={g.title}>
            <h3 className="h2">{g.title}</h3>
            {g.note && <p className="tiny muted">{g.note}</p>}
            {g.phrases.map((p) => (
              <div key={p.fr} className="phrase">
                <span className="small strong">{p.fr}</span>
                <span className="local" lang={g.lang}>{p.local}</span>
                <span className="tiny muted">{p.say}</span>
              </div>
            ))}
          </Card>
        ))}
      </div>
      {driver && (() => {
        const s = data.stays.find((x) => x.id === driver)!;
        return (
          <div className="driver" onClick={(e) => { e.stopPropagation(); setDriver(null); }} role="dialog" aria-label="Adresse pour le chauffeur">
            <p className="tiny">Please take us to · โปรดพาเราไปที่</p>
            <p className="driver-name">{s.name}</p>
            {s.address && <p className="driver-addr">{s.address}</p>}
            <p className="driver-city">{s.city}</p>
            <p className="tiny">Touchez pour fermer</p>
          </div>
        );
      })()}
    </div>
  );
}
