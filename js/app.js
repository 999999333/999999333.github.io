/* Propojení UI, schématu, 2D a 3D desky a simulátoru. Simulace běží pořád – napájení se jen zapíná/vypíná. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('stykace.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('stykace.' + k, JSON.stringify(v)); } catch (e) { } }
};
const fmt = (v, n) => v.toFixed(n === undefined ? 1 : n).replace('.', ',');
const WCOL = PARTS.WCOL;
const COLS = [['grey', 'šedá'], ['blue', 'modrá (N)'], ['brown', 'hnědá'], ['black', 'černá'], ['red', 'červená'], ['gy', 'zelenožlutá (PE)']];

/* ---------- volná stavba: výchozí sestava ---------- */
const FREE0 = {
  devs: { XS: { t: 'xs' }, FU1: { t: 'mcb1', role: 'Jistič 1f' }, SB1: { t: 'pb', nc: true, col: 'red', role: 'Stop' }, SB2: { t: 'pb', col: 'green', role: 'Start' }, KM1: { t: 'km', aux: [['53', '54', 'no'], ['61', '62', 'nc']], role: 'Stykač' }, H1: { t: 'lamp', col: '#22b35b', role: 'Zelená' } },
  layout: { XS: { x: -27.4, y: 9 }, FU1: { x: -22.6, y: 9 }, H1: { x: 5.6, y: 9 }, SB1: { x: -28.2, y: -8 }, SB2: { x: -26.3, y: -8 }, KM1: { x: -20.5, y: -8 } },
  wires: []
};
const FREE = store.get('free', null) || JSON.parse(JSON.stringify(FREE0));
const TASKS = window.TASKS.concat([freeTask(FREE.devs, FREE.layout), window.TUT]);
TASKS.forEach(t => { if (!t.free) t.layout0 = JSON.parse(JSON.stringify(t.layout)); });

const S = { ti: -1, power: store.get('power', false), sig: store.get('sig', true), tool: 'wire', col: 'grey', speed: 1, hist: [], b3: null, b2: null, sch: null, eng: null, errs: [], cam: 'ortho', sel: null };
/* okna: n = počet (1–3), v = pořadí pohledů ve slotech, a/b = poměry dělicích lišt */
const WIN0 = { n: 2, v: ['sch', '3d', '2d'], a: 0.42, b: 0.5 };
S.win = Object.assign({}, WIN0, store.get('win', {})); if (!['sch', '2d', '3d'].every(x => S.win.v.includes(x))) S.win.v = WIN0.v.slice();
S.side = store.get('side', true);
const shown = v => S.win.v.slice(0, S.win.n).includes(v);
const boardShown = () => shown('2d') || shown('3d');
const task = () => TASKS[S.ti];
const isFree = () => !!task().free;
let user = [];
const status = (t, sticky) => { const p = $('#pill'); p.textContent = t || ''; p.hidden = !t; p.classList.toggle('go', !!sticky); clearTimeout(status.tm); if (t && !sticky) status.tm = setTimeout(() => { p.hidden = true; }, 3500); };
const clickOn = (sel, fn) => $(sel).addEventListener('click', e => { const b = e.target.closest('button'); if (b) fn(b); });
const boards = () => [S.b2, S.b3].filter(Boolean);

/* ---------- ovládací prvky ---------- */
$('#tasks').innerHTML = TASKS.map((t, i) => t.tut ? '' : `<button data-i="${i}">${t.name}</button>`).join('');
clickOn('#tasks', b => { location.hash = TASKS[+b.dataset.i].id; });
clickOn('#wins', b => { S.win.n = +b.dataset.n; applyWins(); });
$$('.vhead select').forEach(sel => sel.onchange = () => {
  const pane = sel.closest('.pane'), cur = { pS: 'sch', p2: '2d', p3: '3d' }[pane.id], want = sel.value, v = S.win.v, i = v.indexOf(cur), j = v.indexOf(want);
  v[i] = want; v[j] = cur; applyWins();
});
$('#side').onclick = () => { S.side = !S.side; store.set('side', S.side); applyWins(); };
$('#back3').onclick = () => { if (S.b3) { S.cam = S.camPrev || 'ortho'; S.b3.setCam(S.cam); syncUI(); } };
/* tažení dělicích lišt */
$$('.gut').forEach(g => g.addEventListener('pointerdown', ev => {
  ev.preventDefault(); g.setPointerCapture(ev.pointerId); g.classList.add('drag');
  const r = $('#stage').getBoundingClientRect(), vert = g.classList.contains('gv');
  const mv = e => { if (vert) S.win.a = Math.min(0.85, Math.max(0.15, (e.clientX - r.left) / r.width)); else S.win.b = Math.min(0.85, Math.max(0.15, (e.clientY - r.top) / r.height)); applyWins(true); };
  const up = () => { g.classList.remove('drag'); g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); store.set('win', S.win); };
  g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
}));
clickOn('#tool', b => { S.tool = b.dataset.t; boards().forEach(x => { x.tool = S.tool; x.cancel(); }); syncUI(); status(S.tool === 'erase' ? 'Guma: klikněte na vodič' + (isFree() ? ' nebo přístroj' : '') + ', který chcete smazat.' : ''); });
$('#cols').innerHTML = COLS.map(([k, n]) => `<button data-c="${k}" title="${n}" aria-label="Barva vodiče: ${n}" style="background:${k === 'gy' ? 'repeating-linear-gradient(45deg,#3a9a3a 0 5px,#e8d21e 5px 10px)' : WCOL[k]}"></button>`).join('');
clickOn('#cols', b => { S.col = b.dataset.c; boards().forEach(x => x.col = S.col); if (S.tool !== 'wire') { S.tool = 'wire'; boards().forEach(x => x.tool = 'wire'); } syncUI(); });
$('#pwr').onclick = () => { S.power = !S.power; store.set('power', S.power); applyVis(); };
$('#sgn').onclick = () => { S.sig = !S.sig; store.set('sig', S.sig); applyVis(); };
$('#undo').onclick = () => { if (S.hist.length) { user = S.hist.pop(); wiresChanged(); status('Vráceno.'); } else status('Není co vracet.'); };
$('#clear').onclick = () => { if (user.length) { S.hist.push(user); user = []; wiresChanged(); status('Vodiče smazány – tlačítko Zpět je vrátí.'); } };
$('#sol').onclick = () => {
  S.hist.push(user);
  user = task().refWires.filter(w => (S.power || !w.pw) && (S.sig || !w.sg)).map(w => ({ a: w.a, b: w.b, col: w.col }));
  wiresChanged(); status('Vloženo vzorové zapojení (tlačítko Zpět ho odebere).');
};
$('#test').onclick = runTest;
$$('.lrs').forEach(b => b.onclick = () => { const t = task(); store.set('lay.' + t.id, {}); Object.keys(t.layout0).forEach(k => { t.layout[k] = Object.assign({}, t.layout0[k]); }); if (S.b2) S.b2.load(t); if (S.b3) Object.keys(t.devs).forEach(k => S.b3.sync(k)); loadEngineWires(); status('Přístroje vráceny na výchozí místa.'); });
addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { closeMenu(); if (S.selDev && S.b2) S.b2.selectDev(null); }
  if ((ev.key === 'Delete' || ev.key === 'Backspace') && S.selDev && !S.sel && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) {
    ev.preventDefault();
    if (!isFree()) { status('V úloze jsou přístroje dané zadáním – odebrat je lze jen ve Volné stavbě.'); return; }
    const id = S.selDev; S.selDev = null; removeDev(id); return;
  }
  if ((ev.key === 'Delete' || ev.key === 'Backspace') && S.sel && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) {
    ev.preventDefault();
    const w = S.sel, ui = user.findIndex(u => (u.a === w.a && u.b === w.b) || (u.a === w.b && u.b === w.a));
    if (ui < 0) { status('Tento vodič patří ke skryté silové části – smazat ho nelze.'); return; }
    removeUser(ui);
  }
});
$('#sup').onclick = () => S.eng.setSupply(!S.eng.supply);
$('#rst').onclick = () => S.eng.resetOL();
$('#load').onchange = e => { S.eng.opt.load = e.target.checked; };
clickOn('#spd', b => { S.speed = +b.dataset.s; syncUI(); });
$('#xray').onchange = e => S.b3 && S.b3.setXray(e.target.checked);
clickOn('#cam', b => { if (S.b3) { S.b3.setCam(b.dataset.c); S.cam = b.dataset.c; syncUI(); } });
$('#alarmB').onclick = () => { const f = S.eng.fault; if (!f) return; if (f.dev === 'XS') S.eng.setSupply(true); else S.eng.setMcb(f.dev, true); };

