// The rules, without a browser: the pack per size, pairs by rank, misses turned back down, turns,
// illegal moves, no mutation, the win, stars, saves and determinism.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../engine.js';

const B = globalThis.Bairs;
const EASY = ['AS', 'AH', '2S', '3S', '2H', '3H', 'AD', 'AC', '2D', '2C', '3D', '3C', '4S', '4H', '4D', '4C'];

// Applies actions in order; returns the last state and every event.
function play(state, ...actions) {
  const events = [];
  for (const a of actions) { const r = B.act(state, a); state = r.state; events.push(...r.events); }
  return { state, events };
}
const flip = i => ({ type: 'flip', i }), HIDE = { type: 'hide' };
const easy = () => B.newGame({ size: 'easy', deck: EASY });

test('each size lays all four suits of its lowest ranks, shuffled, face down', () => {
  for (const [size, { ranks }] of Object.entries(B.SIZES)) {
    const st = B.newGame({ size, seed: 3 });
    const ids = st.cards.map(c => c.id);
    assert.equal(ids.length, ranks * 4, size);
    assert.equal(new Set(ids).size, ids.length, `${size}: each card once`);
    const want = B.RANKS.slice(0, ranks).flatMap(r => B.SUITS.map(s => r + s)).sort();
    assert.deepEqual([...ids].sort(), want, size);
    assert.ok(st.cards.every(c => c.at === 'down'));
    assert.notDeepEqual(ids, want.slice().sort(), `${size}: shuffled`);
    assert.deepEqual(st.up, []);
    assert.equal(st.turns + st.taken + st.streak + st.bestStreak, 0);
    assert.equal(st.won, false);
  }
  assert.equal(B.newGame().size, 'medium');
  assert.equal(B.newGame({ size: 'classic' }).cards.length, 52);
});

test('sizes and decks are validated', () => {
  assert.throws(() => B.newGame({ size: 'huge' }), /Unknown size/);
  assert.throws(() => B.newGame({ size: 'toString' }), /Unknown size/);
  assert.throws(() => B.newGame({ size: 'easy', deck: EASY.slice(1) }), /deck/);
  assert.throws(() => B.newGame({ size: 'easy', deck: [...EASY.slice(1), 'AH'] }), /deck/, 'a card twice');
  assert.throws(() => B.newGame({ size: 'easy', deck: [...EASY.slice(1), '5S'] }), /deck/);
  assert.throws(() => B.newGame({ size: 'easy', deck: 'AS' }), /deck/);
  assert.deepEqual(easy().cards.map(c => c.id), EASY, 'deck lays in exactly that order');
});

test('describe names every card', () => {
  assert.deepEqual(B.describe('QH'), { rank: 'Q', suit: 'H', red: true, name: 'Queen of Hearts' });
  assert.deepEqual(B.describe('10S'), { rank: '10', suit: 'S', red: false, name: 'Ten of Spades' });
  assert.equal(B.describe('AD').name, 'Ace of Diamonds');
  assert.equal(B.describe('7C').name, 'Seven of Clubs');
  assert.equal(B.describe('KC').red, false);
  for (const bad of ['1S', '11H', 'QX', 'Q', '', 'AS ']) assert.throws(() => B.describe(bad), /Unknown card/);
});

test('a pair is the same rank in any suits: taken, turn counted, streak grows', () => {
  let st = easy();
  assert.deepEqual(B.pending(st).options.length, 16);
  let r = B.act(st, flip(0));
  assert.deepEqual(r.events, [{ type: 'flip', i: 0, id: 'AS' }]);
  assert.equal(r.state.turns, 0, 'turn counts on the second card');
  assert.deepEqual(B.pending(r.state).options, [...Array(16).keys()].slice(1));
  r = B.act(r.state, flip(6)); // AD: red ace with a black ace
  assert.deepEqual(r.events, [{ type: 'flip', i: 6, id: 'AD' }, { type: 'match', a: 0, b: 6, rank: 'A', streak: 1 }]);
  st = r.state;
  assert.equal(st.turns, 1); assert.equal(st.taken, 2); assert.deepEqual(st.up, []);
  assert.equal(st.cards[0].at, 'taken'); assert.equal(st.cards[6].at, 'taken');
  assert.equal(B.pending(st).type, 'flip');
  assert.ok(!B.pending(st).options.includes(0));
  st = play(st, flip(1), flip(7)).state;
  assert.equal(st.streak, 2); assert.equal(st.bestStreak, 2);
});

test('a miss stays up until hidden, then both turn face down in place; streak resets', () => {
  let st = play(easy(), flip(0), flip(1)).state; // AS AH: a streak of 1
  const r = play(st, flip(2), flip(3)); // 2S 3S
  assert.deepEqual(r.events.slice(-1), [{ type: 'miss', a: 2, b: 3 }]);
  st = r.state;
  assert.equal(st.turns, 2); assert.equal(st.streak, 0); assert.equal(st.bestStreak, 1);
  assert.deepEqual(B.pending(st), { type: 'hide', cards: [2, 3] });
  assert.throws(() => B.act(st, flip(4)), /waiting for hide/);
  const h = B.act(st, HIDE);
  assert.deepEqual(h.events, [{ type: 'hide', a: 2, b: 3 }]);
  assert.equal(h.state.cards[2].at, 'down'); assert.equal(h.state.cards[3].id, '3S');
  assert.deepEqual(h.state.up, []); assert.equal(h.state.turns, 2);
});

