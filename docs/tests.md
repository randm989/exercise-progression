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
  trap bar and dumbbell bench sets of 5, farmer hold, broad jump, rate-20 row). Low tests come round every 7 days. Max tests repeat
  every 5 weeks by default (Settings: 4, 5, 6 or 8).
- Test days are 2 days apart by default, with up to 3 tests each (both in Settings).
- A test day holds at most one max test, and never two tests on the same system (rows, pulling, grip).
- A max test needs 2 days (about 48 h) since the previous max test, and a week since the last max test on the
  same system, so max chin-ups never land two days after max pull-ups.
- Within a day, low-fatigue tests are listed first and the max test last.
- The Next screen shows the next all-out test and its date at the top, so training can aim at it, then today's
  tests, then the coming test days. The plan recalculates whenever you log, skip or miss a day.
- Tests logged today stay on screen, marked done ("Fix a typo" corrects it, and the original stays until the correction is saved). A pin in
  Settings adds that test to today. "Pick another test" swaps a test for today only. "Skip today" moves a test to a
  later day, and nothing takes its place.
- "Do another test" adds an extra, on any day. Extras (and anything logged on a rest day) don't move the test days,
  but an all-out one still counts for rest. All-out tests that need more rest are listed with the day they open up.
- Today's tests are the most overdue ones you can do where you are (Home or Gym); the ones due elsewhere are named and
  stay due. Days ahead ignore place. (Before 2026-12-23 today ignored place too: with gym twice a week and home rows
  twice a week, over a third of visits had nothing to do.)
- Only a day with 2 or more tests makes the days after it rest days. A lone row at home doesn't use up the next day's
  gym visit; the 48 hours between all-out tests still hold.
- "Test today instead" turns a rest day into a test day, for when the gym day falls on one.
- After 3 weeks with nothing logged, the first day back has no all-out test.

## Dumbbell bench set of 5

Josh, 2026-12-08: added to give the prescribed weights more to do and to cover chest and shoulders. Dumbbells, not a
barbell, so a set never traps you without a spotter. Graded like the trap bar: dumbbells to chest level with no
bounce, lock out at the top, stop with 1 or 2 left. e1RM is per dumbbell.

## Prescribed weights

Josh, 2026-12-08: once a baseline exists, test day has no choices about weight or reps, to keep it consistent. Only
three tests carry a weight; every other test's protocol is fixed by the test itself (max reps, a timed row, a hang).
`src/prescribe.js` decides from the log, with fixed rules so the result is predictable:

- Trap bar and dumbbell bench sets of 5: the rep scheme stays 5 reps stopping with 1 or 2 left, so every session
  still yields a gradeable e1RM. The weight comes from the latest set (not the best): 2 left last time adds one
  step (`load.step`, 5 lb: a plate pair or one dumbbell size), 3 or more adds two, 1 left keeps the weight. None left,
  or a set cut short with nothing much left, drops to the weight that would leave 2 in the tank, at least one step.
  An increase must still leave 1 in the tank by the last set's e1RM. So where a step is big for the load (5 lb on a
  60 lb dumbbell, 10 lb on a light stack) the weight holds until it leaves 3, or 4 or more. Simulated over 40 sessions,
  the plain rule cut 53 of 200 sets short, nearly all on light lifts; this one cuts 6.
  Extra reps count as reps left. Fewer than 5 reps never earns an increase.
- Time away: no increase after 14 days; then 5% lighter after 21 days, 10% after 6 weeks, 15% after 12 weeks
  (strength holds about 3 weeks untrained, then fades: Bosquet 2013, McMaster 2013). Rounded to the step, at least `load.min`
  (45 lb trap bar, 10 lb dumbbells).
- Farmer hold: the weight from the first hold, always, so times compare.
- The first session of each sets the baseline, and there the weight is typed.
- "Time away" counts from the last time this test was logged. A logged free workout on the same main muscles breaks it
  up (the longest gap counts), but only the test itself earns an increase.
- No model call: one lift's next weight is a lookup, and the rule works offline at the gym. Revisit if more loaded
  tests join the catalog.

## On the card

`src/coach.js`. Guidance around a set; none of it changes a prescribed weight or scores anything.

