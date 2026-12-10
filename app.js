'use strict';

/* =====================================================================
   Workout Tracker — everything is saved in this browser (localStorage).
   ===================================================================== */

const STORE_KEY = 'workout-tracker-v1';

const DEFAULT_EXERCISES = {
  Chest: ['Bench Press', 'Incline Bench Press', 'Decline Bench Press', 'Dumbbell Bench Press', 'Incline Dumbbell Press',
    'Dumbbell Fly', 'Cable Crossover', 'Chest Press Machine', 'Pec Deck', 'Push-up', 'Chest Dips',
    'Incline Machine Press', 'Smith Machine Bench Press', 'Cable Fly', 'Incline Cable Fly', 'Low Cable Crossover',
    'Dumbbell Pullover', 'Floor Press', 'Incline Push-up', 'Decline Push-up', 'Svend Press'],
  Back: ['Deadlift', 'Pull-up', 'Chin-up', 'Lat Pulldown', 'Barbell Row', 'Dumbbell Row', 'Seated Cable Row',
    'T-Bar Row', 'Face Pull', 'Back Extension',
    'Close-Grip Lat Pulldown', 'Straight-Arm Pulldown', 'Single-Arm Cable Row', 'Chest-Supported Row', 'Machine Row',
    'High Row Machine', 'Inverted Row', 'Rack Pull', 'Sumo Deadlift', 'Good Morning', 'Superman'],
  Shoulders: ['Overhead Press', 'Dumbbell Shoulder Press', 'Arnold Press', 'Lateral Raise', 'Front Raise',
    'Rear Delt Fly', 'Upright Row', 'Shrug',
    'Machine Shoulder Press', 'Seated Barbell Press', 'Push Press', 'Cable Lateral Raise', 'Reverse Pec Deck',
    'Bent-Over Rear Delt Raise', 'Front Plate Raise', 'Cuban Press', 'External Rotation', 'Dumbbell Shrug'],
  Biceps: ['Barbell Curl', 'Dumbbell Curl', 'Hammer Curl', 'Preacher Curl', 'Cable Curl', 'Concentration Curl',
    'EZ-Bar Curl', 'Incline Dumbbell Curl', 'Spider Curl', 'Machine Preacher Curl', 'Rope Hammer Curl',
    'Overhead Cable Curl', 'Drag Curl'],
  Triceps: ['Tricep Pushdown', 'Skull Crusher', 'Overhead Tricep Extension', 'Close-Grip Bench Press',
    'Tricep Dips', 'Tricep Kickback',
    'Rope Pushdown', 'Reverse-Grip Pushdown', 'Cable Overhead Extension', 'Single-Arm Cable Extension',
    'Lying Dumbbell Extension', 'Diamond Push-up', 'Bench Dips', 'JM Press', 'Tate Press'],
  Forearms: ['Wrist Curl', 'Dumbbell Wrist Curl', 'Reverse Wrist Curl', 'Cable Wrist Curl', 'Reverse Curl',
    'Reverse Cable Curl', 'Zottman Curl', 'Wrist Roller', 'Plate Pinch', 'Finger Curl', 'Dead Hang'],
  Legs: ['Squat', 'Front Squat', 'Hack Squat', 'Goblet Squat', 'Leg Press', 'Romanian Deadlift', 'Lunge',
    'Bulgarian Split Squat', 'Leg Extension', 'Leg Curl', 'Hip Thrust', 'Calf Raise',
    'Smith Machine Squat', 'Box Squat', 'Walking Lunge', 'Reverse Lunge', 'Step-up', 'Seated Leg Curl',
    'Stiff-Leg Deadlift', 'Glute-Ham Raise', 'Glute Bridge', 'Single-Leg Glute Bridge', 'Cable Kickback',
    'Hip Abduction Machine', 'Hip Adduction Machine', 'Seated Calf Raise', 'Leg Press Calf Raise', 'Wall Sit'],
  Core: ['Plank', 'Crunch', 'Hanging Leg Raise', 'Cable Crunch', 'Russian Twist', 'Ab Wheel Rollout',
    'Side Plank', 'Lying Leg Raise', 'Bicycle Crunch', 'Reverse Crunch', 'Decline Crunch', 'Sit-up', 'Oblique Crunch',
    'Ab Crunch Machine', 'Dead Bug', 'Mountain Climber', 'Flutter Kicks', 'Pallof Press', 'Cable Woodchop',
    'Hollow Body Hold', 'L-Sit'],
  'Full body': ['Clean and Press', 'Kettlebell Swing', 'Burpee', "Farmer's Walk",
    'Power Clean', 'Hang Clean', 'Kettlebell Thruster', 'Turkish Get-up', 'Box Jump', 'Sled Push', 'Battle Ropes',
    'Suitcase Carry', 'Overhead Carry'],
};
const MUSCLES = Object.keys(DEFAULT_EXERCISES);

// Extra fields an activity can have (on top of duration + intensity + notes)
const FIELD_DEFS = {
  distance: { label: 'Distance (km)', type: 'number' },
  distanceM: { label: 'Distance (m)', type: 'number' },
  steps: { label: 'Steps', type: 'number', placeholder: 'Blank = estimate' },
  laps: { label: 'Laps', type: 'number' },
  stroke: { label: 'Stroke', type: 'select', options: ['Freestyle', 'Breaststroke', 'Backstroke', 'Butterfly', 'Mixed'] },
  games: { label: 'Games played', type: 'number' },
  format: { label: 'Format', type: 'select', options: ['Singles', 'Doubles'] },
  rounds: { label: 'Rounds', type: 'number' },
  elevation: { label: 'Elevation gain (m)', type: 'number' },
  style: { label: 'Style', type: 'text', placeholder: 'e.g. Hatha, stretching', wide: true },
  label: { label: 'What did you do?', type: 'text', placeholder: 'e.g. Dance class', wide: true },
};

// met = calories burn rate for [Easy, Moderate, Hard]
const ACTIVITY_TYPES = {
  walking: { name: 'Walking', icon: '🚶', met: [2.8, 3.5, 5.0], stepsPerKm: 1300, pace: true, fields: ['distance', 'steps'] },
  running: { name: 'Running', icon: '🏃', met: [7.0, 9.8, 11.5], stepsPerKm: 1000, pace: true, fields: ['distance', 'steps'] },
  cycling: { name: 'Cycling', icon: '🚴', met: [4.0, 6.8, 10.0], fields: ['distance'] },
  swimming: { name: 'Swimming', icon: '🏊', met: [5.0, 7.0, 9.8], fields: ['laps', 'distanceM', 'stroke'] },
  badminton: { name: 'Badminton', icon: '🏸', met: [4.5, 5.5, 7.0], fields: ['games', 'format'] },
  tennis: { name: 'Tennis', icon: '🎾', met: [5.0, 7.3, 8.0], fields: ['games', 'format'] },
  squash: { name: 'Squash', icon: '🥎', met: [7.3, 9.0, 12.0], fields: ['games'] },
  tabletennis: { name: 'Table tennis', icon: '🏓', met: [3.0, 4.0, 5.0], fields: ['games', 'format'] },
  football: { name: 'Football', icon: '⚽', met: [6.0, 7.0, 10.0], fields: [] },
  cricket: { name: 'Cricket', icon: '🏏', met: [4.0, 4.8, 6.0], fields: [] },
  basketball: { name: 'Basketball', icon: '🏀', met: [4.5, 6.5, 8.0], fields: [] },
  yoga: { name: 'Yoga / Stretching', icon: '🧘', met: [2.0, 2.5, 4.0], fields: ['style'] },
  hiit: { name: 'HIIT', icon: '🔥', met: [6.0, 8.0, 10.0], fields: ['rounds'] },
  skipping: { name: 'Skipping rope', icon: '🪢', met: [8.8, 11.0, 12.3], fields: ['rounds'] },
  hiking: { name: 'Hiking', icon: '🥾', met: [5.3, 6.0, 7.8], stepsPerKm: 1400, pace: true, fields: ['distance', 'elevation', 'steps'] },
  other: { name: 'Other', icon: '⭐', met: [3.0, 4.5, 6.0], fields: ['label'] },
};
const INTENSITIES = ['Easy', 'Moderate', 'Hard'];
const STRENGTH_MET = 5.0;

// Plates available in a normal gym, with standard colours
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const PLATE_STYLE = {
  25: ['#e5383b', 100], 20: ['#2f6fed', 94], 15: ['#f2c014', 82], 10: ['#2fb344', 70],
  5: ['#f1f3f7', 54], 2.5: ['#3a3f4b', 44], 1.25: ['#9aa1ad', 36],
};
const BARS = [20, 15, 10, 0];

/* ---------------------------- Helpers ---------------------------- */

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const todayStr = () => ymd(new Date());
const fmtDate = (s, opts) => parseYmd(s).toLocaleDateString(undefined, opts);
const shortDate = s => fmtDate(s, { day: 'numeric', month: 'short' });
const weekStart = s => { const d = parseYmd(s); return addDays(s, -((d.getDay() + 6) % 7)); };

const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
const fmtNum = n => Math.round(n).toLocaleString();
const fmtKg = n => String(Math.round((n || 0) * 100) / 100);
// How a set is measured: reps (default), seconds held, or metres carried. The number lives in set.reps.
const UNITS = {
  reps: { label: 'Reps', name: 'Reps', inc: 1, min: 8, max: 12 },
  sec: { label: 'Secs', name: 'Seconds (holds, e.g. plank)', inc: 5, min: 30, max: 60 },
  m: { label: 'Metres', name: 'Metres (carries, sled)', inc: 5, min: 20, max: 40 },
};
const DEFAULT_UNITS = {
  plank: 'sec', 'side-plank': 'sec', 'hollow-body-hold': 'sec', 'l-sit': 'sec', 'wall-sit': 'sec', 'dead-hang': 'sec', 'battle-ropes': 'sec',
  'farmer-s-walk': 'm', 'suitcase-carry': 'm', 'overhead-carry': 'm', 'sled-push': 'm',
};
const exUnit = e => (e && UNITS[e.unit] ? e.unit : DEFAULT_UNITS[e && e.id]) || 'reps';
// 45 → "45 s", 90 → "1:30"; 40 → "40 m"; 10 → "10 reps"
function fmtAmount(n, unit) {
  if (unit === 'sec') return n >= 60 ? `${Math.floor(n / 60)}:${pad(n % 60)}` : `${n} s`;
  if (unit === 'm') return `${n} m`;
  return `${n} reps`;
}
const fmtSet = (s, unit = 'reps') => unit === 'reps'
  ? (s.kg ? `${fmtKg(s.kg)}×${s.reps}` : `${s.reps} reps`)
  : (s.kg ? `${fmtKg(s.kg)} kg × ${fmtAmount(s.reps, unit)}` : fmtAmount(s.reps, unit));
const unitOf = exId => exUnit(exById(exId));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtPace(minutes, km) {
  const secs = Math.round(minutes * 60 / km);
  return `${Math.floor(secs / 60)}:${pad(secs % 60)} /km`;
}

/* ----------------------------- State ----------------------------- */

function defaultExercises() {
  return MUSCLES.flatMap(muscle => DEFAULT_EXERCISES[muscle].map(name => ({ id: slug(name), name, muscle })));
}

function defaultState() {
  return { version: 1, settings: { bodyWeight: 70, restSeconds: 90 }, exercises: defaultExercises(), templates: [], days: {} };
}

function normalizeState(s) {
  if (!s || typeof s !== 'object' || !s.days || typeof s.days !== 'object') throw new Error('Invalid data');
  const base = defaultState();
  const exercises = Array.isArray(s.exercises) ? s.exercises : [];
  for (const e of base.exercises) if (!exercises.some(x => x.id === e.id)) exercises.push(e);
  return {
    version: 1,
    settings: { ...base.settings, ...(s.settings || {}) },
    exercises,
    templates: Array.isArray(s.templates) ? s.templates : [],
    days: s.days,
  };
}

function loadState() {
  const raw = localStorage.getItem(STORE_KEY);
  if (!raw) return defaultState();
  try {
    return normalizeState(JSON.parse(raw));
  } catch (e) {
    // Never silently throw away data: keep the broken copy aside.
    localStorage.setItem(`${STORE_KEY}-broken-${Date.now()}`, raw);
    return defaultState();
  }
}

// Usage stats (analytics.js); does nothing if it isn't loaded
function track(event, props) {
  if (typeof Analytics !== 'undefined') Analytics.track(event, props);
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('Could not save your data'); }
  if (typeof Cloud !== 'undefined') Cloud.changed();
}

let state = loadState();
const ui = { activeEi: null, tab: 'today', date: todayStr(), calMonth: todayStr().slice(0, 7), progressEx: null, progressCardio: null, heatDays: 7 };

const getDay = date => state.days[date] || null;
function ensureDay(date) {
  if (!state.days[date]) state.days[date] = { workout: null, activities: [], steps: null };
  return state.days[date];
}
function pruneDay(date) {
  const d = state.days[date];
  if (d && !d.workout && !d.activities.length && d.steps == null) delete state.days[date];
}