function applyWins(quick) {
  const W = S.win, st = $('#stage'), ids = { sch: 'pS', '2d': 'p2', '3d': 'p3' }, A = W.a, B = W.b;
  const area = ['s0', 's1', 's2'];
  ['sch', '2d', '3d'].forEach(v => { const el = $('#' + ids[v]), i = W.v.indexOf(v); el.hidden = i >= W.n; el.style.gridArea = area[i]; });
  $('.gv').hidden = W.n < 2; $('.gh').hidden = W.n < 3;
  if (W.n === 1) { st.style.gridTemplate = '"s0" minmax(0,1fr) / minmax(0,1fr)'; }
  else if (W.n === 2) st.style.gridTemplate = `"s0 g s1" minmax(0,1fr) / minmax(0,${A}fr) 6px minmax(0,${1 - A}fr)`;
  else st.style.gridTemplate = `"s0 g s2" minmax(0,${B}fr) "h g s2" 6px "s1 g s2" minmax(0,${1 - B}fr) / minmax(0,${A}fr) 6px minmax(0,${1 - A}fr)`;
  $('.app').classList.toggle('noside', !S.side);
  if (quick) return;
  store.set('win', W);
  if (shown('3d')) ensure3D();
  if (S.eng) loadEngineWires();
  requestAnimationFrame(() => S.b3 && S.b3.resize());
  syncUI();
}
/* kompatibilita: staré názvy rozložení */
function setLay(l) { const m = { sch: [1, 'sch'], s2: [2, 'sch', '2d'], s3: [2, 'sch', '3d'], '2d': [1, '2d'], '3d': [1, '3d'] }[l]; if (!m) return; const v = m.slice(1); ['sch', '2d', '3d'].forEach(x => { if (!v.includes(x)) v.push(x); }); S.win.n = m[0]; S.win.v = v; applyWins(); }
function syncUI() {
  const P = (sel, f) => $$(sel).forEach(b => b.setAttribute('aria-pressed', f(b)));
  P('#tasks button', b => +b.dataset.i === S.ti);
  P('#wins button', b => +b.dataset.n === S.win.n);
  $$('.vhead select').forEach(sel => { sel.value = { pS: 'sch', p2: '2d', p3: '3d' }[sel.closest('.pane').id]; sel.options[0].textContent = isFree() ? 'Přístroje' : 'Schéma'; });
  $('#side').setAttribute('aria-pressed', S.side); $('#side').textContent = S.side ? 'Skrýt panel ⟩' : '⟨ Panel';
  $('#back3').hidden = S.cam !== 'mech';
  P('#tool button', b => b.dataset.t === S.tool);
  P('#cols button', b => b.dataset.c === S.col);
  P('#spd button', b => +b.dataset.s === S.speed);
  P('#cam button', b => b.dataset.c === S.cam);
  $('#pwr').setAttribute('aria-pressed', S.power); $('#sgn').setAttribute('aria-pressed', S.sig);
  const f = isFree();
  $('#pwr').hidden = $('#sgn').hidden = $('#sol').hidden = $('#test').hidden = $('#resW').hidden = f;
}

