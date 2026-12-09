'use strict';

/* =====================================================================
   Usage stats and crash reports (PostHog), so we can see which features
   get used during the beta and fix errors. Never sends notes, workout
   names, routine names or the email address.
   Off on localhost unless the address ends with ?analytics=1.
   People can switch it off in Settings (synced with their account).
   ===================================================================== */

const Analytics = (() => {
  const KEY = 'phc_y2xTQqBRLiExoA4nnBgb9A3DR9WK4oWYuaja6xVgzzfm'; // public by design, like the Supabase key
  const HOST = 'https://us.i.posthog.com';

  const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const wanted = !local || /[?&]analytics=1\b/.test(location.search);
  const ph = wanted && typeof posthog !== 'undefined' && posthog.init ? posthog : null;
  const sent = []; // what was tracked (for tests)
  let identified = false;

  const off = () => !!state.settings.noAnalytics;
  const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  if (ph) {
    try {
      ph.init(KEY, {
        api_host: HOST,
        persistence: 'localStorage',
        person_profiles: 'identified_only',
        capture_pageview: false,      // one-page app: we send screen_viewed instead
        capture_pageleave: false,
        autocapture: false,           // only the named events below
        capture_dead_clicks: false,
        enable_heatmaps: false,
        capture_performance: false,
        disable_session_recording: true,
        capture_exceptions: true,     // crash reports → PostHog Error tracking
      });
      ph.register({ app_version: typeof APP_VERSION !== 'undefined' ? APP_VERSION : 1, installed: installed() });
      if (off()) ph.opt_out_capturing();
    } catch (e) { /* analytics must never break the app */ }
  }

  function track(event, props) {
    if (off()) return;
    sent.push([event, props || {}]);
    if (ph) try { ph.capture(event, props); } catch (e) { /* ignore */ }
  }

  const personProps = () => ({ name: state.settings.name || null, weekly_goal: state.settings.weeklyGoal || null });

  // Link events to the account id (never the email)
  function identify(user) {
    if (!ph || !user) return;
    try {
      ph.identify(user.id, personProps());
      ph.register({ signed_in: true });
      identified = true;
    } catch (e) { /* ignore */ }
  }

  function reset() {
    identified = false;
    if (ph) try { ph.reset(); ph.register({ signed_in: false }); } catch (e) { /* ignore */ }
  }

  function setEnabled(on) {
    state.settings.noAnalytics = !on;
    save();
    if (!ph) return;
    try { if (on) ph.opt_in_capturing(); else ph.opt_out_capturing(); } catch (e) { /* ignore */ }
  }

  // Keep PostHog in line with the setting (it may arrive from another device)
  function applySetting() {
    if (!ph) return;
    try {
      if (off() && !ph.has_opted_out_capturing()) ph.opt_out_capturing();
      else if (!off() && ph.has_opted_out_capturing()) ph.opt_in_capturing();
    } catch (e) { /* ignore */ }
  }

  function settingsCard() {
    return `<section class="card"><h2>📊 Usage stats</h2>
      <label class="check-row"><input type="checkbox" id="analytics-toggle"${off() ? '' : ' checked'}>
        <span>Share usage stats and crash reports</span></label>
      <p class="muted small">Helps us see which features get used and fix problems. We never see your notes, and your email is never sent.
        <a href="privacy.html#analytics" target="_blank" rel="noopener">Details</a></p></section>`;
  }

  /* ---------- What we track ---------- */

  const opened = () => {
    const days = Object.values(state.days);
    return {
      setup_done: !!state.settings.setupDone,
      days_logged: days.length,
      workouts_logged: days.filter(d => d.workout && d.workout.exercises.length).length,
      routines: state.templates.length,
    };
  };

  function setsDone(w) {
    return w.exercises.reduce((n, e) => n + e.sets.filter(s => s.done || s.reps > 0).length, 0);
  }

  // Buttons: action name → [event, properties]. `pre` runs before the button's own code.
  const EVENTS = {
    'nav': a => ['screen_viewed', { screen: a.tab }],
    'start-workout': () => ['workout_started', { from: 'blank' }],
    'start-template': () => ['workout_started', { from: 'routine' }],
    'repeat-workout': () => ['workout_started', { from: 'repeat' }],
    'repeat-today': () => ['workout_started', { from: 'repeat_past_day' }],
    'save-template': () => ['routine_saved'],
    'pick-exercise': a => ['exercise_added', { exercise: a.id, custom: String(a.id).startsWith('c-') }],
    'toggle-done': {
      pre: a => { const w = currentWorkout(); return !!(w && w.exercises[a.ei].sets[a.si].done); },
      post: (a, wasDone) => {
        const w = currentWorkout(), ex = w && w.exercises[a.ei], s = ex && ex.sets[a.si];
        return !wasDone && s && s.done ? ['set_done', { exercise: ex.exId, kg: s.kg, reps: s.reps, set_type: s.type || 'normal', unit: exUnit(exById(ex.exId)) }] : null;
      },
    },
    'use-suggestion': () => ['suggestion_used'],
    'step': a => ['stepper_used', { field: a.f }],
    'undo': () => ['undo_used'],
    'hold-start': () => ['hold_timer_started'],
    'timer-skip': () => ['rest_skipped'],
    'quick-kg': () => ['quick_weight_used'],
    'add-warmups': () => ['warmups_added'],
    'open-plates': () => ['plates_opened'],
    'exercise-info': a => ['exercise_info_viewed', { exercise: a.id }],
    'move-exercise': () => ['exercise_reordered'],
    'finish-workout': () => {
      const w = currentWorkout();
      return w && w.finishedAt ? ['workout_finished', {
        exercises: w.exercises.length, sets: setsDone(w), minutes: w.duration || null, today: ui.date === todayStr(),
      }] : null;
    },
    'share-card': () => ['summary_shared'],
    'pick-activity-type': a => ['activity_form_opened', { type: a.type }],
    'heat-days': a => ['heat_map_range', { days: Number(a.days) }],
    'export': () => ['backup_downloaded'],
    'reset': {
      pre: () => Object.keys(state.days).length,
      post: (a, before) => (before && !Object.keys(state.days).length ? ['data_erased', { days: before }] : null),
    },
    'login-start': () => ['sign_in_started'],
    'feedback-open': () => ['feedback_opened'],
    'ob-install': () => ['install_prompt_used'],
  };

  for (const [name, spec] of Object.entries(EVENTS)) {
    const fn = actions[name];
    if (!fn) continue;
    const { pre, post } = typeof spec === 'function' ? { post: spec } : spec;
    actions[name] = function (args = {}) {
      let before;
      try { before = pre ? pre(args) : undefined; } catch (e) { /* ignore */ }
      const result = fn.call(this, args);
      const after = () => {
        try { const ev = post(args, before); if (ev) track(ev[0], ev[1]); } catch (e) { /* ignore */ }
      };
      if (result && typeof result.then === 'function') result.then(after, () => {}); else after();
      return result;
    };
  }

  // Forms (these run after the app has saved the form)
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.id === 'activity-form') {
      const fd = new FormData(f);
      track(f.dataset.id ? 'activity_edited' : 'activity_logged', { type: f.dataset.type, minutes: num(fd.get('duration')), intensity: fd.get('intensity') });
    }
    if (f.id === 'exercise-form') track('exercise_created');
    if (f.id === 'ex-settings-form') track('exercise_settings_saved');
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'analytics-toggle') {
      if (!t.checked) track('analytics_turned_off');
      setEnabled(t.checked);
      if (t.checked) track('analytics_turned_on');
      toast(t.checked ? 'Usage stats on. Thank you 🙏' : 'Usage stats off');
    }
    if (t.dataset.field === 'day-steps' && num(t.value) > 0) track('steps_logged', { steps: num(t.value), today: ui.date === todayStr() });
    if (t.dataset.field === 'setting-goal' || t.dataset.field === 'setting-name') {
      if (t.dataset.field === 'setting-goal') track('weekly_goal_changed', { weekly_goal: state.settings.weeklyGoal });
      if (identified && ph) try { ph.setPersonProperties(personProps()); } catch (err) { /* ignore */ }
    }
  });

  // An "open" = a fresh start, or coming back after 30+ minutes away (phones keep apps in memory)
  let hiddenAt = null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    applySetting();
    if (hiddenAt && Date.now() - hiddenAt > 30 * 60000) track('app_opened', { ...opened(), resumed: true });
    hiddenAt = null;
  });
  // Sign-in may have been restored before this file loaded
  if (typeof Cloud !== 'undefined' && Cloud.userId) identify({ id: Cloud.userId });
  track('app_opened', opened());

  return {
    track, identify, reset, settingsCard, applySetting,
    get enabled() { return !!ph && !off(); },
    _sent: sent,
  };
})();
