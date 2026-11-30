/* Lift & Shift · Lane Change Management: the attention-retention clip for the single pane of glass. Type `lanechange`
   (or `brainrot`) in the terminal, or `warroom` / `spog` to get it with every other window.
   "Approved by the CAB for use during bridge calls."

   Every war room needs a split-screen gameplay clip playing beside the dashboards, so nobody leaves the call. This one is
   an endless three-lane runner down a data-centre aisle: you, in your consultant lanyard, dodging racks parked in the
   aisle and VPs walking at you, jumping jammed CI/CD belts, rolling under change-freeze tape, and collecting story points
   and coffee (coffee: WIRED, double points for a few seconds, like the hallway's).

   Without focus it plays itself (autopilot, which glances at its phone now and then and crashes). Click it, or tab into
   it, and you're driving: ←/→ or A/D change lanes, ↑/W/Space jump, ↓/S roll. On touch, swipe; a tap jumps. Esc or ×
   closes it. A crash restarts the run a moment later; the best score lasts until reload.

   This file loads before the game. The game calls window.LasLanes(G) once and keeps the result as LN. It never touches S
   or Math.random: the course comes from its own seeded generator (`rnd`), so the same seed always lays the same aisle.
   It runs only while open (requestAnimationFrame, stopped on close). Under reduced motion it is one still frame. Its few
   sounds play only while you drive, through the game's sound-effect bus (G.tone), with sndRand for any variation.
   It follows light mode through its own colour tokens (--ln-*). */
