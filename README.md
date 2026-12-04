# Inkspill

**Status: Finished (v1.1, December 2026).** Playable on desktop and phones, installable, plays offline.

A watercolour flood puzzle. Your ink starts in the top-left corner of the page. Pick a colour and your whole puddle turns that colour, soaking up every touching square that matches. Fill the page with one colour before your drops run out. Twelve pages, from a 6×6 warm-up to an 18×18 page with seven inks and grey stones in the way.

**Play:** https://inkspill-page.vercel.app · also in the [Foundry Arcade](https://foundry-arcade.vercel.app)

![Inkspill: a 10×10 page half soaked in yellow ink, with grey stones and five ink pots below](docs/screenshot.png)

## How to play

- Tap an ink pot (or press 1–7). Your puddle, marked by the sparkle in the corner, turns that colour and soaks up every touching square of the same colour.
- Fill the whole page with one colour before the drops counter reaches zero. Grey stones never take ink, so you can ignore them.
- Fewer drops earn more stars: ★★★ means you matched the built-in solver. Undo is free while you're still playing.
- **12 pages**, each unlocked by filling the one before. The boards are the same every time, so you can come back and beat your best.
- **Symbols**: turn them on in the menu to put a shape on every colour, for anyone who finds some colours hard to tell apart.
- Keyboard: 1–7 pick colours, U (or Backspace, or Ctrl+Z) undoes, R restarts, Esc goes back. Enter goes on from the end screen.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5501
npm test
npm run build      # base "/"
BASE_PATH=/play/inkspill/ npm run build   # or: npx vite build --base=/play/inkspill/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. When previewing a base-path build, pass the same `BASE_PATH` to `vite preview`.

## How it works

Vite and TypeScript with no runtime dependencies. `src/engine.ts` holds the rules apart from the page. It makes each page from a fixed seed, places stones only where every open square can still be reached, floods the puddle, and handles undo, winning, losing and stars. A small built-in solver looks two drops ahead to pick colours. Each page's drop limit is the solver's count plus a few spare drops, so every page can be finished. On the page, new squares colour in a ripple outward from your puddle. All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): an original plucked-harp tune, and each ink colour has its own note, so spills play little melodies. `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (7 tests): every page deals the same board each time with the right number of stones; the solver's own choices, replayed through the game, finish every page in exactly the ★★★ target and within the drop limit; later pages get harder; flooding soaks up the right squares; picking your current colour costs nothing; stones never take ink; running out loses; undo works while playing and not after.
- Headless Chromium (Playwright): how-to, menu and pages at 1280×720, 390×844 and 844×390 (the 18×18 page fits on all three, with the ink pots beside the page in landscape); page 1 filled through real clicks and number keys in the solver's 6 drops for ★★★; undo; a free same-colour tap; the end screen (Space can't press a button, Enter goes on); a deliberate loss and retry; symbols on; records saved after reload. No console errors.
- A separate AI agent play-tested the live site in a browser (all 12 pages through real clicks, toggles, unlocking, a loss, undo, three screen sizes). Fixed in v1.1 from its report: pressing Restart in the moment after a win no longer shows a false "Out of ink!", the later pages have three spare drops instead of one or two (simple "biggest splash" play lost half of them), the loss tip no longer recommends that strategy, the start banner no longer covers the top bar, the page list fits a phone screen in two columns, locked pages are easier to read, and the current ink pot gets a ring instead of looking disabled. It also reported that the page list couldn't be scrolled by touch; that came from its synthetic gesture, and real touch events scroll fine.
- Not tested: real phones and how the music sounds on phone speakers.

## Known limitations

- The solver isn't perfect, so a sharp player can sometimes beat the ★★★ target.
- There are no hints. Records are stored per device (localStorage).

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Colour-flood puzzles are a familiar idea. Inkspill's own pieces are the watercolour page and ink pots, the grey stones, the ripple as ink soaks in, the colour-note melodies and the symbols option.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, art, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.
