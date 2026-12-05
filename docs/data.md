# Shared event format

Josh wants exercise-progression, game-nav and house-view to read and write one shared data source. How they'll
mix is still undecided. So the shared part for now is a single event shape that any of them can write or read.
Home Assistant (already house-view's hub) is the planned place for events to meet; that sync isn't built yet.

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
  for the trap bar, otherwise the raw count). `unit` names it. `inputs` holds what was typed, when that isn't
  just `value`.

## Where events live today

On the phone, in `localStorage` (`ep.events`). Export in Settings writes `{ exported, events, settings }` as JSON.
Import merges by `id`. Sync will send the same events, so nothing logged before sync exists gets lost.
