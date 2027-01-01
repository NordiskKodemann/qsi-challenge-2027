// "Marttin's Mom's Morning Flow": nine gentle standing moves, a small 3D stick figure, and an optional timer.
// Nothing here is logged or saved (except the sound on/off choice on this phone).
"use strict";

const FLOW_NAME = "Marttin's Mom's Morning Flow";
const FLOW_SECONDS = 60, FLOW_READY = 5; // one minute per move, a few seconds to get ready before each

/* ---- The figure ----
   It stands at x = 0 and faces you; "r" is the limb on the right side of the screen. Angles are in degrees.
   p: [x, height, forward] of the hips   pitch: bend forward   twist: turn the chest (+ = to the right)
   nod: head forward (+) or back (−)     fr / fl: feet [x, height, forward]   heel: how far the heels are lifted
   r / l: arms [upper lift, upper direction, forearm lift, forearm direction], seen from the chest:
     lift 0 = down, 90 = level, 180 = up; direction 0 = out to the side, 90 = forward, 180 = across, −90 = back */
const REST = { p: [0, 53, 0], pitch: 0, twist: 0, nod: 0, heel: 0, fr: [8, 3, 0], fl: [-8, 3, 0], r: [8, 0, 8, 0], l: [8, 0, 8, 0] };
const P = (o) => ({ ...REST, ...o });
const both = (...a) => ({ r: a, l: a });
const wide = (x) => ({ fr: [x, 3, 0], fl: [-x, 3, 0] });

