# Exercise Progression

Josh's personal benchmark log for strength and stamina, on separate axes. It's a home-screen web app for iPhone:
type a result on site (home Concept2 rower, the Onelife gym). The app plans which tests to run when, and shows the next all-out test ahead of time.

No build step and no dependencies. It's plain HTML, CSS and ES modules, so it runs from any static host and is edited on any machine.

## Run it

- Locally: serve the repo root (`python3 -m http.server`, or any static server) and open it. The service worker only
  registers over https, so offline mode only works once it's hosted.
- On the iPhone: open the hosted URL in Safari, then Share > Add to Home Screen.
- Tests: `npm test` (Node 20+, no install needed).

## What's where

- `src/catalog.json`: the tests (data, shared with a future native app). Read `docs/tests.md` before adding one.
- `src/rotation.js`: plans the test schedule. Pure and unit tested.
- `src/prescribe.js`: the weight for loaded tests on test day, from the log. Pure and unit tested.
- `src/coach.js`: what a card says around a set (last and best, pace to hold, warm-ups, plates, typo check). Pure.
- `src/workouts.js`: free workouts, logged in two taps, never prescribed or scored.
- `src/moves.js`: practice moves (curls, presses, swings) in the rotation, never scored.
- `src/endurance.js`: the interval finisher and the endurance consistency score.
- `src/timer.js`: the hang and hold timer, and the interval clock.
- `src/measure.js`: e1RM, time parsing and formatting, and which value is better.
- `src/events.js`: the shared event format (`docs/data.md`).
- `src/shared.js`: what this app tells Game Nav and House View through the Mac's store, and what it reads back.
- `src/store.js`: on-phone storage, export, and import.
- `src/app.js`: the three screens (Next, Progress, Settings).
- `src/body.js`: the 3D body on the Progress tab: a skeleton with each muscle as its own piece, colored by strain.
  `tools/body/build.py` builds `src/models/body.glb`.
- `ios/Exercise/WebUpdates.swift` and `.github/workflows/publish.yml`: a merge to `main` reaches the iPhone app without a
  reinstall. Read `docs/updates.md`.
- `cloud/`, `src/cloud.js`, `src/gyms.js`: the copy for other people, on Cloudflare, with accounts and their own gyms. Read `docs/cloud.md`.
- `trial/`: a workout to try by hand at `/trial/`, with made-up numbers: tap to log, swipe to swap, tap a sore muscle, and a body that
  performs each move (`rig.js`, `moves.js`). It never opens the app's results, and the iPhone app doesn't download it.
- `sw.js`: offline cache. Bump `VERSION` whenever a cached file changes.

## Rules

- Mechanics first: no points, levels or game layer until logging and rotation are proven on real sessions. The one
  exception is the endurance consistency score (Josh, 2026-12-26), which rewards turning up and never intensity.
- Moves that are easy to cheat can be logged but never scored.
- Never reward unsafe behaviour: no true max lifts, no tests to failure under a loaded bar. No push-ups or squats,
  because depth is too easy to cheat.
- Your own trend is the main score. Population percentiles are milestones only, and only from sources whose terms
  allow it.

## Hosting

GitHub Pages from `main`, repo root. Planned move to private plus native Swift: `docs/native.md`.

## Credits

The body model (`src/models/body.glb`) is made from BodyParts3D, © The Database Center for Life Science, licensed
under [CC Attribution-Share Alike 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). It was
simplified, regrouped by muscle and repositioned by `tools/body/build.py`, and the resulting file is under the same
licence. Paper: Mitsuhashi N et al., BodyParts3D: 3D structure database for anatomical concepts, Nucleic Acids Res.
2009, https://doi.org/10.1093/nar/gkn613.
