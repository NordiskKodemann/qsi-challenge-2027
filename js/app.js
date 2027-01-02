/* QSI Fitness Challenge 2027 — app logic (plain JavaScript, no build step) */
"use strict";

// ---------------------------------------------------------------------------
// Challenge constants
// ---------------------------------------------------------------------------
const START = "2027-01-01";          // Friday — weeks run Friday..Thursday
const END = "2027-04-10";            // day 100
const WARMUP_FROM = "2026-12-01";    // entries allowed from here (warm-up)
const DAYS = 100;
const DAILY = 111;
const WEEKLY = 777;
const TOTAL_GOAL = DAILY * DAYS;     // 11,100 per exercise
const LAST_WEEK = Math.ceil(DAYS / 7); // 15 (week 15 = Apr 9–10)

const EXERCISES = [
  { key: "crunch", name: "Crunches", one: "crunch",
    variants: ["Crunch", "Seated crunch", "Standing crunch", "Bed lift (no hands)", "Bird dog", "Sit-up", "Incline sit-up", "Russian twists", "Bicycle kicks", "Weighted", "Obliques"] },
  { key: "squat", name: "Squats", one: "squat",
    variants: ["Air squat", "Seated leg lift", "Chair / toilet squat", "Supported squat", "Glute squeezes", "Thigh squeezes", "Toes / incline", "Bulgarian split squat", "Sumo squat", "Weighted", "Pulses / slow", "Star jumps"] },
  { key: "pushup", name: "Pushups", one: "pushup",
    variants: ["Wall", "Table / counter", "Knee", "Floor", "Wheelchair push-up", "Feet up (decline)", "Clap", "One-handed", "Handstand", "Dive bomber"] },
];
const EX = Object.fromEntries(EXERCISES.map((e) => [e.key, e]));

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function ymdLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function toUTC(ymd) { const [y, m, d] = ymd.split("-").map(Number); return Date.UTC(y, m - 1, d); }
function dayDiff(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 86400000); }
function addDays(ymd, n) { return new Date(toUTC(ymd) + n * 86400000).toISOString().slice(0, 10); }
function niceDate(ymd, withWeekday = false) {
  const d = new Date(toUTC(ymd));
  return d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...(withWeekday ? { weekday: "short" } : {}) });
}
function weekNum(ymd) { return Math.floor(dayDiff(START, ymd) / 7) + 1; }
function weekRange(w) {
  const from = addDays(START, (w - 1) * 7);
  let to = addDays(from, 6);
  if (w >= 1 && to > END) to = END;
  return [from, to];
}
function weekGoal(w) {
  if (w < 1) return WEEKLY;
  const [from, to] = weekRange(w);
  return (dayDiff(from, to) + 1) * DAILY;
}

// Demo mode: no Supabase config, or ?demo=1 on your own PC (localhost only — never on the live site)
const isDemo = !(window.QSI_CONFIG && window.QSI_CONFIG.SUPABASE_URL && window.QSI_CONFIG.SUPABASE_KEY) ||
  (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("demo"));

function today() {
  // In demo mode you can simulate a date: index.html?today=2027-02-14
  if (isDemo) {
    const t = new URLSearchParams(location.search).get("today");
    if (t && /^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  }
  return ymdLocal();
}
function phase(t = today()) {
  if (t < START) return "before";
  if (t > END) return "after";
  return "during";
}

// ---------------------------------------------------------------------------
// Data layer: Supabase (real) or localStorage (demo)
// ---------------------------------------------------------------------------
function makeSupabaseApi() {
  const sb = window.supabase.createClient(window.QSI_CONFIG.SUPABASE_URL, window.QSI_CONFIG.SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const chk = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  let uid = null;
  return {
    async user() {
      const { data } = await sb.auth.getSession();
      uid = data.session?.user?.id || null;
      return data.session?.user || null;
    },
    async sendCode(email) {
      chk(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } }));
    },
    async verifyCode(email, token) {
      const data = chk(await sb.auth.verifyOtp({ email, token, type: "email" }));
      uid = data.user?.id || null;
      return data.user;
    },
    async profile() { return chk(await sb.from("profiles").select("*").eq("id", uid).maybeSingle()); },
    async join(code, name) { chk(await sb.rpc("join_challenge", { p_code: code, p_name: name })); },
    async updateProfile(patch) { chk(await sb.from("profiles").update(patch).eq("id", uid)); },
    async entries() {
      const all = [];
      for (let from = 0; ; from += 1000) {
        const rows = chk(await sb.from("entries").select("id,exercise,reps,variant,done_on,created_at")
          .order("created_at", { ascending: true }).range(from, from + 999));
        all.push(...rows);
        if (rows.length < 1000) break;
      }
      return all;
    },
    async addEntry(e) { return chk(await sb.from("entries").insert(e).select("id,exercise,reps,variant,done_on,created_at").single()); },
    async deleteEntry(id) { chk(await sb.from("entries").delete().eq("id", id)); },
    async groupStats() { return (chk(await sb.rpc("group_stats")) || [])[0]; },
    async setDayTotal(day, exercise, reps, variant) {
      chk(await sb.rpc("set_day_total", { p_day: day, p_exercise: exercise, p_reps: reps, p_variant: variant || null }));
    },
    async celebrationMedia(who) {
      // Images/videos live in a PRIVATE storage bucket — only signed-in members get short-lived links.
      const files = chk(await sb.storage.from("celebrations").list(who, { limit: 50 })) || [];
      const paths = files.filter((f) => /\.(webp|png|jpe?g|gif|mp4|webm)$/i.test(f.name))
        .map((f) => `${who}/${f.name}`).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
      if (!paths.length) return [];
      const signed = chk(await sb.storage.from("celebrations").createSignedUrls(paths, 3600));
      return signed.filter((x) => x.signedUrl).map((x) => ({ url: x.signedUrl, video: /\.(mp4|webm)$/i.test(x.path) }));
    },
    async signOut() { await sb.auth.signOut(); },
    async deleteAccount() { chk(await sb.rpc("delete_my_account")); await sb.auth.signOut(); },
  };
}

