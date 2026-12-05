# Choosing benchmark tests

A test only goes in the catalog if it is:

1. Easy to grade: a clear pass or fail on every rep, or a machine reading (PM5, timer, dynamometer).
2. Hard to cheat: no depth or range-of-motion judgment calls. That's why push-ups and squats are out.
3. Low injury risk: no true 1-rep max and no grinding reps under load. Loaded lifts use a set of 5 that stops 1
   or 2 reps short of failure, and the app estimates the 1RM from it.
4. Popular enough to have population data, ideally, so percentile milestones are possible later.

## Sessions and rotation

The Next screen shows today's session: a few tests across both axes (`src/rotation.js`).

- Size and spacing are settings: 1 to 3 tests per session (default 3), sessions 1 to 7 days apart (default 2).
  The cadence isn't settled yet, so it stays configurable rather than built in.
- Each test has a minimum gap (`minGapDays`). The most overdue tests fill the session, starting with one per axis.
  Never-run tests count as most overdue.
- At most one all-out (`effort: "hard"`) test per session, and no two tests that share a `system` (two pulling
  tests, two rows, two grip tests). At home that means one row per session, unless Settings moves other tests home.
- Tests logged today stay on the screen, marked done. Before the next session is due, the screen shows a rest day
  and previews the next session; logging still works.
- A pin in Settings always puts that test in the session. "Pick another" swaps a test for this visit only.
  "Skip today" hides a test until tomorrow.

## Planned

- Fixed-heart-rate 20-minute row (average watts at a set HR), once there's a chest strap.
- Concept2 Logbook import, so rows don't need typing.
- Percentile milestones, after checking each source's terms.
