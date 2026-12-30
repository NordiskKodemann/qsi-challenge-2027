/* My weight — optional and private. Everything here stays in this browser's localStorage:
   nothing in this file talks to the server, and it must stay that way.
   Stored as { unit, entries: [{ d: "YYYY-MM-DD", kg }] }, one entry per day. */
"use strict";

const LB = 0.45359237; // kg in one pound
const W_UNITS = [["kg", "kg"], ["lb", "lb (pounds)"], ["st", "st + lb (stones)"]];
const W_MIN = 20, W_MAX = 400; // kg — only there to catch typing mistakes

// One set of weights per signed-in user, in case two people share a phone
const weightKey = () => "qsi-weight-" + (state.user?.id || "demo");

function loadWeight() {
  let w = {};
  try { w = JSON.parse(localStorage.getItem(weightKey())) || {}; } catch { /* unreadable: start empty */ }
  const region = (navigator.language || "").toUpperCase();
  const guess = /-US$/.test(region) ? "lb" : /-(GB|IE)$/.test(region) ? "st" : "kg";
  return {
    unit: W_UNITS.some(([u]) => u === w.unit) ? w.unit : guess,
    entries: (Array.isArray(w.entries) ? w.entries : []).filter((e) => e && e.d && e.kg > 0).sort((a, b) => (a.d < b.d ? -1 : 1)),
  };
}
function saveWeight(w) {
  try { localStorage.setItem(weightKey(), JSON.stringify(w)); return true; }
  catch { toast("Could not save on this phone — storage is full or blocked"); return false; }
}
const clearWeight = () => localStorage.removeItem(weightKey());

// Numbers are rounded to 0.1 in the unit you see (stones are counted in pounds)
const inUnit = (kg, unit) => Math.round((unit === "kg" ? kg : kg / LB) * 10) / 10;
function amount(n, unit) { // n is a positive number in kg or lb
  if (unit !== "st") return `${n} ${unit}`;
  const st = Math.floor(n / 14), lb = Math.round((n - st * 14) * 10) / 10;
  return st ? `${st} st ${lb} lb` : `${lb} lb`;
}
const showWeight = (kg, unit) => amount(inUnit(kg, unit), unit);
function showChange(from, to, unit) {
  const d = Math.round((inUnit(to, unit) - inUnit(from, unit)) * 10) / 10;
  return d === 0 ? "No change" : (d > 0 ? "+" : "−") + amount(Math.abs(d), unit);
}
// "72,5" and "72.5" both work; returns NaN for anything else
const readNum = (s) => (/^\d{1,3}([.,]\d{1,2})?$/.test(s.trim()) ? Number(s.trim().replace(",", ".")) : NaN);

