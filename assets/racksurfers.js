/* Lift & Shift · Rack Surfers: the attention-retention clip for the single pane of glass. Type `racksurfers`
   (or `surf`, or `brainrot`) in the terminal, or `warroom` / `spog` to get it with every other window.
   "Approved by the CAB for use during bridge calls."

   Every war room needs a split-screen gameplay clip playing beside the dashboards, so nobody leaves the call. This one is
   an endless three-lane runner down a data-centre aisle, and Tanner the vendor rep is chasing you:
   - Racks parked in the aisle block a lane: change lanes. BLOCKERs are low barriers: jump them. Process gates (CAB
     APPROVAL, CHANGE FREEZE, …) hang at head height: roll under them, like everyone else does. Swag (Tanner's) lies
     on the floor: jump it. VPs walk at you, and some drift slowly into the next lane: change lanes. Escalations (🚨, the floor's own) fly at you fast down one
     lane: jump them or change lanes. A Reply-All storm is a tall wall of 📧 across every lane, creeping at you: it takes a full jump, timed near the top, or you're buried for longer.
     The bots work the aisle sideways: Mover Bot comes out of one wall and crosses into the other, carrying a server
     when it goes right (too tall to jump: change lanes or time it) and empty-handed when it goes left (jump it);
     Patch Bot shuttles back and forth between the racks on either wall (jump it).
     Hitting any of them doesn't end the run: you stumble, slow down, and Tanner gains on you.
   - Coffee: WIRED for 4 seconds (the floor's coffee glow), and you pull away from him.
   - Donuts spin in the aisle: one gives you a 1-second mouthful (see-through, like the floor's donut): VPs can't stop
     you and Tanner can't tag you. Donuts often sit just in front of a VP.
   Only Tanner catching you ends the run (ESCALATED), and it restarts.

   Without focus it plays itself (autopilot, which glances at its phone now and then and crashes). Click it, or tab into
   it, and you're driving: ←/→ or A/D change lanes, ↑/W/Space jump, ↓/S roll. On touch, swipe; a tap jumps. Esc or ×
   closes it. Clicked in and then wandered off? After three runs in a row that end without a single key or swipe from
   you, it goes back to playing itself (AFK) until you press something. The best score lasts until reload.

   This file loads before the game. The game calls window.LasRackSurfers(G) once and keeps the result as RS. It never touches S
   or Math.random: the course comes from its own seeded generator (`rnd`), so the same seed always lays the same aisle.
   It runs only while open (requestAnimationFrame, stopped on close). Under reduced motion it is one still frame. Its few
   sounds play only while you drive, through the game's sound-effect bus (G.tone), with sndRand for any variation.
   It follows light mode through its own colour tokens (--rs-*). */