const sortedDates = () => Object.keys(state.days).sort();
const exById = id => state.exercises.find(e => e.id === id) || { id, name: 'Unknown exercise', muscle: '' };
// Logged sets that count for records, volume and suggestions (warm-ups don't)
const filledSets = sets => sets.filter(s => s.reps > 0 && s.type !== 'warmup');
// Drop sets hang off the set before them (shown as i, ii, iii) and don't count as sets of their own
const isDrop = s => s.type === 'drop';
const countedSets = sets => filledSets(sets).filter(s => !isDrop(s));
// "60×8 → 40×10, 60×8": drop sets join the set they follow
const fmtSets = (sets, unit) => sets.map((x, i) => (i ? (isDrop(x) ? ' → ' : ', ') : '') + fmtSet(x, unit)).join('');
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
function dropLabels(sets) {
  let n = 0;
  return sets.map(s => isDrop(s) ? ROMAN[Math.min(n++, ROMAN.length - 1)] : (n = 0, ''));
}
// Tapping the set number cycles through these (drop sets are added with the Drop set button)
const SET_TYPES = [undefined, 'warmup', 'failure'];
const SET_TYPE_INFO = {
  warmup: ['W', 'Warm-up set (not counted in records)'], drop: ['D', 'Drop set'], failure: ['F', 'Set to failure'],
};
// Position of each set among the working sets, or -1 for warm-ups and drop sets
function workingIndexes(sets) {
  let n = 0;
  return sets.map(s => s.type === 'warmup' || isDrop(s) ? -1 : n++);
}
function fmtElapsed(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
const activityType = a => ACTIVITY_TYPES[a.type] || ACTIVITY_TYPES.other;
const activityName = a => (a.type === 'other' && a.label) ? a.label : activityType(a).name;

// An active day = a workout, any activity / sport, or 7,500+ steps (used for streaks, goals and leaderboards)
const ACTIVE_STEPS = 7500;
function isActiveDay(date) {
  const d = getDay(date);
  return !!d && ((d.workout && d.workout.exercises.length > 0) || d.activities.length > 0 || d.steps >= ACTIVE_STEPS);
}

/* --------------------------- Calculations --------------------------- */

function lastSession(exId, beforeDate) {
  const dates = sortedDates();
  for (let i = dates.length - 1; i >= 0; i--) {
    if (dates[i] >= beforeDate) continue;
    const w = state.days[dates[i]].workout;
    const ex = w && w.exercises.find(e => e.exId === exId && filledSets(e.sets).length);
    if (ex) {
      const all = filledSets(ex.sets), work = all.filter(s => !isDrop(s));
      return { date: dates[i], sets: work.length ? work : all, all };
    }
  }
  return null;
}

function bestWeightBefore(exId, beforeDate) {
  let best = null;
  for (const d of sortedDates()) {
    if (d >= beforeDate) break;
    const w = state.days[d].workout;
    if (!w) continue;
    for (const ex of w.exercises) {
      if (ex.exId !== exId) continue;
      for (const s of filledSets(ex.sets)) best = Math.max(best ?? 0, s.kg || 0);
    }
  }
  return best;
}

// Index of the set that beats your previous best weight (or -1)
function prSetIndex(ex, date) {
  if (unitOf(ex.exId) === 'sec' && !ex.sets.some(s => s.kg > 0)) return longestHoldIndex(ex, date);
  const prev = bestWeightBefore(ex.exId, date);
  if (prev === null) return -1;
  let idx = -1, max = prev;
  ex.sets.forEach((s, i) => { if (s.reps > 0 && s.type !== 'warmup' && (s.kg || 0) > max) { max = s.kg; idx = i; } });
  return idx;
}

// Bodyweight holds (plank): a record is your longest hold
function longestHoldIndex(ex, date) {
  let prev = null;
  for (const d of sortedDates()) {
    if (d >= date) break;
    const w = state.days[d].workout;
    for (const e of (w ? w.exercises : [])) if (e.exId === ex.exId) for (const s of filledSets(e.sets)) prev = Math.max(prev ?? 0, s.reps);
  }
  if (prev === null) return -1;
  let idx = -1, max = prev;
  ex.sets.forEach((s, i) => { if (s.reps > max && s.type !== 'warmup') { max = s.reps; idx = i; } });
  return idx;
}

// Per-exercise settings used by suggestions and the plate calculator
const exPrefs = e => {
  const u = UNITS[exUnit(e)];
  return { repMin: e.repMin ?? u.min, repMax: e.repMax ?? u.max, step: e.step ?? 2.5, bar: e.bar ?? 20 };
};

// "Double progression": hit the top of the rep range on every set -> add weight, otherwise add a rep
function suggestion(exId, date) {
  const last = lastSession(exId, date);
  if (!last) return null;
  const e = exById(exId), p = exPrefs(e), unit = exUnit(e), inc = UNITS[unit].inc;
  const more = { reps: 'one more rep', sec: `${inc} seconds longer`, m: `${inc} m further` }[unit];
  const top = Math.max(...last.sets.map(s => s.kg || 0));
  const plusOne = last.sets.map(s => Math.min(p.repMax, s.reps + inc));
  if (!top) {
    return { kg: null, reps: last.sets.map(s => s.reps + inc),
      text: unit === 'reps' ? 'Aim for one more rep on each set than last time' : `Aim to go ${more} on each set than last time` };
  }
  if (last.sets.filter(s => (s.kg || 0) === top).every(s => s.reps >= p.repMax)) {
    const kg = top + p.step;
    return { kg, reps: last.sets.map(() => p.repMin), up: true,
      text: `You hit ${fmtAmount(p.repMax, unit)} on every set. Go up to ${fmtKg(kg)} kg × ${fmtAmount(p.repMin, unit)}` };
  }
  return { kg: top, reps: plusOne, text: `Stay at ${fmtKg(top)} kg and ${unit === 'reps' ? 'beat last time by one rep' : `go ${more} than last time`}` };
}

// The grey hint shown in an empty box (and used when you tick ✓ without typing)
function setHint(sug, si) {
  if (!sug) return null;
  return { kg: sug.kg, reps: sug.reps[Math.min(si, sug.reps.length - 1)] };
}

// What a set will be if you just tap ✓: kg from the set before (today's choice), else the suggestion;
// reps from the suggestion, else the set before
function setDefaults(ex, si, date) {
  const s = ex.sets[si];
  const work = workingIndexes(ex.sets)[si];
  const hint = work >= 0 ? setHint(suggestion(ex.exId, date), work) : null;
  const kind = x => x.type === 'warmup' ? 'warmup' : isDrop(x) ? 'drop' : 'work';
  // A drop set follows on from the set just before it; other sets copy the last set of their kind
  const same = isDrop(s) ? x => kind(x) !== 'warmup' : x => kind(x) === kind(s);
  const prev = ex.sets.slice(0, si).reverse().find(x => same(x) && (x.kg != null || x.reps != null));
  const pick = (...v) => v.find(x => x != null && x !== '') ?? null;
  if (isDrop(s)) {
    // About 20% lighter, rounded to the exercise's weight step
    const step = exPrefs(exById(ex.exId)).step;
    let kg = prev && prev.kg ? Math.round(prev.kg * 0.8 / step) * step : null;
    if (kg != null && kg >= prev.kg) kg = prev.kg - step;
    return { kg: kg > 0 ? Math.round(kg * 100) / 100 : null, reps: prev ? prev.reps : null };
  }
  return {
    kg: pick(prev && prev.kg, hint && hint.kg),
    reps: pick(hint && hint.reps, prev && prev.reps),
  };
}

// The set you're on: the first open set in the exercise you last ticked, then the ones after it
function activeSet(w) {
  if (!w || w.finishedAt || !w.exercises.length) return null;
  const n = w.exercises.length;
  const start = ui.activeEi != null && ui.activeEi < n ? ui.activeEi : 0;
  for (let k = 0; k < n; k++) {
    const ei = (start + k) % n, si = w.exercises[ei].sets.findIndex(x => !x.done);
    if (si >= 0) return { ei, si };
  }
  return null;
}

function platesPerSide(total, bar) {
  let side = (total - bar) / 2;
  if (side < 0) return null;
  const plates = [];
  for (const p of PLATES) while (side >= p - 1e-9) { plates.push(p); side -= p; }
  return { plates, leftover: Math.round(side * 200) / 100 };
}

function warmupSets(work, bar) {
  const list = bar > 0 && work > bar ? [{ kg: bar, reps: 10 }] : [];
  for (const [pct, reps] of [[0.4, 8], [0.6, 5], [0.8, 3]]) {
    const kg = Math.round(work * pct / 2.5) * 2.5;
    const prev = list.length ? list[list.length - 1].kg : 0;
    if (kg > prev && kg > bar && kg < work) list.push({ kg, reps });
  }
  return list;
}

function makeSets(exId, date) {
  const last = lastSession(exId, date);
  return Array.from({ length: last ? last.sets.length : 3 }, () => ({ kg: null, reps: null, done: false }));
}

function workoutVolume(w) {
  let volume = 0, sets = 0;
  for (const ex of w.exercises) {
    const byReps = unitOf(ex.exId) === 'reps';
    for (const s of filledSets(ex.sets)) { if (byReps) volume += (s.kg || 0) * s.reps; if (!isDrop(s)) sets++; }
  }
  return { volume, sets };
}

// Calories = MET × body weight (kg) × hours
const kcalFor = (met, minutes) => Math.round(met * state.settings.bodyWeight * minutes / 60);

function activityCalories(a) {
  const i = INTENSITIES.indexOf(a.intensity);
  return kcalFor(activityType(a).met[i < 0 ? 1 : i], a.duration || 0);
}

const MAX_CLOCK_MS = 6 * 3600 * 1000;
const MIN_PER_SET = 3; // rough time per set incl. rest, when no duration was logged
const isLive = (w, date) => !w.finishedAt && w.startedAt && date === todayStr() && Date.now() - w.startedAt < MAX_CLOCK_MS;

// How long a workout took: logged duration, the live clock, or an estimate from the number of sets
function workoutMinutes(w, date) {
  if (w.duration) return { min: w.duration, est: false };
  if (isLive(w, date)) return { min: (Date.now() - w.startedAt) / 60000, est: false, live: true };
  return { min: workoutVolume(w).sets * MIN_PER_SET, est: true };
}

const workoutCalories = (w, date) => kcalFor(STRENGTH_MET, workoutMinutes(w, date).min);

function activitySteps(a) {
  if (a.steps > 0) return { steps: a.steps, est: false };
  const t = activityType(a);
  if (t.stepsPerKm && a.distance > 0) return { steps: Math.round(a.distance * t.stepsPerKm), est: true };
  return { steps: 0, est: false };
}

function dayStats(date) {
  const r = { volume: 0, sets: 0, minutes: 0, calories: 0, steps: 0, stepsEst: false, activitySteps: 0, distance: 0 };
  const d = getDay(date);
  if (!d) return r;
  if (d.workout) {
    Object.assign(r, workoutVolume(d.workout));
    if (r.sets || d.workout.duration) {
      const m = workoutMinutes(d.workout, date).min;
      r.minutes += Math.round(m);
      r.calories += kcalFor(STRENGTH_MET, m);
    }
  }
  let est = false;
  for (const a of d.activities) {
    r.minutes += a.duration || 0;
    r.calories += activityCalories(a);
    r.distance += a.distance || 0;
    const s = activitySteps(a);
    r.activitySteps += s.steps;
    est = est || s.est;
  }
  if (d.steps > 0) r.steps = d.steps;
  else { r.steps = r.activitySteps; r.stepsEst = est; }
  return r;
}

function exerciseHistory() {
  const map = new Map();
  for (const d of sortedDates()) {
    const w = state.days[d].workout;
    if (!w) continue;
    for (const ex of w.exercises) {
      const sets = filledSets(ex.sets);
      if (!sets.length) continue;
      if (!map.has(ex.exId)) map.set(ex.exId, []);
      map.get(ex.exId).push({ date: d, sets });
    }
  }
  return map;
}

function bestSet(sessions) {
  let best = null;
  for (const s of sessions) for (const x of s.sets) {
    const kg = x.kg || 0, bkg = best ? best.kg || 0 : -1;
    if (kg > bkg || (kg === bkg && x.reps > best.reps)) best = { ...x, date: s.date };
  }
  return best;
}

function currentStreak() {
  let d = todayStr();
  if (!isActiveDay(d)) d = addDays(d, -1);
  let n = 0;
  while (isActiveDay(d)) { n++; d = addDays(d, -1); }
  return n;
}

/* ------------------------------ Charts ------------------------------ */

function lineChart(points, unit) {
  if (points.length < 2) return `<p class="muted small">Log it at least twice to see a chart.</p>`;
  const W = 320, H = 170, L = 38, R = 12, T = 22, B = 24;
  const ys = points.map(p => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (lo === hi) { lo -= 1; hi += 1; }
  const padY = (hi - lo) * 0.15;
  lo = Math.max(0, lo - padY); hi += padY;
  const x = i => L + i * (W - L - R) / (points.length - 1);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const r1 = v => Math.round(v * 10) / 10;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Progress chart">
    <text x="${L - 6}" y="10" text-anchor="end">${esc(unit)}</text>
    ${[lo, (lo + hi) / 2, hi].map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>
      <text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${r1(v)}</text>`).join('')}
    <path class="line" d="${points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join('')}"/>
    ${points.map((p, i) => `<circle class="pt" cx="${x(i)}" cy="${y(p.y)}" r="3.5"><title>${esc(p.label)}: ${r1(p.y)} ${esc(unit)}</title></circle>`).join('')}
    <text x="${L}" y="${H - 6}">${esc(points[0].label)}</text>
    <text x="${W - R}" y="${H - 6}" text-anchor="end">${esc(points[points.length - 1].label)}</text>
  </svg>`;
}

function barChart(points, maxY) {
  const W = 320, H = 150, L = 4, R = 4, T = 16, B = 22;
  const bw = (W - L - R) / points.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly chart">
    <line class="grid" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
    ${points.map((p, i) => {
      const h = maxY ? p.y / maxY * (H - T - B) : 0;
      const cx = L + i * bw + bw / 2;
      return `<rect class="bar${p.current ? ' current' : ''}" x="${cx - bw * 0.32}" y="${H - B - h}" width="${bw * 0.64}" height="${h}" rx="4"/>
        ${p.y ? `<text class="val" x="${cx}" y="${H - B - h - 4}" text-anchor="middle">${p.y}</text>` : ''}
        <text x="${cx}" y="${H - 6}" text-anchor="middle">${esc(p.label)}</text>`;
    }).join('')}
  </svg>`;
}

/* ------------------------------ Views ------------------------------ */

const app = document.getElementById('app');
const tile = (value, label) => `<div class="stat"><strong>${value}</strong><span>${label}</span></div>`;

// Theme (auto / dark / light) and accent colour, chosen in Settings → Look
const ACCENTS = [['volt', '#c6f432', 'Lime', '#0b0b0c'], ['orange', '#ff7a1a', 'Orange', '#160800'], ['blue', '#3d8bff', 'Blue', '#fff'],
  ['pink', '#ff4f8b', 'Pink', '#fff'], ['purple', '#9b6bff', 'Purple', '#fff']];
function applyLook() {
  const r = document.documentElement, s = state.settings;
  const forced = s.theme === 'dark' || s.theme === 'light';
  if (forced) r.dataset.theme = s.theme; else delete r.dataset.theme;
  if (s.accent && s.accent !== 'volt' && ACCENTS.some(a => a[0] === s.accent)) r.dataset.accent = s.accent; else delete r.dataset.accent;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
    m.setAttribute('content', forced ? (s.theme === 'dark' ? '#0b0b0c' : '#f2f2f5') : (m.media.includes('dark') ? '#0b0b0c' : '#f2f2f5'));
  });
}

function renderLook() {
  const theme = state.settings.theme || 'auto', accent = state.settings.accent || 'volt';
  return `<section class="card">
      <h2>Look</h2>
      <div class="set-label">Theme</div>
      <div class="seg">${[['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light']].map(([k, l]) =>
        `<button class="${theme === k ? 'active' : ''}" data-action="set-theme" data-theme="${k}">${l}</button>`).join('')}</div>
      <div class="set-label">Accent colour</div>
      <div class="swatches">${ACCENTS.map(([k, c, n, t]) =>
        `<button class="swatch${accent === k ? ' active' : ''}" style="background:${c};color:${t}" data-action="set-accent" data-accent="${k}" aria-label="${n}" title="${n}">${icon('check')}</button>`).join('')}</div>
    </section>`;
}

function render() {
  applyLook();
  const setup = typeof Welcome !== 'undefined' && Welcome.active();
  document.body.classList.toggle('onboarding', setup);
  if (setup) { app.innerHTML = Welcome.render(); return; }
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  const views = { today: renderToday, history: renderHistory, progress: renderProgress, more: renderSettings,
    teams: () => (typeof Teams !== 'undefined' ? Teams.renderTab() : '') };
  app.innerHTML = (views[ui.tab] || renderToday)();
  updateWakeLock();
  if (typeof Teams !== 'undefined') Teams.afterRender();
}

// Keep the screen on while a workout is running (Settings → Keep screen on)
let wakeLock = null, wakeBusy = false;
async function updateWakeLock() {
  if (!('wakeLock' in navigator) || wakeBusy) return;
  const w = getDay(todayStr()) && getDay(todayStr()).workout;
  const want = state.settings.keepAwake !== false && document.visibilityState === 'visible' && !!w && isLive(w, todayStr());
  wakeBusy = true;
  try {
    if (want && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      await wakeLock.release(); wakeLock = null;
    }
  } catch (e) { /* not allowed right now (e.g. low battery) */ }
  wakeBusy = false;
}
document.addEventListener('visibilitychange', () => updateWakeLock());

/* ---------- Log (one day) ---------- */

function renderToday() {
  const date = ui.date, day = getDay(date), today = todayStr();
  let title = fmtDate(date, { weekday: 'long' });
  if (date === today) title = 'Today';
  else if (date === addDays(today, -1)) title = 'Yesterday';
  return `
    <header class="date-bar">
      <button class="icon-btn" data-action="prev-day" aria-label="Previous day">${icon('chevron-left')}</button>
      <div class="date-center">
        <h1>${title}</h1>
        <div class="muted small">${fmtDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}${
          date !== today ? ` · <a href="#" data-action="go-today">Back to today</a>` : ''}</div>
      </div>
      <button class="icon-btn" data-action="next-day" aria-label="Next day">${icon('chevron-right')}</button>
    </header>
    ${(() => { const top = renderGoal(date) + renderSummary(date);
      return `<section class="card today-card"${/class="goal"|class="day-stats" id="day-summary">/.test(top) ? '' : ' hidden'}>${top}</section>`; })()}
    ${renderWorkout(date, day)}
    ${renderActivities(day)}
    ${renderSteps(date, day)}`;
}

function renderSummary(date) {
  const s = dayStats(date);
  const cell = (v, l) => `<div><strong>${v}</strong><span>${l}</span></div>`;
  const empty = !s.volume && !s.sets && !s.minutes && !s.steps;
  return `<div class="day-stats" id="day-summary"${empty ? ' hidden' : ''}>
    ${cell(fmtNum(s.volume), 'kg lifted')}
    ${cell(s.sets, 'sets')}
    ${cell(s.minutes, 'active min')}
    ${cell(fmtNum(s.calories), 'kcal')}
    ${cell(fmtNum(s.steps), s.stepsEst ? 'steps (est.)' : 'steps')}
  </div>`;
}

function updateSummary() {
  const el = document.getElementById('day-summary');
  if (el) el.outerHTML = renderSummary(ui.date);
  const goal = document.getElementById('goal');
  if (goal) goal.outerHTML = renderGoal(ui.date);
  const card = document.querySelector('.today-card');
  if (card) card.hidden = !card.querySelector('.goal, .day-stats:not([hidden])');
}

// Weekly goal: "3 of 4 active days this week" with a ring and Mon–Sun dots
function renderGoal(date) {
  const goal = state.settings.weeklyGoal;
  if (!goal) return '';
  const today = todayStr(), start = weekStart(date), thisWeek = start === weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const done = days.filter(isActiveDay).length, left = goal - done;
  const C = 2 * Math.PI * 24, pct = Math.min(1, done / goal);
  const msg = left <= 0 ? 'Goal reached. Nice work!'
    : thisWeek ? `${left} more active day${left > 1 ? 's' : ''} to hit your goal` : `${done} of ${goal} active days`;
  return `<div class="goal" id="goal">
    <svg class="ring" viewBox="0 0 60 60" aria-hidden="true">
      <circle cx="30" cy="30" r="24" class="ring-bg"/>
      <circle cx="30" cy="30" r="24" class="ring-fg${left <= 0 ? ' full' : ''}" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 30 30)"/>
      <text x="30" y="35" text-anchor="middle">${done}/${goal}</text>
    </svg>
    <div class="goal-body">
      <strong>${thisWeek ? 'This week' : `Week of ${shortDate(start)}`}</strong>
      <div class="muted small">${msg}</div>
      <div class="week-dots">${days.map((d, i) => `<span class="wd${isActiveDay(d) ? ' on' : ''}${d === today ? ' today' : ''}">${'MTWTFSS'[i]}</span>`).join('')}</div>
    </div>
  </div>`;
}

function renderWorkout(date, day) {
  const w = day && day.workout;
  if (!w) {
    return `<section class="card">
      <div class="workout-empty">
        <span class="big-ic">${icon('dumbbell')}</span>
        <div><h2>Weight training</h2>
          <p class="muted small">No workout logged ${date === todayStr() ? 'yet today' : 'on this day'}.</p></div>
      </div>
      <div class="btn-row stack">
        <button class="btn primary" data-action="start-workout">${icon('play')}Start workout</button>
        ${state.templates.length ? `<button class="btn" data-action="choose-template">${icon('clipboard-list')}Start a routine</button>` : ''}
        ${pastWorkouts(date).length ? `<button class="btn" data-action="choose-repeat">${icon('repeat')}Repeat a workout</button>` : ''}
      </div>
    </section>`;
  }
  return `<section class="card">
    <div class="workout-head">
      <span class="emoji">${icon('dumbbell')}</span>
      <input class="title-input" data-field="workout-name" value="${esc(w.name)}" placeholder="Workout name (e.g. Push day)">
    </div>
    ${renderWorkoutStatus(w, date)}
    ${(() => { const act = activeSet(w); return w.exercises.map((ex, ei) => renderExercise(ex, ei, date, w.exercises.length, act)).join(''); })()}
    <button class="btn${w.exercises.length ? '' : ' primary'}" data-action="add-exercise">${icon('plus')}Add exercise</button>
    <div class="grid-2">
      <label class="field"><span>Duration (min)</span>
        <input type="number" inputmode="numeric" min="0" data-field="workout-duration" value="${w.duration ?? ''}" placeholder="e.g. 60"></label>
    </div>
    <label class="field"><span>Notes</span>
      <textarea rows="2" data-field="workout-notes" placeholder="How did it feel?">${esc(w.notes)}</textarea></label>
    <div class="btn-row">
      ${w.exercises.length ? (w.finishedAt
        ? `<button class="btn primary" data-action="show-summary">${icon('share')}Share summary</button>`
        : `<button class="btn primary" data-action="finish-workout">${icon('circle-check')}Finish workout</button>`) : ''}
      ${w.exercises.length ? `<button class="btn" data-action="save-template">Save as routine</button>` : ''}
      ${w.exercises.length && date !== todayStr() ? `<button class="btn" data-action="repeat-today" data-date="${date}">${icon('repeat')}Do this again today</button>` : ''}
      <button class="btn danger-ghost" data-action="delete-workout">Delete workout</button>
    </div>
  </section>`;
}

function renderWorkoutStatus(w, date) {
  const m = workoutMinutes(w, date);
  const kcal = workoutCalories(w, date);
  const fire = m.min ? ` · ${icon('flame')}<span${m.live ? ' id="workout-kcal"' : ''}>~${kcal}</span> kcal${m.est ? ` <span class="muted small">(est. from ${workoutVolume(w).sets} sets)</span>` : ''}` : '';
  if (w.finishedAt) {
    return `<div class="workout-status">${icon('circle-check')}Finished${w.duration ? ` · ${w.duration} min` : ''}${fire} ·
      <a href="#" data-action="resume-workout">resume</a></div>`;
  }
  // Live clock only for a workout started today (and not left running for hours)
  if (isLive(w, date)) {
    return `<div class="workout-status">${icon('timer')}<span id="workout-clock" data-start="${w.startedAt}">${fmtElapsed(Date.now() - w.startedAt)}</span>${fire}</div>`;
  }
  return fire ? `<div class="workout-status">${fire.slice(3)}</div>` : '';
}

function renderExercise(ex, ei, date, count, act) {
  const info = exById(ex.exId);
  const prefs = exPrefs(info);
  const last = lastSession(ex.exId, date);
  const sug = suggestion(ex.exId, date);
  const pr = prSetIndex(ex, date);
  const wi = workingIndexes(ex.sets), dl = dropLabels(ex.sets);
  const step = prefs.step, unit = exUnit(info), U = UNITS[unit];
  const rows = ex.sets.map((s, si) => {
    const def = s.done ? {} : setDefaults(ex, si, date);
    const at = `data-ei="${ei}" data-si="${si}"`;
    const drop = isDrop(s);
    const label = si === pr ? icon('trophy') : drop ? dl[si] : s.type ? SET_TYPE_INFO[s.type][0] : wi[si] + 1;
    const active = act && act.ei === ei && act.si === si;
    const row = `<div class="set-row${drop ? ' drop' : ''}${s.done ? ' done' : ''}${active ? ' active' : ''}">
      <button class="set-no${s.type ? ` type-${s.type}` : ''}" data-action="cycle-set-type" ${at} aria-label="${drop ? 'Drop set: tap to make it a normal set' : 'Change set type'}">${label}</button>
      <input type="number" inputmode="decimal" step="any" min="0" data-field="set-kg" ${at} value="${s.kg ?? ''}" placeholder="${def.kg ? fmtKg(def.kg) : 'kg'}" aria-label="Weight in kg">
      <input type="number" inputmode="numeric" step="1" min="0" data-field="set-reps" ${at} value="${s.reps ?? ''}" placeholder="${def.reps ?? U.label.toLowerCase()}" aria-label="${U.label}">
      <button class="check" data-action="toggle-done" ${at} aria-label="Mark set done">${icon('check')}</button>
      <button class="icon-btn small" data-action="remove-set" ${at} aria-label="Remove set">${icon('x')}</button>
    </div>`;
    if (!active) return row;
    // Big − / + buttons for the set you're on, so you rarely need the keyboard
    const kg = s.kg ?? def.kg ?? 0, reps = s.reps ?? def.reps ?? 0;
    return row + `<div class="stepper-row">
      <div class="stepper">
        <button data-action="step" ${at} data-f="kg" data-d="-1" aria-label="${fmtKg(step)} kg less">${icon('minus')}</button>
        <span><strong>${fmtKg(kg)}</strong>kg</span>
        <button data-action="step" ${at} data-f="kg" data-d="1" aria-label="${fmtKg(step)} kg more">${icon('plus')}</button>
      </div>
      <div class="stepper">
        <button data-action="step" ${at} data-f="reps" data-d="-1" aria-label="${U.inc} less">${icon('minus')}</button>
        <span><strong>${reps}</strong>${unit === 'reps' ? 'reps' : unit === 'sec' ? 'secs' : 'metres'}</span>
        <button data-action="step" ${at} data-f="reps" data-d="1" aria-label="${U.inc} more">${icon('plus')}</button>
      </div>
    </div>${unit === 'sec' ? holdButton(ei, si, reps) : ''}`;
  }).join('');
  const canFill = sug && ex.sets.some((s, si) => !s.done && wi[si] >= 0 && (s.kg == null || s.reps == null));
  const canDrop = unit === 'reps' && ex.sets.length && ex.sets[ex.sets.length - 1].type !== 'warmup';
  return `<div class="exercise">
    <div class="ex-head">
      <div class="ex-main">
        <button class="thumb-btn" data-action="exercise-info" data-id="${esc(ex.exId)}" aria-label="How to do ${esc(info.name)}">${exThumb(info)}</button>
        <div>
          <button class="ex-name" data-action="exercise-info" data-id="${esc(ex.exId)}">${esc(info.name)} <span class="info-i">${icon('info')}</span></button>
          <div class="muted small">${last ? `Last time (${shortDate(last.date)}): ${fmtSets(last.all, unit)}` : 'First time logging this one'}</div>
          ${info.note ? `<div class="ex-note">${icon('sticky-note')}${esc(info.note)}</div>` : ''}
        </div>
      </div>
      <div class="ex-tools">
        <button class="icon-btn small" data-action="exercise-settings" data-id="${esc(ex.exId)}" aria-label="Exercise settings">${icon('sliders-horizontal')}</button>
        <button class="icon-btn small" data-action="remove-exercise" data-ei="${ei}" aria-label="Remove exercise">${icon('trash-2')}</button>
      </div>
    </div>
    ${sug ? `<div class="suggest${sug.up ? ' up' : ''}">
      <div><strong>${icon(sug.up ? 'trending-up' : 'lightbulb')}<span>${esc(sug.text)}</span></strong>
        <div class="muted small">Target ${unit === 'reps' ? `${prefs.repMin}–${prefs.repMax} reps` : `${fmtAmount(prefs.repMin, unit)} – ${fmtAmount(prefs.repMax, unit)}`} ·
          <a href="#" data-action="exercise-settings" data-id="${esc(ex.exId)}">change</a></div></div>
      ${canFill ? `<button class="btn small" data-action="use-suggestion" data-ei="${ei}">Fill</button>` : ''}
    </div>` : ''}
    <div class="set-row set-head"><span>Set</span><span>kg</span><span>${U.label}</span><span>Done</span><span></span></div>
    ${rows}
    <div class="ex-foot">
      <button class="btn ghost small" data-action="add-set" data-ei="${ei}">${icon('plus')}Add set</button>
      ${canDrop ? `<button class="btn ghost small" data-action="add-drop" data-ei="${ei}" title="Add a lighter set straight after the last one">${icon('corner-down-right')}Drop set</button>` : ''}
      ${unit === 'reps' ? `<button class="btn ghost small" data-action="open-plates" data-ei="${ei}" title="Plates & warm-up">${icon('calculator')}Plates</button>` : ''}
      ${count > 1 ? `<span class="move">
        <button class="icon-btn small" data-action="move-exercise" data-ei="${ei}" data-dir="-1" ${ei === 0 ? 'disabled' : ''} aria-label="Move up">${icon('arrow-up')}</button>
        <button class="icon-btn small" data-action="move-exercise" data-ei="${ei}" data-dir="1" ${ei === count - 1 ? 'disabled' : ''} aria-label="Move down">${icon('arrow-down')}</button>
      </span>` : ''}
    </div>
  </div>`;
}

/* ---------- Hold timer for timed exercises (plank etc.) ---------- */

const HOLD_READY = 5; // seconds to get into position
let hold = null;      // { ei, si, date, start, target, beeped }

function holdButton(ei, si, target) {
  if (hold && hold.date === ui.date && hold.ei === ei && hold.si === si) {
    return `<button class="btn primary hold-btn running" data-action="hold-stop">${icon('square')}Done · <span id="hold-clock">${holdText()}</span></button>`;
  }
  return `<button class="btn hold-btn" data-action="hold-start" data-ei="${ei}" data-si="${si}" data-target="${target}">${icon('timer')}Start ${target ? `${fmtAmount(target, 'sec')} ` : ''}hold</button>`;
}

function holdText() {
  const t = (Date.now() - hold.start) / 1000;
  if (t < 0) return `Get ready… ${Math.ceil(-t)}`;
  const n = Math.floor(t);
  return `${Math.floor(n / 60)}:${pad(n % 60)}${hold.target ? ` / ${fmtAmount(hold.target, 'sec')}` : ''}`;
}

function tickHold() {
  if (!hold) return;
  const el = document.getElementById('hold-clock');
  if (el) el.textContent = holdText();
  const t = (Date.now() - hold.start) / 1000;
  if (!hold.go && t >= 0) { hold.go = true; beep(); if (navigator.vibrate) navigator.vibrate(150); }
  if (!hold.beeped && hold.target && t >= hold.target) {
    hold.beeped = true; beep(); if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    const btn = el && el.closest('.hold-btn'); if (btn) btn.classList.add('reached');
  }
}
setInterval(tickHold, 250);

function activityDetails(a) {
  const t = activityType(a), parts = [];
  if (a.duration) parts.push(`${a.duration} min`);
  if (a.distance) {
    parts.push(`${fmtKg(a.distance)} km`);
    if (a.duration && t.pace) parts.push(fmtPace(a.duration, a.distance));
    if (a.duration && a.type === 'cycling') parts.push(`${(a.distance / (a.duration / 60)).toFixed(1)} km/h`);
  }
  if (a.distanceM) parts.push(`${a.distanceM} m`);
  if (a.laps) parts.push(`${a.laps} laps`);
  if (a.stroke) parts.push(a.stroke.toLowerCase());
  if (a.games) parts.push(`${a.games} games`);
  if (a.format) parts.push(a.format.toLowerCase());
  if (a.rounds) parts.push(`${a.rounds} rounds`);
  if (a.elevation) parts.push(`${a.elevation} m climb`);
  if (a.style) parts.push(a.style);
  const st = activitySteps(a);
  if (st.steps) parts.push(`${fmtNum(st.steps)} steps${st.est ? ' (est.)' : ''}`);
  if (a.intensity) parts.push(a.intensity.toLowerCase());
  return parts.join(' · ');
}

function renderActivities(day) {
  const acts = day ? day.activities : [];
  return `<section class="card">
    <h2>Activities & sports</h2>
    ${acts.length ? `<div class="list">${acts.map(a => `
      <button class="activity" data-action="edit-activity" data-id="${a.id}">
        <span class="act-icon">${activityType(a).icon}</span>
        <span class="act-body">
          <span class="act-name">${esc(activityName(a))}</span>
          <span class="muted small">${esc(activityDetails(a))}</span>
        </span>
        <span class="act-cal">~${activityCalories(a)} kcal</span>
      </button>`).join('')}</div>`
      : `<p class="muted">Walks, runs, badminton, swimming, yoga…</p>`}
    <div class="btn-row"><button class="btn primary" data-action="add-activity">${icon('plus')}Add activity</button></div>
  </section>`;
}

function renderSteps(date, day) {
  const est = dayStats(date).activitySteps;
  return `<section class="card">
    <h2>Steps</h2>
    <label class="field"><span>Total steps for the day — copy it from your phone's Health / Fit app</span>
      <input type="number" inputmode="numeric" min="0" data-field="day-steps" value="${day && day.steps != null ? day.steps : ''}"
        placeholder="${est ? `${fmtNum(est)} estimated from activities` : 'e.g. 8000'}"></label>
  </section>`;
}

/* ---------- History ---------- */

function renderHistory() {
  const [y, m] = ui.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m, 0).getDate();
  const today = todayStr();
  let cells = '<span></span>'.repeat(offset), activeDays = 0, workouts = 0;
  for (let i = 1; i <= daysInMonth; i++) {
    const ds = `${y}-${pad(m)}-${pad(i)}`, d = getDay(ds);
    const hasW = !!(d && d.workout && d.workout.exercises.length), hasA = !!(d && d.activities.length), active = isActiveDay(ds);
    if (active) activeDays++;
    if (hasW) workouts++;
    cells += `<button class="cal-day${ds === today ? ' today' : ''}${active ? ' active' : ''}" data-action="open-day" data-date="${ds}">
      <span>${i}</span><span class="dots">${hasW ? '<i class="dot dot-w"></i>' : ''}${hasA ? '<i class="dot dot-a"></i>' : ''}</span></button>`;
  }
  const monthShort = first.toLocaleDateString(undefined, { month: 'short' });
  const recent = sortedDates().filter(isActiveDay).reverse().slice(0, 20);

  return `<header class="page-head"><h1>History</h1></header>
    <section class="stats">
      ${tile(currentStreak(), 'day streak')}
      ${tile(activeDays, `active days in ${monthShort}`)}
      ${tile(workouts, `workouts in ${monthShort}`)}
    </section>
    <section class="card">
      <div class="cal-head">
        <button class="icon-btn" data-action="cal-move" data-delta="-1" aria-label="Previous month">${icon('chevron-left')}</button>
        <h2>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button class="icon-btn" data-action="cal-move" data-delta="1" aria-label="Next month">${icon('chevron-right')}</button>
      </div>
      <div class="cal-grid">
        ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="cal-dow">${d}</span>`).join('')}
        ${cells}
      </div>
      <div class="legend"><span><i class="dot dot-w"></i>Weights</span><span><i class="dot dot-a"></i>Activity / sport</span></div>
    </section>
    <section class="card">
      <h2>Recent</h2>
      ${recent.length ? `<div class="list">${recent.map(renderRecentDay).join('')}</div>`
        : `<p class="muted">Nothing logged yet. Your workouts will show up here.</p>
          <p class="muted small">Used another app before? <a href="#" data-action="import-open">Import your history</a></p>`}
    </section>`;
}

function renderRecentDay(date) {
  const d = getDay(date), w = d.workout;
  const lines = [];
  if (w && w.exercises.length) {
    lines.push(`<div>${icon('dumbbell')}<span><strong>${esc(w.name || 'Workout')}</strong> · ${fmtNum(workoutVolume(w).volume)} kg · ~${workoutCalories(w, date)} kcal</span></div>
      <div class="muted small">${esc(w.exercises.map(e => exById(e.exId).name).join(', '))}</div>`);
  }
  for (const a of d.activities) lines.push(`<div>${activityType(a).icon} ${esc(activityName(a))} · ${a.duration || 0} min</div>`);
  return `<button class="recent-item" data-action="open-day" data-date="${date}">
    <span class="recent-date"><strong>${parseYmd(date).getDate()}</strong><span>${fmtDate(date, { month: 'short' })}</span></span>
    <span class="recent-body">${lines.join('')}</span>
  </button>`;
}

/* ---------- Progress ---------- */

function renderProgress() {
  return `<header class="page-head"><h1>Progress</h1></header>
    ${renderWeekly()}
    ${renderMuscleHeat()}
    ${renderExerciseProgress()}
    ${renderCardioProgress()}
    ${renderBests()}`;
}

const MUSCLE_LABELS = {
  chest: 'Chest', shoulders: 'Shoulders', lats: 'Lats', 'middle back': 'Upper back', 'lower back': 'Lower back',
  traps: 'Traps', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', quadriceps: 'Quads',
  hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', abdominals: 'Abs', adductors: 'Inner thighs',
  abductors: 'Outer hips', neck: 'Neck',
};
// Muscles worth a warning when they get no sets at all
const KEY_MUSCLES = ['chest', 'shoulders', 'lats', 'middle back', 'biceps', 'triceps', 'quadriceps', 'hamstrings', 'glutes', 'abdominals'];

// Sets per muscle over the last `days` days: main muscles count 1 per set, secondary muscles ½
function muscleSets(days) {
  const sets = {};
  for (let i = 0; i < days; i++) {
    const d = getDay(addDays(todayStr(), -i));
    if (!d || !d.workout) continue;
    for (const ex of d.workout.exercises) {
      const n = countedSets(ex.sets).length;
      if (!n) continue;
      const m = exMuscles(exById(ex.exId));
      for (const x of m.primary) sets[x] = (sets[x] || 0) + n;
      for (const x of m.secondary) sets[x] = (sets[x] || 0) + n / 2;
    }
  }
  return sets;
}

function renderMuscleHeat() {
  const days = ui.heatDays, k = days / 7;
  const sets = muscleSets(days);
  const areaSets = {};
  for (const [m, n] of Object.entries(sets)) for (const a of MUSCLE_TO_MAP[m] || []) areaSets[a] = (areaSets[a] || 0) + n;
  const level = n => !n ? '' : n >= 10 * k ? 'h3' : n >= 4 * k ? 'h2' : 'h1';
  const rows = Object.entries(sets).filter(([m]) => MUSCLE_LABELS[m]).sort((a, b) => b[1] - a[1]);
  const max = rows.length ? rows[0][1] : 1;
  const missing = KEY_MUSCLES.filter(m => !sets[m]);
  const fmt = n => Number.isInteger(n) ? n : n.toFixed(1);
  return `<section class="card">
    <h2>Muscles trained</h2>
    <div class="chips">${[7, 30].map(d => `<button class="chip${d === days ? ' active' : ''}" data-action="heat-days" data-days="${d}">Last ${d} days</button>`).join('')}</div>
    ${bodyMap(a => level(areaSets[a]))}
    <div class="legend"><span><i class="dot heat-1"></i>A little</span><span><i class="dot heat-2"></i>Some</span><span><i class="dot heat-3"></i>A lot</span></div>
    ${rows.length ? `<h3>Sets per muscle</h3>
      <ul class="muscle-bars">${rows.map(([m, n]) => `<li><span>${MUSCLE_LABELS[m]}</span>
        <span class="bar"><i class="${level(n)}" style="width:${Math.max(4, n / max * 100)}%"></i></span><strong>${fmt(n)}</strong></li>`).join('')}</ul>
      ${missing.length ? `<p class="heat-warn">${icon('triangle-alert')}<span>Not trained: ${missing.map(m => MUSCLE_LABELS[m]).join(', ')}</span></p>` : ''}`
      : `<p class="muted">No workouts in the last ${days} days.</p>`}
    <p class="muted small">Main muscles count 1 per set, secondary muscles count ½.</p>
  </section>`;
}

function renderWeekly() {
  const thisWeek = weekStart(todayStr());
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const start = addDays(thisWeek, -7 * i);
    let days = 0;
    for (let j = 0; j < 7; j++) if (isActiveDay(addDays(start, j))) days++;
    weeks.push({ label: shortDate(start), y: days, current: i === 0 });
  }
  const t = { workouts: 0, activities: 0, minutes: 0, calories: 0, distance: 0, volume: 0 };
  for (let j = 0; j < 7; j++) {
    const date = addDays(thisWeek, j), d = getDay(date);
    if (!d) continue;
    const s = dayStats(date);
    if (d.workout && d.workout.exercises.length) t.workouts++;
    t.activities += d.activities.length;
    t.minutes += s.minutes; t.calories += s.calories; t.distance += s.distance; t.volume += s.volume;
  }
  return `<section class="card">
    <h2>This week</h2>
    <div class="stats">
      ${tile(t.workouts, 'workouts')}
      ${tile(t.activities, 'activities')}
      ${tile(t.minutes, 'active min')}
      ${tile(fmtNum(t.volume), 'kg lifted')}
      ${tile(fmtKg(Math.round(t.distance * 10) / 10), 'km covered')}
      ${tile(fmtNum(t.calories), 'kcal (est.)')}
    </div>
    <h3>Active days per week</h3>
    ${barChart(weeks, 7)}
  </section>`;
}

function renderExerciseProgress() {
  const hist = exerciseHistory();
  if (!hist.size) {
    return `<section class="card"><h2>Exercise progress</h2>
      <p class="muted">Log a few workouts and your strength charts will appear here.</p></section>`;
  }
  const lastDate = id => hist.get(id)[hist.get(id).length - 1].date;
  const ids = [...hist.keys()].sort((a, b) => lastDate(b).localeCompare(lastDate(a)));
  if (!hist.has(ui.progressEx)) ui.progressEx = ids[0];
  const sessions = hist.get(ui.progressEx);
  const unit = unitOf(ui.progressEx);
  const bodyweight = sessions.every(s => s.sets.every(x => !x.kg));
  const points = sessions.slice(-20).map(s => ({
    label: shortDate(s.date),
    y: Math.max(...s.sets.map(x => bodyweight ? x.reps : x.kg || 0)),
  }));
  const best = bestSet(sessions);
  let oneRm = 0;
  if (unit === 'reps') for (const s of sessions) for (const x of s.sets) if (x.kg) oneRm = Math.max(oneRm, x.kg * (1 + x.reps / 30));

  return `<section class="card">
    <h2>Exercise progress</h2>
    <select class="full" data-field="progress-ex">
      ${ids.map(id => `<option value="${esc(id)}"${id === ui.progressEx ? ' selected' : ''}>${esc(exById(id).name)}</option>`).join('')}
    </select>
    <h3>${bodyweight ? { reps: 'Most reps in a set', sec: 'Longest hold (seconds)', m: 'Furthest set (metres)' }[unit] : 'Heaviest set'} each session</h3>
    ${lineChart(points, bodyweight ? { reps: 'reps', sec: 's', m: 'm' }[unit] : 'kg')}
    <div class="stats">
      ${tile(fmtSet(best, unit), 'best set')}
      ${oneRm ? tile(`${fmtKg(Math.round(oneRm * 2) / 2)} kg`, 'est. 1-rep max') : ''}
      ${tile(sessions.length, 'sessions')}
    </div>
    <h3>Recent sessions</h3>
    <ul class="session-list">
      ${sessions.slice(-5).reverse().map(s => `<li><span>${fmtDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <span>${fmtSets(s.sets, unit)}</span></li>`).join('')}
    </ul>
  </section>`;
}

function renderCardioProgress() {
  const byType = {};
  for (const date of sortedDates()) for (const a of state.days[date].activities) (byType[a.type] ||= []).push({ date, a });
  const types = Object.keys(byType).sort((x, y) => byType[y].length - byType[x].length);
  if (!types.length) return '';
  if (!byType[ui.progressCardio]) ui.progressCardio = types[0];
  const list = byType[ui.progressCardio];
  const useDistance = list.filter(x => x.a.distance > 0).length >= 2;
  const points = list.filter(x => useDistance ? x.a.distance > 0 : x.a.duration > 0).slice(-20)
    .map(x => ({ label: shortDate(x.date), y: useDistance ? x.a.distance : x.a.duration }));
  const minutes = list.reduce((n, x) => n + (x.a.duration || 0), 0);
  const km = list.reduce((n, x) => n + (x.a.distance || 0), 0);
  const kcal = list.reduce((n, x) => n + activityCalories(x.a), 0);

  return `<section class="card">
    <h2>Activity progress</h2>
    <select class="full" data-field="progress-cardio">
      ${types.map(t => `<option value="${t}"${t === ui.progressCardio ? ' selected' : ''}>${ACTIVITY_TYPES[t]?.icon || ''} ${esc(ACTIVITY_TYPES[t]?.name || t)}</option>`).join('')}
    </select>
    <h3>${useDistance ? 'Distance' : 'Duration'} each session</h3>
    ${lineChart(points, useDistance ? 'km' : 'min')}
    <div class="stats">
      ${tile(list.length, 'sessions')}
      ${tile(fmtNum(minutes), 'total min')}
      ${km ? tile(fmtKg(Math.round(km * 10) / 10), 'total km') : ''}
      ${tile(fmtNum(kcal), 'kcal (est.)')}
    </div>
  </section>`;
}

function renderBests() {
  const hist = exerciseHistory();
  if (!hist.size) return '';
  const rows = [...hist].map(([id, sessions]) => ({ name: exById(id).name, best: bestSet(sessions), unit: unitOf(id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return `<section class="card">
    <h2>Personal bests</h2>
    <ul class="session-list">
      ${rows.map(r => `<li><span>${esc(r.name)}</span>
        <span><strong>${fmtSet(r.best, r.unit)}</strong> <span class="muted small">${shortDate(r.best.date)}</span></span></li>`).join('')}
    </ul>
  </section>`;
}

/* ---------- Settings ---------- */

function renderSettings() {
  const custom = state.exercises.filter(e => e.custom);
  const cloud = typeof Cloud !== 'undefined';
  const signedIn = cloud && Cloud.signedIn;
  return `<header class="page-head"><h1>Settings</h1></header>
    ${cloud ? Cloud.renderCard() : ''}
    <section class="card">
      <h2>Preferences</h2>
      <div class="grid-2">
        <label class="field"><span>Your name</span>
          <input type="text" maxlength="30" autocomplete="given-name" data-field="setting-name" value="${esc(state.settings.name || '')}" placeholder="e.g. Arpit"></label>
        <label class="field"><span>Weekly goal (active days)</span>
          <input type="number" inputmode="numeric" min="1" max="7" data-field="setting-goal" value="${state.settings.weeklyGoal || ''}" placeholder="e.g. 4"></label>
        <label class="field"><span>Your body weight (kg)</span>
          <input type="number" inputmode="decimal" step="any" min="1" data-field="setting-bw" value="${state.settings.bodyWeight}"></label>
        <label class="field"><span>Rest timer (seconds)</span>
          <input type="number" inputmode="numeric" min="5" data-field="setting-rest" value="${state.settings.restSeconds}"></label>
      </div>
      <label class="check-row"><input type="checkbox" data-field="setting-awake"${state.settings.keepAwake !== false ? ' checked' : ''}>
        <span>Keep the screen on during a workout</span></label>
      <p class="muted small">An active day is a workout, any sport or activity, or ${fmtNum(ACTIVE_STEPS)}+ steps. Body weight is used to estimate calories. The rest timer starts when you tick a set as done.</p>
    </section>

    ${renderLook()}

    <section class="card">
      <h2>Routines</h2>
      ${state.templates.length ? `<ul class="session-list">${state.templates.map(t => `<li>
        <span><strong>${esc(t.name)}</strong><br><span class="muted small">${esc(t.exIds.map(id => exById(id).name).join(', '))}</span></span>
        <button class="icon-btn small" data-action="delete-template" data-id="${t.id}" aria-label="Delete routine">${icon('trash-2')}</button></li>`).join('')}</ul>`
        : `<p class="muted small">No routines yet. Log a workout, then tap “Save as routine” to reuse it next time.</p>`}
    </section>

    <section class="card">
      <h2>Your custom exercises</h2>
      ${custom.length ? `<ul class="session-list">${custom.map(e => `<li>
        <span>${esc(e.name)} <span class="muted small">${esc(e.muscle)}</span></span>
        <button class="icon-btn small" data-action="delete-exercise" data-id="${e.id}" aria-label="Delete exercise">${icon('trash-2')}</button></li>`).join('')}</ul>`
        : `<p class="muted small">None yet. You can create one from the “Add exercise” screen.</p>`}
    </section>

    <section class="card">
      <h2>Backup</h2>
      <p class="muted small">${signedIn
        ? 'Your data is synced to your account. You can still download a copy to keep any time.'
        : 'Your data is stored only in this browser on this device. Sign in above to keep it in the cloud, or download a backup now and then.'}</p>
      <div class="btn-row">
        <button class="btn primary" data-action="export">${icon('download')}Download backup</button>
        <label class="btn" for="import-file">${icon('upload')}Restore backup</label>
        <input type="file" id="import-file" accept=".json,application/json" hidden>
      </div>
    </section>

    ${typeof Importer !== 'undefined' ? Importer.settingsCard() : ''}

    ${cloud ? Cloud.feedbackCard() : ''}
    ${typeof Analytics !== 'undefined' ? Analytics.settingsCard() : ''}

    <section class="card">
      <h2>How estimates work</h2>
      <p class="muted small"><strong>Steps:</strong> websites can't read your phone's step counter, so type the day's total from your phone's Health / Fit app. If you leave it blank, steps are estimated from walks (~1,300/km), runs (~1,000/km) and hikes (~1,400/km).</p>
      <p class="muted small"><strong>Calories:</strong> estimated from the activity, its intensity, its duration and your body weight (standard MET formula). Treat them as a rough guide.</p>
      <p class="muted small"><strong>Credits:</strong> exercise photos and instructions from
        <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener">free-exercise-db</a> (public domain).
        Muscle diagrams from <a href="https://github.com/giavinh79/react-body-highlighter" target="_blank" rel="noopener">react-body-highlighter</a>
        (MIT License, © 2020 GV79). Icons from <a href="https://lucide.dev" target="_blank" rel="noopener">Lucide</a> (ISC License).</p>
      <p class="muted small"><a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a></p>
      <p class="muted small"><strong>Weight training:</strong> counted from your workout time (the timer, or the duration you type), at about ${kcalFor(STRENGTH_MET, 1)} kcal per minute for your body weight. If no time was logged, it assumes about ${MIN_PER_SET} minutes per set including rest.</p>
    </section>

    <section class="card">
      <h2>Danger zone</h2>
      <div class="btn-row">
        <button class="btn danger" data-action="reset">Erase all data</button>
        ${signedIn ? '<button class="btn danger-ghost" data-action="delete-account">Delete my account</button>' : ''}
      </div>
    </section>
    <p class="muted small center">Workout Tracker · version ${typeof APP_VERSION !== 'undefined' ? APP_VERSION : 1}</p>`;
}

/* ------------------------------ Modals ------------------------------ */

const modal = document.getElementById('modal');
const modalBody = document.getElementById('modal-body');

function openModal(html) {
  modalBody.innerHTML = html;
  modal.classList.remove('hidden');
  modal.querySelector('.modal-sheet').scrollTop = 0;
  document.body.classList.add('no-scroll');
}

function closeModal() {
  modal.classList.add('hidden');
  modalBody.innerHTML = '';
  document.body.classList.remove('no-scroll');
}

function recentExerciseIds(limit) {
  const ids = [];
  for (const d of sortedDates().reverse()) {
    const w = state.days[d].workout;
    if (!w) continue;
    for (const ex of w.exercises) if (!ids.includes(ex.exId)) ids.push(ex.exId);
    if (ids.length >= limit) break;
  }
  return ids.slice(0, limit);
}

/* ---------- Exercise info: photos, muscles, how-to (data in exercise-data.js) ---------- */

const exInfo = id => (typeof EXERCISE_INFO !== 'undefined' && EXERCISE_INFO[id]) || null;
const exImg = (id, n) => `img/ex/${id}-${n}.jpg`;
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';

// Database muscle names -> body map areas
const MUSCLE_TO_MAP = {
  abdominals: ['abs', 'obliques'], abductors: ['abductors'], adductors: ['adductor'], biceps: ['biceps'],
  calves: ['calves'], chest: ['chest'], forearms: ['forearm'], glutes: ['gluteal'], hamstrings: ['hamstring'],
  lats: ['upper-back'], 'lower back': ['lower-back'], 'middle back': ['upper-back'], neck: ['neck'],
  quadriceps: ['quadriceps'], shoulders: ['front-deltoids', 'back-deltoids'], traps: ['trapezius'], triceps: ['triceps'],
};
// Custom exercises only have a muscle group
const GROUP_TO_MUSCLES = {
  Chest: ['chest'], Back: ['lats', 'middle back'], Shoulders: ['shoulders'], Legs: ['quadriceps', 'hamstrings', 'glutes'],
  Biceps: ['biceps'], Triceps: ['triceps'], Forearms: ['forearms'], Core: ['abdominals'], 'Full body': ['quadriceps', 'chest', 'shoulders', 'abdominals'],
};

function exMuscles(e) {
  const i = exInfo(e.id);
  return i ? { primary: i.primary, secondary: i.secondary } : { primary: GROUP_TO_MUSCLES[e.muscle] || [], secondary: [] };
}

// Front + back body diagram; classFor(area) gives the colour class for each muscle area
function bodyMap(classFor) {
  if (typeof BODY_MAP === 'undefined') return '';
  const view = side => `<figure><svg class="body-map" viewBox="0 0 1000 2200" role="img" aria-label="Muscles, ${side} view">
    ${BODY_MAP[side].map(([area, pts]) => { const c = classFor(area); return `<polygon points="${pts}"${c ? ` class="${c}"` : ''}/>`; }).join('')}
    </svg><figcaption>${cap(side)}</figcaption></figure>`;
  return `<div class="body-maps">${view('front')}${view('back')}</div>`;
}

function bodyMapSvg(primary, secondary) {
  const p = new Set(primary.flatMap(m => MUSCLE_TO_MAP[m] || []));
  const s = new Set(secondary.flatMap(m => MUSCLE_TO_MAP[m] || []));
  return bodyMap(area => p.has(area) ? 'p' : s.has(area) ? 's' : '');
}

const exThumb = e => exInfo(e.id)?.img
  ? `<img class="thumb" src="${exImg(e.id, 0)}" alt="" loading="lazy">`
  : `<span class="thumb thumb-empty">${icon('dumbbell')}</span>`;

function openExerciseInfo(id, fromPicker) {
  const e = exById(id), i = exInfo(id), m = exMuscles(e);
  openModal(`
    <div class="sheet-head">
      ${fromPicker ? `<button class="icon-btn" data-action="pick-muscle" data-muscle="${esc(e.muscle)}" aria-label="Back">‹</button>` : ''}
      <h2>${esc(e.name)}</h2>
    </div>
    ${i && i.img ? `<div class="ex-anim"><img src="${exImg(id, 0)}" alt="${esc(e.name)}: start position">
        <img class="frame2" src="${exImg(id, 1)}" alt="${esc(e.name)}: end position"></div>`
      : `<p class="muted small">${e.custom ? 'Custom exercises don’t have photos.' : 'No photos for this exercise yet.'}</p>`}
    <h3>Muscles worked</h3>
    <div class="chips">${m.primary.map(x => `<span class="chip muscle-p">${esc(cap(x))}</span>`).join('')}${
      m.secondary.map(x => `<span class="chip muscle-s">${esc(cap(x))}</span>`).join('')}</div>
    ${bodyMapSvg(m.primary, m.secondary)}
    <div class="legend"><span><i class="dot dot-w"></i>Main muscles</span>${m.secondary.length ? '<span><i class="dot dot-s"></i>Also worked</span>' : ''}</div>
    ${i && i.steps ? `<h3>How to do it</h3><ol class="steps">${i.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${i && i.equipment ? `<p class="muted small">Equipment: ${esc(cap(i.equipment))} · Level: ${esc(cap(i.level))}</p>` : ''}
    ${fromPicker ? `<div class="btn-row"><button class="btn primary" data-action="pick-exercise" data-id="${esc(id)}">+ Add to workout</button></div>` : ''}`);
}

const pickItem = (e, sub) => `<div class="pick-item" role="button" tabindex="0" data-action="pick-exercise" data-id="${esc(e.id)}" data-name="${esc(e.name.toLowerCase())}">
  ${exThumb(e)}<span class="pick-text"><span>${esc(e.name)}</span><span class="muted small">${esc(sub)}</span></span>
  <button class="icon-btn small info-btn" data-action="exercise-info" data-id="${esc(e.id)}" data-picker="1" aria-label="How to do ${esc(e.name)}">ⓘ</button></div>`;

// Step 1: search, recent shortcuts, and muscle group cards
function openExercisePicker() {
  const w = getDay(ui.date) && getDay(ui.date).workout;
  const inWorkout = new Set(w ? w.exercises.map(e => e.exId) : []);
  const recent = recentExerciseIds(14).filter(id => !inWorkout.has(id)).slice(0, 8);
  const lastText = id => { const l = lastSession(id, ui.date); return l ? `Last: ${l.sets.slice(0, 3).map(x => fmtSet(x, unitOf(id))).join(', ')}` : exById(id).muscle; };
  openModal(`
    <h2>Add exercise</h2>
    <input type="search" class="search" placeholder="Search all exercises…" data-field="ex-search" autocomplete="off">
    <div id="picker-browse">
      ${recent.length ? `<h3>Recent</h3><div class="pick-list recent">${recent.map(id => pickItem(exById(id), lastText(id))).join('')}</div>` : ''}
      <h3>Pick a muscle group</h3>
      <div class="muscle-grid">
        ${MUSCLES.map(m => `<button class="type-btn" data-action="pick-muscle" data-muscle="${esc(m)}">
          <span>${esc(m)}</span></button>`).join('')}
      </div>
    </div>
    <div id="picker-results" class="pick-list" hidden>
      ${state.exercises.map(e => pickItem(e, e.muscle)).join('')}
      <p id="picker-empty" class="muted small" hidden>No match. Open a muscle group and tap “+ New exercise” to create it.</p>
    </div>`);
}

// Step 2: the exercises for one muscle group
function openMuscleList(muscle) {
  const list = state.exercises.filter(e => e.muscle === muscle);
  const lastText = e => { const l = lastSession(e.id, ui.date); return l ? `last: ${fmtSet(l.sets[0], exUnit(e))}` : ''; };
  openModal(`
    <div class="sheet-head">
      <button class="icon-btn" data-action="add-exercise" aria-label="Back to muscle groups">‹</button>
      <h2>${esc(muscle)}</h2>
    </div>
    <details class="custom-ex">
      <summary>+ New ${esc(muscle.toLowerCase())} exercise</summary>
      <form id="exercise-form" class="new-ex-form">
        <input type="hidden" name="muscle" value="${esc(muscle)}">
        <input name="name" class="search" required placeholder="Exercise name" autocomplete="off">
        <select name="unit" aria-label="Measured in">${Object.entries(UNITS).map(([k, u]) => `<option value="${k}">${k === 'reps' ? 'Reps' : k === 'sec' ? 'Seconds' : 'Metres'}</option>`).join('')}</select>
        <button class="btn primary" type="submit">Add</button>
      </form>
    </details>
    <div class="pick-list">${sectionedList(muscle, list, e => pickItem(e, lastText(e)))}</div>`);
}

// Long groups are split into sections by each exercise's main muscle
const SECTIONS = {
  Legs: { quadriceps: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes & hips', abductors: 'Glutes & hips', adductors: 'Glutes & hips', calves: 'Calves' },
  Back: { lats: 'Lats: pull-ups & pulldowns', 'middle back': 'Rows (mid back)', shoulders: 'Rows (mid back)', 'lower back': 'Lower back & deadlifts', hamstrings: 'Lower back & deadlifts' },
  Shoulders: { shoulders: 'Delts', traps: 'Traps' },
};

function sectionedList(muscle, list, renderItem) {
  const map = SECTIONS[muscle];
  if (!map) return list.map(renderItem).join('');
  const groups = {};
  for (const e of list) {
    const label = e.custom ? 'Your exercises' : map[exInfo(e.id)?.primary[0]] || 'Other';
    (groups[label] ||= []).push(e);
  }
  return ['Your exercises', ...new Set(Object.values(map)), 'Other'].filter(l => groups[l])
    .map(l => `<h3>${esc(l)}</h3>${groups[l].map(renderItem).join('')}`).join('');
}

function filterExercises(q) {
  q = q.trim().toLowerCase();
  const results = document.getElementById('picker-results');
  document.getElementById('picker-browse').hidden = !!q;
  results.hidden = !q;
  let any = false;
  results.querySelectorAll('.pick-item').forEach(it => {
    it.hidden = !it.dataset.name.includes(q);
    any = any || !it.hidden;
  });
  document.getElementById('picker-empty').hidden = any;
}

function formField(f, value) {
  const v = value ?? '';
  let input;
  if (f.type === 'select') {
    input = `<select name="${f.key}">${f.required ? '' : '<option value="">—</option>'}
      ${f.options.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  } else if (f.type === 'text') {
    input = `<input type="text" name="${f.key}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}">`;
  } else {
    input = `<input type="number" name="${f.key}" inputmode="decimal" step="any" min="0" value="${esc(v)}"
      placeholder="${esc(f.placeholder || '')}"${f.required ? ' required' : ''}>`;
  }
  return `<label class="field${f.wide ? ' wide' : ''}"><span>${esc(f.label)}</span>${input}</label>`;
}

function openActivityPicker() {
  openModal(`<h2>Add activity</h2>
    <div class="type-grid">
      ${Object.entries(ACTIVITY_TYPES).map(([key, t]) => `<button class="type-btn" data-action="pick-activity-type" data-type="${key}">
        <span class="type-icon">${t.icon}</span><span>${t.name}</span></button>`).join('')}
    </div>`);
}

function openActivityForm(type, existing) {
  const t = ACTIVITY_TYPES[type] || ACTIVITY_TYPES.other;
  const v = existing || { intensity: 'Moderate' };
  openModal(`<h2>${t.icon} ${existing ? 'Edit' : 'Add'} ${t.name}</h2>
    <form id="activity-form" data-type="${type}" data-id="${existing ? existing.id : ''}">
      <div class="grid-2">
        ${t.fields.includes('label') ? formField({ key: 'label', ...FIELD_DEFS.label }, v.label) : ''}
        ${formField({ key: 'duration', label: 'Duration (min)', type: 'number', required: true, placeholder: 'e.g. 45' }, v.duration)}
        ${formField({ key: 'intensity', label: 'Intensity', type: 'select', options: INTENSITIES, required: true }, v.intensity)}
        ${t.fields.filter(k => k !== 'label').map(k => formField({ key: k, ...FIELD_DEFS[k] }, v[k])).join('')}
      </div>
      <label class="field"><span>Notes</span><textarea name="notes" rows="2">${esc(v.notes)}</textarea></label>
      <div class="btn-row">
        <button type="submit" class="btn primary">Save</button>
        ${existing ? `<button type="button" class="btn danger-ghost" data-action="delete-activity" data-id="${existing.id}">Delete</button>` : ''}
      </div>
    </form>`);
}

function saveActivityForm(form) {
  const type = form.dataset.type, t = ACTIVITY_TYPES[type];
  const fd = new FormData(form);
  const a = { id: form.dataset.id || uid(), type, duration: num(fd.get('duration')), intensity: fd.get('intensity') };
  for (const k of t.fields) {
    const raw = fd.get(k);
    a[k] = FIELD_DEFS[k].type === 'number' ? num(raw) : (String(raw || '').trim() || null);
  }
  a.notes = String(fd.get('notes') || '').trim();
  const day = ensureDay(ui.date);
  const i = day.activities.findIndex(x => x.id === a.id);
  if (i >= 0) day.activities[i] = a; else day.activities.push(a);
  save(); closeModal(); render();
  toast(`${t.icon} ${activityName(a)} saved`);
}

function createExercise(form) {
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim();
  if (!name) return;
  let ex = state.exercises.find(e => e.name.toLowerCase() === name.toLowerCase());
  if (!ex) {
    ex = { id: `c-${uid()}`, name, muscle: fd.get('muscle'), custom: true };
    if (UNITS[fd.get('unit')] && fd.get('unit') !== 'reps') ex.unit = fd.get('unit');
    state.exercises.push(ex);
  }
  addExerciseToWorkout(ex.id);
}

function addExerciseToWorkout(exId) {
  const w = ensureDay(ui.date).workout;
  w.exercises.push({ exId, sets: makeSets(exId, ui.date) });
  save(); closeModal(); render();
  const cards = app.querySelectorAll('.exercise');
  if (cards.length) cards[cards.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function pastWorkouts(exceptDate) {
  return sortedDates().reverse().filter(d => d !== exceptDate && state.days[d].workout && state.days[d].workout.exercises.length);
}

function newWorkout(name, exIds) {
  ensureDay(ui.date).workout = {
    name, duration: null, notes: '',
    startedAt: ui.date === todayStr() ? Date.now() : null, finishedAt: null,
    exercises: exIds.map(exId => ({ exId, sets: makeSets(exId, ui.date) })),
  };
  save();
}

function openExerciseSettings(exId) {
  const e = exById(exId), p = exPrefs(e), unit = exUnit(e);
  const word = { reps: 'Reps', sec: 'Seconds', m: 'Metres' }[unit];
  openModal(`<h2>${esc(e.name)}</h2>
    <form id="ex-settings-form" data-id="${esc(exId)}" class="grid-2">
      <label class="field wide"><span>Note: shown every time you do this exercise</span>
        <textarea name="note" rows="2" placeholder="e.g. Seat height 4, wide grip">${esc(e.note)}</textarea></label>
      <label class="field wide"><span>Measured in</span>
        <select name="unit">${Object.entries(UNITS).map(([k, u]) => `<option value="${k}"${k === unit ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
      <p class="muted small wide">Target range for suggestions: once you reach the top of the range on every set, the app tells you to add weight.</p>
      ${formField({ key: 'repMin', label: `${word} from`, type: 'number', required: true }, p.repMin)}
      ${formField({ key: 'repMax', label: `${word} up to`, type: 'number', required: true }, p.repMax)}
      ${formField({ key: 'step', label: 'Add weight in steps of (kg)', type: 'number', required: true, wide: true }, p.step)}
      <div class="btn-row wide"><button class="btn primary" type="submit">Save</button></div>
    </form>`);
}

function saveExerciseSettings(form) {
  const fd = new FormData(form);
  const repMin = Math.round(num(fd.get('repMin'))), repMax = Math.round(num(fd.get('repMax'))), step = num(fd.get('step'));
  if (!(repMin > 0 && repMax >= repMin && step > 0)) { toast('Check the numbers: “from” must be ≤ “up to”'); return; }
  const ex = state.exercises.find(e => e.id === form.dataset.id);
  if (ex) {
    const unit = UNITS[fd.get('unit')] ? fd.get('unit') : exUnit(ex);
    Object.assign(ex, { repMin, repMax, step, note: String(fd.get('note') || '').trim() });
    if (unit !== exUnit(ex)) {
      ex.unit = unit;
      delete ex.repMin; delete ex.repMax; // the old range doesn't fit the new unit
      toast(`${ex.name} is now measured in ${{ reps: 'reps', sec: 'seconds', m: 'metres' }[unit]}`);
    }
  }
  save(); closeModal(); render();
}

let plateExId = null, plateEi = null;

function openPlateCalc(ei) {
  const ex = currentWorkout().exercises[ei];
  const sug = suggestion(ex.exId, ui.date);
  const weight = Math.max(0, ...ex.sets.filter(s => s.type !== 'warmup').map(s => s.kg || 0)) || (sug && sug.kg) || '';
  plateExId = ex.exId;
  plateEi = Number(ei);
  openModal(`<h2>Plates · ${esc(exById(ex.exId).name)}</h2>
    <label class="field"><span>Working weight (kg)</span>
      <input type="number" inputmode="decimal" step="any" min="0" data-field="plate-weight" value="${weight}" placeholder="e.g. 80"></label>
    <div class="field"><span>Bar</span><div class="chips" id="bar-chips">${renderBarChips()}</div></div>
    <div id="plate-result">${renderPlateResult(num(weight))}</div>`);
}

function renderBarChips() {
  const bar = exPrefs(exById(plateExId)).bar;
  return BARS.map(b => `<button class="chip${b === bar ? ' active' : ''}" data-action="plate-bar" data-bar="${b}">${b ? `${b} kg bar` : 'No bar'}</button>`).join('');
}

const plateText = (kg, bar) => {
  const r = platesPerSide(kg, bar);
  if (!r || !r.plates.length) return bar ? 'empty bar' : '';
  return `${r.plates.map(fmtKg).join(' + ')} per side`;
};

function renderPlateResult(weight) {
  if (!(weight > 0)) return `<p class="muted">Enter a weight to see which plates to load.</p>`;
  const bar = exPrefs(exById(plateExId)).bar;
  const r = platesPerSide(weight, bar);
  if (!r) return `<p class="muted">That's lighter than the bar (${bar} kg).</p>`;
  const warm = warmupSets(weight, bar);
  return `<h3>Load on each side</h3>
    ${r.plates.length ? `<div class="barbell"><span class="sleeve"></span>${r.plates.map(p =>
      `<span class="plate" style="background:${PLATE_STYLE[p][0]};height:${PLATE_STYLE[p][1]}px" title="${p} kg"></span>`).join('')}</div>
      <p class="plate-text"><strong>${r.plates.map(fmtKg).join(' + ')} kg</strong> on each side</p>`
      : `<p>${bar ? 'Just the empty bar.' : 'No plates needed.'}</p>`}
    ${r.leftover ? `<p class="muted small">Can't make exactly ${fmtKg(weight)} kg with standard plates. This loads ${fmtKg(weight - r.leftover)} kg.</p>` : ''}
    <h3>Warm-up sets</h3>
    ${warm.length ? `<ul class="session-list">${warm.map(s => `<li><span><strong>${fmtKg(s.kg)} kg</strong> × ${s.reps}</span>
      <span class="muted small">${plateText(s.kg, bar)}</span></li>`).join('')}</ul>
      <div class="btn-row"><button class="btn primary" data-action="add-warmups">Add these warm-ups to my workout</button></div>`
      : `<p class="muted small">This weight is light enough to skip warm-ups.</p>`}`;
}

/* ------------------------------ Summary card ------------------------------ */

function workoutSummary(date) {
  const w = getDay(date).workout;
  const exercises = [], muscles = [], totals = { reps: 0, sec: 0, m: 0 };
  let prs = 0;
  for (const ex of w.exercises) {
    const sets = filledSets(ex.sets);
    if (!sets.length) continue;
    const info = exById(ex.exId);
    const best = sets.reduce((b, s) => ((s.kg || 0) > (b.kg || 0) || ((s.kg || 0) === (b.kg || 0) && s.reps > b.reps)) ? s : b);
    const pr = prSetIndex(ex, date) >= 0;
    if (pr) prs++;
    if (info.muscle && !muscles.includes(info.muscle)) muscles.push(info.muscle);
    exercises.push({ name: info.name, sets: countedSets(ex.sets).length || sets.length, best, pr, unit: exUnit(info) });
    for (const x of sets) totals[exUnit(info)] += x.reps;
  }
  return {
    name: w.name || 'Workout', date, duration: w.duration, kcal: workoutCalories(w, date),
    ...workoutVolume(w), totals, prs, exercises, muscles, streak: currentStreak(),
  };
}

// Fun "that's like lifting…" comparison for the total weight
const LIFT_COMPARISONS = [
  [150000, 'blue whale', 'blue whales', '🐋'], [6000, 'elephant', 'elephants', '🐘'], [1500, 'car', 'cars', '🚗'],
  [500, 'grand piano', 'grand pianos', '🎹'], [200, 'motorbike', 'motorbikes', '🏍️'], [100, 'panda', 'pandas', '🐼'],
];
function liftComparison(kg) {
  const c = LIFT_COMPARISONS.find(([w]) => kg >= w);
  if (!c) return '';
  const n = kg / c[0], count = n < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return `That's like lifting ${count} ${count === 1 ? c[1] : c[2]} ${c[3]}`;
}

function drawSummaryCard(s) {
  const W = 1080, H = 1920, P = 90;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const font = (weight, size) => `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const spacing = px => { if ('letterSpacing' in g) g.letterSpacing = `${px}px`; };
  const fit = (text, maxWidth) => {
    if (g.measureText(text).width <= maxWidth) return text;
    while (text.length > 1 && g.measureText(text + '…').width > maxWidth) text = text.slice(0, -1);
    return text + '…';
  };
  const wrap = (text, maxWidth, maxLines) => {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width <= maxWidth || !line) line = test;
      else { lines.push(line); line = word; }
    }
    lines.push(line);
    if (lines.length > maxLines) lines.splice(maxLines - 1, lines.length, lines.slice(maxLines - 1).join(' '));
    return lines.map(l => fit(l, maxWidth));
  };
  const rrect = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  const glass = (x, y, w, h, r) => {
    rrect(x, y, w, h, r);
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2; g.stroke();
  };
  const blob = (x, y, r, color) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
  };
  // The card uses the app's accent colour (Settings → Look)
  const css = getComputedStyle(document.documentElement);
  const ACC = (css.getPropertyValue('--accent') || '#c6f432').trim(), ACC_TEXT = (css.getPropertyValue('--accent-text') || '#0b0b0c').trim();
  const rgba = (hex, a) => { const n = parseInt(hex.replace('#', ''), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const hot = () => ACC;
  // Draws one of the app's line icons onto the canvas
  const drawIcon = (name, x, y, size, color) => {
    g.save(); g.translate(x, y); g.scale(size / 24, size / 24);
    g.strokeStyle = color; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round';
    const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${ICONS[name] || ''}</svg>`, 'image/svg+xml');
    for (const el of svg.documentElement.children) {
      const a = k => parseFloat(el.getAttribute(k)) || 0;
      if (el.tagName === 'path') { g.stroke(new Path2D(el.getAttribute('d'))); continue; }
      g.beginPath();
      if (el.tagName === 'circle') g.arc(a('cx'), a('cy'), a('r'), 0, Math.PI * 2);
      else if (el.tagName === 'line') { g.moveTo(a('x1'), a('y1')); g.lineTo(a('x2'), a('y2')); }
      else if (el.tagName === 'rect') rrect(a('x'), a('y'), a('width'), a('height'), a('rx'));
      else if (el.tagName === 'polyline' || el.tagName === 'polygon') {
        const pts = el.getAttribute('points').trim().split(/[\s,]+/).map(Number);
        for (let i = 0; i < pts.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
        if (el.tagName === 'polygon') g.closePath();
      }
      g.stroke();
    }
    g.restore();
  };

  // Background: dark base, glowing accent blobs, faint diagonal lines
  g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, W, H);
  blob(W * 0.95, 120, 950, rgba(ACC, 0.38));
  blob(-80, H * 0.62, 900, rgba(ACC, 0.12));
  blob(W, H, 800, 'rgba(255,255,255,0.06)');
  g.strokeStyle = 'rgba(255,255,255,0.025)'; g.lineWidth = 2;
  for (let x = -H; x < W; x += 48) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }

  // Header: logo, brand, date
  g.textBaseline = 'middle';
  rrect(P, 110, 76, 76, 20); g.fillStyle = ACC; g.fill();
  drawIcon('dumbbell', P + 16, 128, 44, ACC_TEXT);
  g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.font = font(800, 30); spacing(4);
  g.fillText('WORKOUT TRACKER', P + 100, 150); spacing(0);
  g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = font(600, 30);
  g.fillText(fmtDate(s.date, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(), W - P, 150);
  g.textAlign = 'left';

  // "Workout complete" pill + workout name
  g.font = font(800, 28); spacing(3);
  const pill = '✓  WORKOUT COMPLETE', pw = g.measureText(pill).width + 56;
  rrect(P, 260, pw, 64, 32); g.fillStyle = rgba(ACC, 0.16); g.fill();
  g.strokeStyle = rgba(ACC, 0.6); g.lineWidth = 2; g.stroke();
  g.fillStyle = ACC; g.fillText(pill, P + 28, 293); spacing(0);

  g.textBaseline = 'alphabetic'; g.fillStyle = '#ffffff'; g.font = font(900, 112);
  const nameLines = wrap(s.name, W - 2 * P, 2);
  let y = 460;
  nameLines.forEach((line, i) => g.fillText(line, P, y + i * 120));
  y += (nameLines.length - 1) * 120;

  // Hero: total kg lifted with a gradient and a fun comparison
  y += 110;
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = font(700, 30); spacing(4);
  // No weights lifted (holds, carries, bodyweight)? Show time, distance or reps instead
  const t = s.totals || { reps: 0, sec: 0, m: 0 };
  const [heroLabel, big, unitText] = s.volume > 0 ? ['TOTAL LIFTED', fmtNum(s.volume), 'kg']
    : t.sec > 0 ? ['TOTAL HOLD TIME', t.sec >= 60 ? `${Math.floor(t.sec / 60)}:${pad(t.sec % 60)}` : String(t.sec), t.sec >= 60 ? 'min' : 'sec']
    : t.m > 0 ? ['TOTAL CARRIED', fmtNum(t.m), 'm']
    : ['TOTAL REPS', fmtNum(t.reps), 'reps'];
  g.fillText(heroLabel, P, y); spacing(0);
  y += 190;
  g.font = font(900, big.length > 6 ? 170 : 200);
  const bw = g.measureText(big).width;
  g.fillStyle = hot(P, P + bw); g.fillText(big, P, y);
  g.fillStyle = '#ffffff'; g.font = font(800, 64); g.fillText(unitText, P + bw + 20, y);
  const comparison = s.volume > 0 ? liftComparison(s.volume) : '';
  if (comparison) { y += 66; g.fillStyle = '#ffffff'; g.font = font(600, 38); g.fillText(comparison, P, y); }

  // Stat tiles
  y += 60;
  const tiles = [
    ['timer', s.duration ? `${s.duration}` : '—', 'MINUTES'],
    ['flame', fmtNum(s.kcal), 'KCAL'],
    ['dumbbell', `${s.sets}`, 'SETS'],
    ['trophy', `${s.prs}`, s.prs === 1 ? 'RECORD' : 'RECORDS'],
  ];
  const gap = 20, tw = (W - 2 * P - gap * (tiles.length - 1)) / tiles.length, th = 170;
  tiles.forEach(([ic, value, label], i) => {
    const x = P + i * (tw + gap);
    glass(x, y, tw, th, 28);
    g.textAlign = 'center';
    drawIcon(ic, x + tw / 2 - 17, y + 16, 34, ACC);
    g.fillStyle = '#ffffff';
    g.font = font(800, value.length > 4 ? 48 : 58); g.fillText(value, x + tw / 2, y + 112);
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = font(700, 22); spacing(2); g.fillText(label, x + tw / 2, y + 148); spacing(0);
    g.textAlign = 'left';
  });
  y += th + 44;

  // Muscle tags
  if (s.muscles.length) {
    g.font = font(700, 28);
    let x = P;
    for (const m of s.muscles) {
      const label = m, mw = g.measureText(label).width + 44;
      if (x + mw > W - P) break;
      rrect(x, y, mw, 58, 29); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fill();
      g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText(label, x + 22, y + 30); g.textBaseline = 'alphabetic';
      x += mw + 14;
    }
    y += 58 + 46;
  }

  // Exercise list (as many rows as fit above the footer)
  const footerTop = H - 160, rowH = 86;
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = font(700, 26); spacing(4); g.fillText('EXERCISES', P, y); spacing(0);
  y += 24;
  let rows = Math.max(1, Math.floor((footerTop - y) / rowH));
  if (s.exercises.length > rows) rows = Math.max(1, rows - 1);
  for (const ex of s.exercises.slice(0, rows)) {
    const right = ex.unit === 'reps' ? (ex.best.kg ? `${fmtKg(ex.best.kg)} kg × ${ex.best.reps}` : `${ex.best.reps} reps`) : fmtSet(ex.best, ex.unit);
    g.font = font(800, 38);
    const rw = g.measureText(right).width;
    g.textAlign = 'right'; g.fillStyle = ex.pr ? ACC : '#ffffff'; g.fillText(right, W - P, y + 50);
    if (ex.pr) {
      g.font = font(800, 20); spacing(2);
      const bw2 = g.measureText('NEW PR').width + 28;
      rrect(W - P - bw2, y + 64, bw2, 32, 16); g.fillStyle = ACC; g.fill();
      g.fillStyle = ACC_TEXT; g.fillText('NEW PR', W - P - 14, y + 87); spacing(0);
    }
    g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.font = font(700, 40);
    g.fillText(fit(ex.name, W - 2 * P - rw - 40), P, y + 50);
    for (let d = 0; d < Math.min(ex.sets, 12); d++) {
      g.beginPath(); g.arc(P + 8 + d * 24, y + 76, 7, 0, Math.PI * 2);
      g.fillStyle = ACC; g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(P, y + rowH - 2, W - 2 * P, 2);
    y += rowH;
  }
  if (s.exercises.length > rows) {
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = font(600, 32);
    g.fillText(`+ ${s.exercises.length - rows} more`, P, y + 50);
  }

  // Footer: streak + brand
  g.textBaseline = 'middle';
  if (s.streak >= 2) {
    g.font = font(800, 30);
    const label = `${s.streak}-day streak`, sw = g.measureText(label).width + 52 + 40;
    glass(P, H - 140, sw, 72, 36);
    drawIcon('flame', P + 24, H - 120, 32, ACC);
    g.fillStyle = '#ffffff'; g.fillText(label, P + 66, H - 103);
  }
  g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = font(700, 28);
  g.fillText('Logged with Workout Tracker', W - P, H - 103);

  return new Promise(resolve => c.toBlob(resolve, 'image/png'));
}

let summaryFile = null;

async function openSummary() {
  const s = workoutSummary(ui.date);
  openModal(`<h2>Great workout!</h2><div id="card-wrap"><p class="muted">Creating your summary card…</p></div>`);
  const blob = await drawSummaryCard(s);
  const wrap = document.getElementById('card-wrap');
  if (!wrap || !blob) return;
  summaryFile = new File([blob], `workout-${ui.date}.png`, { type: 'image/png' });
  // A data URL (not a blob URL) so press-and-hold "Save to Photos" works on phones
  const dataUrl = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  wrap.innerHTML = `<img class="summary-img" id="summary-img" src="${dataUrl}" alt="Workout summary card">
    <div class="btn-row"><button class="btn primary" data-action="share-card">${icon('share')}Share or save to Photos</button></div>
    <p class="muted small">In the share menu, tap <strong>Save Image</strong> to put it in your Photos, or pick WhatsApp or Instagram.
      You can also press and hold the picture above to save it.</p>`;
}

function downloadCard() {
  const a = document.createElement('a');
  a.href = document.getElementById('summary-img').src;
  a.download = summaryFile.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast('Saved to Downloads. For Photos, press and hold the picture');
}

/* ------------------------------ Rest timer ------------------------------ */

const timerEl = document.getElementById('timer');
const timerText = document.getElementById('timer-text');
let timer = null, audioCtx = null;

function startTimer(seconds) {
  stopTimer();
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) { /* no sound */ }
  timer = { end: Date.now() + seconds * 1000, total: seconds * 1000, interval: setInterval(tickTimer, 250), hide: null };
  timerEl.classList.remove('hidden', 'finished');
  tickTimer();
}

function tickTimer() {
  if (!timer || !timer.interval) return;
  const left = Math.max(0, Math.round((timer.end - Date.now()) / 1000));
  timerText.textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`;
  timerEl.style.setProperty('--p', Math.max(0, Math.min(1, (timer.end - Date.now()) / timer.total)));
  if (left > 0) return;
  clearInterval(timer.interval);
  timer.interval = null;
  timerEl.classList.add('finished');
  timerText.textContent = 'Go!';
  if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);
  beep();
  timer.hide = setTimeout(stopTimer, 4000);
}

function stopTimer() {
  if (timer) { clearInterval(timer.interval); clearTimeout(timer.hide); }
  timer = null;
  timerEl.classList.add('hidden');
}

function beep() {
  try {
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
  } catch (e) { /* no sound */ }
}

/* ------------------------------ Undo ------------------------------ */

// Deletes happen straight away; a bar at the bottom offers "Undo" for a few seconds
let undoState = null, undoTimeout;
function withUndo(msg, scope, change) {
  const read = () => scope === 'templates' ? state.templates
    : scope === 'exercises' ? { exercises: state.exercises, templates: state.templates }
    : state.days[scope] ?? null;
  const snap = JSON.stringify(read());
  change();
  undoState = { scope, snap };
  const bar = document.getElementById('snackbar');
  bar.innerHTML = `<span>${esc(msg)}</span><button data-action="undo">Undo</button>`;
  bar.classList.remove('hidden');
  clearTimeout(undoTimeout);
  undoTimeout = setTimeout(hideUndo, 6000);
}
function hideUndo() {
  undoState = null;
  document.getElementById('snackbar').classList.add('hidden');
}
function undo() {
  if (!undoState) return;
  const { scope, snap } = undoState, v = JSON.parse(snap);
  if (scope === 'templates') state.templates = v;
  else if (scope === 'exercises') { state.exercises = v.exercises; state.templates = v.templates; }
  else if (v) state.days[scope] = v; else delete state.days[scope];
  hideUndo(); save(); render();
  toast('Undone');
}

/* ------------------------------ Toast ------------------------------ */

let toastTimeout;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ------------------------------ Backup ------------------------------ */

function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `workout-backup-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try { data = normalizeState(JSON.parse(reader.result)); }
    catch (e) { alert("That file isn't a valid backup."); return; }
    const n = Object.keys(data.days).length;
    const where = typeof Cloud !== 'undefined' && Cloud.signedIn ? 'on this device and in your account' : 'currently on this device';
    if (!confirm(`Restore this backup (${n} days of data)? It will replace everything ${where}.`)) return;
    state = data;
    save(); render();
    toast('Backup restored');
  };
  reader.readAsText(file);
}

/* ------------------------------ Actions ------------------------------ */

const currentWorkout = () => getDay(ui.date).workout;

const actions = {
  'set-theme'({ theme }) { state.settings.theme = theme === 'auto' ? undefined : theme; save(); render(); },
  'set-accent'({ accent }) { state.settings.accent = accent === 'volt' ? undefined : accent; save(); render(); },
  'nav'({ tab }) {
    ui.tab = tab;
    if (tab === 'history') ui.calMonth = ui.date.slice(0, 7);
    render(); window.scrollTo(0, 0);
  },
  'prev-day'() { ui.date = addDays(ui.date, -1); render(); },
  'next-day'() { ui.date = addDays(ui.date, 1); render(); },
  'go-today'() { ui.date = todayStr(); render(); },
  'open-day'({ date }) { ui.date = date; ui.tab = 'today'; render(); window.scrollTo(0, 0); },
  'cal-move'({ delta }) {
    const [y, m] = ui.calMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + Number(delta), 1);
    ui.calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    render();
  },

  'start-workout'() { newWorkout('', []); render(); openExercisePicker(); },
  'choose-template'() {
    openModal(`<h2>Start a routine</h2><div class="list">
      ${state.templates.map(t => `<button class="activity" data-action="start-template" data-id="${t.id}">
        <span class="act-icon">${icon('clipboard-list')}</span>
        <span class="act-body"><span class="act-name">${esc(t.name)}</span>
          <span class="muted small">${esc(t.exIds.map(id => exById(id).name).join(', '))}</span></span>
      </button>`).join('')}</div>`);
  },
  'start-template'({ id }) {
    const t = state.templates.find(x => x.id === id);
    if (!t) return;
    newWorkout(t.name, t.exIds);
    closeModal(); render();
  },
  'save-template'() {
    const w = currentWorkout();
    const name = (prompt('Name this routine (e.g. Push day, Leg day):', w.name || '') || '').trim();
    if (!name) return;
    const exIds = w.exercises.map(e => e.exId);
    const existing = state.templates.find(t => t.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!confirm(`A routine called "${existing.name}" already exists. Replace it?`)) return;
      existing.exIds = exIds;
    } else {
      state.templates.push({ id: uid(), name, exIds });
    }
    if (!w.name) w.name = name;
    save(); render();
    toast('Routine saved');
  },
  'choose-repeat'() {
    openModal(`<h2>Repeat a workout</h2>
      <p class="muted small">Starts the same exercises. Your last weights show as hints.</p>
      <div class="list">${pastWorkouts(ui.date).slice(0, 15).map(date => {
        const w = getDay(date).workout;
        return `<button class="activity" data-action="repeat-workout" data-date="${date}">
          <span class="act-icon">${icon('dumbbell')}</span>
          <span class="act-body"><span class="act-name">${esc(w.name || 'Workout')} <span class="muted small">· ${shortDate(date)}</span></span>
            <span class="muted small">${esc(w.exercises.map(e => exById(e.exId).name).join(', '))}</span></span>
        </button>`;
      }).join('')}</div>`);
  },
  'repeat-workout'({ date }) {
    const w = getDay(date).workout;
    newWorkout(w.name, w.exercises.map(e => e.exId));
    closeModal(); render();
    toast(`${w.name || 'Workout'} started`);
  },
  'repeat-today'({ date }) {
    const w = getDay(date).workout, today = todayStr();
    const exIds = w.exercises.map(e => e.exId);
    const cur = getDay(today) && getDay(today).workout;
    ui.date = today;
    if (cur) {
      if (!confirm("You already have a workout today. Add these exercises to it?")) { ui.date = date; return; }
      cur.exercises.push(...exIds.map(exId => ({ exId, sets: makeSets(exId, today) })));
      save();
    } else {
      newWorkout(w.name, exIds);
    }
    render(); window.scrollTo(0, 0);
    toast(`${w.name || 'Workout'} added to today`);
  },
  'move-exercise'({ ei, dir }) {
    const list = currentWorkout().exercises, i = Number(ei), j = i + Number(dir);
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    save(); render();
    const card = app.querySelectorAll('.exercise')[j];
    if (card) card.scrollIntoView({ block: 'center' });
  },
  'delete-workout'() {
    const date = ui.date;
    withUndo('Workout deleted', date, () => { getDay(date).workout = null; pruneDay(date); save(); render(); });
  },

  'add-exercise'() { openExercisePicker(); },
  'pick-muscle'({ muscle }) { openMuscleList(muscle); },
  'pick-exercise'({ id }) { addExerciseToWorkout(id); },
  'remove-exercise'({ ei }) {
    const w = currentWorkout();
    withUndo(`${exById(w.exercises[ei].exId).name} removed`, ui.date, () => { w.exercises.splice(ei, 1); save(); render(); });
  },
  'add-set'({ ei }) {
    const sets = currentWorkout().exercises[ei].sets;
    // Copy the last working set (not a lighter drop set)
    const prev = [...sets].reverse().find(s => !s.type || s.type === 'failure') || sets[sets.length - 1];
    sets.push({ kg: prev ? prev.kg : null, reps: prev ? prev.reps : null, done: false });
    save(); render();
  },
  'add-drop'({ ei }) {
    const sets = currentWorkout().exercises[ei].sets, last = sets[sets.length - 1];
    if (!last || last.type === 'warmup') { toast('Add a normal set first'); return; }
    sets.push({ kg: null, reps: null, done: false, type: 'drop' });
    ui.activeEi = Number(ei);
    save(); render();
  },
  'remove-set'({ ei, si }) {
    // Removing a set also removes the drop sets hanging off it
    const sets = currentWorkout().exercises[ei].sets, i = Number(si);
    let n = 1;
    if (!isDrop(sets[i])) while (sets[i + n] && isDrop(sets[i + n])) n++;
    const msg = n > 1 ? `Set and ${n - 1} drop set${n > 2 ? 's' : ''} removed` : 'Set removed';
    withUndo(msg, ui.date, () => { currentWorkout().exercises[ei].sets.splice(i, n); save(); render(); });
  },
  'step'({ ei, si, f, d }) {
    const ex = currentWorkout().exercises[ei], s = ex.sets[si];
    const base = s[f] ?? setDefaults(ex, Number(si), ui.date)[f] ?? 0;
    const inc = f === 'kg' ? exPrefs(exById(ex.exId)).step : UNITS[unitOf(ex.exId)].inc;
    s[f] = Math.max(0, Math.round((base + Number(d) * inc) * 100) / 100);
    ui.activeEi = Number(ei);
    save(); render();
  },
  'undo'() { undo(); },
  'hold-start'({ ei, si, target }) {
    stopTimer();
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) { /* no sound */ }
    hold = { ei: Number(ei), si: Number(si), date: ui.date, start: Date.now() + HOLD_READY * 1000, target: Number(target) || 0 };
    ui.activeEi = Number(ei);
    render();
  },
  'hold-stop'() {
    if (!hold) return;
    const { ei, si, date, start } = hold;
    const secs = Math.floor((Date.now() - start) / 1000);
    hold = null;
    if (date !== ui.date || secs <= 0) { render(); toast('Hold cancelled'); return; }
    const s = currentWorkout().exercises[ei].sets[si];
    s.reps = secs;
    actions['toggle-done']({ ei: String(ei), si: String(si) });
  },
  'toggle-done'({ ei, si }) {
    const w = currentWorkout(), ex = w.exercises[ei], s = ex.sets[si];
    ei = Number(ei);
    if (s.done) { s.done = false; ui.activeEi = ei; save(); render(); return; }
    // Empty boxes? Use the grey numbers (the set before, or today's suggestion).
    const def = setDefaults(ex, Number(si), ui.date);
    if (s.kg == null) s.kg = def.kg;
    if (s.reps == null) s.reps = def.reps;
    if (!(s.reps > 0)) { toast({ reps: 'Enter your reps first', sec: 'Enter the seconds first (or use ⏱ Start hold)', m: 'Enter the metres first' }[unitOf(ex.exId)]); return; }
    s.done = true;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // close the keyboard
    ui.activeEi = ei;
    const isPR = prSetIndex(ex, ui.date) === Number(si);
    save(); render();
    startTimer(state.settings.restSeconds);
    if (isPR) toast('New personal record!');
    // Moved on to the next exercise? Bring it into view.
    const next = activeSet(w);
    if (next && next.ei !== ei) {
      ui.activeEi = next.ei;
      const row = app.querySelector('.set-row.active');
      if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  },

  'use-suggestion'({ ei }) {
    const ex = currentWorkout().exercises[ei], sug = suggestion(ex.exId, ui.date);
    const wi = workingIndexes(ex.sets);
    ex.sets.forEach((s, si) => {
      if (s.done || wi[si] < 0) return;
      const hint = setHint(sug, wi[si]);
      if (s.kg == null) s.kg = hint.kg;
      if (s.reps == null) s.reps = hint.reps;
    });
    save(); render();
  },
  'cycle-set-type'({ ei, si }) {
    const s = currentWorkout().exercises[ei].sets[si];
    s.type = SET_TYPES[(SET_TYPES.indexOf(s.type) + 1) % SET_TYPES.length];
    if (!s.type) delete s.type;
    save(); render();
    toast(s.type ? SET_TYPE_INFO[s.type][1] : 'Normal set');
  },
  'add-warmups'() {
    const ex = currentWorkout().exercises[plateEi];
    const weight = num(modalBody.querySelector('[data-field="plate-weight"]').value);
    const warm = warmupSets(weight, exPrefs(exById(ex.exId)).bar);
    ex.sets = [
      ...warm.map(s => ({ kg: s.kg, reps: s.reps, done: false, type: 'warmup' })),
      ...ex.sets.filter(s => s.type !== 'warmup' || s.done),
    ];
    save(); closeModal(); render();
    toast(`Added ${warm.length} warm-up sets`);
  },
  'finish-workout'() {
    const w = currentWorkout();
    if (!w.exercises.some(e => filledSets(e.sets).length)) { toast('Log at least one set first'); return; }
    w.finishedAt = Date.now();
    if (w.duration == null && w.startedAt && w.finishedAt - w.startedAt < MAX_CLOCK_MS) {
      w.duration = Math.max(1, Math.round((w.finishedAt - w.startedAt) / 60000));
    }
    stopTimer(); save(); render(); openSummary();
  },
  'resume-workout'() { currentWorkout().finishedAt = null; save(); render(); },
  'show-summary'() { openSummary(); },
  'share-card'() {
    // Share only the file: adding a title/text hides "Save Image" on iPhone
    const files = [summaryFile];
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files }))) {
      navigator.share({ files }).catch(err => { if (err.name !== 'AbortError') downloadCard(); });
    } else {
      downloadCard();
    }
  },
  'exercise-settings'({ id }) { openExerciseSettings(id); },
  'quick-kg'({ ei, si, kg }) {
    const s = currentWorkout().exercises[ei].sets[si];
    s.kg = Number(kg);
    const input = app.querySelector(`[data-field="set-kg"][data-ei="${ei}"][data-si="${si}"]`);
    input.value = s.kg;
    save(); updateSummary(); hideQuickPick();
    // Straight on to the reps box
    app.querySelector(`[data-field="set-reps"][data-ei="${ei}"][data-si="${si}"]`).focus();
  },
  'heat-days'({ days }) { ui.heatDays = Number(days); render(); },
  'exercise-info'({ id, picker }) { openExerciseInfo(id, !!picker); },
  'open-plates'({ ei }) { openPlateCalc(ei); },
  'plate-bar'({ bar }) {
    const ex = state.exercises.find(e => e.id === plateExId);
    if (ex) { ex.bar = Number(bar); save(); }
    document.getElementById('bar-chips').innerHTML = renderBarChips();
    document.getElementById('plate-result').innerHTML = renderPlateResult(num(modalBody.querySelector('[data-field="plate-weight"]').value));
  },

  'add-activity'() { openActivityPicker(); },
  'pick-activity-type'({ type }) { openActivityForm(type, null); },
  'edit-activity'({ id }) {
    const a = getDay(ui.date).activities.find(x => x.id === id);
    if (a) openActivityForm(a.type, a);
  },
  'delete-activity'({ id }) {
    const date = ui.date, day = getDay(date);
    const a = day.activities.find(x => x.id === id);
    withUndo(`${a ? activityName(a) : 'Activity'} deleted`, date, () => {
      day.activities = day.activities.filter(x => x.id !== id);
      pruneDay(date); save(); closeModal(); render();
    });
  },

  'delete-template'({ id }) {
    const t = state.templates.find(x => x.id === id);
    if (!t) return;
    withUndo(`Routine "${t.name}" deleted`, 'templates', () => { state.templates = state.templates.filter(x => x.id !== id); save(); render(); });
  },
  'delete-exercise'({ id }) {
    const used = Object.values(state.days).some(d => d.workout && d.workout.exercises.some(e => e.exId === id));
    if (used) { alert("This exercise is used in your workout history, so it can't be deleted."); return; }
    withUndo(`"${exById(id).name}" deleted`, 'exercises', () => {
      state.exercises = state.exercises.filter(e => e.id !== id);
      state.templates.forEach(t => { t.exIds = t.exIds.filter(x => x !== id); });
      save(); render();
    });
  },
  'export'() { exportData(); },
  'reset'() {
    const synced = typeof Cloud !== 'undefined' && Cloud.signedIn;
    if (!confirm(`Erase ALL your workouts, activities and settings${synced ? ' on every device and in your account' : ''}? This cannot be undone.\n\nTip: download a backup first.`)) return;
    state = defaultState();
    save(); render();
    toast('All data erased');
  },

  'modal-close'() { closeModal(); },
  'timer-add'() { if (timer && timer.interval) { timer.end += 30000; timer.total += 30000; tickTimer(); } },
  'timer-less'() { if (timer && timer.interval) { timer.end -= 15000; tickTimer(); } },
  'timer-skip'() { stopTimer(); },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  if (el.tagName === 'A') e.preventDefault();
  const fn = actions[el.dataset.action];
  if (fn) fn({ ...el.dataset });
});

// Typing in boxes: save straight away, without redrawing (so the keyboard stays open)
document.addEventListener('input', e => {
  const t = e.target, f = t.dataset.field;
  if (!f) return;
  const w = getDay(ui.date) && getDay(ui.date).workout;
  switch (f) {
    case 'set-kg':
    case 'set-reps':
      w.exercises[t.dataset.ei].sets[t.dataset.si][f === 'set-kg' ? 'kg' : 'reps'] = num(t.value);
      break;
    case 'workout-name': w.name = t.value; break;
    case 'workout-duration': w.duration = num(t.value); break;
    case 'workout-notes': w.notes = t.value; break;
    case 'day-steps': ensureDay(ui.date).steps = num(t.value); pruneDay(ui.date); break;
    case 'setting-bw': if (num(t.value) > 0) state.settings.bodyWeight = num(t.value); break;
    case 'setting-rest': if (num(t.value) > 0) state.settings.restSeconds = num(t.value); break;
    case 'setting-name': state.settings.name = t.value.trim(); break;
    case 'setting-goal': {
      const g = Math.round(num(t.value));
      if (g >= 1 && g <= 7) state.settings.weeklyGoal = g;
      break;
    }
    case 'ex-search': filterExercises(t.value); return;
    case 'plate-weight': document.getElementById('plate-result').innerHTML = renderPlateResult(num(t.value)); return;
    default: return;
  }
  save();
  if (ui.tab === 'today') updateSummary();
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.field === 'progress-ex') { ui.progressEx = t.value; render(); }
  if (t.dataset.field === 'setting-awake') { state.settings.keepAwake = t.checked; save(); updateWakeLock(); }
  if (t.dataset.field === 'progress-cardio') { ui.progressCardio = t.value; render(); }
  if (t.id === 'import-file' && t.files[0]) { importData(t.files[0]); t.value = ''; }
});

document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'activity-form') saveActivityForm(e.target);
  if (e.target.id === 'exercise-form') createExercise(e.target);
  if (e.target.id === 'ex-settings-form') saveExerciseSettings(e.target);
});

