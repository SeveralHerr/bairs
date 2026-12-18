// Bairs' rules (classic Concentration, played solo): the pack for each board size, the seeded
// shuffle, turning cards up, pairs taken, misses turned back down, turns and the house stars.
// No page code here, so the tests can run it in Node. It is a plain script: the page loads it with
// <script src>, the build inlines it, the tests import it.
//
// State is plain JSON (saved to localStorage as-is) and `act` never changes its input.
// Card conservation: down + up + taken = the board size, always.
(function (root) {
'use strict';

const SIZES = { easy: { ranks: 4 }, medium: { ranks: 6 }, hard: { ranks: 9 }, classic: { ranks: 13 } };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['S', 'H', 'D', 'C'];
const RANK_NAMES = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
const SUIT_NAMES = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
const NUMBER_NAMES = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/* ---------- cards ----------
   Ids are rank + suit: AS, 10H, QD, KC. Each size uses all four suits of its lowest ranks. */
function describe(id) {
  const m = /^(A|[2-9]|10|J|Q|K)([SHDC])$/.exec(String(id));
  if (!m) throw new Error(`Unknown card ${JSON.stringify(id)}`);
  const [, rank, suit] = m;
  return { rank, suit, red: suit === 'H' || suit === 'D', name: `${RANK_NAMES[rank] || NUMBER_NAMES[+rank]} of ${SUIT_NAMES[suit]}` };
}
const rankOf = id => id.slice(0, -1);
function packFor(size) {
  if (!Object.prototype.hasOwnProperty.call(SIZES, size)) throw new Error(`Unknown size ${JSON.stringify(size)}`);
  return RANKS.slice(0, SIZES[size].ranks).flatMap(r => SUITS.map(s => r + s));
}

/* ---------- random numbers ---------- */
// A small seeded random number generator (mulberry32), the same as Bahjong's and Blip 7's.
function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------- a new game ----------
   Test seam: `deck` lays the cards in exactly that order (index 0 = top-left) instead of a seeded
   shuffle. It must be the size's whole pack, each card once. */
function newGame({ size = 'medium', seed = 1, deck } = {}) {
  const pack = packFor(size);
  let order;
  if (deck) {
    if (!Array.isArray(deck) || !deck.every(x => typeof x === 'string') || deck.length !== pack.length || [...deck].sort().join() !== [...pack].sort().join()) {
      throw new Error(`deck must be the ${size} pack (${pack.length} cards, each once)`);
    }
    order = deck.slice();
  } else order = shuffle(pack, seeded(seed));
  return { v: 1, size, seed: seed >>> 0, cards: order.map(id => ({ id, at: 'down' })), up: [], turns: 0, taken: 0, streak: 0, bestStreak: 0, won: false };
}

/* ---------- saved games ----------
   A save comes back from localStorage, which any page on the shared github.io origin can write:
   the page only resumes a state that passes this check, otherwise it deals a new game. */
const isCount = n => Number.isInteger(n) && n >= 0;
function validState(st) {
  try {
    if (!st || typeof st !== 'object' || st.v !== 1 || !Array.isArray(st.cards) || !Array.isArray(st.up)) return false;
    const pack = packFor(st.size), ids = st.cards.map(c => c && c.id);
    if (!ids.every(x => typeof x === 'string') || ids.slice().sort().join() !== pack.slice().sort().join()) return false;
    if (!st.cards.every(c => c.at === 'down' || c.at === 'up' || c.at === 'taken')) return false;
    if (![st.seed, st.turns, st.taken, st.streak, st.bestStreak].every(isCount) || typeof st.won !== 'boolean') return false;
    const upAt = st.cards.map((c, i) => c.at === 'up' ? i : -1).filter(i => i >= 0);
    if (st.up.length > 2 || !st.up.every(Number.isInteger) || st.up.slice().sort((a, b) => a - b).join() !== upAt.join()) return false;
    if (st.up.length === 2 && rankOf(ids[st.up[0]]) === rankOf(ids[st.up[1]])) return false; // a pair is never left up
    const taken = st.cards.filter(c => c.at === 'taken');
    if (taken.length !== st.taken || st.won !== (st.taken === st.cards.length)) return false;
    const byRank = {}; for (const c of taken) byRank[rankOf(c.id)] = (byRank[rankOf(c.id)] || 0) + 1;
    return Object.values(byRank).every(n => n % 2 === 0) && st.turns >= st.taken / 2;
  } catch { return false; }
}

/* ---------- the public moves ---------- */
const pairs = st => st.cards.length / 2;

function pending(st) {
  if (st.won) return { type: 'won', turns: st.turns };
  if (st.up.length === 2) return { type: 'hide', cards: st.up.slice() };
  return { type: 'flip', options: st.cards.map((c, i) => c.at === 'down' ? i : -1).filter(i => i >= 0) };
}

// House scoring: 3 stars at turns <= 1.75 x pairs, 2 at <= 2.5 x pairs, else 1
// (a perfect memory averages 1.5 x pairs in the sim, so 3 stars stays reachable on an unlucky deal).
function stars(st) {
  const p = pairs(st);
  return st.turns <= 1.75 * p ? 3 : st.turns <= 2.5 * p ? 2 : 1;
}

function act(state, action) {
  const pd = pending(state), type = action && action.type;
  const illegal = why => { throw new Error(`Illegal action ${JSON.stringify(action)}: ${why}`); };
  if (type !== 'flip' && type !== 'hide') illegal('unknown action');
  if (pd.type !== type) illegal(`waiting for ${pd.type}`);
  const st = { ...state, cards: state.cards.map(c => ({ ...c })), up: state.up.slice() }, ev = []; // a copy: never change the input
  if (type === 'hide') {
    const [a, b] = st.up;
    st.cards[a].at = st.cards[b].at = 'down'; st.up = [];
    ev.push({ type: 'hide', a, b });
    return { state: st, events: ev };
  }
  const i = action.i;
  if (!Number.isInteger(i) || !st.cards[i] || st.cards[i].at !== 'down') illegal('pick a face-down card');
  st.cards[i].at = 'up'; st.up.push(i);
  ev.push({ type: 'flip', i, id: st.cards[i].id });
  if (st.up.length < 2) return { state: st, events: ev };
  st.turns++;
  const [a, b] = st.up, rank = rankOf(st.cards[a].id);
  if (rank !== rankOf(st.cards[b].id)) {
    st.streak = 0;
    ev.push({ type: 'miss', a, b });
    return { state: st, events: ev };
  }
  st.cards[a].at = st.cards[b].at = 'taken'; st.up = []; st.taken += 2;
  st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak);
  ev.push({ type: 'match', a, b, rank, streak: st.streak });
  if (st.taken === st.cards.length) {
    st.won = true;
    ev.push({ type: 'won', turns: st.turns, stars: stars(st), bestStreak: st.bestStreak });
  }
  return { state: st, events: ev };
}

const api = { SIZES, RANKS, SUITS, describe, seeded, newGame, pending, act, stars, validState };
root.Bairs = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