/* ---------- úloha ---------- */
function loadTask(i) {
  S.ti = i; const t = task();
  if (t.free) { user = FREE.wires.slice(); }
  else if (t.tut) { user = t.pre.map(w => Object.assign({}, w)); Object.keys(t.layout0).forEach(k => { t.layout[k] = Object.assign({}, t.layout0[k]); }); }
  else {
    user = store.get('w.' + t.id, []);
    const ov = store.get('lay.' + t.id, {});
    Object.keys(t.layout0).forEach(k => { t.layout[k] = Object.assign({}, ov[k] || t.layout0[k]); });
  }
  S.ncol = store.get('nc.' + t.id, {});
  S.eng = new Eng.Engine(t);
  if (t.tut) S.eng.d.FU1.on = false;
  user = user.filter(w => S.eng.tix[w.a] !== undefined && S.eng.tix[w.b] !== undefined);
  S.hist = []; S.sel = null; S.errs = [];
  $('#tname').textContent = t.name;
  $('#praxe').innerHTML = (t.free ? '<b>Jak na to</b>' : '<b>V praxi</b>') + t.praxe;
  $('#howH').textContent = t.free ? 'Tipy' : 'Jak to funguje';
  $('#steps').innerHTML = t.steps.map(([a, b]) => `<li><div><b>${a}</b>${b}</div></li>`).join('');
  $('#res').innerHTML = '<div class="mut">Zapojte vodiče podle schématu (ve 2D nebo 3D) a klikněte na Zkontrolovat zapojení.</div>';
  $('#load').checked = false;
  $$('.motsec').forEach(e => e.hidden = !!t.tut); $('#olrow').hidden = !!t.tut;
  buildPanel();
  buildLeft();
  if (S.b2) S.b2.load(t);
  if (S.b3) { S.b3.load(t); renderMechChips(); }
  boards().forEach(b => b.setVis(t.free || S.power, t.free || S.sig));
  loadEngineWires(); syncUI();
  if (!t.free && !user.length) status('Zapojte obvod podle schématu: táhněte ze svorky na svorku. Hotové zapojení ukáže tlačítko „Ukázat řešení“.');
}
function buildPanel() {
  const t = task(), ids = k => Object.keys(t.devs).filter(id => t.devs[id].t === k);
  $('#pbs').innerHTML = ids('pb').map(k => `<button class="pb ${t.devs[k].col}" data-pb="${k}"><i>${t.devs[k].nc ? 'O' : 'I'}</i><b>${k}</b><small>${t.devs[k].role}</small></button>`).join('') || '<span class="mut">Žádná tlačítka.</span>';
  $$('#pbs .pb').forEach(b => {
    const k = b.dataset.pb, up = () => press(k, false);
    b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { } press(k, true); };
    b.onpointerup = up; b.onpointercancel = up; b.onlostpointercapture = up;
    b.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(k, true); } };
    b.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') press(k, false); };
    b.onpointerenter = () => hoverAll({ dev: k }, 'panel'); b.onpointerleave = () => hoverAll(null, 'panel');
  });
  $('#lamps').innerHTML = ids('lamp').map(k => `<span class="lp" data-lp="${k}"><i></i>${k} ${t.devs[k].role}</span>`).join('');
  $('#mcbs').innerHTML = ids('mcb1').concat(ids('mcb3')).map(k => `<button class="sw" data-mcb="${k}"><span class="k"></span>${k}</button>`).join('');
  $$('[data-mcb]').forEach(b => b.onclick = () => S.eng.setMcb(b.dataset.mcb, !S.eng.d[b.dataset.mcb].on));
  $('#olrow').hidden = !t.devs.FA1; $('#load').parentNode.hidden = !t.devs.XM;
}
function buildLeft() {
  const t = task();
  if (t.free) {
    S.sch = null;
    $('#pSi').innerHTML = `<div class="pal"><h3>Přístroje</h3><p>Klikněte pro přidání na první volné místo, nebo přetáhněte na lištu ve 2D. Přístroje na desce posunete tažením (2D i 3D), Gumou je odeberete. <button class="btn" id="freeReset" style="display:inline-block;min-height:30px;padding:2px 10px;margin-left:6px">Začít znovu</button></p>` +
      PARTS.CATALOG.map(c => `<button draggable="true" data-cat="${c.k}"><i style="background:${c.spec.t === 'km' ? '#2b2e31' : c.spec.t === 'ol' ? '#4b2c27' : c.spec.t === 'lamp' ? c.spec.col : c.spec.t === 'pb' ? (c.spec.col === 'red' ? '#d9262a' : '#2db34a') : c.spec.t === 'xm' ? '#3d6e88' : '#f1f1ef'};border:1px solid #0003"></i><b>${c.name}</b><small>${c.sub}</small></button>`).join('') + '</div>';
    $$('[data-cat]').forEach(b => { b.onclick = () => addDev(b.dataset.cat); b.ondragstart = e => e.dataTransfer.setData('text/plain', b.dataset.cat); });
    const kms = Object.keys(FREE.devs).filter(k => FREE.devs[k].t === 'km');
    if (kms.length) {
      $('.pal').insertAdjacentHTML('beforeend', '<h3 style="margin-top:10px">Pomocný blok LADN na stykačích</h3><p>Přední blok přidá kontakty 53-54 (NO) a 61-62 (NC).</p>' +
        kms.map(k => `<button class="sw" data-aux="${k}" aria-pressed="${!!(FREE.devs[k].aux || []).length}" style="cursor:pointer;grid-template-columns:auto 1fr;min-height:44px"><span class="k"></span>${k} s pomocným blokem</button>`).join(''));
      $$('[data-aux]').forEach(b => b.onclick = () => {
        const k = b.dataset.aux, d = FREE.devs[k], on = !(d.aux || []).length;
        if (on) d.aux = [['53', '54', 'no'], ['61', '62', 'nc']];
        else { delete d.aux; const gone = t => /^KM\d+:(53|54|61|62)$/.test(t) && t.split(':')[0] === k; user = user.filter(w => !gone(w.a) && !gone(w.b)); FREE.wires = user; S.hist = []; }
        d.role = on ? 'Stykač + LADN' : 'Stykač';
        saveFree(); rebuildFree(); status(k + (on ? ': pomocný blok nasazen.' : ': pomocný blok sejmut (i s jeho vodiči).'));
      });
    }
    $('#freeReset').onclick = () => { Object.keys(FREE.devs).forEach(k => delete FREE.devs[k]); Object.keys(FREE.layout).forEach(k => delete FREE.layout[k]); const z = JSON.parse(JSON.stringify(FREE0)); Object.assign(FREE.devs, z.devs); Object.assign(FREE.layout, z.layout); FREE.wires = []; saveFree(); loadTask(S.ti); status('Volná stavba začíná znovu.'); };
    return;
  }
  S.sch = Schema.build(t, $('#pSi'), { power: S.power, sig: S.sig }, { press: (k, v) => press(k, v), hover: h => hoverAll(h, 'sch'), colorMenu });
  S.sch.errors(new Set(S.errs)); schColors();
}
function press(k, v) { S.eng.press(k, v); $$(`[data-pb="${k}"]`).forEach(b => b.classList.toggle('dn', v)); }
function applyVis() { buildLeft(); boards().forEach(b => b.setVis(S.power, S.sig)); loadEngineWires(); setErrors([]); renderMechChips(); syncUI(); }
const visT = k => isFree() || ((S.power || !Eng.isPower(task(), k)) && (S.sig || !Eng.isSignal(task(), k)));
function loadEngineWires() {
  const t = task(), act = [];
  S.uidx = [];
  user.forEach((w, i) => { if (visT(w.a) && visT(w.b)) { act.push(colored(w)); S.uidx.push(i); } });
  S.act = act;
  /* bez desky (jen schéma) simuluje schéma vždy jako správně zapojené */
  if (!t.free && !boardShown()) S.eng.setWires(t.refWires, []);
  else S.eng.setWires(act, t.free || S.power ? [] : t.refWires.filter(w => w.pw).map(colored));
  $$('.lrs').forEach(b => b.hidden = t.free || !Object.keys(store.get('lay.' + t.id, {})).length);
}
function wiresChanged() {
  if (isFree()) { FREE.wires = user; saveFree(); } else store.set('w.' + task().id, user);
  loadEngineWires(); setErrors([]);
  if (!isFree()) $('#res').innerHTML = `<div class="mut">Vodičů: ${S.act.length}. Až budete hotovi, klikněte na Zkontrolovat zapojení.</div>`;
}
function saveFree() { store.set('free', FREE); }