// Quick-pick weights: nearby weights appear under the kg box you're typing in
function quickPickWeights(ex, si, current) {
  const step = exPrefs(exById(ex.exId)).step;
  const work = workingIndexes(ex.sets)[si];
  const hint = work >= 0 ? setHint(suggestion(ex.exId, ui.date), work) : null;
  const prev = ex.sets.slice(0, si).reverse().find(s => s.kg > 0);
  const dropKg = isDrop(ex.sets[si]) ? setDefaults(ex, Number(si), ui.date).kg : null;
  // What you typed, else (for a drop set) ~20% lighter, else the set before, else today's suggestion
  const base = current > 0 ? current : dropKg || (prev && prev.kg) || (hint && hint.kg) || 0;
  if (!base) return { base: 0, weights: [5, 10, 15, 20, 25, 30, 40] };
  return { base, weights: [-2, -1, 0, 1, 2].map(n => Math.round((base + n * step) * 100) / 100).filter(v => v > 0) };
}

function showQuickPick(input) {
  hideQuickPick();
  const { ei, si } = input.dataset;
  const ex = currentWorkout().exercises[ei];
  const current = num(input.value);
  const row = document.createElement('div');
  row.className = 'quick-pick';
  const { base, weights } = quickPickWeights(ex, Number(si), current);
  row.innerHTML = weights.map(kg => `<button type="button" class="chip${kg === current ? ' active' : kg === base ? ' base' : ''}"
    data-action="quick-kg" data-ei="${ei}" data-si="${si}" data-kg="${kg}">${fmtKg(kg)}</button>`).join('');
  input.closest('.set-row').after(row);
}

