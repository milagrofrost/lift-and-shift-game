// Set-up scenes shared by the phone and desktop tests. Each `build` runs inside the game page (as a string, so it
// can't close over anything here) with G = window.__G and the helpers in PRELUDE. It returns nothing; the spec
// then reads the page. `touch` is what FIX and GRAB should say on a touch screen ([word, lit]); null skips the check.
// `hint` is the floor hint over the player (WARN wording) on a keyboard and on a touch screen.
export const PRELUDE = `
  const seedS = n => __seed(n);
  const fresh = (o = {}) => {
    seedS(o.s || 1); G.setLogLv(1); G.setZoom(false); G.CAM.z = 1; // touch screens start zoomed in; the scenes show the whole floor unless they ask
    G.newRun(); G.startSprint(o.sprint || 1); G.play();
    const S = G.S;
    S.users = []; S.cbots = []; S.atk = []; S.tk = []; S.em = []; S.st = []; S.sp = []; S.temp = null;
    S.racks.forEach(a => { if (!a) return; a.hidden = false; a.fire = 0; a.down = false; a.covered = false; a.timer = a.maxT; });
    document.getElementById('toasts').innerHTML = '';
    seedS((o.s || 1) + 1000);
    return S;
  };
  const stand = (S, p) => { S.p.x = p.x; S.p.y = p.y; };
  const known = S => S.racks.findIndex(a => a && !a.hidden);
  const emptySlot = S => S.cloud.findIndex(c => !c);
  const tick = () => G.update(0.001);
`;

