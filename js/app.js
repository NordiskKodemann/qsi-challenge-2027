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
    variants: ["Crunch", "Sit-up", "Bed lift (no hands)", "Incline sit-up", "Russian twists", "Bicycle kicks", "Weighted", "Obliques"] },
  { key: "squat", name: "Squats", one: "squat",
    variants: ["Air squat", "Chair / toilet squat", "Glute squeezes", "Thigh squeezes", "Toes / incline", "Bulgarian split squat", "Sumo squat", "Weighted", "Pulses / slow", "Star jumps"] },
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

function exerciseCard(ex, s) {
  const k = ex.key;
  const wk = s.week[k], goal = s.goalW;
  const wp = pct(wk, goal);
  const doneWeek = wk >= goal;
  const rows = s.ph === "before" ? `
      <div class="stat"><span>Today</span><b>${fmt(s.day[k])} / ${DAILY}</b></div>
      <div class="stat"><span>This week</span><b>${fmt(wk)} / ${fmt(goal)}</b></div>
      <div class="stat"><span>Warm-up total</span><b>${fmt(s.warm[k])}</b></div>` : `
      ${s.ph === "during" ? `<div class="stat"><span>Today</span><b>${fmt(s.day[k])} / ${DAILY}</b></div>` : ""}
      <div class="stat"><span>${s.ph === "after" ? "Last week" : "This week"}</span><b>${fmt(wk)} / ${fmt(goal)}</b></div>
      <div class="stat"><span>Total</span><b>${fmt(s.total[k])} / ${fmt(TOTAL_GOAL)}</b></div>
      <div class="stat"><span>Total done</span><b>${pct(s.total[k], TOTAL_GOAL)}%</b></div>`;
  return `<section class="card c-${k}">
    <div class="ex">
      <div class="ring">${ring(wk, goal, COLORS[k])}<div class="pct"><div>${Math.round(wp)}%<small>week</small></div></div></div>
      <div>
        <h3><span class="dot"></span>${ex.name} ${doneWeek ? '<span class="done">✓ week done</span>' : ""}
          <button type="button" class="howto-btn" data-howto="${k}" aria-label="How to do ${ex.name.toLowerCase()}">ⓘ How to</button></h3>
        ${rows}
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
    <span class="grow"><b>${fmt(r.reps)}</b> ${ex.name.toLowerCase()}${r.variant ? ` <span class="muted">· ${esc(r.variant)}</span>` : ""}</span>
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
      `<button type="button" data-action="preview" data-n="${n}">${n} ${n % 2 ? "Emily" : "Marttin"}</button>`).join("")}</div></section>` : "";
  view.innerHTML = demoPreview + phaseCard(s) + (done ? `<button class="btn trophy block" data-action="celebrate" data-week="${s.w}">🏆 Week ${s.w} goals achieved — celebrate again!</button>` : "") +
    photoCard(s) + EXERCISES.map((e) => exerciseCard(e, s)).join("") +
    (s.ph === "after" ? "" : `<section class="card"><h2>Today's log</h2>
      ${todays.length ? todays.map((r) => entryRow(r)).join("") : '<p class="muted small">Nothing yet today — tap a + button above.</p>'}
      <button class="btn ghost block" style="margin-top:12px" data-editday="${s.t}">✏️ Correct a day's numbers</button>
    </section>`);
}

