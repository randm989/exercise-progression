# Shared event format

Josh wants one central store that every app reads, whoever or whatever put the data in: chores, inventory, home status,
location and exercise logs (2026-12-27). Automatic input is preferred; adding by hand always works too.
The shared part is a single event shape that any app can write or read. The events meet on the Mac mini (Josh, 2026-12-06: Home Assistant isn't ready yet): game-nav's
`mac/events/events.py`, reachable only on the tailnet.

## `gamify.event/1`

```json
{
  "schema": "gamify.event/1",
  "id": "uuid",
  "source": "exercise-progression",
  "type": "exercise.benchmark",
  "at": "2026-12-05T20:05:02.428Z",
  "place": "onelife",
  "test": "trapbar_5",
  "axis": "strength",
  "value": 339.2,
  "unit": "lb",
  "inputs": { "weight_lb": 275, "reps": 5, "reps_in_reserve": 2 },
  "note": "optional"
}
```

- `schema`, `id`, `source`, `type` and `at` are common to every app. The other fields belong to `type`.
- `id` is unique across apps, so merging two logs is a union by id.
- `at` is UTC ISO 8601.
- `place` in this app's events is `home` or `onelife`. `gym` is no longer written; in old events it means any gym;
  the app refiles 2026-12-26 and 2026-12-28 as `onelife`, since Josh was there.
- `exercise.benchmark`: `value` is the comparable number for the test (seconds for timed rows, estimated 1RM in lb
  for the trap bar, per dumbbell for the dumbbell bench, otherwise the raw count). `unit` names it. `inputs` holds what was typed, when that isn't
  just `value`. `inputs.prescribed: true` means the app set the weight (`src/prescribe.js`)
  rather than Josh typing it. `inputs.warmup_sets` is how many warm-up sets came before the logged one, when he tapped it (5 means 5 or more). `inputs.extra: true` means it was done outside the plan (an added test, or a rest day).
  Machine tests (`leg_ext_5`, `leg_curl_5`, `machine_row_5`) log `inputs.weight` in `inputs.weight_unit` (lb or kg,
  as the machine reads), with `inputs.machine` (name), `inputs.step` (smallest jump) and `inputs.setup` (seat and
  pad settings). Their `value` is the e1RM in that unit and `unit` says which. Compare only within one machine.

- `exercise.workout`: a free workout. `kinds` (any of `legs`, `push`, `pull`, `core`, `row`, `run`, `other`), `place`, and an
  optional `note`. No score.

  Practice moves and intervals are the same type with their own kinds. A move: `kinds: ["db_curl"]` (or another id under `moves` in
  `src/catalog.json`) with `sets`, `reps`, `weight_lb` (per dumbbell; left out for body weight), or for holds `seconds` and `seconds_in_reserve` in place of reps and `reps_in_reserve` on the last set (4 means 4 or more).
  `usual_sets` is there when the app suggested fewer sets because of that day's tests: the sets it would have been otherwise.
  A free lift has the same four plus `lift`, its name, with one ordinary kind (`push`). Intervals: `kinds: ["intervals", "row"]` (or `run`,
  `bike`, `ski`) with `rounds` done, `planned`, `work_s` and `easy_s`. No speed or distance, on purpose.

- `gamify.retract`: `target` is the id of an earlier event that was deleted. Logs only grow, so a delete travels
  as its own event; readers drop the target. A corrected result is a new event plus a retraction of the old one.

### What the apps tell each other

| Type | Written by | Fields | Read by |
|---|---|---|---|
| `exercise.benchmark` | Progress | above | Progress |
| `exercise.plan` | Progress | `next` (local date `YYYY-MM-DD` of the next day with a test to do), `places` (`gym`, `home`, `onelife`), `tests` (how many) | House View: "Test day" on Josh's tile |
| `exercise.status` | Progress | `strength` and `endurance` (`score`, `days` this week), `muscles` (days of work in the last 7), `favorites`, `plans` (day: `lift`, `cardio`, `off`), `weak` | Claude, planning with Josh |
| `exercise.day` | Claude, when Josh says so in chat (`source` `exercise-progression`) | `day` (`YYYY-MM-DD`), `plan` (`lift`, `cardio`, `off`) | Progress: the latest word on a day wins, his tap included |
| `exercise.pick` | Claude, for one day: on the Mac when Josh asks the app (`/coach`, game-nav `docs/shared-store.md`), or in chat (`source` `exercise-progression`) | `day`, `verdict` (`train`, `easy`, `rest`), `say` (why, up to 600 characters), `skip` (what to leave out and why), `moves` (up to 12, in order: `id`, `sets`, `reps` or seconds for a hold, `weight_lb`, `note`, `between`) | Progress: the newest one for today takes the place of its own list (`src/picks.js`) |
| `exercise.star` | Claude, when Josh asks in chat (`source` `exercise-progression`) | `move` (id in `src/catalog.json`), `on` | Progress: the latest word wins, his tap included |
| `drive.arrived` | Game Nav's Mac side (`mac/drives`) | `place`: a label Josh gave (`gym`, `home`), and `which` when two places share it (`onelife`) | Progress: opens on that place |
| `house.chore_done` | House View, on a live house only | `chore` (goal id), `room` (room id or null), `raisedAt` | nothing yet |
| `thing.set` | anything: a person on the house list, a photo reader, House View's supply sensors | `kind`, `thing`, `set` (below) | Game Nav's "What's nearby?" (through `/errands`), the house list |

- `exercise.plan`: the newest one counts. It is written only when the plan changes. A `next` in the past still holds:
  the test hasn't been done, or the app would have moved it. It says nothing about which tests, or any result.
- `drive.arrived` carries no position, distance, speed or duration, and must not gain them: no app rewards fast driving.
- `house.chore_done` comes from a sensor seeing the house put right, never from a tap, and never from demo data.
  Its `id` is the chore and the moment, so several displays reporting the same thing store it once.
- Events that would keep a trail of where Josh was, or that go stale, expire: `drive.arrived` after 90 days,
  `exercise.plan` after 30. The rest are kept.

### Things that have a state: chores, inventory and home status

An item at home or a chore is a thing with a current state, not a moment. Its history is still events, so nothing is
overwritten: `thing.set` changes some fields of one thing, and the newest value of each field wins, whoever wrote it.

```json
{ "schema": "gamify.event/1", "id": "uuid", "source": "house-list", "type": "thing.set", "at": "2026-12-27T20:05:02Z",
  "kind": "item", "thing": "dish-soap", "set": { "name": "Dish soap", "level": "out" } }
```

- `kind` is `item`, `chore`, `note` or `home`. `thing` is its id: the name in lowercase with dashes, so two writers mean the same thing.
- An item has `name`, `level` (`ok`, `low`, `out`) and `stores` (kinds of store that sell it; left out means grocery, `[]` none).
  It can also have `amount` and `recipe` (what a dish needs of it), `once` (bought for one dish, so removed when bought) and
  `place` (where a photo saw it). A new `level` drops `amount`, `recipe` and `once`.
  A chore has `name` and `done`, and can have a `note` (up to 200 characters: an address, or what a photo showed). From a photo it has
  `seen` (`done`, `not_done`). `ask: true` asks for a
  new photo. A new `done` drops all three. `gone: true` removes an item or a chore.
- A photo is evidence for 10 hours. `/state` adds `fresh` (true, then false) to anything a photo is behind; `seenAt` and
  `levelAt` say when. After that, how the thing is now is unknown.
- A `home` thing is one device or person in the house. It has `state` (one plain word: `open`, `locked`, `away`, `heat`,
  `unknown`), `of` (what it belongs to) and `role`. House View's server writes it on every change. Its changes expire after
  90 days, except the latest of each thing.
- A `note` is a line on Marin's own list: a `name` of up to 200 characters, on the list until `gone: true`. `ask: true` means the voice list wasn't
  sure, with what it `heard`. From `say` (a voice button) the event also carries `say` (the recording's id), `heard`, `button` and `was`.
- `source` says who noticed. `house-view` is a sensor, `pantry-photo` and `house-list-photo` are photos, `house-list-receipt` and `receipt-email` are store receipts, anything else a person.
- `gamify.retract` undoes one change, and the value before it comes back.
- A new kind of thing needs its fields checked in `mac/events/events.py` and a line here. Nothing else changes.

Since 2026-12-28 what is on the shopping and to-do lists can be kept in Home Assistant. The store passes changes both ways and writes what
changed there as `thing.set` from `home-assistant` (a person), so readers and writers do nothing different.

`GET /state` (or `?kind=item`) answers every thing as it is now. `GET /errands` answers the items low or out, in the shape
Game Nav reads. `GET /groceries` is the grocery shopping list. `GET /list` is the page to see and change them by hand. Details: game-nav `docs/shared-store.md`.

### Reading

`GET /events` answers everything, retractions included. `GET /events?source=&type=&since=` (any of them; `since` is
UTC ISO 8601) answers only what matches, with retracted events already dropped. An app must work the same as before
when the store doesn't answer: it is a convenience, never a dependency.

## Where events live today

On the phone, in `localStorage` (`ep.events`, free workouts in `ep.workouts`, deletions in `ep.retracts`). Export in Settings writes
`{ exported, events, settings }` as JSON. Import merges by `id`.

The iPhone app ("Progress", `ios/`) also POSTs every event and retraction to the Mac's store
(`{"events": [...]}`; the store keeps each id once) when it opens, comes back to the front, and after each log,
delete or import. Settings shows when that last worked. The Mac's address comes from the untracked
`ios/local/events-url.txt` at build time; the browser copy has no address and doesn't sync. The phone is the
source of truth for its own results. When the Mac has results the phone doesn't (a reinstall, a new phone), the Next
screen offers them back, or to leave them for good; it never merges by itself, since test runs on the Mac can write to the same store.
