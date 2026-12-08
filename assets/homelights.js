/* Lift & Shift · Home lights: the floor's mood on your own lights, through Home Assistant.

   The game works out one level from what the floor shows and, when it changes, calls a Home Assistant webhook with it:
     POST <ha>/api/webhook/<id>?level=<level>
   Levels: idle (menu, credits), ok (playing, nothing wrong), warn (any yellow trouble), trouble (orange), doom (red),
   alert (an outage, a burned-out or failed cloud app, or a breach), win (client finished, review, a good ending), fired.
   Paused holds whatever was last sent. While the page is open the current level is sent again every 30 s (a
   heartbeat), and closing the page sends bye, so Home Assistant can put the lights back once the game is gone: on bye,
   or when the heartbeat stops (the blueprint's rest preset and timeout). What each level looks like is Home Assistant's business: the repo ships a
   blueprint (homeassistant/lift-and-shift-lights.yaml) that turns them into WLED presets, and any other light works by
   editing the automation's actions.

   A webhook needs no token (its ID is the secret), and the call is fire-and-forget (no-cors), so Home Assistant needs no
   CORS setup. The cost: the page can't read the reply, only whether something answered. An HTTPS page can't call a plain
   http:// address (mixed content), so the live site needs Home Assistant on https; Chrome may allow a local http address
   after asking for local network access (targetAddressSpace), which `lights test` reports either way.

   Set up from the terminal: `lights url <https://ha…>`, `lights hook <webhook id>`, `lights on|off`, `lights test`,
   `lights forget`. Saved in localStorage on this device only (`liftshift-lights`); never in S, report links or share images.
   The webhook ID is masked wherever the terminal echoes it (`redact`). It never touches S and uses no randomness.

   This file loads before the game. The game calls window.LasHomeLights(G) once and keeps the result as HL.
   G: {level() (the level now, or null to hold), print(text) (a line in the terminal), log(lv, text) (the DEBUG log)}. */