function renderHistory() {
  const s = stats();
  let body = "";
  if (state.histMode === "weeks") {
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
    </div>` + body;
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
      <p>“Crunch”, “squat” and “pushup” are in quotes on purpose: use the version that is challenging but safe for <i>you</i> (wall or table pushups, chair squats, bed crunches…), and make it a little harder as you get stronger. Pick the variant with the <b>+ …</b> button on the Today page.</p>
      <p><b>How to do them:</b></p>
      <div class="chips">${EXERCISES.map((e) => `<button type="button" class="c-${e.key}" data-howto="${e.key}"><span class="dot"></span> ${e.name}</button>`).join("")}</div>
      <p class="muted" style="margin-top:6px">Tap <b>ⓘ How to</b> on each exercise card for the same guide.</p>
      <p style="margin-bottom:0">Self-care is part of self-love 💙</p>
    </section>
    <section class="card">
      <h2>Your data</h2>
      <div class="row" style="margin-top:0">
        <button class="btn ghost" data-action="signout">Sign out</button>
        <button class="btn danger" data-action="delete">Delete account</button>
      </div>
      <p class="muted small">Your reps are only visible to you. The group only sees everyone's reps added together.</p>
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
const lastVariant = (k) => localStorage.getItem("qsi-variant-" + k) || "";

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
// "How to" exercise guide: animated stick figures (side view) + short steps
// ---------------------------------------------------------------------------
// Each pose is a set of joints; the figure eases back and forth between pose A and B.
const HOWTO = {
  crunch: {
    poses: [
      { head: [41, 100], neck: [52, 104], hip: [86, 104], knee: [104, 84], ankle: [118, 104], toe: [128, 106], elbow: [64, 96], hand: [72, 102] },
      { head: [49, 78], neck: [56.6, 87], hip: [86, 104], knee: [104, 84], ankle: [118, 104], toe: [128, 106], elbow: [70.9, 86.1], hand: [74.9, 95.3] },
    ],
    steps: [
      "Lie on your back, knees bent, feet flat on the floor.",
      "Cross your arms over your chest (or hands lightly at your ears — never pull on your neck).",
      "Breathe out and tighten your belly to lift your shoulder blades off the floor.",
      "Pause, then lower slowly. Your lower back stays on the floor.",
    ],
    easier: "Bed lift, or just lift your head and shoulders a little.",
    harder: "Sit-ups, bicycle kicks, Russian twists, weighted.",
    tip: "Look up at the ceiling and keep a fist of space between chin and chest.",
  },
  squat: {
    poses: [
      { head: [100, 14], neck: [100, 24], hip: [99, 56], knee: [101, 82], ankle: [100, 106], toe: [114, 106], elbow: [101, 39], hand: [102, 53] },
      { head: [112.7, 47.8], neck: [107, 56], hip: [89, 82], knee: [114, 86], ankle: [100, 106], toe: [114, 106], elbow: [122, 57], hand: [136, 57] },
    ],
    steps: [
      "Stand with your feet shoulder-width apart, toes pointing slightly out.",
      "Push your hips back and bend your knees, as if sitting down on a chair.",
      "Keep your chest up, heels on the floor and knees in line with your toes.",
      "Go as low as feels good, then press through your heels to stand up.",
    ],
    easier: "Chair / toilet squat — sit down lightly and stand up again.",
    harder: "Sumo squat, Bulgarian split squat, slow pulses, weighted, star jumps.",
    tip: "Reaching your arms forward helps you balance.",
  },
  pushup: {
    poses: [
      { head: [138.5, 74.7], neck: [128, 78], hip: [88, 90.7], knee: [64, 98.4], ankle: [40, 106], toe: [36, 108], elbow: [128, 93], hand: [128, 108] },
      { head: [139, 99.3], neck: [128, 100], hip: [88, 102.7], knee: [64, 104.4], ankle: [40, 106], toe: [36, 108], elbow: [113.5, 104], hand: [128, 108] },
    ],
    steps: [
      "Hands on the floor, a little wider than your shoulders.",
      "Make your body one straight line from head to heels — tighten belly and bottom.",
      "Bend your elbows (angled about 45° from your body) and lower your chest toward the floor.",
      "Push back up until your arms are straight.",
    ],
    easier: "Wall, table / counter or knee pushups — keep the same straight line.",
    harder: "Feet up (decline), clap, dive bomber.",
    tip: "Breathe out on the way up.",
  },
};

function figurePaths(p) {
  const P = (j) => p[j].map((v) => v.toFixed(1)).join(" ");
  return {
    body: `M${P("toe")} L${P("ankle")} L${P("knee")} L${P("hip")} L${P("neck")} M${P("neck")} L${P("elbow")} L${P("hand")}`,
    head: p.head,
  };
}

let howtoAnim = 0;
function openHowto(k) {
  const ex = EX[k], h = HOWTO[k], dlg = $("#howto-dialog");
  $("#howto-body").innerHTML = `
    <h2><span class="dot"></span> How to do ${ex.name.toLowerCase()}</h2>
    <svg class="howto-fig" viewBox="20 4 160 108" role="img" aria-label="Animated stick figure doing ${ex.name.toLowerCase()}">
      <line x1="20" y1="109.5" x2="180" y2="109.5" class="floor"/>
      <path class="limbs"/><circle r="8" class="headc"/>
    </svg>
    <ol>${h.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    <p class="small"><b>💡 Tip:</b> ${esc(h.tip)}</p>
    <p class="small"><b>🟢 Easier:</b> ${esc(h.easier)}<br><b>🔥 Harder:</b> ${esc(h.harder)}</p>
    <p class="muted small" style="margin-bottom:0">Move slowly and with control. Stop if anything hurts, and check with a doctor if you have an injury or health concerns 💙</p>`;
  dlg.className = `sheet howto c-${k}`;
  const path = dlg.querySelector(".limbs"), head = dlg.querySelector(".headc");
  const [A, B] = h.poses;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const draw = (t) => {
    const p = {};
    for (const j in A) p[j] = [A[j][0] + (B[j][0] - A[j][0]) * t, A[j][1] + (B[j][1] - A[j][1]) * t];
    const f = figurePaths(p);
    path.setAttribute("d", f.body);
    head.setAttribute("cx", f.head[0].toFixed(1)); head.setAttribute("cy", f.head[1].toFixed(1));
  };
  const CYCLE = 3200; // ms for down + up, with a short pause at each end
  const frame = (now) => {
    const ph = (now % CYCLE) / CYCLE;                       // 0..1
    let t = ph < 0.5 ? ph * 2 : 2 - ph * 2;                 // 0 → 1 → 0
    t = Math.min(1, Math.max(0, (t - 0.1) / 0.8));          // hold at both ends
    t = reduced ? Math.round(t) : 0.5 - Math.cos(Math.PI * t) / 2; // ease in-out
    draw(t);
    howtoAnim = requestAnimationFrame(frame);
  };
  cancelAnimationFrame(howtoAnim);
  draw(0);
  howtoAnim = requestAnimationFrame(frame);
  dlg.showModal();
  dlg.querySelector(".howto-close").focus();
}
$("#howto-dialog").addEventListener("close", () => cancelAnimationFrame(howtoAnim));
$("#howto-dialog").addEventListener("click", (e) => {
  // tap outside the sheet closes it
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
  $("#add-variant").innerHTML = `<option value="">—</option>` + ex.variants.map((v) => `<option ${v === lv ? "selected" : ""}>${esc(v)}</option>`).join("");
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
  const { who, turn } = forcedN ? { who: forcedN % 2 ? "emily" : "marttin", turn: Math.ceil(forcedN / 2) } : celebrantFor(w);
  const c = CHARACTERS[who];
  const [a, b] = weekRange(w), g = weekGoal(w);
  const t = sumBy((r) => r.done_on >= a && r.done_on <= b);
  const line = c.lines[(turn - 1) % c.lines.length];
  const el = $("#celebrate");
  el.className = "celebrate-overlay who-" + who;
  el.innerHTML = `
    <canvas class="confetti" aria-hidden="true"></canvas>
    <div class="cel-inner">
      <div class="cel-kicker">WEEK ${w} · GOALS ACHIEVED</div>
      <h2 class="cel-title">You did it! 🎉</h2>
      <div class="cel-stage" id="cel-stage">
        <div class="cel-figure"><span class="p1">${c.props[0]}</span><span class="fig">${c.figure}</span><span class="p2">${c.props[1]}</span></div>
      </div>
      <div class="cel-who"><b>${c.name}</b> · ${c.role}</div>
      <blockquote class="cel-quote">“${esc(line)}”</blockquote>
      <div class="cel-stats">${EXERCISES.map((e) => `<div class="c-${e.key}"><span class="dot"></span> ${fmt(t[e.key])}<small>/${fmt(g)} ${e.name.toLowerCase()}</small></div>`).join("")}</div>
      <button class="btn primary block" id="cel-close">Back to training 💪</button>
    </div>`;
  el.hidden = false;
  document.body.style.overflow = "hidden";
  $("#cel-close").onclick = () => { el.hidden = true; el.innerHTML = ""; document.body.style.overflow = ""; };
  runConfetti(el.querySelector("canvas"));
  // Swap the placeholder for a real picture/animation if one has been uploaded
  const media = await guard(() => api.celebrationMedia(who));
  if (media && media.length && !el.hidden) {
    const m = media[(turn - 1) % media.length];
    const stage = $("#cel-stage");
    if (m.video) {
      // Plays once with sound and stops on the last frame (the big finish). Tap to watch again.
      // Phones may block sound until the user taps — then it starts muted with a "Tap for sound" button.
      stage.innerHTML = `<video src="${esc(m.url)}" playsinline preload="auto" aria-label="${c.name} celebrating"></video>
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
      stage.innerHTML = `<img src="${esc(m.url)}" alt="${c.name} celebrating">`;
    }
  }
}

