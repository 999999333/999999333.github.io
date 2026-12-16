/* Simulační jádro: obecný netlist ze svorek a vodičů, logika stykačů, motor, ochrany,
   výpočet směru proudu (lineární řešení obvodu), kontrola zapojení studenta. Bez DOM. */
(function (G) {
'use strict';
const NO_ON = 0.85, NC_OFF = 0.35, PULL = 0.12, DROP = 0.10;
const LOAD = { coil: 1, lamp: 1 }, WIND = { wind: 1, windh: 1 };

function cond(k, d) {
  switch (k) {
    case 'fuse': return !!d.on;
    case 'kmm': case 'no': return d.pos > NO_ON;
    case 'nc': return d.pos < NC_OFF;
    case 'olm': return true;
    case 'olnc': return !d.trip;
    case 'olno': return !!d.trip;
    case 'bno': return !!d.pr;
    case 'bnc': return !d.pr;
  }
  return false;
}

/* vnitřní kontakty a zátěže přístrojů podle typu */
function internals(id, s) {
  const E = (k, a, b) => ({ k, dev: id, a: id + ':' + a, b: id + ':' + b, ta: a, tb: b });
  switch (s.t) {
    case 'mcb1': return [E('fuse', '1', '2')];
    case 'mcb3': return [E('fuse', '1', '2'), E('fuse', '3', '4'), E('fuse', '5', '6')];
    case 'km': return [E('kmm', '1', '2'), E('kmm', '3', '4'), E('kmm', '5', '6'), E('no', '13', '14'), E('nc', '21', '22'), E('coil', 'A1', 'A2')]
      .concat((s.aux || []).map(([a, b, k]) => E(k, a, b)));
    case 'ol': return [E('olm', '1', '2'), E('olm', '3', '4'), E('olm', '5', '6'), E('olnc', '95', '96'), E('olno', '97', '98')];
    case 'pb': return [s.nc ? E('bnc', '11', '12') : E('bno', '13', '14')];
    case 'lamp': return [E('lamp', 'X1', 'X2')];
    case 'xm': return s.n === 6 ? [E('wind', 'U1', 'U2'), E('wind', 'V1', 'V2'), E('wind', 'W1', 'W2')]
      : [E('windh', 'U1', '*'), E('windh', 'V1', '*'), E('windh', 'W1', '*')];
  }
  return [];
}
function termList(id, s) {
  if (s.t === 'xs') return ['L1', 'L2', 'L3', 'N', 'PE'];
  const out = [];
  internals(id, s).forEach(e => { if (e.ta !== '*' && !out.includes(e.ta)) out.push(e.ta); if (e.tb !== '*' && !out.includes(e.tb)) out.push(e.tb); });
  if (s.t === 'xm') out.push('PE');
  return out;
}
const POWER_T = { mcb3: 1, xm: 1 };
function isPower(task, key) {
  const [id, t] = key.split(':'), s = task.devs[id]; if (!s) return false;
  if (POWER_T[s.t]) return true;
  if ((s.t === 'km' || s.t === 'ol') && /^[1-6]$/.test(t)) return true;
  if (s.t === 'xs') return t !== task.ctrlPh && t !== 'N' && !(task.ctrlPh === '*' && t === 'PE');
  return false;
}
function isSignal(task, key) { return !!(task.sigT && task.sigT.has(key)) || !!(task.sigDev && task.sigDev.has(key.split(':')[0])); }

/* ---------- union-find ---------- */
function UF(n) { const p = new Int32Array(n); for (let i = 0; i < n; i++) p[i] = i; const f = i => { while (p[i] !== i) { p[i] = p[p[i]]; i = p[i]; } return i; }; return { f, u: (a, b) => { a = f(a); b = f(b); if (a !== b) p[a] = b; } }; }

/* ---------- vizualizace proudu: potenciály a směr ---------- */
/* E: {a,b,t:'s'|'l'|'w', on, p(power)}; hi/lo: uzly fáze ovládání a N; pow: [L1,L2,L3] uzly (-1 = není) */
function vizSolve(n, E, hi, lo, pow) {
  const uf = UF(n);
  E.forEach(e => { if (e.t === 's' && e.on) uf.u(e.a, e.b); });
  const bits = new Uint8Array(n);
  pow.forEach((s, i) => { if (s >= 0) bits[uf.f(s)] |= 1 << i; });
  lo.forEach(s => bits[uf.f(s)] |= 8);
  const pot = new Uint8Array(n); for (let i = 0; i < n; i++) pot[i] = bits[uf.f(i)];
  const flow = new Int8Array(E.length);
  /* ovládací obvod: lineární řešení (vodiče a kontakty = malý odpor, zátěže = velký) */
  if (hi.length && lo.length) {
    const adj = Array.from({ length: n }, () => []);
    E.forEach((e, i) => { if ((e.t === 's' && e.on) || e.t === 'l') { adj[e.a].push(i); adj[e.b].push(i); } });
    const seen = new Uint8Array(n), st = [...hi]; hi.forEach(h => seen[h] = 1);
    while (st.length) { const u = st.pop(); for (const i of adj[u]) { const v = E[i].a === u ? E[i].b : E[i].a; if (!seen[v]) { seen[v] = 1; st.push(v); } } }
    if (lo.some(l => seen[l])) {
      const fix = new Float64Array(n).fill(NaN); hi.forEach(h => fix[h] = 1); lo.forEach(l => fix[l] = 0);
      const idx = new Int32Array(n).fill(-1); let m = 0;
      for (let i = 0; i < n; i++) if (seen[i] && isNaN(fix[i])) idx[i] = m++;
      const A = new Float64Array(m * m), B = new Float64Array(m);
      const g = e => e.t === 'l' ? 1 : 1000;
      E.forEach(e => {
        if (!((e.t === 's' && e.on) || e.t === 'l') || !seen[e.a] || !seen[e.b]) return;
        const G = g(e), ia = idx[e.a], ib = idx[e.b];
        if (ia >= 0) { A[ia * m + ia] += G; if (ib >= 0) A[ia * m + ib] -= G; else B[ia] += G * fix[e.b]; }
        if (ib >= 0) { A[ib * m + ib] += G; if (ia >= 0) A[ib * m + ia] -= G; else B[ib] += G * fix[e.a]; }
      });
      for (let i = 0; i < m; i++) A[i * m + i] += 1e-9;
      /* Gaussova eliminace */
      for (let c = 0; c < m; c++) {
        let pr = c, mx = Math.abs(A[c * m + c]);
        for (let r = c + 1; r < m; r++) { const v = Math.abs(A[r * m + c]); if (v > mx) { mx = v; pr = r; } }
        if (mx < 1e-14) continue;
        if (pr !== c) { for (let k = 0; k < m; k++) { const t = A[c * m + k]; A[c * m + k] = A[pr * m + k]; A[pr * m + k] = t; } const t = B[c]; B[c] = B[pr]; B[pr] = t; }
        const d = A[c * m + c];
        for (let r = c + 1; r < m; r++) { const f = A[r * m + c] / d; if (!f) continue; for (let k = c; k < m; k++) A[r * m + k] -= f * A[c * m + k]; B[r] -= f * B[c]; }
      }
      const X = new Float64Array(m);
      for (let r = m - 1; r >= 0; r--) { let s = B[r]; for (let k = r + 1; k < m; k++) s -= A[r * m + k] * X[k]; X[r] = Math.abs(A[r * m + r]) > 1e-14 ? s / A[r * m + r] : 0; }
      const V = i => idx[i] >= 0 ? X[idx[i]] : fix[i];
      E.forEach((e, i) => {
        if (!((e.t === 's' && e.on) || e.t === 'l') || !seen[e.a] || !seen[e.b]) return;
        const I = g(e) * (V(e.a) - V(e.b));
        if (Math.abs(I) > 0.01) flow[i] = I > 0 ? 1 : -1;
      });
    }
  }
  /* silový obvod: od zdroje k motoru (orientace podle vzdálenosti od zdroje) */
  const srcs = pow.filter(s => s >= 0);
  if (srcs.length) {
    /* vzdálenost od zdroje i přes ovládací vodiče (silová odbočka může začínat na svorce ovládání, např. FU1:1) */
    const PE = [], adj = Array.from({ length: n }, () => []), all = Array.from({ length: n }, () => []), onPE = new Uint8Array(n);
    E.forEach((e, i) => {
      const cond = (e.t === 's' && e.on) || (e.p && e.t === 'w'); if (!cond) return;
      all[e.a].push(i); all[e.b].push(i);
      if (e.p) { adj[e.a].push(i); adj[e.b].push(i); PE.push(i); onPE[e.a] = onPE[e.b] = 1; }
    });
    const dist = new Int32Array(n).fill(-1), q = [];
    srcs.forEach(s => { dist[s] = 0; q.push(s); });
    for (let h = 0; h < q.length; h++) { const u = q[h]; for (const i of all[u]) { const v = E[i].a === u ? E[i].b : E[i].a; if (dist[v] < 0) { dist[v] = dist[u] + 1; q.push(v); } } }
    const alive = new Uint8Array(E.length), deg = new Int32Array(n), keep = new Set(srcs);
    E.forEach(e => { if (e.t === 's' && e.on && !e.p) [e.a, e.b].forEach(x => { if (onPE[x] && dist[x] >= 0) keep.add(x); }); });
    PE.forEach(i => { const e = E[i]; if (dist[e.a] >= 0 && dist[e.b] >= 0 && e.a !== e.b) { alive[i] = 1; deg[e.a]++; deg[e.b]++; } });
    const st = []; for (let i = 0; i < n; i++) if (dist[i] >= 0 && deg[i] <= 1 && !keep.has(i)) st.push(i);
    while (st.length) {
      const u = st.pop();
      for (const i of adj[u]) if (alive[i]) { alive[i] = 0; const v = E[i].a === u ? E[i].b : E[i].a; deg[u]--; deg[v]--; if (deg[v] === 1 && !keep.has(v)) st.push(v); }
    }
    PE.forEach(i => { if (alive[i] && !flow[i]) { const e = E[i]; flow[i] = dist[e.a] < dist[e.b] ? 1 : dist[e.a] > dist[e.b] ? -1 : 2; } });
  }
  return { pot, flow };
}

/* ---------- graf ze schématu (body, úseky vodičů, prvky) ---------- */
function sheetGraph(sh, power, sig) {
  if (sig === undefined) sig = true;
  const key = (x, y) => Math.round(x) + ',' + Math.round(y);
  const pts = new Map(), P = [];
  const pt = (x, y) => { const k = key(x, y); if (!pts.has(k)) { pts.set(k, P.length); P.push([Math.round(x), Math.round(y)]); } return pts.get(k); };
  const segs = [];
  const use = it => (power || !it.pw) && (sig || !it.sg);
  sh.wires.filter(use).forEach((w, wi) => { for (let i = 0; i < w.p.length - 1; i++) segs.push({ a: w.p[i], b: w.p[i + 1], bus: w.bus, pw: !!w.pw }); });
  const els = sh.els.filter(use);
  els.forEach(e => { pt(e.p[0], e.p[1]); pt(e.p[2], e.p[3]); });
  segs.forEach(s => { pt(...s.a); pt(...s.b); });
  /* rozdělení úseků v místech T-odboček */
  const out = [];
  segs.forEach(s => {
    const [x1, y1] = s.a, [x2, y2] = s.b, on = [];
    P.forEach(([x, y]) => {
      if (x1 === x2 && x === x1 && y > Math.min(y1, y2) && y < Math.max(y1, y2)) on.push([x, y]);
      else if (y1 === y2 && y === y1 && x > Math.min(x1, x2) && x < Math.max(x1, x2)) on.push([x, y]);
    });
    on.sort((p, q) => Math.hypot(p[0] - x1, p[1] - y1) - Math.hypot(q[0] - x1, q[1] - y1));
    const chain = [s.a, ...on, s.b];
    for (let i = 0; i < chain.length - 1; i++) out.push({ a: pt(...chain[i]), b: pt(...chain[i + 1]), bus: s.bus, pw: s.pw });
  });
  const n = P.length;
  const ends = els.map(e => ({ el: e, a: pt(e.p[0], e.p[1]), b: pt(e.p[2], e.p[3]) }));
  /* reference: sítě = body spojené vodiči */
  const uf = UF(n); out.forEach(s => uf.u(s.a, s.b));
  const busOf = {}; out.forEach(s => { if (s.bus) busOf[uf.f(s.a)] = s.bus; });
  const termAt = new Map();
  const addT = (i, t) => { if (!t) return; const r = uf.f(i); if (!termAt.has(r)) termAt.set(r, new Set()); termAt.get(r).add(t); };
  ends.forEach(({ el, a, b }) => { addT(a, el.ta !== undefined ? el.ta : el.dev + ':' + el.a); addT(b, el.tb !== undefined ? el.tb : el.dev + ':' + el.b); });
  for (const [r, bus] of Object.entries(busOf)) addT(+r, 'XS:' + bus);
  const netOfPt = i => uf.f(i);
  const nets = [...termAt.values()].map(s => [...s]).filter(s => s.length > 1);
  const deg = new Int32Array(n); out.forEach(s => { deg[s.a]++; deg[s.b]++; }); ends.forEach(e => { deg[e.a]++; deg[e.b]++; });
  return { P, n, segs: out, ends, nets, netOfPt, termAt, deg, busPt: b => { const s = out.find(x => x.bus === b); return s ? s.a : -1; } };
}

/* ---------- simulátor ---------- */
class Engine {
  constructor(task) {
    this.task = task; this.t = 0; this.log = []; this.hist = []; this.fault = null; this.warn = null;
    this.supply = true; this.opt = { load: false };
    this.d = {};
    for (const [id, s] of Object.entries(task.devs)) {
      this.d[id] = s.t === 'mcb1' || s.t === 'mcb3' ? { on: true } : s.t === 'km' ? { coil: false, pos: 0 } : s.t === 'ol' ? { trip: false, heat: 0 } : s.t === 'pb' ? { pr: false } : s.t === 'lamp' ? { on: false } : {};
    }
    this.d.M = { w: 0, I: 0, mode: 'off', dir: 0 };
    this.int = []; this.terms = [];
    for (const [id, s] of Object.entries(task.devs)) { this.int.push(...internals(id, s)); termList(id, s).forEach(t => this.terms.push(id + ':' + t)); }
    this.terms.push('XM:*');
    this.tix = {}; this.terms.forEach((k, i) => this.tix[k] = i);
    this.int.forEach(e => { e.ia = this.tix[e.a]; e.ib = this.tix[e.b]; e.pw = isPower(task, e.a) || WIND[e.k]; });
    this.prev = {}; this.setWires([]);
  }
  say(msg, kind) { this.log.unshift({ t: this.t, msg, kind: kind || '' }); if (this.log.length > 80) this.log.pop(); }
  setWires(user, extra) {
    this.user = user || []; this.extra = extra || [];
    const all = this.user.concat(this.extra).filter(w => this.tix[w.a] !== undefined && this.tix[w.b] !== undefined);
    this.all = all; this.wver = (this.wver || 0) + 1;
    const uf = UF(this.terms.length); all.forEach(w => uf.u(this.tix[w.a], this.tix[w.b]));
    const root = this.terms.map((_, i) => uf.f(i)), id = {}; let k = 0;
    this.net = root.map(r => id[r] !== undefined ? id[r] : (id[r] = k++)); this.nn = k;
    this.vkey = null; this.solve();
  }
  press(dev, v) { const d = this.d[dev]; if (d && 'pr' in d && d.pr !== v) { d.pr = v; } }
  setMcb(dev, on) { const d = this.d[dev]; if (!d) return; d.on = on; if (on && this.fault && this.fault.dev === dev) this.fault = null; this.say(dev + (on ? ' zapnut' : ' vypnut'), ''); }
  setSupply(on) { this.supply = on; if (on && this.fault && this.fault.dev === 'XS') this.fault = null; this.say(on ? 'Napájení zapnuto' : 'Napájení vypnuto', on ? 'on' : ''); }
  resetOL() {
    const f = this.d.FA1; if (!f || !f.trip) return true;
    if (f.heat > 0.55) { this.say('FA1 ještě nevychladlo – reset zatím nejde', 'warn'); return false; }
    f.trip = false; this.say('FA1 resetováno', ''); return true;
  }
  src(name) { return this.net[this.tix['XS:' + name]]; }

  pots() {
    const n = this.nn, uf = UF(n);
    this.int.forEach(e => { if (!LOAD[e.k] && !WIND[e.k] && cond(e.k, this.d[e.dev])) uf.u(this.net[e.ia], this.net[e.ib]); });
    const bits = new Uint8Array(n);
    if (this.supply) { ['L1', 'L2', 'L3'].forEach((p, i) => bits[uf.f(this.src(p))] |= 1 << i); bits[uf.f(this.src('N'))] |= 8; }
    const pot = new Uint8Array(n); for (let i = 0; i < n; i++) pot[i] = bits[uf.f(i)];
    return { pot, uf };
  }
  solve() {
    let { pot, uf } = this.pots();
    const bad = v => v & (v - 1);
    if (pot.some(bad)) {
      const mcbs = Object.keys(this.task.devs).filter(id => this.task.devs[id].t.startsWith('mcb') && this.d[id].on)
        .sort((a, b) => (this.task.devs[a].t === 'mcb1' ? 0 : 1) - (this.task.devs[b].t === 'mcb1' ? 0 : 1));
      let fixed = false;
      for (const id of mcbs) {
        this.d[id].on = false;
        const r = this.pots();
        if (!r.pot.some(bad)) { fixed = true; pot = r.pot; uf = r.uf; this.fault = { dev: id, msg: 'Zkrat! Jistič ' + id + ' vypnul.' }; this.say('ZKRAT – ' + id + ' vypnul', 'bad'); break; }
        this.d[id].on = true;
      }
      if (!fixed) { this.supply = false; this.fault = { dev: 'XS', msg: 'Zkrat přímo na přívodu – napájení odpojeno.' }; this.say('ZKRAT na přívodu – napájení vypnuto', 'bad'); ({ pot, uf } = this.pots()); }
    }
    this.pot = pot; this.uf = uf;
    const ph = v => v & 7, N = v => v & 8;
    let over = null;
    for (const d of Object.values(this.d)) if ('coil' in d) d.coil = false;
    this.int.forEach(e => {
      if (!LOAD[e.k]) return;
      const a = pot[this.net[e.ia]], b = pot[this.net[e.ib]];
      let en = (ph(a) && N(b)) || (N(a) && ph(b));
      if (ph(a) && ph(b) && ph(a) !== ph(b)) { en = true; over = e.dev; }
      if (e.k === 'coil') this.d[e.dev].coil = !!en; else this.d[e.dev].on = !!en;
    });
    if (over !== this.warnOver) { this.warnOver = over; if (over) this.say(over + ' je mezi dvěma fázemi (400 V)!', 'bad'); }
    this.warn = over ? over + ' je připojen na 400 V mezi dvě fáze – zkontrolujte N.' : null;
    this.motorSupply();
  }
  motorSupply() {
    const xm = this.task.devs.XM, mo = this.d.M;
    const p = t => { const k = this.tix['XM:' + t]; if (k === undefined) return -1; const v = this.pot[this.net[k]] & 7; return v === 1 ? 0 : v === 2 ? 1 : v === 4 ? 2 : -1; };
    const a = ['U1', 'V1', 'W1'].map(p), distinct = new Set(a.filter(x => x >= 0)).size, all = a.every(x => x >= 0) && distinct === 3;
    const dir = all ? (((a[1] - a[0] + 3) % 3 === 1 && (a[2] - a[1] + 3) % 3 === 1) ? 1 : -1) : 0;
    let mode = 'off';
    if (!xm || xm.n !== 6) mode = all ? 'D' : distinct === 2 ? '2f' : 'off';
    else if (all) {
      const b = ['U2', 'V2', 'W2'].map(p);
      const c = t => this.uf.f(this.net[this.tix['XM:' + t]]);
      if (b.every(x => x >= 0) && b[0] !== a[0] && b[1] !== a[1] && b[2] !== a[2]) mode = 'D';
      else if (b.every(x => x < 0) && c('U2') === c('V2') && c('V2') === c('W2')) mode = 'Y';
      else mode = 'open';
    } else if (distinct === 2) mode = '2f';
    mo.mode = mode; mo.dir = dir;
  }
  step(dt) {
    let left = dt;
    while (left > 1e-9) { const h = Math.min(0.004, left); this.sub(h); left -= h; }
    this.hist.push([this.t, this.d.M.I]);
    while (this.hist.length && this.hist[0][0] < this.t - 16) this.hist.shift();
  }
  sub(h) {
    this.t += h; this.solve();
    for (const d of Object.values(this.d)) if ('pos' in d) d.pos = Math.max(0, Math.min(1, d.pos + (d.coil ? h / PULL : -h / DROP)));
    this.motor(h); this.events();
  }
  motor(h) {
    const mo = this.d.M, f = this.d.FA1;
    let Ilr = 0, wt = 0, tau = 1;
    if (mo.mode === 'D') { Ilr = 6; wt = mo.dir * 0.96; tau = 0.9; }
    else if (mo.mode === 'Y') { Ilr = 2; wt = mo.dir * 0.9; tau = 2.2; }
    else if (mo.mode === '2f') { Ilr = 4.5; wt = mo.w * 0.6; tau = 3; }
    if (this.opt.load && Ilr) { wt = 0; tau = 0.3; }
    if (Ilr) {
      mo.w += (wt - mo.w) * Math.min(1, h / tau);
      const s = mo.dir ? Math.max(0, Math.min(2, 1 - mo.dir * mo.w)) : 1;
      mo.I = Math.min(Ilr * 1.15, Ilr * Math.min(1, s / 0.45) + 0.25);
    } else { mo.w -= mo.w * h / 2.5; if (Math.abs(mo.w) < 1e-4) mo.w = 0; mo.I = 0; }
    if (f) {
      if (mo.I > 1.1) f.heat += (mo.I * mo.I - 1.2) * h / 200; else f.heat = Math.max(0, f.heat - h * 0.1);
      if (f.heat >= 1 && !f.trip) { f.trip = true; f.heat = 1; this.say('FA1 vybavilo – motor přetížen', 'bad'); }
      f.heat = Math.min(1.2, f.heat);
    }
  }
  events() {
    const p = this.prev;
    for (const [id, d] of Object.entries(this.d)) {
      if ('pos' in d) {
        const s = d.pos > NO_ON ? 1 : d.pos < NC_OFF ? 0 : p[id] || 0;
        if (s !== (p[id] || 0)) this.say(id + (s ? ' přitáhl' : ' odpadl'), s ? 'on' : '');
        p[id] = s;
      }
      if ('on' in d && this.task.devs[id] && this.task.devs[id].t === 'lamp' && d.on !== !!p[id]) { if (d.on) this.say('Svítí ' + (this.task.devs[id].role || id), ''); p[id] = d.on; }
    }
    const mo = this.d.M, m = mo.mode + mo.dir;
    if (m !== p.mode) {
      const dir = (this.task.dirNames || { 1: 'vpravo', '-1': 'vlevo' })[mo.dir], yd = this.task.devs.XM && this.task.devs.XM.n === 6;
      const txt = { D: yd ? 'Motor v trojúhelníku (400 V na vinutí)' : 'Motor pod napětím – otáčí se ' + dir, Y: 'Motor v hvězdě (230 V na vinutí)', '2f': 'Motor jen na 2 fázích!', off: 'Motor bez napětí', open: 'Vinutí nezapojena – motor bez proudu' }[mo.mode];
      if (p.mode !== undefined) this.say(txt, mo.mode === '2f' ? 'bad' : mo.mode === 'off' ? '' : 'on');
      p.mode = m;
    }
  }

  /* vizualizace pro 3D – vodiče a svorky */
  viz() {
    const st = this.int.map(e => LOAD[e.k] || WIND[e.k] ? 1 : cond(e.k, this.d[e.dev]) ? 1 : 0).join('') + this.supply + this.all.length;
    if (st === this.vkey) return this.vres;
    const n = this.terms.length, E = [];
    this.all.forEach(w => E.push({ a: this.tix[w.a], b: this.tix[w.b], t: 's', on: true, p: !!w.pw }));
    const nw = E.length;
    this.int.forEach(e => E.push({ a: e.ia, b: e.ib, t: LOAD[e.k] ? 'l' : WIND[e.k] ? 'w' : 's', on: !LOAD[e.k] && !WIND[e.k] && cond(e.k, this.d[e.dev]), p: e.pw }));
    const T = k => this.tix['XS:' + k];
    const hi = this.task.ctrlPh === '*' ? ['L1', 'L2', 'L3'] : [this.task.ctrlPh];
    const r = this.supply ? vizSolve(n, E, hi.map(T), [T('N')], ['L1', 'L2', 'L3'].map(T)) : { pot: new Uint8Array(n), flow: new Int8Array(E.length) };
    this.vres = { pot: r.pot, wflow: r.flow.slice(0, nw), iflow: r.flow.slice(nw) };
    this.vkey = st; return this.vres;
  }
  /* vizualizace pro schéma */
  /* real = schéma ukazuje jen to, co je opravdu zapojené: úsek sítě vede, jen když jsou všechny její svorky propojené vodiči */
  vizSheet(g, real) {
    const st = this.int.map(e => cond(e.k, this.d[e.dev]) ? 1 : 0).join('') + this.supply + g.n + (real ? 'r' + this.wver : '');
    if (g.vkey === st) return g.vres;
    const done = new Map();
    const realized = r => {
      if (!real) return true; if (done.has(r)) return done.get(r);
      const ts = [...(g.termAt.get(r) || [])].filter(t => this.tix[t] !== undefined), n0 = ts.length ? this.net[this.tix[ts[0]]] : 0;
      const ok = ts.every(t => this.net[this.tix[t]] === n0); done.set(r, ok); return ok;
    };
    const E = g.segs.map(s => ({ a: s.a, b: s.b, t: 's', on: !!s.bus || realized(g.netOfPt(s.a)), p: s.pw || !!s.bus }));
    g.ends.forEach(({ el, a, b }) => {
      const d = this.d[el.dev] || {};
      E.push({ a, b, t: LOAD[el.k] ? 'l' : WIND[el.k] ? 'w' : 's', on: LOAD[el.k] || WIND[el.k] ? false : cond(el.k, d), p: !!el.pw });
    });
    const r = this.supply ? vizSolve(g.n, E, [g.busPt(this.task.ctrlPh)].filter(x => x >= 0), [g.busPt('N')].filter(x => x >= 0), ['L1', 'L2', 'L3'].map(b => g.busPt(b))) : { pot: new Uint8Array(g.n), flow: new Int8Array(E.length) };
    g.vres = { pot: r.pot, sflow: r.flow.slice(0, g.segs.length), eflow: r.flow.slice(g.segs.length) };
    g.vkey = st; return g.vres;
  }
}

/* ---------- kontrola zapojení ---------- */
function check(task, user, power, sig) {
  if (sig === undefined) sig = true;
  const ok = k => (power || !isPower(task, k)) && (sig || !isSignal(task, k));
  const ref = task.refNets.map(s => s.filter(ok)).filter(s => s.length > 1);
  const all = new Set(); ref.forEach(s => s.forEach(k => all.add(k))); user.forEach(w => { all.add(w.a); all.add(w.b); });
  const keys = [...all], ix = {}; keys.forEach((k, i) => ix[k] = i);
  const uf = UF(keys.length); user.forEach(w => uf.u(ix[w.a], ix[w.b]));
  const refOf = {}; ref.forEach((s, i) => s.forEach(k => refOf[k] = i));
  const missing = [], wrong = [], badT = new Set();
  ref.forEach(s => {
    const groups = {}; s.forEach(k => { const r = uf.f(ix[k]); (groups[r] = groups[r] || []).push(k); });
    const gl = Object.values(groups);
    if (gl.length > 1) { missing.push(gl); s.forEach(k => badT.add(k)); }
  });
  const users = {}; keys.forEach(k => { const r = uf.f(ix[k]); (users[r] = users[r] || []).push(k); });
  Object.values(users).forEach(u => {
    if (u.length < 2) return;
    const by = {}; u.forEach(k => { const r = refOf[k] !== undefined ? 'r' + refOf[k] : 'x' + k; (by[r] = by[r] || []).push(k); });
    const gl = Object.values(by);
    if (gl.length > 1) { wrong.push(gl); u.forEach(k => badT.add(k)); }
  });
  return { ok: !missing.length && !wrong.length, missing, wrong, badT: [...badT], wires: user.length };
}
/* kontrola s tolerancí orientace: u souměrných prvků (kontakty, tlačítka, cívka, signálka, póly) nezáleží,
   která svorka je vstup a která výstup – zkusíme je prohodit; když pak zapojení sedí, je správně, jen „obráceně“ */
const SWAP_K = { no: 1, nc: 1, bno: 1, bnc: 1, olnc: 1, olno: 1, lamp: 1, coil: 1, kmm: 1, olm: 1, fuse: 1 };
function checkOriented(task, user, power, sig) {
  const base = check(task, user, power, sig);
  if (base.ok) return Object.assign(base, { swapped: [] });
  const els = [];
  Object.entries(task.devs).forEach(([id, s]) => internals(id, s).forEach(e => { if (SWAP_K[e.k] && e.ta !== '*' && e.tb !== '*') els.push(e); }));
  const map = (sw) => { const m = {}; sw.forEach(e => { m[e.a] = e.b; m[e.b] = e.a; }); return user.map(w => ({ a: m[w.a] || w.a, b: m[w.b] || w.b })); };
  const score = c => c.badT.length + 3 * (c.missing.length + c.wrong.length);
  let sw = [], cur = base, best = score(base);
  for (let it = 0; it < 40 && !cur.ok; it++) {
    const bad = new Set(cur.badT); let pick = null, pc = null, ps = best;
    els.forEach(e => {
      if (!bad.has(e.a) && !bad.has(e.b)) return;
      const nsw = sw.includes(e) ? sw.filter(x => x !== e) : sw.concat([e]), c = check(task, map(nsw), power, sig), sc = score(c);
      if (sc < ps) { ps = sc; pick = nsw; pc = c; }
    });
    if (!pick) break;
    sw = pick; cur = pc; best = ps;
  }
  if (!sw.length) return Object.assign(base, { swapped: [] });
  return Object.assign(cur, { swapped: sw.map(e => ({ dev: e.dev, ta: e.ta, tb: e.tb, a: e.a, b: e.b })) });
}
/* funkční test: stejné reakce na tlačítka jako vzorové zapojení */
function funcTest(task, user, extra, sig) {
  if (sig === undefined) sig = true;
  const run = wires => {
    const e = new Engine(task); e.setWires(wires.u, wires.x); e.say = () => { };
    const snap = () => Object.keys(task.devs).filter(id => task.devs[id].t === 'km' || (sig && task.devs[id].t === 'lamp')).map(id => (e.d[id].coil || e.d[id].on) ? 1 : 0).join('') + e.d.M.mode + e.d.M.dir;
    const out = []; e.step(0.4); out.push(snap());
    for (const a of task.test) {
      if (a === 'trip') { e.d.FA1.trip = true; e.step(0.5); out.push(snap()); e.d.FA1.trip = false; e.d.FA1.heat = 0; e.step(0.3); continue; }
      const [dev, hold, wait] = a;
      e.press(dev, true); e.step(hold); out.push(snap()); e.press(dev, false); e.step(wait); out.push(snap());
    }
    return out;
  };
  const a = run({ u: task.refWires, x: [] }), b = run({ u: user, x: extra });
  return a.every((s, i) => s === b[i]);
}

G.Eng = { Engine, internals, termList, isPower, isSignal, sheetGraph, vizSolve, check, checkOriented, funcTest, cond, NO_ON, NC_OFF, LOAD, WIND };
if (typeof module !== 'undefined') module.exports = G.Eng;
})(typeof window !== 'undefined' ? window : globalThis);
