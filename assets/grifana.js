/* Lift & Shift · Grifana: a dashboard of the floor, as a floating window. Type `grafana` (or `htop`) in the terminal.
   "Observability for people who will look at it exactly once, during the post-mortem."

   It looks like the dashboards everyone screenshots for the quarterly review: a row of stat tiles with sparklines, then
   time-series panels with a gradient under every line, a legend with the last value, dashed thresholds and a time range
   picker. The numbers are the ones the floor and the HUD already show (the DEBUG metrics scrape is the source list):
   uptime budget and security, energy, the ticket queue and the inbox, IT spend and burn rate, servers on-prem, in flight
   and in the cloud, the incidents you can see (fires, outages, breaches, visible leaks), coffee (cups drunk in the last
   minute, cups waiting in the hallway, and the career's total) and, with the AI agent, its token bill. Only known servers count: a hidden rack burning away stays off the dashboard, as it does off the floor.

   It samples once per game second, so pausing the game pauses the graphs, and a restore to earlier or a new client
   starts the history again. It keeps the last 10 minutes (600 samples) and redraws twice a second, and only while open.

   This file loads before the game. The game calls window.LasGrifana(G) once with a read-only bridge and keeps the result
   as GF. It never touches S and uses no randomness. Under reduced motion nothing animates (it never does much anyway). */