function runConfetti(canvas) {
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
    const fade = Math.max(0, 1 - (now - t0 - 3500) / 1500);
    ctx.globalAlpha = fade;
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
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
        await api.setDayTotal(d, c.ex, c.n, variants.length === 1 ? variants[0] : lastVariant(c.ex));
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
  if (b.dataset.add) return addEntry(b.dataset.add, b.dataset.n);
  if (b.dataset.more) return openAddDialog(b.dataset.more);
  if (b.dataset.del) { if (confirm("Delete this entry?")) deleteEntry(Number(b.dataset.del)); return; }
  if (b.dataset.hist) { state.histMode = b.dataset.hist; return render(); }
  if (b.dataset.editday) return openDayDialog(b.dataset.editday);
  if (b.dataset.howto) return openHowto(b.dataset.howto);
  const a = b.dataset.action;
  if (a === "celebrate") return showCelebration(Number(b.dataset.week));
  if (a === "preview") return showCelebration(Math.max(1, weekNum(today())), Number(b.dataset.n));
  if (a === "signout") return guard(async () => { await api.signOut(); location.reload(); });
  if (a === "delete") {
    if (confirm("Delete your account and ALL your reps permanently? This cannot be undone.") &&
        prompt('Type DELETE to confirm') === "DELETE") {
      return guard(async () => { await api.deleteAccount(); location.reload(); });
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
