# Choosing benchmark tests

A test only goes in the catalog if it is:

1. Easy to grade: a clear pass or fail on every rep, or a machine reading (PM5, timer, dynamometer).
2. Hard to cheat: no depth or range-of-motion judgment calls. That's why push-ups and squats are out.
3. Low injury risk: no true 1-rep max and no grinding reps under load. Loaded lifts use a set of 5 that stops 1
   or 2 reps short of failure, and the app estimates the 1RM from it.
4. Popular enough to have population data, ideally, so percentile milestones are possible later.

## Schedule

Based on the research doc's test cadence section (Weakley et al. 2023 and others): test rested, space exhausting
tests 4 to 6+ weeks apart, rotate low-fatigue tests weekly. `src/rotation.js` plans forward from your log:

- Each test is `effort: "max"` (exhausting: max reps, all-out rows, the treadmill run) or `"low"` (dead hang,
  trap bar set of 5, farmer hold, broad jump, rate-20 row). Low tests come round every 7 days. Max tests repeat
  every 5 weeks by default (Settings: 4, 5, 6 or 8).
- Test days are 2 days apart by default, with up to 3 tests each (both in Settings).
- A test day holds at most one max test, and never two tests on the same system (rows, pulling, grip).
- A max test needs 2 days (about 48 h) since the previous max test, and a week since the last max test on the
  same system, so max chin-ups never land two days after max pull-ups.
- Within a day, low-fatigue tests are listed first and the max test last.
- The Next screen shows the next all-out test and its date at the top, so training can aim at it, then today's
  tests, then the coming test days. The plan recalculates whenever you log, skip or miss a day.
- Tests logged today stay on screen, marked done. A pin in Settings adds that test to today. "Pick another" swaps a
  test for this visit only. "Skip today" moves a test to a later day.
- The schedule ignores place: a gym test planned for today shows as "also today, at the gym" when you're home.

## Planned

- Fixed-heart-rate 20-minute row (average watts at a set HR), once there's a chest strap.
- Concept2 Logbook import, so rows don't need typing.
- Percentile milestones, after checking each source's terms.
