/* Lift & Shift · Flying Swag: a 90s-style screen saver that runs as the page's background. Turn it on from the terminal
   (`screensaver`, `screensaver on|off`); it's saved on this device.

   Instead of the usual flying kitchen appliances, the office's own things drift across the page from the top right to the
   bottom left, most of them flapping a pair of feathered wings: free swag, fires, skulls, servers, the VP, escalations,
   reply-all email, tickets, the cloud bill, a pig ("ON TIME, ON BUDGET"), an untested backup, donuts, pizza, coffee,
   Mr Paperclip, and money that already brought its own wings. During a red alert they go to hell: they stop flying,
   tumble and plummet, flapping frantically, toward a glow of hellfire rising from the bottom of the page, and new ones
   drop in from the top. When the alert ends they level out and fly on.

   It sits behind the page (a fixed canvas under everything) and the game's column keeps its own background, so it shows
   in the empty space beside the game, which on a phone is none. It never reads or touches S and never uses Math.random:
   it has its own clock-seeded generator (`rnd`). It runs (requestAnimationFrame) only while on, and is one still frame
   under reduced motion. Drawing a sprite's body is cached per kind and size; only the wings are drawn every frame.

   This file loads before the game. The game calls window.LasScreensaver(G) once and keeps the result as SV.
   G: {RM (reduced motion), alert() (a red alert is on), KEY (localStorage key)}. */