export const SCENES = [
  {name: '01-menu', build: `G.setLogLv(1); G.titleScreen();`, mode: 'title'},
  {name: '02-tutorials', build: `G.setLogLv(1); G.titleScreen(); document.querySelector('[data-act=tut]').click();`},
  {name: '02b-welcome', build: `G.setLogLv(1); G.newRun(); G.titleScreen(); document.querySelector('[data-act=start]').click();`, mode: 'title'},
  {name: '03-start', build: `const S = fresh(); stand(S, {x: 480, y: 280}); tick();`, mode: 'play', touch: {fix: ['FIX', false], grab: ['GRAB', false]}},
  {name: '04-fire', build: `const S = fresh(); const i = known(S); S.racks[i].fire = 40; stand(S, G.RACKS[i]); tick();`,
    mode: 'play', touch: {fix: ['DOUSE', true], grab: [null, false]}, hint: {key: 'Hold E: extinguish', touch: 'Hold DOUSE: extinguish'}},
  {name: '05-tickets', build: `const S = fresh(); S.tk = [{age: 0}, {age: 0}, {age: 0}, {age: 0}];
    G.toast('🎫 A fairly long message about the ticket queue that would sit right over the desk on a small screen');
    stand(S, G.DESK); tick();`, mode: 'play', touch: {fix: ['REPLY', true], grab: null}, toastsTop: true,
    hint: {key: 'Hold E: tickets', touch: 'Hold REPLY: tickets'}},
  {name: '06-deploy', build: `const S = fresh(); S.upgrades.pipeline = 0; const i = known(S), a = S.racks[i]; S.racks[i] = null; S.carry = a;
    stand(S, G.SLOTS[emptySlot(S)]); tick();`, mode: 'play', touch: {fix: null, grab: ['DEPLOY', true]},
    hint: {key: /^Space: migrate \d+%$/, touch: /^DEPLOY: migrate \d+%$/}},
  {name: '07-rollback', build: `const S = fresh(); const i = known(S), a = S.racks[i], j = emptySlot(S); S.racks[i] = null;
    const r = Math.random; Math.random = () => 0.999; G.migrate(a, j, true, 0); Math.random = r;
    stand(S, G.SLOTS[j]); tick();`, mode: 'play', touch: {fix: ['RETRY', true], grab: ['ROLLBACK', true]},
    hint: {key: /^Hold Space: roll back  ·  Hold E: retry \d+%$/, touch: /^Hold ROLLBACK: roll back  ·  Hold RETRY \d+%$/}},
  {name: '08-red-alert', build: `const S = fresh(); const a = S.racks.find(a => a && a.tier === 'gold') || S.racks[known(S)]; a.tier = 'gold'; a.down = true;
    stand(S, {x: 480, y: 280}); tick();`, mode: 'play', alert: true},
  {name: '09-pause', build: `fresh(); G.NAG.force = false; G.togglePause();`, mode: 'paused'},
  {name: '09b-premium-nag', build: `fresh(); G.NAG.force = true; G.togglePause(); G.NAG.force = false; document.querySelector('[data-act=premium]').click();`, mode: 'paused'},
  {name: '10-review', build: `const S = fresh(); S.time = 95; S.ss.human = 1; S.ss.acts = 1; const r = S.racks.find(a => a); S.ss.up = {fire: S.errMax * 0.34}; S.ss.upWho = {fire: {[r.name]: S.errMax * 0.34}}; S.ss.esc = 3; S.ss.why = {esc: 1.5, audit: 1}; S.ss.audits = 1; S.ss.sec = {audit: 4}; G.finishEngagement();`, mode: 'review'},
  {name: '11-debug', build: `const S = fresh(); S.racks[known(S)].fire = 30; S.tk = [{age: 0}, {age: 0}]; G.setLogLv(3);
    stand(S, {x: 480, y: 120}); for (let k = 0; k < 5; k++) G.update(0.05);`, mode: 'play'},
  {name: '12-end', build: `fresh(); G.showEnd('uptime');`, mode: 'end'},
  {name: '13-how-to-play', build: `G.setLogLv(1); G.titleScreen(); document.querySelector('[data-act=howto]').click();`},
  {name: '13b-hate-jar', build: `G.setLogLv(1); G.titleScreen(); document.querySelector('[data-act=author]').click(); document.querySelector('[data-act=hatejar]').click();`},
  {name: '13c-playtest-feedback', build: `G.setLogLv(1); G.titleScreen(); document.querySelector('[data-act=feedback]').click();`},
  {name: '15-pipeline-jam', build: `const S = fresh(); S.upgrades.pipeline = 2; const i = known(S), a = S.racks[i]; S.racks[i] = null;
    S.pipe = [{a, t: 0, dur: 6, lane: 0, brk: 0.4}]; G.tickPipeline(5); document.getElementById('toasts').innerHTML = '';
    stand(S, {x: 480, y: 240}); tick();`, mode: 'play', touch: {fix: ['UNJAM', true], grab: null},
    hint: {key: 'Hold E: repair pipeline', touch: 'Hold UNJAM: repair pipeline'}},
  // zoom mode: the camera up close on the player in the cloud, a burning rack and an escalation off screen to the left
  // (edge arrows), and the inbox and ticket queue pinned top and bottom centre. The next scene turns zoom off again
  {name: '15a-zoom', build: `const S = fresh(); const i = known(S); S.racks[i].fire = 50; S.tk = [{age: 0}, {age: 0}, {age: 0}];
    S.atk.push({x: 480, y: 470, a: null}); G.setZoom(true); stand(S, {x: 840, y: 280}); tick();
    for (let k = 0; k < 60; k++) { G.CAM.last = performance.now() - 100; G.camStep(); }`, mode: 'play'},
  // December's client (Kringle & Co.): elves in the hallway, lights on the walls, snow in the cloud. Forced on, so it
  // doesn't depend on the month the tests run in, then off again for the scenes after it
  {name: '15b-xmas', build: `G.setZoom(false); G.CAM.z = 1; G.XMAS.force = true; const S = fresh({sprint: 5}); G.XMAS.force = false;
    stand(S, {x: 480, y: 300}); tick();
    S.users = [{x: 430, y: 170, rank: 0, cd: 0}, {x: 520, y: 240, rank: 2, cd: 0}, {x: 450, y: 400, rank: 4, cd: 0}, {x: 540, y: 430, rank: 5, cd: 0}];`, mode: 'play'},
  {name: '16-day2-handover', build: `seedS(5); G.setLogLv(1); G.D2.start(); G.D2.act('d2go'); const S = G.S; S.users = [];
    document.getElementById('toasts').innerHTML = ''; stand(S, {x: 426, y: 60}); tick();`, mode: 'play', touch: {fix: ['WRITE', true], grab: ['COACH', false]},
    hint: {key: 'Hold E: patching runbook', touch: 'Hold WRITE: patching runbook'}},
  {name: '17-day2-coach', build: `seedS(5); G.setLogLv(1); G.D2.start(); G.D2.act('d2go'); const S = G.S; S.users = [];
    S.d2.prog.sk.patch.xp = 20; document.getElementById('toasts').innerHTML = ''; const a = S.racks.find(Boolean); stand(S, {x: G.RACKS[a.slot].x, y: G.RACKS[a.slot].y + 44}); tick(); tick();`,
    mode: 'play', touch: {fix: ['PATCH', true], grab: ['COACH', true]}},
  {name: '18-day2-night', build: `seedS(5); G.setLogLv(1); G.D2.start(); G.D2.act('d2go'); G.D2.act('d2shift'); const S = G.S;
    S.d2.call = {t: {kind: 'ticket', a: null}, left: 6, ring: 1}; S.d2.temp.phone = true; document.getElementById('toasts').innerHTML = ''; tick();`,
    mode: 'play', touch: {fix: ['PICK UP', true], grab: ['PICK UP', true]}},
  {name: '19-day2-review', build: `seedS(5); G.setLogLv(1); G.D2.simulate({prog: {shift: 0}});`, mode: 'end'},
  {name: '14-hands-on', build: `G.setLogLv(1); G.titleScreen(); document.querySelector('[data-act=tut]').click(); document.querySelector('[data-act=handson]').click();`},
  // last, since it stays open over whatever comes next
  {name: '20-gitamp', build: `fresh(); G.togglePause(); G.devRun('gitamp'); G.GA.act('next');`, mode: 'paused'},
  {name: '21-packetdrop', build: `G.GA.act('vis'); for (let k = 1; k <= 40; k++) G.GA.vis.frame(performance.now() + k * 16);`, mode: 'paused'},
  {name: '23-status', build: `G.GA.close(); const S = fresh(); const a = S.racks[known(S)]; a.down = true; G.devRun('curl status'); G.SP.track(); S.time += 50; G.SP.track(); G.SP.render();`, mode: 'play'},
  {name: '24-wiresnark', build: `G.SP.close(); const S = fresh(); S.racks[known(S)].down = true; G.devRun('wiresnark'); G.WS.tick(); for (let k = 0; k < 30; k++) { S.time += 0.1; G.WS.tick(); }`, mode: 'play'},
  {name: '25-grifana', build: `G.WS.close(); const S = fresh(); S.racks[known(S)].fire = 30; G.devRun('grafana'); for (let k = 0; k < 40; k++) { S.time += 1; S.energy = 50 + 30 * Math.sin(k / 6); G.GF.tick(); } G.GF.paint();`, mode: 'play'},
  {name: '27-racksurfers', build: `G.GF.close(); fresh(); G.devRun('racksurfers'); G.RS.reset(7); for (let k = 0; k < 60 * 8; k++) G.RS.step(1 / 60, true); G.RS.paint();`, mode: 'play'},
  {name: '26-certificate', build: `G.RS.close(); G.setLogLv(1); G.newRun(); G.tutDone(); const n = document.getElementById('certname'); n.value = 'Ada Lovelace'; n.dispatchEvent(new Event('input', {bubbles: true}));`, mode: 'title'},
  {name: '22-terminal', build: `G.GA.close(); const S = fresh(); G.devShow(); G.devLog('$ whoami'); G.devRun('whoami');`, mode: 'play'},
];