function weightChart(w) {
  const pts = w.entries.map((e) => ({ x: toUTC(e.d) / 86400000, y: inUnit(e.kg, w.unit) }));
  const W = 340, H = 170, L = w.unit === "st" ? 64 : 38, R = 14, T = 12, B = 26;
  // Never zoom in closer than about 4 kg, so normal day-to-day changes don't look dramatic
  const ys = pts.map((p) => p.y), least = w.unit === "kg" ? 4 : 8;
  const mid = (Math.min(...ys) + Math.max(...ys)) / 2, half = Math.max(least, Math.max(...ys) - Math.min(...ys)) / 2;
  const step = (w.unit === "st" ? [2, 7, 14, 28, 56, 112, 224] : [1, 2, 5, 10, 20, 50, 100, 200]).find((s) => (2 * half) / s <= 4);
  const lo = Math.floor((mid - half) / step) * step, hi = Math.ceil((mid + half) / step) * step;
  const x0 = pts[0].x, x1 = pts[pts.length - 1].x;
  const X = (x) => L + ((x - x0) / (x1 - x0)) * (W - L - R), Y = (y) => T + ((hi - y) / (hi - lo)) * (H - T - B);
  let grid = "";
  for (let v = lo; v <= hi; v += step) {
    grid += `<line class="wg" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${w.unit === "st" ? amount(v, "st") : v}</text>`;
  }
  const last = w.entries.length - 1;
  return `<p class="small w-read" id="w-read"></p>
    <svg class="w-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Your weight over time. The same numbers are in the list below.">
      ${grid}
      <text x="${L}" y="${H - 6}">${niceDate(w.entries[0].d)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${niceDate(w.entries[last].d)}</text>
      <line class="wx" id="w-cross" y1="${T}" y2="${H - B}"/>
      <polyline points="${pts.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ")}"/>
      ${pts.map((p) => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${pts.length > 30 ? 2.5 : 4}"/>`).join("")}
    </svg>`;
}
function wireChart(w) { // touch or point at the chart to read a day
  const svg = $(".w-chart");
  if (!svg) return;
  const dots = [...svg.querySelectorAll("circle")];
  const pick = (i) => {
    dots.forEach((c, n) => c.classList.toggle("on", n === i));
    const x = dots[i].getAttribute("cx"), line = $("#w-cross");
    line.setAttribute("x1", x); line.setAttribute("x2", x);
    $("#w-read").innerHTML = `<b>${showWeight(w.entries[i].kg, w.unit)}</b> <span class="muted">· ${niceDate(w.entries[i].d, true)}</span>`;
  };
  const near = (ev) => {
    const r = svg.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
    let best = 0;
    dots.forEach((c, i) => { if (Math.abs(c.getAttribute("cx") - x) < Math.abs(dots[best].getAttribute("cx") - x)) best = i; });
    pick(best);
  };
  svg.onpointerdown = near; svg.onpointermove = near;
  pick(dots.length - 1);
}

function weightHtml() {
  const w = loadWeight(), n = w.entries.length, first = w.entries[0], last = w.entries[n - 1];
  const units = `<div class="chips w-units" role="group" aria-label="Weight unit">${W_UNITS.map(([u, label]) =>
    `<button type="button" data-wunit="${u}" aria-pressed="${u === w.unit}">${label}</button>`).join("")}</div>`;
  const priv = `<section class="card small">
      <h2>🔒 Only on this phone</h2>
      <p>Your weight never leaves this phone. It is not sent to the app's database, and nobody in QSI can see it.</p>
      <p style="margin-bottom:0">That also means there is no backup: if you change phone, delete the app or clear your browser data, your weights are gone. Use the app from your home screen, and note the important numbers somewhere else too.</p>
      ${n ? '<button class="btn danger block" style="margin-top:12px" data-action="weight-clear">Delete all my weights</button>' : ""}
    </section>`;
  if (!n) return `<section class="card">
      <h2>⚖️ My weight <span class="muted small">(optional)</span></h2>
      <p class="muted small">Want to follow your weight during the challenge? Pick your unit and add your starting weight. If not, just skip this page.</p>
      ${units}
      <button class="btn primary block" style="margin-top:14px" data-wadd="">Add starting weight</button>
    </section>` + priv;
  return `<section class="card">
      <h2>⚖️ My weight</h2>
      <div class="totals3 w-sum ${w.unit}">
        <div><div class="n">${showWeight(first.kg, w.unit)}</div><div class="l">Start<br>${niceDate(first.d)}</div></div>
        <div><div class="n">${showWeight(last.kg, w.unit)}</div><div class="l">Latest<br>${niceDate(last.d)}</div></div>
        <div><div class="n">${n > 1 ? showChange(first.kg, last.kg, w.unit) : "–"}</div><div class="l">Change<br>since start</div></div>
      </div>
      ${n > 1 ? weightChart(w) : '<p class="muted small">Add another weight later to see your chart.</p>'}
      <button class="btn primary block" style="margin:12px 0" data-wadd="">+ Add weight</button>
      ${units}
      <p class="muted small" style="margin-bottom:0">Weight naturally goes up and down from day to day, and it can rise as you build muscle. Once a week at most is plenty 💙</p>
    </section>
    <section class="card"><h2>All weights</h2>
      ${w.entries.slice().reverse().map((e) => `<div class="entry"><span class="grow"><b>${showWeight(e.kg, w.unit)}</b></span>
        <span class="muted small">${niceDate(e.d, true)}</span>
        <button data-wadd="${esc(e.d)}" aria-label="Edit weight for ${niceDate(e.d)}">✏️</button>
        <button data-wdel="${esc(e.d)}" aria-label="Delete weight for ${niceDate(e.d)}">✕</button></div>`).join("")}
    </section>` + priv;
}

// day = "" for a new weight, or the date of the entry to change
function openWeightDialog(day) {
  const w = loadWeight(), dlg = $("#weight-dialog"), st = w.unit === "st";
  const old = w.entries.find((e) => e.d === day), v = old && inUnit(old.kg, w.unit);
  $("#weight-title").textContent = old ? "Change weight" : w.entries.length ? "Add weight" : "Starting weight";
  $("#weight-main-label").textContent = st ? "Stones (st)" : `Weight (${w.unit})`;
  $("#weight-lb-row").hidden = !st;
  $("#weight-main").value = !old ? "" : st ? Math.floor(v / 14) : v;
  $("#weight-lb").value = old && st ? Math.round((v % 14) * 10) / 10 : "";
  $("#weight-err").textContent = "";
  const date = $("#weight-date");
  date.min = WARMUP_FROM; date.max = today(); date.value = old ? day : today();
  $("#weight-cancel").onclick = () => dlg.close();
  $("#weight-form").onsubmit = (ev) => {
    ev.preventDefault();
    const main = readNum($("#weight-main").value), lb = st ? readNum($("#weight-lb").value || "0") : 0;
    const kg = st ? (main * 14 + lb) * LB : w.unit === "lb" ? main * LB : main;
    const bad = (msg) => { $("#weight-err").textContent = msg; };
    if (st && (!Number.isInteger(main) || !(lb < 14))) return bad("Use whole stones, and pounds from 0 to 13.9");
    if (!(kg >= W_MIN && kg <= W_MAX)) return bad(`Enter a weight between ${showWeight(W_MIN, w.unit)} and ${showWeight(W_MAX, w.unit)}`);
    const d = date.value;
    if (!(d >= date.min && d <= date.max)) return bad(`Pick a date from ${niceDate(date.min)} to today`);
    if (d !== day && w.entries.some((e) => e.d === d) && !confirm(`Replace the weight you already have for ${niceDate(d)}?`)) return;
    // Unchanged number (only the date moved): keep the exact stored value
    const exact = old && inUnit(kg, w.unit) === v ? old.kg : kg;
    w.entries = w.entries.filter((e) => e.d !== d && e.d !== day).concat({ d, kg: exact });
    if (!saveWeight(w)) return;
    navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it
    dlg.close(); render(); toast("Weight saved on this phone");
  };
  dlg.showModal();
  setTimeout(() => $("#weight-main").focus(), 50);
}

function weightClick(b) { // returns true when the button belonged to the weight page
  if (b.dataset.wadd !== undefined) openWeightDialog(b.dataset.wadd);
  else if (b.dataset.wunit) { const w = loadWeight(); w.unit = b.dataset.wunit; if (saveWeight(w)) render(); }
  else if (b.dataset.wdel) {
    if (!confirm(`Delete the weight for ${niceDate(b.dataset.wdel)}?`)) return true;
    const w = loadWeight(); w.entries = w.entries.filter((e) => e.d !== b.dataset.wdel);
    if (saveWeight(w)) render();
  } else if (b.dataset.action === "weight-clear") {
    if (confirm("Delete all your weights from this phone? This cannot be undone.")) { clearWeight(); render(); toast("Weights deleted"); }
  } else return false;
  return true;
}
