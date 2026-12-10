'use strict';

/* =====================================================================
   First-time setup (name, body weight, weekly goal, sign in, install)
   and the "What's new" note after updates.
   ===================================================================== */

const APP_VERSION = 8;
// [icon name from icons.js, text]
const WHATS_NEW = {
  2: [
    ['cloud', 'Sign in to keep your workouts safe and on all your devices'],
    ['target', 'Weekly goal ring on the Log tab'],
    ['repeat', 'Repeat a past workout in one tap'],
    ['arrow-up', 'Reorder exercises in a workout'],
    ['message-circle', 'Send feedback from Settings'],
  ],
  3: [
    ['plus', 'Big − / + buttons for weight and reps: no keyboard needed'],
    ['circle-check', 'One tap on ✓ logs the grey numbers, then it jumps to your next set'],
    ['smartphone', 'The screen stays on during a workout (switch it off in Settings)'],
    ['timer', 'Bigger rest timer with −15 / +30'],
    ['undo-2', 'Deleted something by mistake? Tap Undo'],
  ],
  4: [
    ['timer', 'Timed exercises: plank, wall sit and dead hang in seconds, with a built-in hold timer'],
    ['dumbbell', "Carries in metres: farmer's walk, suitcase carry, sled push"],
    ['sliders-horizontal', 'Any exercise can be switched to seconds or metres in its settings'],
  ],
  5: [
    ['users', 'Teams: make a team, share the invite link on WhatsApp, and see who is active on the most days each week'],
    ['crown', "Last week's winner gets a crown"],
    ['hand-heart', 'Cheer friends on the days they work out'],
    ['globe', 'Optional Everyone board: see how you rank against everyone using the app'],
  ],
  6: [
    ['sparkles', 'A fresh new look: cleaner screens, proper icons and far fewer emojis'],
    ['settings', 'Make it yours: pick dark, light or auto, and your accent colour in Settings → Look'],
  ],
  7: [
    ['upload', 'Switching from Hevy, Strong, Lyfta or FitNotes? Bring your whole workout history: Settings → Import workouts'],
  ],
  8: [
    ['corner-down-right', 'Drop sets: tap Drop set under an exercise. They sit under their set as i, ii, iii and start about 20% lighter'],
  ],
};
// Short list for existing users going through setup for the first time
const WELCOME_BACK = [
  ['cloud', 'Sign in to keep your workouts safe and on all your devices'],
  ['target', 'Weekly goal ring on the Log tab'],
  ['plus', 'Big − / + buttons and one-tap sets: faster logging at the gym'],
  ['repeat', 'Repeat a past workout, reorder exercises, undo mistakes'],
  ['message-circle', 'Send feedback from Settings'],
  ['users', 'Teams: a weekly leaderboard with friends, plus cheers'],
];
// Everything new since the version someone last saw
const newSince = seen => Object.keys(WHATS_NEW).map(Number).filter(v => v > seen && v <= APP_VERSION)
  .sort((a, b) => a - b).flatMap(v => WHATS_NEW[v]);