- Last and best result, and for rows the split that matches the best. A first-ever all-out row of 1k or more gets a
  rough starting split from the closest other all-out row, by the rowers' rule of thumb of 5 s per 500 m for each
  doubling of distance ("Paul's Law"; rowers report it doesn't hold for sprints, so 500 m and 1 minute are left out).
- Warm-up sets: about 50% for 5, 70% for 3, 85% for 2, on weights that exist. A lighter version of the ramp in the
  AIS strength testing protocols (40-60%, 60-70%, 70-80%, 90%), since a set at 1 or 2 left isn't a max.
- Trap bar plates per side, once the bar's weight is picked (hex bars run from 45 to 75 lb).
- "Reps you had left" has no default: it sets the next weight, so it takes a tap.
- A result far from the last one, or a rowing split no one rows, asks for a second look but can still be logged.
- Hangs and holds have a timer: 5 seconds to get set, a beep every 10. Tap late and the number can be edited.

## Machine tests

Josh, 2026-12-08: machines are the more predictable measuring tool (fixed path, no balance, a clear end to every
rep, nothing to drop), and his main gym has a big selectorized floor plus plate-loaded machines. Three tests fill the
gaps the catalog had: leg extension (quads), leg curl (hamstrings), chest-supported row (a low-fatigue pull; the
other pulling tests are all-out). Same set of 5 at 1 or 2 left, same prescribed-weight rules.

- **Each machine is its own baseline.** The number on a stack isn't a standard force: cams, lever arms and stack
  plates differ by brand and model, and plate-loaded machines have their own unloaded resistance. So a set records
  which machine (a name Josh types), whether it reads in lb or kg, its smallest jump, and the seat and pad settings.
  Results only compare on the same machine: Progress shows one line per machine, and the weight comes only from that
  machine's last set, kept on its stack (baseline plus or minus whole jumps, so a stack starting at 15 lb stays on
  15, 25, 35). Time away counts from the test on any machine.
- **Moving gyms** (Josh may move soon): pick "A different machine" on the card and set a new baseline there. Old
  machines stay in the picker and on Progress. Nothing assumes one gym or one brand.
- **No population percentiles.** There are none for machine loads, for the reason above, and none will be invented.
  These tests track Josh against himself only.
- **Left out:** leg press and hack squat (depth is a judgment call, the same reason squats are out); machine chest
  press (the dumbbell bench covers it); lat pulldown (leaning back makes the range easy to cheat).
- Ideas not yet in: SkiErg pieces (none seen at Onelife; Concept2 publishes SkiErg rankings, so these could
  carry percentiles), air bike calories.

## Free workouts

`src/workouts.js`. After the tests, or on their own, Josh does what he likes (his rule, 2026-12-07: unprescribed). The
Next tab has seven chips (Legs, Push, Pull, Core, Row, Run, Other) and an optional note. No scores.
"Log a lift with weights" adds any lift by name, with a suggested weight from its second time on (Josh, 2026-12-27). A logged one
lights its muscles on the body, softens the time-away cut, and counts as activity for the "first day back" rule. It
never moves the test days.

## Practice moves

Josh, 2026-12-26: dumbbell curls, dumbbell shoulder presses and kettlebell swings join the rotation. He added the
overhead cable triceps press, straight-arm pulldown, straight-arm T-bar shrug, standing and seated calf raises,
reverse hyper (lower back, light and controlled) and cable crunch on 2026-12-28, so there's a move for each muscle the tests leave out. Their form is too
easy to cheat to grade, so they're in `moves` in the catalog, not `tests`, and nothing about them is ever scored.
`src/moves.js` picks up to three each test day, by muscle, so every muscle gets its turn (Josh, 2026-12-28; before that it was
whichever move was done longest ago). It adds up the sets each muscle had in the last 7 days from tests with their
warm-ups, moves and free workouts, and picks the moves whose main muscles had the fewest, then the ones done longest
ago. Every two weeks a move has waited counts as one step less, up to two, so moves for well-worked muscles come round too. Counts are compared in steps of 3 sets, so a muscle the tests only half cover still gets its moves. A main muscle gets the full sets and a secondary one half. A free workout logged without sets counts as 3, and a row or
a hang as 1. It skips any move that repeats a test of the day (no shoulder press after the bench set, no swings after the
trap bar), and never picks two on one muscle. The rest are buttons under those cards, so any of them
can be added on any day. The
card suggests sets, reps and a weight (below), and Josh can change all of it. They light the body and count
as activity, but don't soften a time-away cut: a light kettlebell doesn't keep a deadlift's strength up.