(() => {
"use strict";
window.LasGrifana = G => {
const KEEP = 600, PAINT_MS = 500, STEP = 1; // samples kept (game seconds); redraw interval (ms); sample every game second
const RANGES = [[60, "1m"], [180, "3m"], [600, "10m"]];

/* ==== Reading the floor (known things only) ==== */
const S = () => G.S;
function sample() {
  const s = S(); if (!s || !s.racks) return null;
  const vis = s.racks.filter(a => a && !a.hidden), cloud = (s.cloud || []).filter(c => c && !c.staged);
  const inFlight = (s.carry ? 1 : 0) + (s.pipe || []).length + (s.bots || []).filter(b => b.carry).length;
  const n = (x, d = 0) => (typeof x === "number" && isFinite(x) ? x : d);
  const ss = s.ss || {};
  return {
    t: n(s.time),
    uptime: s.errMax ? 100 * Math.max(0, n(s.err)) / s.errMax : 100,
    security: Math.max(0, n(s.security, 100)),
    energy: Math.max(0, n(s.energy)),
    tickets: (s.tk || []).length, email: (s.em || []).length,
    tLim: G.ticketLimit ? G.ticketLimit() : 5, eLim: G.inboxLimit ? G.inboxLimit() : 5,
    spend: Math.max(0, n(ss.budget0, n(s.budget)) - n(s.budget)),
    burn: G.burnRate ? n(G.burnRate()) : 0,
    prem: vis.length, flight: inFlight, cloud: G.liveCloud ? n(G.liveCloud()) : cloud.filter(c => !c.down).length,
    mig: n(ss.mig),
    fires: vis.filter(a => a.fire > 0).length + cloud.filter(c => c.fire > 0).length,
    outages: vis.filter(a => a.down).length + cloud.filter(c => c.down || c.out).length,
    breaches: cloud.filter(c => c.breach).length,
    leaks: cloud.filter(c => c.leakOn && !c.breach).length,
    ai: s.upgrades && s.upgrades.agent ? n(ss.ai && ss.ai.cost) : null,
    cups: n(s.snacks && s.snacks.coffee), cupsOut: (s.st || []).filter(k => k && k.kind === "coffee").length, cupsMin: 0,
    alert: !!s.alert,
  };
}

/* ==== History (outside S) ==== */
const hist = {s: null, sprint: null, rows: [], next: 0, range: 0};
function tick() {
  if (el.hidden) return; // closed: no work at all
  const s = S(); if (!s) return;
  const restart = hist.s !== s || hist.sprint !== s.sprint || (hist.rows.length && s.time < hist.rows[hist.rows.length - 1].t);
  if (restart) {hist.s = s; hist.sprint = s.sprint; hist.rows = []; hist.next = 0;}
  if (G.mode !== "play" && hist.rows.length) return; // game time stands still, so do the graphs
  if (hist.rows.length && s.time < hist.next) return;
  const r = sample(); if (!r) return;
  // cups drunk in the last game minute (the counter is the career's, so the history only ever sees differences)
  const ago = hist.rows.find(x => x.t >= r.t - 60);
  r.cupsMin = ago ? Math.max(0, r.cups - ago.cups) : 0;
  hist.rows.push(r); hist.next = r.t + STEP;
  if (hist.rows.length > KEEP) hist.rows.splice(0, hist.rows.length - KEEP);
}

/* ==== Panels ==== */
// series colours are Grafana's classic palette, which reads on both its dark and light themes
const COL = {green: "#73bf69", yellow: "#e0b400", blue: "#5794f2", orange: "#ff9830", red: "#f2495c", purple: "#b877d9", teal: "#33b5b5"};
const PANELS = [
  {id: "up", title: "Uptime budget & security (definitions pending)", max: 100, unit: "%", th: 25,
    series: [["Uptime budget", "uptime", COL.green], ["Security", "security", COL.blue]]},
  {id: "energy", title: "Engineer energy (caffeine-adjusted)", max: 100, unit: "⚡", th: 20,
    series: [["Energy", "energy", COL.yellow]]},
  {id: "queues", title: "Queue depth (your call is important to us)", step: true, unit: "", maxKey: r => Math.max(r.tLim, r.eLim),
    series: [["Tickets", "tickets", COL.orange], ["Email", "email", COL.purple]], limit: "tLim"},
  {id: "burn", title: "Burn rate (it's an investment)", unit: "k/s", money: true,
    series: [["Burn rate", "burn", COL.red]]},
  {id: "spend", title: "IT spend this client (cumulative, regrettably)", unit: "k", money: true,
    series: [["IT spend", "spend", COL.orange]]},
  {id: "apps", title: "Servers: on-prem vs cloud (lift ✓ shift ✓ think ✗)", step: true, unit: "",
    series: [["On-prem", "prem", COL.orange], ["In flight", "flight", COL.blue], ["Cloud", "cloud", COL.green]]},
  {id: "inc", title: "Active incidents (within normal parameters)", step: true, unit: "", minMax: 3,
    series: [["Fires", "fires", COL.orange], ["Outages", "outages", COL.red], ["Breaches", "breaches", COL.purple], ["Leaks", "leaks", COL.teal]]},
  {id: "coffee", title: "Coffee consumption (the only SLO we hit)", step: true, unit: "", minMax: 3,
    series: [["Cups in the last minute", "cupsMin", COL.orange], ["Waiting in the hallway", "cupsOut", COL.yellow]]},
  {id: "ai", title: "AI token spend (ROI: next quarter)", unit: "k", money: true, needs: "ai",
    empty: "No data. You haven't bought the AI agent yet. The board has questions.",
    series: [["Tokens billed", "ai", COL.purple]]},
];
const STATS = [
  {id: "up", label: "Uptime budget", key: "uptime", fmt: v => `${v.toFixed(0)}%`, color: v => v < 25 ? COL.red : v < 50 ? COL.yellow : COL.green},
  {id: "sec", label: "Security", key: "security", fmt: v => v.toFixed(0), color: v => v < 40 ? COL.red : v < 70 ? COL.yellow : COL.green},
  {id: "en", label: "Energy", key: "energy", fmt: v => `⚡${v.toFixed(0)}`, color: v => v < 20 ? COL.red : v < 40 ? COL.yellow : COL.green},
  {id: "mig", label: "Migrated", key: "mig", fmt: v => v.toFixed(0), color: () => COL.blue},
  {id: "spend", label: "IT spend", key: "spend", fmt: v => `$${v.toFixed(1)}k`, color: () => COL.orange},
  {id: "cups", label: "Coffee (career)", key: "cups", fmt: v => `☕ ${v.toFixed(0)}`, color: () => COL.orange},
  {id: "inc", label: "Incidents", key: r => r.fires + r.outages + r.breaches, fmt: v => v ? v.toFixed(0) : "0 🎉", color: v => v ? COL.red : COL.green},
];
const val = (r, k) => typeof k === "function" ? k(r) : r[k];

/* ==== The window ==== */
const css = `
#grifana{--gf-bg:#111217;--gf-panel:#181b1f;--gf-line:#2c3235;--gf-ink:#ccccdc;--gf-muted:#8e8e9e;--gf-grid:rgba(204,204,220,.09);--gf-bar:#0b0c0e;--gf-btn:#22252b;--gf-acc:#3d71d9;
  position:fixed;z-index:38;right:16px;top:16px;width:min(820px,calc(100vw - 24px));height:min(560px,calc(100vh - 24px));display:flex;flex-direction:column;
  background:var(--gf-bg);color:var(--gf-ink);border:1px solid var(--gf-line);border-radius:6px;box-shadow:0 12px 36px rgba(0,0,0,.55);font:12px/1.35 Inter,"Segoe UI",system-ui,sans-serif;overflow:hidden}
:root[data-theme="light"] #grifana{--gf-bg:#f4f5f5;--gf-panel:#ffffff;--gf-line:#dcdee1;--gf-ink:#24292e;--gf-muted:#6e7176;--gf-grid:rgba(36,41,46,.09);--gf-bar:#e9eaec;--gf-btn:#ffffff;--gf-acc:#1f62e0;box-shadow:0 12px 36px rgba(0,0,0,.22)}
#grifana[hidden]{display:none}
#grifana:focus{outline:none}
#grifana .gf-bar{display:flex;align-items:center;gap:8px;padding:5px 6px 5px 10px;background:var(--gf-bar);border-bottom:1px solid var(--gf-line);cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}
#grifana .gf-bar b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}
#grifana .gf-logo{color:#ff9830}
#grifana button{font:inherit;cursor:pointer;color:var(--gf-ink);background:var(--gf-btn);border:1px solid var(--gf-line);border-radius:3px;min-width:24px;min-height:24px;padding:0 7px}
#grifana button[aria-pressed="true"]{background:var(--gf-acc);border-color:var(--gf-acc);color:#fff}
#grifana button:focus-visible{outline:2px solid var(--gf-acc);outline-offset:1px}
#grifana .gf-tools{display:flex;gap:4px;padding:5px 8px;border-bottom:1px solid var(--gf-line);align-items:center;flex-wrap:wrap}
#grifana .gf-crumb{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--gf-muted)}
#grifana .gf-crumb b{color:var(--gf-ink);font-weight:600}
#grifana .gf-refresh{color:var(--gf-muted);white-space:nowrap;margin-left:4px}
#grifana .gf-body{flex:1;min-height:0;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:8px}
#grifana .gf-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:8px}
#grifana .gf-stat{position:relative;background:var(--gf-panel);border:1px solid var(--gf-line);border-radius:3px;padding:5px 8px 4px;height:66px;overflow:hidden}
#grifana .gf-stat span{display:block;color:var(--gf-muted);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;position:relative}
#grifana .gf-stat strong{display:block;font-size:22px;font-weight:600;line-height:1.25;position:relative;white-space:nowrap}
#grifana .gf-stat canvas{position:absolute;left:0;right:0;bottom:0;width:100%;height:28px}
#grifana .gf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:8px}
#grifana .gf-panel{background:var(--gf-panel);border:1px solid var(--gf-line);border-radius:3px;display:flex;flex-direction:column;height:172px;min-width:0}
#grifana .gf-panel h3{margin:0;padding:5px 8px 0;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#grifana .gf-panel canvas{flex:1;min-height:0;width:100%;display:block}
#grifana .gf-legend{display:flex;flex-wrap:wrap;gap:2px 10px;padding:0 8px 4px;font-size:11px;color:var(--gf-muted)}
#grifana .gf-legend i{display:inline-block;width:12px;height:3px;border-radius:2px;vertical-align:middle;margin-right:4px}
#grifana .gf-legend b{color:var(--gf-ink);font-weight:500;margin-left:3px}
#grifana .gf-empty{flex:1;display:flex;align-items:center;justify-content:center;text-align:center;padding:8px 14px;color:var(--gf-muted)}
#grifana .gf-foot{padding:3px 8px;border-top:1px solid var(--gf-line);background:var(--gf-bar);color:var(--gf-muted);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#grifana .gf-foot.alert{color:#f2495c}`;
const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);
const el = document.createElement("section");
el.id = "grifana"; el.hidden = true; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Grifana dashboard");
el.innerHTML = `<div class="gf-bar"><b><span class="gf-logo" aria-hidden="true">◉</span> Grifana · Floor overview</b><button data-gf="close" aria-label="Close Grifana" title="Close (Esc)">×</button></div>
<div class="gf-tools"><span class="gf-crumb">Dashboards / Ops / <b>Floor overview (everything is fine)</b> ☆</span>
<span role="group" aria-label="Time range">🕒 ${RANGES.map(([, l], i) => `<button data-gf="range" data-i="${i}" aria-pressed="${i === 0}" title="Last ${l} of game time">Last ${l}</button>`).join("")}</span>
<span class="gf-refresh" title="Refreshes twice a second, sampled every game second">⟳ 1s</span></div>
<div class="gf-body"><div class="gf-stats">${STATS.map(t => `<div class="gf-stat" data-stat="${t.id}"><canvas aria-hidden="true"></canvas><span>${t.label}</span><strong>–</strong></div>`).join("")}</div>
<div class="gf-grid">${PANELS.map(p => `<div class="gf-panel" data-panel="${p.id}"><h3 title="${p.title}">${p.title}</h3><canvas role="img" aria-label="${p.title}"></canvas><div class="gf-empty" hidden></div><div class="gf-legend"></div></div>`).join("")}</div></div>
<div class="gf-foot">Data source: the floor (scraped every game second). Retention: 10 minutes, same as everyone's attention span.</div>`;
document.body.appendChild(el);
if (G.resizable) G.resizable(el, {minW: 320, minH: 200});
const q = s => el.querySelector(s), foot = q(".gf-foot");

/* ==== Drawing (canvas, twice a second) ==== */
const fmtT = t => {t = Math.max(0, Math.floor(t)); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;};
const fmtV = (v, p) => p.money ? (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) : Number.isInteger(v) ? String(v) : v.toFixed(v >= 10 ? 0 : 1);
const hexA = (h, a) => `${h}${Math.round(a * 255).toString(16).padStart(2, "0")}`;
function fit(cv) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);}
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  return {c, w, h};
}
const niceMax = v => {if (v <= 0) return 1; const m = Math.pow(10, Math.floor(Math.log10(v))), f = v / m; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * m;};
function line(c, pts, color, step, fill, h) {
  if (!pts.length) return;
  c.beginPath();
  pts.forEach(([x, y], i) => {if (!i) c.moveTo(x, y); else if (step) {c.lineTo(x, pts[i - 1][1]); c.lineTo(x, y);} else c.lineTo(x, y);});
  if (fill) {
    c.save(); c.lineTo(pts[pts.length - 1][0], h); c.lineTo(pts[0][0], h); c.closePath();
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, hexA(color, 0.28)); g.addColorStop(1, hexA(color, 0)); c.fillStyle = g; c.fill(); c.restore();
    c.beginPath(); pts.forEach(([x, y], i) => {if (!i) c.moveTo(x, y); else if (step) {c.lineTo(x, pts[i - 1][1]); c.lineTo(x, y);} else c.lineTo(x, y);});
  }
  c.strokeStyle = color; c.lineWidth = 1.5; c.stroke();
}
function drawPanel(p, box, rows, span, tEnd, ink) {
  const cv = box.querySelector("canvas"), empty = box.querySelector(".gf-empty"), legend = box.querySelector(".gf-legend");
  const last = rows[rows.length - 1];
  const none = !last || (p.needs && last[p.needs] == null);
  cv.hidden = none; empty.hidden = !none;
  if (none) {
    empty.textContent = !last ? "No data (yet). Start a client; the dashboard will watch you struggle." : p.empty;
    if (legend.innerHTML) legend.innerHTML = ""; return;
  }
  const f = fit(cv); if (!f) return;
  const {c, w, h} = f, L = 34, R = 6, T = 6, B = 16, pw = w - L - R, ph = h - T - B;
  const t0 = tEnd - span, vis = rows.filter(r => r.t >= t0 - STEP);
  let max = p.max || 0;
  if (!p.max) {for (const r of vis) for (const [, k] of p.series) max = Math.max(max, r[k] || 0); if (p.maxKey) max = Math.max(max, ...vis.map(p.maxKey)); max = niceMax(Math.max(max * 1.1, p.minMax || 0, p.money ? 0.1 : 1));
    if (p.step) max = Math.ceil(max / 4) * 4;} // counts: whole numbers on every gridline
  const X = t => L + pw * (t - t0) / span, Y = v => T + ph * (1 - Math.min(1, Math.max(0, v / max)));
  c.font = "10px Inter, Segoe UI, system-ui, sans-serif"; c.textBaseline = "middle";
  // grid and axes
  c.strokeStyle = ink.grid; c.fillStyle = ink.muted; c.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {const y = Math.round(T + ph * k / 4) + 0.5; c.beginPath(); c.moveTo(L, y); c.lineTo(w - R, y); c.stroke();
    const v = max * (1 - k / 4); c.textAlign = "right"; c.fillText(p.money ? `$${fmtV(v, p)}` : fmtV(Number.isInteger(v) ? v : +v.toFixed(1), p), L - 4, y);}
  const tick = span <= 60 ? 15 : span <= 180 ? 30 : 120;
  c.textAlign = "center"; c.textBaseline = "top";
  for (let t = Math.ceil(t0 / tick) * tick; t <= tEnd; t += tick) {if (t < 0) continue; const x = Math.round(X(t)) + 0.5;
    c.beginPath(); c.moveTo(x, T); c.lineTo(x, T + ph); c.stroke(); c.fillText(fmtT(t), Math.min(Math.max(x, L + 14), w - R - 14), T + ph + 3);}
  // thresholds: a fixed red line (low is bad), or the queue's own limit (full is bad)
  c.save(); c.setLineDash([4, 4]); c.strokeStyle = hexA(COL.red, 0.7); c.lineWidth = 1;
  if (p.th != null) {const y = Math.round(Y(p.th)) + 0.5; c.beginPath(); c.moveTo(L, y); c.lineTo(w - R, y); c.stroke();}
  if (p.limit) {const y = Math.round(Y(last[p.limit])) + 0.5; c.beginPath(); c.moveTo(L, y); c.lineTo(w - R, y); c.stroke();}
  c.restore();
  c.save(); c.beginPath(); c.rect(L, T - 2, pw, ph + 4); c.clip();
  for (const [, k, col] of p.series) line(c, vis.map(r => [X(r.t), Y(r[k] || 0)]), col, p.step, true, T + ph);
  c.restore();
  const lg = p.series.map(([n, k, col]) => `<span><i style="background:${col}"></i>${n}<b>${p.money ? `$${fmtV(last[k] || 0, p)}k${p.unit === "k/s" ? "/s" : ""}` : `${fmtV(last[k] || 0, p)}${p.unit && p.unit !== "k" && p.unit !== "k/s" ? p.unit : ""}`}</b></span>`).join("")
    + (p.limit ? `<span>limit<b>${last[p.limit]}</b></span>` : "");
  if (legend.innerHTML !== lg) legend.innerHTML = lg;
}
function drawStat(t, box, rows, span, tEnd) {
  const last = rows[rows.length - 1], strong = box.querySelector("strong");
  if (!last) {if (strong.textContent !== "–") strong.textContent = "–"; return;}
  const v = val(last, t.key), col = t.color(v), txt = t.fmt(v);
  if (strong.textContent !== txt) strong.textContent = txt;
  strong.style.color = col;
  const f = fit(box.querySelector("canvas")); if (!f) return;
  const {c, w, h} = f, vis = rows.filter(r => r.t >= tEnd - span - STEP), vals = vis.map(r => val(r, t.key));
  const lo = Math.min(...vals), hi = Math.max(...vals), d = hi - lo || 1;
  line(c, vis.map((r, i) => [w * (r.t - (tEnd - span)) / span, h - 2 - (h - 6) * (vals[i] - lo) / d]), col, false, true, h);
}
function paint() {
  const cs = getComputedStyle(el), ink = {grid: cs.getPropertyValue("--gf-grid").trim(), muted: cs.getPropertyValue("--gf-muted").trim()};
  const rows = hist.rows, span = RANGES[hist.range][0], last = rows[rows.length - 1], tEnd = last ? Math.max(last.t, span) : span;
  for (const t of STATS) drawStat(t, q(`[data-stat="${t.id}"]`), rows, span, tEnd);
  for (const p of PANELS) drawPanel(p, q(`[data-panel="${p.id}"]`), rows, span, tEnd, ink);
  const paused = G.mode !== "play";
  const ft = last && last.alert ? "🚨 Alert firing: Everything (Severity: yes). Silenced until after the post-mortem."
    : paused ? "⏸ Game paused, so the data is too. (Best uptime we've had all week.)"
    : "Data source: the floor (scraped every game second). Retention: 10 minutes, same as everyone's attention span.";
  if (foot.textContent !== ft) foot.textContent = ft;
  foot.classList.toggle("alert", !!(last && last.alert));
}

/* ==== Input ==== */
el.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.gf === "close") close();
  else if (b.dataset.gf === "range") {hist.range = +b.dataset.i; el.querySelectorAll('[data-gf="range"]').forEach(x => x.setAttribute("aria-pressed", String(x === b))); paint();}
});
el.addEventListener("keydown", e => {
  e.stopPropagation(); // its keys are its own while it has focus
  if (e.key === "Escape") {e.preventDefault(); close();}
});
el.addEventListener("pointerdown", e => {if (!e.target.closest("button")) el.focus({preventScroll: true});});

/* drag it by the title bar, kept wholly on screen */
let drag = null; const bar = q(".gf-bar");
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

let paintAt = 0;
setInterval(() => {if (el.hidden) return; tick(); const now = performance.now(); if (now - paintAt >= PAINT_MS) {paintAt = now; paint();}}, 250);
function open() {el.hidden = false; tick(); paint(); el.focus({preventScroll: true});}
function close() {el.hidden = true;}

return {open, close, tick, paint, sample, hist, isOpen: () => !el.hidden, rows: () => hist.rows};
};
})();