(() => {
"use strict";
window.LasHomeLights = G => {
const KEY = "liftshift-lights";
const LEVELS = ["idle", "ok", "warn", "trouble", "doom", "alert", "win", "fired", "bye"];
const POLL_MS = 200;   // how often the level is read while on
const STEADY_MS = 400; // a level must hold this long before it's sent (an alert goes at once)
const GAP_MS = 1000;   // at most one call a second
const BEAT_MS = 30000; // the heartbeat: the current level again, so Home Assistant knows the game is still open
const TEST_MS = 4000;  // each level's turn in `lights test`
const TEST_ORDER = ["ok", "warn", "trouble", "doom", "alert", "win", "fired", "idle", "bye"];
const BLUEPRINT = "https://github.com/milagrofrost/lift-and-shift-game/blob/main/homeassistant/lift-and-shift-lights.yaml";

let cfg = {url: "", hook: "", on: false};
try {Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || "{}"));} catch (e) {}
const save = () => {try {localStorage.setItem(KEY, JSON.stringify(cfg));} catch (e) {}};
const ready = () => !!(cfg.url && cfg.hook);

let sent = null, sentAt = 0, seen = null, seenAt = 0, timer = 0, testing = 0, lastErr = "", lastOk = 0;

/* ==== Where it's going ==== */

// "ha.example.com" → "https://ha.example.com"; strips a trailing slash and any path the user pasted after the host
function normUrl(u) {
  u = String(u || "").trim();
  if (!u) return "";
  if (!/^https?:\/\//i.test(u)) u = `${/^(\d+\.){3}\d+(:\d+)?$|\.local(:\d+)?$/.test(u) ? "http" : "https"}://${u}`;
  try {const x = new URL(u); return `${x.protocol}//${x.host}`;} catch (e) {return "";}
}
const isLocal = u => {try {const h = new URL(u).hostname; return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(h) || h.endsWith(".local") || h === "localhost";} catch (e) {return false;}};
const mixed = () => location.protocol === "https:" && /^http:/i.test(cfg.url);
const tail = s => s.length > 4 ? `…${s.slice(-4)}` : "set";

/* ==== Sending ==== */

// resolves true if something answered (an opaque reply: it may be HA, or a login page in front of it), false if not
function send(level) {
  if (level !== sent) G.log(2, `lights: ${level}`); // a heartbeat isn't news
  sent = level; sentAt = performance.now();
  const opts = {method: "POST", mode: "no-cors", keepalive: true, cache: "no-store", credentials: "include"};
  if (isLocal(cfg.url)) opts.targetAddressSpace = "local"; // Chrome's local network access: asks once, may allow http
  let p;
  try {p = fetch(`${cfg.url}/api/webhook/${encodeURIComponent(cfg.hook)}?level=${level}`, opts);}
  catch (e) {p = Promise.reject(e);}
  return p.then(() => {lastOk = Date.now(); lastErr = ""; return true;},
    e => {lastErr = String(e && e.message || e); G.log(1, `lights: couldn't reach Home Assistant (${lastErr})`); return false;});
}

function poll() {
  if (testing || !cfg.on || !ready()) return;
  const lv = G.level(), now = performance.now();
  if (lv != null && lv !== seen) {seen = lv; seenAt = now;}
  if (lv == null || lv === sent) {if (sent && now - sentAt >= BEAT_MS) send(sent); return;} // paused holds; the heartbeat goes on
  if (lv !== "alert" && now - seenAt < STEADY_MS) return;
  if (now - sentAt < GAP_MS) return;
  send(lv);
}
function run() {
  const want = cfg.on && ready();
  if (want && !timer) timer = setInterval(poll, POLL_MS);
  else if (!want && timer) {clearInterval(timer); timer = 0;}
}
// closing the page: the lights can go back to how they were. sendBeacon outlives the page where a fetch is dropped
addEventListener("pagehide", () => {
  if (!cfg.on || !ready()) return;
  const url = `${cfg.url}/api/webhook/${encodeURIComponent(cfg.hook)}?level=bye`;
  let ok = false; try {ok = navigator.sendBeacon(url);} catch (e) {}
  if (!ok) send("bye");
});

/* ==== The terminal ==== */

function why() {
  if (mixed() && !isLocal(cfg.url)) return "This page is https and that address is plain http, so the browser blocks it (mixed content). Use Home Assistant's https address.";
  if (mixed()) return "This page is https and that address is plain http. Chrome can allow it if you said yes to local network access; otherwise use Home Assistant's https address, or play a local copy over http.";
  return "Check the address, that Home Assistant is up, and that nothing in front of it (a login page, a proxy) turns the call away.";
}

function test() {
  if (!ready()) return "Set it up first: lights url <address>, then lights hook <webhook id>.";
  const id = ++testing, steps = TEST_ORDER.slice();
  G.print(`Testing: ${steps.join(" → ")}, ${TEST_MS / 1000} s each. Watch your lights.`);
  const next = () => {
    if (testing !== id) return;
    const lv = steps.shift();
    if (!lv) {testing = 0; sent = null; G.print(cfg.on ? "Test done. Back to the floor's own level." : "Test done. Lights are off for the game (lights on to keep them).");return;}
    send(lv).then(ok => {
      if (testing !== id) return;
      if (!ok) {testing = 0; sent = null; G.print(`✖ ${lv}: couldn't reach ${cfg.url}. ${why()}`); return;}
      G.print(`  ${lv}${lv === TEST_ORDER[0] ? `: something answered at ${cfg.url}. If the lights didn't change, open the automation's traces in Home Assistant.` : ""}`);
      setTimeout(next, TEST_MS);
    });
  };
  next();
  return null;
}

function status() {
  const lines = [
    `Home lights: ${cfg.on ? "on" : "off"}`,
    `  address  ${cfg.url || "(not set)  lights url <https://your-home-assistant>"}`,
    `  webhook  ${cfg.hook ? tail(cfg.hook) : "(not set)  lights hook <webhook id>"}`,
    `  level    ${sent || "(nothing sent yet)"}`,
  ];
  if (lastErr) lines.push(`  last error  ${lastErr}`);
  else if (lastOk) lines.push(`  last answer ${Math.round((Date.now() - lastOk) / 1000)} s ago`);
  if (cfg.url && mixed()) lines.push(`  ⚠ ${why()}`);
  lines.push(`Blueprint for Home Assistant: ${BLUEPRINT}`);
  return lines.join("\n");
}

const HELP = `lights: the floor's mood on your lights, through a Home Assistant webhook.
  lights url <address>   Home Assistant's address (https:// for the live site)
  lights hook <id>       the automation's webhook ID (kept on this device, masked here)
  lights on | off        follow the game, or stop
  lights test            play every level in turn
  lights forget          clear all of it
Import the blueprint in Home Assistant (Settings → Automations → Blueprints → Import):
  ${BLUEPRINT}`;

// raw: what came after "lights", case kept (webhook IDs are case-sensitive)
function cmd(raw) {
  const [sub = "", ...rest] = String(raw || "").trim().split(/\s+/), arg = rest.join(" "), s = sub.toLowerCase();
  if (!s) return status();
  if (s === "help") return HELP;
  if (s === "url") {
    const u = normUrl(arg);
    if (!u) return "usage: lights url <address>, like https://homeassistant.example.com";
    cfg.url = u; sent = null; save(); run();
    return `Address set: ${u}${mixed() ? `\n⚠ ${why()}` : ""}${cfg.hook ? "" : "\nNext: lights hook <webhook id>"}`;
  }
  if (s === "hook") {
    const h = arg.replace(/^.*\/api\/webhook\//, "").replace(/[?#].*$/, ""); // a pasted full webhook URL works too
    if (!h || /\s/.test(h)) return "usage: lights hook <webhook id>";
    cfg.hook = h; sent = null; save(); run();
    return `Webhook set (${tail(h)}).${cfg.url ? " Try: lights test" : "\nNext: lights url <address>"}`;
  }
  if (s === "on" || s === "off") {
    cfg.on = s === "on"; save(); sent = null; seen = null; run();
    if (!cfg.on) return "Lights stop following the game. (They stay on whatever was sent last.)";
    return ready() ? "Lights follow the game now." : `On, but not set up yet. ${!cfg.url ? "lights url <address>" : "lights hook <webhook id>"}`;
  }
  if (s === "test") return test();
  if (s === "stop") {testing = 0; sent = null; return "Test stopped.";}
  if (s === "forget") {cfg = {url: "", hook: "", on: false}; testing = 0; sent = null; lastErr = ""; lastOk = 0; try {localStorage.removeItem(KEY);} catch (e) {} run(); return "Forgotten. Nothing is saved on this device now.";}
  return `lights: unknown option '${sub}'. Try: lights help`;
}

// a terminal line with the webhook ID masked, for the echo, the DEBUG log and history
const redact = line => String(line).replace(/^(\s*(?:\$\s*)?(?:lights|ha)\s+hook\s+)\S.*$/i, "$1********");

run();
return {cmd, redact, LEVELS, get on() {return cfg.on && ready();}, get level() {return sent;}, normUrl};
};
})();
