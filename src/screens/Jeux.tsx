/** Jeux hors ligne pour l'avion et les jours de repos, à deux sur un seul iPhone. */
import { useEffect, useMemo, useState } from 'react';
import G from '../games.json';
import { Card } from '../ui';

type Game = 'menu' | 'morpion' | 'mot' | 'bac' | 'devinettes' | 'bingo' | 'defis' | 'sans';
const GAMES: { id: Game; title: string; desc: string; where: string }[] = [
  { id: 'mot', title: 'Mot mystère', desc: 'Trouvez le mot de 5 lettres en 6 essais', where: 'Avion' },
  { id: 'morpion', title: 'Morpion', desc: 'Le grand classique, scores gardés', where: 'Avion' },
  { id: 'bac', title: 'Petit bac', desc: 'Une lettre, un chrono, 10 catégories', where: 'Avion · repos' },
  { id: 'devinettes', title: 'Devinettes', desc: `${G.devinettes.length} énigmes, réponse cachée`, where: 'Avion · repos' },
  { id: 'bingo', title: 'Bingo du voyage', desc: '16 choses à repérer en Thaïlande', where: 'Sur place' },
  { id: 'defis', title: 'Mini-défis plage & hôtel', desc: 'Tirez un défi au hasard', where: 'Jours de repos' },
  { id: 'sans', title: 'Jeux sans matériel', desc: '20 questions, ni oui ni non…', where: 'Partout' }
];

/** Petite mémoire locale (scores, bingo) sur cet iPhone. */
function useStored<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem('gt-jeux-' + key); return s ? JSON.parse(s) : init; } catch { return init; } });
  const set = (x: T) => { setV(x); try { localStorage.setItem('gt-jeux-' + key, JSON.stringify(x)); } catch { /* ignoré */ } };
  return [v, set];
}

export default function Jeux({ players }: { players: string[] }) {
  const [game, setGame] = useState<Game>('menu');
  const [a, b] = [players[0] ?? 'Joueur 1', players[1] ?? 'Joueur 2'];
  if (game === 'menu') return (
    <div className="stack">
      <p className="small muted">Tout fonctionne sans Internet, même en mode avion. Il existe aussi une version PDF à imprimer.</p>
      {GAMES.map((g) => (
        <button key={g.id} className="list-card col" onClick={() => setGame(g.id)}>
          <span className="row-between"><strong className="serif big-s">{g.title}</strong><span className="pill pill-gold">{g.where}</span></span>
          <span className="small muted">{g.desc}</span>
        </button>
      ))}
    </div>
  );
  return (
    <div className="stack">
      <button className="btn-text back" onClick={() => setGame('menu')}>← Tous les jeux</button>
      {game === 'morpion' && <Morpion a={a} b={b} />}
      {game === 'mot' && <MotMystere />}
      {game === 'bac' && <PetitBac a={a} b={b} />}
      {game === 'devinettes' && <Devinettes />}
      {game === 'bingo' && <Bingo />}
      {game === 'defis' && <Defis />}
      {game === 'sans' && <SansMateriel />}
    </div>
  );
}

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export function winnerOf(c: string[]) {
  for (const [x, y, z] of LINES) if (c[x] && c[x] === c[y] && c[x] === c[z]) return c[x];
  return c.every(Boolean) ? 'nul' : '';
}
function Morpion({ a, b }: { a: string; b: string }) {
  const [cells, setCells] = useState<string[]>(Array(9).fill(''));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [score, setScore] = useStored('morpion', { X: 0, O: 0, nul: 0 });
  const win = winnerOf(cells);
  const name = (s: string) => (s === 'X' ? a : b);
  const play = (i: number) => {
    if (cells[i] || win) return;
    const n = [...cells]; n[i] = turn; setCells(n);
    const w = winnerOf(n);
    if (w) setScore({ ...score, [w]: score[w as 'X'] + 1 });
    setTurn(turn === 'X' ? 'O' : 'X');
  };
  return (
    <Card>
      <h2 className="h2">Morpion</h2>
      <p className="small">{win ? (win === 'nul' ? 'Match nul !' : `${name(win)} gagne !`) : `À ${name(turn)} de jouer (${turn === 'X' ? '✕' : '○'})`}</p>
      <div className="ttt">
        {cells.map((c, i) => <button key={i} aria-label={`Case ${i + 1}${c ? ' : ' + c : ''}`} onClick={() => play(i)} className={c === 'X' ? 'x' : c === 'O' ? 'o' : ''}>{c === 'X' ? '✕' : c === 'O' ? '○' : ''}</button>)}
      </div>
      <p className="small center">{a} {score.X} · {b} {score.O} · nuls {score.nul}</p>
      <div className="row gap"><button className="btn btn-primary grow" onClick={() => setCells(Array(9).fill(''))}>Nouvelle partie</button><button className="btn" onClick={() => setScore({ X: 0, O: 0, nul: 0 })}>Remettre les scores à 0</button></div>
    </Card>
  );
}