Josh, 2026-12-29: three a day now, and "Recommend exercises for today" builds a six-move workout on any day, rest days
included (`FULL_SESSION`, by the same rules). GHD sit-ups, ab roller, machine crunch and 13 more joined the list. Moves marked `bodyweight` are
logged without a weight, or with what he added, and climb in reps, then in added weight (below). GHD sit-ups and the roller start at 2 sets, since they can
leave the abs very sore.

Josh, 2026-12-29: he prefers GHD sit-ups to the machine crunch, whose range of motion was small. So GHD sit-ups are `favored` (every
other abs pick) and `gentle` (one rep at a time, only with 4 or more left), and the machine crunch is `onRequest`: never recommended, still in the list.

## The full list and favorites

Josh, 2026-12-29: list every exercise, with a star to mark favorites, and count the stars when planning workouts.

- `more` in the catalog: about 140 exercises to search, add and log, never recommended until starred. The rest are the regulars the app picks from.
- A star puts an exercise in the rotation. It takes a pick's place only when it works all the same main muscles, so no muscle is left out, and
  it wins ties. It never overrides the strain colors. Several stars for one muscle take turns.
- Stars live in the settings (`stars: { id: { on, at } }`) and travel with Export and Import. For each exercise the latest tap wins.
- `hold`: logged in seconds. Climbs 5 seconds at a time with 15 or more to spare. For strain, 4 seconds count as a rep.
- `bar`: the weight includes the bar. On Smith and plate-loaded machines only the plates are logged.
- `heavy`: barbell, trap bar and Zercher deadlifts. At least 4 days apart from each other and from the trap bar test, and never in the 2 days before it.
- The day before a test, nothing mainly for the muscles it is about. Before the trap bar test that includes what only helps there: upper
  traps, lower back, hamstrings and inner thighs (2027-01-01: the list had T-bar shrugs the day before it). If fewer than 3 kinds of
  exercise are left, they come back, last.
- **Asking Claude** ("Recommend exercises for today" in the iPhone app, `src/ask.js`): the app's own list shows at once, and Claude's takes its
  place when the Mac answers, with a reason. It may say rest or keep it easy. It can only choose from what the app allows, never heavier than the
  app suggests. No answer: the app's list stays.
- He can ask Claude to set a star: `exercise.star` in the store. A later tap in the app wins.

## Stance, bench angle and muscle heads

Josh, 2026-12-28: one muscle can be hit from different angles, so the app has to say the stance and count the parts apart.

- Every test and move has a `stance`, shown on its card under the name: seated or standing, and the bench angle.
- **Another stance or angle is another lift.** It gets its own id, so its own history and suggestions. Never change the stance of an
  existing id; add a new one. Standing, incline and preacher curls are three moves. Anything else he logs by name.
- `byHead` in `src/catalog.js` splits chest (upper, middle and lower), biceps (long, short), triceps (long, outer) and calves
  (gastrocnemius, soleus). A muscle's number goes to all its parts unless a part has its own. The rotation, the set counts and the 3D
  body all use the parts. Side shoulders are a muscle of their own.
- The suggested move is picked for the head that needs it (Josh, 2026-12-28). Moves with the same `ways` are ways of doing one lift. When
  that lift's turn comes, the app picks the way whose main head had the fewest sets. The card names the head, its
  sets in the last 7 days, the setup, and `apart`: what in the setup makes it different from the other ways.
- Quads and hamstrings stay whole. The neck is split into front and back.
- The angle shifts the emphasis; it doesn't isolate a head. The 3, 2 and 1 are our estimates.