function makeDemoApi() {
  const KEY = "qsi-demo-v1";
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{"profile":null,"entries":[],"seq":1}');
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  const sums = (rows, cond) => {
    const o = { crunch: 0, squat: 0, pushup: 0 };
    rows.filter(cond).forEach((r) => (o[r.exercise] += r.reps));
    return o;
  };
  return {
    async user() { return { email: "demo@example.com" }; },
    async sendCode() {}, async verifyCode() { return { email: "demo@example.com" }; },
    async profile() { return load().profile; },
    async join(code, name) { const s = load(); s.profile = { display_name: name }; save(s); },
    async updateProfile(p) { const s = load(); Object.assign(s.profile, p); save(s); },
    async entries() { return load().entries; },
    async addEntry(e) {
      const s = load(); const row = { ...e, id: s.seq++, created_at: new Date().toISOString() };
      s.entries.push(row); save(s); return row;
    },
    async deleteEntry(id) { const s = load(); s.entries = s.entries.filter((r) => r.id !== id); save(s); },
    async groupStats() {
      // Same rule as group_stats() in Supabase: max 777 per person, per week, per exercise (222 in the 2-day last week)
      const perWeek = {}, t = { crunch: 0, squat: 0, pushup: 0 };
      for (const r of load().entries) if (r.done_on >= START) {
        const id = `${r.exercise}|${weekNum(r.done_on)}`;
        perWeek[id] = (perWeek[id] || 0) + r.reps;
      }
      for (const id in perWeek) { const [ex, w] = id.split("|"); t[ex] += Math.min(perWeek[id], weekGoal(Number(w))); }
      return { members: 3, crunch: t.crunch + 4210, squat: t.squat + 3980, pushup: t.pushup + 2875 };
    },
    async setDayTotal(day, exercise, reps, variant) {
      const s = load();
      s.entries = s.entries.filter((r) => !(r.done_on === day && r.exercise === exercise));
      if (reps > 0) s.entries.push({ id: s.seq++, exercise, reps, variant: variant || null, done_on: day, created_at: new Date().toISOString() });
      save(s);
    },
    async celebrationMedia(who) {
      // Demo only: local clips in celebration_media/ready/<who>/<who>-N.mp4 (not in the GitHub repo)
      const out = [];
      for (let i = 1; i <= 8; i++) {
        const url = `celebration_media/ready/${who}/${who}-${i}.mp4`;
        const ok = await fetch(url, { method: "HEAD" }).then((r) => r.ok).catch(() => false);
        if (!ok) break;
        out.push({ url, video: true });
      }
      return out;
    },
    async signOut() { localStorage.removeItem(KEY); },
    async deleteAccount() { localStorage.removeItem(KEY); },
  };
}

const api = isDemo ? makeDemoApi() : makeSupabaseApi();

// ---------------------------------------------------------------------------
// State + stats
// ---------------------------------------------------------------------------
const state = { user: null, profile: null, entries: [], tab: "today", histMode: "weeks", loginEmail: "" };

function sumBy(cond) {
  const o = { crunch: 0, squat: 0, pushup: 0 };
  for (const r of state.entries) if (cond(r)) o[r.exercise] += r.reps;
  return o;
}
function stats() {
  const t = today();
  const ph = phase(t);
  const ref = ph === "after" ? END : t;
  const w = weekNum(ref);
  const [ws, we] = weekRange(w);
  return {
    t, ph, w, ws, we, goalW: weekGoal(w),
    day: sumBy((r) => r.done_on === t),
    week: sumBy((r) => r.done_on >= ws && r.done_on <= we),
    total: sumBy((r) => r.done_on >= START && r.done_on <= END),
    warm: sumBy((r) => r.done_on < START),
  };
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------
const view = $("#view");
let toastTimer = null;
function toast(msg, undo) {
  const el = $("#toast");
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Undo</button>' : ""}`;
  el.hidden = false;
  if (undo) el.querySelector("button").onclick = () => { el.hidden = true; undo(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), undo ? 5000 : 3000);
}
async function guard(fn) {
  try { return await fn(); }
  catch (e) { console.error(e); toast(e.message || "Something went wrong"); }
}
function ring(value, goal, color) {
  const r = 40, c = 2 * Math.PI * r, f = Math.min(value / goal, 1);
  return `<svg viewBox="0 0 96 96" aria-hidden="true">
    <circle cx="48" cy="48" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="9"/>
    <circle cx="48" cy="48" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" style="filter:drop-shadow(0 0 4px ${color})"/>
  </svg>`;
}
const COLORS = { crunch: "var(--crunch)", squat: "var(--squat)", pushup: "var(--pushup)" };

function setTab(tab) {
  state.tab = tab;
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  render();
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------
function render() {
  $("#tabs").hidden = !(state.user && state.profile);
  if (!state.user) return renderLogin();
  if (!state.profile) return renderJoin();
  ({ today: renderToday, history: renderHistory, group: renderGroup, profile: renderProfile })[state.tab]();
}

function renderLogin(step = state.loginEmail ? 2 : 1) {
  view.innerHTML = step === 1 ? `
    <section class="card">
      <h2>Welcome! 💪</h2>
      <p class="muted small">Sign in with your email. We send you a one-time code — no password needed.</p>
      <form id="f-email">
        <label>Email<input type="email" id="email" autocomplete="email" required></label>
        <p class="err" id="err"></p>
        <button class="btn primary block" type="submit">Send me a code</button>
      </form>
    </section>` : `
    <section class="card">
      <h2>Check your email 📬</h2>
      <p class="muted small">We sent a code to <b>${esc(state.loginEmail)}</b>. It can take a minute — check spam too.</p>
      <form id="f-code">
        <label>Code<input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required></label>
        <p class="err" id="err"></p>
        <button class="btn primary block" type="submit">Sign in</button>
      </form>
      <button class="btn ghost block" style="margin-top:10px" id="b-back">Use another email</button>
    </section>`;
  if (step === 1) {
    $("#f-email").onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = ev.target.querySelector("button"); btn.disabled = true;
      const email = $("#email").value.trim().toLowerCase();
      try { await api.sendCode(email); state.loginEmail = email; renderLogin(2); }
      catch (e) { $("#err").textContent = e.message; btn.disabled = false; }
    };
  } else {
    $("#b-back").onclick = () => { state.loginEmail = ""; renderLogin(1); };
    $("#f-code").onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = ev.target.querySelector("button"); btn.disabled = true;
      try {
        state.user = await api.verifyCode(state.loginEmail, $("#code").value.trim());
        state.loginEmail = "";
        await loadAll(); render();
      } catch (e) { $("#err").textContent = e.message; btn.disabled = false; }
    };
  }
}

