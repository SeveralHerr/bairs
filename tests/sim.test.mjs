// 2000 seeded games over every size with two test-only players: random (flips any face-down card)
// and perfect memory (remembers every card it has seen). Every game ends, the rules' invariants
// hold after every step, the perfect player lands between pairs and 2 x pairs turns, and replays
// are deterministic. Prints the average turns per size and player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../engine.js';

const B = globalThis.Bairs;
const SIZES = Object.keys(B.SIZES);
const GAMES = 2000;
const RANK = {}; // id -> rank, cached: the sim checks every card after every step
const rankOf = id => RANK[id] ??= B.describe(id).rank;

function check(st, where) {
  const n = st.cards.length, count = at => st.cards.filter(c => c.at === at).length;
  assert.equal(count('down') + count('up') + count('taken'), n, `${where}: card conservation`);
  assert.ok(st.up.length <= 2, `${where}: at most two up`);
  assert.equal(count('up'), st.up.length, `${where}: up list matches the cards`);
  assert.ok(st.up.every(i => st.cards[i].at === 'up'), `${where}: up list points at up cards`);
  assert.equal(count('taken'), st.taken, `${where}: taken count`);
  assert.equal(st.taken % 2, 0, `${where}: taken is even`);
  assert.ok(B.validState(st), `${where}: every reachable state passes validState`);
  const ranks = {};
  for (const c of st.cards) if (c.at === 'taken') { const r = rankOf(c.id); ranks[r] = (ranks[r] || 0) + 1; }
  assert.ok(Object.values(ranks).every(k => k % 2 === 0), `${where}: taken in same-rank pairs`);
  assert.ok(st.bestStreak >= st.streak, `${where}: best streak`);
  assert.equal(st.won, st.taken === n, `${where}: won exactly when the board is clear`);
}

// Random: any face-down card. Perfect: a known pair if any; else a new card; second card is its
// known partner if seen, else another new card (or any known card when no new ones are left).
const players = {
  random: (st, pd, _seen, rnd) => pd.options[rnd() * pd.options.length | 0],
  perfect: (st, pd, seen, rnd) => {
    const rank = i => rankOf(st.cards[i].id);
    const known = pd.options.filter(i => seen.has(i)), fresh = pd.options.filter(i => !seen.has(i));
    const pick = list => list[rnd() * list.length | 0];
    if (st.up.length === 1) {
      const mate = known.find(i => rank(i) === rank(st.up[0]));
      return mate ?? (fresh.length ? pick(fresh) : pick(known));
    }
    for (const i of known) if (known.some(j => j !== i && rank(j) === rank(i))) return i;
    return fresh.length ? pick(fresh) : pick(known);
  },
};

function simulate(seed, size, kind) {
  let st = B.newGame({ size, seed });
  const rnd = B.seeded(seed * 7919 + 1), seen = new Set(), actions = [];
  for (let step = 0; ; step++) {
    assert.ok(step < 10000, `seed ${seed}: game never ends`);
    const pd = B.pending(st);
    if (pd.type === 'won') break;
    const action = pd.type === 'hide' ? { type: 'hide' } : { type: 'flip', i: players[kind](st, pd, seen, rnd) };
    st = B.act(st, action).state;
    if (action.type === 'flip') seen.add(action.i);
    actions.push(action);
    check(st, `${kind} ${size} seed ${seed} step ${step}`);
  }
  return { st, actions };
}

test(`sim: ${GAMES} games, random and perfect-memory players, invariants every step`, () => {
  const stats = {};
  for (let g = 0; g < GAMES; g++) {
    const size = SIZES[g % SIZES.length], kind = (g >> 2) % 2 ? 'random' : 'perfect', seed = 1000 + g;
    const { st, actions } = simulate(seed, size, kind);
    const pairs = st.cards.length / 2;
    assert.ok(st.won);
    if (kind === 'perfect') assert.ok(st.turns >= pairs && st.turns <= 2 * pairs, `perfect ${size} seed ${seed}: ${st.turns} turns`);
    else assert.ok(st.turns >= pairs);
    if (g % 50 === 0) { // determinism: replaying the same seed and actions lands on the same state
      let r = B.newGame({ size, seed });
      for (const a of actions) r = B.act(r, a).state;
      assert.deepEqual(r, st, `replay ${size} seed ${seed}`);
    }
    const k = `${size}/${kind}`; (stats[k] ||= []).push(st.turns);
  }
  for (const [k, t] of Object.entries(stats)) console.log(`${k}: ${t.length} games, avg ${(t.reduce((a, b) => a + b, 0) / t.length).toFixed(1)} turns`);
});
