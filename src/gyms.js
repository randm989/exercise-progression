// Your own gyms: what each one has, and so what can be done there (docs/cloud.md). Used when settings.myGyms is set:
// [{ id, name, has: [equipment ids] }]. Without it every exercise goes by the places in catalog.json, as in Josh's own app.
// The cloud's photo reader (cloud/src/photo.js) picks from the same EQUIPMENT list. Pure, so tests/gyms.test.js can drive it.

// see: what tells it apart in a photo, for the reader.
export const EQUIPMENT = [
  ['Free weights', [
    ['dumbbells', 'Dumbbells'], ['kettlebells', 'Kettlebells'], ['barbell', 'Barbell with plates'], ['ezbar', 'Curl bar (bent)', 'a short bar with angled bends'],
    ['trapbar', 'Trap bar', 'a six-sided bar you stand inside'], ['plates', 'Loose weight plates'], ['rack', 'Squat or bench press rack', 'uprights that hold a barbell'],
    ['bench', 'Flat bench'], ['incline', 'Adjustable bench', 'its back can be set at an angle'], ['decline', 'Decline bench', 'slopes head-down, with rollers for the legs'],
    ['landmine', 'Landmine', 'a floor sleeve that holds one end of a barbell'], ['tbar', 'T-bar row'],
  ]],
  ['Cables and bars', [
    ['cable', 'Cable machine, one pulley'], ['cable_pair', 'Cable machine, two pulleys', 'two pulleys facing each other or side by side, used at once'], ['lat_pulldown', 'Lat pulldown'],
    ['seated_row', 'Seated cable row'], ['pullup', 'Pull-up bar'], ['dips', 'Dip bars'], ['captains', 'Captain’s chair', 'upright back pad and forearm rests, for knee raises'], ['smith', 'Smith machine', 'a barbell fixed on rails'],
  ]],
  ['Upper body machines', [
    ['chest_press', 'Chest press'], ['shoulder_press', 'Shoulder press'], ['fly', 'Chest fly'], ['rear_fly', 'Reverse fly', 'often the chest fly machine used facing the pad'], ['row_machine', 'Row with a chest pad'],
    ['pullover', 'Lat pullover'], ['lateral_machine', 'Lateral raise'], ['curl_machine', 'Arm curl'], ['preacher', 'Preacher curl', 'a sloped pad for the upper arms'],
  ]],
  ['Leg machines', [
    ['leg_press', 'Leg press, angled sled'], ['seated_leg_press', 'Leg press, seated with a stack'], ['hack_squat', 'Hack squat'], ['leg_extension', 'Leg extension'], ['seated_leg_curl', 'Seated leg curl'],
    ['lying_leg_curl', 'Lying leg curl'], ['calf_standing', 'Standing calf raise'], ['calf_seated', 'Seated calf raise'], ['abduction', 'Hip abduction', 'pads push outward'], ['adduction', 'Hip adduction', 'pads squeeze inward'],
  ]],
  ['Abs and lower back', [
    ['crunch_machine', 'Crunch machine'], ['back_extension', 'Back extension'], ['ghd', 'GHD', 'a rounded pad with ankle rollers on a long frame'], ['reverse_hyper', 'Reverse hyper'], ['ab_roller', 'Ab roller'],
    ['nordic', 'Nordic curl'], ['sissy', 'Sissy squat stand'],
  ]],
  ['Small things', [['bands', 'Resistance bands'], ['ball', 'Stability ball'], ['box', 'Step or plyo box'], ['neck_harness', 'Neck harness']]],
  ['Cardio', [['rower', 'Rowing machine'], ['treadmill', 'Treadmill'], ['bike', 'Exercise bike']]],
].map(([group, items]) => ({ group, items: items.map(([id, label, see]) => ({ id, label, see })) }));
export const EQUIPMENT_IDS = EQUIPMENT.flatMap((g) => g.items.map((x) => x.id));
export const equipmentName = (id) => EQUIPMENT.flatMap((g) => g.items).find((x) => x.id === id)?.label ?? id;

// Having one of these means the other is covered too.
const COVERS = { cable_pair: ['cable'], incline: ['bench'] };