export function scoreGuess(guess: string, word: string) {
  const res: ('ok' | 'place' | 'non')[] = Array(word.length).fill('non');
  const left: Record<string, number> = {};
  for (let i = 0; i < word.length; i++) { if (guess[i] === word[i]) res[i] = 'ok'; else left[word[i]] = (left[word[i]] ?? 0) + 1; }
  for (let i = 0; i < word.length; i++) if (res[i] !== 'ok' && left[guess[i]]) { res[i] = 'place'; left[guess[i]]--; }
  return res;
}
function MotMystere() {
  const [idx, setIdx] = useStored('mot-idx', Math.floor(Math.random() * G.motsMystere.length));
  const word = G.motsMystere[idx % G.motsMystere.length];
  const [tries, setTries] = useState<string[]>([]);
  const [cur, setCur] = useState('');
  const won = tries.includes(word), lost = !won && tries.length >= 6;
  useEffect(() => { setTries([]); setCur(''); }, [idx]);
  const add = (l: string) => { if (!won && !lost && cur.length < 5) setCur(cur + l); };
  const submit = () => { if (cur.length === 5) { setTries([...tries, cur]); setCur(''); } };
  const status = useMemo(() => {
    const s: Record<string, string> = {};
    for (const t of tries) scoreGuess(t, word).forEach((r, i) => { const l = t[i]; if (r === 'ok' || (r === 'place' && s[l] !== 'ok') || !s[l]) s[l] = r; });
    return s;
  }, [tries, word]);
  const rows = [...tries, ...(won || lost ? [] : [cur.padEnd(5, ' ')])];
  while (rows.length < 6) rows.push('     ');
  return (
    <Card>
      <h2 className="h2">Mot mystère</h2>
      <p className="tiny muted">Un mot de 5 lettres sur le thème du voyage. Turquoise : bonne place. Doré : lettre présente ailleurs dans le mot.</p>
      <div className="wordle">
        {rows.slice(0, 6).map((r, ri) => {
          const sc = ri < tries.length ? scoreGuess(r, word) : null;
          return <div key={ri} className="wrow">{r.split('').map((l, i) => <span key={i} className={sc ? sc[i] : l.trim() ? 'typed' : ''}>{l}</span>)}</div>;
        })}
      </div>
      {won && <p className="note">Bravo, c’était « {word} » en {tries.length} essai{tries.length > 1 ? 's' : ''} !</p>}
      {lost && <p className="note">Perdu ! Le mot était « {word} ».</p>}
      {!won && !lost && (
        <div className="keyboard">
          {['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'].map((row, i) => (
            <div key={i} className="krow">
              {i === 2 && <button className="kwide" onClick={submit} aria-label="Valider">OK</button>}
              {row.split('').map((l) => <button key={l} className={status[l] ?? ''} onClick={() => add(l)}>{l}</button>)}
              {i === 2 && <button className="kwide" onClick={() => setCur(cur.slice(0, -1))} aria-label="Effacer">⌫</button>}
            </div>
          ))}
        </div>
      )}
      <button className="btn" onClick={() => setIdx((idx + 1 + Math.floor(Math.random() * (G.motsMystere.length - 1))) % G.motsMystere.length)}>Nouveau mot</button>
    </Card>
  );
}

