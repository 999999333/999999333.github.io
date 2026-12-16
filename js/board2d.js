/* 2D zapojovací pole: čelní pohled na desku, vodiče vedené v kabelových žlabech (přehledně, bez křížení přes přístroje),
   tažení vodičů ze svorky na svorku, animace směru proudu, zvýraznění vodiče i celé sítě. */
(function (G) {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const WCOL = PARTS.WCOL;
const [X0, PX1, YB, YT] = PARTS.PLATE, X1 = PX1 + 9;
const RAILS = PARTS.RAILS;
const f2 = v => Math.round(v * 100) / 100;
const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
const txt = (x, y, s, cls, parent, anchor) => { const t = el('text', { x: f2(x), y: f2(-y), class: cls, 'text-anchor': anchor || 'middle' }, parent); t.textContent = s; return t; };

function rounded(pts, r) {
  let d = `M${f2(pts[0][0])} ${f2(-pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1];
    const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by), rr = Math.min(r, l1 / 2, l2 / 2);
    if (rr < 0.01) { d += ` L${f2(bx)} ${f2(-by)}`; continue; }
    const p1 = [bx - (bx - ax) / l1 * rr, by - (by - ay) / l1 * rr], p2 = [bx + (cx - bx) / l2 * rr, by + (cy - by) / l2 * rr];
    d += ` L${f2(p1[0])} ${f2(-p1[1])} Q${f2(bx)} ${f2(-by)} ${f2(p2[0])} ${f2(-p2[1])}`;
  }
  const e = pts[pts.length - 1]; return d + ` L${f2(e[0])} ${f2(-e[1])}`;
}

const segDist = (p, A, B) => { const dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p.x - A[0]) * dx + (p.y - A[1]) * dy) / L)); return Math.hypot(p.x - A[0] - t * dx, p.y - A[1] - t * dy); };
/* odstraní zdvojené body a body uprostřed rovného úseku */
function clean(P) {
  const q = P.filter((p, i) => !i || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 0.01);
  return q.filter((p, i) => i === 0 || i === q.length - 1 || Math.abs((p[0] - q[i - 1][0]) * (q[i + 1][1] - p[1]) - (p[1] - q[i - 1][1]) * (q[i + 1][0] - p[0])) > 1e-6).map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
}
class Board2D {
  constructor(host, cb) {
    this.host = host; this.cb = cb; this.tool = 'wire'; this.col = 'grey'; this.power = false; this.sig = true; this.free = false;
    this.vb = [X0, -YT, X1 - X0, YT - YB];
    const svg = this.svg = el('svg', { class: 'b2', viewBox: this.vb.join(' '), preserveAspectRatio: 'xMidYMid meet' });
    host.appendChild(svg);
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id: 'b2holes', width: 1.1, height: 1.1, patternUnits: 'userSpaceOnUse' }, defs);
    el('rect', { width: 1.1, height: 1.1, fill: '#b9bdbf' }, pat); el('rect', { x: 0.25, y: 0.25, width: 0.6, height: 0.6, fill: '#8e9497' }, pat);
    const rp = el('pattern', { id: 'b2rail', width: 2, height: 3.5, patternUnits: 'userSpaceOnUse', y: 0 }, defs);
    el('rect', { width: 2, height: 3.5, fill: '#d5d9dc' }, rp); el('rect', { x: 0.3, y: 1.45, width: 1.1, height: 0.6, rx: 0.2, fill: '#9aa1a6' }, rp);
    const gl = el('filter', { id: 'b2glow', x: '-1', y: '-1', width: '3', height: '3' }, defs); el('feGaussianBlur', { stdDeviation: 0.35 }, gl);
    this.gBg = el('g', {}, svg); this.gDev = el('g', {}, svg); this.gWire = el('g', { class: 'wires' }, svg); this.gTerm = el('g', {}, svg); this.gTop = el('g', { class: 'top' }, svg);
    this.tip = host.querySelector('.tip');
    this.bind();
  }

  /* ---------- sestavení ---------- */
  load(task) {
    this.task = task; this.wkey = ''; this.sel = null; this.cancel();
    if (task.view2d || this.v2d) this.resetView(); this.v2d = !!task.view2d;
    this.gBg.innerHTML = ''; this.gDev.innerHTML = ''; this.gWire.innerHTML = ''; this.gTerm.innerHTML = ''; this.gTop.innerHTML = '';
    el('rect', { x: X0 + 0.6, y: -YT + 0.4, width: PX1 - X0 - 1.2, height: YT - YB - 0.8, fill: 'url(#b2holes)', rx: 0.3 }, this.gBg);
    /* kabelové žlaby */
    PARTS.DUCTS.forEach(([x1, y1, x2, y2]) => el('rect', { x: x1, y: -y2, width: x2 - x1, height: y2 - y1, class: 'duct' }, this.gBg));
    RAILS.forEach(y => el('rect', { x: X0 + 1.2, y: -(y + 1.75), width: PX1 - X0 - 2.4, height: 3.5, fill: 'url(#b2rail)', stroke: '#9aa1a6', 'stroke-width': 0.05 }, this.gBg));
    this.mot = this.motor(PX1 + 4.6, -9.6);
    this.D = {}; this.TP = {};
    for (const [id, s] of Object.entries(task.devs)) this.device(id, s);
    this.applyVis();
  }
  device(id, s) {
    const L = this.task.layout[id]; if (!L) return;
    const g = el('g', { class: 'dev', 'data-dev': id, 'data-body': id, transform: `translate(${L.x} ${-L.y})` }, this.gDev);
    const ge = PARTS.geom(s), w = ge.w, h = ge.h, R = (x, y, ww, hh, a) => el('rect', Object.assign({ x: f2(x - ww / 2), y: f2(-(y + hh / 2)), width: f2(ww), height: f2(hh) }, a || {}), g);
    const d = { id, s, g, ge, parts: {} };
    if (s.t === 'km') {
      R(0, 0, w, h, { rx: 0.25, fill: '#2b2e31', class: 'body' });
      R(0, 2.85, 4.3, 0.5, { fill: '#202325' }); R(0, -2.85, 4.3, 0.5, { fill: '#202325' });
      R(0, 1.07, 4.1, 0.85, { fill: '#2fa84f' }); txt(-1.1, 0.95, 'TeSys', 'b2t tw tb', g); txt(1, 0.95, 'Schneider', 'b2t tw', g);
      R(0, -0.36, 4.1, 1.95, { fill: '#141618' });
      const tag = (x, y, k) => { R(x, y + 0.1, 0.5, 0.3, { rx: 0.06, fill: k === 'NO' ? '#1f7a3a' : '#a0302a' }); txt(x, y, k, 'b2t tw tb ttag', g); };
      tag(-0.55, 1.62, 'NO'); tag(0.55, 1.62, 'NC');
      if ((s.aux || []).length) {
        R(0, 0.05, 3.8, 2.9, { rx: 0.15, fill: '#4a4e52', stroke: '#222', 'stroke-width': 0.04 }); txt(1.5, -0.2, 'LADN', 'b2t tw tsm', g);
        s.aux.forEach(([a, b, k], i) => { const x = s.aux.length === 1 ? 0 : [-0.75, 0.75][i]; tag(x, 0.02, k.toUpperCase()); });
      } else { tag(-0.55, -1.98, 'NO'); tag(0.55, -1.98, 'NC'); }
      /* ukazatel sepnutí a oranžová kontrolka cívky – nad případnou nástavbou LADN, aby byly vždy vidět */
      if (!(s.aux || []).length) d.parts.flag = R(-1.1, -0.5, 1.1, 0.35, { fill: '#f2f2f2', stroke: '#111', 'stroke-width': 0.03 });
      d.parts.coil = el('circle', { cx: 1.55, cy: (s.aux || []).length ? 0.7 : 0.9, r: 0.22, fill: '#3a2a20', stroke: '#111', 'stroke-width': 0.03 }, g);
      R(1.5, -1.6, 1.3, 0.45, { fill: '#f4f1e2' }); txt(1.5, -1.72, id, 'b2t tk tb', g);
    } else if (s.t === 'ol') {
      R(0, 0, 8.4, 5.4, { fill: '#59616a', rx: 0.15 });
      R(0, 0, 7.4, 4.6, { fill: '#4b2c27', class: 'body', rx: 0.2 });
      el('circle', { cx: -1.6, cy: 0, r: 1.0, fill: '#d6d8d4' }, g); el('circle', { cx: -1.6, cy: 0, r: 0.22, fill: '#c8302a' }, g);
      d.parts.rs = R(0.8, 0, 1.2, 0.5, { fill: '#141414', 'data-reset': id, class: 'act' });
      d.parts.flag = R(0.8, 0.7, 0.5, 0.5, { fill: '#ff3a2a' });
      R(2.85, 0, 1.1, 1.8, { fill: '#f5f5f2' }); txt(2.85, 0.2, 'R100', 'b2t tk tb tsm', g); txt(2.85, -0.2, 'A', 'b2t tk tsm', g);
      [[-1.45, 'NO'], [1.45, 'NC']].forEach(([x, k]) => { R(x, 1.3, 0.5, 0.3, { rx: 0.06, fill: k === 'NO' ? '#1f7a3a' : '#a0302a' }); txt(x, 1.2, k, 'b2t tw tb ttag', g); });
      R(0.6, -0.85, 1.6, 0.4, { fill: '#f4f1e2' }); txt(0.6, -0.97, id, 'b2t tk tb', g);
    } else if (s.t === 'mcb1' || s.t === 'mcb3') {
      R(0, 0, w, h, { fill: '#f1f1ef', stroke: '#a8aaa8', 'stroke-width': 0.05, rx: 0.15, class: 'body' });
      R(0, 0, w, 4.6, { fill: '#e6e6e3' });
      txt(0, 1.75, 'E·T·N', 'b2t tk tb', g); txt(0, -1.8, s.t === 'mcb3' ? 'AZ-3-C16' : 'PL7-B6/1', 'b2t tk', g);
      d.parts.lev = R(0, 0.6, s.t === 'mcb3' ? 4.7 : 0.75, 1.0, { fill: s.t === 'mcb3' ? '#1c1c1c' : '#9aa0a6', rx: 0.1, 'data-mcb': id, class: 'act' });
      d.parts.ind = (s.t === 'mcb3' ? [-1.75, 0, 1.75] : [0]).map(x => R(x, -1.0, 0.45, 0.28, { fill: '#d42020' }));
      R(0, -2.9, 1.5, 0.42, { fill: '#f4f1e2' }); txt(0, -3.02, id, 'b2t tk tb', g);
    } else if (s.t === 'pb' || s.t === 'lamp') {
      R(0, 0, w, h, { fill: '#dcdfe1', stroke: '#a8aaa8', 'stroke-width': 0.05, rx: 0.15, class: 'body' });
      txt(0, 1.75, 'OEZ', 'b2t tblue tb', g);
      if (s.t === 'pb') {
        const c = s.col === 'red' ? '#d9262a' : s.col === 'black' ? '#202020' : '#2db34a';
        R(0, -0.45, 1.0, 1.0, { fill: '#f4f4f2', stroke: '#bbb', 'stroke-width': 0.03 });
        d.parts.btn = R(0, 0.9, 1.05, 0.95, { fill: c, rx: 0.1, stroke: '#0005', 'stroke-width': 0.06, 'data-press': id, class: 'act' });
        txt(0, 0.78, s.nc ? 'O' : 'I', 'b2t tw tb', g).setAttribute('pointer-events', 'none');
      } else {
        d.parts.glow = el('circle', { cx: 0, cy: -0.3, r: 1.0, fill: s.col, opacity: 0, filter: 'url(#b2glow)' }, g);
        d.parts.lens = R(0, 0.3, 1.05, 1.05, { fill: s.col, rx: 0.12, opacity: 0.45, stroke: '#0004', 'stroke-width': 0.05 });
      }
      R(0, -2.45, 1.5, 0.42, { fill: '#f4f1e2' }); txt(0, -2.57, id, 'b2t tk tb', g);
      txt(0, -1.65, s.role || (s.t === 'pb' ? 'MTX' : 'MSV'), 'b2t tk tsm', g);
    } else if (s.t === 'xs' || s.t === 'xm') {
      const list = PARTS.blockList(s);
      list.forEach((l, i) => {
        const x = (i - (list.length - 1) / 2) * 0.66, c = l === 'N' ? '#2f6fd0' : l === 'PE' ? '#2e9a3c' : '#9aa1a6';
        R(x, 0, 0.6, 4.8, { fill: c, stroke: '#0003', 'stroke-width': 0.03, class: i ? '' : 'body' });
        if (l === 'PE') R(x, 0.6, 0.62, 0.5, { fill: '#e8d21e' });
        txt(x, -0.08, l, 'b2t tk tb tsm', g);
      });
      if (!g.querySelector('.body')) g.firstChild.setAttribute('class', 'body');
      txt(0, 3.1, id + (s.t === 'xs' ? ' přívod 3×400/230 V' : ' motor'), 'b2t tk tb', g);
    }
    /* čísla svorek vedle šroubu (vodič vede svisle, takže popisek nezakryje) */
    const MAIN = { '1': '1L1', '3': '3L2', '5': '5L3', '2': '2T1', '4': '4T2', '6': '6T3' };
    if (s.t !== 'xs' && s.t !== 'xm') ge.T.forEach(T => txt(T.x + 0.3, T.y - 0.1 - (T.side > 0 ? -0.1 : 0.05), s.t === 'km' && MAIN[T.n] || T.n, 'b2t tnum ' + (s.t === 'km' || s.t === 'ol' ? 'tw' : 'tk'), g, 'start'));
    /* svorky */
    d.term = {};
    ge.T.forEach(T => {
      const k = id + ':' + T.n, x = L.x + T.x, y = L.y + T.y;
      this.TP[k] = { x, y, side: T.side, rail: L.y };
      const tg = el('g', { class: 'term', 'data-t': k, transform: `translate(${f2(x)} ${f2(-y)})` }, this.gTerm);
      el('circle', { r: 0.5, class: 'thit' }, tg); el('circle', { r: 0.25, class: 'tsc' }, tg); el('line', { x1: -0.17, y1: 0.1, x2: 0.17, y2: -0.1, class: 'tsl' }, tg);
      d.term[T.n] = tg;
    });
    this.D[id] = d;
  }
  motor(x, y) {
    const g = el('g', { class: 'mot', transform: `translate(${x} ${-y})` }, this.gBg);
    el('path', { d: 'M-5.6 -24.6 C -3 -22, -2 -12, 0 -3.6', class: 'mcab' }, g);
    el('path', { d: 'M-5.6 -24.6 C -3 -22, -2 -12, 0 -3.6', class: 'mflow' }, g);
    el('circle', { r: 3.7, class: 'mring' }, g);
    el('circle', { r: 3.4, fill: '#3d6e88', stroke: '#24485a', 'stroke-width': 0.12 }, g);
    el('circle', { r: 2.1, fill: '#e0e2e3' }, g);
    const rot = el('g', {}, g); el('rect', { x: -0.22, y: -2.0, width: 0.44, height: 1.6, fill: '#f2b705' }, rot); el('rect', { x: -0.22, y: 0.9, width: 0.44, height: 0.6, fill: '#15191b' }, rot);
    el('circle', { r: 0.35, fill: '#9aa' }, g);
    txt(0, -4.3, 'M 3~', 'b2t tk tb', g);
    return { g, rot, a: 0 };
  }
  applyVis() {
    const t = this.task;
    for (const [id, d] of Object.entries(this.D)) {
      const pw = d.s.t === 'mcb3' || d.s.t === 'xm', sg = t.sigDev && t.sigDev.has(id);
      d.hidden = (!this.power && pw) || (!this.sig && sg);
      d.g.style.display = d.hidden ? 'none' : '';
      for (const [n, tg] of Object.entries(d.term)) {
        const k = id + ':' + n, off = d.hidden || (!this.power && Eng.isPower(t, k)) || (!this.sig && Eng.isSignal(t, k));
        tg.style.display = d.hidden ? 'none' : ''; tg.classList.toggle('off', off);
      }
    }
    this.wkey = '';
  }
  setVis(power, sig) { this.power = power; this.sig = sig; if (this.task) this.applyVis(); }

  /* ---------- vedení vodičů ve žlabech ---------- */
  setWires(all, nUser) {
    const key = all.map(w => w.a + w.b + w.col + (w.r ? JSON.stringify(w.r) : '')).join('|') + nUser + this.power + this.sig;
    if (key === this.wkey) return; this.wkey = key; this.nUser = nUser;
    this.gWire.innerHTML = '';
    const vis = all.map((w, i) => i < nUser && this.TP[w.a] && this.TP[w.b] && !this.D[w.a.split(':')[0]].hidden && !this.D[w.b.split(':')[0]].hidden ? w : null);
    const R = PARTS.route(vis, this.TP);
    this.W = all.map((w, i) => {
      if (!vis[i] || !R[i]) return null;
      const pts = R[i].pts.map(p => p.slice()), d = rounded(pts, 0.35), dr = rounded(pts.slice().reverse(), 0.35);
      const g = el('g', { class: 'wire', 'data-w': i }, this.gWire);
      el('path', { d, class: 'wh' }, g);
      el('path', { d, class: 'wo' }, g);
      el('path', { d, class: 'wc', stroke: WCOL[w.col] || w.col || '#888' }, g);
      if (w.col === 'gy') el('path', { d, class: 'wc gy' }, g);
      const fl = el('path', { d, class: 'wf' }, g);
      return { g, fl, d, dr, w, pts, last: 0, cls: '' };
    });
    if (this.sel !== null && !this.W[this.sel]) this.sel = null;
    this.drawErr();
  }

  /* ---------- stav ---------- */
  update(eng, dt) {
    for (const d of Object.values(this.D)) {
      if (d.hidden) continue; const s = eng.d[d.id] || {}, p = d.parts;
      if (d.s.t === 'km') { if (p.flag) { p.flag.setAttribute('fill', s.pos > 0.5 ? '#1a8f3e' : '#f2f2f2'); p.flag.setAttribute('transform', `translate(0 ${f2(s.pos * 0.3)})`); } p.coil.setAttribute('fill', s.coil ? '#ff8a1a' : '#3a2a20'); }
      else if (d.s.t === 'ol') { p.flag.style.display = s.trip ? '' : 'none'; }
      else if (p.lev) { p.lev.setAttribute('transform', `translate(0 ${s.on ? 0 : 1.2})`); p.ind.forEach(r => r.setAttribute('fill', s.on ? '#d42020' : '#20a040')); }
      else if (p.btn) p.btn.setAttribute('transform', s.pr ? 'scale(0.9) translate(0 0.1)' : '');
      else if (p.lens) { p.lens.setAttribute('opacity', s.on ? 1 : 0.45); p.glow.setAttribute('opacity', s.on ? 0.9 : 0); }
    }
    this.setWires(eng.all, eng.user.length);
    const v = eng.viz();
    (this.W || []).forEach((o, i) => {
      if (!o) return;
      const f = v.wflow[i] || 0, pa = v.pot[eng.tix[o.w.a]] || 0;
      const sc = (pa & 7) && (pa & (pa - 1));
      const cls = 'wire' + (sc ? ' sc' : (pa & 7) ? ' live' : '') + (f ? ((pa & 7) ? ' fph' : ' fn') : '') + (o.w.pw ? ' pw' : '') + (this.sel === i ? ' sel' : '') + (this.hw === i ? ' hl' : '') + (o.err ? ' err' : '');
      if (cls !== o.cls) { o.cls = cls; o.g.setAttribute('class', cls); }
      if (f !== o.last) { o.last = f; o.fl.setAttribute('d', f === -1 ? o.dr : o.d); }
    });
    const m = this.mot, M = eng.d.M; m.g.classList.toggle('on', eng.supply && !['off', 'open'].includes(M.mode) && M.I > 0.02); m.a = (m.a + M.w * dt * 600) % 360; m.rot.setAttribute('transform', `rotate(${m.a.toFixed(1)})`);
  }

  /* výběr přístroje kliknutím – Delete ho pak odebere (ve volné stavbě) */
  selectDev(id, quiet) {
    this.svg.querySelectorAll('.dev.dsel').forEach(n => n.classList.remove('dsel'));
    this.selDev = id && this.D[id] ? id : null;
    if (this.selDev) this.D[id].g.classList.add('dsel');
    if (!quiet) this.cb.selectDev(this.selDev);
  }
  /* ---------- zvýraznění ---------- */
  highlight(h) {
    this.gTop.innerHTML = '';
    this.svg.querySelectorAll('.dev.hl').forEach(n => n.classList.remove('hl'));
    this.svg.classList.toggle('focus', !!h);
    (this.W || []).forEach(o => o && o.g.classList.remove('hl2'));
    if (!h) return;
    const terms = new Set(h.net || h.terms || (h.term ? [h.term] : []));
    terms.forEach(k => { const p = this.TP[k]; if (p && !this.D[k.split(':')[0]].hidden) el('circle', { cx: f2(p.x), cy: f2(-p.y), r: 0.55, class: 'ring' }, this.gTop); });
    if (h.dev && !h.terms && !h.net && this.D[h.dev]) this.D[h.dev].g.classList.add('hl');
    const inNet = o => h.net ? terms.has(o.w.a) && terms.has(o.w.b) : terms.has(o.w.a) || terms.has(o.w.b);
    (this.W || []).forEach(o => { if (o && (h.wire === o.g || inNet(o))) o.g.classList.add('hl2'); });
  }
  setErrors(list) { this.err = new Set(list || []); this.drawErr(); }
  drawErr() {
    const e = this.err || new Set();
    for (const [k, p] of Object.entries(this.TP)) { const tg = this.D[k.split(':')[0]].term[k.split(':')[1]]; tg.classList.toggle('bad', e.has(k)); }
    (this.W || []).forEach(o => { if (o) o.err = e.has(o.w.a) && e.has(o.w.b); });
  }

  /* ---------- myš ---------- */
  pt(ev) { const p = this.svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; const q = p.matrixTransform(this.svg.getScreenCTM().inverse()); return { x: q.x, y: -q.y }; }
  setVB() { this.svg.setAttribute('viewBox', this.vb.map(f2).join(' ')); }
  resetView() { this.vb = this.task && this.task.view2d ? this.task.view2d.slice() : [X0, -YT, X1 - X0, YT - YB]; this.setVB(); }
  bind() {
    const svg = this.svg; let drag = null, held = null;
    /* při zachyceném ukazateli (tažení) je ev.target celé svg – svorku hledáme podle polohy kurzoru */
    const under = ev => { const e = ev.clientX !== undefined && document.elementFromPoint(ev.clientX, ev.clientY); return e && svg.contains(e) ? e : ev.target; };
    const termOf = ev => { const tg = under(ev), t = tg && tg.closest && tg.closest('.term'); return t && !t.classList.contains('off') ? t.dataset.t : null; };
    svg.addEventListener('wheel', ev => {
      ev.preventDefault(); const p = this.pt(ev), k = ev.deltaY > 0 ? 1.15 : 1 / 1.15, vb = this.vb;
      const nw = Math.min(X1 - X0, Math.max(8, vb[2] * k)), s = nw / vb[2];
      vb[0] = p.x - (p.x - vb[0]) * s; vb[1] = -p.y - (-p.y - vb[1]) * s; vb[2] = nw; vb[3] *= s; this.setVB();
    }, { passive: false });
    /* dvojklik: na vodiči vrátí automatickou trasu (cíl bereme z posledního stisku – po prvním kliku se vodiče překreslí), jinde = celé pole */
    svg.addEventListener('dblclick', ev => {
      const lw = this.lastWire, i = lw && performance.now() - lw.t < 700 ? lw.i : null;
      if (i !== null) { if (this.W[i] && this.W[i].w.r) this.cb.reroute(i, null); else this.cb.status('Tento vodič má automatickou trasu – tažením úseku ji můžete upravit.'); return; }
      if (!ev.target.closest('.term,.wire,.act')) this.resetView();
    });
    svg.addEventListener('pointerdown', ev => {
      if (ev.button === 2) {
        if (this.wd) { this.cancel(); return; }
        drag = { kind: 'pan', right: true, x: ev.clientX, y: ev.clientY, vb: this.vb.slice(), moved: false }; this.rpanned = false; svg.setPointerCapture(ev.pointerId); return;
      }
      { const w0 = ev.target.closest('.wire'); this.lastWire = w0 ? { i: +w0.dataset.w, t: performance.now() } : null; }
      const t = termOf(ev), act = ev.target.closest('.act'), wire = ev.target.closest('.wire'), body = ev.target.closest('[data-body]');
      if (act && act.dataset.press) { held = act.dataset.press; this.cb.press(held, true); svg.setPointerCapture(ev.pointerId); return; }
      if (act && act.dataset.mcb) { this.cb.mcb(act.dataset.mcb); return; }
      if (act && act.dataset.reset) { this.cb.reset(); return; }
      if (this.tool === 'erase') {
        if (wire) this.cb.remove(+wire.dataset.w);
        else if (body && this.free) this.cb.removeDev(body.dataset.body);
        return;
      }
      if (t) {
        if (this.wd) { this.finish(t); return; }
        this.begin(t, ev); drag = { kind: 'wire', t, x: ev.clientX, y: ev.clientY }; svg.setPointerCapture(ev.pointerId); return;
      }
      if (this.wd) { this.cancel(); return; }
      if (wire) { drag = { kind: 'wseg', i: +wire.dataset.w, x: ev.clientX, y: ev.clientY, moved: false }; svg.setPointerCapture(ev.pointerId); return; }
      if (body && body.dataset.body !== 'XS') {
        const id = body.dataset.body, L = this.task.layout[id], p = this.pt(ev), ge = this.D[id].ge;
        const gh = el('g', { class: 'ghost', visibility: 'hidden', transform: `translate(${f2(L.x)} ${f2(-L.y)})` }, this.gTop.parentNode);
        el('rect', { x: f2(-ge.w / 2), y: f2(-ge.h / 2), width: f2(ge.w), height: f2(ge.h), rx: 0.2 }, gh); txt(0, 0, id, 'b2t tb', gh);
        drag = { kind: 'dev', id, dx: L.x - p.x, dy: L.y - p.y, moved: false, gh, x0: ev.clientX, y0: ev.clientY }; svg.setPointerCapture(ev.pointerId); return;
      }
      if (this.sel !== null) { this.sel = null; this.cb.select(null); }
      if (this.selDev) this.selectDev(null);
      drag = { kind: 'pan', x: ev.clientX, y: ev.clientY, vb: this.vb.slice() }; svg.setPointerCapture(ev.pointerId);
    });
    svg.addEventListener('pointermove', ev => {
      if (drag && drag.kind === 'pan') {
        if (drag.right && !drag.moved) { if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 4) return; drag.moved = this.rpanned = true; }
        const r = svg.getBoundingClientRect(), s = Math.max(this.vb[2] / r.width, this.vb[3] / r.height);
        this.vb[0] = drag.vb[0] - (ev.clientX - drag.x) * s; this.vb[1] = drag.vb[1] - (ev.clientY - drag.y) * s; this.setVB(); return;
      }
      if (drag && drag.kind === 'wseg') { this.dragSeg(drag, ev); return; }
      if (drag && drag.kind === 'dev') {
        const p = this.pt(ev), x = p.x + drag.dx, y = p.y + drag.dy, ry = RAILS.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a);
        if (!drag.moved && Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) < 5) return;
        drag.moved = true; drag.nx = Math.round(x * 10) / 10; drag.ny = ry + (this.task.devs[drag.id].t === 'ol' ? 0.4 : 0);
        drag.gh.setAttribute('transform', `translate(${drag.nx} ${-drag.ny})`); drag.gh.removeAttribute('visibility');
        drag.gh.classList.toggle('bad', !this.cb.fits(drag.id, drag.nx, drag.ny)); this.D[drag.id].g.classList.add('moving'); return;
      }
      const tEl = ev.target.closest && ev.target.closest('.term');
      const t = termOf(ev), wire = ev.target.closest && ev.target.closest('.wire'), dev = ev.target.closest && ev.target.closest('.dev');
      if (this.wd) this.drawPrev(this.pt(ev), t);
      const key = t ? 't' + t : wire ? 'w' + wire.dataset.w : dev ? 'd' + dev.dataset.dev : tEl ? 'o' : '';
      if (key !== this.hkey) {
        this.hkey = key; this.hw = wire ? +wire.dataset.w : null;
        if (t) { const h = { term: t, dev: t.split(':')[0] }; this.cb.hover(h); this.highlight({ terms: [t] }); this.showTip(ev, this.termLabel(t)); }
        else if (tEl) this.showTip(ev, tEl.dataset.t + ' – teď nedostupná (skrytá část)');
        else if (wire) { const w = this.W[+wire.dataset.w].w; this.cb.hover({ terms: [w.a, w.b], wire: true }); this.showTip(ev, 'Vodič ' + w.a + ' ↔ ' + w.b + (this.tool === 'erase' ? ' – klikněte pro smazání' : ' – klik = připnout (Delete smaže) · tažením posunete úsek' + (this.W[+wire.dataset.w].w.r ? ' · dvojklik = původní trasa' : '') + ' · pravé tl. = barva')); }
        else if (dev) { const id = dev.dataset.dev; this.cb.hover({ dev: id }); this.highlight({ dev: id }); this.showTip(ev, id + ' – ' + (this.task.devs[id].role || '') + (this.free && this.tool === 'erase' && id !== 'XS' ? ' – klikněte pro odebrání' : id !== 'XS' ? ' – tažením přesunete' : '')); }
        else { this.highlight(null); this.cb.hover(null); if (this.tip) this.tip.hidden = true; }
      } else if (this.tip && !this.tip.hidden) this.moveTip(ev);
    });
    const up = ev => {
      if (held) { this.cb.press(held, false); held = null; }
      if (drag && drag.kind === 'wire') {
        const t = ev && termOf(ev), moved = ev && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 6;
        if (t && t !== drag.t) this.finish(t);
        else if (moved && !t) this.cancel();
      }
      if (drag && drag.kind === 'wseg') {
        if (drag.moved) this.cb.reroute(drag.i, clean(drag.pts));
        else { const i = drag.i; this.sel = this.sel === i ? null : i; this.cb.select(this.sel === null ? null : this.W[i].w); }
      }
      if (drag && drag.kind === 'dev') { drag.gh.remove(); if (this.D[drag.id]) this.D[drag.id].g.classList.remove('moving'); if (drag.moved) this.cb.moveDev(drag.id, drag.nx, drag.ny); else this.selectDev(this.selDev === drag.id ? null : drag.id); }
      drag = null;
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', () => up(null));
    svg.addEventListener('pointerleave', () => { if (this.tip) this.tip.hidden = true; if (!drag) { this.hkey = ''; this.hw = null; this.highlight(null); this.cb.hover(null); } });
    svg.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      if (this.rpanned) { this.rpanned = false; return; }
      if (this.wd) { this.cancel(); return; }
      const wire = ev.target.closest('.wire'); if (wire && this.W[+wire.dataset.w]) { const w = this.W[+wire.dataset.w].w; this.cb.colorMenu(ev, [w.a, w.b]); }
    });
    svg.addEventListener('dragover', ev => { if (this.free) ev.preventDefault(); });
    svg.addEventListener('drop', ev => { if (!this.free) return; ev.preventDefault(); const k = ev.dataTransfer.getData('text/plain'), p = this.pt(ev); this.cb.addDev(k, p.x, p.y); });
    addEventListener('keydown', ev => { if (ev.key === 'Escape') this.cancel(); });
  }
  /* ruční posun úseku vodiče kolmo na jeho směr; koncové úseky dostanou nový lom, aby vodič zůstal na svorce */
  dragSeg(dr, ev) {
    const o = this.W[dr.i]; if (!o) return;
    if (!dr.moved) {
      if (Math.hypot(ev.clientX - dr.x, ev.clientY - dr.y) < 5) return;
      if (dr.i >= this.nUser) { this.cb.status('Tento vodič patří ke skryté silové části – jeho trasu nelze měnit.'); dr.kind = 'none'; return; }
      const p = this.pt(ev), P = o.pts.map(q => q.slice());
      let k = 0, best = 1e9;
      for (let j = 0; j < P.length - 1; j++) { const d = segDist(p, P[j], P[j + 1]); if (d < best) { best = d; k = j; } }
      const stub = (A, B) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, t = Math.min(0.5, L / 3); return [A[0] + (B[0] - A[0]) / L * t, A[1] + (B[1] - A[1]) / L * t]; };
      if (k === 0) { const a = stub(P[0], P[1]); P.splice(1, 0, a, a.slice()); k = 2; }
      if (k === P.length - 2) { const b = stub(P[P.length - 1], P[P.length - 2]); P.splice(P.length - 1, 0, b.slice(), b); }
      dr.pts = P; dr.k = k; dr.hor = Math.abs(P[k + 1][0] - P[k][0]) >= Math.abs(P[k + 1][1] - P[k][1]); dr.moved = true;
      this.svg.classList.add('wdrag'); o.g.classList.add('wsel');
    }
    const p = this.pt(ev), P = dr.pts, k = dr.k, v = Math.round((dr.hor ? p.y : p.x) * 10) / 10;
    if (dr.hor) { P[k][1] = v; P[k + 1][1] = v; } else { P[k][0] = v; P[k + 1][0] = v; }
    const d = rounded(P, 0.35); o.g.querySelectorAll('path').forEach(n => n.setAttribute('d', d));
  }
  termLabel(k) {
    const n = k.split(':')[1], kind = { '13': 'NO', '14': 'NO', '21': 'NC', '22': 'NC', '11': 'NC', '12': 'NC', '33': 'NO', '34': 'NO', '53': 'NO', '54': 'NO', '61': 'NC', '62': 'NC', '95': 'NC', '96': 'NC', '97': 'NO', '98': 'NO', A1: 'cívka', A2: 'cívka', X1: 'signálka', X2: 'signálka' }[n];
    return k + (kind ? ' (' + kind + ')' : '') + (this.tool === 'erase' ? '' : this.wd ? (this.wd.t === k ? ' – začátek vodiče' : ' – pusťte / klikněte: konec vodiče') : ' – táhněte na jinou svorku');
  }
  begin(t) {
    this.wd = { t };
    const p = this.TP[t];
    this.prev = el('path', { class: 'prev', stroke: WCOL[this.col] }, this.gTop.parentNode);
    this.startRing = el('circle', { cx: f2(p.x), cy: f2(-p.y), r: 0.6, class: 'start' }, this.gTop.parentNode);
    this.svg.classList.add('drawing');
    this.cb.status('Vodič z ' + t + ' → pusťte nebo klikněte na cílovou svorku. Esc / pravé tlačítko zruší.', true);
  }
  drawPrev(p, t) {
    const A = this.TP[this.wd.t], B = t ? this.TP[t] : p;
    const my = (A.y + B.y) / 2;
    this.prev.setAttribute('d', `M${f2(A.x)} ${f2(-A.y)} C ${f2(A.x)} ${f2(-(A.y + A.side * 2))}, ${f2(B.x)} ${f2(-(t ? B.y + B.side * 2 : my))}, ${f2(B.x)} ${f2(-B.y)}`);
    this.prev.classList.toggle('snap', !!t && t !== this.wd.t);
  }
  finish(t) { const a = this.wd.t; this.cancel(); if (a !== t) this.cb.add(a, t); }
  cancel() {
    if (!this.wd) return; this.wd = null;
    if (this.prev) this.prev.remove(); if (this.startRing) this.startRing.remove(); this.prev = this.startRing = null;
    this.svg.classList.remove('drawing'); this.cb.status('');
  }
  showTip(ev, s) { if (!this.tip) return; this.tip.textContent = s; this.tip.hidden = false; this.moveTip(ev); }
  moveTip(ev) { const r = this.host.getBoundingClientRect(); this.tip.style.transform = `translate(${ev.clientX - r.left + 14}px,${ev.clientY - r.top + 16}px)`; }
}
G.Board2D = Board2D; G.WCOL = WCOL;
})(window);
