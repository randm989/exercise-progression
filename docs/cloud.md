# The cloud copy, for other people

Two friends want to use the app (Josh, 2027-01-01). They get a web copy on Cloudflare, each with their own account, history and gyms. It
is the one public service Josh allows; nothing in it connects to his Mac, his store or the house, and other people's data never
goes there. His own app is the same code without `window.EP_CLOUD`, and works as before.

- **Pages**: `cloud/build.mjs` copies the files in `sw.js` to `cloud/public`, with `flag.js` in front, which sets `EP_CLOUD`.
- **Server**: `cloud/src/worker.js` answers `/api`. Results are in D1 under the person in the cookie, in the format of `docs/data.md`.
- **App side**: `src/cloud.js` (sign-in, sync, asking Claude), `src/welcome.js` (sign-in page), `src/gyms.js` and `src/gymcard.js` (gyms).

## People

Josh opens `/admin` with `ADMIN_CODE` and types a name. He gets a link to send. The code in it works on any of their devices. "New code"
signs every device out; "Remove" deletes everything they logged. He sees dates, device counts and cost, never what someone logged.

On an iPhone the Home Screen app doesn't share Safari's sign-in, so the link first says how to add it and gives the code to copy.

## What differs from Josh's app

- **Gyms are theirs** (`settings.myGyms`): a name and a list of equipment. `src/gyms.js` says what each exercise takes, and only those that
  can be done there are suggested. A new test or exercise needs a line there; `tests/gyms.test.js` checks.
- **Photos**: Claude reads each one and ticks the equipment; the person corrects the list. Photos are shrunk on the phone and not stored.
- **Tests are off** until turned on in Settings. Some are all-out, which is a bad first week for someone new.

## Claude and its cost

Sonnet, paid by Josh. Limits are in `cloud/wrangler.jsonc`: 5 lists and 20 photos a day for each person, and $10 a month for everyone. At
a limit the app says so and uses its own list. Each question is counted before it's asked (`cloud/src/claude.js`).
The key's own workspace has a spend limit too, in case of a bug here. The prompt for a list is the same as in game-nav's
`mac/events/coach.py`: change both.

## Putting it online

`.github/workflows/cloud.yml` does it after each merge, once these repository secrets are set: `CLOUDFLARE_API_TOKEN` (the "Edit Cloudflare
Workers" template plus D1 Edit), `CLOUDFLARE_ACCOUNT_ID`, `ANTHROPIC_API_KEY`, `ADMIN_CODE` (16 characters or more). The address is at the
end of its log.

## Trying it here

`npm install` in `cloud/`, put `ANTHROPIC_API_KEY` and `ADMIN_CODE` in `cloud/.dev.vars`, then `npm run dev` there.