(() => {
"use strict";
window.LasLanes = G => {
/* ==== Tuning (world units: a lane is 1 wide; z is metres ahead of the player) ==== */
const FAR = 60, D = 6;                      // spawn distance; perspective depth (scale = D / (D + z))
const SPEED0 = 13, SPEED_MAX = 25, ACCEL = 0.12; // m/s at the start, the cap, and m/s gained per second
const JUMP_T = 0.62, JUMP_H = 1.25, ROLL_T = 0.62, LANE_RATE = 10; // seconds; units; lanes per second
const CLEAR_JUMP = 0.42;                    // height needed to clear a jammed belt
const WIRED_T = 4, CRASH_T = 1.3, STEP = 1 / 60;
const SLIP = 0.05;                          // autopilot: chance per decision that it's on its phone instead
const KINDS = {
  rack: {block: true, h: 1.7, w: 0.82},     // change lanes
  vp: {block: true, h: 1.25, w: 0.5, walk: 2}, // change lanes; walks at you (slowly enough never to reach the row ahead)
  belt: {low: true, h: 0.34, w: 0.96},      // jump
  tape: {high: true, h: 1.5, w: 0.98},      // roll (the tape is at head height)
  sp: {pick: true, h: 0.4, w: 0.34},        // a story point
  coffee: {pick: true, h: 0.45, w: 0.4},    // WIRED
};
const CRASH_LINES = {rack: "Walked into a rack. It was in the aisle for a reason (nobody knows the reason).",
  vp: "Caught by a VP. \"Quick question…\"", belt: "Tripped on a jammed belt. Hold E? This isn't that game.", tape: "Ran through the change freeze. That's a CAB meeting now."};
// captions under the clip, cycled on a counter (no dice: it's a clip, not a roll)
const CAPTIONS = ["wait for it…", "part 47", "the incident is fine, keep watching", "this is the most productive part of the call",
  "POV: you're on mute", "nobody is sharing their screen", "follow for part 48", "the VP left the call 10 minutes ago",
  "retention: 100%. uptime: undisclosed", "subscribe to the change calendar"];

/* ==== Its own seeded generator (mulberry32), never Math.random ==== */
let seed = 0x5106;
const rnd = () => {seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296;};
const pick = a => a[Math.floor(rnd() * a.length)];

/* ==== Run state (outside S) ==== */
const st = {best: 0, runs: 0, frames: 0};
function reset(s) {
  if (s != null) seed = s >>> 0;
  Object.assign(st, {t: 0, dist: 0, speed: SPEED0, score: 0, lane: 0, x: 0, jumpT: 0, rollT: 0, wiredT: 0, crashT: 0, crash: null,
    objs: [], nextZ: 26, cap: st.runs % CAPTIONS.length, capT: 0, decided: null});
  st.runs++;
}
const busy = () => st.crashT > 0;
const height = () => st.jumpT > 0 ? JUMP_H * Math.sin(Math.PI * (1 - st.jumpT / JUMP_T)) : 0;
const act = {
  left() {if (!busy()) st.lane = Math.max(-1, st.lane - 1);},
  right() {if (!busy()) st.lane = Math.min(1, st.lane + 1);},
  jump() {if (busy() || st.jumpT > 0) return; st.jumpT = JUMP_T; st.rollT = 0; beep("jump");},
  roll() {if (busy()) return; st.rollT = ROLL_T; st.jumpT = 0;},
};

/* the course: a row every so often; a row never blocks all three lanes, and blockers leave room to change lanes */
function spawnRow(z) {
  const r = rnd(), lanes = [-1, 0, 1];
  if (r < 0.34) { // one or two blockers, never all three
    const free = pick(lanes), others = lanes.filter(l => l !== free), two = rnd() < 0.5;
    (two ? others : [pick(others)]).forEach(l => st.objs.push({kind: rnd() < 0.3 ? "vp" : "rack", lane: l, z}));
    st.objs.push({kind: "sp", lane: free, z, y: 0}, {kind: "sp", lane: free, z: z + 2.5, y: 0});
  } else if (r < 0.58) { // a jammed belt across one or all lanes, with points over it
    const all = rnd() < 0.35, l = pick(lanes);
    (all ? lanes : [l]).forEach(k => st.objs.push({kind: "belt", lane: k, z}));
    st.objs.push({kind: "sp", lane: l, z, y: 1});
  } else if (r < 0.78) { // change-freeze tape
    const l = pick(lanes);
    st.objs.push({kind: "tape", lane: l, z});
    if (rnd() < 0.4) st.objs.push({kind: "tape", lane: l === 0 ? pick([-1, 1]) : 0, z});
  } else if (r < 0.9) { // a line of points
    const l = pick(lanes);
    for (let k = 0; k < 5; k++) st.objs.push({kind: "sp", lane: l, z: z + k * 2.2, y: 0});
  } else st.objs.push({kind: "coffee", lane: pick(lanes), z, y: 0.2});
  return z + 13 + rnd() * 9;
}

/* autopilot: looks a little way ahead and does the obvious thing, unless it's on its phone */
function blockedAt(lane, z0, z1) {return st.objs.some(o => o.lane === lane && KINDS[o.kind].block && o.z > z0 && o.z < z1);}
function autopilot() {
  const near = st.objs.filter(o => o.lane === st.lane && !KINDS[o.kind].pick && o.z > 0).sort((a, b) => a.z - b.z)[0];
  const react = st.speed * 0.42;
  if (near && near.z < react * 2.2 && st.decided !== near) {
    st.decided = near; // one decision per obstacle
    near.dodge = rnd() >= SLIP; // ...unless it's doomscrolling
    if (near.dodge && KINDS[near.kind].block) {
      const opts = [st.lane - 1, st.lane + 1].filter(l => l >= -1 && l <= 1 && !blockedAt(l, -1, near.z + 6));
      if (opts.length) {const to = opts.length > 1 ? pick(opts) : opts[0]; to < st.lane ? act.left() : act.right();}
      else if (st.lane !== 0) st.lane < 0 ? act.right() : act.left(); // the free lane is two over: start moving
    }
  }
  if (near && near.dodge && near.z < react) {
    if (KINDS[near.kind].low && st.jumpT <= 0 && near.z < react * 0.75) act.jump();
    if (KINDS[near.kind].high && st.rollT <= 0 && near.z < react * 0.8) act.roll();
  }
  // nothing to dodge: drift toward the nearest point, if its lane is clear
  if (!near || near.z > react * 2.2) {
    const sp = st.objs.filter(o => KINDS[o.kind].pick && o.z > 2 && o.z < 30).sort((a, b) => a.z - b.z)[0];
    if (sp && sp.lane !== st.lane && !blockedAt(sp.lane, -1, sp.z + 2)) sp.lane < st.lane ? act.left() : act.right();
  }
}

/* one fixed step of the run */
function step(dt, auto) {
  st.frames++;
  if (st.crashT > 0) {st.crashT -= dt; if (st.crashT <= 0) reset(); return;}
  st.t += dt; st.capT += dt; if (st.capT > 4) {st.capT = 0; st.cap = (st.cap + 1) % CAPTIONS.length;}
  st.speed = Math.min(SPEED_MAX, st.speed + ACCEL * dt);
  const move = st.speed * dt; st.dist += move;
  st.score += move * (st.wiredT > 0 ? 2 : 1) * 0.5;
  st.x += Math.max(-LANE_RATE * dt, Math.min(LANE_RATE * dt, st.lane - st.x));
  if (st.jumpT > 0) st.jumpT = Math.max(0, st.jumpT - dt);
  if (st.rollT > 0) st.rollT = Math.max(0, st.rollT - dt);
  if (st.wiredT > 0) st.wiredT = Math.max(0, st.wiredT - dt);
  if (auto) autopilot();
  st.nextZ -= move; // where the next row goes, measured from you like everything else
  while (st.nextZ < FAR) st.nextZ = spawnRow(st.nextZ);
  const lane = Math.round(st.x), h = height();
  for (const o of st.objs) {
    const k = KINDS[o.kind], z0 = o.z;
    o.z -= move + (k.walk || 0) * dt;
    if (z0 > 0 && o.z <= 0 && o.lane === lane && !o.got) {
      if (k.pick) {if (Math.abs((o.y || 0) - h) < 0.8) {o.got = true; if (o.kind === "coffee") {st.wiredT = WIRED_T; beep("coffee");} else {st.score += st.wiredT > 0 ? 20 : 10; beep("sp");}}}
      else if (k.block || (k.low && h < CLEAR_JUMP) || (k.high && st.rollT <= 0)) {crash(o.kind); return;}
    }
  }
  st.objs = st.objs.filter(o => o.z > -3 && !o.got);
}
function crash(kind) {st.crash = kind; st.crashT = CRASH_T; st.best = Math.max(st.best, Math.floor(st.score)); beep("crash");}

/* ==== Sound: only while you drive, through the game's sound-effect bus ==== */
function beep(n) {
  if (!driving() || !G.tone || !G.soundOn) return;
  const v = G.sndRand ? G.sndRand() : 0.5;
  if (n === "sp") G.tone(1320 + v * 160, 0.06, {type: "square", vol: 0.04});
  else if (n === "coffee") {G.tone(500, 0.16, {vol: 0.08, slide: 400}); G.tone(990, 0.1, {type: "triangle", vol: 0.06, delay: 0.08});}
  else if (n === "jump") G.tone(330, 0.12, {type: "triangle", vol: 0.06, slide: 260});
  else if (n === "crash") {G.tone(300, 0.4, {type: "sawtooth", vol: 0.08, slide: -220}); G.tone(110, 0.3, {type: "square", vol: 0.05, delay: 0.05});}
}

/* ==== The window ==== */
const css = `
#lanechange{--ln-bg:#07090d;--ln-bar:#0d1117;--ln-line:#2a3340;--ln-ink:#e6edf3;--ln-muted:#8b98a8;--ln-btn:#161b22;--ln-acc:#f5b13d;
  --ln-ceil:#0b0f16;--ln-floor:#1a212c;--ln-tile:#2b3646;--ln-wall:#121923;--ln-rack:#273242;--ln-rackedge:#3d4c61;--ln-led:#3ddc84;
  --ln-belt:#5b6573;--ln-jam:#ef4444;--ln-tape:#f5c518;--ln-vp:#2f7bff;--ln-skin:#f1c27d;--ln-sp:#7cc4ff;--ln-shadow:rgba(0,0,0,.45);--ln-halo:rgba(0,0,0,.7);
  position:fixed;z-index:38;right:16px;top:64px;width:min(340px,calc(100vw - 24px));height:min(480px,calc(100vh - 80px));display:flex;flex-direction:column;
  background:var(--ln-bg);color:var(--ln-ink);border:1px solid var(--ln-line);border-radius:8px;box-shadow:0 12px 36px rgba(0,0,0,.55);font:12px/1.35 Inter,"Segoe UI",system-ui,sans-serif;overflow:hidden}
:root[data-theme="light"] #lanechange{--ln-bg:#eef1f5;--ln-bar:#e2e6ec;--ln-line:#c9d0da;--ln-ink:#1d2430;--ln-muted:#5d6878;--ln-btn:#ffffff;--ln-acc:#b86e00;
  --ln-ceil:#d9dee6;--ln-floor:#c3cad5;--ln-tile:#a9b3c1;--ln-wall:#cfd5de;--ln-rack:#4a5567;--ln-rackedge:#6b788c;--ln-led:#17a34a;
  --ln-belt:#7b8594;--ln-jam:#d42020;--ln-tape:#e0b000;--ln-vp:#1d5fd6;--ln-sp:#1f7fd1;--ln-shadow:rgba(0,0,0,.22);--ln-halo:rgba(255,255,255,.85);box-shadow:0 12px 36px rgba(0,0,0,.22)}
#lanechange[hidden]{display:none}
#lanechange:focus{outline:none}
#lanechange:focus-within{border-color:var(--ln-acc)}
#lanechange .ln-bar{display:flex;align-items:center;gap:8px;padding:5px 6px 5px 10px;background:var(--ln-bar);border-bottom:1px solid var(--ln-line);cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}
#lanechange .ln-bar b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}
#lanechange button{font:inherit;cursor:pointer;color:var(--ln-ink);background:var(--ln-btn);border:1px solid var(--ln-line);border-radius:3px;min-width:24px;min-height:24px;padding:0 7px}
#lanechange button:focus-visible{outline:2px solid var(--ln-acc);outline-offset:1px}
#lanechange canvas{flex:1;min-height:0;width:100%;display:block;touch-action:none;cursor:pointer}
#lanechange .ln-foot{padding:3px 8px;border-top:1px solid var(--ln-line);background:var(--ln-bar);color:var(--ln-muted);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);
const el = document.createElement("section");
el.id = "lanechange"; el.hidden = true; el.tabIndex = -1; el.setAttribute("role", "dialog");
el.setAttribute("aria-label", "Lane Change Management, an endless runner. Click it to play: arrow keys or A and D change lanes, up or W or Space jumps, down or S rolls.");
el.innerHTML = `<div class="ln-bar"><b><span aria-hidden="true">🏃</span> Lane Change Management</b><button data-ln="close" aria-label="Close Lane Change Management" title="Close (Esc)">×</button></div>
<canvas role="img" aria-label="An endless runner down a data-centre aisle"></canvas>
<div class="ln-foot"></div>`;
document.body.appendChild(el);
if (G.resizable) G.resizable(el, {minW: 250, minH: 200});
const cv = el.querySelector("canvas"), foot = el.querySelector(".ln-foot");
const driving = () => !el.hidden && el.contains(document.activeElement);

/* ==== Drawing ==== */
let ink = {};
function readInk() {const cs = getComputedStyle(el); for (const k of ["ceil", "floor", "tile", "wall", "rack", "rackedge", "led", "belt", "jam", "tape", "vp", "skin", "sp", "ink", "muted", "acc", "shadow", "bg", "halo"]) ink[k] = cs.getPropertyValue(`--ln-${k}`).trim();}
function draw(still) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);}
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const hz = h * 0.3, gy = h * 0.88, cx = w / 2, laneW = Math.min(w * 0.3, h * 0.24);
  const f = z => D / (D + Math.max(-D * 0.6, z)), Y = z => hz + (gy - hz) * f(z), X = (l, z) => cx + l * laneW * f(z), U = z => laneW * f(z);
  // ceiling and walls
  c.fillStyle = ink.ceil; c.fillRect(0, 0, w, h);
  c.fillStyle = ink.wall; c.beginPath(); c.moveTo(0, 0); c.lineTo(X(-1.5, FAR), hz - U(FAR) * 2); c.lineTo(X(-1.5, FAR), hz); c.lineTo(0, h); c.fill();
  c.beginPath(); c.moveTo(w, 0); c.lineTo(X(1.5, FAR), hz - U(FAR) * 2); c.lineTo(X(1.5, FAR), hz); c.lineTo(w, h); c.fill();
  // floor: raised tiles scrolling toward you
  c.fillStyle = ink.floor; c.beginPath(); c.moveTo(X(-1.5, FAR), hz); c.lineTo(X(1.5, FAR), hz); c.lineTo(X(1.5, -2), Y(-2)); c.lineTo(X(-1.5, -2), Y(-2)); c.fill();
  c.strokeStyle = ink.tile; c.lineWidth = 1;
  for (const l of [-1.5, -0.5, 0.5, 1.5]) {c.beginPath(); c.moveTo(X(l, FAR), hz); c.lineTo(X(l, -2), Y(-2)); c.stroke();}
  const off = st.dist % 3;
  for (let z = -off; z < FAR; z += 3) {const y = Math.round(Y(z)) + 0.5; c.beginPath(); c.moveTo(X(-1.5, z), y); c.lineTo(X(1.5, z), y); c.stroke();}
  // rack rows along both walls, LEDs blinking (still under reduced motion)
  const roff = st.dist % 6;
  for (let z = FAR - roff; z > -4; z -= 6) for (const s of [-1, 1]) {
    const x0 = X(s * 1.5, z), x1 = X(s * 1.5, z + 4), y0 = Y(z), y1 = Y(z + 4), hh = U(z) * 2.2, hh1 = U(z + 4) * 2.2;
    c.fillStyle = ink.rack; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x1, y1 - hh1); c.lineTo(x0, y0 - hh); c.fill();
    c.strokeStyle = ink.rackedge; c.stroke();
    if (U(z) > 6) for (let k = 0; k < 4; k++) {const on = still ? k % 2 : (Math.floor(st.t * 3 + k + z) % 3) !== 0;
      c.fillStyle = on ? ink.led : ink.rackedge; c.fillRect(x0 + (x1 - x0) * 0.2 - s * 2, y0 - hh * (0.25 + k * 0.17), Math.max(1.5, U(z) * 0.05), Math.max(1.5, U(z) * 0.05));}
  }
  // objects, far to near
  const objs = st.objs.filter(o => o.z < FAR && o.z > -2).sort((a, b) => b.z - a.z);
  let playerDrawn = false;
  for (const o of objs) {
    if (!playerDrawn && o.z < 0) {drawPlayer(c, X, Y, U); playerDrawn = true;}
    drawObj(c, o, X(o.lane, o.z), Y(o.z), U(o.z), still);
  }
  if (!playerDrawn) drawPlayer(c, X, Y, U);
  // HUD: score, best, wired
  c.textBaseline = "top"; c.textAlign = "left"; c.font = `700 ${Math.round(Math.max(13, w * 0.06))}px Inter, Segoe UI, system-ui, sans-serif`;
  outlined(c, `${Math.floor(st.score)}`, 10, 8, ink.ink);
  c.font = `600 11px Inter, Segoe UI, system-ui, sans-serif`;
  outlined(c, `BEST ${st.best}`, 10, 10 + Math.max(13, w * 0.06) + 2, ink.muted);
  if (st.wiredT > 0) {c.textAlign = "right"; outlined(c, `☕ WIRED ×2`, w - 10, 10, ink.acc);}
  c.textAlign = "right"; outlined(c, still ? "⏸ STILL" : driving() ? "● YOU'RE DRIVING" : "▶ AUTOPLAY", w - 10, st.wiredT > 0 ? 26 : 10, driving() && !still ? ink.acc : ink.muted);
  // the clip's caption, and the crash card
  c.textAlign = "center"; c.textBaseline = "middle";
  if (st.crash) {
    c.fillStyle = ink.shadow; c.fillRect(0, h * 0.36, w, h * 0.24);
    c.font = `800 ${Math.round(Math.max(16, w * 0.08))}px Inter, Segoe UI, system-ui, sans-serif`; outlined(c, "ESCALATED", cx, h * 0.42, ink.jam);
    c.font = `600 11px Inter, Segoe UI, system-ui, sans-serif`; wrap(c, CRASH_LINES[st.crash], cx, h * 0.5, w - 24, 14);
  }
  c.font = `700 ${Math.round(Math.max(12, w * 0.048))}px Inter, Segoe UI, system-ui, sans-serif`;
  outlined(c, still ? "⏸ paused (reduced motion)" : CAPTIONS[st.cap], cx, hz * 0.62, ink.ink);
  const ft = still ? "Reduced motion: the clip holds still. Retention unaffected." : driving()
    ? "←/→ lanes · ↑ jump · ↓ roll · Esc closes. Click elsewhere and it drives itself."
    : "Autoplay. Click to drive. Approved by the CAB for use during bridge calls.";
  if (foot.textContent !== ft) foot.textContent = ft;
}
// HUD text takes the theme's halo; labels painted on the objects keep a dark one (pass DARK)
const DARK = "rgba(0,0,0,.7)";
function outlined(c, t, x, y, col, halo = ink.halo) {c.lineWidth = 3; c.strokeStyle = halo; c.lineJoin = "round"; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y);}
function wrap(c, t, x, y, maxW, lh) {
  const words = t.split(" "), lines = []; let cur = "";
  for (const wd of words) {const n = cur ? `${cur} ${wd}` : wd; if (c.measureText(n).width > maxW && cur) {lines.push(cur); cur = wd;} else cur = n;}
  lines.push(cur); lines.forEach((l, i) => outlined(c, l, x, y + i * lh, ink.ink));
}
function drawObj(c, o, x, y, u, still) {
  const k = KINDS[o.kind], bw = u * k.w, bh = u * k.h;
  c.fillStyle = ink.shadow; c.beginPath(); c.ellipse(x, y, bw * 0.55, u * 0.08, 0, 0, Math.PI * 2); c.fill();
  if (o.kind === "rack") {
    c.fillStyle = ink.rack; c.fillRect(x - bw / 2, y - bh, bw, bh); c.strokeStyle = ink.rackedge; c.lineWidth = Math.max(1, u * 0.03); c.strokeRect(x - bw / 2, y - bh, bw, bh);
    for (let i = 0; i < 6; i++) {const yy = y - bh + bh * (0.1 + i * 0.14); c.fillStyle = ink.rackedge; c.fillRect(x - bw * 0.38, yy, bw * 0.76, Math.max(1, bh * 0.07));
      c.fillStyle = (still ? i % 2 : (Math.floor(st.t * 4 + i + o.z) % 3)) ? ink.led : ink.jam; c.fillRect(x + bw * 0.26, yy, Math.max(1, bw * 0.06), Math.max(1, bh * 0.05));}
  } else if (o.kind === "vp") {
    const bob = still ? 0 : Math.sin(st.t * 10 + o.z) * u * 0.03;
    c.fillStyle = ink.vp; c.fillRect(x - bw / 2, y - bh * 0.78 + bob, bw, bh * 0.78);
    c.fillStyle = ink.skin; c.beginPath(); c.arc(x, y - bh * 0.88 + bob, bw * 0.26, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#ffffff"; c.fillRect(x - bw * 0.06, y - bh * 0.78 + bob, bw * 0.12, bh * 0.3);
    if (u > 14) {c.font = `700 ${Math.round(u * 0.2)}px Inter, Segoe UI, system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; outlined(c, "VP", x, y - bh * 1.15 + bob, "#ffffff", DARK);}
  } else if (o.kind === "belt") {
    c.fillStyle = ink.belt; c.fillRect(x - bw / 2, y - bh, bw, bh);
    const n = 5; for (let i = 0; i < n; i++) {c.fillStyle = i % 2 ? ink.jam : ink.belt; c.fillRect(x - bw / 2 + bw * i / n, y - bh, bw / n, bh * 0.35);}
    if (u > 18) {c.font = `700 ${Math.round(u * 0.14)}px Inter, Segoe UI, system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; outlined(c, "JAMMED", x, y - bh * 0.4, "#ffffff", DARK);}
  } else if (o.kind === "tape") {
    const ty = y - bh, th = u * 0.18;
    c.fillStyle = ink.rackedge; c.fillRect(x - bw / 2, ty, u * 0.05, bh); c.fillRect(x + bw / 2 - u * 0.05, ty, u * 0.05, bh);
    c.save(); c.beginPath(); c.rect(x - bw / 2, ty, bw, th); c.clip(); c.fillStyle = ink.tape; c.fillRect(x - bw / 2, ty, bw, th);
    c.fillStyle = "#111111"; for (let i = -2; i < 12; i++) {c.beginPath(); const sx = x - bw / 2 + i * th; c.moveTo(sx, ty + th); c.lineTo(sx + th * 0.5, ty + th); c.lineTo(sx + th, ty); c.lineTo(sx + th * 0.5, ty); c.fill();}
    c.restore();
    if (u > 18) {c.font = `700 ${Math.round(u * 0.11)}px Inter, Segoe UI, system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "bottom"; outlined(c, "CHANGE FREEZE", x, ty - 2, ink.tape, DARK);}
  } else { // pickups float and turn (still under reduced motion)
    const yy = y - u * (0.35 + (o.y || 0)) - (still ? 0 : Math.sin(st.t * 5 + o.z) * u * 0.05), r = bw / 2, spin = still ? 1 : Math.abs(Math.cos(st.t * 4 + o.z));
    if (o.kind === "sp") {
      c.fillStyle = ink.sp; c.beginPath(); c.ellipse(x, yy, Math.max(1, r * spin), r, 0, 0, Math.PI * 2); c.fill();
      if (u > 16 && spin > 0.5) {c.font = `800 ${Math.round(r * 0.95)}px Inter, Segoe UI, system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = ink.bg; c.fillText("SP", x, yy + 1);}
    } else {c.font = `${Math.round(r * 2)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("☕", x, yy);}
  }
}
function drawPlayer(c, X, Y, U) {
  const x = X(st.x, 0), y = Y(0), u = U(0), hgt = height() * u, rolling = st.rollT > 0;
  c.fillStyle = ink.shadow; c.beginPath(); c.ellipse(x, y, u * 0.3 * (1 - height() / (JUMP_H * 2)), u * 0.07, 0, 0, Math.PI * 2); c.fill();
  const r = u * (rolling ? 0.2 : 0.26), cy = y - hgt - (rolling ? r : u * 0.52);
  // body: a lanyard and a laptop bag; the face is your avatar (local only)
  if (!rolling) {c.fillStyle = ink.acc; c.beginPath(); c.roundRect ? c.roundRect(x - u * 0.17, cy + r * 0.6, u * 0.34, u * 0.42, u * 0.06) : c.rect(x - u * 0.17, cy + r * 0.6, u * 0.34, u * 0.42); c.fill();
    c.strokeStyle = "#ffffff"; c.lineWidth = Math.max(1, u * 0.02); c.beginPath(); c.moveTo(x - u * 0.08, cy + r * 0.7); c.lineTo(x, cy + r * 0.7 + u * 0.2); c.lineTo(x + u * 0.08, cy + r * 0.7); c.stroke();}
  c.fillStyle = ink.bg; c.beginPath(); c.arc(x, cy, r, 0, Math.PI * 2); c.fill(); c.strokeStyle = ink.acc; c.lineWidth = Math.max(1.5, u * 0.025); c.stroke();
  c.font = `${Math.round(r * 1.35)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  c.save(); if (rolling) {c.translate(x, cy); c.rotate(st.rollT * 14); c.translate(-x, -cy);} c.fillStyle = ink.ink; c.fillText(G.avatar || "🧑‍💻", x, cy + r * 0.08); c.restore();
}

/* ==== Loop: only while open, fixed steps, one still frame under reduced motion ==== */
let raf = 0, last = 0, acc = 0;
function frame(now) {
  raf = 0; if (el.hidden) return;
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now; acc += dt;
  while (acc >= STEP) {step(STEP, !driving()); acc -= STEP;}
  draw(false);
  raf = requestAnimationFrame(frame);
}
function start() {readInk(); if (G.RM) {draw(true); return;} if (!raf) {last = 0; acc = 0; raf = requestAnimationFrame(frame);}}
function stop() {if (raf) cancelAnimationFrame(raf); raf = 0;}
new MutationObserver(() => {if (!el.hidden) {readInk(); if (G.RM) draw(true);}}).observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme"]});
if (window.ResizeObserver) new ResizeObserver(() => {if (!el.hidden && G.RM) draw(true);}).observe(cv);

/* ==== Input ==== */
const KEYS = {ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "jump", KeyW: "jump", Space: "jump", ArrowDown: "roll", KeyS: "roll"};
el.addEventListener("click", e => {const b = e.target.closest("button"); if (b && b.dataset.ln === "close") close();});
el.addEventListener("keydown", e => {
  e.stopPropagation(); // its keys are its own while it has focus
  if (e.key === "Escape") {e.preventDefault(); close(); return;}
  if (e.target.closest("button") && (e.code === "Space" || e.key === "Enter")) return;
  const a = KEYS[e.code]; if (!a) return;
  e.preventDefault(); if (!G.RM && !e.repeat) act[a]();
});
el.addEventListener("pointerdown", e => {if (!e.target.closest("button")) el.focus({preventScroll: true});});
// touch: swipe to change lanes, jump or roll; a tap jumps
let sw = null;
cv.addEventListener("pointerdown", e => {sw = {x: e.clientX, y: e.clientY, id: e.pointerId};});
cv.addEventListener("pointerup", e => {
  if (!sw || sw.id !== e.pointerId || G.RM) {sw = null; return;}
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) act.jump();
  else if (Math.abs(dx) > Math.abs(dy)) act[dx < 0 ? "left" : "right"](); else act[dy < 0 ? "jump" : "roll"]();
});
cv.addEventListener("pointercancel", () => {sw = null;});

/* drag it by the title bar, kept wholly on screen */
let drag = null; const bar = el.querySelector(".ln-bar");
bar.addEventListener("pointerdown", e => {
  if (e.target.closest("button")) return;
  const r = el.getBoundingClientRect(); drag = {dx: e.clientX - r.left, dy: e.clientY - r.top}; bar.setPointerCapture(e.pointerId);
  Object.assign(el.style, {left: `${r.left}px`, top: `${r.top}px`, right: "auto", bottom: "auto"});
});
bar.addEventListener("pointermove", e => {
  if (!drag) return;
  const x = Math.min(Math.max(0, e.clientX - drag.dx), innerWidth - el.offsetWidth), y = Math.min(Math.max(0, e.clientY - drag.dy), Math.max(0, innerHeight - el.offsetHeight));
  Object.assign(el.style, {left: `${x}px`, top: `${y}px`});
});
const end = () => {drag = null;}; bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
addEventListener("resize", () => {if (el.hidden || !el.style.left) return; const r = el.getBoundingClientRect();
  if (r.right > innerWidth) el.style.left = `${Math.max(0, innerWidth - r.width)}px`; if (r.bottom > innerHeight) el.style.top = `${Math.max(0, innerHeight - r.height)}px`;});

// opening doesn't take the keys: it autoplays until you click it (you typed the command in the terminal; keep typing there)
function open() {el.hidden = false; start();}
function close() {el.hidden = true; stop();}
reset();

return {open, close, isOpen: () => !el.hidden, running: () => !!raf, driving, step, reset, act, state: () => st, KINDS, CRASH_T,
  paint: () => {readInk(); draw(!!G.RM);}};
};
})();
