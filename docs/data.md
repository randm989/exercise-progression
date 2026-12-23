# Shared event format

Josh wants exercise-progression, game-nav and house-view to read and write one shared data source. How they'll
mix is still undecided. So the shared part for now is a single event shape that any of them can write or read.
For now the events meet on the Mac mini (Josh, 2026-12-06: Home Assistant isn't ready yet): game-nav's
`mac/events/events.py`, reachable only on the tailnet.

## `gamify.event/1`

```json
{
  "schema": "gamify.event/1",
  "id": "uuid",
  "source": "exercise-progression",
  "type": "exercise.benchmark",
  "at": "2026-12-05T20:05:02.428Z",
  "place": "gym",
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
- `exercise.benchmark`: `value` is the comparable number for the test (seconds for timed rows, estimated 1RM in lb
  for the trap bar, per dumbbell for the dumbbell bench, otherwise the raw count). `unit` names it. `inputs` holds what was typed, when that isn't
  just `value`. `inputs.prescribed: true` means the app set the weight (`src/prescribe.js`)
  rather than Josh typing it. `inputs.extra: true` means it was done outside the plan (an added test, or a rest day).
  Machine tests (`leg_ext_5`, `leg_curl_5`, `machine_row_5`) log `inputs.weight` in `inputs.weight_unit` (lb or kg,
  as the machine reads), with `inputs.machine` (name), `inputs.step` (smallest jump) and `inputs.setup` (seat and
  pad settings). Their `value` is the e1RM in that unit and `unit` says which. Compare only within one machine.

- `gamify.retract`: `target` is the id of an earlier event that was deleted. Logs only grow, so a delete travels
  as its own event; readers drop the target.

## Where events live today

On the phone, in `localStorage` (`ep.events`, deletions in `ep.retracts`). Export in Settings writes
`{ exported, events, settings }` as JSON. Import merges by `id`.

The iPhone app ("Progress", `ios/`) also POSTs every event and retraction to the Mac's store
(`{"events": [...]}`; the store keeps each id once) when it opens, comes back to the front, and after each log,
delete or import. Settings shows when that last worked. The Mac's address comes from the untracked
`ios/local/events-url.txt` at build time; the browser copy has no address and doesn't sync. The phone is the
source of truth for its own results: nothing is read back from the Mac yet.