test('illegal actions throw', () => {
  const st = B.act(easy(), flip(0)).state;
  assert.throws(() => B.act(st, flip(0)), /face-down/, 'the card already up');
  assert.throws(() => B.act(st, flip(16)), /face-down/);
  assert.throws(() => B.act(st, flip(-1)), /face-down/);
  assert.throws(() => B.act(st, flip(1.5)), /face-down/);
  assert.throws(() => B.act(st, { type: 'flip' }), /face-down/);
  assert.throws(() => B.act(st, HIDE), /waiting for flip/);
  assert.throws(() => B.act(st, { type: 'peek' }), /unknown/);
  assert.throws(() => B.act(st, null), /unknown/);
  const taken = play(st, flip(1)).state;
  assert.throws(() => B.act(taken, flip(1)), /face-down/, 'a taken card');
});

test('act never mutates its input', () => {
  const st = B.act(easy(), flip(2)).state, before = JSON.stringify(st);
  B.act(st, flip(3)); B.act(st, flip(4));
  assert.equal(JSON.stringify(st), before);
  const miss = B.act(st, flip(3)).state, mb = JSON.stringify(miss);
  B.act(miss, HIDE);
  assert.equal(JSON.stringify(miss), mb);
});

test('clearing the board wins with turns, stars and the best streak; nothing after', () => {
  // Pairs by rank in deck order: A at 0,1,6,7; 2 at 2,4,8,9; 3 at 3,5,10,11; 4 at 12-15.
  const moves = [[0, 1], [6, 7], [2, 4], [8, 9], [3, 5], [10, 11], [12, 13], [14, 15]];
  const { state, events } = play(easy(), ...moves.flat().map(flip));
  assert.equal(state.won, true); assert.equal(state.taken, 16); assert.equal(state.turns, 8);
  assert.deepEqual(events.at(-1), { type: 'won', turns: 8, stars: 3, bestStreak: 8 });
  assert.deepEqual(B.pending(state), { type: 'won', turns: 8 });
  assert.throws(() => B.act(state, flip(0)), /waiting for won/);
  assert.throws(() => B.act(state, HIDE), /waiting for won/);
});

test('stars: 3 at <= 1.75 x pairs, 2 at <= 2.5 x pairs, else 1', () => {
  const st = easy(); // 8 pairs: 14 / 20
  const at = turns => B.stars({ ...st, turns });
  assert.equal(at(8), 3); assert.equal(at(14), 3); assert.equal(at(15), 2);
  assert.equal(at(20), 2); assert.equal(at(21), 1);
  const classic = B.newGame({ size: 'classic' }); // 26 pairs: 45.5 / 65
  assert.equal(B.stars({ ...classic, turns: 45 }), 3); assert.equal(B.stars({ ...classic, turns: 46 }), 2);
  assert.equal(B.stars({ ...classic, turns: 65 }), 2); assert.equal(B.stars({ ...classic, turns: 66 }), 1);
});

test('the state survives a JSON round trip mid-game and plays on the same', () => {
  const st = play(B.newGame({ size: 'hard', seed: 11 }), flip(0), flip(1)).state;
  const saved = JSON.parse(JSON.stringify(st));
  assert.deepEqual(saved, st);
  const next = B.pending(st).type === 'hide' ? HIDE : flip(2);
  assert.deepEqual(B.act(saved, next), B.act(st, next));
});

test('the same seed lays the same board; different seeds differ', () => {
  for (const size of Object.keys(B.SIZES)) {
    assert.deepEqual(B.newGame({ size, seed: 42 }), B.newGame({ size, seed: 42 }));
    assert.notDeepEqual(B.newGame({ size, seed: 42 }).cards, B.newGame({ size, seed: 43 }).cards);
  }
  const r = B.seeded(5), s = B.seeded(5);
  for (let k = 0; k < 50; k++) { const x = r(); assert.equal(x, s()); assert.ok(x >= 0 && x < 1); }
});

// Rules review 2026-12-18: a tampered save could pair a card with itself or show a phantom up card.
test('validState accepts every real state and rejects tampered saves', () => {
  let st = easy();
  assert.ok(B.validState(st));
  st = play(st, flip(0)).state; assert.ok(B.validState(JSON.parse(JSON.stringify(st))));
  st = play(st, flip(2)).state; assert.ok(B.validState(st), 'a miss showing');
  const won = B.newGame({ size: 'easy', deck: EASY });
  const tamper = (base, f) => { const s = JSON.parse(JSON.stringify(base)); f(s); return B.validState(s); };
  assert.equal(tamper(st, s => { s.cards[0].at = 'down'; }), false, 'up list names a face-down card');
  assert.equal(tamper(st, s => { s.up = [6]; }), false, 'phantom up card');
  assert.equal(tamper(st, s => { s.up = [99, 100]; }), false);
  assert.equal(tamper(play(easy(), flip(0)).state, s => { s.up = ['0']; }), false, 'string index (security review)');
  assert.equal(tamper(st, s => { s.turns = '5'; }), false);
  assert.equal(tamper(won, s => { s.won = true; }), false, 'won with cards face down');
  assert.equal(tamper(won, s => { s.cards.forEach(c => { c.at = 'taken'; }); s.taken = 16; }), false, 'all taken but not won');
  assert.equal(tamper(won, s => { s.size = '__proto__'; }), false);
  assert.equal(tamper(won, s => { s.cards[0].id = ['AS']; }), false);
  assert.equal(tamper(won, s => { s.cards[0].at = 'taken'; s.taken = 1; s.turns = 1; }), false, 'half a pair taken');
  for (const bad of [null, 1, 'x', [], {}, { v: 1 }]) assert.equal(B.validState(bad), false);
});

test('a deck of non-string ids is refused', () => {
  assert.throws(() => B.newGame({ size: 'easy', deck: EASY.map(x => [x]) }), /deck/);
});