(() => {
"use strict";
window.LasScreensaver = G => {
const KEY = G.KEY || "liftshift-saver";
const DENSITY = 42000, MIN_N = 8, MAX_N = 36; // one flier per this many square px of window, within these
const V_MIN = 38, V_MAX = 95;                 // px per second at scale 1 (bigger ones are nearer, so faster)
const FLAP = 7.5, ALERT_FLAP = 2.4;          // wing beat (radians per second); frantic flapping in a red alert
const GRAVITY = 700, TERMINAL = 760;          // a red alert's fall: px per second squared, and top speed, at scale 1
const DRIFT_HOT = 0.25;                       // how much of their sideways flight they keep while falling
const SIZE = 40;                              // a flier's body at scale 1, in px

// its own generator (mulberry32), seeded from the clock: the game's rolls never move
let seed = (Date.now() ^ 0x5eed) >>> 0;
function rnd() {seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296;}
const pick = a => a[Math.floor(rnd() * a.length)];

const TIERS = [["#e8b93c", "#5a4614"], ["#c5cfd8", "#3e464d"], ["#c98048", "#4a2e1a"]]; // gold, silver, bronze (the game's)
const SERVERS = ["PROD-DB-01", "LEGACY-ERP", "DO-NOT-REBOOT", "SHAREPOINT-07", "GARY'S PC", "MAIL-OLD", "TEMP-FINAL-2", "WHO-OWNS-THIS"];
/* kind: weight, wings (chance), label (or labels), and how its body is drawn: an emoji, or a function */
const KINDS = {
  swag:   {w: 3, wings: 1, draw: "tote", labels: ["FREE", "FREE SWAG", "ONE PER PERSON"]},
  shirt:  {w: 1.5, wings: 1, emoji: ["👕", "🧢", "🧦"], labels: ["SWAG", "VENDOR SWAG", ""]},
  fire:   {w: 3, wings: 0.6, emoji: "🔥", labels: ["", "", "P1"]},
  skull:  {w: 2.5, wings: 1, emoji: "💀", labels: ["", "", "PROD"]},
  server: {w: 3, wings: 1, draw: "rack"},
  vp:     {w: 2, wings: 1, draw: "vp"},
  esc:    {w: 2, wings: 1, emoji: "🚨", labels: ["ESCALATION"]},
  email:  {w: 2, wings: 1, emoji: "📧", labels: ["RE: RE: FW:", "REPLY ALL", "PER MY LAST EMAIL"]},
  ticket: {w: 1.5, wings: 1, emoji: "🎫", labels: ["P1", "URGENT", "NOT A TICKET"]},
  bill:   {w: 1.5, wings: 1, emoji: "🧾", labels: ["CLOUD BILL", "EGRESS FEES"]},
  pig:    {w: 1, wings: 1, emoji: "🐖", labels: ["ON TIME, ON BUDGET", "ZERO DOWNTIME", "FIXED PRICE"]},
  floppy: {w: 1, wings: 1, emoji: "💾", labels: ["BACKUP (UNTESTED)", "DR PLAN"]},
  donut:  {w: 1.5, wings: 1, emoji: "🍩"},
  pizza:  {w: 1, wings: 1, emoji: "🍕", labels: ["", "PIZZA PARTY"]},
  coffee: {w: 1, wings: 1, emoji: "☕"},
  clip:   {w: 1, wings: 1, emoji: "📎", labels: ["", "IT LOOKS LIKE YOU'RE FLYING"]},
  money:  {w: 2, wings: 0, emoji: "💸", labels: ["", "BUDGET"]}, // already has wings
  cloud:  {w: 1, wings: 0, emoji: "☁️", labels: ["SOMEONE ELSE'S COMPUTER"]},
};
const KIND_LIST = Object.keys(KINDS), KIND_W = KIND_LIST.reduce((s, k) => s + KINDS[k].w, 0);
function pickKind() {let r = rnd() * KIND_W; for (const k of KIND_LIST) if ((r -= KINDS[k].w) <= 0) return k; return KIND_LIST[0];}

/* ==== The canvas ==== */
const cv = document.createElement("canvas");
cv.id = "saver"; cv.setAttribute("aria-hidden", "true");
const cx = cv.getContext("2d");
let W = 0, H = 0, dpr = 1, on = false, raf = 0, last = 0, flock = [], theme = "", heat = 0, clock = 0;
function mount() {if (!cv.parentNode) document.body.append(cv);}
function size() {
  dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const n = Math.max(MIN_N, Math.min(MAX_N, Math.round(W * H / DENSITY)));
  while (flock.length < n) flock.push(spawn(true));
  flock.length = n;
}

/* a new flier: anywhere at the start, otherwise just off the top or right edge, heading down and left */
function spawn(anywhere) {
  const kind = pickKind(), k = KINDS[kind], s = 0.65 + rnd() * 0.7;
  const pad = SIZE * 2 * s, along = rnd() * (W + H);
  const f = {kind, s, wings: rnd() < k.wings, flap: rnd() * 6.28, beat: 0.8 + rnd() * 0.45,
    v: (V_MIN + rnd() * (V_MAX - V_MIN)) * (0.6 + 0.4 * s), slope: 0.55 + rnd() * 0.35,
    x: 0, y: 0, variant: 0, label: "", vy: 0, rot: 0, spin: (rnd() < 0.5 ? -1 : 1) * (1.5 + rnd() * 4)};
  if (k.emoji && Array.isArray(k.emoji)) f.variant = Math.floor(rnd() * k.emoji.length);
  if (kind === "server") {f.variant = Math.floor(rnd() * TIERS.length); f.label = pick(SERVERS);}
  else if (kind === "vp") f.label = pick(["VP", "VP", "VP OF SYNERGY", "QUICK QUESTION"]);
  else if (k.labels) f.label = pick(k.labels);
  if (anywhere) {f.x = rnd() * (W + pad) ; f.y = rnd() * (H + pad) - pad;}
  else if (G.alert) {f.x = rnd() * (W + pad); f.y = -pad; f.vy = TERMINAL * 0.3 * s;} // falling in from above
  else if (along < W) {f.x = along + pad; f.y = -pad;}   // the top edge (shifted right, since they fly left)
  else {f.x = W + pad; f.y = along - W - pad;}           // the right edge
  return f;
}

/* ==== Drawing ==== */
const isLight = () => document.documentElement.dataset.theme === "light";
const FONT = '"IBM Plex Mono",ui-monospace,Consolas,monospace';
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
function rr(c, x, y, w, h, r) {c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();}
// bodies are drawn centred on (0,0), about SIZE*s across
const BODY = {
  tote(c, s) {
    const w = 30 * s, h = 30 * s;
    c.strokeStyle = "#6b5a3e"; c.lineWidth = 3 * s; c.beginPath(); c.arc(0, -h / 2, 8 * s, Math.PI, 0); c.stroke();
    c.fillStyle = "#efe2c4"; rr(c, -w / 2, -h / 2, w, h, 3 * s); c.fill(); c.strokeStyle = "#8a7652"; c.lineWidth = 1.2 * s; c.stroke();
    c.fillStyle = "#c0392b"; c.font = `700 ${8.5 * s}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("SWAG", 0, -2 * s);
    c.fillStyle = "#6b5a3e"; c.font = `${5 * s}px ${FONT}`; c.fillText("synergy.io", 0, 7 * s);
  },
  rack(c, s, f) {
    const [tc, td] = TIERS[f.variant], w = 34 * s, h = 40 * s;
    c.fillStyle = "#2c3a45"; rr(c, -w / 2, -h / 2, w, h, 4 * s); c.fill();
    c.fillStyle = tc; c.fillRect(-w / 2, -h / 2, 5 * s, h);
    c.strokeStyle = td; c.lineWidth = 1.5 * s; rr(c, -w / 2, -h / 2, w, h, 4 * s); c.stroke();
    c.fillStyle = "#5fd38d"; for (let i = 0; i < 3; i++) c.fillRect(w / 2 - 7 * s, -h / 2 + (6 + i * 5) * s, 2.5 * s, 2.5 * s);
    c.font = `${17 * s}px ${EMOJI_FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#000"; c.fillText("🖥️", 1 * s, 5 * s);
  },
  vp(c, s) { // the floor's VP: bright blue suit, white shirt, red tie, briefcase
    c.fillStyle = "#1f6fff"; rr(c, -11 * s, -4 * s, 22 * s, 22 * s, 5 * s); c.fill(); // suit
    c.fillStyle = "#fff"; c.beginPath(); c.moveTo(-4 * s, -4 * s); c.lineTo(4 * s, -4 * s); c.lineTo(0, 6 * s); c.fill();
    c.fillStyle = "#d63828"; c.beginPath(); c.moveTo(-1.3 * s, -3 * s); c.lineTo(1.3 * s, -3 * s); c.lineTo(0, 6 * s); c.fill();
    c.fillStyle = "#e0b48c"; c.beginPath(); c.arc(0, -11 * s, 7 * s, 0, 6.29); c.fill(); // head
    c.fillStyle = "#3b2a1e"; c.beginPath(); c.arc(0, -13 * s, 7 * s, Math.PI, 0); c.fill(); // hair
    c.fillStyle = "#111"; c.fillRect(-3.5 * s, -11 * s, 1.6 * s, 1.6 * s); c.fillRect(2 * s, -11 * s, 1.6 * s, 1.6 * s);
    c.fillStyle = "#5a3b22"; rr(c, 9 * s, 8 * s, 10 * s, 8 * s, 1.5 * s); c.fill(); // briefcase
  },
};
const cache = new Map();
// a flier's body (and label) as a bitmap, made once per kind, variant, label and size step
function bodyImg(f) {
  const step = Math.round(f.s * 10) / 10, key = `${f.kind}|${f.variant}|${f.label}|${step}|${dpr}`;
  let im = cache.get(key); if (im) return im;
  const k = KINDS[f.kind], bw = SIZE * 2.4 * step, lw = f.label ? f.label.length * 6.2 * Math.max(0.8, step) + 10 : 0;
  const w = Math.ceil(Math.max(bw, lw)), h = Math.ceil(SIZE * 1.4 * step + (f.label ? 14 : 0));
  im = document.createElement("canvas"); im.width = Math.ceil(w * dpr); im.height = Math.ceil(h * dpr);
  const c = im.getContext("2d"); c.scale(dpr, dpr); c.translate(w / 2, SIZE * 0.7 * step);
  if (k.draw) BODY[k.draw](c, step, f);
  else {const e = Array.isArray(k.emoji) ? k.emoji[f.variant] : k.emoji;
    c.font = `${SIZE * 0.9 * step}px ${EMOJI_FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#000"; c.fillText(e, 0, 0);}
  if (f.label) {
    const fs = Math.max(8, 9 * step), y = SIZE * 0.62 * step + 6;
    c.font = `600 ${fs}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
    const tw = c.measureText(f.label).width + 8;
    c.fillStyle = isLight() ? "rgba(255,255,255,.85)" : "rgba(14,26,35,.85)"; rr(c, -tw / 2, y - fs / 2 - 2, tw, fs + 4, 3); c.fill();
    c.fillStyle = isLight() ? "#5c7080" : "#8ea5b4"; c.fillText(f.label, 0, y);
  }
  im.ox = w / 2; im.oy = SIZE * 0.7 * step; im.lw = w; im.lh = h;
  if (cache.size > 400) cache.clear();
  cache.set(key, im); return im;
}
// one feathered wing, rooted at (0,0) and spreading up and out to the right; flap lifts it
function wing(c, s, flap) {
  c.save(); c.rotate(-0.15 - flap);
  for (let i = 3; i >= 0; i--) {
    c.save(); c.rotate(-0.1 - i * 0.26);
    c.beginPath(); c.ellipse(15 * s - i * 1.2 * s, 0, (17 - i * 2.2) * s, 4.8 * s, 0, 0, 6.29);
    c.fillStyle = i % 2 ? "#f4f6f8" : "#ffffff"; c.fill();
    c.strokeStyle = "#9aa7b2"; c.lineWidth = 0.9 * s; c.stroke();
    c.restore();
  }
  c.restore();
}
function drawFlier(f) {
  const s = f.s, flap = Math.sin(f.flap) * 0.55;
  cx.save(); cx.translate(f.x, f.y); if (f.rot) cx.rotate(f.rot);
  if (f.wings) {
    const rx = 10 * s, ry = -6 * s;
    cx.save(); cx.translate(rx, ry); wing(cx, s, flap); cx.restore();
    cx.save(); cx.translate(-rx, ry); cx.scale(-1, 1); wing(cx, s, flap); cx.restore();
  }
  const im = bodyImg(f), bob = f.wings ? Math.cos(f.flap) * 2 * s : 0;
  cx.drawImage(im, -im.ox, -im.oy + bob, im.lw, im.lh);
  cx.restore();
}
function paint() {
  const t = isLight() ? "light" : "dark"; if (t !== theme) {theme = t; cache.clear();}
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
  if (heat > 0.01) hellfire();
  flock.slice().sort((a, b) => a.s - b.s).forEach(drawFlier); // far (small) ones first
}
// a red alert's destination: a glow from the bottom edge with a row of flickering flames (sines on the clock, no rolls)
function hellfire() {
  const top = H * 0.55, g = cx.createLinearGradient(0, H, 0, top);
  g.addColorStop(0, `rgba(255,70,20,${0.55 * heat})`); g.addColorStop(0.35, `rgba(200,30,10,${0.25 * heat})`); g.addColorStop(1, "rgba(120,0,0,0)");
  cx.fillStyle = g; cx.fillRect(0, top, W, H - top);
  for (const [col, hgt, sp] of [["rgba(190,30,10,", 90, 2.1], ["rgba(255,110,20,", 60, 3.3], ["rgba(255,210,80,", 28, 4.7]]) {
    // tongues: a curve through peaks and troughs, each peak licking up and down on its own beat
    cx.beginPath(); cx.moveTo(0, H); let px = 0, py = H;
    for (let x = 0, k = 0; x <= W + 36; x += 18, k++) {
      const lick = k % 2 ? 0.15 : 0.55 + 0.45 * Math.sin(x * 0.031 + clock * sp) * Math.sin(x * 0.017 - clock * sp * 0.6);
      const y = H - hgt * heat * (0.3 + lick);
      cx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); px = x; py = y;
    }
    cx.lineTo(W + 36, H); cx.closePath(); cx.fillStyle = col + (0.75 * heat) + ")"; cx.fill();
  }
}

/* ==== Motion ==== */
function step(dt) {
  const hot = !!G.alert; clock += dt;
  heat += ((hot ? 1 : 0) - heat) * Math.min(1, dt * (hot ? 2.5 : 1.2));
  const drift = 1 - (1 - DRIFT_HOT) * heat, fm = 1 + (ALERT_FLAP - 1) * heat;
  for (let i = 0; i < flock.length; i++) {
    const f = flock[i];
    if (hot) {f.vy = Math.min(TERMINAL * f.s, f.vy + GRAVITY * f.s * dt); f.rot += f.spin * dt;}
    else if (f.vy || f.rot) { // the alert's over: level out and fly on
      f.vy *= Math.exp(-dt * 2.5); if (f.vy < 1) f.vy = 0;
      f.rot = Math.atan2(Math.sin(f.rot), Math.cos(f.rot)) * Math.exp(-dt * 3); if (Math.abs(f.rot) < 0.01) f.rot = 0;
    }
    f.x -= f.v * drift * dt; f.y += (f.v * f.slope * drift + f.vy) * dt; f.flap += FLAP * f.beat * fm * dt;
    const pad = SIZE * 2 * f.s;
    if (f.x < -pad * 1.5 || f.y > H + pad) flock[i] = spawn(false);
  }
}
function frame(now) {
  raf = 0; if (!on) return;
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  step(dt); paint();
  raf = requestAnimationFrame(frame);
}
function start() {
  mount(); size();
  if (G.RM) {paint(); return;}             // reduced motion: one still frame
  if (!raf) {last = performance.now(); raf = requestAnimationFrame(frame);}
}
function stop() {if (raf) cancelAnimationFrame(raf); raf = 0; cx.clearRect(0, 0, cv.width, cv.height);}
function set(v) {
  on = !!v; document.documentElement.classList.toggle("saver", on);
  try {localStorage.setItem(KEY, on ? "1" : "0");} catch (e) {}
  if (on) start(); else {stop(); flock = [];}
  return on;
}
addEventListener("resize", () => {if (on) {size(); if (G.RM) paint();}});
try {if (localStorage.getItem(KEY) === "1") {on = true; document.documentElement.classList.add("saver"); if (document.body) start(); else addEventListener("DOMContentLoaded", start);}} catch (e) {}

return {
  set, isOn: () => on, toggle: () => set(!on),
  // for tests: step and paint by hand, and look at the flock
  step: dt => {step(dt);}, paint, state: () => ({n: flock.length, flock: flock.map(f => ({kind: f.kind, x: f.x, y: f.y, wings: f.wings, label: f.label}))}),
  KINDS, running: () => !!raf, canvas: cv,
};
};
})();