function renderJoin() {
  view.innerHTML = `
    <section class="card">
      <h2>Join the challenge</h2>
      <p class="muted small">Choose your name and enter the invite code you got from the QSI group.</p>
      <form id="f-join">
        <label>Display name<input id="j-name" maxlength="40" required autocomplete="nickname"></label>
        <label>Invite code<input id="j-code" required autocomplete="off" ${isDemo ? 'value="demo"' : ""}></label>
        <p class="err" id="err"></p>
        <button class="btn primary block" type="submit">Join 🚀</button>
      </form>
    </section>`;
  $("#f-join").onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = ev.target.querySelector("button"); btn.disabled = true;
    try {
      await api.join($("#j-code").value.trim(), $("#j-name").value.trim());
      await loadAll(); render();
    } catch (e) { $("#err").textContent = e.message; btn.disabled = false; }
  };
}

function phaseCard(s) {
  if (s.ph === "before") {
    const n = dayDiff(s.t, START);
    return `<section class="card"><div class="daybar">
      <div><div class="big">Warm-up</div><div class="sub">Challenge starts Fri Jan 1 — in ${n} day${n === 1 ? "" : "s"}</div></div>
      <div class="center"><div class="big">${n}</div><div class="sub">days to go</div></div></div>
      <p class="small muted" style="margin-bottom:0">Warm-up reps are shown here but do not count toward the 100-day totals.</p></section>`;
  }
  if (s.ph === "after") {
    return `<section class="card celebrate"><div class="big">🎉 Challenge complete!</div>
      <p class="muted small">Jan 1 – Apr 10, 2027 · Happy 11.4 Zero-Day 💪</p></section>`;
  }
  const d = dayDiff(START, s.t) + 1;
  const left = dayDiff(s.t, "2027-04-11");
  return `<section class="card">
    <div class="daybar">
      <div><div class="big">Day ${d} <span class="muted" style="font-size:1rem">of ${DAYS}</span></div>
      <div class="sub">Week ${s.w} of ${LAST_WEEK} · ${niceDate(s.ws)} – ${niceDate(s.we)}</div></div>
      <div class="center"><div class="big">${left}</div><div class="sub">days to 11.4</div></div>
    </div>
    <div class="progress"><i style="width:${pct(d, DAYS)}%"></i></div>
  </section>`;
}

function photoCard(s) {
  const d = dayDiff(START, s.t) + 1;
  let msg = "";
  if (s.ph === "before" || d <= 2) msg = "<b>Day 1 photo:</b> take a “before” picture of yourself before you start.";
  else if (d >= 99) msg = "<b>Day 100 photo:</b> take your “after” picture — and compare with Day 1!";
  if (!msg) return "";
  return `<section class="card photo small">📸 ${msg}<br><span class="muted">Keep it on your phone — photos are never uploaded to this app. Sharing it in the QSI global chat is up to you 💙</span></section>`;
}

// "x / goal", with x in green once the goal is reached
const ofGoal = (n, goal) => `<span class="${n >= goal ? "goal-met" : ""}">${fmt(n)}</span> / ${fmt(goal)}`;

function exerciseCard(ex, s) {
  const k = ex.key;
  const wk = s.week[k], goal = s.goalW;
  const wp = pct(wk, goal);
  const doneWeek = wk >= goal;
  const rows = s.ph === "before" ? `
      <div class="stat"><span>Today</span><b>${ofGoal(s.day[k], DAILY)}</b></div>
      <div class="stat"><span>This week</span><b>${ofGoal(wk, goal)}</b></div>
      <div class="stat"><span>Warm-up total</span><b>${fmt(s.warm[k])}</b></div>` : `
      ${s.ph === "during" ? `<div class="stat"><span>Today</span><b>${ofGoal(s.day[k], DAILY)}</b></div>` : ""}
      <div class="stat"><span>${s.ph === "after" ? "Last week" : "This week"}</span><b>${ofGoal(wk, goal)}</b></div>
      <div class="stat"><span>Total</span><b>${ofGoal(s.total[k], TOTAL_GOAL)}</b></div>
      <div class="stat"><span>Total done</span><b>${pct(s.total[k], TOTAL_GOAL)}%</b></div>`;
  return `<section class="card c-${k}">
    <div class="ex">
      <div class="ring">${ring(wk, goal, COLORS[k])}<div class="pct"><div>${Math.round(wp)}%<small>week</small></div></div></div>
      <div>
        <h3><span class="dot"></span>${ex.name} ${doneWeek ? '<span class="done">✓ week done</span>' : ""}
          <button type="button" class="howto-btn" data-howto="${k}" aria-label="How to do ${ex.name.toLowerCase()}">ⓘ How to</button></h3>
        ${rows}
        ${s.ph !== "after" ? `<div class="stat"><span>Version</span><b class="ver">${esc(versionName(k, lastVariant(k)))}</b></div>` : ""}
      </div>
      ${s.ph === "after" ? "" : `<div class="quick">
        ${[100, 50, 25, 10, 5].map((n) => `<button data-add="${k}" data-n="${n}">+${n}</button>`).join("")}
        <button data-more="${k}" class="more">+ …</button>
      </div>`}
    </div>
  </section>`;
}

