// "How to" exercise guide: texts, stick-figure poses (side view) and the little animation engine.
// Drawing area: x 20–180, y 4–112, floor at y 109.5. All figures face right.
"use strict";

// Joint between two ends of a limb (knee or elbow). bend -1 = forward/up, +1 = back/down.
function joint(a, b, len, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
  const h = Math.sqrt(Math.max(0, len * len - (d * d) / 4));
  return [(a[0] + b[0]) / 2 - (bend * h * dy) / d, (a[1] + b[1]) / 2 + (bend * h * dx) / d];
}
// Fills in the joints that are not given. The "2" joints are the far arm and leg (drawn dimmer).
function pose(p) {
  const { hip, neck } = p, d = Math.hypot(neck[0] - hip[0], neck[1] - hip[1]);
  const q = { mid: [(hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2], ...p };
  q.head ||= [neck[0] + (11 * (neck[0] - hip[0])) / d, neck[1] + (11 * (neck[1] - hip[1])) / d];
  for (const s of ["", "2"]) {
    if (q["ankle" + s]) q["knee" + s] ||= joint(hip, q["ankle" + s], 26, -1);
    if (q["hand" + s]) q["elbow" + s] ||= joint(neck, q["hand" + s], 15, p.elbowBend || 1);
  }
  delete q.elbowBend;
  return q;
}

const PROPS = {
  chair: '<path d="M70 48 V108 M70 85 H101 M99 85 V108"/>',
  wheelchair: '<path d="M70 44 V86 M70 85 H101 M76 67 H102 M101 85 L108 104"/><circle cx="80" cy="92" r="16"/>',
  bed: '<path d="M26 91 H152 M30 91 V108 M148 91 V108 M26 78 V91"/>',
  counter: '<path d="M124 52 H176 M130 52 V108 M174 52 V108"/>',
  table: '<path d="M126 75 H176 M132 75 V108 M172 75 V108"/>',
  wall: '<path d="M147 6 V109"/>',
};

const sit = { hip: [84, 80], ankle: [112, 106], toe: [124, 106] };
const fours = { hip: [80, 80], neck: [112, 76], head: [122, 71], knee: [78, 106], ankle: [54, 106], toe: [47, 107],
  knee2: [82, 106], ankle2: [58, 106], toe2: [51, 107], hand: [112, 106], hand2: [115, 106] };
const stand = { hip: [96, 56], neck: [96, 24], head: [97, 13], ankle: [95, 106], toe: [108, 106], ankle2: [97, 106], toe2: [110, 106] };
const atEars = { elbow: [109, 31], hand: [101, 17], elbow2: [111, 29], hand2: [103, 16] };

// First in each list = the basic version. "variant" is the name stored with the reps (same names as in "+ …").
const HOWTO = {
  crunch: [
    { variant: "Crunch", label: "Basic",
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
      tip: "Look up at the ceiling and keep a fist of space between chin and chest.",
      harder: "Sit-ups, bicycle kicks, Russian twists, weighted." },
    { variant: "Seated crunch", label: "Seated", prop: "chair",
      poses: [
        { ...sit, neck: [84, 48], elbow: [96, 57], hand: [87, 63] },
        { ...sit, neck: [95, 50], mid: [85, 62], head: [104, 43], elbow: [106, 60], hand: [96, 65] },
      ],
      steps: [
        "Sit tall on a sturdy chair, feet flat on the floor. Cross your arms over your chest.",
        "Breathe out, tighten your belly and curl your chest a little toward your hips.",
        "Breathe in and slowly sit tall again.",
      ],
      tip: "It is a small movement. Think “ribs toward hips”, not “head toward knees”." },
    { variant: "Standing crunch", label: "Standing",
      poses: [
        { ...stand, ...atEars },
        { ...stand, neck: [101, 25], head: [109, 17], elbow: [114, 35], hand: [109, 21], elbow2: [115, 30], hand2: [111, 18], knee2: [118, 44], ankle2: [115, 70], toe2: [127, 73] },
        { ...stand, ...atEars },
        { ...stand, neck: [101, 25], head: [109, 17], elbow2: [114, 35], hand2: [109, 21], elbow: [115, 30], hand: [111, 18], knee: [118, 44], ankle: [115, 70], toe: [127, 73] },
      ],
      steps: [
        "Stand tall with your hands lightly at your ears.",
        "Breathe out, lift one knee and bring the opposite elbow toward it.",
        "Lower the foot with control and switch sides. Each knee lift is 1 rep.",
      ],
      tip: "Unsteady? Hold a chair or counter with one hand and just lift your knees." },
    { variant: "Bed lift (no hands)", label: "On the bed", prop: "bed",
      poses: [
        { head: [41, 82], neck: [52, 86], hip: [86, 86], knee: [104, 66], ankle: [118, 86], toe: [128, 87], hand: [80, 85], elbowBend: -1 },
        { head: [45.5, 65], neck: [54.5, 73], mid: [71, 84], hip: [86, 86], knee: [104, 66], ankle: [118, 86], toe: [128, 87], hand: [84, 76], elbowBend: -1 },
      ],
      steps: [
        "Lie on your back on the bed, knees bent, arms by your sides.",
        "Breathe out, tighten your belly and lift your head and shoulders a little.",
        "Pause for a moment, then lower slowly.",
      ],
      tip: "No need to get down on the floor — do a few before you get up in the morning." },
    { variant: "Bird dog", label: "Bird dog",
      poses: [
        fours,
        { ...fours, elbow: [126, 72], hand: [140, 68], knee2: [55, 77], ankle2: [30, 74], toe2: [25, 78] },
        fours,
        { ...fours, elbow2: [126, 72], hand2: [140, 68], knee: [55, 77], ankle: [30, 74], toe: [25, 78] },
      ],
      steps: [
        "Start on hands and knees, hands under your shoulders and knees under your hips.",
        "Tighten your belly and slowly stretch out one arm and the opposite leg.",
        "Pause, lower with control and switch sides. Each stretch is 1 rep.",
      ],
      tip: "Trains your core without bending your back. Too much? Lift only the arm or only the leg." },
  ],
  squat: [
    { variant: "Air squat", label: "Basic",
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
      tip: "Reaching your arms forward helps you balance.",
      harder: "Sumo squat, Bulgarian split squat, slow pulses, weighted, star jumps." },
    { variant: "Seated leg lift", label: "Seated leg lift", prop: "chair",
      poses: [
        { ...sit, neck: [84, 48], hand: [90, 76], ankle2: [114, 106], toe2: [126, 106] },
        { ...sit, neck: [84, 48], hand: [90, 76], ankle2: [114, 106], toe2: [126, 106], ankle: [135, 83], toe: [139, 71] },
        { ...sit, neck: [84, 48], hand: [90, 76], ankle2: [114, 106], toe2: [126, 106] },
        { ...sit, neck: [84, 48], hand: [90, 76], ankle2: [135, 83], toe2: [139, 71] },
      ],
      steps: [
        "Sit tall on a sturdy chair and hold the seat with your hands.",
        "Slowly straighten one leg until it is almost level, and tighten your thigh.",
        "Pause, lower slowly and switch legs. Each lift is 1 rep.",
      ],
      tip: "A good choice if standing up is difficult. Start with a low lift." },
    { variant: "Chair / toilet squat", label: "Chair squat", prop: "chair",
      poses: [
        { hip: [103, 56], neck: [105, 24], hand: [111, 52], ankle: [106, 106], toe: [120, 106] },
        { hip: [86, 80], neck: [100, 51], hand: [129, 57], ankle: [106, 106], toe: [120, 106] },
      ],
      steps: [
        "Stand in front of a sturdy chair, feet shoulder-width apart.",
        "Reach your arms forward, push your hips back and sit down slowly.",
        "Lean slightly forward, press through your heels and stand up again.",
      ],
      tip: "Put the chair against a wall. A higher seat, or pushing off with your hands, makes it easier." },
    { variant: "Supported squat", label: "Hold the counter", prop: "counter",
      poses: [
        { hip: [101, 56], neck: [104, 24], hand: [127, 49], ankle: [102, 106], toe: [116, 106] },
        { hip: [88, 70], neck: [101, 41], hand: [127, 49], ankle: [102, 106], toe: [116, 106] },
      ],
      steps: [
        "Stand facing a kitchen counter and hold on to the edge with both hands.",
        "Push your hips back and bend your knees — only as far as feels good.",
        "Press through your heels and stand tall again.",
      ],
      tip: "Use your hands for balance and let your legs do the work." },
  ],
  pushup: [
    { variant: "Floor", label: "Basic",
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
      tip: "Breathe out on the way up.",
      harder: "Feet up (decline), clap, dive bomber." },
    { variant: "Wheelchair push-up", label: "Seated", prop: "wheelchair",
      poses: [
        { hip: [86, 80], neck: [88, 48], hand: [95, 65], ankle: [112, 104], toe: [124, 104] },
        { hip: [86, 69], neck: [88, 37], hand: [95, 65], ankle: [112, 104], toe: [124, 104] },
      ],
      steps: [
        "Sit in a wheelchair (brakes on) or a sturdy chair with armrests. Hands on the armrests.",
        "Press down and straighten your arms to lift your weight a little off the seat.",
        "Pause, then lower yourself slowly.",
      ],
      tip: "Just pressing down without lifting off also works. Keep your shoulders away from your ears." },
    { variant: "Wall", label: "Wall", prop: "wall",
      poses: [
        { hip: [105.5, 55.8], neck: [113.7, 24.9], hand: [143, 32], ankle: [92, 106], toe: [105, 106] },
        { hip: [114, 58.9], neck: [127.5, 29.9], hand: [143, 32], ankle: [92, 106], toe: [105, 107] },
      ],
      steps: [
        "Stand an arm's length from a wall, hands on the wall at chest height.",
        "Keep your body in one straight line and bend your elbows until your chest is near the wall.",
        "Push back until your arms are straight.",
      ],
      tip: "Feet closer to the wall makes it easier, further away makes it harder." },
    { variant: "Table / counter", label: "Table", prop: "table",
      poses: [
        { hip: [103.4, 68], neck: [126.5, 46], hand: [138, 72], ankle: [66, 104], toe: [73, 107] },
        { hip: [109, 75], neck: [135.5, 57], hand: [138, 72], ankle: [66, 104], toe: [73, 107] },
      ],
      steps: [
        "Put your hands on the edge of a sturdy table or counter that cannot slide.",
        "Walk your feet back until your body is one straight line.",
        "Bend your elbows, lower your chest toward the edge, and push back up.",
      ],
      tip: "The lower the surface, the harder it gets. Move from counter to table to sofa over time." },
    { variant: "Knee", label: "Knees",
      poses: [
        { hip: [85.3, 92.3], neck: [114, 78], hand: [116, 107], knee: [62, 104], ankle: [44, 92], toe: [37, 88] },
        { hip: [87, 100], neck: [116, 95], hand: [116, 107], knee: [62, 104], ankle: [44, 92], toe: [37, 88] },
      ],
      steps: [
        "Kneel with your hands on the floor, a little wider than your shoulders.",
        "Make a straight line from head to knees — don't let your hips drop.",
        "Bend your elbows, lower your chest toward the floor, and push back up.",
      ],
      tip: "Put a pillow or folded towel under your knees." },
  ],
};

// Gentle warm-up & mobility moves (Profile page). These are not logged and do not count as reps.
const MOBILITY = [
  { label: "March in place",
    poses: [
      { ...stand, hand: [99, 53], hand2: [97, 53] },
      { ...stand, knee: [119, 65], ankle: [114, 90], toe: [126, 92], hand: [82, 49], elbow2: [101, 38], hand2: [114, 31] },
      { ...stand, hand: [99, 53], hand2: [97, 53] },
      { ...stand, knee2: [119, 65], ankle2: [114, 90], toe2: [126, 92], hand2: [82, 49], elbow: [101, 38], hand: [114, 31] },
    ],
    steps: ["Stand tall and march on the spot.", "Lift your knees as high as is comfortable and swing your arms.", "Keep going for about a minute, until you feel warm."],
    tip: "Works sitting on a chair too." },
  { label: "Cat–cow",
    poses: [{ ...fours, mid: [96, 92], head: [122, 67] }, { ...fours, mid: [96, 52], head: [120, 86] }],
    steps: ["Start on hands and knees.", "Breathe in, let your belly sink and look slightly forward.", "Breathe out, round your back like a cat and let your head relax down.", "Repeat slowly 5–10 times."],
    tip: "Hard to get down on the floor? Do it sitting, with your hands on your knees." },
  { label: "Upper-back twist",
    poses: [{ ...fours, hand: [114, 46], elbow: [113, 61], head: [122, 69] }, { ...fours, neck: [110, 89], head: [119, 96], hand: [84, 103] }],
    steps: ["Start on hands and knees.", "Reach one arm up toward the ceiling and let your chest turn with it.", "Bring the arm down and slide it under your chest.", "Repeat slowly 5–8 times, then switch sides."],
    tip: "Easier: stand with one hand on a wall or table and turn your chest the same way." },
  { label: "Plank to down dog",
    poses: [
      { head: [138.5, 74.7], neck: [128, 78], hip: [88, 90.7], knee: [64, 98.4], ankle: [40, 106], toe: [46, 108], hand: [128, 107] },
      { head: [112, 97], neck: [103, 89], hip: [77.5, 70], knee: [58.7, 88], ankle: [40, 106], toe: [46, 108], hand: [128, 107] },
    ],
    steps: ["Start in a plank: hands under your shoulders, body in a straight line.", "Push your hips up and back into an upside-down V. Knees can stay a little bent.", "Glide slowly forward to the plank again.", "Repeat 5–8 times."],
    tip: "Easier: do it with your hands on a sturdy table. Skip it if you should not have your head low (for example with eye pressure or blood pressure problems)." },
  { label: "Low lunge",
    poses: [
      { hip: [92, 78], neck: [92, 46], hand: [113, 66], knee: [118, 82], ankle: [118, 106], toe: [131, 106], knee2: [76, 103], ankle2: [52, 105], toe2: [45, 107] },
      { hip: [101, 84], neck: [102, 52], hand: [121, 73], knee: [125, 83], ankle: [118, 106], toe: [131, 106], knee2: [76, 103], ankle2: [52, 105], toe2: [45, 107] },
    ],
    steps: ["Kneel on one knee with the other foot in front of you.", "Keep your chest up and gently shift your hips forward.", "Feel the stretch at the front of your hip, then ease back.", "Repeat 5–8 times, then switch legs."],
    tip: "Easier: stay standing, put one foot on a low step or sofa, and hold on to something." },
];

const FIGURE_SVG = (h, name) => `<svg class="howto-fig" viewBox="20 4 160 108" role="img" aria-label="Animated stick figure: ${name}">
    <line x1="20" y1="109.5" x2="180" y2="109.5" class="floor"/><g class="prop">${PROPS[h.prop] || ""}</g>
    <path class="limbs far"/><path class="limbs near"/><circle r="8" class="headc"/></svg>`;

// Draws the figure between pose number i and the next one (t = 0..1)
function drawFigure(svg, poses, i, t) {
  const A = poses[i], B = poses[(i + 1) % poses.length], p = {};
  for (const j in A) p[j] = [A[j][0] + (B[j][0] - A[j][0]) * t, A[j][1] + (B[j][1] - A[j][1]) * t];
  const P = (j) => p[j].map((v) => v.toFixed(1)).join(" ");
  const leg = (s) => (p["ankle" + s] ? `M${P("hip")} L${P("knee" + s)} L${P("ankle" + s)} L${P("toe" + s)} ` : "");
  const arm = (s) => (p["hand" + s] ? `M${P("neck")} L${P("elbow" + s)} L${P("hand" + s)} ` : "");
  svg.querySelector(".far").setAttribute("d", leg("2") + arm("2"));
  svg.querySelector(".near").setAttribute("d", `${leg("")}M${P("hip")} Q${P("mid")} ${P("neck")} ${arm("")}`);
  const head = svg.querySelector(".headc");
  head.setAttribute("cx", p.head[0].toFixed(1)); head.setAttribute("cy", p.head[1].toFixed(1));
}

// Plays poses in a loop: calls draw(i, t) for pose i on its way to the next (t = 0..1). Returns a function that stops it.
function playPoses(draw, count, step) { // step = ms from one pose to the next, with a short pause at each end
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let id = 0;
  const t0 = performance.now();
  const frame = (now) => {
    const x = Math.max(0, now - t0) / step;
    let t = Math.min(1, Math.max(0, ((x % 1) - 0.1) / 0.8));
    t = reduced ? 0 : 0.5 - Math.cos(Math.PI * t) / 2; // ease in-out
    draw(Math.floor(x) % count, t);
    id = requestAnimationFrame(frame);
  };
  draw(0, 0);
  id = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(id);
}
function animateFigure(svg, rawPoses) {
  const poses = rawPoses.map(pose);
  return playPoses((i, t) => drawFigure(svg, poses, i, t), poses.length, 1600);
}
