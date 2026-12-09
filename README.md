# Shinobi Clash

A simplified, fan‑made Naruto fighting game for the browser and the phone. Pick a
shinobi from the Fourth Great Ninja War, trade taijutsu up close, zone with jutsu,
charge your chakra, and unleash a signature ultimate — a bit of Tekken, a bit of
League of Legends, in one tap‑friendly page. Play versus the bot.

**Play:** https://lamng3.com/naruto

## Controls

**Desktop** — Move `A`/`D` or `←`/`→` · Jump `Space` · Block `S`/`↓` · Attack `J` ·
Heavy `K` · Jutsu `Q` `W` `E` · Ultimate `R` · Pause `Esc`

**Phone** — rotate to landscape; use the on‑screen movement pad and action buttons.
Add to Home Screen for a full‑screen, standalone feel.

## Roster

Naruto · Sasuke · Kakashi · Madara · Obito · Might Guy · Gaara · Itachi · Minato ·
Tsunade · Killer B · Pain · Hashirama · Rock Lee · Sakura — each with three jutsu and
a signature ultimate.

## How it works

- A single static page: vanilla JavaScript and the Canvas 2D API, no build step and
  no backend. Every match is ephemeral — nothing is stored, and there are no sessions.
- Every character, jutsu and effect is original, stylised art drawn procedurally on
  the canvas. This is a fan project, not affiliated with or endorsed by the rights
  holders of Naruto.
- `js/data.js` holds the roster and move kits; `js/fighter.js` is the combat engine;
  `js/fx.js` draws the fighters and jutsu; `js/ai.js` is the bot; `js/game.js` runs
  the scenes, rounds and HUD. The data layer is the easy place to add fighters.

## Run locally

```sh
python3 -m http.server 8777    # then open http://localhost:8777
```
