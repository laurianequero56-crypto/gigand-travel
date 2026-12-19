/**
 * Cérémonie de fin de voyage — toujours lancée et confirmée manuellement.
 * Réponses individuelles privées jusqu'au partage volontaire. Aucune réponse inventée ni interprétée.
 */
import { useState } from 'react';
import { db, save, VIAL_LABELS, type Answers } from '../db';
import { useGlobal, useSettings, type TripData } from '../data';
import { useTripFacts } from '../facts';
import { QUESTIONS, globalStats, levelFor, sameAnswer, xpOf } from '../game';
import { daysBetween } from '../prayer';
import { money } from '../ui';
import { toTripCurrency } from '../forms';
import { Celebration } from './Celebration';

export default function Ceremony({ data, onClose }: { data: TripData; onClose: () => void }) {
  const settings = useSettings();
  const tf = useTripFacts(data);
  const g = useGlobal();
  const [step, setStep] = useState(1);
  const owner = settings?.owner ?? '';
  const mine = data.answers.find((a) => a.traveler === owner);
  const [ans, setAns] = useState<Record<string, string>>(mine?.answers ?? {});
  const [shared, setShared] = useState(mine?.shared ?? false);
  const [saved, setSaved] = useState(false);
  const [party, setParty] = useState(false);
  if (!tf || !g) return null;
  const { trip } = data;
  const done = data.missions.filter((m) => m.status === 'terminee');
  const photos = data.photos.filter((p) => p.kind !== 'hebergement' && p.kind !== 'fiole');
  const spent = data.expenses.reduce((s, e) => s + toTripCurrency(e, trip), 0);
  const cur = trip.currency || 'EUR';
  const sharing = tf.profiles.filter((p) => p.sharePrayers).map((p) => p.name);
  const sharedAnswers = data.answers.filter((a) => a.shared);
  const others = tf.profiles.filter((p) => p.id !== owner).map((p) => p.id);
  const bothShared = sharedAnswers.length >= 2;
  const lvl = levelFor(xpOf(data.missions));

  const saveAnswers = async (share = shared) => {
    const rec: Answers = { id: `${trip.id}|${owner}`, tripId: trip.id, traveler: owner, answers: ans, shared: share, updatedAt: 0 };
    await save(db.answers, rec);
    setSaved(true);
  };
  const close = async () => {
    if (!confirm('Clôturer définitivement ce voyage ? Il rejoindra votre passeport et votre progression globale.')) return;
    await save(db.trips, { ...trip, closed: true, closedAt: Date.now() });
    setParty(true);
  };

  return (
    <div className="ceremony" role="dialog" aria-modal="true" aria-label="Cérémonie de fin de voyage">
      <div className="ceremony-head">
        <button className="btn-text" onClick={onClose}>Fermer</button>
        <div className="steps" aria-label={`Étape ${step} sur 4`}>{[1, 2, 3, 4].map((n) => <span key={n} className={n <= step ? 'on' : ''} />)}</div>
      </div>
      <div className="ceremony-body">
        {step === 1 && (
          <>
            <p className="eyebrow light">Étape 1 · Bilan du voyage</p>
            <h1 className="display light">{trip.name}</h1>
            <div className="grid2 top-gap">
              {[[daysBetween(trip.startDate, trip.endDate) + 1, 'jours'], [data.stops.length, 'destinations'], [data.activities.filter((a) => a.status !== 'annule').length, 'activités au programme'], [done.length, 'missions terminées'], [tf.xp, 'points gagnés'], [tf.badges.filter((b) => b.ok).length, 'trophées'], [photos.length, 'photos']].map(([n, l]) => (
                <div key={String(l)} className="stat dark"><strong>{n}</strong><span className="tiny">{l}</span></div>
              ))}
            </div>
            <p className="small soft top-gap">Destinations : {data.stops.map((s) => s.city).join(', ') || '—'}</p>
            {(trip.budgetPlanned > 0 || spent > 0) && <p className="small soft">Budget : {trip.budgetPlanned ? `prévu ${money(trip.budgetPlanned, cur)} · ` : ''}réel {money(spent, cur)}</p>}
            {done.filter((m) => m.family === 'depassement' || m.family === 'delire').length > 0 && (
              <p className="small soft">Expériences marquantes : {done.filter((m) => m.family === 'depassement' || m.family === 'delire').map((m) => m.title).join(' · ')}</p>
            )}
            {sharing.length > 0 && <p className="small soft">Notre défi spirituel : {tf.facts.sharedPrayers} / {tf.facts.prayerGoal} étoiles partagées par {sharing.join(' et ')}.</p>}
            <button className="btn btn-gold wide top-gap" onClick={() => setStep(2)}>Continuer</button>
          </>
        )}

        {step === 2 && (
          <>
            <p className="eyebrow light">Étape 2 · Mon questionnaire ({owner})</p>
            <p className="small soft">Vos réponses restent privées sur cet iPhone tant que vous ne choisissez pas de les partager.</p>
            {QUESTIONS.map((q) => (
              <label key={q.key} className="field dark"><span>{q.text}</span>
                <textarea rows={2} value={ans[q.key] ?? ''} onChange={(e) => { setAns((a) => ({ ...a, [q.key]: e.target.value })); setSaved(false); }} />
              </label>
            ))}
            <button className="share-toggle" aria-pressed={shared} onClick={() => setShared((s) => !s)}>
              <span>Partager mes réponses pour le bilan commun</span><span className="gold strong">{shared ? 'Oui' : 'Non'}</span>
            </button>
            <button className="btn btn-gold wide" onClick={() => saveAnswers()}>{saved ? 'Réponses enregistrées ✓' : 'Enregistrer mes réponses'}</button>
            <button className="btn btn-ghost wide" onClick={async () => { await saveAnswers(); setStep(3); }}>Continuer</button>
          </>
        )}

        {step === 3 && (
          <>
            <p className="eyebrow light">Étape 3 · Bilan commun</p>
            {!bothShared ? (
              <div className="card">
                <p className="strong">Le bilan commun apparaîtra quand vous aurez tous les deux partagé vos réponses.</p>
                <p className="small">Réponses partagées : {sharedAnswers.map((a) => a.traveler).join(', ') || 'aucune'}.</p>
                <p className="small">Pour réunir les réponses : chacun remplit son questionnaire sur son iPhone et active le partage, puis Mon profil → « Envoyer à l’autre iPhone » et « Importer et fusionner ». {others.length ? `Il manque celles de ${others.filter((o) => !sharedAnswers.some((a) => a.traveler === o)).join(', ') || '—'}.` : ''}</p>
              </div>
            ) : (
              <div className="stack">
                {QUESTIONS.map((q) => {
                  const [a, b] = sharedAnswers;
                  const same = sameAnswer(a.answers[q.key], b.answers[q.key]);
                  return (
                    <div key={q.key} className="card">
                      <p className="label">{q.text}</p>
                      {same && <span className="pill pill-gold">Souvenir identique</span>}
                      {sharedAnswers.map((x) => <p key={x.traveler} className="small"><strong>{x.traveler} :</strong> {x.answers[q.key]?.trim() || '—'}</p>)}
                    </div>
                  );
                })}
                <div className="card">
                  <p className="label">Défis accomplis ensemble</p>
                  <p className="small">{done.filter((m) => (m.completedBy?.length ?? 0) >= 2).map((m) => m.title).join(' · ') || 'Aucun pour l’instant.'}</p>
                </div>
              </div>
            )}
            <button className="btn btn-gold wide top-gap" onClick={() => setStep(4)}>Continuer</button>
          </>
        )}

        {step === 4 && (
          <>
            <p className="eyebrow light">Étape 4 · Cérémonie des récompenses</p>
            <h2 className="display light">Niveau {lvl.n} · {lvl.name}</h2>
            <p className="label light top-gap">Trophées communs</p>
            <p className="small soft">{tf.badges.filter((b) => b.ok && b.scope === 'commun').map((b) => b.name).join(' · ') || 'Aucun'}</p>
            <p className="label light">Trophées individuels</p>
            <p className="small soft">{tf.badges.filter((b) => b.ok && b.scope === 'individuel').map((b) => b.name).join(' · ') || 'Aucun'}</p>
            {tf.badges.some((b) => b.ok && b.scope === 'spirituel') && (
              <div className="card"><p className="title-serif">Notre défi spirituel</p><p className="small">Objectif commun atteint ensemble. Une récompense symbolique, qui ne prétend rien de plus : votre diplôme souvenir figure sur votre page de passeport.</p></div>
            )}
            <p className="label light">Les Sables du Monde</p>
            <p className="small soft">{data.vials.map((v) => `${v.place} : ${VIAL_LABELS[v.status]}`).join(' · ') || 'Aucune fiole renseignée'}</p>
            {sharedAnswers.some((a) => a.answers.q1?.trim()) && (<><p className="label light">Souvenir préféré</p>{sharedAnswers.map((a) => a.answers.q1?.trim() && <p key={a.traveler} className="small soft">{a.traveler} : « {a.answers.q1} »</p>)}</>)}
            <p className="label light">Progression globale</p>
            <p className="small soft">{(() => { const s = globalStats({ ...g, tripTrophies: 0 }); return `${s.trips + (trip.closed ? 0 : 1)} voyage(s) · ${s.missions} missions · ${s.photos} photos · ${s.vials} fiole(s)`; })()}</p>
            {trip.closed ? <p className="note top-gap">Voyage clôturé. Retrouvez l’affiche, la page de passeport et le magazine dans Souvenirs.</p> : (
              <button className="btn btn-gold wide top-gap" onClick={close}>Clôturer le voyage</button>
            )}
          </>
        )}
      </div>
      {party && <Celebration title="Voyage clôturé" text="Une nouvelle page s’ajoute à votre passeport. Créez maintenant votre affiche, votre page de passeport et votre magazine." chest onClose={() => { setParty(false); onClose(); }} />}
    </div>
  );
}
