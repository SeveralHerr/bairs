# Bairs

[![CI](https://github.com/SeveralHerr/bairs/actions/workflows/ci.yml/badge.svg)](https://github.com/SeveralHerr/bairs/actions/workflows/ci.yml)

Concentration, the classic memory card game, played solo: turn up two cards at a time and find every pair in as few turns as you can. It has a pixel-art, CRT-style look, a synth soundtrack and real card sounds. The whole game is one HTML file, built on the same base as [Bolitaire](https://github.com/SeveralHerr/bolitaire), [Bahjong](https://github.com/SeveralHerr/bahjong) and [Blip 7](https://github.com/SeveralHerr/blip-7).

**[Play Bairs in your browser](https://severalherr.github.io/bairs/)**

<p>
  <img src="docs/desktop.jpg" width="848" alt="A medium game of Bairs part way through: five pairs taken off the table, the rest of the 24 cards face down, one card turned up, with the turns and the time in the header">
</p>

## Play

Every card starts face down. Find the pairs from memory.

- **A turn:** turn up any face-down card, then a second one.
- **Same rank** (two sixes, two queens: colour and suit don't matter): the pair is yours and leaves the table.
- **Different rank:** look, remember, and both turn face down again in the same place.
- **Clear the table** to win. Your score is the turns you took and the time; fewer is better.

Pick a board on the title screen. Each one uses all four suits of the lowest ranks, so every pair plays by the real rule:

| Board | Cards | Ranks | Pairs |
| --- | --- | --- | --- |
| **Easy** | 16 | A to 4 | 8 |
| **Medium** | 24 | A to 6 | 12 |
| **Hard** | 36 | A to 9 | 18 |
| **Classic** | 52 | the full pack | 26 |

### How it plays

The table shows only what you'd see at a real one: the cards, your turns and the clock. No hints, no peeking, no marks on cards you've seen before. The rules teach themselves as you play:

- **First-time tips:** your first flip, first pair, first miss and first win each get a short note. **Reset tips** in Options shows them again.
- **How to play** (from the title screen and Options) gives the real rules and the game's other names, Pairs and Memory.
- **A miss stays up** until you tap anywhere or turn up your next card, or for a moment on its own, so you get a good look. (At a real table you'd wait five seconds; this part is the house's.)
- **Stars:** the win screen gives up to three stars for how close you came to a perfect memory (one turn per pair), and keeps your best turns and best time for each board. The stars are house scoring, not part of the classic game.
- **Streaks:** pairs found in a row are counted with a growing chime, just for fun.

**Keyboard:** arrow keys to move, Space or Enter to turn a card, **N** for a new game, **Esc** for the menu.

**Options** has volume sliders for the music and the sounds, saved between visits with your board size, and a **Full screen** button in a browser tab. Your game is saved as you play and continues when you come back; the clock pauses while you're away.

To install it as an app, open the link and:

- **Android (Chrome):** tap the menu, then **Install app**.
- **iPhone (Safari):** tap **Share**, then **Add to Home Screen**.

**Options** also has an **Install app** button once your browser allows it. Once installed it opens full screen and works offline. You can also download the game from the latest release and open it in a browser.

## Develop

```sh
npm ci
npm run test:rules               # rules, sim and build tests (no browser)
npx playwright install chromium
npm test                         # everything, including play, layout and app tests in Chromium
npm run build                    # writes dist/
npm run icons                    # regenerates the app icons in icons/
npm run screens                  # retakes docs/desktop.jpg (the Screenshots workflow does this too)
npm run sounds                   # re-embeds the sound effects from the local Kenney library (needs ffmpeg)
```

The rules live in `engine.js` (deck, shuffle, flips, pairs and scoring), deterministic for a given seed. `index.html` is the game screen; the build inlines `engine.js` into it.

To make a release, bump `version` in `package.json` and push to `main` (or push a tag such as `v1.0.1`).

## Credits

Bairs plays like Concentration, the traditional memory game also known as Pairs or Memory; the rules follow the classic card-game version. The card faces are drawn in code for this game. The fonts are [Jersey 10](https://fonts.google.com/specimen/Jersey+10) and [Silkscreen](https://fonts.google.com/specimen/Silkscreen) from Google Fonts, under the [SIL Open Font License](https://openfontlicense.org). All sound effects are by Kenney ([kenney.nl](https://kenney.nl)), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/): card sounds from [Casino Audio](https://kenney.nl/assets/casino-audio), and the game sounds from Kenney's Interface Sounds, Digital Audio, Retro Sounds 1, Retro Sounds 2, Music Jingles and the Desert Shooter Pack ([all packs](https://kenney.nl/assets)). They're trimmed, saved as mono MP3 and embedded in `index.html` by `scripts/sounds.mjs`. The music is synthesized in the browser.