/* ---------- barevné značení spojů (pravé tlačítko ve schématu nebo na vodiči) ---------- */
const netKey = n => n.slice().sort().join(',');
const refNet = (a, b) => task().refNets.find(n => n.includes(a) && (b === undefined || n.includes(b)));
function colored(w) { const n = refNet(w.a, w.b), c = n && S.ncol[netKey(n)]; return c ? Object.assign({}, w, { col: c, col0: w.col }) : w; }
function schColors() { if (S.sch) S.sch.colors(task().refNets.filter(n => S.ncol[netKey(n)]).map(n => ({ terms: n, col: S.ncol[netKey(n)] }))); }
function wireNet(a) {
  const adj = {}; S.eng.all.forEach(w => { (adj[w.a] = adj[w.a] || []).push(w.b); (adj[w.b] = adj[w.b] || []).push(w.a); });
  const seen = new Set([a]), st = [a]; while (st.length) (adj[st.pop()] || []).forEach(v => { if (!seen.has(v)) { seen.add(v); st.push(v); } });
  return [...seen];
}
function colorMenu(ev, terms) {
  closeMenu();
  const ref = terms.length && terms.every(t => refNet(t)) ? refNet(terms[0], terms[1]) : null;
  const key = ref ? netKey(ref) : null, own = !ref ? wireNet(terms[0]) : null;
  const m = document.createElement('div'); m.className = 'cmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = `<b>Barva ${ref ? 'spoje' : 'propojených vodičů'}${ref ? ' (' + ref.slice(0, 3).join(', ') + (ref.length > 3 ? '…' : '') + ')' : ''}</b>` +
    PARTS.NETCOLS.map(([k, n]) => `<button data-nc="${k}" title="${n}" aria-label="${n}" style="background:${WCOL[k]}"></button>`).join('') +
    `<button class="x" data-nc="">${ref ? 'Zrušit barvu spoje' : 'Zavřít'}</button>`;
  document.body.appendChild(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(ev.clientX, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(ev.clientY, innerHeight - r.height - 8) + 'px';
  m.querySelector('button').focus();
  m.onclick = e => {
    const b = e.target.closest('[data-nc]'); if (!b) return; const c = b.dataset.nc;
    if (ref) { if (c) S.ncol[key] = c; else delete S.ncol[key]; store.set('nc.' + task().id, S.ncol); schColors(); loadEngineWires(); status(c ? 'Spoj obarven – stejnou barvu dostanou i jeho vodiče ve 2D a 3D.' : 'Barva spoje zrušena.'); }
    else if (c) { const set = new Set(own); S.hist.push(user); user = user.map(w => set.has(w.a) && set.has(w.b) ? Object.assign({}, w, { col: c }) : w); wiresChanged(); status('Propojené vodiče přebarveny.'); }
    closeMenu();
  };
  setTimeout(() => addEventListener('pointerdown', closeMenu.out = e => { if (!m.contains(e.target)) closeMenu(); }, true));
  S.menu = m;
}
function closeMenu() { if (S.menu) { S.menu.remove(); S.menu = null; removeEventListener('pointerdown', closeMenu.out, true); } }

/* ---------- volná stavba: přístroje ---------- */
const span = (id, x) => { const g = PARTS.geom(task().devs[id]); return [x - g.w / 2, x + g.w / 2]; };
function fits(id, x, y, skip) {
  const g = PARTS.geom(task().devs[id]), a = x - g.w / 2 - 0.15, b = x + g.w / 2 + 0.15;
  if (a < PARTS.PLATE[0] + 3.2 || b > PARTS.PLATE[1] - 2.8) return false;
  return Object.entries(task().layout).every(([k, L]) => { if (k === id || k === skip || Math.abs(L.y - y) > 2) return true; const [p, q] = span(k, L.x); return b <= p || a >= q; });
}
function place(id, rail, x0) {
  const ys = rail === undefined ? PARTS.RAILS : [rail].concat(PARTS.RAILS.filter(r => r !== rail));
  for (const ry of ys) {
    const y = ry + (task().devs[id].t === 'ol' ? 0.4 : 0);
    if (x0 !== undefined) for (let d = 0; d < 40; d += 0.2) for (const s of [1, -1]) { const x = Math.round((x0 + s * d) * 10) / 10; if (fits(id, x, y)) return { x, y }; }
    for (let x = PARTS.PLATE[0] + 5; x < PARTS.PLATE[1] - 4; x += 0.2) { const xx = Math.round(x * 10) / 10; if (fits(id, xx, y)) return { x: xx, y }; }
  }
  return null;
}
function addDev(k, x, y) {
  const c = PARTS.CATALOG.find(c => c.k === k); if (!c) return;
  const devs = FREE.devs;
  if (c.one && Object.values(devs).some(d => d.t === c.spec.t)) { status('Tento přístroj může být na desce jen jednou.'); return; }
  let id = c.pre === 'XM' ? 'XM' : null;
  for (let n = 1; !id; n++) if (!devs[c.pre + n]) id = c.pre + n;
  devs[id] = JSON.parse(JSON.stringify(c.spec));
  const rail = y === undefined ? c.rail : PARTS.RAILS.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a);
  const p = place(id, rail, x);
  if (!p) { delete devs[id]; status('Na lištách už není místo – nejdřív něco odeberte nebo posuňte.'); return; }
  FREE.layout[id] = p; saveFree(); rebuildFree(); status(id + ' přidán – ' + c.name + '.');
}
function removeDev(id) {
  if (id === 'XS') return;
  delete FREE.devs[id]; delete FREE.layout[id];
  user = user.filter(w => w.a.split(':')[0] !== id && w.b.split(':')[0] !== id); FREE.wires = user; S.hist = [];
  saveFree(); rebuildFree(); status(id + ' odebrán i s vodiči.');
}
function moveDev(id, x, y) {
  if (!fits(id, x, y)) { status('Tam se ' + id + ' nevejde – překrývá jiný přístroj.'); }
  else if (isFree()) { FREE.layout[id] = { x, y }; saveFree(); }
  else { task().layout[id] = { x, y }; const ov = store.get('lay.' + task().id, {}); ov[id] = { x, y }; store.set('lay.' + task().id, ov); loadEngineWires(); status(id + ' přesunut. Vodiče se přetrasují; „Výchozí rozmístění“ vrátí původní stav.'); }
  if (S.b2) S.b2.load(task()); if (S.b3) S.b3.sync(id);
}
function rebuildFree() {
  const sup = S.eng.supply;
  S.eng = new Eng.Engine(task()); S.eng.setSupply(sup); S.eng.log.length = 0;
  buildPanel(); buildLeft(); if (S.b2) S.b2.load(task()); if (S.b3) { S.b3.load(task()); renderMechChips(); }
  loadEngineWires();
}

function removeUser(ui) { S.hist.push(user); const w = user[ui]; user = user.filter((_, j) => j !== ui); S.sel = null; boards().forEach(b => b.sel = null); wiresChanged(); hoverAll(null, ''); status('Vodič ' + w.a + ' ↔ ' + w.b + ' smazán (Zpět ho vrátí).'); }

/* ---------- zapojování a zvýraznění ---------- */
/* vodič → celá vodivě spojená síť (všechny vodiče mezi stejnými uzly); prvek schématu → jen jeho svorky a vodiče přímo na nich */
function hoverAll(h, from) {
  let show = h || (S.sel ? { terms: [S.sel.a, S.sel.b], wire: true } : null);
  if (show && show.wire) show = { net: wireNet(show.terms[0]), wire: true };
  if (from !== 'sch' && S.sch) S.sch.mark(show);
  if (S.b2 && (from !== '2d' || (show && show.wire))) S.b2.highlight(show);
  if (S.b3 && (from !== '3d' || (show && show.wire))) S.b3.highlight(show);
  $$('.pb.hl,.lp.hl').forEach(n => n.classList.remove('hl'));
  if (show && show.dev) $$(`[data-pb="${show.dev}"],[data-lp="${show.dev}"]`).forEach(n => n.classList.add('hl'));
}
const mkCb = from => ({
  press: (k, v) => press(k, v),
  mcb: k => S.eng.setMcb(k, !S.eng.d[k].on),
  reset: () => S.eng.resetOL(),
  hover: h => hoverAll(h, from),
  status,
  selectDev: id => {
    S.selDev = id; if (id) { S.sel = null; if (S.b2) S.b2.sel = null; if (S.b3) S.b3.sel = null; }
    if (id) status(id + ' vybrán' + (isFree() && id !== 'XS' ? ' – Delete ho odebere i s vodiči, Esc výběr zruší.' : ' – tažením ho přesunete.'));
  },
  select: w => { S.sel = w; if (w && S.selDev) { S.selDev = null; if (S.b2) S.b2.selectDev(null, true); } boards().forEach(b => { if (b !== (from === '2d' ? S.b2 : S.b3)) b.sel = null; }); hoverAll(null, ''); if (w) status('Vodič ' + w.a + ' ↔ ' + w.b + ' – zvýrazněn ve všech pohledech (klik mimo zruší).'); },
  add(a, b) {
    if (user.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) { status('Tento vodič už existuje.'); return; }
    const extra = isFree() || S.power ? [] : task().refWires.filter(w => w.pw);
    const n = k => S.act.filter(w => w.a === k || w.b === k).length + extra.filter(w => w.a === k || w.b === k).length;
    if (n(a) >= 2 || n(b) >= 2) { status('Pod jednu svorku patří nejvýš dva vodiče – pokračujte ze svorky na druhém konci.'); return; }
    S.hist.push(user); user = user.concat([{ a, b, col: S.col }]); wiresChanged();
    boards().forEach(x => x.flash && x.flash(a, b));
    status('Vodič ' + a + ' ↔ ' + b + ' přidán.');
  },
  remove(i) { const ui = S.uidx[i]; if (ui !== undefined) removeUser(ui); },
  fits: (id, x, y) => fits(id, x, y),
  reroute(i, pts) {
    const ui = S.uidx[i]; if (ui === undefined) return;
    S.hist.push(user);
    user = user.map((w, j) => { if (j !== ui) return w; const c = Object.assign({}, w); if (pts) c.r = pts; else delete c.r; return c; });
    wiresChanged(); status(pts ? 'Trasa vodiče upravena (dvojklik na vodič vrátí automatickou trasu).' : 'Vodič vrácen na automatickou trasu.');
  },
  colorMenu,
  addDev, removeDev, moveDev,
  mech: id => { if (S.cam !== 'mech') S.camPrev = S.cam; if (S.b3 && S.b3.mech(id)) { S.cam = 'mech'; syncUI(); status('Pohled dovnitř ' + id + '. Zpět: Zepředu / Volně otáčet.'); } }
});
function setErrors(list) { S.errs = list; boards().forEach(b => b.setErrors(list)); if (S.sch) S.sch.errors(new Set(list)); }
/* rada „vyzkoušejte“ – o napájení jen tehdy, když je opravdu vypnuté */
const tryHint = () => { const pb = Object.values(task().devs).some(d => d.t === 'pb'); return !S.eng.supply ? ' Zapněte napájení (přepínač Napájení vpravo nahoře) a vyzkoušejte to' + (pb ? ' tlačítky.' : '.') : pb ? ' Vyzkoušejte to tlačítky.' : ''; };
function runTest() {
  const t = task(), c = Eng.checkOriented(t, S.act, S.power, S.sig), fn = Eng.funcTest(t, S.act, S.power ? [] : t.refWires.filter(w => w.pw), S.sig);
  const nm = g => g.join(', '), items = [];
  c.missing.forEach(gl => items.push({ txt: 'Chybí spojení: ' + gl.map(nm).join('  ↔  '), terms: gl.flat() }));
  c.wrong.forEach(gl => items.push({ txt: 'Navíc spojeno: ' + gl.map(nm).join('  ✕  '), terms: gl.flat() }));
  const scope = [!S.power && 'bez silové části', !S.sig && 'bez signalizace'].filter(Boolean).join(', ');
  c.swapped.forEach(e => items.push({ txt: e.dev + ' ' + e.ta + '–' + e.tb + ': zapojeno obráceně (přívod na ' + e.tb + ', vývod na ' + e.ta + ')', terms: [e.a, e.b] }));
  let h = c.ok && c.swapped.length
    ? `<div class="warn"><b>Funguje správně, ale není přesně podle schématu.</b> ${c.swapped.length === 1 ? 'Jeden prvek je zapojený' : c.swapped.length + ' prvky jsou zapojené'} obráceně – prohozený vstup a výstup${fn ? ' (funkční zkouška prošla)' : ''}. Elektricky je to v pořádku, kontakt nebo tlačítko vede oběma směry. V praxi se ale drží orientace podle výkresu: přívod na lichou svorku (13, 21, 95, A1…), vývod na sudou. Zapojení pak odpovídá dokumentaci a závady se hledají rychleji.</div>`
    : c.ok
    ? `<div class="ok">Výborně – zapojení odpovídá schématu${scope ? ' (' + scope + ')' : ''}${fn ? ' a funkční zkouška prošla' : ''}.${tryHint()}</div>`
    : `<div class="bad"><b>Zapojení zatím nesouhlasí</b> – ${c.missing.length}× chybí spojení, ${c.wrong.length}× je spojeno něco navíc.${fn ? ' Obvod se ale chová stejně jako vzor.' : ''} Problémové svorky jsou červeně; najetím na řádek se ukážou.</div>`;
  h += items.slice(0, 30).map((it, i) => `<button data-r="${i}">${it.txt}</button>`).join('');
  $('#res').innerHTML = h;
  S.tested = true; showResult(c, fn);
  $$('#res [data-r]').forEach(b => {
    const it = items[+b.dataset.r];
    b.onpointerenter = b.onfocus = () => hoverAll({ net: it.terms }, 'res');
    b.onpointerleave = b.onblur = () => hoverAll(null, 'res');
  });
  setErrors(c.badT);
  status(c.ok ? 'Zapojení je správně.' : 'V zapojení jsou chyby – viz Kontrola zapojení v pravém panelu.');
}

/* ---------- výsledek kontroly: okno s hláškou ---------- */
const JOKES = {
  ok: ['Jednička s hvězdičkou! Proud teče, kam má, a nikde nic nejiskří.', 'Paráda! Tohle by podepsal i revizák – a to se jen tak nestává.', 'Zapojeno jak z učebnice. Pan Ohm by na vás byl hrdý.', 'Funguje to! Elektrony děkují za jasně značenou cestu.', 'Žádný zkrat, žádný kouř, jen čistá radost. Výborně!', 'Mistrovská práce – jistič ani necukl.', 'Tak tohle je pod napětím v tom nejlepším smyslu. Jednička!'],
  warn: ['Pojede to, ale za jedna to nebude – revizák by se zamračil nad prohozenými svorkami.', 'Elektronům je to jedno, učiteli ne. Funguje to, jen svorky nejsou podle výkresu.', 'Svítí to, cvaká to… ale dokumentace by s vámi nesouhlasila. Taková pevná dvojka.', 'Funkčně v pořádku, formálně na reklamaci. Přívod patří na lichou svorku.', 'Kdo hledá závadu podle výkresu, u vás by se zapotil. Otočte to podle schématu a je to za jedna.'],
  near: ['Ještě kousek! Chybí jen pár drátků do šťastného konce.', 'Skoro! Elektrony už stojí ve frontě, jen jim chybí cesta.', 'Těsně vedle – mrkněte na červené svorky a bude to.', 'Už to skoro jiskří radostí. Ještě drobnost a máte hotovo.'],
  bad: ['Ajaj, tohle ještě nejede. Ale klid, i Edison si pár pokusů dal.', 'Tudy proud nepoteče. Zhluboka dýchat, kouknout do schématu a jedeme znovu.', 'Příště se to podaří! Postupujte vodič po vodiči podle schématu.', 'Naostro by už voněla spálená izolace. Naštěstí je to jen simulátor!', 'Zatím to jiskří spíš v hlavě než v obvodu. Kouknout na červené svorky a znovu!']
};
const pickJoke = k => { const L = JOKES[k]; let i; do { i = Math.floor(Math.random() * L.length); } while (L.length > 1 && i === pickJoke['l' + k]); pickJoke['l' + k] = i; return L[i]; };
function showResult(c, fn) {
  const errs = c.missing.length + c.wrong.length, k = c.ok ? (c.swapped.length ? 'warn' : 'ok') : errs <= 2 ? 'near' : 'bad';
  const M = { ok: ['⚡', 'Správně!'], warn: ['🤔', 'Funguje, ale…'], near: ['🔧', 'Ještě kousek!'], bad: ['💥', 'Tohle ještě nejede'] }[k];
  const sum = k === 'ok' ? 'Zapojení odpovídá schématu' + (fn ? ' a funkční zkouška prošla.' : '.') + tryHint()
    : k === 'warn' ? (c.swapped.length === 1 ? 'Jeden prvek je zapojený' : c.swapped.length + ' prvky jsou zapojené') + ' obráceně (prohozený vstup a výstup). Podrobnosti jsou v pravém panelu.'
    : `${c.missing.length}× chybí spojení, ${c.wrong.length}× je spojeno něco navíc. Problémové svorky jsou na desce červeně.`;
  const card = $('#rmod .rcard'); card.className = 'rcard ' + (k === 'near' ? 'bad' : k);
  card.querySelector('.remo').textContent = M[0]; $('#rmodT').textContent = M[1];
  card.querySelector('.rjoke').textContent = pickJoke(k); card.querySelector('.rsum').textContent = sum;
  $('#rmodErr').hidden = k === 'ok';
  $('#rmod').hidden = false; $('#rmodOk').focus();
}
const closeResult = () => { $('#rmod').hidden = true; };
$('#rmodOk').onclick = closeResult;
$('#rmodErr').onclick = () => { closeResult(); if (!S.side) { S.side = true; store.set('side', true); applyWins(); } $('#resW').scrollIntoView({ block: 'start', behavior: 'smooth' }); };
$('#rmod').addEventListener('click', ev => { if (ev.target === $('#rmod')) closeResult(); });
addEventListener('keydown', ev => { if (ev.key === 'Escape' && !$('#rmod').hidden) closeResult(); });

/* ---------- nápověda v hlavičce ---------- */
const helpOpen = on => { $('#hpop').hidden = !on; $('#help').setAttribute('aria-expanded', on); };
$('#help').onclick = ev => { ev.stopPropagation(); helpOpen($('#hpop').hidden); };
$('#hpopX').onclick = () => helpOpen(false);
$('#tourAgain').onclick = () => { helpOpen(false); startTour(); };
document.addEventListener('click', ev => { if (!$('#hpop').hidden && !ev.target.closest('#hpop,#help')) helpOpen(false); });
addEventListener('keydown', ev => { if (ev.key === 'Escape') helpOpen(false); });

/* ---------- průvodce pro první spuštění ---------- */
const has = (a, b) => user.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a));
const TOUR = [
  { t: 'Vítejte v simulátoru stykačů!', p: 'Naučíte se tu zapojovat stykačové obvody – od jednoduchého ovládání až po rozběh hvězda–trojúhelník. Za dvě minutky vám na malém obvodu ukážu, jak to tu funguje.', btn: 'Jdeme na to' },
  { el: '#pS', t: 'Vlevo je schéma', p: 'Fáze L1 jde přes jistič FU1 na signálku H1 a z ní zpátky na nulový vodič N. Podle schématu budete vždycky zapojovat.' },
  { el: '#p2', t: 'Vpravo je deska s přístroji', p: 'Svorkovnice XS (přívod), jistič FU1 a zelená signálka H1. Dva vodiče už jsou zapojené – chybí ten prostřední, od jističe k signálce.' },
  { el: '#cols', t: 'Vyberte barvu vodiče', p: 'V horní liště si zvolíte barvu vodiče. Fáze za jističem se vede třeba hnědou – klikněte na <b>hnědou</b>.', wait: () => S.col === 'brown', noNext: true, waitTxt: 'Klikněte na hnědou barvu…', allow: ['#cols [data-c="brown"]'], ping: ['#cols [data-c="brown"]'] },
  { el: '#p2', t: 'Natáhněte vodič', p: 'Klikněte na spodní svorku <b>2</b> jističe FU1 a potom na horní svorku <b>X1</b> signálky H1. Nebo ze svorky na svorku táhněte se stisknutým tlačítkem.', mark: ['FU1:2', 'H1:X1'], wait: () => has('FU1:2', 'H1:X1'), noNext: true, waitTxt: 'Čekám na vodič FU1 2 → H1 X1…',
    allow: ['#p2 .term[data-t="FU1:2"]', '#p2 .term[data-t="H1:X1"]'], allowMove: ['#p2 svg'],
    ping: () => { const T = ['FU1:2', 'H1:X1'], s = S.b2 && S.b2.wd && S.b2.wd.t; return T.filter(k => k !== s).map(k => `#p2 .term[data-t="${k}"]`); } },
  { el: '#p2', t: 'Zapněte jistič', p: 'Jistič je zatím vypnutý. Klikněte na jeho <b>páčku</b> na desce.', wait: () => S.eng.d.FU1.on && S.eng.supply, noNext: true, waitTxt: 'Čekám na zapnutí FU1…',
    allow: ['#p2 [data-mcb="FU1"]', '#mcbs [data-mcb="FU1"]'], ping: ['#p2 [data-mcb="FU1"]'] },
  { el: '#pS', t: 'Svítí to!', p: 'Signálka svítí a ve schématu vidíte, kudy teče proud: červeně fáze, modře N, běžící čárky ukazují směr. Když je vedle schématu deska, ukazuje schéma jen to, co je na ní opravdu zapojené.' },
  { el: '#test', t: 'Nechte si zapojení zkontrolovat', p: 'Klikněte na „Zkontrolovat zapojení“. Kontrola porovná vodiče se schématem a vyzkouší, jestli obvod funguje. Výsledek pak zavřete tlačítkem Zavřít.', wait: () => S.tested && $('#rmod').hidden, noNext: true, waitTxt: 'Klikněte na Zkontrolovat zapojení…',
    allow: ['#test', '#rmod .rbtns button'], ping: () => $('#rmod').hidden ? ['#test'] : ['#rmodOk'] },
  { el: '#p2 .vhead', t: 'Nejen ve 2D', p: 'Každé okno si přepnete v tomhle výběru a počet oken (1–3) zvolíte vlevo v liště. Hranice mezi okny jdou tahat. Zkusme 3D.', btn: 'Ukázat 3D', act: () => { S.win.n = 2; S.win.v = ['sch', '3d', '2d']; applyWins(); } },
  { el: '#p3', t: '3D deska', p: 'Tady vidíte přístroje jako ve skutečnosti. Dvojklikem na přístroj nahlédnete dovnitř, jak funguje. Otazníček vpravo dole v každém okně vám kdykoli připomene ovládání.' },
  { el: '#tasks', t: 'A teď úlohy z cvičení', p: 'Nahoře jsou připravené úlohy se stykačem – od ovládání z jednoho místa po rozběh hvězda–trojúhelník. Začněte třeba „Z 1 místa“. Průvodce spustíte znovu přes otazník vpravo nahoře.', btn: 'Hotovo – na úlohy!', end: true }
];
const tour = { on: false, i: 0, tm: 0, done: false };
/* během průvodce jde klikat jen na kartu průvodce a na to, co daný krok chce */
const tourAllows = (ev, move) => {
  const tg = ev.target; if (!tg || !tg.closest) return false;
  if (tg.closest('#tour')) return true;
  const st = TOUR[tour.i];
  const sel = (move && st.allowMove ? st.allowMove : []).concat(st.allow || []);
  return sel.some(s => tg.closest(s));
};
['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'click', 'dblclick', 'contextmenu', 'wheel', 'keydown'].forEach(type => document.addEventListener(type, ev => {
  if (!tour.on || tourAllows(ev, type !== 'pointerdown' && type !== 'mousedown' && type !== 'touchstart' && type !== 'keydown')) return;
  ev.stopPropagation(); if (ev.cancelable) ev.preventDefault();
  if (type === 'pointerdown') { const c = $('#tour'); c.classList.remove('nudge'); void c.offsetWidth; c.classList.add('nudge'); }
}, { capture: true, passive: false }));
function placePings() {
  const st = TOUR[tour.i], box = $('#tourPings');
  const sels = !tour.on || tour.done ? [] : typeof st.ping === 'function' ? st.ping() : st.ping || [];
  const els = sels.map(s => $(s)).filter(e => e && e.getClientRects().length);
  while (box.children.length < els.length) { const p = document.createElement('div'); p.className = 'tping'; p.innerHTML = '<i></i><b>▼</b>'; box.appendChild(p); }
  [...box.children].forEach((p, i) => {
    const e = els[i]; p.hidden = !e; if (!e) return;
    const r = e.getBoundingClientRect(), ew = e.offsetWidth || r.width, eh = e.offsetHeight || r.height, sq = Math.max(ew, eh) < 48, w = sq ? Math.max(14, Math.max(ew, eh) / 2 + 8) : ew / 2 + 8, h = sq ? w : eh / 2 + 8;
    p.style.left = r.left + r.width / 2 + 'px'; p.style.top = r.top + r.height / 2 + 'px'; p.style.setProperty('--w', w + 'px'); p.style.setProperty('--h', h + 'px');
  });
}
function startTour() {
  if (!tour.on) tour.prev = { win: JSON.parse(JSON.stringify(S.win)), hash: location.hash.slice(1) };
  tour.on = true; tour.i = 0; S.tested = false; closeResult();
  S.win = { n: 2, v: ['sch', '2d', '3d'], a: 0.42, b: 0.5 }; S.side = true; S.col = 'grey';
  const ti = TASKS.findIndex(t => t.tut);
  if (location.hash.slice(1) === 'tut') { loadTask(ti); } else location.hash = 'tut';
  applyWins(); boards().forEach(x => x.col = S.col);
  if (!S.eng.supply) S.eng.setSupply(true);
  showStep();
  clearInterval(tour.tm); tour.tm = setInterval(tourTick, 80);
}
function endTour() {
  tour.on = false; clearInterval(tour.tm); store.set('tutDone', true);
  $('#tour').hidden = $('#tourRing').hidden = true; $('#tourPings').innerHTML = '';
  if (S.b2) S.b2.highlight(null);
  const p = tour.prev || {}; if (p.win) S.win = p.win;
  applyWins();
  const back = p.hash && p.hash !== 'tut' && TASKS.some(t => t.id === p.hash) ? p.hash : 'm1';
  location.hash = back;
}
function showStep() {
  const st = TOUR[tour.i], last = tour.i === TOUR.length - 1; tour.done = false;
  const nextLbl = st.btn || 'Další';
  $('#tour').innerHTML = `<h3>${st.t}</h3><p>${st.p}</p><div class="tb">` +
    (st.noNext ? `<span class="wait">${st.waitTxt}</span>` : `<button class="btn pri" data-tn>${nextLbl}</button>`) +
    (st.wait && !st.noNext ? `<span class="wait">${st.waitTxt}</span>` : '') +
    (last ? '' : '<button class="skip" data-tx>Ukončit průvodce</button>') + `<span class="tn">${tour.i + 1} / ${TOUR.length}</span></div>`;
  $('#tour').hidden = false;
  const nb = $('#tour [data-tn]'); if (nb) nb.onclick = nextStep;
  const xb = $('#tour [data-tx]'); if (xb) xb.onclick = endTour;
  if (S.b2) S.b2.highlight(st.mark ? { terms: st.mark } : null);
  placeTour(); placePings();
}
function nextStep() {
  const st = TOUR[tour.i];
  if (st.act) st.act();
  if (st.end) { endTour(); return; }
  tour.i++; showStep();
}
function placeTour() {
  const st = TOUR[tour.i], ring = $('#tourRing'), card = $('#tour'), W = innerWidth, H = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight, m = 12;
  let el = typeof st.el === 'function' ? st.el() : st.el; el = el && $(el);
  if (!el || !el.offsetWidth) {
    Object.assign(ring.style, { left: W / 2 + 'px', top: H / 2 + 'px', width: '0px', height: '0px' }); ring.hidden = false;
    card.style.left = (W - cw) / 2 + 'px'; card.style.top = (H - ch) / 2 + 'px'; return;
  }
  const r = el.getBoundingClientRect(), pad = 6;
  Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' }); ring.hidden = false;
  const cand = [[r.left, r.bottom + 14], [r.left, r.top - ch - 14], [r.right + 14, r.top], [r.left - cw - 14, r.top]];
  let pos = cand.find(([x, y]) => y >= m && y + ch <= H - m && x + Math.min(cw, 1) >= 0 && Math.max(x, m) + cw <= W - m);
  if (!pos) pos = [r.left + (r.width - cw) / 2, r.bottom - ch - 24];
  card.style.left = Math.min(W - cw - m, Math.max(m, pos[0])) + 'px'; card.style.top = Math.min(H - ch - m, Math.max(m, pos[1])) + 'px';
}
function tourTick() {
  if (!tour.on) return;
  const st = TOUR[tour.i];
  placeTour(); placePings();
  if (st.mark && S.b2 && !S.b2.hkey && !S.b2.wd && !S.b2.gTop.querySelector('.ring')) S.b2.highlight({ terms: st.mark });
  if (st.wait && !tour.done && st.wait()) {
    tour.done = true;
    const w = $('#tour .wait'); if (w) { w.className = 'done'; w.textContent = '✓ Výborně!'; } placePings();
    setTimeout(() => { if (tour.on && TOUR[tour.i] === st) { if (st.act) st.act(); tour.i++; showStep(); } }, 900);
  }
}
addEventListener('resize', () => { if (tour.on) placeTour(); });