function entryRow(r, showDate = false) {
  const ex = EX[r.exercise];
  const time = new Date(r.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  return `<div class="entry c-${r.exercise}">
    <span class="dot"></span>
    <span class="grow"><b>${fmt(r.reps)}</b> ${ex.name.toLowerCase()}${r.variant ? ` <span class="muted">· ${esc(versionName(r.exercise, r.variant))}</span>` : ""}</span>
    <span class="muted small">${showDate ? niceDate(r.done_on) + " " : ""}${time}</span>
    <button data-del="${r.id}" aria-label="Delete entry">✕</button>
  </div>`;
}

function renderToday() {
  const s = stats();
  const todays = state.entries.filter((r) => r.done_on === s.t).slice().reverse();
  const done = s.ph !== "before" && weekComplete(s.w);
  const demoPreview = isDemo ? `<section class="card small"><b>🎬 Demo: preview the Goals Achieved page</b>
    <div class="chips" style="margin-top:8px">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
      `<button type="button" data-action="preview" data-n="${n}">${n} ${n % 2 ? "Emily" : "Marttin"}</button>`).join("")}
      <button type="button" data-action="preview" data-n="finale">🏆 Finale</button></div></section>` : "";
  view.innerHTML = demoPreview + phaseCard(s) + (done ? `<button class="btn trophy block" data-action="celebrate" data-week="${s.w}">${s.w === LAST_WEEK ? "🏆 Challenge complete" : `🏆 Week ${s.w} goals achieved`} — celebrate again!</button>` : "") +
    photoCard(s) + EXERCISES.map((e) => exerciseCard(e, s)).join("") +
    (s.ph === "after" ? "" : `<section class="card"><h2>Today's log</h2>
      ${todays.length ? todays.map((r) => entryRow(r)).join("") : '<p class="muted small">Nothing yet today — tap a + button above.</p>'}
      <button class="btn ghost block" style="margin-top:12px" data-editday="${s.t}">✏️ Correct a day's numbers</button>
    </section>`);
}

function renderHistory() {
  const s = stats();
  let body = "";
  if (state.histMode === "weight") {
    body = weightHtml(); // weight.js — stays on this phone
  } else if (state.histMode === "weeks") {
    const lastW = s.ph === "before" ? 0 : Math.min(s.w, LAST_WEEK);
    let rows = "";
    for (let w = lastW; w >= 1; w--) {
      const [a, b] = weekRange(w), g = weekGoal(w);
      const t = sumBy((r) => r.done_on >= a && r.done_on <= b);
      const cell = (k) => `<td class="${t[k] >= g ? "ok" : ""}">${fmt(t[k])}${t[k] >= g ? " ✓" : ""}</td>`;
      rows += `<tr class="${w === s.w && s.ph === "during" ? "current" : ""}"><td>W${w} <span class="muted">${niceDate(a)}–${niceDate(b)}</span></td>${cell("crunch")}${cell("squat")}${cell("pushup")}</tr>`;
    }
    if (state.entries.some((r) => r.done_on < START)) {
      rows += `<tr><td>Warm-up</td><td>${fmt(s.warm.crunch)}</td><td>${fmt(s.warm.squat)}</td><td>${fmt(s.warm.pushup)}</td></tr>`;
    }
    body = `<section class="card">
      <h2>Weekly totals</h2>
      <p class="muted small">Goal: ${WEEKLY} per exercise per week (week ${LAST_WEEK} is Apr 9–10: ${weekGoal(LAST_WEEK)}). ✓ = goal reached.</p>
      ${rows ? `<table><thead><tr><th>Week</th><th>Crunch</th><th>Squat</th><th>Pushup</th></tr></thead><tbody>${rows}</tbody></table>`
        : '<p class="muted small">No weeks yet — the challenge starts January 1.</p>'}
      <button class="btn ghost block" style="margin-top:12px" data-editday="${s.ph === "after" ? END : s.t}">✏️ Correct a day's numbers</button>
    </section>
    <section class="card"><h2>Total so far</h2>
      <div class="totals3">${EXERCISES.map((e) => `<div class="c-${e.key}"><div class="n">${fmt(s.total[e.key])}</div>
        <div class="l"><span class="dot"></span> ${e.name}<br>${pct(s.total[e.key], TOTAL_GOAL)}% of ${fmt(TOTAL_GOAL)}</div></div>`).join("")}</div>
    </section>`;
  } else {
    const byDay = {};
    for (const r of state.entries) (byDay[r.done_on] ||= []).push(r);
    const days = Object.keys(byDay).sort().reverse();
    body = `<section class="card"><h2>All entries</h2>${days.length ? days.map((d) => {
      const t = { crunch: 0, squat: 0, pushup: 0 }; byDay[d].forEach((r) => (t[r.exercise] += r.reps));
      return `<div class="dayhead"><h3 class="small">${niceDate(d, true)}
        <span class="muted" style="font-weight:400">· ${t.crunch} C · ${t.squat} S · ${t.pushup} P</span></h3>
        <button data-editday="${d}" aria-label="Correct this day">✏️ Edit</button></div>` +
        byDay[d].slice().reverse().map((r) => entryRow(r)).join("");
    }).join("") : '<p class="muted small">No entries yet.</p>'}</section>`;
  }
  view.innerHTML = `<div class="seg">
      <button data-hist="weeks" class="${state.histMode === "weeks" ? "on" : ""}">Weeks</button>
      <button data-hist="log" class="${state.histMode === "log" ? "on" : ""}">Log</button>
      <button data-hist="weight" class="${state.histMode === "weight" ? "on" : ""}">Weight</button>
    </div>` + body;
  if (state.histMode === "weight") wireChart(loadWeight());
}

async function renderGroup() {
  view.innerHTML = `<section class="card"><p class="muted small">Loading…</p></section>`;
  const g = await guard(() => api.groupStats());
  if (state.tab !== "group") return;
  const goalAll = (g?.members || 0) * TOTAL_GOAL;
  view.innerHTML = `
    <section class="card">
      <h2>🌌 QSI: Stronger Together - United in Motion</h2>
      <p class="muted small">${fmt(g?.members)} member${g?.members == 1 ? "" : "s"} · reps from Jan 1, 2027</p>
      <div class="totals3">${EXERCISES.map((e) => `<div class="c-${e.key}"><div class="n">${fmt(g?.[e.key])}</div>
        <div class="l"><span class="dot"></span> ${e.name}${goalAll ? `<br>${pct(g?.[e.key], goalAll)}% of ${fmt(goalAll)}` : ""}</div></div>`).join("")}</div>
      <p class="muted small" style="margin-bottom:0">Everyone's reps added together — no names, no individual numbers. To keep it fair, up to ${WEEKLY} reps per person, per week (Friday to Thursday), per exercise count here — so you can still make up for a missed day. Your own totals always show everything you do. Training hard both individually and in unison 💪</p>
    </section>`;
}

function renderProfile() {
  const p = state.profile;
  view.innerHTML = `
    <section class="card">
      <h2>👤 ${esc(p.display_name)}</h2>
      <p class="muted small">${esc(state.user?.email || "")}</p>
      <form id="f-name"><label>Display name<input id="p-name" maxlength="40" required value="${esc(p.display_name)}"></label>
        <button class="btn ghost block" type="submit">Save name</button></form>
    </section>
    <section class="card small">
      <h2>📱 Put the app on your home screen</h2>
      <p><b>iPhone:</b> open in Safari → Share <span class="muted">(square with arrow)</span> → <i>Add to Home Screen</i>.</p>
      <p style="margin-bottom:0"><b>Android:</b> open in Chrome → menu ⋮ → <i>Install app</i> / <i>Add to Home screen</i>.</p>
    </section>
    <section class="card small">
      <h2>📜 The challenge</h2>
      <p>777 crunches, 777 squats and 777 pushups every week (111 a day) from January 1 to April 10, 2027. Split it up however you like — make up on another day if needed.</p>
      <p>“Crunch”, “squat” and “pushup” are in quotes on purpose: use the version that is challenging but safe for <i>you</i> (wall or table pushups, chair squats, bed crunches…), and make it a little harder as you get stronger. Choose your version in the guide below, or with the <b>+ …</b> button on the Today page.</p>
      <p><b>How to do them:</b></p>
      <div class="chips">${EXERCISES.map((e) => `<button type="button" class="c-${e.key}" data-howto="${e.key}"><span class="dot"></span> ${e.name}</button>`).join("")}</div>
      <p class="muted" style="margin-top:6px">Tap <b>ⓘ How to</b> on each exercise card for the same guide.</p>
      <p style="margin-bottom:0">Self-care is part of self-love 💙</p>
    </section>
    <section class="card small">
      <h2>🧘 Warm-up &amp; mobility</h2>
      <p>Optional gentle moves before or after your reps. They don't count as reps — they just feel good.</p>
      <div class="chips">${MOBILITY.map((m, i) => `<button type="button" data-howto="mobility" data-n="${i}">${esc(m.label)}</button>`).join("")}</div>
    </section>
    ${flowCard()}
    <section class="card">
      <h2>Your data</h2>
      <div class="row" style="margin-top:0">
        <button class="btn ghost" data-action="signout">Sign out</button>
        <button class="btn danger" data-action="delete">Delete account</button>
      </div>
      <p class="muted small">Your reps are only visible to you. The group only sees everyone's reps added together. If you use the Weight page (under History), your weight stays on this phone only.</p>
    </section>`;
  $("#f-name").onsubmit = (ev) => {
    ev.preventDefault();
    guard(async () => {
      const name = $("#p-name").value.trim();
      await api.updateProfile({ display_name: name });
      state.profile.display_name = name; toast("Name saved"); render();
    });
  };
}

// ---------------------------------------------------------------------------
// Adding / deleting entries
// ---------------------------------------------------------------------------
// The first how-to version is the standard one: used until you pick another, and shown as "Basic".
const baseVariant = (k) => HOWTO[k][0].variant;
const lastVariant = (k) => localStorage.getItem("qsi-variant-" + k) || baseVariant(k);
const versionName = (k, v) => (v === baseVariant(k) ? "Basic" : v);
const MIXED = "Mixed versions"; // a corrected day total that replaces entries of several versions

async function addEntry(exercise, reps, variant = lastVariant(exercise), done_on = today()) {
  reps = Math.round(Number(reps));
  if (!(reps >= 1 && reps <= 1000)) return toast("Enter a number between 1 and 1000");
  if (done_on > END) return toast("The challenge ended on April 10 🎉");
  await guard(async () => {
    const row = await api.addEntry({ exercise, reps, variant: variant || null, done_on });
    state.entries.push(row);
    render();
    toast(`Added ${reps} ${EX[exercise].name.toLowerCase()}`, () => deleteEntry(row.id, true));
    maybeCelebrate(done_on);
  });
}
async function deleteEntry(id, silent = false) {
  await guard(async () => {
    await api.deleteEntry(id);
    state.entries = state.entries.filter((r) => r.id !== id);
    render();
    if (!silent) toast("Entry deleted");
  });
}

// ---------------------------------------------------------------------------
// "How to" exercise guide (texts and figures live in guide.js)
// ---------------------------------------------------------------------------
let stopFigure = () => {};
// k = "crunch" | "squat" | "pushup" | "mobility" | "flow"; n = which version / move to show
function openHowto(k, n) {
  const flow = k === "flow", mob = flow || k === "mobility", list = flow ? FLOW : mob ? MOBILITY : HOWTO[k], dlg = $("#howto-dialog");
  const mine = mob ? "" : lastVariant(k);
  if (n === undefined) n = Math.max(0, list.findIndex((v) => v.variant === mine)); // start on the version you use
  const h = list[n], name = flow ? FLOW_NAME : mob ? "Warm-up & mobility" : `How to do ${EX[k].name.toLowerCase()}`;
  $("#howto-body").innerHTML = `
    <h2><span class="dot"></span> ${name}</h2>
    ${mob ? "" : '<p class="muted small howto-lead">Pick the version that suits you — they all count the same:</p>'}
    <div class="chips howto-tabs">${list.map((v, i) => `<button type="button" data-n="${i}" aria-pressed="${i === n}">${v.variant && v.variant === mine ? "✓ " : ""}${esc(v.label)}</button>`).join("")}</div>
    ${flow ? FLOW_SVG(h) : FIGURE_SVG(h, esc(h.variant || h.label))}
    ${mob ? "" : h.variant === mine ? `<p class="small howto-mine">✓ Your + buttons log this version.</p>`
      : `<button type="button" class="btn ghost block howto-use">Use this version</button>`}
    <ol>${h.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    <p class="small"><b>💡 Tip:</b> ${esc(h.tip)}</p>
    ${h.look ? `<p class="small"><b>👀 Head:</b> ${esc(h.look)}</p>` : ""}
    ${h.harder ? `<p class="small"><b>🔥 Harder:</b> ${esc(h.harder)}</p>` : ""}
    ${mob ? '<p class="muted small">These moves are a bonus for your body — they are not logged as reps.</p>' : ""}
    <p class="muted small">${h.prop && h.prop !== "wall" ? "Use sturdy furniture that cannot slide. " : ""}Keep breathing, and stop if anything hurts. If you have an injury, osteoporosis, heart problems, recent surgery or other health concerns, ask a doctor or physiotherapist which version is right for you 💙</p>`;
  dlg.className = `sheet howto c-${k}`;
  stopFigure();
  stopFigure = flow ? animateFlow(dlg.querySelector(".howto-fig"), h) : animateFigure(dlg.querySelector(".howto-fig"), h.poses);
  dlg.querySelector(".howto-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) openHowto(k, Number(b.dataset.n)); };
  const use = dlg.querySelector(".howto-use");
  if (use) use.onclick = () => { localStorage.setItem("qsi-variant-" + k, h.variant); openHowto(k, n); render(); };
  if (!dlg.open) { dlg.showModal(); dlg.querySelector(".howto-close").focus({ preventScroll: true }); dlg.scrollTop = 0; }
}
$("#howto-dialog").addEventListener("close", () => stopFigure());
$("#howto-dialog").addEventListener("click", (e) => {
  // tap outside the sheet closes it (taps on buttons inside never do)
  if (e.target !== e.currentTarget) return;
  const r = e.currentTarget.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.currentTarget.close();
});

function openAddDialog(k) {
  const ex = EX[k];
  const dlg = $("#add-dialog");
  $("#add-title").textContent = `Add ${ex.name.toLowerCase()}`;
  $("#add-reps").value = "";
  $("#add-chips").innerHTML = [5, 10, 15, 20, 25, 30, 50, 111].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join("");
  $("#add-chips").onclick = (ev) => { const n = ev.target.dataset?.n; if (n) $("#add-reps").value = n; };
  const lv = lastVariant(k);
  $("#add-variant").innerHTML = ex.variants.map((v) => `<option value="${esc(v)}" ${v === lv ? "selected" : ""}>${v === baseVariant(k) ? `Basic (${esc(v.toLowerCase())})` : esc(v)}</option>`).join("");
  const t = today();
  const opts = [];
  for (let i = 0; i < 3; i++) {
    const d = addDays(t, -i);
    if (d >= WARMUP_FROM && d <= END) opts.push(`<option value="${d}">${i === 0 ? "Today" : i === 1 ? "Yesterday" : niceDate(d, true)}</option>`);
  }
  $("#add-date").innerHTML = opts.join("");
  $("#add-form").onsubmit = (ev) => {
    ev.preventDefault();
    const variant = $("#add-variant").value;
    localStorage.setItem("qsi-variant-" + k, variant);
    dlg.close();
    addEntry(k, $("#add-reps").value, variant, $("#add-date").value);
  };
  $("#add-cancel").onclick = () => dlg.close();
  dlg.showModal();
  setTimeout(() => $("#add-reps").focus(), 50);
}

// ---------------------------------------------------------------------------
// Goals Achieved page — Emily and Marttin take turns celebrating with you
// ---------------------------------------------------------------------------
const CHARACTERS = {
  emily: {
    name: "Emily", role: "QSI Head Cheerleader", figure: "💃", props: ["🎀", "🎀"],
    lines: [  // line N goes with clip emily-N
      "Hip hip — HOORAY! Week crushed, self-love unlocked 💙",
      "Gimme a Q! Gimme an S! Gimme an I! What's that spell? UNSTOPPABLE! 📣",
      "777 × 3?! You make it look easy! Pom-poms UP! 🎉",
      "I'm out of breath and I only did the cheering part! 😅",
      "The whole QSI galaxy is cheering for you right now ✨",
    ],
  },
  marttin: {
    name: "Marttin", role: "QSI Personal Trainer", figure: "🏋️", props: ["📢", "⏱️"],
    lines: [  // line N goes with clip marttin-N
      "*blows whistle* … I have nothing to correct. Outstanding work, recruit! 🫡",
      "I came here to push you harder. You already did it. Now I'm doing pushups out of respect. 💪",
      "I'm not crying, you're crying… OK, I'm crying. WEEK DONE! 🥲",
      "I just lifted two planets — and it's still not as impressive as your week! 🪐",
      "New training plan: Step 1 — be proud. Step 2 — repeat next week. 😎",
    ],
  },
};

// The last week ends with both of them together (clip: finale/finale-1.mp4)
const FINALE = {
  name: "Emily & Marttin", figure: "🏋️", props: ["🎆", "🎆"],
  quote: [["Emily", "777 a week? I squat trainers now!"], ["Marttin", "I did NOT approve this exercise!"]],
};

function weekComplete(w) {
  if (w < 1 || w > LAST_WEEK) return false;
  const [a, b] = weekRange(w), g = weekGoal(w);
  const t = sumBy((r) => r.done_on >= a && r.done_on <= b);
  return EXERCISES.every((e) => t[e.key] >= g);
}
// 1st achieved week = Emily, 2nd = Marttin, 3rd = Emily, ...
function celebrantFor(w) {
  let n = 0;
  for (let i = 1; i <= w; i++) if (weekComplete(i)) n++;
  n = Math.max(n, 1);
  // turn = how many times this person has celebrated with you (1, 2, 3 …) — picks their next clip
  return { who: n % 2 === 1 ? "emily" : "marttin", turn: Math.ceil(n / 2) };
}
function maybeCelebrate(day) {
  const w = weekNum(day);
  const key = "qsi-celebrated-w" + w;
  if (weekComplete(w) && !localStorage.getItem(key)) {
    localStorage.setItem(key, "1");
    setTimeout(() => showCelebration(w), 600);
  }
}

async function showCelebration(w, forcedN) {
  // forcedN (demo preview only): pretend this is the user's Nth achieved week
  const finale = w === LAST_WEEK && !forcedN;
  const { who, turn } = finale ? { who: "finale", turn: 1 } : forcedN ? { who: forcedN % 2 ? "emily" : "marttin", turn: Math.ceil(forcedN / 2) } : celebrantFor(w);
  const c = finale ? FINALE : CHARACTERS[who];
  const [a, b] = weekRange(w), g = weekGoal(w);
  const t = finale ? stats().total : sumBy((r) => r.done_on >= a && r.done_on <= b);
  const line = finale ? "" : c.lines[(turn - 1) % c.lines.length];
  const allGoals = finale && EXERCISES.every((e) => t[e.key] >= TOTAL_GOAL);
  const el = $("#celebrate");
  el.className = "celebrate-overlay who-" + who;
  el.innerHTML = `
    <canvas class="confetti" aria-hidden="true"></canvas>
    <div class="cel-inner">
      <div class="cel-kicker">${finale ? `${DAYS} DAYS · CHALLENGE COMPLETE` : `WEEK ${w} · GOALS ACHIEVED`}</div>
      <h2 class="cel-title">${finale ? "You made it! 🏆" : "You did it! 🎉"}</h2>
      <div class="cel-stage" id="cel-stage">
        <div class="cel-figure"><span class="p1">${c.props[0]}</span><span class="fig">${c.figure}</span><span class="p2">${c.props[1]}</span></div>
      </div>
      <div class="cel-who"><b>${esc(c.name)}</b>${c.role ? ` · ${c.role}` : ""}</div>
      ${finale ? `<div class="cel-quote">${c.quote.map(([n, q]) => `<div><b>${n}:</b> “${esc(q)}”</div>`).join("")}</div>
        ${allGoals ? `<div class="cel-gold">🥇 All ${fmt(TOTAL_GOAL)} × 3 reached!</div>` : ""}
        <p class="cel-sub">Your reps in the whole challenge:</p>` : `<blockquote class="cel-quote">“${esc(line)}”</blockquote>`}
      <div class="cel-stats">${EXERCISES.map((e) => `<div class="c-${e.key}"><span class="dot"></span> ${fmt(t[e.key])}<small>${finale ? "" : `/${fmt(g)} `}${e.name.toLowerCase()}</small></div>`).join("")}</div>
      ${finale ? `<p class="cel-sub">📸 Remember your Day 100 photo — and compare it with Day 1!<br>Thank you for training together with QSI 💙</p>` : ""}
      <button class="btn primary block" id="cel-close">${finale ? "Stronger together 🌌" : "Back to training 💪"}</button>
    </div>`;
  el.hidden = false;
  document.body.style.overflow = "hidden";
  $("#cel-close").onclick = () => { el.hidden = true; el.innerHTML = ""; document.body.style.overflow = ""; };
  runConfetti(el.querySelector("canvas"), finale ? 11000 : 3500);
  // Swap the placeholder for a real picture/animation if one has been uploaded
  const media = await guard(() => api.celebrationMedia(who));
  if (media && media.length && !el.hidden) {
    const m = media[(turn - 1) % media.length];
    const stage = $("#cel-stage");
    if (m.video) {
      // Plays once with sound and stops on the last frame (the big finish). Tap to watch again.
      // Phones may block sound until the user taps — then it starts muted with a "Tap for sound" button.
      stage.innerHTML = `<video src="${esc(m.url)}" playsinline preload="auto" aria-label="${esc(c.name)} celebrating"></video>
        <button type="button" class="cel-sound" aria-label="Sound"></button>
        <button type="button" class="cel-replay" hidden>↻ Replay</button>`;
      const v = stage.querySelector("video"), rb = stage.querySelector(".cel-replay"), sb = stage.querySelector(".cel-sound");
      const showSound = () => {
        sb.textContent = v.muted ? "🔇 Tap for sound" : "🔊";
        sb.classList.toggle("off", v.muted);
      };
      const start = (muted) => {
        v.muted = muted; v.currentTime = 0; rb.hidden = true; showSound();
        return v.play();
      };
      const replay = () => start(v.muted).catch(() => (rb.hidden = false));
      sb.onclick = () => {
        const turnOn = v.muted;
        localStorage.setItem("qsi-sound", turnOn ? "on" : "off");
        if (turnOn) start(false).catch(() => {});   // restart so the sound is heard from the beginning
        else { v.muted = true; showSound(); }
      };
      v.onended = () => (rb.hidden = false);
      v.onclick = replay; rb.onclick = replay;
      const wantSound = localStorage.getItem("qsi-sound") !== "off";
      (wantSound ? start(false) : Promise.reject())
        .catch(() => start(true))
        .catch(() => (rb.hidden = false));
    } else {
      stage.innerHTML = `<img src="${esc(m.url)}" alt="${esc(c.name)} celebrating">`;
    }
  }
}

function runConfetti(canvas, ms) { // ms = how long before it fades out
  if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  const W = (canvas.width = innerWidth), H = (canvas.height = innerHeight);
  const colors = ["#5eead4", "#a78bfa", "#fbbf24", "#e8ecff", "#f472b6", "#8ea6ff"];
  const parts = Array.from({ length: 160 }, () => ({
    x: Math.random() * W, y: -20 - Math.random() * H * 0.6, s: 5 + Math.random() * 6,
    vy: 2 + Math.random() * 3.5, vx: -1.5 + Math.random() * 3, r: Math.random() * 6, vr: -0.2 + Math.random() * 0.4,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const t0 = performance.now();
  (function frame(now) {
    if (!canvas.isConnected) return;
    ctx.clearRect(0, 0, W, H);
    const fade = Math.max(0, 1 - (now - t0 - ms) / 1500);
    ctx.globalAlpha = fade;
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.r += p.vr; if (p.y > H + 20 && now - t0 < ms - 3500) p.y = -20; // keep it raining in the finale
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
    }
    if (fade > 0) requestAnimationFrame(frame);
  })(t0);
}

// Correct a day: set the day's total for each exercise
function openDayDialog(day) {
  const dlg = $("#day-dialog");
  const max = today() < END ? today() : END;
  const dateInput = $("#day-date");
  dateInput.min = WARMUP_FROM; dateInput.max = max;
  const fill = (d) => {
    dateInput.value = d;
    $("#day-label").textContent = niceDate(d, true);
    $("#day-fields").innerHTML = EXERCISES.map((e) => {
      const n = state.entries.filter((r) => r.done_on === d && r.exercise === e.key).reduce((a, r) => a + r.reps, 0);
      return `<label class="c-${e.key}"><span class="dot"></span> ${e.name}
        <input type="number" inputmode="numeric" min="0" max="5000" data-ex="${e.key}" data-old="${n}" value="${n}"></label>`;
    }).join("");
  };
  fill(day > max ? max : day < WARMUP_FROM ? WARMUP_FROM : day);
  dateInput.onchange = () => { if (dateInput.value >= WARMUP_FROM && dateInput.value <= max) fill(dateInput.value); };
  $("#day-cancel").onclick = () => dlg.close();
  $("#day-form").onsubmit = async (ev) => {
    ev.preventDefault();
    const d = dateInput.value;
    const changes = [...$("#day-fields").querySelectorAll("input")]
      .map((i) => ({ ex: i.dataset.ex, old: Number(i.dataset.old), n: Math.round(Number(i.value || 0)) }))
      .filter((c) => c.n !== c.old);
    if (changes.some((c) => !(c.n >= 0 && c.n <= 5000))) return toast("Use numbers between 0 and 5000");
    dlg.close();
    if (!changes.length) return;
    await guard(async () => {
      for (const c of changes) {
        const variants = [...new Set(state.entries.filter((r) => r.done_on === d && r.exercise === c.ex).map((r) => r.variant || ""))];
        await api.setDayTotal(d, c.ex, c.n, variants.length > 1 ? MIXED : variants.length ? variants[0] : lastVariant(c.ex));
      }
      state.entries = await api.entries();
      render();
      toast(`${niceDate(d)} corrected`);
      maybeCelebrate(d);
    });
  };
  dlg.showModal();
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------
view.addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  if (weightClick(b)) return;
  if (b.dataset.add) return addEntry(b.dataset.add, b.dataset.n);
  if (b.dataset.more) return openAddDialog(b.dataset.more);
  if (b.dataset.del) { if (confirm("Delete this entry?")) deleteEntry(Number(b.dataset.del)); return; }
  if (b.dataset.hist) { state.histMode = b.dataset.hist; return render(); }
  if (b.dataset.editday) return openDayDialog(b.dataset.editday);
  if (b.dataset.howto) return openHowto(b.dataset.howto, b.dataset.n && Number(b.dataset.n));
  const a = b.dataset.action;
  if (a === "celebrate") return showCelebration(Number(b.dataset.week));
  if (a === "preview" && b.dataset.n === "finale") return showCelebration(LAST_WEEK);
  if (a === "preview") return showCelebration(Math.max(1, weekNum(today())), Number(b.dataset.n));
  if (a === "flow") return startFlow();
  if (a === "signout") return guard(async () => { await api.signOut(); location.reload(); });
  if (a === "delete") {
    if (confirm("Delete your account and ALL your reps permanently (and any weights saved on this phone)? This cannot be undone.") &&
        prompt('Type DELETE to confirm') === "DELETE") {
      return guard(async () => { await api.deleteAccount(); clearWeight(); location.reload(); });
    }
  }
});
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));

async function loadAll() {
  state.profile = await api.profile();
  state.entries = state.profile ? await api.entries() : [];
}

// Refresh when the app comes back to the foreground (e.g. a new day started)
let lastDay = today();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.profile) {
    if (today() !== lastDay) lastDay = today();
    guard(async () => { state.entries = await api.entries(); render(); });
  }
});

(async function start() {
  if (isDemo) $("#demo-banner").hidden = false;
  view.innerHTML = `<section class="card"><p class="muted small">Loading…</p></section>`;
  await guard(async () => {
    state.user = await api.user();
    if (state.user) await loadAll();
  });
  render();
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
