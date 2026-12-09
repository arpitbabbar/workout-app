'use strict';

/* =====================================================================
   Account + cloud sync (Supabase).
   The app still saves everything on the device first and works offline.
   When you're signed in, changes are copied to your account and pulled
   onto your other devices. Each day / routine / exercise / settings is
   one row, so two devices only clash if they edit the same thing.
   ===================================================================== */

const SUPABASE_URL = 'https://vjvjudjauvzcnifxczds.supabase.co';
// Public "publishable" key. It's meant to be in the app: the database rules
// (Row Level Security) make sure people can only see their own data.
const SUPABASE_KEY = 'sb_publishable_1-w-5bjYv3acWAokZNbZfA_kK1Zyl-l';
const SYNC_KEY = 'workout-tracker-sync';
const PAGE = 1000;

const Cloud = (() => {
  const db = window.__cloudClient || (window.supabase && window.supabase.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'workout-tracker-auth' },
    })
    : null);

  let user = null;
  let status = 'idle';          // idle | syncing | offline | error
  let errorMsg = '';
  let reportedError = '';
  let running = false, again = false, debounce = null, retry = null, pendingRender = false;
  let loginEmail = '';
  let meta = loadMeta();

  /* ---------- What's been synced (kept on this device) ---------- */

  function blankMeta(userId = null) {
    // hashes: fingerprint of each row as last synced · dirty: rows changed here since (with the time)
    return { userId, hashes: {}, dirty: {}, cursor: null, lastSync: null };
  }
  function loadMeta() {
    try { return { ...blankMeta(), ...JSON.parse(localStorage.getItem(SYNC_KEY)) }; }
    catch (e) { return blankMeta(); }
  }
  function saveMeta() {
    try { localStorage.setItem(SYNC_KEY, JSON.stringify(meta)); } catch (e) { /* storage full */ }
  }

  // Same text for the same data, whatever order the fields are in (the database reorders them)
  function canon(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
    if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
    return `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  }
  // Short fingerprint of a text (cyrb53)
  function hash(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  const fingerprint = data => hash(canon(data));

  // The app's data, split into rows: "kind|key" → { kind, key, data, h }
  function records(s) {
    const m = new Map();
    const add = (kind, key, data) => m.set(`${kind}|${key}`, { kind, key, data, h: fingerprint(data) });
    add('settings', 'main', s.settings);
    s.exercises.forEach(e => add('exercise', e.id, e));
    s.templates.forEach(t => add('template', t.id, t));
    Object.entries(s.days).forEach(([date, day]) => add('day', date, day));
    return m;
  }

  function applyRow(kind, key, data) {
    if (kind === 'settings') { if (data) state.settings = data; return; }
    if (kind === 'day') { if (data) state.days[key] = data; else delete state.days[key]; return; }
    const list = kind === 'exercise' ? state.exercises : state.templates;
    const i = list.findIndex(x => x.id === key);
    if (!data) { if (i >= 0) list.splice(i, 1); }
    else if (i >= 0) list[i] = data;
    else list.push(data);
  }

  // Note which rows changed on this device since the last sync (and when)
  function markDirty() {
    const cur = records(state), now = Date.now();
    // Before the first sync on a device, the account's copy wins any clash
    const when = meta.cursor ? now : 0;
    for (const [k, r] of cur) if (meta.hashes[k] !== r.h && !(k in meta.dirty)) meta.dirty[k] = when;
    for (const k in meta.hashes) if (!cur.has(k) && !(k in meta.dirty)) meta.dirty[k] = when;
    for (const k in meta.dirty) {
      const r = cur.get(k);
      if (r ? meta.hashes[k] === r.h : !(k in meta.hashes)) delete meta.dirty[k]; // changed back
    }
  }

  // One row from the account → this device. Returns true if the data changed.
  function pullRow(r) {
    const k = `${r.kind}|${r.key}`;
    if (k in meta.dirty) {
      if ((r.edited_at || Date.parse(r.updated_at)) <= meta.dirty[k]) return false; // our newer edit wins; sent below
    } else if (r.deleted ? !(k in meta.hashes) : meta.hashes[k] === fingerprint(r.data)) {
      return false; // already have it
    }
    applyRow(r.kind, r.key, r.deleted ? null : r.data);
    if (r.deleted) delete meta.hashes[k]; else meta.hashes[k] = fingerprint(r.data);
    delete meta.dirty[k];
    return true;
  }

  /* ---------- Sync ---------- */

  async function sync() {
    if (!db || !user) return;
    if (running) { again = true; return; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    running = true;
    clearTimeout(retry);
    setStatus('syncing');
    try {
      if (!meta.cursor && !localStorage.getItem(`${STORE_KEY}-before-sync`)) {
        // Safety copy of this device's data before it's merged with the account for the first time
        localStorage.setItem(`${STORE_KEY}-before-sync`, JSON.stringify(state));
      }
      markDirty();

      // 1. Get what changed in the account (a little overlap so nothing slips through)
      const since = meta.cursor ? new Date(Date.parse(meta.cursor) - 10000).toISOString() : '1970-01-01T00:00:00Z';
      let cursor = meta.cursor, changed = false;
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await db.from('records').select('kind,key,data,deleted,edited_at,updated_at')
          .gte('updated_at', since).order('updated_at').range(from, from + PAGE - 1);
        if (error) throw error;
        for (const r of data) {
          if (pullRow(r)) changed = true;
          if (!cursor || Date.parse(r.updated_at) > Date.parse(cursor)) cursor = r.updated_at;
        }
        if (data.length < PAGE) break;
      }
      if (changed) {
        state = normalizeState(state);
        localStorage.setItem(STORE_KEY, JSON.stringify(state));
        markDirty(); // in case defaults were filled back in
      }

      // 2. Send what changed here
      const cur = records(state);
      const rows = Object.keys(meta.dirty).map(k => {
        const r = cur.get(k), sep = k.indexOf('|'), edited_at = meta.dirty[k] || Date.now();
        return r
          ? { k, h: r.h, row: { user_id: user.id, kind: r.kind, key: r.key, data: JSON.parse(JSON.stringify(r.data)), deleted: false, edited_at } }
          : { k, h: null, row: { user_id: user.id, kind: k.slice(0, sep), key: k.slice(sep + 1), data: null, deleted: true, edited_at } };
      });
      for (let i = 0; i < rows.length; i += 500) {
        const chunk = rows.slice(i, i + 500);
        const { error } = await db.from('records').upsert(chunk.map(x => x.row), { onConflict: 'user_id,kind,key' });
        if (error) throw error;
        for (const x of chunk) {
          if (x.h) meta.hashes[x.k] = x.h; else delete meta.hashes[x.k];
          delete meta.dirty[x.k];
        }
      }

      meta.cursor = cursor || new Date(0).toISOString();
      meta.lastSync = Date.now();
      saveMeta();
      setStatus('idle');
      if (changed) refresh();
      if (typeof Teams !== 'undefined') Teams.afterSync();
    } catch (e) {
      saveMeta();
      errorMsg = (e && e.message) || String(e);
      setStatus(!navigator.onLine || /fetch|network|load failed/i.test(errorMsg) ? 'offline' : 'error');
      if (status === 'error' && errorMsg !== reportedError) { reportedError = errorMsg; track('sync_failed', { message: errorMsg.slice(0, 200) }); }
      retry = setTimeout(sync, 30000);
    } finally {
      running = false;
      if (again) { again = false; sync(); }
    }
  }

  // Called by save(): sync a couple of seconds after you stop typing
  function changed() {
    if (!user) return;
    clearTimeout(debounce);
    debounce = setTimeout(() => { markDirty(); saveMeta(); sync(); }, 2500);
  }

  // Redraw with new data, but never while you're typing or have a sheet open
  function refresh() {
    const a = document.activeElement;
    const busy = !modal.classList.contains('hidden') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    if (busy) { pendingRender = true; return; }
    pendingRender = false;
    render();
  }

  function setStatus(s) {
    status = s;
    const el = document.getElementById('sync-status');
    if (el) el.innerHTML = statusText();
  }

  function ago(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return new Date(ms).toLocaleDateString();
  }

  function statusText() {
    const waiting = Object.keys(meta.dirty).length;
    const line = (ic, text, cls = '') => `<span class="sync-line"><span class="${cls}">${icon(ic)}</span><span>${text}</span></span>`;
    if (status === 'syncing') return line('refresh-cw', 'Syncing…');
    if (status === 'offline') return line('wifi-off', `Offline${waiting ? `: ${waiting} change${waiting > 1 ? 's' : ''} will sync when you're back online` : ''}`);
    if (status === 'error') return line('triangle-alert', `Couldn't sync (${esc(errorMsg)}). Trying again soon.`, 'bad');
    if (waiting) return line('clock', `${waiting} change${waiting > 1 ? 's' : ''} waiting to sync`);
    return meta.lastSync ? line('circle-check', `Synced · ${ago(meta.lastSync)}`, 'ok') : line('clock', 'Not synced yet');
  }

  /* ---------- Signing in and out ---------- */

  function setUser(u) {
    const was = user && user.id;
    user = u;
    if (u && meta.userId !== u.id) { meta = blankMeta(u.id); saveMeta(); }
    if ((u && u.id) !== was && typeof Analytics !== 'undefined') {
      if (u) Analytics.identify(u); else if (was) Analytics.reset();
    }
    if ((u && u.id) !== was) {
      refresh();
      if (u) sync();
    }
  }

  async function init() {
    if (!db) return;
    db.auth.onAuthStateChange((event, session) => {
      // Run outside the auth callback (Supabase advises not to call it from inside)
      setTimeout(() => setUser(session ? session.user : null), 0);
    });
    const { data } = await db.auth.getSession();
    setUser(data && data.session ? data.session.user : null);

    window.addEventListener('online', () => sync());
    window.addEventListener('offline', () => setStatus('offline'));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
    setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 120000);
    setInterval(() => {
      if (pendingRender) refresh();
      if (status === 'idle' && document.getElementById('sync-status')) setStatus('idle'); // keep "x min ago" fresh
    }, 3000);
  }

  function renderCard() {
    if (!db) {
      return `<section class="card"><h2>Account & sync</h2>
        <p class="muted small">Signing in needs an internet connection. Open the app while online to sign in.</p></section>`;
    }
    if (!user) {
      return `<section class="card"><h2>Account & sync</h2>
        <p class="muted small">Sign in to keep your workouts safe in the cloud and have them on all your devices: phone, laptop, or a new phone. The app keeps working offline.</p>
        <div class="btn-row"><button class="btn primary" data-action="login-start">Sign in with email</button></div></section>`;
    }
    return `<section class="card"><h2>Account & sync</h2>
      <p class="small">Signed in as <strong>${esc(user.email)}</strong></p>
      <div class="muted small" id="sync-status">${statusText()}</div>
      <div class="btn-row">
        <button class="btn" data-action="sync-now">Sync now</button>
        <button class="btn ghost" data-action="sign-out">Sign out</button>
      </div></section>`;
  }

  function loginEmailSheet(error = '') {
    openModal(`<h2>Sign in</h2>
      <p class="muted small">We'll email you a code. No password needed. New here? This creates your account.</p>
      <form id="login-email-form">
        <label class="field"><span>Email</span>
          <input type="email" name="email" required autocomplete="email" inputmode="email" placeholder="you@example.com" value="${esc(loginEmail)}"></label>
        <p class="form-error" id="login-error">${esc(error)}</p>
        <div class="btn-row"><button class="btn primary" type="submit">Send code</button></div>
      </form>
      <p class="muted small">By signing in you agree to the <a href="privacy.html" target="_blank" rel="noopener">privacy policy</a>.</p>`);
  }

  function loginCodeSheet() {
    openModal(`<h2>Check your email</h2>
      <p class="muted small">Type the code we sent to <strong>${esc(loginEmail)}</strong>. It can take a minute; check spam too.</p>
      <form id="login-code-form">
        <label class="field"><span>Code</span>
          <input class="code-input" name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" placeholder="123456"></label>
        <p class="form-error" id="login-error"></p>
        <div class="btn-row">
          <button class="btn primary" type="submit">Sign in</button>
          <button class="btn ghost" type="button" data-action="login-start">Use another email</button>
        </div>
      </form>`);
    setTimeout(() => { const i = modalBody.querySelector('.code-input'); if (i) i.focus(); }, 50);
  }

  function friendlyError(error) {
    const msg = (error && error.message) || String(error);
    if (/rate limit|too many|429/i.test(msg)) return 'Too many tries. Please wait a few minutes and try again.';
    if (/expired|invalid/i.test(msg)) return "That code didn't work. Check it, or ask for a new one.";
    if (/fetch|network/i.test(msg)) return "Couldn't reach the server. Check your internet.";
    return msg;
  }

  function showError(msg) {
    const el = document.getElementById('login-error');
    if (el) el.textContent = msg;
  }

  document.addEventListener('submit', async e => {
    const form = e.target;
    if (form.id === 'login-email-form') {
      loginEmail = form.email.value.trim().toLowerCase();
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'Sending…';
      const { error } = await db.auth.signInWithOtp({ email: loginEmail, options: { shouldCreateUser: true } });
      if (error) { btn.disabled = false; btn.textContent = 'Send code'; showError(friendlyError(error)); return; }
      loginCodeSheet();
    }
    if (form.id === 'login-code-form') {
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'Checking…';
      const { data, error } = await db.auth.verifyOtp({ email: loginEmail, token: form.code.value.trim(), type: 'email' });
      if (error) { btn.disabled = false; btn.textContent = 'Sign in'; showError(friendlyError(error)); return; }
      closeModal();
      toast('Signed in. Syncing your data…');
      setUser(data.user);
      track('signed_in', { during_setup: !state.settings.setupDone, had_local_data: Object.keys(state.days).length > 0 });
    }
  });

  async function signOut() {
    if (!user) return;
    if (Object.keys(meta.dirty).length || debounce) { clearTimeout(debounce); markDirty(); await sync(); }
    const waiting = Object.keys(meta.dirty).length;
    if (waiting && !confirm(`${waiting} change${waiting > 1 ? 's' : ''} haven't synced yet (are you offline?). Sign out anyway? They'll stay on this device.`)) return;
    const wipe = confirm('Also remove your workouts from THIS device when signing out?\n\nOK = remove them here (they stay safe in your account)\nCancel = keep them here');
    track('signed_out', { wiped_device: wipe });
    await db.auth.signOut({ scope: 'local' });
    if (typeof Analytics !== 'undefined') Analytics.reset();
    meta = blankMeta(); saveMeta();
    user = null;
    if (typeof Teams !== 'undefined') Teams.reset();
    if (wipe) {
      state = defaultState();
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    }
    render();
    toast('Signed out');
  }

  async function deleteAccount() {
    if (!user) return;
    if (!confirm(`Delete your account (${user.email}) and everything saved in it? You'll also leave your teams. This cannot be undone.\n\nThe data on this device stays until you erase it below.`)) return;
    const { error } = await db.rpc('delete_my_account');
    if (error) { alert(`Couldn't delete the account: ${friendlyError(error)}`); return; }
    track('account_deleted');
    await db.auth.signOut({ scope: 'local' });
    if (typeof Analytics !== 'undefined') Analytics.reset();
    meta = blankMeta(); saveMeta();
    user = null;
    if (typeof Teams !== 'undefined') Teams.reset();
    render();
    toast('Account deleted');
  }

  /* ---------- Feedback (saved in the database, read in Supabase → Table Editor → feedback) ---------- */

  const MOODS = [['love', '😍'], ['good', '🙂'], ['meh', '😐'], ['bad', '😕']];

  function feedbackCard() {
    return `<section class="card"><h2>Feedback</h2>
      <p class="muted small">Something you love, something annoying, or something missing? Tell us. We read everything.</p>
      <div class="btn-row"><button class="btn primary" data-action="feedback-open">Send feedback</button></div></section>`;
  }

  function feedbackSheet() {
    openModal(`<h2>Send feedback</h2>
      <form id="feedback-form">
        <p class="muted small">How do you feel about the app so far?</p>
        <div class="chips mood">${MOODS.map(([v, e]) => `<label class="chip"><input type="radio" name="mood" value="${v}" hidden>${e}</label>`).join('')}</div>
        <label class="field"><span>Your message</span>
          <textarea name="message" rows="5" required maxlength="4000" placeholder="What should we add, fix or change?"></textarea></label>
        <p class="form-error" id="feedback-error"></p>
        <div class="btn-row"><button class="btn primary" type="submit">Send</button></div>
      </form>`);
  }

  document.addEventListener('change', e => {
    if (e.target.name === 'mood') e.target.closest('.mood').querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.contains(e.target)));
  });

  document.addEventListener('submit', async e => {
    if (e.target.id !== 'feedback-form') return;
    const f = e.target, btn = f.querySelector('button[type=submit]');
    if (!db) { document.getElementById('feedback-error').textContent = 'Sending needs internet. Please try again when you are online.'; return; }
    btn.disabled = true; btn.textContent = 'Sending…';
    const { error } = await db.from('feedback').insert({
      user_id: user ? user.id : null,
      name: state.settings.name || null,
      mood: (f.mood && f.mood.value) || null,
      message: f.message.value.trim(),
      app_version: String(typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''),
      device: navigator.userAgent.slice(0, 300),
    });
    if (error) {
      btn.disabled = false; btn.textContent = 'Send';
      document.getElementById('feedback-error').textContent = friendlyError(error);
      return;
    }
    closeModal();
    toast('Thanks! Feedback sent');
    track('feedback_sent', { mood: (f.mood && f.mood.value) || null });
  });

  Object.assign(actions, {
    'feedback-open'() { feedbackSheet(); },
    'login-start'() { loginEmailSheet(); },
    'sync-now'() { markDirty(); sync(); },
    'sign-out'() { signOut(); },
    'delete-account'() { deleteAccount(); },
  });

  return {
    init, changed, renderCard, feedbackCard, sync,
    get signedIn() { return !!user; },
    get email() { return user ? user.email : ''; },
    get userId() { return user ? user.id : null; },
    get available() { return !!db; },
    get db() { return db; },
    // For tests
    _meta: () => meta, _records: records,
  };
})();

Cloud.init();
