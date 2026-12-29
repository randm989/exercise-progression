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

## The WKWebView shell (`ios/`, built on the Mac)

`ios/project.yml` (XcodeGen) bundles `index.html`, `styles.css`, `src/` and `icons/` into an app called "Progress"
(`com.joshrutz.exercise`) and serves them from `exercise://app/`, so it works offline with no service worker. Newer copies arrive over the network (`docs/updates.md`). Results
live in the app's own web storage, separate from the Safari home-screen copy: move them with Export in Safari, then
Import in the app. Build and install, on the Mac:

```sh
mkdir -p ios/local && cd ios && xcodegen   # the build wants the folder even when it's empty
. ~/.houseview/build.env && xcodebuild -project Exercise.xcodeproj -scheme Exercise -destination 'generic/platform=iOS' \
  -derivedDataPath build -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM_ID" build
xcrun devicectl device install app --device <phone id> build/Build/Products/Debug-iphoneos/Exercise.app
```

The page asks the app for what the web can't do through `src/native.js` and `ios/Exercise/NativeBridge.swift`: test-day
reminders (local notifications, off until turned on in Settings), haptics, a screen that stays on during a hang, and the
share sheet for Export. In a browser those calls do nothing.

Hold to talk (`ios/Exercise/VoiceRecorder.swift`): `listen`, `heard` and `stopListening` record while a button is held and hand the page one
small sound file. The app sends it nowhere. No screen uses them yet; they went in early so one install covers them.

Free Personal Team: the install expires after 7 days (reinstall to renew), and at most 3 such apps fit on the phone
(Game Nav, House View and this one fill it). Checked in the simulator (2026-12-06): the app opens, a logged result
survives a relaunch. Export's share sheet and
the reminders permission prompt were checked there too (2026-12-23). Not checked: haptics, and a reminder arriving.
