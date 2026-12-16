/* 2D schéma podle předlohy: vodorovné řádky, sběrnice nahoře, živé obarvení a směr proudu */
(function (G) {
'use strict';
const f1 = v => Math.round(v * 10) / 10;
const T = (x, y, s, c, a) => `<text x="${f1(x)}" y="${f1(y)}" class="${c || ''}"${a ? ` text-anchor="${a}"` : ''}>${s}</text>`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function sym(e, L) {
  const c = L / 2, k = e.k; let s = '', l1 = c - 14, l2 = c + 14;
  const blade = `<line class="bl" x1="${c - 14}" y1="0" x2="${c + 16}" y2="0"/>`;
  switch (k) {
    case 'no': case 'kmm': case 'bno': case 'olno':
      s = blade;
      if (k === 'kmm') s += `<path class="sy" d="M${c + 14} -5a5 5 0 0 1 0 10"/>`;
      break;
    case 'nc': case 'bnc': case 'olnc':
      s = `<path class="sy" d="M${c + 14} 0v9"/>` + blade; break;
    case 'coil': l1 = c - 13; l2 = c + 13; s = `<rect class="coil" x="${c - 13}" y="-22" width="26" height="44"/>`; break;
    case 'lamp': l1 = c - 13; l2 = c + 13; s = `<circle class="lamp" cx="${c}" cy="0" r="13"/><path class="sy" d="M${c - 9.2} -9.2l18.4 18.4M${c + 9.2} -9.2l-18.4 18.4"/>`; break;
    case 'fuse': l1 = c - 18; l2 = c + 18; s = `<rect class="sy" x="${c - 18}" y="-6" width="36" height="12"/><line class="sy" x1="${c - 18}" y1="0" x2="${c + 18}" y2="0"/>`; break;
    case 'olm': l1 = c - 16; l2 = c + 16; s = `<rect class="sy" x="${c - 16}" y="-9" width="32" height="18"/><path class="sy" d="M${c - 16} 0h8v-5h16v5h8"/>`; break;
    case 'wind': l1 = c - 30; l2 = c + 30; s = `<rect class="wnd" x="${c - 30}" y="-7" width="60" height="14"/>`; break;
  }
  if (k === 'bno' || k === 'bnc') s += `<g class="hd"><path class="dsh" d="M${c} -3V-15"/><path class="sy act" d="M${c - 8} -22h16M${c - 3} -22v8M${c + 3} -22v8"/></g>`;
  if (k === 'olno' || k === 'olnc') s += `<path class="sy" d="M${c - 12} -12h5v-6h6v6h5"/>`;
  return { s, l1, l2 };
}

function build(task, host, opt, cb) {
  const sh = task.sheet, power = opt.power, sig = opt.sig !== false, g = Eng.sheetGraph(sh, power, sig), P = g.P;
  const use = it => (power || !it.pw) && (sig || !it.sg);
  let ym = 0; sh.wires.filter(use).forEach(w => w.p.forEach(q => ym = Math.max(ym, q[1]))); sh.els.filter(use).forEach(e => ym = Math.max(ym, e.p[1], e.p[3])); sh.texts.filter(use).forEach(t => ym = Math.max(ym, t.y));
  const x0 = sh.vb ? sh.vb[0] : power ? 0 : 250, W = sh.vb ? sh.vb[2] : power ? 1200 : 950, H = sh.vb ? sh.vb[3] : ym + 50;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" class="sch">`;
  s += `<rect class="sheet" x="${x0}" y="0" width="${W}" height="${H}"/>`;
  s += T(x0 + 18, 24, esc(sh.title), 'stitle');
  /* úseky vodičů */
  const segNet = g.segs.map(q => g.netOfPt(q.a));
  s += '<g class="ncol"></g>';
  g.segs.forEach((q, i) => {
    const [a, b] = [P[q.a], P[q.b]], cls = 'w' + (q.bus ? ' b' + q.bus : '') + (q.pw ? ' pw' : '');
    s += `<line class="${cls}" data-s="${i}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
  });
  /* širší neviditelná zóna pro najetí a pravé tlačítko na spoji */
  g.segs.forEach((q, i) => { if (q.bus) return; const [a, b] = [P[q.a], P[q.b]]; s += `<line class="shit" data-hs="${i}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`; });
  sh.dashes.filter(use).forEach(d => s += `<line class="${d.cls === 'pe' ? 'pe' : 'dsh'}" x1="${d.p[0]}" y1="${d.p[1]}" x2="${d.p[2]}" y2="${d.p[3]}"/>`);
  /* prvky */
  g.ends.forEach(({ el, a, b }, i) => {
    if (el.k === 'windh') return;
    const [x1, y1, x2, y2] = el.p, L = Math.hypot(x2 - x1, y2 - y1), ang = Math.round(Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI);
    const { s: body, l1, l2 } = sym(el, L);
    const ta = el.ta || el.dev + ':' + el.a, tb = el.tb || el.dev + ':' + el.b;
    const press = el.k === 'bno' || el.k === 'bnc';
    s += `<g class="el${press ? ' btn' : ''}" data-e="${i}" data-dev="${el.dev}" data-ta="${ta}" data-tb="${tb}"${press ? ` data-press="${el.dev}"` : ''} transform="translate(${x1} ${y1}) rotate(${ang})">`;
    if (press) s += `<rect class="hit" x="${L / 2 - 26}" y="-30" width="52" height="42"/>`;
    s += `<line class="w ld" data-p="${a}" x1="0" y1="0" x2="${l1}" y2="0"/><line class="w ld" data-p="${b}" x1="${l2}" y1="0" x2="${L}" y2="0"/>${body}</g>`;
    /* popisky */
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, h = y1 === y2, num = t => /^\d+$/.test(t) && el.tn !== false;
    let lab = '';
    if (h) {
      if (el.k === 'coil') lab = T(cx, cy + 4, el.dev, 'cl', 'middle') + (el.sub ? T(cx, cy + 17, el.sub, 'cl2', 'middle') : '') + T(cx - 18, cy - 27, 'A1', 'tn', 'end') + T(cx + 18, cy - 27, 'A2', 'tn') + (el.cr ? T(cx + 2, cy + 40, el.cr, 'cr', 'middle') : '');
      else if (el.k === 'lamp') lab = T(cx, cy - 20, task.devs[el.dev].role, 'lab', 'middle');
      else if (press) lab = (el.role ? T(cx + 12, cy - 38, el.role, 'lab ' + el.lc) : '') + T(cx + 12, cy - 26, el.lab, 'lab ' + el.lc);
      else if (el.k === 'fuse') lab = '';
      else lab = el.k[0] === 'o' ? T(cx + 4, cy + 32, el.lab, 'lab', 'middle') : T(cx, cy - 14, (el.ty ? el.ty + '  ' : '') + el.lab, 'lab', 'middle');
      if (num(el.a)) lab += T(x1 + 9, cy + 15, el.a, 'tn', 'middle');
      if (num(el.b)) lab += T(x2 - 9, cy + 15, el.b, 'tn', 'middle');
    } else {
      if (el.k === 'fuse' && el.lab) lab = T(cx + 14, cy + 5, el.lab, 'lab');
      if (el.k === 'kmm') lab = T(cx - 7, y1 + 12, el.a, 'tn', 'end') + T(cx - 7, y2 - 4, el.b, 'tn', 'end');
      if (el.k === 'wind') lab = T(cx - 10, y1 + 14, el.a, 'tn', 'end') + T(cx - 10, y2 - 6, el.b, 'tn', 'end');
    }
    s += `<g class="lb" data-dev="${el.dev}" data-ta="${ta}" data-tb="${tb}">${lab}</g>`;
  });
  /* uzlové tečky */
  for (let i = 0; i < g.n; i++) if (g.deg[i] >= 3) s += `<circle class="dot" data-p="${i}" cx="${P[i][0]}" cy="${P[i][1]}" r="3.4"/>`;
  sh.circles.filter(use).forEach(c => {
    if (c.m3) s += `<circle class="motor" cx="${c.cx}" cy="${c.cy}" r="${c.r}"/>` + T(c.cx, c.cy - 1, 'M', 'mot', 'middle') + T(c.cx, c.cy + 18, '3~', 'mot2', 'middle') +
      `<g class="rot" data-cx="${c.cx}" data-cy="${c.cy}"><path class="arr" d="M${c.cx + c.r + 8} ${c.cy}a${c.r + 8} ${c.r + 8} 0 0 1 -${c.r + 8} ${c.r + 8}"/><path class="arrh" d="M${c.cx - 6} ${c.cy + c.r + 2}l8 6l-8 6z"/></g>`;
    if (c.box) { const [a, b, cc, d] = c.box; s += `<rect class="mbox" x="${a}" y="${b}" width="${cc - a}" height="${d - b}" rx="5"/>` + T(cc + 6, b + 16, 'M 3~', 'mot2') + `<g class="rot" data-cx="${cc + 22}" data-cy="${b + 40}"><path class="arr" d="M${cc + 36} ${b + 40}a14 14 0 0 1 -14 14"/><path class="arrh" d="M${cc + 19} ${b + 50}l7 4l-7 4z"/></g>`; }
  });
  sh.texts.filter(use).forEach(t => s += T(t.x, t.y, esc(t.str), t.cls, t.anc));
  sh.rnum.filter(r => sig || !r[2]).forEach(([y, n]) => s += T(290, y - 5, n, 'rn', 'end'));
  s += `<g class="flows"></g></svg>`;
  host.innerHTML = s;

  const svg = host.firstChild, fl = svg.querySelector('.flows');
  const segEls = [...svg.querySelectorAll('line[data-s]')], leadEls = [...svg.querySelectorAll('.ld')], dots = [...svg.querySelectorAll('.dot')];
  const els = [...svg.querySelectorAll('g.el')].map(n => ({ n, e: g.ends[+n.dataset.e], bl: n.querySelector('.bl'), hd: n.querySelector('.hd'), last: '' }));
  const rots = [...svg.querySelectorAll('.rot')];
  /* překryvné čáry pro animaci proudu */
  const fx = g.segs.map(() => { const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); l.setAttribute('class', 'fx'); fl.appendChild(l); return { l, last: 0 }; });
  const ptCls = new Array(g.n).fill(null);

  /* interakce */
  const segEl = t => { const h = t.closest('line[data-hs]'); return h ? { dataset: { s: h.dataset.hs } } : t.closest('line[data-s]'); };
  let held = null;
  const rel = () => { if (held) { cb.press(held, false); held = null; } };
  svg.addEventListener('pointerdown', ev => { const p = ev.target.closest('[data-press]'); if (p) { held = p.dataset.press; cb.press(held, true); ev.preventDefault(); } });
  svg.addEventListener('pointerup', rel); svg.addEventListener('pointerleave', () => { rel(); cb.hover(null); }); svg.addEventListener('pointercancel', rel);
  let lastHover = '';
  svg.addEventListener('pointerover', ev => {
    const e = ev.target.closest('[data-ta]'), sg = segEl(ev.target);
    let h = null, key = '';
    if (e) { h = { dev: e.dataset.dev, terms: [e.dataset.ta, e.dataset.tb].filter(t => !t.endsWith(':*')) }; key = 'e' + e.dataset.ta; }
    else if (sg) { const r = segNet[+sg.dataset.s], ts = g.termAt.get(r); h = { net: ts ? [...ts] : [] }; key = 's' + r; }
    if (key !== lastHover) { lastHover = key; cb.hover(h); mark(h, true); }
  });

  /* zoom kolečkem, posun tažením pravým tlačítkem, dvojklik na prázdné místo = celé schéma */
  const VB0 = svg.getAttribute('viewBox').split(' ').map(Number), vb = VB0.slice();
  const setVB = () => svg.setAttribute('viewBox', vb.map(v => +v.toFixed(2)).join(' '));
  const spt = ev => { const m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 }; const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()); return { x: p.x, y: p.y }; };
  svg.addEventListener('wheel', ev => {
    ev.preventDefault();
    const k = Math.exp(ev.deltaY * 0.0015), p = spt(ev), nw = Math.min(VB0[2] * 1.5, Math.max(VB0[2] / 12, vb[2] * k)), s = nw / vb[2];
    vb[0] = p.x - (p.x - vb[0]) * s; vb[1] = p.y - (p.y - vb[1]) * s; vb[2] = nw; vb[3] *= s; setVB();
  }, { passive: false });
  let pan = null, panned = false;
  svg.addEventListener('pointerdown', ev => {
    if (ev.button !== 2 && !(ev.button === 0 && !ev.target.closest('[data-press],[data-ta],line[data-s],line[data-hs],.ld,.el'))) return;
    pan = { x: ev.clientX, y: ev.clientY, vb: vb.slice(), moved: false }; panned = false; svg.setPointerCapture(ev.pointerId);
  });
  svg.addEventListener('pointermove', ev => {
    if (!pan) return;
    if (!pan.moved && Math.hypot(ev.clientX - pan.x, ev.clientY - pan.y) < 4) return;
    pan.moved = panned = true; svg.style.cursor = 'grabbing';
    const r = svg.getBoundingClientRect(), s = Math.max(vb[2] / r.width, vb[3] / r.height);
    vb[0] = pan.vb[0] - (ev.clientX - pan.x) * s; vb[1] = pan.vb[1] - (ev.clientY - pan.y) * s; setVB();
  });
  const endPan = () => { pan = null; svg.style.cursor = ''; };
  svg.addEventListener('pointerup', endPan); svg.addEventListener('pointercancel', endPan);
  svg.addEventListener('dblclick', ev => { if (!ev.target.closest('[data-press]')) { vb.splice(0, 4, ...VB0); setVB(); } });
  svg.addEventListener('contextmenu', ev => {
    if (panned) { ev.preventDefault(); panned = false; return; }
    const sg = segEl(ev.target), ld = ev.target.closest('.ld'); let ts = null;
    if (sg) ts = g.termAt.get(segNet[+sg.dataset.s]);
    else if (ld) ts = g.termAt.get(g.netOfPt(+ld.dataset.p));
    if (!ts || !cb.colorMenu) return;
    ev.preventDefault(); cb.colorMenu(ev, [...ts].filter(t => !t.endsWith(':*')));
  });
  const ncol = svg.querySelector('.ncol');
  function colors(list) {
    ncol.innerHTML = '';
    list.forEach(({ terms, col }) => {
      const roots = new Set(); terms.forEach(t => { for (const [r, set] of g.termAt) if (set.has(t)) roots.add(r); });
      g.segs.forEach((q, i) => { if (!roots.has(segNet[i])) return; const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); const [a, b] = [P[q.a], P[q.b]];
        l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]); l.setAttribute('stroke', PARTS.WCOL[col] || col); ncol.appendChild(l); });
    });
  }
  function mark(h, own) {
    svg.querySelectorAll('.hl').forEach(n => n.classList.remove('hl'));
    if (!h) return;
    let terms = h.net || h.terms || (h.term ? [h.term] : []);
    if (h.dev && !h.term && !h.terms) svg.querySelectorAll(`[data-dev="${h.dev}"]`).forEach(n => n.classList.add('hl'));
    if (h.term) svg.querySelectorAll(`[data-ta="${h.term}"],[data-tb="${h.term}"]`).forEach(n => n.classList.add('hl'));
    if (h.net || h.term) {
      const roots = new Set(); terms.forEach(t => { for (const [r, set] of g.termAt) if (set.has(t)) roots.add(r); });
      segEls.forEach((l, i) => { if (roots.has(segNet[i])) l.classList.add('hl'); });
    }
    if (h.terms && !h.net && own) svg.querySelectorAll(`g.el[data-ta="${h.terms[0]}"]`).forEach(n => n.classList.add('hl'));
  }
  function errors(set) {
    els.forEach(o => { const t = o.n.dataset; o.n.classList.toggle('err', set.has(t.ta) || set.has(t.tb)); });
  }

  function update(eng, dt, live, real) {
    const v = live ? eng.vizSheet(g, real) : null;
    const pc = i => {
      if (!v) return '';
      const p = v.pot[i];
      if (p & 7) { const ph = p & 1 ? 1 : p & 2 ? 2 : 3; return (p & (p - 1)) ? ' sc' : (' p' + ph); }
      return p & 8 ? ' N' : ' off';
    };
    for (let i = 0; i < g.n; i++) ptCls[i] = pc(i);
    segEls.forEach((l, i) => {
      const q = g.segs[i], c = 'w' + (q.bus ? ' b' + q.bus : '') + (q.pw ? ' pw' : '') + ptCls[q.a] + (l.classList.contains('hl') ? ' hl' : '');
      if (l.getAttribute('class') !== c) l.setAttribute('class', c);
      const f = v ? v.sflow[i] : 0, o = fx[i];
      if (f !== o.last) {
        o.last = f;
        if (!f) o.l.setAttribute('class', 'fx');
        else {
          const [a, b] = f < 0 ? [P[q.b], P[q.a]] : [P[q.a], P[q.b]];
          o.l.setAttribute('x1', a[0]); o.l.setAttribute('y1', a[1]); o.l.setAttribute('x2', b[0]); o.l.setAttribute('y2', b[1]);
          o.l.setAttribute('class', 'fx on' + (q.pw ? ' pwf' : ''));
        }
      }
    });
    leadEls.forEach(l => { const c = 'w ld' + ptCls[+l.dataset.p]; if (l.getAttribute('class') !== c) l.setAttribute('class', c); });
    dots.forEach(d => { const c = 'dot' + ptCls[+d.dataset.p]; if (d.getAttribute('class') !== c) d.setAttribute('class', c); });
    els.forEach(o => {
      const el = o.e.el, d = eng.d[el.dev] || {}, i = g.ends.indexOf(o.e);
      const ang = bladeAngle(el.k, d);
      const on = (el.k === 'coil' && d.coil) || (el.k === 'lamp' && d.on);
      const f = v && v.eflow[i];
      const st = ang + '|' + on + '|' + !!f + '|' + !!d.pr;
      if (st === o.last) return; o.last = st;
      o.n.classList.toggle('on', !!on); o.n.classList.toggle('fl', !!f);
      if (o.bl) o.bl.setAttribute('transform', `rotate(${ang} ${o.bl.getAttribute('x1')} 0)`);
      if (o.hd) o.hd.setAttribute('transform', d.pr ? 'translate(0 5)' : '');
      if (el.k === 'lamp') o.n.querySelector('.lamp').style.fill = on ? task.devs[el.dev].col : '';
    });
    const w = eng.d.M.w; rots.forEach(r => {
      r._a = ((r._a || 0) + w * dt * 360) % 360;
      r.setAttribute('transform', `rotate(${r._a.toFixed(1)} ${r.dataset.cx} ${r.dataset.cy})${w < 0 ? ` scale(1 -1) translate(0 ${-2 * r.dataset.cy})` : ''}`);
      r.style.opacity = Math.abs(w) > 0.02 ? 1 : 0;
    });
  }
  return { update, mark, errors, colors, svg };
}

function bladeAngle(k, d) {
  const NO = Eng.NO_ON, NC = Eng.NC_OFF;
  switch (k) {
    case 'no': case 'kmm': return d.pos >= NO ? 0 : Math.round(-28 * (1 - d.pos / NO));
    case 'nc': return d.pos < NC ? 20 : Math.round(20 - 32 * (d.pos - NC) / (1 - NC));
    case 'bno': return d.pr ? 0 : -28;
    case 'bnc': return d.pr ? -12 : 20;
    case 'olno': return d.trip ? 0 : -28;
    case 'olnc': return d.trip ? -12 : 20;
  }
  return 0;
}
G.Schema = { build };
})(window);
