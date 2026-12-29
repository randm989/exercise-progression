# Updates without a reinstall

The iPhone app ("Progress", `ios/`) carries a copy of the web app and replaces it by itself with newer ones, so a merge to `main`
reaches the phone with no Mac. It works offline: the phone always has a whole copy.

1. A merge to `main` runs `.github/workflows/publish.yml`: the tests, then the page opened in Chrome (`tools/opens.sh`). If both
   pass, it puts `files.json` on the `phone` branch: the commit and the SHA-256 of every file (`tools/files.js`). Nothing else goes there.
2. The app reads that list each time it opens or comes back to the front, and downloads the files it lacks from that exact commit. Each is
   checked against its hash. Nothing is used until all are there; a dropped connection picks up where it stopped.
3. The new version is used from the next start, when you come back after 10 minutes away, or at once with "Use it now" on Next.
4. A new version has to say it started: every tab drew with the results on this phone. If it hasn't in 20 seconds, or in two openings, the
   app goes back to the last version that did and skips the broken one. Settings > App version can also go back by hand.

GitHub can take about 5 minutes to show a new list after it is published.

## Results

They live in `localStorage` for `exercise://app`, which no update touches. After every log the page also hands the app a copy, kept in a file
outside the web view, one per version, so a bad version can't spoil what the one before it kept. On each start the page takes back anything
it lost. Deleted results stay deleted. The Mac's store is a third copy.

**A new version must read what the old one wrote, and the reverse**, because the app may go back: add fields, don't rename them.

## What still needs the Mac

- Anything in `ios/` (Swift, the icon, permissions), and the signing every 7 days. An install wins over older downloads.
- A page that needs a new bridge call must work when the call answers null, since the page can be newer than the app.
- If the repo goes private, the phone can't read it: move the list and the files to the Mac, and change `WebShell.repo`.

## Checks

- `sh ios/checks/web-updates.sh` (Mac): the rules above with a pretend phone and server.
- A simulator build shows the code it was built from and doesn't look for updates, unless started with `-updates YES`.

`WebUpdates.swift` knows nothing about exercise. Life Dashboard can hold one for each web app it carries: give it that app's list address,
the bundled files and a folder of its own.