const Welcome = (() => {
  let step = null;
  let installPrompt = null;
  let tracked = null;

  // Android / desktop Chrome can show their own "Install app" dialog
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });

  const hasData = () => Object.keys(state.days).length > 0 || state.templates.length > 0;
  const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const cloudReady = () => typeof Cloud !== 'undefined' && Cloud.available;
  const signedIn = () => typeof Cloud !== 'undefined' && Cloud.signedIn;
  const platform = () => {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return 'desktop';
  };

  function steps() {
    const list = [hasData() ? 'new' : 'hello', 'you', 'goal', 'account'];
    if (!installed()) list.push('install');
    return list;
  }
  const current = () => { const s = steps(); return s.includes(step) ? step : s[0]; };

  function go(next) { step = next; render(); window.scrollTo(0, 0); }
  function next() {
    const s = steps(), i = s.indexOf(current());
    if (i + 1 < s.length) go(s[i + 1]); else finish();
  }
  function back() {
    const s = steps(), i = s.indexOf(current());
    if (i > 0) go(s[i - 1]);
  }

  function finish() {
    state.settings.setupDone = true;
    state.settings.seenVersion = APP_VERSION;
    save();
    track('onboarding_completed', { weekly_goal: state.settings.weeklyGoal || null, signed_in: signedIn(), installed: installed(), existing_user: hasData() });
    ui.tab = 'today'; ui.date = todayStr();
    render(); window.scrollTo(0, 0);
    toast(`You're all set${state.settings.name ? `, ${state.settings.name}` : ''}`);
  }

  function frame(body, { showBack = true } = {}) {
    const s = steps(), i = s.indexOf(current());
    return `<div class="welcome">
      <div class="welcome-top">
        ${showBack && i > 0 ? `<button class="btn ghost small" data-action="ob-back">‹ Back</button>` : '<span></span>'}
        <div class="welcome-dots">${s.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div>
        <span></span>
      </div>
      ${body}
    </div>`;
  }

  const views = {
    hello: () => frame(`
      <div class="welcome-hero">
        <img src="icon.svg" alt="" class="welcome-logo">
        <h1>Workout Tracker</h1>
        <p class="muted">Log your training in seconds and watch yourself get stronger.</p>
      </div>
      <ul class="welcome-list">
        <li><span>${icon('dumbbell')}</span>Weights, sports, runs and steps</li>
        <li><span>${icon('trending-up')}</span>Progress charts, PRs and a muscle heat map</li>
        <li><span>${icon('users')}</span>Train with friends and compete weekly</li>
      </ul>
      <div class="welcome-actions">
        <button class="btn primary" data-action="ob-next">Get started</button>
        ${cloudReady() ? `<button class="btn ghost" data-action="ob-login">I already have an account</button>` : ''}
      </div>`),

    new: () => frame(`
      <div class="welcome-hero">
        <h1>What's new</h1>
        <p class="muted">A few new things, and 30 seconds of setup to get the most out of them.</p>
      </div>
      <ul class="welcome-list">${WELCOME_BACK.map(([ic, text]) => `<li><span>${icon(ic)}</span>${esc(text)}</li>`).join('')}</ul>
      <div class="welcome-actions"><button class="btn primary" data-action="ob-next">Let's go</button></div>`),

    you: () => frame(`
      <div class="welcome-hero"><h1>About you</h1></div>
      <form id="ob-you-form">
        <label class="field"><span>Your name</span>
          <input name="name" required maxlength="30" autocomplete="given-name" placeholder="e.g. Arpit" value="${esc(state.settings.name || '')}"></label>
        <p class="muted small">Friends will see this name when you join a team.</p>
        <label class="field"><span>Body weight (kg)</span>
          <input name="bw" type="number" inputmode="decimal" step="any" min="20" max="400" required value="${state.settings.bodyWeight || ''}"></label>
        <p class="muted small">Used to estimate calories. Only you can see it.</p>
        <div class="welcome-actions"><button class="btn primary" type="submit">Continue</button></div>
      </form>`),

    goal: () => {
      const g = state.settings.weeklyGoal || 4;
      return frame(`
        <div class="welcome-hero">
          <h1>Your weekly goal</h1>
          <p class="muted">How many days a week do you want to be active?</p>
        </div>
        <div class="goal-pick">${[1, 2, 3, 4, 5, 6, 7].map(n => `<button class="chip${n === g ? ' active' : ''}" data-action="ob-goal" data-n="${n}">${n}</button>`).join('')}</div>
        <p class="muted small center">${g} day${g > 1 ? 's' : ''} a week${g >= 6 ? '. Ambitious, love it' : g <= 2 ? '. A great start' : ''}</p>
        <p class="muted small center">An active day is a workout, any sport or activity, or ${fmtNum(ACTIVE_STEPS)}+ steps.</p>
        <div class="welcome-actions"><button class="btn primary" data-action="ob-next">Continue</button></div>`);
    },

    account: () => frame(`
      <div class="welcome-hero">
        <h1>${icon('cloud')}Save your progress</h1>
        <p class="muted">Sign in so your workouts are backed up and on all your devices. You'll need it to join friends' teams too.</p>
      </div>
      ${signedIn() ? `<p class="center">${icon('circle-check', 'ink')} Signed in as <strong>${esc(Cloud.email)}</strong></p>
        <div class="welcome-actions"><button class="btn primary" data-action="ob-next">Continue</button></div>`
      : cloudReady() ? `<div class="welcome-actions">
          <button class="btn primary" data-action="login-start">Sign in with email</button>
          <button class="btn ghost" data-action="ob-next">Maybe later</button>
        </div>
        <p class="muted small center">No password: we email you a code. You can also sign in later in Settings.</p>`
      : `<p class="muted center">Signing in needs internet. You can do it later in Settings.</p>
        <div class="welcome-actions"><button class="btn primary" data-action="ob-next">Continue</button></div>`}`),

    install: () => {
      const p = platform();
      const how = {
        ios: `<ol class="steps">
            <li>Tap the <strong>Share</strong> button <span class="kbd">${icon('share')}</span> (bottom of Safari, or top right in Chrome)</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong></li>
            <li>Tap <strong>Add</strong>. Then open the app from your home screen</li>
          </ol>`,
        android: `<ol class="steps">
            <li>Tap the <strong>⋮</strong> menu (top right of Chrome)</li>
            <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong></li>
            <li>Open the app from your home screen</li>
          </ol>`,
        desktop: `<ol class="steps">
            <li>In Chrome or Edge, click the <strong>install icon</strong> at the right end of the address bar</li>
            <li>Or open the browser menu and choose <strong>Install Workout Tracker</strong></li>
          </ol>`,
      }[p];
      return frame(`
        <div class="welcome-hero">
          <h1>Add it to your home screen</h1>
          <p class="muted">It opens full-screen like a normal app and works without internet.</p>
        </div>
        ${installPrompt ? `<div class="welcome-actions"><button class="btn primary" data-action="ob-install">Install app</button></div>` : how}
        <div class="welcome-actions">
          <button class="btn${installPrompt ? ' ghost' : ' primary'}" data-action="ob-next">${installPrompt ? 'Not now' : 'Done'}</button>
        </div>`);
    },
  };

  document.addEventListener('submit', e => {
    if (e.target.id !== 'ob-you-form') return;
    const f = e.target;
    state.settings.name = f.name.value.trim();
    const bw = num(f.bw.value);
    if (bw > 0) state.settings.bodyWeight = bw;
    save();
    next();
  });

  Object.assign(actions, {
    'ob-next'() { next(); },
    'ob-back'() { back(); },
    'ob-goal'({ n }) { state.settings.weeklyGoal = Number(n); save(); render(); },
    'ob-login'() { step = 'you'; actions['login-start'](); },
    async 'ob-install'() {
      if (!installPrompt) return next();
      installPrompt.prompt();
      try { await installPrompt.userChoice; } catch (e) { /* closed */ }
      installPrompt = null;
      next();
    },
  });

  // After an update: show what changed, once
  function checkWhatsNew() {
    if (!state.settings.setupDone || (state.settings.seenVersion || 0) >= APP_VERSION) return;
    const items = newSince(state.settings.seenVersion || 1);
    state.settings.seenVersion = APP_VERSION;
    save();
    if (!items.length) return;
    track('whats_new_shown', { version: APP_VERSION });
    openModal(`<h2>What's new</h2>
      <ul class="welcome-list">${items.map(([ic, text]) => `<li><span>${icon(ic)}</span>${esc(text)}</li>`).join('')}</ul>
      <div class="btn-row"><button class="btn primary" data-action="modal-close">Got it</button></div>`);
  }

  return {
    active: () => !state.settings.setupDone,
    render: () => {
      const s = current();
      if (s !== tracked) { tracked = s; track('onboarding_step', { step: s, existing_user: hasData() }); }
      return views[s]();
    },
    checkWhatsNew,
  };
})();
