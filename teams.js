'use strict';

/* =====================================================================
   Teams, weekly leaderboards and cheers.
   Only daily TOTALS are shared (active day, workouts, activities,
   minutes, kg lifted, steps) plus your name and emoji, and only once
   you join a team or switch on the Everyone board. All the rules about
   who can see what live in the database (supabase/teams.sql).
   ===================================================================== */

const Teams = (() => {
  const KEY = 'workout-tracker-teams';
  const SHARE_DAYS = 60;            // how many recent days of totals are kept up to date
  const EMOJIS = ['💪', '🔥', '⚡', '🏋️', '🏃', '🚴', '🧘', '⚽', '🏏', '🏸', '🎾', '🏊', '🦁', '🐯', '🐺', '🦅', '🌟', '🚀'];
  const EVERYONE = 'everyone';

  let mem = load();
  let busy = false, lastFetch = 0, prompted = false, pushTimer = null, offline = false, notReady = false, seenUser = null;

  /* ---------- Saved on this device ---------- */

  function blank(userId = null) {
    // sent: day → fingerprint of the totals last sent · cache: last boards seen (shown offline)
    return { userId, sent: {}, sentAt: 0, profile: '', teams: [], sel: null, boards: {}, cheers: [], pendingJoin: null };
  }
  function load() {
    try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch (e) { return blank(); }
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* storage full */ } }

  const db = () => (typeof Cloud !== 'undefined' ? Cloud.db : null);
  const signedIn = () => typeof Cloud !== 'undefined' && Cloud.signedIn;
  const me = () => (typeof Cloud !== 'undefined' ? Cloud.userId : null);
  const sharing = () => mem.teams.length > 0 || !!state.settings.onEveryone;
  const myName = () => (state.settings.name || '').trim();
  const myEmoji = () => state.settings.emoji || '💪';

  // A different account on this device: forget the previous one's teams (keep a pending invite)
  function checkUser() {
    const id = me();
    if (id && mem.userId !== id) { mem = { ...blank(id), pendingJoin: mem.pendingJoin }; persist(); lastFetch = 0; }
    if (id !== seenUser) { seenUser = id; prompted = false; }
  }

  async function rpc(fn, args) {
    const client = db();
    if (!client) throw new Error("Couldn't reach the server. Check your internet.");
    const { data, error } = await client.rpc(fn, args);
    if (error) {
      const msg = error.message || String(error);
      throw new Error(/fetch|network|load failed/i.test(msg) ? "Couldn't reach the server. Check your internet." : msg);
    }
    return data;
  }

  /* ---------- Dates ---------- */

  function week(offset = 0) {
    const from = addDays(weekStart(todayStr()), 7 * offset);
    return { from, to: addDays(from, 6) };
  }
  const weekDays = from => Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const rangeText = w => `${fmtDate(w.from, { weekday: 'short', day: 'numeric', month: 'short' })} – ${fmtDate(w.to, { weekday: 'short', day: 'numeric', month: 'short' })}`;

  /* ---------- Sending your daily totals ---------- */

  function dayRow(date) {
    const d = getDay(date), s = dayStats(date);
    return {
      day: date,
      active: isActiveDay(date),
      workouts: d && d.workout && d.workout.exercises.length ? 1 : 0,
      activities: d ? d.activities.length : 0,
      kg: Math.round(s.volume || 0),
      minutes: Math.round(s.minutes || 0),
      steps: Math.round(s.steps || 0),
    };
  }

  async function pushProfile(force) {
    const p = JSON.stringify([myName(), myEmoji(), !!state.settings.onEveryone]);
    if (!force && p === mem.profile) return;
    await rpc('save_profile', { p_name: myName(), p_emoji: myEmoji(), p_everyone: !!state.settings.onEveryone });
    mem.profile = p; persist();
  }

  async function pushStats() {
    checkUser();
    if (!signedIn()) return;
    if (!sharing()) { if (mem.sentAt) { mem.sent = {}; mem.sentAt = 0; persist(); } return; }
    // Once a day (and the first time), send all recent days again in case the server copy is out of date
    const full = Date.now() - mem.sentAt > 86400000;
    if (full) mem.sent = {};
    const today = todayStr(), oldest = addDays(today, -(SHARE_DAYS - 1)), rows = [];
    for (let i = 0; i < SHARE_DAYS; i++) {
      const r = dayRow(addDays(today, -i)), f = JSON.stringify(r);
      if (full || mem.sent[r.day] !== f) rows.push([r, f]);
    }
    await pushProfile();
    if (rows.length) {
      await rpc('push_stats', { p_rows: rows.map(x => x[0]) });
      for (const [r, f] of rows) mem.sent[r.day] = f;
    }
    if (full) mem.sentAt = Date.now();
    for (const d in mem.sent) if (d < oldest) delete mem.sent[d];
    persist();
  }

  // After every sync (i.e. a couple of seconds after you log something)
  function afterSync() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushStats().then(() => { if (ui.tab === 'teams') refresh(true); }).catch(() => { /* tried again next sync */ });
    }, 300);
  }

  /* ---------- Fetching boards ---------- */

  const boardKey = (sel, w) => `${sel}|${w.from}`;

  async function refresh(force) {
    checkUser();
    if (!signedIn() || busy) return;
    if (!force && Date.now() - lastFetch < 30000) return;
    busy = true; lastFetch = Date.now();
    try {
      mem.teams = (await rpc('my_teams')) || [];
      if (!mem.sel || (mem.sel !== EVERYONE && !mem.teams.some(t => t.team_id === mem.sel))) {
        mem.sel = mem.teams.length ? mem.teams[0].team_id : EVERYONE;
      }
      const tw = week(0), lw = week(-1), today = todayStr();
      const get = (w) => mem.sel === EVERYONE
        ? rpc('everyone_board', { p_from: w.from, p_to: w.to, p_today: today })
        : rpc('team_board', { p_team: mem.sel, p_from: w.from, p_to: w.to, p_today: today });
      const [now, last, cheers] = await Promise.all([get(tw), get(lw), rpc('my_cheers', { p_from: tw.from })]);
      mem.boards = { [boardKey(mem.sel, tw)]: now || [], [boardKey(mem.sel, lw)]: last || [] };
      mem.cheers = cheers || [];
      offline = false; notReady = false;
      persist();
    } catch (e) {
      // The database part of teams isn't set up yet (supabase/teams.sql not run)
      notReady = /could not find the function|schema cache|does not exist/i.test(e.message);
      offline = !notReady;
    } finally {
      busy = false;
    }
    redraw();
  }

  // Redraw the Teams tab, but never while you're typing or have a sheet open
  function redraw() {
    if (ui.tab !== 'teams') return;
    const a = document.activeElement;
    if (!modal.classList.contains('hidden') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    render();
  }

  /* ---------- The Teams tab ---------- */

  function rankRows(rows) {
    // Same active days and same number of sessions = same place
    let prev = null;
    return rows.map((r, i) => {
      const s = r.workouts + r.activities;
      const rank = r.rank || (prev && prev.active_days === r.active_days && prev.s === s ? prev.rank : i + 1);
      prev = { active_days: r.active_days, s, rank };
      return { ...r, rank };
    });
  }

  const medal = rank => `<span class="rank-no${rank <= 3 ? ` r${rank}` : ''}">${rank}</span>`;
  const shownName = r => esc(r.name || 'Someone');

  const winners = rows => rankRows(rows).filter(r => r.rank === 1 && r.active_days > 0);

  function boardRow(r, days, today, kings, isTeam) {
    const set = new Set(r.active_dates || []);
    const activeToday = set.has(today);
    const sessions = r.workouts + r.activities;
    const detail = [
      r.workouts ? `${r.workouts} workout${r.workouts > 1 ? 's' : ''}` : '',
      r.activities ? `${r.activities} activit${r.activities > 1 ? 'ies' : 'y'}` : '',
      r.minutes ? `${fmtNum(r.minutes)} min` : '',
    ].filter(Boolean).join(' · ') || (r.steps ? `${fmtNum(r.steps)} steps` : 'Nothing yet this week');
    const cheer = r.is_me ? ''
      : r.cheered ? `<button class="cheer-btn done" disabled aria-label="Cheer sent">${icon('check')}</button>`
      : activeToday ? `<button class="cheer-btn" data-action="team-cheer" data-user="${esc(r.user_id)}" data-name="${esc(r.name || 'Someone')}" aria-label="Cheer ${esc(r.name || 'Someone')}">👏</button>`
      : '';
    return `<li class="board-row${r.is_me ? ' me' : ''}" data-action="team-member" data-user="${esc(r.user_id)}" data-team="${isTeam ? 1 : ''}">
      <span class="board-rank">${r.active_days ? medal(r.rank) : '<span class="rank-no">–</span>'}</span>
      <span class="board-emoji">${esc(r.emoji)}</span>
      <span class="board-main">
        <strong>${shownName(r)}${r.is_me ? ' <span class="muted small">(you)</span>' : ''}${kings.has(r.user_id) ? ` <span class="crown" title="Last week's winner">${icon('crown')}</span>` : ''}</strong>
        <span class="board-dots">${days.map((d, i) => `<i class="${set.has(d) ? 'on' : ''}${d === today ? ' today' : ''}" title="${'MTWTFSS'[i]}"></i>`).join('')}</span>
        <span class="muted small">${detail}${r.cheers ? ` · 👏 ${r.cheers}` : ''}</span>
      </span>
      <span class="board-score"><strong>${r.active_days}</strong><span class="muted small">day${r.active_days === 1 ? '' : 's'}</span></span>
      ${cheer}
    </li>`;
  }

  function renderBoard() {
    const tw = week(0), lw = week(-1), today = todayStr(), sel = mem.sel || EVERYONE;
    const isTeam = sel !== EVERYONE;
    const team = isTeam ? mem.teams.find(t => t.team_id === sel) : null;
    const rows = mem.boards[boardKey(sel, tw)];
    const last = mem.boards[boardKey(sel, lw)] || [];
    const kings = winners(last);
    const kingIds = new Set(kings.map(k => k.user_id));
    const days = weekDays(tw.from);

    const chips = `<div class="chips board-tabs">
      ${mem.teams.map(t => `<button class="chip${t.team_id === sel ? ' active' : ''}" data-action="team-select" data-id="${esc(t.team_id)}">${esc(t.team_name)}</button>`).join('')}
      <button class="chip${sel === EVERYONE ? ' active' : ''}" data-action="team-select" data-id="${EVERYONE}">${icon('globe')}Everyone</button>
    </div>`;

    let body;
    if (!rows) body = `<p class="muted small">${offline ? 'Offline. Connect to the internet to see the leaderboard.' : 'Loading…'}</p>`;
    else if (!rows.length) body = `<p class="muted small">Nobody on the board yet this week. ${state.settings.onEveryone ? '' : 'Switch on “Show me on the Everyone board” below to be the first!'}</p>`;
    else body = `<ul class="board">${rankRows(rows).map(r => boardRow(r, days, today, kingIds, isTeam)).join('')}</ul>`;

    const lastLine = kings.length
      ? `<p class="small board-last"><span class="crown">${icon('crown')}</span>Last week: <strong>${kings.map(k => `${esc(k.emoji)} ${shownName(k)}`).join(', ')}</strong> with ${kings[0].active_days} active day${kings[0].active_days > 1 ? 's' : ''}</p>`
      : '';

    const title = isTeam ? esc(team ? team.team_name : 'Team') : 'Everyone';
    const sub = isTeam
      ? `${team ? `${team.members} ${team.members === 1 ? 'person' : 'people'} · ` : ''}most active days wins`
      : 'Everyone who switched this on · most active days wins';
    const tools = isTeam && team
      ? `<div class="btn-row">
          <button class="btn primary" data-action="team-invite" data-id="${esc(team.team_id)}">${icon('user-plus')}Invite friends</button>
          <button class="btn" data-action="team-manage" data-id="${esc(team.team_id)}">${icon('settings')}Team</button>
        </div>`
      : `<label class="check-row"><input type="checkbox" data-field="team-everyone"${state.settings.onEveryone ? ' checked' : ''}>
          <span>Show me on the Everyone board<br><span class="muted small">Everyone using the app sees your name, emoji and weekly totals.</span></span></label>`;

    return `${chips}
      <section class="card">
        <div class="board-head">
          <div><h2>${title}</h2><p class="muted small">${sub}</p></div>
        </div>
        <p class="muted small board-week">This week · ${rangeText(tw)}${offline && rows ? ' · offline, last saved' : ''}</p>
        ${body}
        ${lastLine}
        ${tools}
      </section>`;
  }

  function renderCheers() {
    if (!mem.cheers.length) return '';
    const names = [...new Map(mem.cheers.map(c => [`${c.emoji}${c.name}`, c])).values()];
    const list = names.slice(0, 3).map(c => `${esc(c.emoji)} ${esc(c.name || 'Someone')}`).join(', ');
    const more = names.length > 3 ? ` and ${names.length - 3} more` : '';
    return `<section class="card cheers-card"><span class="cheers-big">👏</span>
      <span><strong>${list}${more}</strong><br><span class="muted small">cheered you on this week (${mem.cheers.length} cheer${mem.cheers.length > 1 ? 's' : ''})</span></span></section>`;
  }

  function renderSignedOut() {
    const invite = mem.pendingJoin ? `<p class="small"><strong>You've been invited to a team.</strong> Sign in to join it.</p>` : '';
    return `<section class="card teams-hero">
      <div class="teams-hero-icon">${icon('users')}</div>
      <h2>Work out together</h2>
      ${invite}
      <ul class="welcome-list">
        <li><span>${icon('trophy')}</span>A weekly leaderboard with friends: who's active on the most days</li>
        <li><span>👏</span>Cheer each other on</li>
        <li><span>${icon('lock')}</span>Teammates only see totals, never your workouts</li>
      </ul>
      <div class="btn-row"><button class="btn primary" data-action="login-start">${mem.pendingJoin ? 'Sign in to join' : 'Sign in to start'}</button></div>
      <p class="muted small">Teams need a free account so your friends can see your weekly totals.</p>
    </section>`;
  }

  function renderTab() {
    checkUser();
    const head = `<header class="page-head"><h1>Teams</h1></header>`;
    if (!db()) {
      return `${head}<section class="card"><p class="muted small">Teams need an internet connection. Open the app while online.</p></section>`;
    }
    if (!signedIn()) return head + renderSignedOut();
    setTimeout(() => refresh(false), 0);
    if (notReady) {
      return `${head}<section class="card teams-hero"><div class="teams-hero-icon">${icon('hourglass')}</div><h2>Teams are almost ready</h2>
        <p class="muted small">We're switching teams on right now. Check back in a little while.</p></section>`;
    }
    const noTeams = !mem.teams.length;
    return `${head}
      ${renderCheers()}
      ${noTeams ? `<section class="card"><h2>Start a team</h2>
        <p class="muted small">Make a team for your gym buddies, office or family, then share the invite link. Every week, whoever is active on the most days wins the crown.</p>
        <div class="btn-row"><button class="btn primary" data-action="team-new">${icon('plus')}New team</button><button class="btn" data-action="team-join-code">Join with a code</button></div></section>` : ''}
      ${renderBoard()}
      ${noTeams ? '' : `<div class="btn-row center-row"><button class="btn small" data-action="team-new">${icon('plus')}New team</button><button class="btn small" data-action="team-join-code">Join with a code</button></div>`}
      <section class="card">
        <h2>How you appear</h2>
        <div class="me-line"><span class="board-emoji">${esc(myEmoji())}</span><strong>${esc(myName() || 'No name yet')}</strong>
          <button class="btn small" data-action="team-profile">Edit</button></div>
        <p class="muted small">Teammates see your name, emoji and daily totals (active days, workouts, activities, minutes, kg lifted, steps). Never your exercises, sets, notes or email. <a href="privacy.html#teams" target="_blank" rel="noopener">More</a></p>
      </section>`;
  }

  /* ---------- Sheets ---------- */

  const emojiPicker = cur => `<div class="chips emoji-pick">${EMOJIS.map(e =>
    `<label class="chip${e === cur ? ' active' : ''}"><input type="radio" name="emoji" value="${e}" hidden${e === cur ? ' checked' : ''}>${e}</label>`).join('')}</div>`;

  const nameFields = () => `
    <label class="field"><span>Your name (what friends will see)</span>
      <input name="name" required maxlength="30" autocomplete="given-name" value="${esc(myName())}" placeholder="e.g. Arpit"></label>
    <p class="muted small">Pick an emoji</p>
    ${emojiPicker(myEmoji())}`;

  let afterProfile = null;
  function profileSheet(then, intro) {
    afterProfile = then || null;
    openModal(`<h2>How you appear</h2>
      ${intro ? `<p class="muted small">${intro}</p>` : ''}
      <form id="team-profile-form">
        ${nameFields()}
        <p class="form-error" id="team-error"></p>
        <div class="btn-row"><button class="btn primary" type="submit">${then ? 'Continue' : 'Save'}</button></div>
      </form>`);
  }

  // Ask for a name first if there isn't one
  function withName(next, intro) {
    if (myName()) next(); else profileSheet(next, intro || 'First, choose the name your friends will see.');
  }

  function newTeamSheet() {
    openModal(`<h2>New team</h2>
      <form id="team-new-form">
        <label class="field"><span>Team name</span>
          <input name="team" required maxlength="40" placeholder="e.g. Gym buddies, Office, Family"></label>
        <p class="form-error" id="team-error"></p>
        <div class="btn-row"><button class="btn primary" type="submit">Create team</button></div>
      </form>`);
    setTimeout(() => { const i = modalBody.querySelector('input[name=team]'); if (i) i.focus(); }, 50);
  }

  function joinCodeSheet() {
    openModal(`<h2>Join a team</h2>
      <p class="muted small">Type the code from the invite (it's the last part of the link).</p>
      <form id="team-code-form">
        <label class="field"><span>Invite code</span>
          <input name="code" required maxlength="40" autocapitalize="characters" autocomplete="off" placeholder="e.g. K7MP2QXA"></label>
        <p class="form-error" id="team-error"></p>
        <div class="btn-row"><button class="btn primary" type="submit">Join</button></div>
      </form>`);
    setTimeout(() => { const i = modalBody.querySelector('input[name=code]'); if (i) i.focus(); }, 50);
  }

  async function inviteSheet(code) {
    openModal(`<h2>Join a team</h2><p class="muted small">Checking the invite…</p>`);
    let preview = null;
    try { preview = ((await rpc('team_preview', { p_code: code })) || [])[0] || null; }
    catch (e) {
      openModal(`<h2>Join a team</h2><p class="form-error">${esc(e.message)}</p>
        <div class="btn-row"><button class="btn" data-action="team-invite-retry">Try again</button></div>`);
      return;
    }
    if (!preview) {
      mem.pendingJoin = null; persist();
      openModal(`<h2>Join a team</h2><p>That invite link doesn't work any more. Ask your friend for a new one.</p>
        <div class="btn-row"><button class="btn" data-action="modal-close">OK</button></div>`);
      return;
    }
    if (preview.is_member) {
      mem.pendingJoin = null; persist();
      closeModal(); toast(`You're already in ${preview.team_name}`);
      ui.tab = 'teams'; refresh(true); render();
      return;
    }
    const people = `${preview.members} ${preview.members === 1 ? 'person' : 'people'}`;
    if (!signedIn()) {
      openModal(`<h2>Join “${esc(preview.team_name)}”</h2>
        <p class="muted small">${people} · Each week, whoever is active on the most days wins the crown. Teammates only see totals, never your workouts.</p>
        <p class="small">Sign in (free) to join.</p>
        <div class="btn-row"><button class="btn primary" data-action="login-start">Sign in to join</button>
          <button class="btn ghost" data-action="team-invite-cancel">Not now</button></div>`);
      return;
    }
    openModal(`<h2>Join “${esc(preview.team_name)}”</h2>
      <p class="muted small">${people} · Each week, whoever is active on the most days wins the crown.</p>
      <form id="team-join-form" data-code="${esc(code)}">
        ${nameFields()}
        <p class="muted small">Teammates will see your name, emoji and daily totals (active days, workouts, activities, minutes, kg lifted, steps). Never your exercises, notes or email.</p>
        <p class="form-error" id="team-error"></p>
        <div class="btn-row"><button class="btn primary" type="submit">Join team</button>
          <button class="btn ghost" type="button" data-action="team-invite-cancel">Not now</button></div>
      </form>`);
  }

  function manageSheet(id) {
    const t = mem.teams.find(x => x.team_id === id);
    if (!t) return;
    const rows = mem.boards[boardKey(id, week(0))] || [];
    const members = rows.map(r => `<li><span>${esc(r.emoji)} ${shownName(r)}${r.is_me ? ' <span class="muted small">(you)</span>' : ''}${r.is_owner ? ' <span class="muted small">· owner</span>' : ''}</span>
      ${t.is_owner && !r.is_me ? `<button class="btn small danger-ghost" data-action="team-remove" data-id="${esc(id)}" data-user="${esc(r.user_id)}" data-name="${esc(r.name || 'Someone')}">Remove</button>` : ''}</li>`).join('');
    openModal(`<h2>${esc(t.team_name)}</h2>
      ${t.is_owner ? `<form id="team-rename-form" data-id="${esc(id)}">
        <label class="field"><span>Team name</span><input name="team" required maxlength="40" value="${esc(t.team_name)}"></label>
        <div class="btn-row"><button class="btn small" type="submit">Rename</button></div></form>` : ''}
      <h3>Invite code</h3>
      <p class="invite-code">${esc(t.invite_code)}</p>
      <div class="btn-row"><button class="btn primary" data-action="team-invite" data-id="${esc(id)}">${icon('link')}Share invite link</button>
        ${t.is_owner ? `<button class="btn" data-action="team-reset-code" data-id="${esc(id)}">New link</button>` : ''}</div>
      ${t.is_owner ? '<p class="muted small">“New link” stops the old link from working. People already in the team stay.</p>' : ''}
      <h3>Members (${t.members})</h3>
      <ul class="session-list">${members}</ul>
      <div class="btn-row">
        <button class="btn danger-ghost" data-action="team-leave" data-id="${esc(id)}">Leave team</button>
        ${t.is_owner ? `<button class="btn danger-ghost" data-action="team-delete" data-id="${esc(id)}">Delete team</button>` : ''}
      </div>`);
  }

  function streakFrom(daysSet, today) {
    let d = today, n = 0;
    if (!daysSet.has(d)) d = addDays(d, -1);
    while (daysSet.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }

  async function memberSheet(userId, isTeam) {
    const tw = week(0), rows = mem.boards[boardKey(mem.sel || EVERYONE, tw)] || [];
    const r = rows.find(x => x.user_id === userId);
    if (!r) return;
    const totals = `<div class="stats">
      ${tile(r.active_days, 'active days')}
      ${tile(r.workouts, 'workouts')}
      ${tile(r.activities, 'activities')}
      ${tile(fmtNum(r.minutes), 'active min')}
      ${tile(fmtNum(r.kg), 'kg lifted')}
      ${tile(fmtNum(r.steps), 'steps')}
    </div>`;
    const head = `<div class="member-head"><span class="member-emoji">${esc(r.emoji)}</span><div><h2>${shownName(r)}${r.is_me ? ' (you)' : ''}</h2>
      <p class="muted small">This week · ${rangeText(tw)}</p></div></div>`;
    openModal(`${head}${totals}<div id="member-more">${isTeam || r.is_me ? '<p class="muted small">Loading…</p>' : ''}</div>`);
    track('member_viewed', { board: isTeam ? 'team' : 'everyone', self: !!r.is_me });
    if (!isTeam && !r.is_me) return;
    try {
      const today = todayStr();
      const days = (await rpc('member_days', { p_user: userId, p_from: addDays(today, -120), p_to: today })) || [];
      const active = new Set(days.filter(d => d.active).map(d => d.day));
      const weeks = [];
      for (let i = 7; i >= 0; i--) {
        const start = addDays(weekStart(today), -7 * i);
        weeks.push({ label: shortDate(start), y: weekDays(start).filter(d => active.has(d)).length, current: i === 0 });
      }
      const el = document.getElementById('member-more');
      if (!el) return;
      el.innerHTML = `<p class="streak-line">${icon('flame')}<strong>${streakFrom(active, today)}</strong> day streak</p>
        <h3>Active days per week</h3>${barChart(weeks, 7)}`;
    } catch (e) {
      const el = document.getElementById('member-more');
      if (el) el.innerHTML = `<p class="muted small">${esc(e.message)}</p>`;
    }
  }

  /* ---------- Doing things ---------- */

  function formError(msg) {
    const el = document.getElementById('team-error');
    if (el) el.textContent = msg; else toast(msg);
  }

  function readNameForm(form) {
    const name = form.name.value.trim();
    if (!name) throw new Error('Please type a name');
    const emoji = (form.querySelector('input[name=emoji]:checked') || {}).value || myEmoji();
    state.settings.name = name;
    state.settings.emoji = emoji;
    save();
  }

  async function submitting(form, label, fn) {
    const btn = form.querySelector('button[type=submit]');
    const old = btn.textContent;
    btn.disabled = true; btn.textContent = label;
    try { await fn(); }
    catch (e) { formError(e.message); btn.disabled = false; btn.textContent = old; }
  }

  async function joined(teamId, via) {
    mem.pendingJoin = null;
    mem.sel = teamId;
    persist();
    closeModal();
    toast("You're in! Your week counts from today");
    track('team_joined', { via });
    ui.tab = 'teams';
    render();
    await pushStats().catch(() => {});
    await refresh(true);
  }

  async function share(teamId) {
    const t = mem.teams.find(x => x.team_id === teamId);
    if (!t) return;
    const url = `${location.origin}${location.pathname}?join=${t.invite_code}`;
    const text = `Join my team “${t.team_name}” on Workout Tracker 💪 Each week, whoever is active on the most days wins.`;
    if (navigator.share) {
      try { await navigator.share({ title: t.team_name, text, url }); track('invite_shared', { method: 'share' }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast('Invite link copied. Paste it in WhatsApp or anywhere');
      track('invite_shared', { method: 'copy' });
    } catch (e) {
      prompt('Copy this invite link:', url);
      track('invite_shared', { method: 'manual' });
    }
  }

  async function setEveryone(on, input) {
    const go = async () => {
      const was = !!state.settings.onEveryone;
      state.settings.onEveryone = on;
      save();
      try {
        await pushProfile(true);
        if (on) await pushStats(); else if (!sharing()) { mem.sent = {}; mem.sentAt = 0; persist(); }
        track('everyone_board_toggled', { on });
        toast(on ? "You're on the Everyone board" : 'Removed from the Everyone board');
      } catch (e) {
        state.settings.onEveryone = was; save();
        toast(e.message);
      }
      await refresh(true);
      render();
    };
    if (on && !myName()) {
      if (input) input.checked = false;
      profileSheet(go, 'Choose the name everyone will see on the board.');
    } else go();
  }

  document.addEventListener('submit', async e => {
    const form = e.target;
    if (form.id === 'team-profile-form') {
      e.preventDefault();
      await submitting(form, 'Saving…', async () => {
        readNameForm(form);
        if (signedIn() && (sharing() || mem.profile)) await pushProfile();
        const next = afterProfile; afterProfile = null;
        closeModal();
        if (next) next(); else { toast('Saved'); render(); }
      });
    }
    if (form.id === 'team-new-form') {
      e.preventDefault();
      await submitting(form, 'Creating…', async () => {
        const res = ((await rpc('create_team', { p_name: form.team.value.trim() })) || [])[0];
        track('team_created');
        await pushProfile(true);
        mem.sel = res.team_id; persist();
        closeModal();
        await refresh(true);
        pushStats().then(() => refresh(true)).catch(() => {});
        ui.tab = 'teams'; render();
        share(res.team_id);
      });
    }
    if (form.id === 'team-code-form') {
      e.preventDefault();
      const code = form.code.value.trim().split(/[?&]join=/).pop();
      await submitting(form, 'Checking…', async () => {
        const preview = ((await rpc('team_preview', { p_code: code })) || [])[0];
        if (!preview) throw new Error("That code doesn't work. Check it, or ask for a new invite.");
        inviteSheet(code);
      });
    }
    if (form.id === 'team-join-form') {
      e.preventDefault();
      await submitting(form, 'Joining…', async () => {
        readNameForm(form);
        await pushProfile(true);
        const id = await rpc('join_team', { p_code: form.dataset.code });
        await joined(id, mem.pendingJoin ? 'link' : 'code');
      });
    }
    if (form.id === 'team-rename-form') {
      e.preventDefault();
      await submitting(form, 'Saving…', async () => {
        await rpc('rename_team', { p_team: form.dataset.id, p_name: form.team.value.trim() });
        closeModal(); toast('Team renamed');
        await refresh(true);
      });
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'emoji') t.closest('.emoji-pick').querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.contains(t)));
    if (t.dataset.field === 'team-everyone') setEveryone(t.checked, t);
  });

  async function act(fn, ok) {
    try { await fn(); if (ok) toast(ok); }
    catch (e) { toast(e.message); }
  }

  Object.assign(actions, {
    'team-select'({ id }) { mem.sel = id; persist(); render(); refresh(true); },
    'team-new'() { withName(newTeamSheet); },
    'team-join-code'() { joinCodeSheet(); },
    'team-invite'({ id }) { share(id); },
    'team-manage'({ id }) { manageSheet(id); },
    'team-profile'() { profileSheet(null); },
    'team-member'({ user, team }) { memberSheet(user, !!team); },
    'team-invite-retry'() { if (mem.pendingJoin) inviteSheet(mem.pendingJoin); },
    'team-invite-cancel'() { mem.pendingJoin = null; persist(); closeModal(); },
    'team-cheer'({ user, name }) {
      const rows = mem.boards[boardKey(mem.sel || EVERYONE, week(0))] || [];
      const r = rows.find(x => x.user_id === user);
      if (r) { r.cheered = true; r.cheers++; }
      render();
      act(async () => {
        await rpc('cheer', { p_to: user, p_day: todayStr() });
        track('cheer_sent', { board: mem.sel === EVERYONE ? 'everyone' : 'team' });
        persist();
      }, `👏 Cheer sent to ${name}`);
    },
    'team-remove'({ id, user, name }) {
      if (!confirm(`Remove ${name} from the team?`)) return;
      act(async () => { await rpc('remove_member', { p_team: id, p_user: user }); closeModal(); await refresh(true); }, `${name} was removed`);
    },
    'team-reset-code'({ id }) {
      if (!confirm('Make a new invite link? The old link will stop working.')) return;
      act(async () => { await rpc('reset_invite', { p_team: id }); await refresh(true); manageSheet(id); }, 'New invite link ready');
    },
    'team-leave'({ id }) {
      const t = mem.teams.find(x => x.team_id === id);
      if (!confirm(`Leave “${t ? t.team_name : 'this team'}”?${t && t.is_owner && t.members > 1 ? ' Someone else in the team will become the owner.' : ''}`)) return;
      act(async () => {
        await rpc('leave_team', { p_team: id });
        track('team_left');
        mem.teams = mem.teams.filter(x => x.team_id !== id);
        if (mem.sel === id) mem.sel = null;
        if (!sharing()) { mem.sent = {}; mem.sentAt = 0; }
        persist(); closeModal(); render(); await refresh(true);
      }, 'You left the team');
    },
    'team-delete'({ id }) {
      const t = mem.teams.find(x => x.team_id === id);
      if (!confirm(`Delete “${t ? t.team_name : 'this team'}” for everyone? This can't be undone.`)) return;
      act(async () => {
        await rpc('delete_team', { p_team: id });
        track('team_deleted');
        mem.teams = mem.teams.filter(x => x.team_id !== id);
        if (mem.sel === id) mem.sel = null;
        if (!sharing()) { mem.sent = {}; mem.sentAt = 0; }
        persist(); closeModal(); render(); await refresh(true);
      }, 'Team deleted');
    },
  });

  /* ---------- Invite links (…/?join=CODE) ---------- */

  function readInviteLink() {
    const params = new URLSearchParams(location.search);
    const code = params.get('join');
    if (!code) return;
    mem.pendingJoin = code.trim().slice(0, 40);
    persist();
    params.delete('join');
    const q = params.toString();
    history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash);
    ui.tab = 'teams';
  }

  // After each redraw: show a waiting invite once the first-time setup is done
  function afterRender() {
    checkUser();
    if (!mem.pendingJoin || prompted) return;
    if (typeof Welcome !== 'undefined' && Welcome.active()) return;
    if (!modal.classList.contains('hidden')) return;
    prompted = true;
    inviteSheet(mem.pendingJoin);
  }

  // Signing out: forget the teams shown on this device
  function reset() {
    const pending = mem.pendingJoin;
    mem = blank(); mem.pendingJoin = pending; persist(); lastFetch = 0;
  }

  readInviteLink();

  return {
    renderTab, afterSync, afterRender, reset, refresh,
    get pendingJoin() { return mem.pendingJoin; },
    // For tests
    _mem: () => mem, _dayRow: dayRow, _pushStats: pushStats,
  };
})();