(() => {
"use strict";
window.LasRackSurfers = G => {
/* ==== Tuning (world units: a lane is 1 wide; z is metres ahead of the player) ==== */
const FAR = 60, D = 6;                      // spawn distance; perspective depth (scale = D / (D + z))
const SPEED0 = 13, SPEED_MAX = 25, ACCEL = 0.12; // m/s at the start, the cap, and m/s gained per second
const JUMP_T = 0.62, JUMP_H = 1.25, ROLL_T = 0.62, LANE_RATE = 10; // seconds; units; lanes per second
const CLEAR_JUMP = 0.42;                    // height needed to clear a blocker or swag
const CRASH_T = 1.3, STEP = 1 / 60;
const SLIP = 0.05;                          // autopilot: chance per decision that it's on its phone instead
// the vendor chase: GAP is how far back Tanner is (1 = nowhere in sight, 0 = he has you)
const GAP0 = 0.55, GAP_BACK = 0.015;        // start; how fast you pull away on your own (per second)
const BUMP = 0.3, SLOW_T = 0.8, SLOW = 0.55; // hitting a rack, blocker, gate or swag: gap lost, how long you're slowed, to what speed
const WIRED_T = 4, WIRED_PULL = 0.09, WIRED_SPEED = 1.15; // coffee: seconds, gap gained per second, run speed
const DONUT_T = 1;                          // a donut's mouthful: seconds of passing VPs and not being tagged
const VP_DRIFT = 0.6, VP_SIDE = 0.7;        // share of VPs that drift a lane over as they come; how fast (lanes per second)
const SEE_VENDOR = 0.45;                    // under this gap he's on screen behind you
const AFK_RUNS = 3;                         // runs ended in a row with no input from you before it drives itself again
// the bots cross the aisle sideways: positions are lanes (-1..1), the walls' racks at ±1.5
const WALL = 1.8, MOVER_V = 1.5;            // Mover Bot comes out of the wall here and crosses at this many lanes a second
const PATCH_A = 1.35, PATCH_V = 1.1, PATCH_P = 4 * PATCH_A / PATCH_V; // Patch Bot shuttles rack to rack: reach, speed, period (s)
const side = {
  mover: (o, age) => o.start + o.dir * MOVER_V * Math.max(0, age - o.wait),
  patch: (o, age) => {const p = ((age + o.phase) % PATCH_P) / PATCH_P; return p < 0.5 ? -PATCH_A + 4 * PATCH_A * p : 3 * PATCH_A - 4 * PATCH_A * p;},
};
side.mover0 = side.mover;
const laneOfX = x => Math.abs(x) <= 1.5 ? Math.round(x) : null; // inside a wall: in no lane
const KINDS = {
  rack: {block: true, h: 1.7, w: 0.82},     // change lanes, or stumble
  vp: {block: true, h: 1.25, w: 0.5, walk: 2}, // change lanes, stumble, or walk through with a mouthful of donut; walks at you, never into the row ahead
  blocker: {low: true, h: 0.36, w: 0.96},   // jump, or stumble
  gate: {high: true, h: 1.5, w: 0.98},      // roll under, or stumble
  swag: {low: true, h: 0.32, w: 0.42},      // jump, or stumble
  esc: {low: true, h: 0.5, w: 0.5, walk: 16, y: 0.12}, // an escalation flying at you, low: jump it or change lanes, or stumble
  replyall: {low: true, h: 0.85, w: 1, walk: 3, clear: 0.75, bumpX: 1.5, slow: 1.6}, // a Reply-All storm across every lane, creeping at you: a full jump, or stumble for longer
  mover: {block: true, h: 1.15, w: 0.5, side: "mover"},  // Mover Bot carrying a server, going right: too tall to jump
  mover0: {low: true, h: 0.5, w: 0.5, side: "mover"},    // Mover Bot going back left for another: jump it
  patch: {low: true, h: 0.5, w: 0.5, side: "patch"},     // Patch Bot, rack to rack: jump it
  donut: {pick: true, h: 0.4, w: 0.4},      // a 1-second mouthful
  coffee: {pick: true, h: 0.45, w: 0.42},   // WIRED: pull away from Tanner
};
// the gates: process you duck under, cycled on a counter (no dice: the labels are just labels)
const GATES = ["CAB APPROVAL", "CHANGE FREEZE", "MANDATORY TRAINING", "SECURITY REVIEW",
  "SIGN-OFF REQUIRED", "BEST PRACTICES", "DUE DILIGENCE", "GOVERNANCE", "RACI MATRIX", "PER MY LAST EMAIL", "POLICY 4.2.7(b)", "ARCHITECTURE REVIEW"];
const SWAG = ["🧢", "👕", "🧦", "🥤"];
const CRASH_LINES = {vendor: "Tanner caught you. A 4.2 s demo of a platform you'll never buy. (Coffee keeps him back.)"};
// what a stumble says (the run goes on; Tanner gains)
const BUMP_LINES = {vp: "A VP: \"Quick question…\"", esc: "🚨 Took an escalation to the face. It's your problem now.",
  replyall: "📧 Buried in a Reply-All storm. \"Please remove me from this list.\"", rack: "Shouldered a rack. It was in the aisle for a reason (nobody knows the reason).",
  mover: "🦾 Clotheslined by Mover Bot and somebody's server.", mover0: "🦾 Tripped over Mover Bot, heading back for another one.",
  patch: "🤖 Patch Bot ran over your foot. It was patching.",
  blocker: "Tripped over a BLOCKER. It's been in the backlog since Q2.", gate: "Held up at {gate}. There's a form for that.", swag: "{icon} Tripped on swag."};
// captions over the clip: the clip's own hype and your conscience, dealt in a random order (nextCap)
const CAPTIONS = ["wait for it…", "way to dodge responsibilities", "part 47", "aren't you supposed to be working?",
  "the incident is fine, keep watching", "your screen is being monitored", "POV: you're on mute", "reply to the email",
  "this is the most productive part of the call", "the VP is typing…", "follow for part 48", "is this billable?",
  "nobody is sharing their screen", "your status has said Away for 12 minutes", "retention: 100%. uptime: undisclosed",
  "the ticket queue is full, btw", "the VP left the call 10 minutes ago", "you're still sharing your screen",
  "subscribe to the change calendar", "this counts toward your utilization", "POV: the vendor got your number",
  "standup started 5 minutes ago", "IT has flagged this window", "you have 47 unread messages", "\"quick sync?\" (sent 3 min ago)",
  "the audit is due today", "your camera is on", "this is your third break in the last hour", "the server room is probably on fire",
  "is this quiet quitting?", "IT is in the middle of blocking this site", "how many story points is this?",
  "resume updating activities", "part 49", "Waiting on an AI response, I see", "Error 404: No skills found",
  "This is not gaming, this is a learning module", "HR would like a word"];

/* ==== Its own seeded generator (mulberry32), never Math.random ==== */
let seed = 0x5106;
const rnd = () => {seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296;};
const pick = a => a[Math.floor(rnd() * a.length)];

/* captions are dealt like a deck: each once, in a random order, before any repeats, and never the same one twice in a
   row. Their own generator, seeded from the clock: the order differs every page load, and the course's rnd (and so the
   aisle a seed lays) never moves. */
let capSeed = (Date.now() ^ 0x9e3779b9) >>> 0;
const capRand = () => {capSeed = (Math.imul(capSeed, 1664525) + 1013904223) >>> 0; return capSeed / 4294967296;};
let capBag = [];
function nextCap(prev) {
  if (!capBag.length) {
    capBag = CAPTIONS.map((_, i) => i);
    for (let i = capBag.length - 1; i > 0; i--) {const j = Math.floor(capRand() * (i + 1)); [capBag[i], capBag[j]] = [capBag[j], capBag[i]];}
    if (capBag[capBag.length - 1] === prev) [capBag[0], capBag[capBag.length - 1]] = [capBag[capBag.length - 1], capBag[0]];
  }
  return capBag.pop();
}

/* ==== Run state (outside S) ==== */
const st = {best: 0, runs: 0, frames: 0};
function reset(s) {
  if (s != null) seed = s >>> 0;
  Object.assign(st, {t: 0, dist: 0, speed: SPEED0, score: 0, lane: 0, x: 0, vx: 0, jumpT: 0, rollT: 0, wiredT: 0, slowT: 0, donutT: 0, crashT: 0, crash: null,
    gap: GAP0, msg: "", msgT: 0, objs: [], nextZ: 26, cap: nextCap(st.cap), capT: 0, decided: null, gateN: 0, swagN: 0, touched: false});
  st.runs++;
}
// you vs the autopilot: three runs in a row that end with no input from you (while it has focus) hand it back to the
// autopilot until you press something
let afk = false, idleRuns = 0;
function input(a) {st.touched = true; idleRuns = 0; afk = false; act[a]();}
function noteEnd(wasDriving) {
  if (!wasDriving || afk) return;
  if (st.touched) idleRuns = 0;
  else if (++idleRuns >= AFK_RUNS) afk = true;
}
const busy = () => st.crashT > 0;
const height = () => st.jumpT > 0 ? JUMP_H * Math.sin(Math.PI * (1 - st.jumpT / JUMP_T)) : 0;
const say = t => {st.msg = t; st.msgT = 1.8;};
const act = {
  left() {if (!busy()) st.lane = Math.max(-1, st.lane - 1);},
  right() {if (!busy()) st.lane = Math.min(1, st.lane + 1);},
  jump() {if (busy() || st.jumpT > 0) return; st.jumpT = JUMP_T; st.rollT = 0; beep("jump");},
  roll() {if (busy()) return; st.rollT = ROLL_T; st.jumpT = 0;},
};

/* the course: a row every so often; a row never blocks all three lanes, and blockers leave room to change lanes */
function spawnRow(z) {
  const r = rnd(), lanes = [-1, 0, 1];
  if (r < 0.26) { // one or two racks / VPs, never all three lanes
    const free = pick(lanes), others = lanes.filter(l => l !== free), two = rnd() < 0.5;
    (two ? others : [pick(others)]).forEach(l => {const vp = rnd() < 0.35, o = {kind: vp ? "vp" : "rack", lane: l, z};
      if (vp && rnd() < VP_DRIFT) Object.assign(o, {lx: l, to: l === 0 ? pick([-1, 1]) : 0, turnAt: 12 + rnd() * 30}); // it'll wander over
      st.objs.push(o);
      if (vp && rnd() < 0.5) st.objs.push({kind: "donut", lane: l, z: z - 7, y: 0});}); // grab it and walk straight through the VP
  } else if (r < 0.4) { // a BLOCKER across one or all lanes, sometimes with a donut over it
    const all = rnd() < 0.35, l = pick(lanes);
    (all ? lanes : [l]).forEach(k => st.objs.push({kind: "blocker", lane: k, z}));
    if (rnd() < 0.5) st.objs.push({kind: "donut", lane: l, z, y: 1});
  } else if (r < 0.53) { // a process gate, maybe two
    const l = pick(lanes), label = GATES[st.gateN++ % GATES.length];
    st.objs.push({kind: "gate", lane: l, z, label});
    if (rnd() < 0.4) st.objs.push({kind: "gate", lane: l === 0 ? pick([-1, 1]) : 0, z, label});
  } else if (r < 0.64) { // Tanner's swag on the floor, in one or two lanes
    const l = pick(lanes);
    st.objs.push({kind: "swag", lane: l, z, icon: SWAG[st.swagN++ % SWAG.length]});
    if (rnd() < 0.4) st.objs.push({kind: "swag", lane: l === 0 ? pick([-1, 1]) : 0, z: z + 3, icon: SWAG[st.swagN++ % SWAG.length]});
  } else if (r < 0.72) st.objs.push({kind: "esc", lane: pick(lanes), z}); // incoming
  else if (r < 0.78) lanes.forEach(l => st.objs.push({kind: "replyall", lane: l, z})); // the storm: every lane
  else if (r < 0.84) { // Mover Bot: out of one wall and into the other, crossing about when you get there
    const dir = rnd() < 0.5 ? 1 : -1, arrive = z / st.speed;
    st.objs.push({kind: dir > 0 ? "mover" : "mover0", lane: null, lx: -dir * WALL, z, start: -dir * WALL, dir, age: 0,
      wait: Math.max(0, arrive - WALL / MOVER_V + (rnd() - 0.5) * 1.2)});
  } else if (r < 0.89) st.objs.push({kind: "patch", lane: null, lx: 0, z, age: 0, phase: rnd() * PATCH_P}); // back and forth
  else if (r < 0.95) st.objs.push({kind: "donut", lane: pick(lanes), z, y: 0});
  else st.objs.push({kind: "coffee", lane: pick(lanes), z, y: 0.2});
  return z + 13 + rnd() * 9;
}

/* autopilot: looks a little way ahead and does the obvious thing, unless it's on its phone. For the bots working the
   aisle sideways it looks at where they'll be when they get to you, not where they are. */
function laneThen(o) {
  const k = KINDS[o.kind]; if (!k.side) return o.lane;
  return laneOfX(side[o.kind](o, o.age + Math.max(0, o.z) / (st.speed + (k.walk || 0))));
}
function blockedAt(lane, z0, z1) {return st.objs.some(o => laneThen(o) === lane && KINDS[o.kind].block && o.z > z0 && o.z < z1);}
function autopilot() {
  const near = st.objs.filter(o => laneThen(o) === st.lane && !KINDS[o.kind].pick && o.z > 0).sort((a, b) => a.z - b.z)[0];
  const react = (st.speed + (near ? KINDS[near.kind].walk || 0 : 0)) * 0.42; // an escalation closes fast: look further
  if (near && near.z < react * 2.2 && st.decided !== near) {
    st.decided = near; // one decision per obstacle
    near.dodge = rnd() >= SLIP; // ...unless it's doomscrolling
    if (near.kind === "vp" && st.donutT > near.z / (st.speed + 2) + 0.05) near.dodge = false; // mouthful: walk right through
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
  // nothing to dodge: drift toward coffee when Tanner is close, else toward a donut while there's room for one
  if (!near || near.z > react * 2.2) {
    const want = o => o.kind === "coffee" ? st.gap < 0.5 : true;
    const p = st.objs.filter(o => KINDS[o.kind].pick && want(o) && o.z > 2 && o.z < 30).sort((a, b) => a.z - b.z)[0];
    if (p && p.lane !== st.lane && !blockedAt(p.lane, -1, p.z + 2)) p.lane < st.lane ? act.left() : act.right();
  }
}

/* one fixed step of the run */
function step(dt, auto) {
  st.frames++;
  if (st.crashT > 0) {st.crashT -= dt; if (st.crashT <= 0) reset(); return;}
  st.t += dt; st.capT += dt; if (st.capT > 4) {st.capT = 0; st.cap = nextCap(st.cap);}
  if (st.msgT > 0) st.msgT = Math.max(0, st.msgT - dt);
  st.speed = Math.min(SPEED_MAX, st.speed + ACCEL * dt);
  const move = st.speed * dt * (st.slowT > 0 ? SLOW : 1) * (st.wiredT > 0 ? WIRED_SPEED : 1); st.dist += move;
  st.score += move * 0.5;
  st.x += Math.max(-LANE_RATE * dt, Math.min(LANE_RATE * dt, st.lane - st.x));
  st.vx += (st.x - st.vx) * Math.min(1, dt * 4); // Tanner follows your lane, a beat behind
  if (st.jumpT > 0) st.jumpT = Math.max(0, st.jumpT - dt);
  if (st.rollT > 0) st.rollT = Math.max(0, st.rollT - dt);
  if (st.slowT > 0) st.slowT = Math.max(0, st.slowT - dt);
  if (st.donutT > 0) st.donutT = Math.max(0, st.donutT - dt);
  // the chase: you pull away slowly, faster while WIRED; stumbles let him close in
  st.gap = Math.min(1, st.gap + (GAP_BACK + (st.wiredT > 0 ? WIRED_PULL : 0)) * dt);
  if (st.wiredT > 0) st.wiredT = Math.max(0, st.wiredT - dt);
  if (auto) autopilot();
  st.nextZ -= move; // where the next row goes, measured from you like everything else
  while (st.nextZ < FAR) st.nextZ = spawnRow(st.nextZ);
  const lane = Math.round(st.x), h = height();
  for (const o of st.objs) {
    const k = KINDS[o.kind], z0 = o.z;
    o.z -= move + (k.walk || 0) * dt;
    if (k.side) {o.age += dt; o.lx = side[o.kind](o, o.age); o.lane = laneOfX(o.lx);}
    if (o.to != null && o.z < o.turnAt && o.lx !== o.to) {o.lx += Math.sign(o.to - o.lx) * Math.min(VP_SIDE * dt, Math.abs(o.to - o.lx)); o.lane = Math.round(o.lx);}
    if (!(z0 > 0 && o.z <= 0 && o.lane === lane && !o.got && !o.hit)) continue;
    if (k.pick) {
      if (Math.abs((o.y || 0) - h) >= 0.8) continue;
      o.got = true;
      if (o.kind === "coffee") {st.wiredT = WIRED_T; say("☕ WIRED: pulling away"); beep("coffee");}
      else {st.score += 10; st.donutT = DONUT_T; beep("donut");}
    } else if (o.kind === "vp") {
      if (st.donutT > 0) {o.hit = true; say("🍩 Mouth full. The VP's quick question bounced off."); continue;}
    }
    if (k.block || (k.low && h < (k.clear || CLEAR_JUMP)) || (k.high && st.rollT <= 0)) { // a stumble: slowed, and Tanner gains
      o.hit = true; st.slowT = k.slow || SLOW_T; st.gap -= BUMP * (k.bumpX || 1); beep("bump");
      say(`${BUMP_LINES[o.kind].replace("{gate}", o.label).replace("{icon}", o.icon)} Tanner's gaining.`);
    }
  }
  if (st.gap <= 0) {
    if (st.donutT > 0) st.gap = 0.02; // he's right there, but you've got a mouthful
    else {st.gap = 0; crash("vendor"); return;}
  }
  st.objs = st.objs.filter(o => o.z > -3 && !o.got);
}
function crash(kind) {noteEnd(driving()); st.crash = kind; st.crashT = CRASH_T; st.best = Math.max(st.best, Math.floor(st.score)); beep("crash");}
const crashLine = () => CRASH_LINES[st.crash];

/* ==== Sound: only while you drive, through the game's sound-effect bus ==== */
function beep(n) {
  if (!driving() || !G.tone || !G.soundOn) return;
  const v = G.sndRand ? G.sndRand() : 0.5;
  if (n === "donut") G.tone(1320 + v * 160, 0.06, {type: "square", vol: 0.04});
  else if (n === "coffee") {G.tone(500, 0.16, {vol: 0.08, slide: 400}); G.tone(990, 0.1, {type: "triangle", vol: 0.06, delay: 0.08});}
  else if (n === "jump") G.tone(330, 0.12, {type: "triangle", vol: 0.06, slide: 260});
  else if (n === "bump") G.tone(240 + v * 40, 0.18, {type: "triangle", vol: 0.07, slide: -120});
  else if (n === "crash") {G.tone(300, 0.4, {type: "sawtooth", vol: 0.08, slide: -220}); G.tone(110, 0.3, {type: "square", vol: 0.05, delay: 0.05});}
}

/* ==== The window ==== */
const css = `
#racksurfers{--rs-bg:#07090d;--rs-bar:#0d1117;--rs-line:#2a3340;--rs-ink:#e6edf3;--rs-muted:#8b98a8;--rs-btn:#161b22;--rs-acc:#f5b13d;
  --rs-ceil:#0b0f16;--rs-floor:#1a212c;--rs-tile:#2b3646;--rs-wall:#121923;--rs-rack:#273242;--rs-rackedge:#3d4c61;--rs-led:#3ddc84;
  --rs-jam:#ef4444;--rs-tape:#f5c518;--rs-vp:#2f7bff;--rs-skin:#f1c27d;--rs-vendor:#ff6b9a;--rs-dough:#d9984f;--rs-frost:#ff8fc2;
  --rs-shadow:rgba(0,0,0,.45);--rs-halo:rgba(0,0,0,.7);
  position:fixed;z-index:38;right:16px;top:64px;width:min(340px,calc(100vw - 24px));height:min(480px,calc(100vh - 80px));display:flex;flex-direction:column;
  background:var(--rs-bg);color:var(--rs-ink);border:1px solid var(--win-line,#3a4452);border-radius:var(--win-r,8px);box-shadow:var(--win-shadow,0 12px 36px rgba(0,0,0,.55));font:12px/1.35 Inter,"Segoe UI",system-ui,sans-serif;overflow:hidden}
:root[data-theme="light"] #racksurfers{--rs-bg:#eef1f5;--rs-bar:#e2e6ec;--rs-line:#c9d0da;--rs-ink:#1d2430;--rs-muted:#5d6878;--rs-btn:#ffffff;--rs-acc:#b86e00;
  --rs-ceil:#d9dee6;--rs-floor:#c3cad5;--rs-tile:#a9b3c1;--rs-wall:#cfd5de;--rs-rack:#4a5567;--rs-rackedge:#6b788c;--rs-led:#17a34a;
  --rs-jam:#d42020;--rs-tape:#e0b000;--rs-vp:#1d5fd6;--rs-vendor:#e0417a;--rs-dough:#c27f38;--rs-frost:#f06aa8;
  --rs-shadow:rgba(0,0,0,.22);--rs-halo:rgba(255,255,255,.85)}
#racksurfers[hidden]{display:none}
#racksurfers:focus{outline:none}
#racksurfers:focus-within{border-color:var(--rs-acc)}
#racksurfers .rs-bar{display:flex;align-items:center;gap:8px;padding:5px 6px 5px 10px;background:var(--rs-bar);border-bottom:1px solid var(--rs-line);cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}
#racksurfers .rs-bar b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}
#racksurfers button{font:inherit;cursor:pointer;color:var(--rs-ink);background:var(--rs-btn);border:1px solid var(--rs-line);border-radius:3px;min-width:24px;min-height:24px;padding:0 7px}
#racksurfers button:focus-visible{outline:2px solid var(--rs-acc);outline-offset:1px}
#racksurfers canvas{flex:1;min-height:0;width:100%;display:block;touch-action:none;cursor:pointer}
#racksurfers .rs-foot{padding:3px 8px;border-top:1px solid var(--rs-line);background:var(--rs-bar);color:var(--rs-muted);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);
const el = document.createElement("section");
el.id = "racksurfers"; el.hidden = true; el.tabIndex = -1; el.setAttribute("role", "dialog");
el.setAttribute("aria-label", "Rack Surfers, an endless runner: a vendor is chasing you. Click it to play: arrow keys or A and D change lanes, up or W or Space jumps, down or S rolls.");
el.innerHTML = `<div class="rs-bar winbar"><b><span aria-hidden="true">🏃</span> Rack Surfers</b><button data-rs="close" aria-label="Close Rack Surfers" title="Close (Esc)">×</button></div>
<canvas role="img" aria-label="An endless runner down a data-centre aisle, with a vendor chasing you"></canvas>
<div class="rs-foot"></div>`;
document.body.appendChild(el);
if (G.resizable) G.resizable(el, {minW: 250, minH: 200});
const cv = el.querySelector("canvas"), foot = el.querySelector(".rs-foot");
const driving = () => !el.hidden && el.contains(document.activeElement);

/* ==== Drawing ==== */
const FONT = "Inter, Segoe UI, system-ui, sans-serif", EMOJI = `"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
let ink = {};
function readInk() {const cs = getComputedStyle(el); for (const k of ["ceil", "floor", "tile", "wall", "rack", "rackedge", "led", "jam", "tape", "vp", "skin", "vendor", "dough", "frost", "ink", "muted", "acc", "shadow", "bg", "halo"]) ink[k] = cs.getPropertyValue(`--rs-${k}`).trim();}
// colour emoji take the fill's alpha in some browsers (a see-through coffee): always draw them on an opaque fill
function emoji(c, t, x, y, size, alpha = 1) {c.font = `${Math.round(size)}px ${EMOJI}`; c.textAlign = "center"; c.textBaseline = "middle"; c.globalAlpha = alpha; c.fillStyle = "#000000"; c.fillText(t, x, y);}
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
  // objects, far to near; then you; then Tanner, right behind you (nearer the camera)
  const objs = st.objs.filter(o => o.z < FAR && o.z > -2).sort((a, b) => b.z - a.z);
  let playerDrawn = false;
  for (const o of objs) {
    if (!playerDrawn && o.z < 0) {drawPlayer(c, X, Y, U); playerDrawn = true;}
    drawObj(c, o, X(o.lx ?? o.lane, o.z), Y(o.z), U(o.z), still);
  }
  if (!playerDrawn) drawPlayer(c, X, Y, U);
  if (st.gap < SEE_VENDOR) drawVendor(c, X(st.vx, 0), h, U(0), 1 - st.gap / SEE_VENDOR, still);
  // HUD: score, best, how far back Tanner is
  const big = Math.round(Math.max(13, w * 0.06));
  c.textBaseline = "top"; c.textAlign = "left"; c.font = `700 ${big}px ${FONT}`;
  outlined(c, `${Math.floor(st.score)}`, 10, 8, ink.ink);
  c.font = `600 11px ${FONT}`;
  outlined(c, `BEST ${st.best}`, 10, 10 + big + 2, ink.muted);
  const by = 10 + big + 22, bw = Math.min(110, w * 0.3);
  c.font = `700 10px ${FONT}`; outlined(c, "VENDOR", 10, by, st.gap < 0.25 ? ink.jam : ink.muted);
  c.fillStyle = ink.shadow; c.fillRect(10, by + 13, bw, 5);
  c.fillStyle = st.gap < 0.25 ? ink.jam : st.gap < 0.5 ? ink.tape : ink.led; c.fillRect(10, by + 13, bw * Math.max(0, st.gap), 5);
  c.font = `600 11px ${FONT}`; c.textAlign = "right";
  const you = driving() && !afk && !still;
  outlined(c, still ? "⏸ STILL" : you ? "● YOU'RE DRIVING" : driving() ? "▶ AUTOPLAY · AFK" : "▶ AUTOPLAY", w - 10, 10, you ? ink.acc : ink.muted);
  if (st.wiredT > 0) outlined(c, `☕ WIRED ${Math.ceil(st.wiredT)}s`, w - 10, 26, ink.acc);
  // the clip's caption, a line about what just happened, and the crash card
  c.textAlign = "center"; c.textBaseline = "middle";
  if (st.crash) {
    c.fillStyle = ink.shadow; c.fillRect(0, h * 0.36, w, h * 0.26);
    c.font = `800 ${Math.round(Math.max(16, w * 0.08))}px ${FONT}`; outlined(c, "ESCALATED", cx, h * 0.42, ink.jam);
    c.font = `600 11px ${FONT}`; wrap(c, crashLine(), cx, h * 0.5, w - 24, 14);
  } else if (st.msgT > 0) {c.font = `700 12px ${FONT}`; wrap(c, st.msg, cx, h * 0.5, w - 24, 15);}
  const cap = still ? "⏸ paused (reduced motion)" : CAPTIONS[st.cap], cs = Math.round(Math.max(12, w * 0.048));
  c.font = `700 ${cs}px ${FONT}`; const cw = c.measureText(cap).width; // long captions shrink to fit a narrow window
  if (cw > w - 20) c.font = `700 ${Math.max(9, Math.floor(cs * (w - 20) / cw))}px ${FONT}`;
  outlined(c, cap, cx, Math.max(hz * 0.75, Math.min(112, hz)), ink.ink); // below the HUD stack
  const ft = still ? "Reduced motion: the clip holds still. Retention unaffected." : driving() && afk
    ? "You wandered off, so it's driving itself again. Press an arrow key to take over."
    : driving()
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
// a label on something in the aisle: sized with its distance like the thing itself (px), shrunk to fit maxW, hidden
// while it's too small to read and fading in as it comes closer, its halo scaled with it
const TAG_MIN = 6.5, TAG_FULL = 10;
function tag(c, t, x, y, px, col, {base = "middle", maxW = 0} = {}) {
  c.font = `800 ${px}px ${FONT}`;
  if (maxW) {const m = c.measureText(t).width; if (m > maxW) {px *= maxW / m; c.font = `800 ${px}px ${FONT}`;}}
  if (px < TAG_MIN) return;
  c.save(); c.globalAlpha = Math.min(1, (px - TAG_MIN) / (TAG_FULL - TAG_MIN)); c.textAlign = "center"; c.textBaseline = base;
  c.lineJoin = "round"; c.lineWidth = Math.min(3, Math.max(1.5, px * 0.26)); c.strokeStyle = DARK; c.strokeText(t, x, y);
  c.fillStyle = col; c.fillText(t, x, y); c.restore();
}
const rrect = (c, x, y, w, h, r) => {c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);};
// a donut that turns about its upright axis (face-on and still under reduced motion), its hole see-through
function donut(c, x, y, r, spin, alpha, still) {
  const sx = Math.max(0.12, spin);
  c.save(); c.globalAlpha = alpha; c.translate(x, y); c.scale(sx, 1);
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.arc(0, 0, r * 0.38, 0, Math.PI * 2, true); c.fillStyle = ink.dough; c.fill();
  c.beginPath(); c.arc(0, -r * 0.04, r * 0.84, 0, Math.PI * 2); c.arc(0, -r * 0.04, r * 0.46, 0, Math.PI * 2, true); c.fillStyle = ink.frost; c.fill();
  if (r > 5) {const cols = ["#ffffff", "#7cc4ff", "#ffe066", "#7ee08a"]; // sprinkles at fixed angles
    for (let i = 0; i < 8; i++) {const a = i * 0.785 + 0.3, rr = r * 0.65; c.fillStyle = cols[i % 4]; c.fillRect(Math.cos(a) * rr - r * 0.06, Math.sin(a) * rr - r * 0.04, r * 0.13, r * 0.07);}}
  c.restore();
}
function drawObj(c, o, x, y, u, still) {
  const k = KINDS[o.kind], bw = u * k.w, bh = u * k.h;
  if (k.side && Math.abs(o.lx) > WALL - 0.05) return; // a bot still inside the wall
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
    tag(c, "VP", x, y - bh * 1.15 + bob, u * 0.2, "#ffffff");
  } else if (o.kind === "blocker") { // a low road barrier: two legs and a red and white plank
    const legW = u * 0.05, pt = y - bh, ph = bh * 0.55;
    c.fillStyle = ink.rackedge; c.fillRect(x - bw * 0.4, pt, legW, bh); c.fillRect(x + bw * 0.4 - legW, pt, legW, bh);
    c.save(); c.beginPath(); c.rect(x - bw / 2, pt, bw, ph); c.clip(); c.fillStyle = "#ffffff"; c.fillRect(x - bw / 2, pt, bw, ph);
    c.fillStyle = ink.jam; for (let i = -2; i < 10; i++) {const sx = x - bw / 2 + i * ph * 1.6; c.beginPath(); c.moveTo(sx, pt + ph); c.lineTo(sx + ph * 0.8, pt + ph); c.lineTo(sx + ph * 1.6, pt); c.lineTo(sx + ph * 0.8, pt); c.fill();}
    c.restore();
    // its sign: a red badge with a white rim across the middle of the plank, like a ticket's blocker priority
    const lw = bw * 0.62, lh = ph * 1.3, ly = pt + ph / 2 - lh / 2;
    rrect(c, x - lw / 2, ly, lw, lh, lh * 0.28); c.fillStyle = ink.jam; c.fill();
    c.lineWidth = Math.max(1, u * 0.012); c.strokeStyle = "#ffffff"; c.stroke();
    tag(c, "BLOCKER", x, ly + lh * 0.54, lh * 0.66, "#ffffff", {maxW: lw * 0.84});
  } else if (o.kind === "gate") { // a boom gate at head height, its sign on top saying which process you're ducking
    const ty = y - bh, th = u * 0.16;
    c.fillStyle = ink.rackedge; c.fillRect(x - bw / 2, ty, u * 0.05, bh); c.fillRect(x + bw / 2 - u * 0.05, ty, u * 0.05, bh);
    c.save(); c.beginPath(); c.rect(x - bw / 2, ty, bw, th); c.clip(); c.fillStyle = ink.tape; c.fillRect(x - bw / 2, ty, bw, th);
    c.fillStyle = "#111111"; for (let i = -2; i < 12; i++) {c.beginPath(); const sx = x - bw / 2 + i * th; c.moveTo(sx, ty + th); c.lineTo(sx + th * 0.5, ty + th); c.lineTo(sx + th, ty); c.lineTo(sx + th * 0.5, ty); c.fill();}
    c.restore();
    // the sign: a long label goes onto two lines, broken at the space nearest its middle, so it's readable from further off
    const sw = bw * 1.12, room = sw * 0.88; c.font = `800 100px ${FONT}`;
    let lines = [o.label];
    if (c.measureText(o.label).width / 100 * u * 0.15 > room && o.label.includes(" ")) {
      const sp = [...o.label].map((ch, i) => ch === " " ? i : -1).filter(i => i > 0), mid = o.label.length / 2;
      const at = sp.reduce((a, b) => Math.abs(b - mid) < Math.abs(a - mid) ? b : a); lines = [o.label.slice(0, at), o.label.slice(at + 1)];}
    const px = Math.min(u * 0.15, room / (Math.max(...lines.map(l => c.measureText(l).width)) / 100)), lh = px * 1.12, sh = lines.length * lh + u * 0.05;
    rrect(c, x - sw / 2, ty - sh - u * 0.01, sw, sh, Math.min(sh, sw) * 0.14); c.fillStyle = "#1d2430"; c.fill();
    lines.forEach((l, i) => tag(c, l, x, ty - sh - u * 0.01 + u * 0.025 + lh * (i + 0.55), px, ink.tape));
  } else if (k.side) { // the floor's bots: a green ring with 🤖 / 🦾, and Mover Bot's server held up when it has one
    const r = bw * 0.5, cy = y - r * 1.05;
    c.fillStyle = "rgba(61,220,132,.25)"; c.beginPath(); c.arc(x, cy, r * 1.12, 0, Math.PI * 2); c.fill();
    c.strokeStyle = ink.led; c.lineWidth = Math.max(1, u * 0.025); c.beginPath(); c.arc(x, cy, r, 0, Math.PI * 2); c.stroke();
    emoji(c, o.kind === "patch" ? "🤖" : "🦾", x, cy, r * 1.25);
    if (o.kind === "mover") {const tw = bw * 1.3, th = bw * 0.62, ty = cy - r * 1.15 - th; // a little rack tile: tier stripe and 🖥️
      c.fillStyle = ink.rack; c.fillRect(x - tw / 2, ty, tw, th); c.fillStyle = ink.tape; c.fillRect(x - tw / 2, ty, tw, th * 0.16);
      c.strokeStyle = ink.rackedge; c.lineWidth = 1; c.strokeRect(x - tw / 2, ty, tw, th); emoji(c, "🖥️", x, ty + th * 0.58, th * 0.62);}
    tag(c, o.kind === "patch" ? "PATCH BOT" : "MOVER BOT", x, cy + r * 1.15, u * 0.09, ink.led, {base: "top"});
  } else if (o.kind === "esc") { // the floor's escalation: 🚨 in a pulsing red ring, flying at you
    const yy = y - u * k.y - bh / 2, pr = bw * (0.62 + (still ? 0 : 0.08 * Math.sin(st.t * 14)));
    c.fillStyle = "rgba(255,93,77,.3)"; c.beginPath(); c.arc(x, yy, pr, 0, Math.PI * 2); c.fill();
    emoji(c, "🚨", x, yy, bw * 0.95);
    tag(c, "ESCALATION", x, yy + pr + 1, u * 0.1, ink.jam, {base: "top"});
  } else if (o.kind === "replyall") { // a drift of envelopes, sliding sideways (still under reduced motion)
    const n = 5, slide = still ? 0 : (st.t * 1.6 + o.lane * 0.37) % 1;
    c.save(); c.beginPath(); c.rect(x - bw / 2, y - bh * 1.3, bw, bh * 1.3); c.clip();
    for (let row = 0; row < 3; row++) for (let i = -1; i <= n; i++) {const ex = x - bw / 2 + ((i + (row % 2 ? -slide : slide) + row * 0.5) * bw / n) + bw / n / 2;
      emoji(c, "📧", ex, y - bh * (0.17 + row * 0.31), Math.max(4, bw / n * 1.05));}
    c.restore();
    if (o.lane === 0) tag(c, "REPLY ALL", x, y - bh * 1.35, u * 0.13, ink.acc, {base: "bottom"});
  } else { // pickups and swag float and turn (still under reduced motion)
    const lift = o.kind === "swag" ? 0.05 : 0.35 + (o.y || 0);
    const yy = y - u * lift - (still || o.kind === "swag" ? 0 : Math.sin(st.t * 5 + o.z) * u * 0.05), r = bw / 2;
    if (o.kind === "donut") donut(c, x, yy, r, still ? 1 : Math.abs(Math.cos(st.t * 3 + o.z)), 1, still);
    else if (o.kind === "coffee") emoji(c, "☕", x, yy, r * 2);
    else {emoji(c, o.icon, x, yy - r * 0.6, r * 1.9);
      tag(c, "SWAG", x, yy - r * 1.9, u * 0.09, ink.vendor);}
  }
}
// the donut's mouthful: a donut beside you eaten away clockwise as the second runs out (the floor's donut clock)
function donutClock(c, x, y, r, frac) {
  c.save(); c.fillStyle = "rgba(10,16,22,.6)"; c.beginPath(); c.arc(x, y, r * 1.18, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(x, y); c.arc(x, y, r * 1.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, frac))); c.closePath(); c.clip();
  donut(c, x, y, r, 1, 1, true); c.restore();
  c.strokeStyle = frac < 0.4 ? ink.jam : ink.acc; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r * 1.18, 0, Math.PI * 2); c.stroke();
}
function drawPlayer(c, X, Y, U) {
  const x = X(st.x, 0), y = Y(0), u = U(0), hgt = height() * u, rolling = st.rollT > 0;
  c.fillStyle = ink.shadow; c.beginPath(); c.ellipse(x, y, u * 0.3 * (1 - height() / (JUMP_H * 2)), u * 0.07, 0, 0, Math.PI * 2); c.fill();
  const r = u * (rolling ? 0.2 : 0.26), cy = y - hgt - (rolling ? r : u * 0.52);
  // ☕ WIRED, as on the floor: amber rings radiate out with orbiting sparks, flickering in the last second
  if (st.wiredT > 0 && !(st.wiredT < 1 && Math.floor(st.t * 12) % 2)) {
    for (let k = 0; k < 3; k++) {const fr = (st.t * 1.8 + k / 3) % 1; c.strokeStyle = `rgba(255,181,71,${(1 - fr) * 0.75})`; c.lineWidth = Math.max(1, (3 * (1 - fr) + 1) * u / 60);
      c.beginPath(); c.arc(x, cy, r * (1.15 + fr * 1.6), 0, Math.PI * 2); c.stroke();}
    for (let k = 0; k < 6; k++) {const a = st.t * 5 + k * 1.047; c.fillStyle = "rgba(255,214,120,.9)"; c.beginPath(); c.arc(x + Math.cos(a) * r * 1.5, cy + Math.sin(a) * r * 1.5, Math.max(1.5, u * 0.03), 0, Math.PI * 2); c.fill();}
  }
  // 🍩 a mouthful: see-through, flickering as it runs out
  const ghost = st.donutT > 0 && !(st.donutT < 0.4 && Math.floor(st.t * 16) % 2);
  c.save(); if (ghost) c.globalAlpha = 0.4;
  // body: a lanyard; the face is your avatar (local only)
  if (!rolling) {c.fillStyle = ink.acc; c.beginPath(); c.roundRect ? c.roundRect(x - u * 0.17, cy + r * 0.6, u * 0.34, u * 0.42, u * 0.06) : c.rect(x - u * 0.17, cy + r * 0.6, u * 0.34, u * 0.42); c.fill();
    c.strokeStyle = "#ffffff"; c.lineWidth = Math.max(1, u * 0.02); c.beginPath(); c.moveTo(x - u * 0.08, cy + r * 0.7); c.lineTo(x, cy + r * 0.7 + u * 0.2); c.lineTo(x + u * 0.08, cy + r * 0.7); c.stroke();}
  c.fillStyle = ink.bg; c.beginPath(); c.arc(x, cy, r, 0, Math.PI * 2); c.fill(); c.strokeStyle = st.slowT > 0 ? ink.jam : ink.acc; c.lineWidth = Math.max(1.5, u * 0.025); c.stroke();
  c.save(); if (rolling) {c.translate(x, cy); c.rotate(st.rollT * 14); c.translate(-x, -cy);} emoji(c, G.avatar || "🧑‍💻", x, cy + r * 0.08, r * 1.35, ghost ? 0.4 : 1); c.restore();
  c.restore();
  if (st.donutT > 0) donutClock(c, x + r * 1.6, cy - r * 1.2, Math.max(7, r * 0.55), st.donutT / DONUT_T);
}
// Tanner, the vendor rep: cap and vest in his startup's colour, rising into view from the bottom as he closes in
function drawVendor(c, x, h, u, peek, still) {
  const feet = h + u * 0.25 + (1 - peek) * u * 1.1, bob = still ? 0 : Math.sin(st.t * 14) * u * 0.03, s = u * 1.15;
  const top = feet - s + bob;
  c.fillStyle = "#e8eef5"; c.fillRect(x - s * 0.2, top + s * 0.3, s * 0.4, s * 0.62);                 // shirt
  c.fillStyle = ink.vendor; c.fillRect(x - s * 0.22, top + s * 0.3, s * 0.12, s * 0.62); c.fillRect(x + s * 0.1, top + s * 0.3, s * 0.12, s * 0.62); // vest
  c.fillStyle = ink.skin; c.beginPath(); c.arc(x, top + s * 0.17, s * 0.15, 0, Math.PI * 2); c.fill(); // head
  c.fillStyle = ink.vendor; c.beginPath(); c.arc(x, top + s * 0.12, s * 0.155, Math.PI, 0); c.fill(); c.fillRect(x - s * 0.02, top + s * 0.1, s * 0.22, s * 0.04); // cap and brim
  c.fillStyle = "#1d2430"; c.fillRect(x - s * 0.06, top + s * 0.2, s * 0.03, s * 0.03); c.fillRect(x + s * 0.03, top + s * 0.2, s * 0.03, s * 0.03); // eyes
  c.font = `800 ${Math.round(Math.max(9, u * 0.12))}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "bottom";
  outlined(c, peek > 0.6 ? "TANNER · \"got 15 min?\"" : "TANNER", x, top - 2, ink.vendor, DARK);
}

/* ==== Loop: only while open, fixed steps, one still frame under reduced motion ==== */
let raf = 0, last = 0, acc = 0;
function frame(now) {
  raf = 0; if (el.hidden) return;
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now; acc += dt;
  while (acc >= STEP) {step(STEP, !driving() || afk); acc -= STEP;}
  draw(false);
  raf = requestAnimationFrame(frame);
}
function start() {readInk(); if (G.RM) {draw(true); return;} if (!raf) {last = 0; acc = 0; raf = requestAnimationFrame(frame);}}
function stop() {if (raf) cancelAnimationFrame(raf); raf = 0;}
new MutationObserver(() => {if (!el.hidden) {readInk(); if (G.RM) draw(true);}}).observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme"]});
if (window.ResizeObserver) new ResizeObserver(() => {if (!el.hidden && G.RM) draw(true);}).observe(cv);

/* ==== Input ==== */
const KEYS = {ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "jump", KeyW: "jump", Space: "jump", ArrowDown: "roll", KeyS: "roll"};
el.addEventListener("click", e => {const b = e.target.closest("button"); if (b && b.dataset.rs === "close") close();});
el.addEventListener("keydown", e => {
  e.stopPropagation(); // its keys are its own while it has focus
  if (e.key === "Escape") {e.preventDefault(); close(); return;}
  if (e.target.closest("button") && (e.code === "Space" || e.key === "Enter")) return;
  const a = KEYS[e.code]; if (!a) return;
  e.preventDefault(); if (!G.RM && !e.repeat) input(a);
});
el.addEventListener("pointerdown", e => {if (!e.target.closest("button")) el.focus({preventScroll: true});});
// touch: swipe to change lanes, jump or roll; a tap jumps
let sw = null;
cv.addEventListener("pointerdown", e => {sw = {x: e.clientX, y: e.clientY, id: e.pointerId};});
cv.addEventListener("pointerup", e => {
  if (!sw || sw.id !== e.pointerId || G.RM) {sw = null; return;}
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) input("jump");
  else if (Math.abs(dx) > Math.abs(dy)) input(dx < 0 ? "left" : "right"); else input(dy < 0 ? "jump" : "roll");
});
cv.addEventListener("pointercancel", () => {sw = null;});

/* drag it by the title bar, kept wholly on screen */
let drag = null; const bar = el.querySelector(".rs-bar");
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

return {open, close, isOpen: () => !el.hidden, running: () => !!raf, driving, step, reset, act, state: () => st, KINDS, GATES, CRASH_T, side, MOVER_V, WALL, PATCH_P,
  GAP0, BUMP, DONUT_T, input, noteEnd, afk: () => afk, AFK_RUNS, TAG_MIN, paint: () => {readInk(); draw(!!G.RM);}};
};
})();
