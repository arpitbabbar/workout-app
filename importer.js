/* Import workout history from other apps (Hevy, Strong, FitNotes, or any similar CSV / spreadsheet export).
   Columns are found by their names, not their position, so small differences between app versions don't matter.
   Nothing already logged here is overwritten: days that already have a workout are skipped. */
const Importer = (() => {
  const LB = 0.45359237, MILE = 1.609344;
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  let pending = null; // what the last chosen file contained, waiting for "Import"

  /* ---------- Reading the file ---------- */

  function parseCsv(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/, 1)[0] || '';
    const count = ch => first.split(ch).length - 1;
    const delim = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(x => x.trim() !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some(x => x.trim() !== '')) rows.push(row);
    return { rows, delim };
  }

  const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  function num(v, decimalComma) {
    if (v == null) return null;
    let s = String(v).trim();
    if (!s) return null;
    if (decimalComma || (!s.includes('.') && /^\d+,\d+$/.test(s))) s = s.replace(',', '.');
    const n = parseFloat(s.replace(/[^\d.\-]/g, ''));
    return isFinite(n) ? n : null;
  }

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  // → a Date in local time, or null. Handles "2023-11-15 18:30:00", ISO with Z/offset, "15 Nov 2023, 18:30",
  // "Nov 15, 2023", "15/11/2023" (day first unless that's impossible).
  function parseDate(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?(.*)$/))) {
      if (/[zZ]|[+-]\d{2}:?\d{2}/.test(m[7] || '')) { const d = new Date(s.replace(' ', 'T')); return isNaN(d) ? null : d; }
      return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0));
    }
    if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2}))?/)) && MONTHS[m[2].toLowerCase()] != null) {
      return new Date(+m[3], MONTHS[m[2].toLowerCase()], +m[1], +(m[4] || 12), +(m[5] || 0));
    }
    if ((m = s.match(/^([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2}))?/)) && MONTHS[m[1].toLowerCase()] != null) {
      return new Date(+m[3], MONTHS[m[1].toLowerCase()], +m[2], +(m[4] || 12), +(m[5] || 0));
    }
    if ((m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?/))) {
      let day = +m[1], mon = +m[2];
      if (mon > 12 && day <= 12) [day, mon] = [mon, day];
      return new Date(+m[3], mon - 1, day, +(m[4] || 12), +(m[5] || 0));
    }
    const d = new Date(s);
    return isNaN(d) ? null : d;
  }

  // "1h 5m", "45m", "30s", "1:05:00", "3900" → seconds
  function parseDuration(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return null;
    let m;
    if ((m = s.match(/^(\d+):(\d{2})(?::(\d{2}))?$/))) return m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
    if (/[hms]/.test(s)) {
      const part = u => { const x = s.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${u}`)); return x ? +x[1] : 0; };
      const t = part('h') * 3600 + part('m(?!s)') * 60 + part('s');
      return t || null;
    }
    const n = num(s);
    return n == null ? null : n > 300 ? n : n * 60;
  }

  /* ---------- Understanding the columns ---------- */

  function columns(header) {
    const keys = header.map(key);
    const find = (...names) => { for (const n of names) { const i = keys.indexOf(n); if (i >= 0) return i; } return -1; };
    const c = {
      date: find('starttime', 'date', 'workoutdate', 'datetime', 'start', 'day', 'startedat', 'performedat', 'performeddate', 'completedat', 'createdat', 'timestamp', 'workoutstart', 'sessiondate'),
      end: find('endtime', 'end', 'endedat', 'finishedat', 'workoutend'),
      workout: find('title', 'workoutname', 'workout', 'routinename', 'routine', 'workouttitle', 'session', 'sessionname'),
      exercise: find('exercisetitle', 'exercisename', 'exercise', 'exercisetype', 'movement', 'lift', 'name'),
      reps: find('reps', 'rep', 'repetitions', 'repscount', 'setreps', 'numberofreps'),
      setType: find('settype', 'type'),
      setOrder: find('setorder', 'set', 'setnumber'),
      seconds: find('durationseconds', 'seconds', 'secs', 'time', 'durationsec'),
      workoutDuration: find('duration', 'workoutduration'),
      notes: find('description', 'workoutnotes', 'workoutnote'),
      weightUnit: find('weightunit', 'unit', 'units'),
      distanceUnit: find('distanceunit'),
      kg: find('weightkg', 'weightkgs', 'kg', 'kgs', 'weightinkg', 'loadkg', 'setweightkg'),
      lb: find('weightlbs', 'weightlb', 'lbs', 'lb', 'weightinlbs', 'loadlbs', 'setweightlbs'),
      weight: find('weight', 'setweight', 'load'),
      km: find('distancekm', 'km'),
      miles: find('distancemiles', 'distancemi', 'miles'),
      meters: find('distancem', 'distancemeters', 'meters', 'metres'),
      distance: find('distance'),
    };
    const source = keys.includes('exercisetitle') && keys.includes('starttime') ? 'Hevy'
      : keys.includes('exercisename') && keys.includes('setorder') ? 'Strong'
      : keys.includes('exercise') && keys.includes('category') ? 'FitNotes' : 'your file';
    return { c, source };
  }

  /* ---------- Matching exercise names to ours ---------- */

  const norm = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ')
    .replace(/\btriceps\b/g, 'tricep').replace(/\bbiceps\b/g, 'bicep').replace(/\bdumbell\b/g, 'dumbbell').trim().replace(/\s+/g, ' ');
  const ALIASES = {
    'bicep curl': 'dumbbell curl', 'barbell bicep curl': 'barbell curl', 'cable bicep curl': 'cable curl', 'dumbbell bicep curl': 'dumbbell curl',
    'ez bar bicep curl': 'ez bar curl', 'ez bar curl': 'ez bar curl', 'barbell bent over row': 'barbell row', 'bent over row': 'barbell row',
    'dumbbell bent over row': 'dumbbell row', 'barbell squat': 'squat', 'back squat': 'squat', 'barbell deadlift': 'deadlift',
    'dumbbell shoulder press': 'dumbbell shoulder press', 'shoulder press': 'dumbbell shoulder press', 'machine shoulder press': 'machine shoulder press',
    'barbell overhead press': 'overhead press', 'military press': 'overhead press', 'barbell shoulder press': 'overhead press',
    'cable lat pulldown': 'lat pulldown', 'machine lat pulldown': 'lat pulldown', 'cable seated row': 'seated cable row', 'seated row': 'seated cable row',
    'cable tricep pushdown': 'tricep pushdown', 'tricep pushdown': 'tricep pushdown', 'cable tricep rope pushdown': 'rope pushdown',
    'tricep rope pushdown': 'rope pushdown', 'cable lateral raise': 'cable lateral raise', 'dumbbell lateral raise': 'lateral raise',
    'dumbbell chest fly': 'dumbbell fly', 'chest fly': 'dumbbell fly', 'machine chest fly': 'pec deck', 'butterfly': 'pec deck',
    'machine leg extension': 'leg extension', 'machine leg press': 'leg press', 'lying leg curl': 'leg curl', 'machine lying leg curl': 'leg curl',
    'machine seated leg curl': 'seated leg curl', 'barbell romanian deadlift': 'romanian deadlift', 'dumbbell romanian deadlift': 'romanian deadlift',
    'barbell incline bench press': 'incline bench press', 'dumbbell incline bench press': 'incline dumbbell press', 'incline dumbbell bench press': 'incline dumbbell press',
    'barbell bench press': 'bench press', 'flat barbell bench press': 'bench press', 'flat dumbbell bench press': 'dumbbell bench press',
    'skullcrusher': 'skull crusher', 'barbell skullcrusher': 'skull crusher', 'ez bar skullcrusher': 'skull crusher',
    'standing calf raise': 'calf raise', 'machine standing calf raise': 'calf raise', 'machine seated calf raise': 'seated calf raise',
    'barbell hip thrust': 'hip thrust', 'barbell front squat': 'front squat', 'dumbbell goblet squat': 'goblet squat', 'barbell lunge': 'lunge',
    'dumbbell lunge': 'lunge', 'dumbbell hammer curl': 'hammer curl', 'cable face pull': 'face pull', 'dumbbell shrug': 'dumbbell shrug',
    'barbell shrug': 'shrug', 'dumbbell rear delt fly': 'rear delt fly', 'machine rear delt fly': 'reverse pec deck', 'cable crunch': 'cable crunch',
    'dumbbell tricep kickback': 'tricep kickback', 'dumbbell overhead tricep extension': 'overhead tricep extension',
    'weighted pull up': 'pull up', 'assisted pull up': 'pull up', 'weighted dips': 'chest dips', 'dips': 'chest dips', 'tricep dips': 'tricep dips',
    'barbell upright row': 'upright row', 'barbell preacher curl': 'preacher curl', 'dumbbell preacher curl': 'preacher curl',
    'machine chest press': 'chest press machine', 'chest press': 'chest press machine', 'kettlebell swing': 'kettlebell swing',
    'hanging knee raise': 'hanging leg raise', 'sit up': 'sit up', 'farmers walk': 'farmers walk', 'farmer walk': 'farmers walk',
  };

  function exerciseIndex() {
    const idx = new Map();
    for (const e of state.exercises) idx.set(norm(e.name), e);
    return idx;
  }

  function matchExercise(name, idx) {
    const n = norm(name);
    const paren = String(name).match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    const base = norm(paren ? paren[1] : name), equip = paren ? norm(paren[2]) : '';
    const tries = [n, equip ? `${equip} ${base}` : '', base];
    for (const t of tries.filter(Boolean)) {
      if (idx.has(t)) return idx.get(t);
      if (ALIASES[t] && idx.has(ALIASES[t])) return idx.get(ALIASES[t]);
    }
    for (const t of tries.filter(Boolean)) { const s = t.replace(/s$/, ''); if (idx.has(s)) return idx.get(s); }
    return null;
  }

  function guessMuscle(name) {
    const n = norm(name);
    const rules = [
      ['Core', /\b(crunch|plank|ab|abs|sit up|leg raise|knee raise|russian twist|oblique|hollow|woodchop|pallof|dead bug|v up)\b/],
      ['Legs', /\b(squat|lunge|leg|legs|calf|hip thrust|glute|step up|romanian|rdl|split|hamstring|quad|adduct|abduct)\b/],
      ['Biceps', /\bcurl\b/], ['Triceps', /\b(tricep|pushdown|skull|kickback|extension)\b/],
      ['Back', /\b(row|pulldown|pull up|chin up|deadlift|lat|back|pullover|shrug)\b/],
      ['Shoulders', /\b(shoulder|lateral|overhead press|military|arnold|delt|face pull|front raise|upright)\b/],
      ['Chest', /\b(bench|chest|fly|flye|push up|dip|pec|incline|decline|press)\b/],
    ];
    for (const [m, re] of rules) if (re.test(n)) return m;
    return 'Full body';
  }

  // Cardio "exercises" (no reps) become activities
  function cardioType(name) {
    const n = norm(name);
    if (/\b(run|running|jog|jogging|treadmill|sprint)\b/.test(n)) return ['running'];
    if (/\b(cycling|cycle|bike|biking|spin|spinning)\b/.test(n)) return ['cycling'];
    if (/\b(swim|swimming)\b/.test(n)) return ['swimming'];
    if (/\b(hike|hiking)\b/.test(n)) return ['hiking'];
    if (/\b(skipping|jump rope)\b/.test(n)) return ['skipping'];
    if (/\b(yoga|stretch|stretching|mobility)\b/.test(n)) return ['yoga'];
    if (/\bhiit\b/.test(n)) return ['hiit'];
    if (/\b(walk|walking)\b/.test(n) && !/\b(farmer|farmers|carry|lunge)\b/.test(n)) return ['walking'];
    if (/\b(rowing|rower|elliptical|stair|stairmaster|cross trainer|ski erg|assault)\b/.test(n)) return ['other', String(name).replace(/\s*\(.*\)\s*$/, '')];
    return null;
  }

  // Hevy: set_type "warmup" / "dropset" / "failure" (or 2 / 3 / 4). Strong: "W" / "D" / "F" in Set Order.
  function setTypeOf(raw, numeric) {
    const s = key(raw);
    if (['warmup', 'w'].includes(s) || (numeric && s === '2')) return 'warmup';
    if (['dropset', 'drop', 'd'].includes(s) || (numeric && s === '3')) return 'drop';
    if (['failure', 'f'].includes(s) || (numeric && s === '4')) return 'failure';
    return null;
  }

  // A set's time: a plain number is seconds; "1:30" or "90s" also work
  const parseSeconds = raw => { const n = /^\s*\d+(\.\d+)?\s*$/.test(String(raw || '')) ? num(raw) : parseDuration(raw); return n; };

  /* ---------- File → workouts ---------- */

  function parse(text) {
    const { rows, delim } = parseCsv(text);
    if (rows.length < 2) throw new Error("That file is empty or isn't a CSV export.");
    const { c, source } = columns(rows[0]);
    if (c.date < 0 || c.exercise < 0) throw new Error("This file doesn't look like a workout export: it needs a date and an exercise column.");
    const dc = delim === ';';
    const cell = (r, i) => (i >= 0 && r[i] != null ? String(r[i]).trim() : '');
    let unitKnown = c.kg >= 0 || c.lb >= 0 || c.weightUnit >= 0;
    const groups = new Map();
    let rowsRead = 0, badDates = 0;
    for (const r of rows.slice(1)) {
      const exName = cell(r, c.exercise);
      if (!exName) continue;
      if (/rest timer/i.test(cell(r, c.setOrder)) || /rest timer/i.test(exName)) continue;
      const d = parseDate(cell(r, c.date));
      if (!d) { badDates++; continue; }
      rowsRead++;
      const gk = `${cell(r, c.date)}|${cell(r, c.workout)}`;
      if (!groups.has(gk)) {
        const end = parseDate(cell(r, c.end));
        groups.set(gk, {
          date: ymd(d), start: d.getTime(), end: end ? end.getTime() : null,
          name: cell(r, c.workout), notes: cell(r, c.notes),
          durationSec: parseDuration(cell(r, c.workoutDuration)), exercises: new Map(),
        });
      }
      const g = groups.get(gk);
      if (!g.exercises.has(exName)) g.exercises.set(exName, []);
      // Weight in kg (null = unit not stated in the file, decided by the person later)
      let kg = num(cell(r, c.kg), dc), lb = num(cell(r, c.lb), dc), w = null, wUnit = null;
      if (kg == null && lb == null && c.weight >= 0) {
        w = num(cell(r, c.weight), dc);
        const u = key(cell(r, c.weightUnit));
        wUnit = u.startsWith('lb') ? 'lb' : u.startsWith('kg') ? 'kg' : null;
      }
      let dist = num(cell(r, c.km), dc);
      if (dist == null && c.miles >= 0) { const mi = num(cell(r, c.miles), dc); if (mi != null) dist = mi * MILE; }
      if (dist == null && c.meters >= 0) { const m = num(cell(r, c.meters), dc); if (m != null) dist = m / 1000; }
      if (dist == null && c.distance >= 0) {
        const v = num(cell(r, c.distance), dc), u = key(cell(r, c.distanceUnit));
        if (v != null) dist = u.startsWith('mi') ? v * MILE : u === 'm' || u.startsWith('met') ? v / 1000 : v;
      }
      g.exercises.get(exName).push({
        kg: kg != null ? kg : lb != null ? lb * LB : null, raw: w, rawUnit: wUnit,
        reps: num(cell(r, c.reps), dc), sec: c.seconds >= 0 ? parseSeconds(cell(r, c.seconds)) : null, dist,
        type: setTypeOf(c.setType >= 0 ? cell(r, c.setType) : '', true) || setTypeOf(cell(r, c.setOrder), false),
      });
    }
    const workouts = [...groups.values()].sort((a, b) => a.start - b.start);
    if (!workouts.length) throw new Error(badDates ? "Couldn't read the dates in this file." : 'No workouts found in this file.');
    const anyRawWeight = workouts.some(w => [...w.exercises.values()].some(s => s.some(x => x.raw != null && x.raw > 0 && !x.rawUnit)));
    if (!anyRawWeight) unitKnown = true;
    return { source, workouts, unitKnown, rowsRead };
  }

  /* ---------- Workouts → this app's days ---------- */

  const round = (v, step) => Math.round(v / step) * step;

  function plan(parsed, unit) {
    const idx = exerciseIndex();
    const matched = new Map(), added = new Map(), days = new Map();
    let skippedDays = 0, activities = 0;
    for (const w of parsed.workouts) {
      const exercises = [], acts = [];
      for (const [name, rawSets] of w.exercises) {
        const sets = rawSets.map(s => ({
          ...s, kg: s.kg != null ? s.kg : s.raw != null ? (s.rawUnit === 'lb' || (!s.rawUnit && unit === 'lb') ? s.raw * LB : s.raw) : null,
        }));
        const withReps = sets.filter(s => s.reps > 0);
        const cardio = !withReps.length && cardioType(name);
        if (cardio) {
          const sec = sets.reduce((n, s) => n + (s.sec || 0), 0), km = sets.reduce((n, s) => n + (s.dist || 0), 0);
          if (!sec && !km) continue;
          const a = { id: uid(), type: cardio[0], duration: sec ? Math.max(1, Math.round(sec / 60)) : null, intensity: 'Moderate', notes: '' };
          if (km && ['running', 'cycling', 'walking', 'hiking'].includes(cardio[0])) a.distance = Math.round(km * 100) / 100;
          if (km && cardio[0] === 'swimming') a.distanceM = Math.round(km * 1000);
          if (cardio[0] === 'other') a.label = cardio[1];
          acts.push(a);
          continue;
        }
        let ex = matchExercise(name, idx) || added.get(name);
        const timed = !withReps.length && sets.some(s => s.sec > 0);
        const carried = !withReps.length && !timed && sets.some(s => s.dist > 0);
        if (!withReps.length && !timed && !carried) continue;
        if (!ex) {
          ex = { id: `c-${uid()}`, name: String(name).slice(0, 60), muscle: guessMuscle(name), custom: true };
          if (timed) ex.unit = 'sec'; else if (carried) ex.unit = 'm';
          added.set(name, ex);
        } else if (!added.has(name)) matched.set(name, ex);
        const u = exUnit(ex);
        const out = (u === 'sec' ? sets.filter(s => s.sec > 0 || s.reps > 0).map(s => ({ kg: s.kg || null, reps: Math.round(s.sec || s.reps) }))
          : u === 'm' ? sets.filter(s => s.dist > 0 || s.reps > 0).map(s => ({ kg: s.kg || null, reps: Math.round(s.dist ? s.dist * 1000 : s.reps) }))
          : withReps.map(s => ({ kg: s.kg > 0 ? round(s.kg, 0.25) : null, reps: Math.round(s.reps), type: s.type })))
          .map(s => { const o = { kg: s.kg, reps: s.reps, done: true }; if (s.type) o.type = s.type; return o; });
        if (out.length) exercises.push({ exId: ex.id, sets: out });
      }
      if (!exercises.length && !acts.length) continue;
      if (!days.has(w.date)) days.set(w.date, { workouts: [], acts: [] });
      const d = days.get(w.date);
      if (exercises.length) d.workouts.push({ w, exercises });
      d.acts.push(...acts);
    }
    let workouts = 0;
    for (const [date, d] of days) {
      const existing = state.days[date];
      if (d.workouts.length && existing && existing.workout && existing.workout.exercises.length) { skippedDays++; d.workouts = []; }
      if (existing) d.acts = d.acts.filter(a => !existing.activities.some(x => x.type === a.type && x.duration === a.duration));
      workouts += d.workouts.length;
      activities += d.acts.length;
    }
    const dates = [...days.keys()].sort();
    return { days, matched, added, workouts, activities, skippedDays, from: dates[0], to: dates[dates.length - 1] };
  }

  function apply(p) {
    for (const ex of p.added.values()) if (!state.exercises.some(e => e.id === ex.id)) state.exercises.push(ex);
    let days = 0;
    for (const [date, d] of p.days) {
      if (!d.workouts.length && !d.acts.length) continue;
      const day = ensureDay(date);
      if (d.workouts.length) {
        const first = d.workouts[0].w, last = d.workouts[d.workouts.length - 1].w;
        const seconds = d.workouts.reduce((n, x) => n + (x.w.end && x.w.end > x.w.start ? (x.w.end - x.w.start) / 1000 : x.w.durationSec || 0), 0);
        const exercises = [];
        for (const x of d.workouts) for (const e of x.exercises) {
          const same = exercises.find(y => y.exId === e.exId);
          if (same) same.sets.push(...e.sets); else exercises.push(e);
        }
        day.workout = {
          name: [...new Set(d.workouts.map(x => x.w.name).filter(Boolean))].join(' + ').slice(0, 80),
          duration: seconds ? Math.round(seconds / 60) : null,
          notes: d.workouts.map(x => x.w.notes).filter(Boolean).join('\n').slice(0, 2000),
          startedAt: first.start, finishedAt: last.end || (seconds ? first.start + seconds * 1000 : first.start),
          exercises,
        };
      }
      day.activities.push(...d.acts);
      days++;
    }
    return days;
  }

  /* ---------- Screens ---------- */

  function settingsCard() {
    return `<section class="card">
      <h2>Switching from another app?</h2>
      <p class="muted small">Bring your workout history from Hevy, Strong, Lyfta, FitNotes or a spreadsheet. Nothing you've already logged here gets changed.</p>
      <div class="btn-row"><button class="btn" data-action="import-open">${icon('upload')}Import workouts</button></div>
    </section>`;
  }

  function openSheet(error = '') {
    openModal(`<h2>Import workouts</h2>
      <p class="muted small">First export your history as a <strong>CSV file</strong> from your old app, then choose it here.</p>
      <ul class="session-list import-how">
        <li><span><strong>Hevy</strong><br><span class="muted small">Profile → Settings → Export & Import Data → Export Workouts</span></span></li>
        <li><span><strong>Strong</strong><br><span class="muted small">Settings → Export Strong Data (or Export Workout Data) → CSV</span></span></li>
        <li><span><strong>Lyfta</strong><br><span class="muted small">Settings → export your workouts as a CSV file</span></span></li>
        <li><span><strong>FitNotes</strong><br><span class="muted small">Settings → Spreadsheet Export</span></span></li>
        <li><span><strong>Anything else</strong><br><span class="muted small">A CSV with a date, exercise, weight and reps column per set</span></span></li>
      </ul>
      <p class="form-error" id="import-error">${esc(error)}</p>
      <div class="btn-row">
        <label class="btn primary" for="import-csv">${icon('upload')}Choose file</label>
        <input type="file" id="import-csv" accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values" hidden>
      </div>
      <p class="muted small">If the file came by email, save it to your phone's Files first.</p>`);
  }

  const fmtD = d => d ? parseYmd(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  function previewSheet() {
    const { parsed, unit } = pending;
    const p = pending.plan = plan(parsed, unit);
    const added = [...p.added.keys()];
    const nothing = !p.workouts && !p.activities;
    openModal(`<h2>Import from ${esc(parsed.source)}</h2>
      ${!parsed.unitKnown ? `<div class="set-label">Your weights in that app were in</div>
        <div class="seg">${['kg', 'lb'].map(u => `<button class="${unit === u ? 'active' : ''}" data-action="import-unit" data-unit="${u}">${u}</button>`).join('')}</div>
        <p class="muted small">${esc(parsed.source)} doesn't say in the file. We'll convert lb to kg.</p>` : ''}
      <div class="stats" style="margin-top:14px">
        ${tile(p.workouts, `workout${p.workouts === 1 ? '' : 's'}`)}
        ${tile(p.activities, `activit${p.activities === 1 ? 'y' : 'ies'}`)}
        ${tile(p.matched.size + p.added.size, 'exercises')}
      </div>
      ${p.from ? `<p class="small">${fmtD(p.from)} – ${fmtD(p.to)}</p>` : ''}
      ${p.matched.size ? `<p class="muted small">${p.matched.size} exercise${p.matched.size === 1 ? '' : 's'} matched to ours, so your history and records carry on.</p>` : ''}
      ${added.length ? `<p class="muted small">${added.length} will be added as your own exercise${added.length === 1 ? '' : 's'}: ${esc(added.slice(0, 12).join(', '))}${added.length > 12 ? ` and ${added.length - 12} more` : ''}.</p>` : ''}
      ${p.skippedDays ? `<p class="muted small">${p.skippedDays === 1 ? "1 day already has a workout here, so we'll leave that day as it is."
        : `${p.skippedDays} days already have workouts here, so we'll leave those days as they are.`}</p>` : ''}
      <div class="btn-row">
        ${nothing ? `<p class="small">Nothing new to import: everything in this file is already here.</p>`
          : `<button class="btn primary block" data-action="import-go">${icon('download')}Import ${p.workouts ? `${p.workouts} workout${p.workouts === 1 ? '' : 's'}` : `${p.activities} activit${p.activities === 1 ? 'y' : 'ies'}`}</button>`}
      </div>`);
  }

  function readFile(file) {
    if (file.size > 30 * 1024 * 1024) { openSheet('That file is too big (over 30 MB).'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parse(String(reader.result));
        pending = { parsed, unit: 'kg' };
        previewSheet();
        if (typeof track === 'function') track('import_previewed', { source: parsed.source, workouts: parsed.workouts.length, unit_known: parsed.unitKnown });
      } catch (e) {
        openSheet(e.message);
        if (typeof track === 'function') track('import_failed', { reason: e.message.slice(0, 80) });
      }
    };
    reader.onerror = () => openSheet("Couldn't read that file.");
    reader.readAsText(file);
  }

  Object.assign(actions, {
    'import-open'() { openSheet(); },
    'import-unit'({ unit }) { if (pending) { pending.unit = unit === 'lb' ? 'lb' : 'kg'; previewSheet(); } },
    'import-go'() {
      if (!pending || !pending.plan) return;
      const p = pending.plan, source = pending.parsed.source;
      const days = apply(p);
      save(); closeModal();
      pending = null;
      ui.tab = 'history'; ui.calMonth = (p.to || todayStr()).slice(0, 7);
      render();
      toast(`Imported ${p.workouts} workout${p.workouts === 1 ? '' : 's'}${p.activities ? ` and ${p.activities} activit${p.activities === 1 ? 'y' : 'ies'}` : ''}`);
      if (typeof track === 'function') track('data_imported', { source, workouts: p.workouts, activities: p.activities, days, matched: p.matched.size, added: p.added.size });
    },
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'import-csv' && e.target.files[0]) { readFile(e.target.files[0]); e.target.value = ''; }
  });

  return { settingsCard, parse, plan, apply, _match: (n) => matchExercise(n, exerciseIndex()), _parseDate: parseDate, _parseDuration: parseDuration };
})();