const FLOW = [
  { label: "Full-body swing", view: 62, step: 1000,
    poses: [
      P({ p: [0, 53, 0], nod: -14, ...both(172, 90, 172, 90) }),
      P({ p: [0, 46, -9], pitch: 50, nod: 12, ...both(-25, 90, -25, 90) }),
    ],
    steps: ["Stand tall with your feet hip-width apart.", "Bend your knees softly, fold forward and let your arms swing down and back.", "Swing up again and reach both arms overhead."],
    look: "Down as you fold, up as you reach.",
    tip: "Easier: make the swing smaller and only lift your arms to shoulder height." },
  { label: "High side swings", view: 0, step: 850,
    poses: [
      P({ ...wide(20), p: [8, 50, 0], twist: 50, ...both(135, 90, 140, 90) }),
      P({ ...wide(20), p: [0, 44, 0], ...both(15, 70, 15, 70) }),
      P({ ...wide(20), p: [-8, 50, 0], twist: -50, ...both(135, 90, 140, 90) }),
      P({ ...wide(20), p: [0, 44, 0], ...both(15, 70, 15, 70) }),
    ],
    steps: ["Stand with your feet wide and your knees soft.", "Move your weight to one side and sweep both arms up that way.", "Let your arms swing down through the middle and up to the other side."],
    look: "Follow your hands.",
    tip: "Easier: keep your feet closer together and swing lower." },
  { label: "Level side swings", view: 0, step: 850,
    poses: [
      P({ ...wide(20), p: [8, 50, 0], twist: 68, r: [88, 90, 88, 90], l: [88, 80, 88, 110] }),
      P({ ...wide(20), p: [0, 47, 0], ...both(40, 60, 40, 70) }),
      P({ ...wide(20), p: [-8, 50, 0], twist: -68, l: [88, 90, 88, 90], r: [88, 80, 88, 110] }),
      P({ ...wide(20), p: [0, 47, 0], ...both(40, 60, 40, 70) }),
    ],
    steps: ["Keep your feet wide.", "Swing your arms from side to side at shoulder height.", "Let your chest turn and your back heel lift so your knees can follow."],
    look: "Turn your head together with your chest.",
    tip: "Easier: bend your elbows and turn less." },
  { label: "Loose twists", view: 0, step: 1000,
    poses: [
      P({ twist: 62, l: [48, 95, 55, 130], r: [40, -60, 45, -110] }),
      P({ twist: -62, r: [48, 95, 55, 130], l: [40, -60, 45, -110] }),
    ],
    steps: ["Stand with your feet hip-width apart and your knees soft.", "Turn your upper body from side to side.", "Keep your arms heavy and loose, and let them wrap around you."],
    look: "Turn your head together with your chest.",
    tip: "Easier: turn less, or do it sitting on a chair." },
  { label: "Light bounces", view: 0, step: 330,
    poses: [
      P({ ...wide(6), p: [0, 57, 0], heel: 5, nod: -6, ...both(6, 0, 6, 0) }),
      P({ ...wide(6), p: [0, 48, -1], nod: 6, ...both(22, 0, 26, 0) }),
    ],
    steps: ["Stand with your feet under your hips and your arms hanging loose.", "Bounce softly up and down with small, light movements.", "Relax your shoulders and shake out your hands."],
    look: "Straight ahead, with small, relaxed nods.",
    tip: "Easier: keep your toes on the floor and just lift and lower your heels. Hold on to something if you need to." },
  { label: "Open and hug", view: 24, step: 1100,
    poses: [
      P({ nod: -10, ...both(96, -12, 98, -12) }),
      P({ p: [0, 50, -6], pitch: 36, nod: 26, ...both(68, 62, 88, 158) }),
    ],
    steps: ["Open your arms wide and lift your chest. Breathe in.", "Cross your arms and give yourself a hug while you curl forward. Breathe out.", "Open up again in one smooth movement."],
    look: "Ahead when you open, chin to your chest in the hug.",
    tip: "Easier: stay upright and only move your arms. Works sitting too." },
  { label: "Elbow twists", view: 0, step: 1000,
    poses: [
      P({ ...wide(11), p: [0, 50, -9], pitch: 52, twist: 62, ...both(86, 0, 110, 172) }),
      P({ ...wide(11), p: [0, 50, -9], pitch: 52, twist: -62, ...both(86, 0, 110, 172) }),
    ],
    steps: ["Put your fingertips on your shoulders and bend your knees a little.", "Lean forward from your hips with a long back.", "Turn so that one elbow points up and the other points down, then switch."],
    look: "Let your head follow the twist.",
    tip: "Easier: stand upright, or sit on a chair, and turn gently from side to side." },
  { label: "Open arms + knee lift", view: 0, step: 900,
    poses: [
      P({ ...both(92, 0, 92, 0) }),
      P({ fr: [11, 31, 11], ...both(74, 40, 82, 125) }),
      P({ ...both(92, 0, 92, 0) }),
      P({ fl: [-11, 31, 11], ...both(74, 40, 82, 125) }),
    ],
    steps: ["Stand tall with your arms wide open.", "Lift one knee and bring your arms in to meet it.", "Open your arms as you put the foot down, then switch legs."],
    look: "Straight ahead. A fixed point helps your balance.",
    tip: "Easier: hold on to a chair or a counter with one hand, or lift the knee just a little." },
  { label: "Windmill", view: 22, step: 1300,
    poses: [
      P({ ...wide(24), p: [0, 48, -8], pitch: 84, twist: 100, nod: 10, ...both(90, 0, 90, 0) }),
      P({ ...wide(24), p: [0, 48, -8], pitch: 84, twist: -100, nod: 10, ...both(90, 0, 90, 0) }),
    ],
    steps: ["Stand with your feet wide and your knees soft.", "Bend forward from your hips.", "Reach one hand toward the opposite foot while the other arm goes up, then switch slowly.", "Roll up slowly when you are done."],
    look: "Let your neck relax and your head hang down.",
    tip: "Easier: reach only to your knee, or stay upright and turn from side to side. Skip it if you get dizzy or should not have your head low." },
];

const mixPose = (a, b, t) => {
  const q = {};
  for (const k in a) q[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t;
  return q;
};
const rad = (d) => (d * Math.PI) / 180;
const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; // + = forward
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]; // + = to the right
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