/* ---------- 2D a 3D ---------- */
function ensure2D() {
  if (S.b2) return;
  S.b2 = new Board2D($('#p2'), mkCb('2d'));
  Object.assign(S.b2, { col: S.col, tool: S.tool, free: isFree() });
  S.b2.load(task()); S.b2.setVis(isFree() || S.power, isFree() || S.sig); S.b2.setErrors(S.errs);
}
let loading3d = null;
const script = src => new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = err; document.head.appendChild(s); });
function ensure3D() {
  if (loading3d) return loading3d;
  loading3d = script('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js')
    .then(() => script('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js'))
    .then(() => script('js/board3d.js'))
    .then(() => {
      $('#loading').hidden = true;
      S.b3 = new Board($('#p3'), mkCb('3d'));
      Object.assign(S.b3, { col: S.col, tool: S.tool, power: isFree() || S.power, sig: isFree() || S.sig });
      S.b3.resize(); S.b3.load(task()); S.b3.setErrors(S.errs); S.b3.setXray($('#xray').checked);
      renderMechChips();
    })
    .catch(err => { console.error(err); $('#loading').textContent = '3D zobrazení se nepodařilo načíst. Schéma a 2D fungují i bez něj.'; });
  return loading3d;
}
function renderMechChips() {
  if (!$('#mchips')) return;
  if (!S.b3) { $('#mchips').innerHTML = ''; return; }
  const t = task(), first = k => Object.keys(t.devs).find(id => t.devs[id].t === k);
  const ids = Object.keys(t.devs).filter(k => t.devs[k].t === 'km').concat([first('ol'), first('mcb1'), first('mcb3'), first('pb'), first('lamp')]).filter(Boolean);
  const shown = k => t.free || ((S.power || !['mcb3', 'xm'].includes(t.devs[k].t)) && (S.sig || t.devs[k].t !== 'lamp'));
  ids.splice(0, ids.length, ...ids.filter(shown));
  $('#mchips').innerHTML = ids.map(k => `<button class="btn" data-mech="${k}" title="Pohled dovnitř ${k} – ${t.devs[k].role || ''}">Uvnitř ${k}</button>`).join('');
  $$('[data-mech]').forEach(b => b.onclick = () => mkCb('3d').mech(b.dataset.mech));
}