function PetitBac({ a, b }: { a: string; b: string }) {
  const [letter, setLetter] = useState('');
  const [left, setLeft] = useState(0);
  const [score, setScore] = useStored('bac', { a: 0, b: 0 });
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  const draw = () => { setLetter(G.petitBacLettres[Math.floor(Math.random() * G.petitBacLettres.length)]); setLeft(120); };
  return (
    <Card>
      <h2 className="h2">Petit bac</h2>
      <p className="tiny muted">Chacun écrit sur une feuille (ou dans ses notes) un mot par catégorie commençant par la lettre. 2 points si votre mot est unique, 1 point si vous avez le même.</p>
      <div className="bac-letter">{letter || '?'}</div>
      {letter && <p className={`center strong ${left === 0 ? 'neg' : ''}`}>{left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Temps écoulé !'}</p>}
      <button className="btn btn-primary" onClick={draw}>{letter ? 'Nouvelle lettre' : 'Tirer une lettre'}</button>
      <p className="small">{G.petitBacCategories.join(' · ')}</p>
      <div className="grid2">
        {([['a', a], ['b', b]] as const).map(([k, n]) => (
          <div key={k} className="stat"><span className="tiny muted">{n}</span><strong>{score[k]}</strong>
            <div className="row gap"><button className="btn grow" onClick={() => setScore({ ...score, [k]: score[k] + 1 })}>+1</button><button className="btn grow" onClick={() => setScore({ ...score, [k]: score[k] + 2 })}>+2</button></div></div>
        ))}
      </div>
      <button className="btn-text" onClick={() => setScore({ a: 0, b: 0 })}>Remettre les scores à 0</button>
    </Card>
  );
}

function Devinettes() {
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  const d = G.devinettes[i];
  return (
    <Card>
      <h2 className="h2">Devinettes</h2>
      <p className="tiny muted">{i + 1} / {G.devinettes.length}</p>
      <p className="title-serif">{d.q}</p>
      {show ? <p className="note strong">{d.r}</p> : <button className="btn" onClick={() => setShow(true)}>Voir la réponse</button>}
      <div className="row gap">
        <button className="btn" disabled={i === 0} onClick={() => { setI(i - 1); setShow(false); }}>← Précédente</button>
        <button className="btn btn-primary grow" disabled={i === G.devinettes.length - 1} onClick={() => { setI(i + 1); setShow(false); }}>Suivante →</button>
      </div>
    </Card>
  );
}

export function bingoLines(marked: boolean[]) {
  let n = 0;
  for (let r = 0; r < 4; r++) if ([0, 1, 2, 3].every((c) => marked[r * 4 + c])) n++;
  for (let c = 0; c < 4; c++) if ([0, 1, 2, 3].every((r) => marked[r * 4 + c])) n++;
  if ([0, 5, 10, 15].every((k) => marked[k])) n++;
  if ([3, 6, 9, 12].every((k) => marked[k])) n++;
  return n;
}
function Bingo() {
  const [marked, setMarked] = useStored<boolean[]>('bingo', Array(16).fill(false));
  const lines = bingoLines(marked);
  return (
    <Card>
      <h2 className="h2">Bingo du voyage</h2>
      <p className="tiny muted">Touchez une case quand vous l’avez repérée. Une ligne complète = BINGO !</p>
      <div className="bingo">
        {G.bingo.map((t, i) => <button key={i} aria-pressed={marked[i]} className={marked[i] ? 'on' : ''} onClick={() => { const m = [...marked]; m[i] = !m[i]; setMarked(m); }}>{t}</button>)}
      </div>
      <p className="center strong">{lines ? `BINGO ! ${lines} ligne${lines > 1 ? 's' : ''} complète${lines > 1 ? 's' : ''}` : `${marked.filter(Boolean).length} / 16 repérés`}</p>
      <button className="btn-text" onClick={() => { if (confirm('Recommencer le bingo ?')) setMarked(Array(16).fill(false)); }}>Recommencer</button>
    </Card>
  );
}

function Defis() {
  const [done, setDone] = useStored<number[]>('defis', []);
  const [cur, setCur] = useState<number | null>(null);
  const draw = () => {
    const left = G.miniDefis.map((_, i) => i).filter((i) => !done.includes(i) && i !== cur);
    const pool = left.length ? left : G.miniDefis.map((_, i) => i);
    setCur(pool[Math.floor(Math.random() * pool.length)]);
  };
  return (
    <Card>
      <h2 className="h2">Mini-défis plage & hôtel</h2>
      {cur != null ? <p className="title-serif">{G.miniDefis[cur]}</p> : <p className="small">Tirez un défi au hasard pour vos moments de repos.</p>}
      <div className="row gap">
        <button className="btn btn-primary grow" onClick={draw}>{cur == null ? 'Tirer un défi' : 'Un autre'}</button>
        {cur != null && !done.includes(cur) && <button className="btn" onClick={() => setDone([...done, cur])}>Fait ✓</button>}
      </div>
      <p className="tiny muted">{done.length} / {G.miniDefis.length} défis réalisés</p>
      <details><summary className="small strong">Voir toute la liste</summary>
        <ul className="plain">{G.miniDefis.map((d, i) => <li key={i} className={`small ${done.includes(i) ? 'struck' : ''}`}>{d}</li>)}</ul>
      </details>
    </Card>
  );
}

function SansMateriel() {
  return (
    <Card>
      <h2 className="h2">Jeux sans matériel</h2>
      {G.sansMateriel.map((j) => <div key={j.t} className="phrase"><span className="strong">{j.t}</span><span className="small">{j.d}</span></div>)}
    </Card>
  );
}
