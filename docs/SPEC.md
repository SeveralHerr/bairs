# Bairs: spec and contract

Bairs is a solo memory card game (Concentration / Pairs) in one HTML file, on the same base and look
as Bolitaire (`../bolitaire`), Bahjong (`../bahjong`) and Blip 7 (`../blip-7`): pixel/CRT look,
`Jersey 10` + `Silkscreen` fonts, chunky buttons with a drop edge, synth soundtrack, Kenney CC0
card sounds, PWA (install, offline), saved game, Options with music/sound volume, full screen and
Install app. Rules follow Concentration (Bicycle's rules page), played solo.

## Owner decisions (binding, 2026-12-18 interview)

- Game: classic Concentration (memory pairs). Name **Bairs**. Repo `SeveralHerr/bairs` (public, existed
  empty), branch `main`.
- Players: **solo puzzle**. Clear the board in the fewest turns / fastest time; best scores remembered.
- Tests: sibling setup: `node --test` engine + sim, Playwright play / layout / options / sounds / app
  in Chromium. Not TDD-first. Gate: `npm test`.
- Ship: full sibling setup (CI, GitHub Pages, release, screenshots workflow, PWA, CSP build), pushed to
  `main` (push granted in-session by the owner).
- Reuse (standing owner rule from Blip 7): copy sibling blocks literally, then adapt. Never re-invent.
- Calm like the siblings, real-game fidelity: show only what a player at a real table sees (cards,
  turns, time). No hints, no "peek", no coach, no highlighting of cards seen before.

## Orchestrator judgement decisions

- Template: Blip 7 (newest sibling, round-2 lessons built in: `tests/serve.mjs`, one README shot,
  Linux font gates, scoped workflow tokens) instead of Bahjong for infra files. Card style is Blip 7's
  (= Bolitaire's cream face). Classic suits/ranks drawn in code (CSS/SVG), no copied art.
- Board sizes (title screen, remembered): all four suits of the lowest ranks, so every size plays by
  the real rule (pair = same rank, any suits):
  - **Easy** 16 cards: A-4 (8 pairs) · **Medium** 24: A-6 (12 pairs) · **Hard** 36: A-9 (18 pairs) ·
    **Classic** 52: the full pack (26 pairs). Default Medium.
- Pair rule: same rank only (Bicycle: "pairs of cards of the same rank, such as two sixes or two
  queens"). Colour and suit do not matter.
- Mismatch: the real rule is "a pause of at least five seconds, then turn both face down". Solo
  digital: both cards stay up until the player taps anywhere / flips a third card (which first turns
  the two down, then flips the new one), or auto-hide after 1.6 s. Labelled in How to play.
- Score: **turns** (one turn = two cards turned up) and **time**. Best turns and best time are kept
  per board size. Perfect-memory floor = pairs count; a star line on the win screen: 3 stars at
  turns <= 1.75 x pairs, 2 at <= 2.5 x, else 1 (house scoring, labelled as such). Retuned from
  1.5 / 2.2 after the sim: a perfect memory averages 1.5 x pairs, so 1.5 failed half of perfect games.
- Streak: consecutive matches in a row are counted (juice only: a growing chime/pop, "x3" flash on
  the card pair). Not part of the score.
- Validation Loop: one `index.html`, so the 3 polish rounds run in one lane, in sequence.

## Rules (the engine must implement exactly this)

1. Take the cards for the chosen size (ranks per size above, all four suits), shuffle (seeded), lay
   them all face down in a grid.
2. A turn: turn up any face-down card, then a second face-down card.
3. Same rank: the pair is taken off the table (counted as yours) and the turn ends (solo: next turn
   is yours anyway).
4. Different rank: both turn face down again in the same place.
5. Game ends when every card is taken. Score = turns used, time taken.

## Engine contract (`engine.js`, UMD: `root.Bairs = {...}`, also `module.exports`)

Pure, deterministic from a seed, no DOM. State is plain JSON (saved to localStorage as-is).

```js
Bairs.SIZES            // {easy:{ranks:4}, medium:{ranks:6}, hard:{ranks:9}, classic:{ranks:13}}
Bairs.RANKS            // ['A','2',...,'10','J','Q','K']; SUITS ['S','H','D','C']
Bairs.describe(id)     // 'QH' -> {rank:'Q', suit:'H', red:true, name:'Queen of Hearts'}
Bairs.seeded(seed)     // PRNG () => [0,1), same as Bahjong's / Blip 7's
Bairs.newGame({size='medium', seed, deck?}) -> state   // deck = test seam: exact card order
Bairs.pending(state)   // {type:'flip', options:[indices of face-down cards]}
                       // | {type:'hide', cards:[a,b]}   (mismatch showing)
                       // | {type:'won', turns}
Bairs.act(state, action) -> {state, events}   // action: {type:'flip', i} | {type:'hide'}
                       // never mutates input; throws on illegal (flip taken/up card, act after won)
                       // flip while a mismatch shows is illegal: the UI sends hide first
Bairs.stars(state) -> 1|2|3
```

State: `{v:1, size, seed, cards:[{id, at:'down'|'up'|'taken'}], up:[i...], turns, taken, streak,
bestStreak, won}`. `turns` increments when the second card of a turn is turned up.

Card ids: rank + suit, `AS`, `10H`, `QD`, `KC`.

Events (UI animates in order, each self-describing):
`flip{i, id}`, `match{a, b, rank, streak}`, `miss{a, b}`, `hide{a, b}`, `won{turns, stars, bestStreak}`.

Test seams: `newGame({deck})` lays cards in exactly that order (index 0 = top-left).

Sim gate (`tests/sim.test.mjs`): 2000 games over all sizes with two test-only players (random, and
perfect memory): every step card conservation (down + up + taken = size), `up.length <= 2`, taken
count even and every taken pair same rank, perfect player finishes in `pairs <= turns <= 2*pairs`
(a turn takes at most one pair, so `pairs` is the floor), random player always finishes, determinism
(same seed + actions = same state).

## As built (engine lane)

- `taken` counts cards, not pairs (UI shows `taken / 2`). `seed` defaults to 1: the UI passes a real seed.
- A match moves the pair to `taken` in the same `act`; events `flip` then `match`.
- A miss resets `streak` to 0, `bestStreak` kept. Sim: 2000 games in ~1.2 s.

## Teaching and feel (Impress the User)

- First-time tips (short, one at a time): first flip, first match, first miss, first win.
- How to play (title + Options): the real rules, the classic name ("Concentration", also "Pairs",
  "Memory"), and the house parts labelled (auto-hide, stars).
- Win screen: turns, time, stars, best for this size (new-best flash), Play again (same size) /
  Change size.
- Juice on cards: 3D flip, match pop + fly to a "taken" pile in the header, miss shake, deal
  animation at start, confetti on win. Synth music + Kenney CC0 sounds.
- QoL: resume saved game, remembered size, keyboard play (arrows + Space/Enter, N new game, Esc
  menu), tap anywhere to turn a miss down early, pause timer when hidden/Options open.

## Files and owners (fan-out lanes, disjoint)

- Engine lane: `engine.js`, `tests/engine.test.mjs`, `tests/sim.test.mjs`.
- UI lane: `index.html`, `scripts/sounds.mjs`, `tests/play.test.mjs`, `tests/layout.test.mjs`,
  `tests/options.test.mjs`, `tests/sounds.test.mjs`.
- Meta lane: `package.json`, `package-lock.json`, `sw.js`, `manifest.webmanifest`,
  `scripts/build.mjs|icons.mjs|screens.mjs`, `.github/workflows/*`, `icons/*`, `README.md`,
  `tests/app.test.mjs`, `tests/build.test.mjs`, `tests/serve.mjs`.
- Orchestrator: `docs/SPEC.md`, `CLAUDE.md`, commits.