| Choice | Based on |
|---|---|
| Standing calf raise works both parts, seated mostly the soleus | [Kinoshita 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10753835): gastrocnemius grew 9 to 12% standing and about 1% seated, soleus the same |
| Seated leg curl preferred to lying | [Maeo 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC7969179): hamstrings grew 14% against 9% |
| Incline press for the upper chest | [Chaves 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7449336): thicker upper chest than flat, no difference lower down |
| Overhead triceps press for the long head | [Maeo 2022](https://pubmed.ncbi.nlm.nih.gov/35819335/), read only in a summary: arms overhead grew the whole triceps more, the long head most |
| Incline curl leans to the long head, preacher to the short | Anatomy: the long head crosses the shoulder. [The one direct comparison](https://ro.ecu.edu.au/ecuworks2022-2026/5817) measured height, not heads: incline grew the upper part more, preacher the lower |
| Lateral raise for the side shoulders | Anatomy, no study checked |

## Strain colors

Josh, 2026-12-28: strain is how recent, how much and how hard, not recency alone. **Blue** is cold and needs work, **red** is tapped out and
needs rest, **green** was worked recently and has recovered enough to train. The colors blend: red eases through **yellow** (recovering) to green, and green
slowly turns blue. Recovery times below are to full green; the last 20 hours are the fade, yellow from 10 hours on. Both fades are judgment. `src/strain.js` works it out, and all the numbers are in
`TUNING` at the top.

Each muscle has two running totals. Fatigue is sets x effort x reps and halves every 24 hours; above 1.2 a muscle isn't recovered. Work is sets and halves
every 4 days; less than 1 is blue, with the blend running from 1.6 to 0.4. Red wins over blue. The moves go to blue muscles first, yellow ones last, and never to one that's
red, or that one of today's tests will turn red. If today's own work turns a muscle red, its suggestion goes away; one Josh adds himself stays, with a line saying to leave it.

| Number | Value | Where it comes from |
|---|---|---|
| A set's fatigue, by reps left: 0, 1, 3 | 1, 0.52, 0.32 | [Refalo 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9908800), 6 bench sets: speed fell 25%, 13% and 8% |
| 2 left, and 4 or more | 0.42, 0.25 | Judgment, filled in between and beyond those |
| Fatigue halves in 24 h, red at 1.2 | together | Judgment, chosen to fit three studies. Refalo: level again by 24 h with 3 left, by 48 h after failure. [Morán-Navarro 2017](https://pubmed.ncbi.nlm.nih.gov/28965198/): failure slows recovery by up to 24 to 48 h. [Bartolomei 2017](https://pubmed.ncbi.nlm.nih.gov/28447186/): 8 sets of 10 still showed at 72 h, 8 sets of 3 didn't |
| Real work keeps a muscle from full green for at least 20 h | 0.7 sets to failure | Judgment. Refalo measured at 4 minutes, 24 h and 48 h, so nothing shows a muscle is ready the same day. 20 h rather than 24 lets him train a little earlier the next day |
| Reps: square root of reps / 10, from 0.6 to 1.2 | | Direction from Bartolomei, size is judgment |
| A secondary muscle gets half | 0.5 | [Pelland and others](https://sportrxiv.org/index.php/server/preprint/view/460): counting indirect sets as half fitted 67 studies best |
| Work halves in 4 days, blue below 1 set | | Judgment: a 3-set move keeps a muscle green about 6 days, so roughly weekly work |
| A warm-up | 0.15 fatigue, half a set of work | Judgment |
| Rows, runs, hangs, jumps | rows and runs 3 all-out, 0.6 easy, and 2 sets of work either way; hangs 1; jumps 0.5 | Judgment; no study compares them with sets |
| Nothing logged for sets or reps left | 3 sets, 2 left | Judgment, and the muscle's page says it's partly a guess |

One recovery speed for every muscle, since the studies here don't support separate hours for each. Refalo and Bartolomei tested
trained people, on the bench press and mostly legs. Green is not a growth target: reviews put that at
[12 to 20 sets a week](https://pmc.ncbi.nlm.nih.gov/articles/PMC8884877), more than this app plans.

## Rotator cuff, a light extra

Josh, 2026-12-28: include rotator cuff work, since it doesn't tire him out. Cable external rotation and face pulls (`light` in the catalog)
take turns as one extra each test day, on top of the two moves (`lightFor` in `src/moves.js`).

- 2 sets of 15 to 20, with 4 or more left, after pressing: these muscles steady the shoulder, so tiring them first makes presses worse.
- Fewer than 2 left counts as too heavy. Weight goes up 2.5 lb at the top of the range, and only if that should still leave 4 at 8 reps or more. Until then reps climb, up to 10 past the range.
- The rotator cuff is its own area in the set counts and on the 3D body, drawn on the shoulder blade.
- [Ha 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3655748), 30 healthy students, 1 kg: standing external rotation worked the
  infraspinatus at about 26% of its maximum, lying on the side about 43%. Standing at a cable is our pick for being quick
  to set up. Lying on the side with a small dumbbell is the stronger option if it ever needs more. Face pulls: no study checked.

## Small muscles, between sets

Josh, 2026-12-31: track the serratus, abductors, adductors, obliques, tibialis anterior, hip flexors and neck, and count the upper and lower traps apart,
since they move the shoulder blade in opposite directions. `upperBack` is now the middle traps and rhomboids. Obliques share the abs slot. Old workouts count, because muscles are looked up by exercise.

- **Every tracked muscle needs an exercise mainly for it, and one the app picks by itself** (Josh's rule, kept by `tests/moves.test.js`).
- **Every exercise should be able to get heavier** (Josh's rule). Body weight moves with `weightOn` take a step of weight at the top of their range and drop back to
  the bottom. The few without it (bands, ab roller, hand holds) get a harder version instead. Small muscles step by 2.5 lb.
- So workouts stay as long as they were, moves marked `between` never take a slot. He does them while resting from another exercise, 2 sets, 4 or more left: 2 on a full workout, 1
  on a test day (`lightFor`). The muscle furthest behind goes first, and one that today's lifts already work or that had two days waits.
- `homePick`: only recommended at home, because the gym has a version that loads better.
- Neck work is slow, far from the limit, and climbs one rep at a time with 4 or more left. No neck study was checked.
- No twisting under load on the GHD (agreed with Josh): the side raise goes heavy, the cable woodchop covers the twist.

| Choice | Based on |
|---|---|
| Squats help the adductors | [Kubo 2019](https://link.springer.com/doi/10.1007/s00421-019-04181-y), 17 men, 10 weeks: adductors grew 6.2% with full squats, 2.7% with half squats |
| Copenhagen plank for the adductors | [Ishøi 2016](https://pubmed.ncbi.nlm.nih.gov/26589483/), 24 players, 8 weeks: lowering strength up 36%. That was the moving version with a partner, ours is a hold |
| Side-lying leg raise for the abductors, and one-leg work helps | [Boren 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3201064): gluteus medius at 63% of its maximum, step-ups 55 to 60%, one-leg squat 82% |
| Traps, serratus, obliques, hip flexors, shins, neck | Anatomy and judgment, no study read |

## Gyms

Josh, 2026-12-28: he trains at more than one gym, so each has its own equipment list ([gyms.md](gyms.md)) and the app only suggests what the
picked one has. `places` on each test and move says where. Machines and cables (`perGym` on a move, `machine` on a test)
start fresh at each gym, because the number on a stack doesn't mean the same from one to the next. Free weights carry over.

## Suggested weights

Josh, 2026-12-27: practice moves and free lifts get a suggestion he can change, unlike tests, where the weight is set.
`suggest` in `src/moves.js` works from the last time only, aiming to leave 2 or so in the tank:

- Reps climb first: 2 or 3 left adds a rep, 4 or more adds two, 1 left repeats, none left goes a step lighter.
- At the top of the range (curls and triceps press 12, shoulder press 10, swings 15, free lifts 12) with 2 or more left, the weight goes
  up 5 lb and the reps drop to what the last set says it allows. If 5 lb is too big a jump, it waits for 4 or more left.
- No increase after 14 days away. After 21 days, the tests' time-away cuts to the nearest 5 lb, and
  back to the bottom of the reps range.
- What he actually logs is what the next suggestion works from. The first time has none.

## Warm-ups count

Josh, 2026-12-28: he does several warm-up sets before the logged set, and that work should count when the app suggests
training sets afterwards. `trimSets` in `src/moves.js`:

- The test card asks how many warm-up sets he did. It's optional: left alone, the app counts the warm-ups the card
  suggested for that weight (up to 3), and none for pull-ups and chin-ups, where it suggests none.
- The test's set counts as 1 and each warm-up as half. If the test only works the move's main muscle second hand (bench
  for triceps), it all counts half. That total, rounded down, comes off the sets of practice moves and free lifts done
  later that day, to no fewer than 2. For example, a bench set with 3 warm-ups takes a triceps press from 3 sets to 2.
- This goes by the whole muscle, not its heads: a bench set tires the triceps for an overhead press too.
- Weight and reps don't change, and neither does the test's result or its next weight.
- The usual number of sets is kept in the log, so a shortened day doesn't lower the next one.
- The halves and the floor of 2 are our pick, not from a study.

## How hard

Only tests push. Everything else stops with 2 or 3 reps left, which the 2026 ACSM position stand suggests as enough
effort; it found training to failure adds nothing for strength or size. It ties strength to loads of 80% of 1RM and up, and
finds size grows across a wide range of loads, so reps left is the guide here and not a percentage.

## Endurance

Josh, 2026-12-26: a short interval session after the strength part (the ACSM stand also puts strength work first), scored on
consistency and never on weight, speed or distance. `src/endurance.js`:

- Three formats take turns, 9 to 11 minutes: 6 x 1 min hard / 1 min easy, 10 x 30 s / 30 s, 4 x 2 min / 1 min. A
  treadmill skips the 30 second one. Hard is 7 or 8 out of 10, or 5 or 6 on the day of an all-out test and the 2 days
  before one. The lengths and effort are our pick, not from a study.
- A stamina test of 2k, 10 minutes or longer is that day's endurance, so intervals wait. Sprints don't replace them.
- A session is intervals with at least half the rounds done, one of those longer tests, or a free row or run. One a
  day counts, at home or the gym the same.

The score, 0 to 100 (his design: slow climb, a grace period that shortens with a pattern of missing, then quick drops
that stop when he trains):

- Each session adds 3, up to the week's goal (2 by default, in Settings). About 17 weeks from 0 to 100.
- A session is late once more than 8 minus the goal days have passed (6 days at 2 a week). That's the longest gap in any
  weekly routine that meets the goal, so rest days are never late.
- Late starts a 4 day grace period, 2 days shorter for each other late one in the last 28 days. Then each day costs 3.
- Pause for sickness or travel (Progress tab): up to 14 days in any 90. Training ends it early.
- A new goal starts the next Monday. The numbers are constants at the top of the file. The score is replayed from the
  log, so changing one changes the past too.

## Strength consistency and the week's plan

Josh, 2026-12-29: a consistency score for lifting too, for the whole body, 3 to 4 days a week as the target and 2 the minimum. The data matters more
for planning than for show. There is no nervous-system fatigue score: studies find little of it after lifting, and nothing here measures it. `src/trainer.js`:

- A lifting day is two exercises or three sets. A light rotator cuff extra or a single hang isn't one.
- Score 0 to 100, Monday to Sunday: the third day adds 6 and the fourth 2, two hold, one costs 3, none costs 12. About 17 weeks from 0 to 100 at 3 a week.
  Costs come when the week is over. It shares the endurance score's pauses, and a paused day takes its share off the cost. The numbers are our pick.
- Each muscle's goal is work on 2 days a week (Schoenfeld 2016 found twice beat once for growth). A day counts from one set's worth.
- Picks: after the strain colors and before the set counts, the muscles furthest behind two days in the last 7. Moves for muscles tomorrow's tests need
  come later. Each pick says why. If the days left can't reach the target, the list is one exercise longer.
- Days he can't lift: tap a day under Coming up (Lift, Cardio, Off), or tell Claude, who writes `exercise.day`. Tests move around days off, and cardio days get stamina tests only.
- Weak day: two or more of today's lifts, and over half of those compared, at least 6% under the last estimate (about 3 reps), or 15% for body weight. Then the rest
  gets a set less. A set stopped with 4 or more left is never called weak.

In 6 simulated weeks of 3 days with 6 picks and 2 small extras, every muscle averaged at least one day of work a week, most of them nearly two, and the
neck, shins and upper calves about one. The big lifts came up about as often as without the extras.

## Planned

- Fixed-heart-rate 20-minute row (average watts at a set HR), once there's a chest strap.
- Concept2 Logbook import, so rows don't need typing.
- Percentile milestones, after checking each source's terms.