function hideQuickPick() {
  document.querySelectorAll('.quick-pick').forEach(el => el.remove());
}

document.addEventListener('focusin', e => {
  const f = e.target.dataset && e.target.dataset.field;
  if (f === 'set-kg' || f === 'set-reps') ui.activeEi = Number(e.target.dataset.ei);
  if (f === 'set-kg') showQuickPick(e.target);
  else if (!e.target.closest || !e.target.closest('.quick-pick')) hideQuickPick();
});
document.addEventListener('focusout', e => {
  if (!e.target.dataset || e.target.dataset.field !== 'set-kg') return;
  // Wait a moment so a tap on a weight button still counts
  setTimeout(() => {
    const a = document.activeElement;
    if (!(a && a.dataset && a.dataset.field === 'set-kg') && !(a && a.closest && a.closest('.quick-pick'))) hideQuickPick();
  }, 300);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
});

/* ------------------------------ Start ------------------------------ */

// Wait until every script has loaded (setup screen, sync) before drawing
document.addEventListener('DOMContentLoaded', () => {
  render();
  if (typeof Welcome !== 'undefined') Welcome.checkWhatsNew();
});

// Tick the live workout clock
setInterval(() => {
  const el = document.getElementById('workout-clock');
  if (!el) return;
  const ms = Date.now() - Number(el.dataset.start);
  el.textContent = fmtElapsed(ms);
  const kcal = document.getElementById('workout-kcal');
  if (kcal) kcal.textContent = `~${kcalFor(STRENGTH_MET, ms / 60000)}`;
}, 1000);

// Ask the browser not to clear our data when storage is low
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// Offline support (works on https or localhost)
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