// Pose numbers -> joints in 3D. Limbs always keep their length (arms 15 + 15, legs 26 + 26).
function flowJoints(q) {
  const chest = (v) => add([0, 0, 0], rotX(rotY(v, rad(q.twist)), rad(q.pitch)));
  const j = { hip: q.p, neck: add(q.p, chest([0, 32, 0])) };
  j.mid = add(j.hip, chest([0, 16, 0]));
  j.head = add(j.neck, rotX([0, 11, 0], rad(q.pitch + q.nod)));
  for (const [s, side] of [["r", 1], ["l", -1]]) {
    const dir = (lift, to) => chest([side * Math.sin(rad(lift)) * Math.cos(rad(to)), -Math.cos(rad(lift)), Math.sin(rad(lift)) * Math.sin(rad(to))]);
    const a = q[s], foot = add(q["f" + s], [0, q.heel, 0]);
    j["sh" + s] = add(j.neck, chest([side * 8, -1, 0]));
    j["el" + s] = add(j["sh" + s], dir(a[0], a[1]), 15);
    j["ha" + s] = add(j["el" + s], dir(a[2], a[3]), 15);
    const hip = (j["hi" + s] = add(q.p, [side * 5, 0, 0]));
    const d = add(foot, hip, -1), len = Math.hypot(...d), out = [side * 0.45, 0, 1];
    const along = out.reduce((n, v, i) => n + (v * d[i]) / len, 0), perp = add(out, d, -along / len), pl = Math.hypot(...perp);
    j["kn" + s] = add(add(hip, d, 0.5), perp, Math.sqrt(Math.max(0, 676 - (len * len) / 4)) / pl);
    j["an" + s] = foot;
    j["to" + s] = add(foot, [side * 4, -q.heel - (foot[1] > 15 ? 5 : 1), 9]);
  }
  return j;
}
const FLOW_SVG = (m) => `<svg class="howto-fig" viewBox="20 -14 160 128" role="img" aria-label="Animated stick figure: ${m.label}">
    <line x1="20" y1="111" x2="180" y2="111" class="floor"/><path class="limbs near"/><circle r="8" class="headc"/></svg>`;

function drawFlow(svg, m, i, t) {
  const j = flowJoints(mixPose(m.poses[i], m.poses[(i + 1) % m.poses.length], t));
  const s2 = {};
  for (const k in j) { // turn the figure, look slightly down on it
    const [x, y, z] = rotY(j[k], rad(m.view));
    s2[k] = [100 + x, 108 - y * 0.985 + z * 0.17];
  }
  const L = (...ks) => "M" + ks.map((k) => s2[k].map((v) => v.toFixed(1)).join(" ")).join(" L") + " ";
  svg.querySelector(".near").setAttribute("d", L("tol", "anl", "knl", "hil", "hir", "knr", "anr", "tor") +
    L("hip", "mid", "neck") + L("hal", "ell", "shl", "shr", "elr", "har"));
  const head = svg.querySelector(".headc");
  head.setAttribute("cx", s2.head[0].toFixed(1)); head.setAttribute("cy", s2.head[1].toFixed(1));
}
function animateFlow(svg, m) {
  return playPoses((i, t) => drawFlow(svg, m, i, t), m.poses.length, m.step);
}