/* ---------- smyčka ---------- */
let last = performance.now(), logKey = '';
const chart = $('#chart'), cx = chart.getContext('2d');
function loop(now) { const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; tick(dt); requestAnimationFrame(loop); }
function tick(dt) {
  const e = S.eng, sd = dt * S.speed;
  e.step(sd);
  if (S.sch && shown('sch')) S.sch.update(e, sd, e.supply, boardShown());
  if (S.b2 && shown('2d')) { S.b2.free = isFree(); S.b2.update(e, sd); }
  if (S.b3 && shown('3d')) { S.b3.update(e, sd); S.b3.frame(dt); }
  panel(e, sd);
}
function panel(e, sd) {
  const t = task();
  $('#sup').setAttribute('aria-pressed', e.supply);
  $$('[data-mcb]').forEach(b => b.setAttribute('aria-pressed', e.d[b.dataset.mcb].on));
  $$('[data-lp]').forEach(n => { const k = n.dataset.lp, on = e.d[k].on, c = t.devs[k].col; n.firstChild.style.background = on ? c : ''; n.firstChild.style.boxShadow = on ? '0 0 10px ' + c : ''; n.style.opacity = !S.sig && !t.free ? 0.4 : 1; });
  const f = e.d.FA1; if (f) { const s = $('#heat'); s.style.width = Math.min(100, f.heat * 100) + '%'; s.style.background = f.trip ? 'var(--stop)' : f.heat > 0.6 ? 'var(--warn)' : 'var(--go)'; $('#rst').disabled = !f.trip; }
  const M = e.d.M;
  S.rot = ((S.rot || 0) + M.w * sd * 600) % 360;
  $('#rotor').setAttribute('transform', `rotate(${S.rot.toFixed(1)})`);
  $('#rpm').textContent = Math.round(Math.abs(M.w) * 1450) + ' ot/min';
  const dirN = (t.dirNames || { 1: 'vpravo', '-1': 'vlevo' })[M.dir];
  $('#mmode').textContent = { D: t.devs.XM && t.devs.XM.n === 6 ? 'trojúhelník' : 'běží ' + dirN, Y: 'hvězda', '2f': 'jen 2 fáze!', open: 'vinutí nezapojena', off: Math.abs(M.w) > 0.01 ? 'dobíhá' : 'stojí' }[M.mode];
  $('#cur').textContent = fmt(M.I);
  const a = $('#alarm');
  if (e.fault) { a.style.display = 'flex'; a.className = ''; $('#alarmT').textContent = e.fault.msg; $('#alarmB').textContent = e.fault.dev === 'XS' ? 'Zapnout napájení' : 'Zapnout ' + e.fault.dev; $('#alarmB').hidden = false; }
  else if (e.warn) { a.style.display = 'flex'; a.className = 'warn'; $('#alarmT').textContent = e.warn; $('#alarmB').hidden = true; }
  else a.style.display = 'none';
  const lk = e.log.length + ':' + (e.log[0] ? e.log[0].t : 0);
  if (lk !== logKey) { logKey = lk; $('#log').innerHTML = e.log.slice(0, 40).map(l => `<div class="${l.kind}"><span>${fmt(l.t)} s</span>${l.msg}</div>`).join(''); }
  drawChart(e);
}
function drawChart(e) {
  const w = chart.clientWidth, h = chart.clientHeight, r = devicePixelRatio || 1;
  if (!w) return;
  if (chart.width !== Math.round(w * r)) { chart.width = Math.round(w * r); chart.height = Math.round(h * r); }
  cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, w, h);
  const col = getComputedStyle($('#accI')).backgroundColor, ink = getComputedStyle(document.body).color, Y = v => h - 6 - v / 7 * (h - 14);
  cx.globalAlpha = 0.25; cx.strokeStyle = ink; cx.lineWidth = 1; cx.beginPath();
  [1, 3, 6].forEach(v => { cx.moveTo(26, Y(v)); cx.lineTo(w, Y(v)); }); cx.stroke();
  cx.globalAlpha = 0.7; cx.fillStyle = ink; cx.font = '11px Barlow,sans-serif';
  [1, 3, 6].forEach(v => cx.fillText(v + '×', 4, Y(v) + 4));
  cx.globalAlpha = 1; cx.strokeStyle = col; cx.lineWidth = 2; cx.beginPath();
  e.hist.forEach(([t, I], i) => { const x = 26 + (1 - (e.t - t) / 16) * (w - 30); i ? cx.lineTo(x, Y(I)) : cx.moveTo(x, Y(I)); });
  cx.stroke();
}