// What each test, exercise and endurance machine takes. A space means both, a | means either, '' means nothing.
const NEEDS = Object.fromEntries(Object.entries({
  '': 'pushup incline_pushup decline_pushup diamond_pushup bench_dip wall_slide prone_y_raise glute_bridge single_leg_bridge bird_dog superman reverse_lunge bodyweight_squat wall_sit single_leg_calf plank side_plank hollow_hold dead_bug crunch bicycle_crunch reverse_crunch lying_leg_raise russian_twist mountain_climber burpee pushup_plus side_leg_raise copenhagen_plank tib_raise side_lying_adduction lateral_lunge clamshell heel_walk standing_knee_raise seated_leg_lift neck_curl neck_extension neck_hold broad_jump',
  dumbbells: 'db_curl lateral_raise db_lunge db_rdl db_shrug hammer_curl standing_db_press front_raise side_external_rotation scaption single_leg_rdl walking_lunge concentration_curl wrist_curl reverse_wrist_curl db_overhead_triceps db_kickback farmer_carry sumo_squat farmer_hold',
  'dumbbells incline': 'db_shoulder_press incline_curl incline_db_press rear_delt_fly incline_db_fly arnold_press chest_supported_db_row spider_curl',
  'dumbbells bench': 'db_bench db_fly one_arm_db_row db_pullover bulgarian_split_squat db_serratus_punch db_tib_raise db_bench_5',
  'dumbbells bench|box': 'step_up', 'dumbbells decline': 'decline_db_press', 'dumbbells|kettlebells': 'goblet_squat suitcase_carry goblet_carry', kettlebells: 'kb_swing turkish_getup',
  barbell: 'bb_row bb_shrug bb_deadlift bb_rdl zercher_deadlift sumo_deadlift bb_curl', 'barbell bench': 'hip_thrust', 'barbell rack': 'bb_overhead_press good_morning bb_back_squat zercher_squat bb_front_squat',
  'barbell rack bench': 'bb_bench close_grip_bench', 'barbell rack incline': 'incline_bb_bench', 'barbell landmine': 'landmine_press', 'rack|smith': 'inverted_row', 'ezbar|barbell': 'reverse_curl', ezbar: 'ez_curl', 'ezbar bench': 'skull_crusher',
  trapbar: 'trapbar_deadlift trapbar_5', plates: 'plate_pinch', bench: 'copenhagen_long', decline: 'decline_situp', tbar: 'tbar_shrug', 'tbar|landmine': 'tbar_row',
  'smith bench': 'smith_bench', 'smith incline': 'smith_incline', smith: 'smith_squat',
  cable: 'cable_triceps_press straight_arm_pulldown cable_crunch cable_external_rotation face_pull cable_pushdown cable_lateral_raise upright_row cable_internal_rotation single_arm_pulldown cable_pull_through cable_kickback cable_curl bayesian_curl rope_hammer_curl rope_pushdown pallof_press cable_woodchop serratus_punch cable_hip_adduction cable_hip_abduction cable_knee_drive',
  cable_pair: 'cable_fly cable_press low_cable_fly high_cable_fly cable_rear_fly low_trap_raise', lat_pulldown: 'lat_pulldown close_pulldown underhand_pulldown', seated_row: 'seated_cable_row',
  pullup: 'pullup chinup neutral_pullup negative_pullup scap_pullup hanging_leg_raise bar_hang pullups_strict chinups_strict dead_hang flexed_arm_hang', dips: 'dip', captains: 'hanging_knee_raise twisting_knee_raise',
  chest_press: 'machine_chest_press', shoulder_press: 'machine_shoulder_press', fly: 'machine_fly', rear_fly: 'reverse_pec_deck', row_machine: 'machine_row machine_row_5', pullover: 'lat_pullover', lateral_machine: 'machine_lateral_raise', curl_machine: 'machine_curl', preacher: 'preacher_curl',
  leg_press: 'leg_press', seated_leg_press: 'seated_leg_press', 'leg_press|seated_leg_press': 'leg_press_calf', hack_squat: 'hack_squat', leg_extension: 'leg_extension leg_ext_5', seated_leg_curl: 'seated_leg_curl', lying_leg_curl: 'lying_leg_curl', 'seated_leg_curl|lying_leg_curl': 'leg_curl_5',
  calf_standing: 'standing_calf_raise', calf_seated: 'seated_calf_raise', abduction: 'hip_abduction', adduction: 'hip_adduction',
  crunch_machine: 'machine_crunch', back_extension: 'back_extension', ghd: 'ghd_situp ghd_side_raise', reverse_hyper: 'reverse_hyper', ab_roller: 'ab_roller', nordic: 'nordic_curl', sissy: 'sissy_squat',
  bands: 'band_pull_apart band_walk band_knee_march', ball: 'ball_leg_curl', neck_harness: 'neck_harness',
  rower: 'row_500 row_1min row_20min_r20 row_2k row_1k row_5k row_30min row', treadmill: 'cooper_12min run', bike: 'bike', never: 'grip_dyno',
}).flatMap(([need, ids]) => ids.split(' ').map((id) => [id, need.split(' ').filter(Boolean).map((any) => any.split('|'))])));
export const needsOf = (id) => NEEDS[id] ?? null;

export function canDo(item, has) {
  const all = new Set(has.flatMap((id) => [id, ...(COVERS[id] ?? [])]));
  return Boolean(NEEDS[item.id]?.every((any) => any.some((id) => all.has(id))));
}

// Where something can be done, or null when this copy has no gyms of its own.
export const gymsFor = (item, settings) => (settings.myGyms ? settings.myGyms.filter((g) => canDo(item, g.has)).map((g) => g.id) : null);

// The places to choose between, { id: name }. fallback: the catalog's.
export const placesOf = (settings, fallback) => (settings.myGyms ? Object.fromEntries(settings.myGyms.map((g) => [g.id, g.name])) : fallback);

// The settings with a gym added or changed, and that gym as the place to train. Equipment the app doesn't know is dropped.
export function withGym(settings, { id, name, has }) {
  const gym = { id, name: name.trim().slice(0, 30) || 'My gym', has: EQUIPMENT_IDS.filter((x) => has.includes(x)) }, list = settings.myGyms ?? [];
  return { ...settings, place: id, myGyms: list.some((g) => g.id === id) ? list.map((g) => (g.id === id ? gym : g)) : [...list, gym] };
}
export function withoutGym(settings, id) {
  const myGyms = (settings.myGyms ?? []).filter((g) => g.id !== id);
  return { ...settings, myGyms, place: settings.place === id ? myGyms[0]?.id : settings.place };
}
