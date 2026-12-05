# Path to a native app

The plan: web app on GitHub Pages now, then a private repo and a native Swift app once Josh's Apple developer
account is approved (Apple Watch and HealthKit need native). Keep the web version easy to carry over:

- Data, not code, holds the domain. The tests are in `src/catalog.json`, and results are `gamify.event/1` events
  (`docs/data.md`). A Swift app bundles the same JSON and reads and writes the same events.
- Logic stays in small pure modules (`rotation.js`, `measure.js`) with unit tests. Each rule is written out in
  `docs/tests.md`, so a Swift port can be checked against the same cases.
- No framework and no build step, so the web app can also run inside a WKWebView shell (as game-nav does) if
  that's the faster first native step.
- Moving data across: Export in Settings writes every event as JSON. The native app imports that file, merging by
  event id.
- Going private: GitHub Pages on a free account only serves public repos. When the repo goes private, the web
  version needs another host (Cloudflare Pages, or the Mac mini), or retires once the native app ships.