/* ---- The timer ---- */
const flowRun = { i: 0, ready: true, left: 0, playing: false, last: 0, timer: 0, stop: () => {}, lock: null, audio: null };
const flowSound = () => localStorage.getItem("qsi-flow-sound") !== "off";
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function flowBeep(high) {
  const a = flowRun.audio;
  if (navigator.vibrate) navigator.vibrate(high ? 200 : 80);
  if (!a || !flowSound()) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.frequency.value = high ? 880 : 587;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.55);
}
async function flowAwake(on) { // keep the screen on while the timer runs (where the phone allows it)
  const r = flowRun;
  if (!on) { r.lock?.release().catch(() => {}); r.lock = null; return; }
  try {
    const lock = await navigator.wakeLock?.request("screen");
    if (r.playing && $("#flow-dialog").open && !r.lock) r.lock = lock; else lock?.release();
  } catch { /* not allowed right now: the timer works anyway */ }
}
function flowPlay(on) {
  const r = flowRun;
  r.playing = on; r.last = performance.now();
  clearInterval(r.timer);
  if (on) { r.timer = setInterval(flowTick, 200); r.audio?.resume?.(); }
  flowAwake(on);
  const b = $("#flow-pause");
  if (b) b.textContent = on ? "⏸ Pause" : "▶ Continue";
}
function flowTick() {
  const r = flowRun, now = performance.now();
  r.left -= (now - r.last) / 1000; r.last = now;
  if (r.left <= 0) {
    if (r.ready) { r.ready = false; r.left = FLOW_SECONDS; flowBeep(true); }
    else if (r.i + 1 < FLOW.length) { flowBeep(false); return flowShow(r.i + 1); }
    else { flowBeep(true); return flowDone(); }
  }
  flowTime();
}
function flowTime() {
  const r = flowRun, s = Math.max(0, Math.ceil(r.left));
  $("#flow-state").textContent = r.ready ? "Get ready…" : "Go!";
  $("#flow-clock").textContent = r.ready ? s : clock(s);
  $("#flow-bar").style.width = `${((r.i + (r.ready ? 0 : 1 - r.left / FLOW_SECONDS)) / FLOW.length) * 100}%`;
}
function flowShow(i) {
  const r = flowRun, m = FLOW[i], next = FLOW[i + 1];
  Object.assign(r, { i, ready: true, left: FLOW_READY, last: performance.now() });
  $("#flow-body").innerHTML = `
    <div class="flow-top"><span class="muted small">Move ${i + 1} of ${FLOW.length}</span>
      <button type="button" id="flow-sound" aria-label="Sound on or off">${flowSound() ? "🔊" : "🔇"}</button></div>
    <h2>${esc(m.label)}</h2>
    ${FLOW_SVG(m)}
    <div class="flow-time"><span id="flow-state" class="small"></span><b id="flow-clock" role="timer"></b></div>
    <div class="progress"><i id="flow-bar"></i></div>
    <p class="flow-steps">${m.steps.map(esc).join(" ")}</p>
    <p class="small flow-look">👀 ${esc(m.look)}</p>
    <p class="muted small">${esc(m.tip)}</p>
    <div class="row">
      <button type="button" class="btn ghost" id="flow-back" ${i ? "" : "disabled"}>‹ Back</button>
      <button type="button" class="btn primary" id="flow-pause">${r.playing ? "⏸ Pause" : "▶ Continue"}</button>
      <button type="button" class="btn ghost" id="flow-next">${next ? "Skip ›" : "Finish"}</button>
    </div>`;
  r.stop(); r.stop = animateFlow($("#flow-dialog .howto-fig"), m);
  $("#flow-back").onclick = () => flowShow(i - 1);
  $("#flow-next").onclick = () => (next ? flowShow(i + 1) : flowDone());
  $("#flow-pause").onclick = () => flowPlay(!r.playing);
  $("#flow-sound").onclick = (e) => {
    localStorage.setItem("qsi-flow-sound", flowSound() ? "off" : "on");
    e.currentTarget.textContent = flowSound() ? "🔊" : "🔇";
  };
  flowTime();
}
function flowDone() {
  flowPlay(false); flowRun.stop();
  $("#flow-body").innerHTML = `<div class="center"><div class="flow-sun">☀️</div><h2>Flow complete!</h2>
    <p>What a lovely start to your day. Your shoulders, back and hips say thank you 💙</p>
    <p class="muted small">This is a bonus for your body, so no reps are logged.</p></div>`;
}
function startFlow() {
  const r = flowRun, dlg = $("#flow-dialog");
  try { r.audio ||= new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no sound */ }
  r.playing = true;
  flowShow(0); dlg.showModal(); flowPlay(true); dlg.scrollTop = 0;
}
document.getElementById("flow-dialog").addEventListener("close", () => { flowPlay(false); flowRun.stop(); $("#flow-body").innerHTML = ""; });
document.addEventListener("visibilitychange", () => { // leaving the app pauses the timer
  if (document.hidden && flowRun.playing) flowPlay(false);
});

const flowCard = () => `<section class="card small c-flow">
      <h2>☀️ ${FLOW_NAME}</h2>
      <p>Nine gentle standing moves to wake up your whole body: shoulders, back, spine and hips. One minute each, no equipment.</p>
      <button type="button" class="btn primary block" data-action="flow">▶ Start the flow (about 10 min)</button>
      <p class="muted" style="margin:12px 0 6px">Or tap a move to see how to do it:</p>
      <div class="chips">${FLOW.map((m, i) => `<button type="button" data-howto="flow" data-n="${i}">${i + 1}. ${esc(m.label)}</button>`).join("")}</div>
      <p class="muted">Move gently and stop if anything hurts or you feel dizzy. With osteoporosis, back problems or other health concerns, ask a doctor or physiotherapist first about the bending and twisting moves.</p>
      <p class="muted" style="margin-bottom:0">Inspired by Marttin's mom, former gymnast and gymnastics coach 💙 The moves don't count as reps.</p>
    </section>`;