/** Build a scene in the page, render one frame, and return what the checks need. */
export async function buildScene(page, scene) {
  return page.evaluate(`(() => { const G = window.__G; ${PRELUDE}
    ${scene.build}
    G.hud(); G.draw();
    const ov = document.getElementById('overlay'), b = id => { const e = document.getElementById(id), r = e.getBoundingClientRect();
      return {text: e.textContent, ready: e.classList.contains('ready'), off: e.classList.contains('off'),
        visible: r.width > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(document.getElementById('touch')).display !== 'none' && !document.getElementById('touch').hidden,
        box: [r.x, r.y, r.width, r.height].map(Math.round)}; };
    const keyText = [G.S && G.S.prompt || '', ...[...document.querySelectorAll('#toasts .toast')].map(t => t.textContent), ov.hidden ? '' : ov.innerHTML].join(' | ');
    return {mode: G.mode, prompt: G.S && G.S.prompt, keyText, fix: b('t-fix'), grab: b('t-grab'), toastsTop: document.getElementById('toasts').classList.contains('top'),
      alert: document.querySelector('.stage').classList.contains('alert'),
      overlayOpen: !ov.hidden, overlayScroll: ov.hidden ? 0 : ov.scrollTop + (ov.firstElementChild ? ov.firstElementChild.scrollTop : 0),
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth, innerH: innerHeight,
      card: ov.hidden || !ov.firstElementChild ? null : (r => ({top: r.top, bottom: innerHeight - r.bottom, left: r.left, right: innerWidth - r.right}))(ov.firstElementChild.getBoundingClientRect()),
      wins: ['devterm', 'gitamp', 'packetdrop', 'statuspage', 'wiresnark', 'grifana', 'racksurfers', 'nag'].map(id => document.getElementById(id)).filter(e => e && !e.hidden && !(document.fullscreenElement === e))
        .map(e => { const r = e.getBoundingClientRect(); return {id: e.id, left: r.left, right: innerWidth - r.right, top: r.top, bottom: innerHeight - r.bottom}; })};
  })()`);
}
