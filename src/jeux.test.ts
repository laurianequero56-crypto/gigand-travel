import { describe, it, expect } from 'vitest';
import { winnerOf, scoreGuess, bingoLines } from './screens/Jeux';
import G from './games.json';
describe('jeux', () => {
  it('morpion', () => {
    expect(winnerOf(['X', 'X', 'X', '', '', '', '', '', ''])).toBe('X');
    expect(winnerOf(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'])).toBe('nul');
    expect(winnerOf(['O', '', '', '', 'O', '', '', '', 'O'])).toBe('O');
  });
  it('mot mystère : lettres doublées comptées correctement', () => {
    expect(scoreGuess('PLAGE', 'PLAGE')).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
    expect(scoreGuess('TTTTT', 'DATTE')).toEqual(['non', 'non', 'ok', 'ok', 'non']);
    expect(scoreGuess('EAGLP', 'PLAGE')).toEqual(['place', 'place', 'place', 'place', 'place']);
  });
  it('tous les mots ont 5 lettres', () => { expect(G.motsMystere.every((w) => /^[A-Z]{5}$/.test(w))).toBe(true); });
  it('bingo', () => {
    const m = Array(16).fill(false); [0, 1, 2, 3].forEach((i) => (m[i] = true));
    expect(bingoLines(m)).toBe(1);
    [5, 10, 15].forEach((i) => (m[i] = true));
    expect(bingoLines(m)).toBe(2);
  });
});