/* ---------- start ---------- */
function fromHash() { const i = Math.max(0, TASKS.findIndex(t => t.id === location.hash.slice(1))); if (i !== S.ti) loadTask(i); syncUI(); }
addEventListener('hashchange', fromHash);
const firstRun = !location.hash && !store.get('tutDone', false);
fromHash();
ensure2D();
applyWins();
/* upozornění na mobilu: jednou, s možností poslat si odkaz; průvodce až po zavření */
const isMobile = (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820) || /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
if (isMobile && !store.get('mobWarned', false)) {
  const url = location.origin + location.pathname, subj = 'Simulátor stykačů – otevřít na počítači';
  $('#mobMail').href = 'mailto:?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent('Simulátor stykačů (výuka stykačových zapojení), otevřít na počítači:\n' + url);
  if (navigator.share) { $('#mobShare').hidden = false; $('#mobShare').onclick = () => navigator.share({ title: 'Simulátor stykačů', text: subj, url }).catch(() => { }); }
  $('#mobCopy').onclick = () => {
    const ok = () => { $('#mobCopy').textContent = '✓ Odkaz zkopírován'; };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(ok, () => prompt('Zkopírujte odkaz:', url)); else prompt('Zkopírujte odkaz:', url);
  };
  $('#mobGo').onclick = () => { store.set('mobWarned', true); $('#mob').hidden = true; if (firstRun) setTimeout(startTour, 300); };
  $('#mob').hidden = false;
} else if (firstRun) setTimeout(startTour, 300);
requestAnimationFrame(loop);
window.stykace = { S, tick, runTest, setLay, startTour, endTour, tour, get eng() { return S.eng; }, get user() { return user; }, setUser(v) { user = v; wiresChanged(); }, ready: () => loading3d, cb: mkCb, addDev, FREE };
})();
