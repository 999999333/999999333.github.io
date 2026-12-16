/* Úlohy podle předloh: schéma (silová + ovládací část), přístroje, rozmístění na desce, vzorové zapojení. */
(function (G) {
'use strict';
const BY = { L1: 40, L2: 52, L3: 64, N: 76, PE: 90 }, LB = 300, NB = 1120, Y0 = 200, RS = 55;

function Sheet(title) {
  const s = { title, wires: [], els: [], texts: [], dashes: [], circles: [], rnum: [], _pw: false, _sg: false };
  s.w = (...c) => { const p = []; for (let i = 0; i < c.length; i += 2) p.push([c[i], c[i + 1]]); s.wires.push({ p, pw: s._pw, sg: s._sg }); return s; };
  s.bus = (b, x1, x2) => { s.wires.push({ p: [[x1, BY[b]], [x2, BY[b]]], bus: b, pw: false }); return s; };
  s.e = (k, dev, a, b, x1, y1, x2, y2, o) => { s.els.push(Object.assign({ k, dev, a, b, p: [x1, y1, x2, y2], pw: s._pw, sg: s._sg }, o || {})); return s; };
  s.t = (x, y, str, cls, anc) => { s.texts.push({ x, y, str, cls, anc, pw: s._pw, sg: s._sg }); return s; };
  s.d = (x1, y1, x2, y2, cls) => { s.dashes.push({ p: [x1, y1, x2, y2], cls, pw: s._pw, sg: s._sg }); return s; };
  s.n = (y, t) => { s.rnum.push([y, t, s._sg]); return s; };
  s.power = on => { s._pw = on; return s; };
  s.sig = on => { s._sg = on; return s; };
  return s;
}
function buses(s) {
  ['L1', 'L2', 'L3', 'N'].forEach(b => s.bus(b, 30, 1150));
  s.d(30, BY.PE, 1150, BY.PE, 'pe');
  ['L1', 'L2', 'L3', 'N', 'PE'].forEach(b => s.t(1158, BY[b] + 4, b, 'bus ' + b));
}
/* silová část – přímé připojení (jako na předloze) */
function pwDOL(s) {
  s.power(true);
  const X = [70, 100, 130], ph = ['L1', 'L2', 'L3'], U = ['U1', 'V1', 'W1'];
  X.forEach((x, i) => {
    const a = '' + (2 * i + 1), b = '' + (2 * i + 2);
    s.w(x, BY[ph[i]], x, 110); s.e('fuse', 'FU2', a, b, x, 110, x, 160, { tn: false }); s.w(x, 160, x, 215);
    s.e('kmm', 'KM1', a, b, x, 215, x, 275); s.w(x, 275, x, 320);
    s.e('olm', 'FA1', a, b, x, 320, x, 370, { tn: false }); s.w(x, 370, x, 412);
  });
  s.t(146, 140, 'FU2', 'lab'); s.t(150, 250, 'KM1', 'lab'); s.t(146, 350, 'FA1', 'lab');
  s.d(66, 245, 134, 245); s.d(66, 345, 134, 345);
  motor3(s, 100, 456, X, 412);
  s.d(45, BY.PE, 45, 440, 'pe'); s.d(45, 440, 70, 470, 'pe');
  s.power(false);
}
function motor3(s, cx, cy, X, yt) {
  const r = 32;
  ['U1', 'V1', 'W1'].forEach((t, i) => {
    const dx = X[i] - cx, dy = yt - cy, L = Math.hypot(dx, dy), ex = cx + dx / L * r, ey = cy + dy / L * r;
    s.w(X[i], yt, ex, ey);
    s.e('windh', 'XM', t, '*', ex, ey, cx, cy, { ta: 'XM:' + t, tb: 'XM:*' });
  });
  s.circles.push({ cx, cy, r, pw: true, m3: true });
}
/* silová část reverzace (předloha ji neobsahuje – doplněno standardně) */
function pwREV(s) {
  s.power(true);
  const X = [70, 100, 130], R = [170, 200, 230], ph = ['L1', 'L2', 'L3'];
  X.forEach((x, i) => {
    const a = '' + (2 * i + 1), b = '' + (2 * i + 2), yb = 180 + 8 * i;
    s.w(x, BY[ph[i]], x, 110); s.e('fuse', 'FU2', a, b, x, 110, x, 160, { tn: false });
    s.w(x, 160, x, 215); s.w(x, yb, R[i], yb, R[i], 215);
    s.e('kmm', 'KM1', a, b, x, 215, x, 275);
    s.e('kmm', 'KM2', a, b, R[i], 215, R[i], 275);
  });
  X.forEach((x, i) => {
    const j = 2 - i, yh = 284 + 8 * i;
    s.w(x, 275, x, 320); s.w(R[j], 275, R[j], yh, x, yh);
    s.e('olm', 'FA1', '' + (2 * i + 1), '' + (2 * i + 2), x, 320, x, 370, { tn: false }); s.w(x, 370, x, 412);
  });
  s.t(146, 140, 'FU2', 'lab'); s.t(76, 250, 'KM1', 'lab', 'end'); s.t(240, 250, 'KM2', 'lab'); s.t(146, 350, 'FA1', 'lab');
  s.d(66, 245, 134, 245); s.d(166, 245, 234, 245); s.d(66, 345, 134, 345);
  s.t(200, 318, 'L1↔L3', 'note', 'middle');
  motor3(s, 100, 456, X, 412);
  s.d(45, BY.PE, 45, 440, 'pe'); s.d(45, 440, 70, 470, 'pe');
  s.t(36, 520, 'Silová část doplněna – na předloze není.', 'small');
  s.power(false);
}
/* silová část Y/D (předloha ji neobsahuje – doplněno standardně) */
function pwYD(s) {
  s.power(true);
  const X = [70, 100, 130], D = [170, 200, 230], ph = ['L1', 'L2', 'L3'], U1 = ['U1', 'V1', 'W1'], D2 = ['W2', 'U2', 'V2'];
  X.forEach((x, i) => {
    const a = '' + (2 * i + 1), b = '' + (2 * i + 2), yb = 365 + 8 * i;
    s.w(x, BY[ph[i]], x, 110); s.e('fuse', 'FU2', a, b, x, 110, x, 160, { tn: false }); s.w(x, 160, x, 215);
    s.e('kmm', 'KM1', a, b, x, 215, x, 275); s.w(x, 275, x, 300);
    s.e('olm', 'FA1', a, b, x, 300, x, 350, { tn: false });
    s.w(x, 350, x, 430); s.w(x, yb, D[i], yb, D[i], 395);
    s.e('kmm', 'KM2', a, b, D[i], 395, D[i], 455);
    s.e('wind', 'XM', U1[i], ['U2', 'V2', 'W2'][i], x, 430, x, 525, { ta: 'XM:' + U1[i], tb: 'XM:' + ['U2', 'V2', 'W2'][i] });
  });
  s.w(70, 525, 70, 600); s.w(200, 455, 200, 570, 70, 570);
  s.w(130, 525, 130, 600); s.w(170, 455, 170, 560, 130, 560);
  s.w(100, 525, 100, 600); s.w(230, 455, 230, 580, 100, 580);
  ['U2', 'V2', 'W2'].forEach((t, i) => s.e('kmm', 'KM3', '' + (2 * i + 1), '' + (2 * i + 2), X[i], 600, X[i], 660));
  s.w(70, 660, 70, 680, 130, 680, 130, 660); s.w(100, 660, 100, 680);
  s.t(146, 140, 'FU2', 'lab'); s.t(150, 250, 'KM1', 'lab'); s.t(146, 330, 'FA1', 'lab'); s.t(240, 425, 'KM2 Δ', 'lab'); s.t(150, 635, 'KM3 Y', 'lab');
  s.d(66, 245, 134, 245); s.d(166, 425, 234, 425); s.d(66, 630, 134, 630); s.d(66, 325, 134, 325);
  s.circles.push({ box: [48, 430, 152, 525], pw: true });
  s.t(36, 708, 'Silová část doplněna – na předloze není.', 'small');
  s.power(false);
}
/* ovládací část – stykač z 1/2/3 míst (podle předloh) */
function ctrlDOL(s, nS, nT, lamps, cr, roles) {
  s.w(LB, BY.L1, LB, 110); s.e('fuse', 'FU1', '1', '2', LB, 110, LB, 160, { tn: false, lab: 'FU1' }); s.w(LB, 160, LB, Y0);
  let x = LB + 30; s.w(LB, Y0, x, Y0);
  s.e('olnc', 'FA1', '95', '96', x, Y0, x + 60, Y0, { lab: 'FA1.2' }); const fx = x + 30; x += 60;
  for (let i = 0; i < nS; i++) {
    s.w(x, Y0, x + 25, Y0); x += 25;
    s.e('bnc', 'SB' + (i + 1), '11', '12', x, Y0, x + 60, Y0, { lab: 'SB' + (i + 1) + '.2', lc: 'red', role: roles ? roles[0] : '' }); x += 60;
  }
  const P = x + 40, Q = P + 100, rows = nT + 1;
  s.w(x, Y0, P, Y0);
  for (let r = 0; r < rows; r++) {
    const y = Y0 + RS * r;
    s.w(P, y, P + 20, y);
    if (r < nT) s.e('bno', 'SB' + (nS + r + 1), '13', '14', P + 20, y, P + 80, y, { lab: 'SB' + (nS + r + 1) + '.1', lc: 'teal', role: roles ? roles[1] : '' });
    else s.e('no', 'KM1', '13', '14', P + 20, y, P + 80, y, { lab: '1KM1', ty: 'NO' });
    s.w(P + 80, y, Q, y);
  }
  s.w(P, Y0, P, Y0 + RS * nT); s.w(Q, Y0, Q, Y0 + RS * nT);
  s.w(Q, Y0, 1010, Y0); s.e('coil', 'KM1', 'A1', 'A2', 1010, Y0, 1070, Y0, { cr }); s.w(1070, Y0, NB, Y0);
  let y = Y0 + RS * nT + 65, n = 1;
  for (let r = 0; r < rows; r++) if (r === 0 || nS === 3 || (nS === 1 && r === 1)) s.n(Y0 + RS * r, n++); else if (nS === 2 && r === 1) s.n(Y0 + RS * r + RS / 2, n++);
  s.sig(true);
  lamps.forEach(([k, dev, a, b, lab, ty, lamp]) => {
    s.w(LB, y, k === 'olno' ? LB + 30 : 560, y);
    if (k === 'olno') { s.e('olno', 'FA1', '97', '98', LB + 30, y, LB + 90, y, { lab: 'FA1.1' }); s.w(LB + 90, y, 1030, y); s.d(fx, Y0 + 10, fx, y - 10); }
    else { s.e(k, dev, a, b, 560, y, 620, y, { lab, ty }); s.w(620, y, 1030, y); }
    s.e('lamp', lamp, 'X1', 'X2', 1030, y, 1090, y); s.w(1090, y, NB, y);
    s.n(y, n++); y += RS;
  });
  const yl = y - RS;
  s.w(LB, Y0, LB, yl); s.w(NB, Y0, NB, yl);
  s.sig(false); s.w(NB, BY.N, NB, Y0);
  return yl;
}
const devsDOL = (nS, nT) => {
  const d = { XS: { t: 'xs' }, FU2: { t: 'mcb3', role: 'Jištění motoru' }, FU1: { t: 'mcb1', role: 'Jištění ovládání' }, FA1: { t: 'ol', role: 'Tepelné relé' }, KM1: { t: 'km', aux: [['33', '34', 'no']], role: 'Stykač motoru' } };
  for (let i = 1; i <= nS; i++) d['SB' + i] = { t: 'pb', nc: true, col: 'red', role: 'Stop' };
  for (let i = 1; i <= nT; i++) d['SB' + (nS + i)] = { t: 'pb', col: 'green', role: 'Start' };
  Object.assign(d, { H1: { t: 'lamp', col: '#f2a900', role: 'PORUCHA' }, H2: { t: 'lamp', col: '#f3f0e4', role: 'ZAPNUTO' }, H3: { t: 'lamp', col: '#22b35b', role: 'CHOD' }, XM: { t: 'xm', n: 3, role: 'Motor' } });
  return d;
};
const lampsA = [['olno'], ['nc', 'KM1', '21', '22', '2KM1', 'NC'], ['no', 'KM1', '33', '34', '3KM1', 'NO']].map((l, i) => l.concat(Array(6 - l.length + 0).fill(undefined)).slice(0, 6).concat(['H' + (i + 1)]));
const lampsB = [['olno'], ['no', 'KM1', '33', '34', '3KM1', 'NO'], ['nc', 'KM1', '21', '22', '2KM1', 'NC']].map((l, i) => l.concat(Array(6).fill(undefined)).slice(0, 6).concat(['H' + (i + 1)]));

function taskDOL(id, nS, nT, title, lamps, cr, roles, name) {
  const s = Sheet(title); buses(s); pwDOL(s);
  const yl = ctrlDOL(s, nS, nT, lamps, cr, roles);
  s.h = Math.max(yl + 60, 540);
  const devs = devsDOL(nS, nT);
  if (lamps === lampsB) { devs.H2.role = 'ZAPNUTO'; devs.H3.role = 'CHOD'; }
  const starts = Object.keys(devs).filter(k => devs[k].t === 'pb' && !devs[k].nc), stops = Object.keys(devs).filter(k => devs[k].t === 'pb' && devs[k].nc);
  const test = [];
  starts.forEach(b => { test.push([b, 0.3, 0.6]); test.push([stops[stops.length - 1], 0.3, 0.6]); });
  stops.forEach(b => { test.push([starts[0], 0.3, 0.6]); test.push([b, 0.3, 0.6]); });
  test.push([starts[0], 0.3, 0.6], 'trip');
  return { id, name, sheet: s, devs, ctrlPh: 'L1', ctrlFu: 'FU1', test };
}

function taskREV() {
  const s = Sheet('Stykačová reverzace – ovládací a signalizační část (změna smyslu otáčení elektromotoru)'); buses(s); pwREV(s);
  s.w(LB, BY.L3, LB, 110); s.e('fuse', 'FU3', '1', '2', LB, 110, LB, 160, { tn: false, lab: 'FU3' }); s.w(LB, 160, LB, Y0);
  const y = r => Y0 + RS * (r - 1), P = 520;
  s.w(LB, Y0, 330, Y0); s.e('olnc', 'FA1', '95', '96', 330, Y0, 390, Y0, { lab: 'FA2.2' });
  s.w(390, Y0, 420, Y0); s.e('bnc', 'SB1', '11', '12', 420, Y0, 480, Y0, { lab: 'SB1.2', lc: 'red', role: 'STOP' }); s.w(480, Y0, P, Y0);
  [[1, 'SB2', 'KM2', 'KM1', '2 3 6 8'], [3, 'SB3', 'KM1', 'KM2', '1 4 7 8']].forEach(([r, sb, il, coil, cr]) => {
    const ya = y(r), yb = y(r + 1);
    s.w(P, ya, 540, ya); s.e('bno', sb, '13', '14', 540, ya, 600, ya, { lab: sb + '.1', lc: 'teal', role: 'START' }); s.w(600, ya, 760, ya);
    s.w(P, yb, 540, yb); s.e('no', coil, '13', '14', 540, yb, 600, yb, { lab: '1' + coil, ty: 'NO' }); s.w(600, yb, 640, yb, 640, ya);
    s.e('nc', il, '21', '22', 760, ya, 820, ya, { lab: '2' + il, ty: 'NC' }); s.w(820, ya, 1010, ya);
    s.e('coil', coil, 'A1', 'A2', 1010, ya, 1070, ya, { cr }); s.w(1070, ya, NB, ya);
  });
  s.w(P, Y0, P, y(4));
  s.sig(true);
  const L = [[5, 'olno'], [6, 'no', 'KM1', '53', '54', '3KM1', 'NO', 'H2'], [7, 'no', 'KM2', '53', '54', '3KM2', 'NO', 'H3'], [8, 'nc2']];
  L.forEach(([r, k, dev, a, b, lab, ty, lamp]) => {
    const yy = y(r);
    if (k === 'olno') { s.w(LB, yy, 330, yy); s.e('olno', 'FA1', '97', '98', 330, yy, 390, yy, { lab: 'FA1.1' }); s.w(390, yy, 1030, yy); s.d(360, Y0 + 10, 360, yy - 10); lamp = 'H1'; }
    else if (k === 'nc2') {
      s.w(LB, yy, 540, yy); s.e('nc', 'KM1', '61', '62', 540, yy, 600, yy, { lab: '4KM1', ty: 'NC' }); s.w(600, yy, 760, yy);
      s.e('nc', 'KM2', '61', '62', 760, yy, 820, yy, { lab: '4KM2', ty: 'NC' }); s.w(820, yy, 1030, yy); lamp = 'H4';
    } else { s.w(LB, yy, 540, yy); s.e(k, dev, a, b, 540, yy, 600, yy, { lab, ty }); s.w(600, yy, 1030, yy); }
    s.e('lamp', lamp, 'X1', 'X2', 1030, yy, 1090, yy); s.w(1090, yy, NB, yy);
  });
  s.w(LB, Y0, LB, y(8)); s.w(NB, y(3), NB, y(8));
  s.sig(false); s.w(NB, BY.N, NB, y(3));
  for (let r = 1; r <= 8; r++) { s.sig(r >= 5); s.n(y(r), r); } s.sig(false);
  s.h = y(8) + 70;
  const aux = [['53', '54', 'no'], ['61', '62', 'nc']];
  const devs = {
    XS: { t: 'xs' }, FU2: { t: 'mcb3', role: 'Jištění motoru' }, FU3: { t: 'mcb1', role: 'Jištění ovládání' }, FA1: { t: 'ol', role: 'Tepelné relé' },
    KM1: { t: 'km', aux, role: 'Chod vlevo' }, KM2: { t: 'km', aux, role: 'Chod vpravo' },
    SB1: { t: 'pb', nc: true, col: 'red', role: 'Stop' }, SB2: { t: 'pb', col: 'green', role: 'Start vlevo' }, SB3: { t: 'pb', col: 'green', role: 'Start vpravo' },
    H1: { t: 'lamp', col: '#f2a900', role: 'PORUCHA' }, H2: { t: 'lamp', col: '#22b35b', role: 'CHOD VLEVO' }, H3: { t: 'lamp', col: '#22b35b', role: 'CHOD VPRAVO' }, H4: { t: 'lamp', col: '#e0322b', role: 'STOP' },
    XM: { t: 'xm', n: 3, role: 'Motor' }
  };
  return { id: 'rev', name: 'Reverzace', sheet: s, devs, ctrlPh: 'L3', ctrlFu: 'FU3', dirNames: { 1: 'vlevo', '-1': 'vpravo' }, test: [['SB2', 0.3, 0.8], ['SB3', 0.3, 0.8], ['SB1', 0.3, 0.8], ['SB3', 0.3, 0.8], ['SB2', 0.3, 0.8], ['SB1', 0.3, 0.6], 'trip'] };
}

function taskYD() {
  const s = Sheet('Y/D s tlačítkem na výdrž'); buses(s); pwYD(s);
  s.w(LB, BY.L3, LB, 110); s.e('fuse', 'FU3', '1', '2', LB, 110, LB, 160, { tn: false, lab: 'FU3' }); s.w(LB, 160, LB, Y0);
  const y = r => Y0 + RS * (r - 1), A = 520, B = 660;
  s.w(LB, Y0, 330, Y0); s.e('olnc', 'FA1', '95', '96', 330, Y0, 390, Y0, { lab: 'FA2.2' });
  s.w(390, Y0, 420, Y0); s.e('bnc', 'SB1', '11', '12', 420, Y0, 480, Y0, { lab: 'SB1.2', lc: 'red', role: 'STOP' }); s.w(480, Y0, A, Y0);
  s.w(A, Y0, 540, Y0); s.e('bno', 'SB2', '13', '14', 540, Y0, 600, Y0, { lab: 'SB2.1', lc: 'teal', role: 'START' }); s.w(600, Y0, 760, Y0);
  s.e('nc', 'KM2', '21', '22', 760, Y0, 820, Y0, { lab: '2KM2', ty: 'NC' }); s.w(820, Y0, 1010, Y0);
  s.e('coil', 'KM3', 'A1', 'A2', 1010, Y0, 1070, Y0, { sub: 'Y' }); s.w(1070, Y0, NB, Y0);
  s.w(A, y(2), 540, y(2)); s.e('no', 'KM3', '13', '14', 540, y(2), 600, y(2), { lab: '1KM3', ty: 'NO' }); s.w(600, y(2), 760, y(2));
  s.e('nc', 'KM3', '21', '22', 760, y(2), 820, y(2), { lab: '2KM3', ty: 'NC' }); s.w(820, y(2), 1010, y(2));
  s.e('coil', 'KM2', 'A1', 'A2', 1010, y(2), 1070, y(2), { sub: 'D' }); s.w(1070, y(2), NB, y(2));
  s.w(A, y(3), 540, y(3)); s.e('no', 'KM1', '13', '14', 540, y(3), 600, y(3), { lab: '1KM1', ty: 'NO' }); s.w(600, y(3), 1010, y(3));
  s.e('coil', 'KM1', 'A1', 'A2', 1010, y(3), 1070, y(3)); s.w(1070, y(3), NB, y(3));
  s.w(A, Y0, A, y(3)); s.w(B, y(2), B, y(3));
  s.sig(true);
  const L = [[4, 'olno'], [5, 'no', 'KM3', '53', '54', '3KM3', 'NO', 'H2'], [6, 'no', 'KM2', '13', '14', '1KM2', 'NO', 'H3'], [7, 'nc', 'KM1', '61', '62', '4KM1', 'NC', 'H4']];
  L.forEach(([r, k, dev, a, b, lab, ty, lamp]) => {
    const yy = y(r);
    if (k === 'olno') { s.w(LB, yy, 330, yy); s.e('olno', 'FA1', '97', '98', 330, yy, 390, yy, { lab: 'FA1.1' }); s.w(390, yy, 1030, yy); s.d(360, Y0 + 10, 360, yy - 10); lamp = 'H1'; }
    else { s.w(LB, yy, 540, yy); s.e(k, dev, a, b, 540, yy, 600, yy, { lab, ty }); s.w(600, yy, 1030, yy); }
    s.e('lamp', lamp, 'X1', 'X2', 1030, yy, 1090, yy); s.w(1090, yy, NB, yy);
  });
  s.w(LB, Y0, LB, y(7)); s.w(NB, y(3), NB, y(7));
  s.sig(false); s.w(NB, BY.N, NB, y(3));
  for (let r = 1; r <= 7; r++) { s.sig(r >= 4); s.n(y(r), r); } s.sig(false);
  s.h = 720;
  const devs = {
    XS: { t: 'xs' }, FU2: { t: 'mcb3', role: 'Jištění motoru' }, FU3: { t: 'mcb1', role: 'Jištění ovládání' }, FA1: { t: 'ol', role: 'Tepelné relé' },
    KM1: { t: 'km', aux: [['61', '62', 'nc']], role: 'Síťový' }, KM2: { t: 'km', role: 'Trojúhelník D' }, KM3: { t: 'km', aux: [['53', '54', 'no']], role: 'Hvězda Y' },
    SB1: { t: 'pb', nc: true, col: 'red', role: 'Stop' }, SB2: { t: 'pb', col: 'green', role: 'Start (držet)' },
    H1: { t: 'lamp', col: '#f2a900', role: 'PORUCHA' }, H2: { t: 'lamp', col: '#f3f0e4', role: 'CHOD Y' }, H3: { t: 'lamp', col: '#22b35b', role: 'CHOD D' }, H4: { t: 'lamp', col: '#e0322b', role: 'STOP' },
    XM: { t: 'xm', n: 6, role: 'Motor' }
  };
  return { id: 'yd', name: 'Y/D na výdrž', sheet: s, devs, ctrlPh: 'L3', ctrlFu: 'FU3', test: [['SB2', 1.2, 0.8], ['SB1', 0.3, 0.8], ['SB2', 0.6, 0.8], ['SB2', 0.3, 0.6], 'trip'] };
}

/* ---------- texty: praxe a princip ---------- */
const INFO = {
  m1: {
    praxe: 'Nejčastější zapojení v průmyslu: čerpadla, ventilátory, kompresory, dopravníky, míchadla. Stykač spíná velký proud motoru, obsluha ovládá jen malé ovládací napětí tlačítky. Přídržný kontakt zajistí, že po výpadku sítě motor sám nenaběhne (nulová ochrana) – nikoho tedy nepřekvapí rozjetý stroj. Signálky na dveřích rozvaděče hlásí stav: zapnuto, chod, porucha.',
    steps: [['ZAP – SB2.1', 'Stisk přivede fázi přes FU1, FA1.2 a VYP na cívku KM1. Stykač přitáhne a sepne hlavní kontakty – motor běží.'], ['Přídrž 1KM1', 'Kontakt 13-14 je paralelně k tlačítku ZAP. Po puštění tlačítka vede proud on.'], ['VYP – SB1.2', 'Rozpínací tlačítko přeruší obvod cívky, stykač odpadne a rozpojí i přídrž.'], ['Signalizace', 'ZAPNUTO svítí přes rozpínací 2KM1 (motor stojí, obvod je pod napětím), CHOD přes spínací 3KM1, PORUCHA přes FA1.1 (97-98).'], ['Ochrana', 'Při přetížení FA1 rozepne 95-96 a stykač odpadne.']]
  },
  m2: {
    praxe: 'Stroj nebo dopravník, který má ovládací místo na dvou stanovištích – např. u obsluhy a ve velínu, nebo na obou koncích dlouhého pásu. Všechna tlačítka STOP jsou v sérii (motor zastaví kdokoli z kteréhokoli místa – bezpečnost), všechna tlačítka START jsou paralelně (rozjet ho lze odkudkoli).',
    steps: [['STOP v sérii', 'SB1.2 a SB2.2 musí být obě sepnuté, aby cívka mohla dostat proud. Stisk kteréhokoli z nich stykač vypne.'], ['START paralelně', 'SB3.1, SB4.1 a přídržný kontakt 1KM1 jsou vedle sebe – stačí kterýkoli z nich.'], ['Signalizace', 'PORUCHA přes FA1.1, ZAPNUTO přes 2KM1 (NC), CHOD přes 3KM1 (NO).']]
  },
  m3: {
    praxe: 'Rozšíření pro velké haly, jeřábové dráhy nebo linky, kde je potřeba ovládat motor ze tří i více míst. Princip zůstává stejný: další STOP přidáte do série, další START paralelně k přídržnému kontaktu. Kabeláž k tlačítkům se vede vícežilovým kabelem z rozvaděče ke každé ovládací skříňce.',
    steps: [['Tři STOP v sérii', 'SB1.2, SB2.2 a SB3.2 – rozepnutí kteréhokoli zastaví motor.'], ['Tři START paralelně', 'SB4.1, SB5.1, SB6.1 a přídrž 1KM1 tvoří čtyři paralelní větve (řádky 1–4).'], ['Signalizace', 'Podle předlohy: ZAPNUTO přes 3KM1 33-34 (NO), CHOD přes 2KM1 21-22 (NC).']]
  },
  rev: {
    praxe: 'Všude, kde se motor musí točit oběma směry: garážová a průmyslová vrata, závory, kladkostroje a jeřáby, výtahy, navíjení, posuvy obráběcích strojů. Směr točivého pole se změní prohozením dvou fází (zde L1 a L3). Oba stykače nesmí nikdy sepnout zároveň – spojily by dvě fáze nakrátko.',
    steps: [['START vlevo – SB2.1', 'Přes STOP a rozpínací 2KM2 přitáhne KM1. Přídrž 1KM1, svítí CHOD VLEVO (3KM1).'], ['Blokování', 'Rozpínací kontakt 2KM1 (21-22) je v obvodu cívky KM2 a naopak. Dokud běží jeden směr, druhý stykač nemůže přitáhnout.'], ['Změna směru', 'Nejdřív STOP, pak druhý START. Teprve po odpadnutí KM1 se zavře 2KM1 a KM2 může přitáhnout.'], ['STOP signálka', 'Svítí přes rozpínací 4KM1 a 4KM2 v sérii – jen když neběží žádný směr.']]
  },
  yd: {
    praxe: 'Rozběh větších asynchronních motorů (přibližně od 5,5 kW), kde distributor nebo jistič nedovolí velký záběrný proud: kompresory, ventilátory, čerpadla, pily. Motor musí mít vinutí na 400 V v trojúhelníku (štítek 400/690 V). V hvězdě je proud ze sítě asi třetinový. Tlačítko na výdrž nechává dobu rozběhu na obsluze – v praxi to častěji hlídá časové relé.',
    steps: [['Držet START – hvězda', 'SB2.1 přes 2KM2 (NC) sepne KM3 (Y). Jeho 1KM3 přivede napětí na KM1 – motor se rozbíhá v hvězdě, svítí CHOD Y.'], ['Přídrž 1KM1', 'KM1 se drží přes svůj kontakt 1KM1, větev s 2KM3 (NC) zatím blokuje trojúhelník.'], ['Pustit START – trojúhelník', 'KM3 odpadne, zavře se 2KM3 a přitáhne KM2 (D). Jeho 2KM2 zablokuje hvězdu. Svítí CHOD D.'], ['STOP', 'SB1.2 vypne vše, svítí STOP přes 4KM1 (NC).']]
  }
};

/* ---------- rozmístění přístrojů na desce (cm): horní lišta y=9, dolní y=-8 ---------- */
function layout(t) {
  const L = {}, d = t.devs;
  L.XS = { x: -27.4, y: 9 }; L.FU2 = { x: -21.6, y: 9 }; L[t.ctrlFu] = { x: -17.4, y: 9 }; L.FA1 = { x: -8.6, y: 9.4 }; L.XM = { x: 1.2, y: 9 };
  let x = 5.6;
  Object.keys(d).filter(k => d[k].t === 'lamp').forEach(k => { L[k] = { x, y: 9 }; x += 1.9; });
  x = -28.2;
  Object.keys(d).filter(k => d[k].t === 'pb').forEach(k => { L[k] = { x, y: -8 }; x += 1.9; });
  x = Math.max(x + 3, -12);
  Object.keys(d).filter(k => d[k].t === 'km').forEach(k => { L[k] = { x, y: -8 }; x += 5.6; });
  return L;
}

/* ---------- vzorové vodiče: řetězení svorek každé sítě; nejdřív ovládání, pak silová a signalizační odbočka ---------- */
function refWires(t) {
  const L = t.layout, out = [];
  const pos = k => { const [id, tt] = k.split(':'), p = L[id] || { x: 0, y: 0 }; const top = /^(1|3|5|11|13|21|33|53|61|95|97|A1|X1|L1|L2|L3|N|PE|U1|V1|W1)$/.test(tt); return [p.x + (parseInt(tt, 10) % 7 || 0) * 0.3, p.y + (top ? 4 : -4)]; };
  const dist = (a, b) => { const p = pos(a), q = pos(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  const chain = ks => {
    if (ks.length < 2) return [];
    const rest = ks.slice().sort((a, b) => pos(a)[0] - pos(b)[0]), ord = [rest.shift()], w = [];
    while (rest.length) {
      const l = ord[ord.length - 1]; let bi = 0, bd = 1e9;
      rest.forEach((k, i) => { const dd = dist(k, l); if (dd < bd) { bd = dd; bi = i; } });
      ord.push(rest.splice(bi, 1)[0]);
    }
    for (let i = 1; i < ord.length; i++) w.push([ord[i - 1], ord[i]]);
    return w;
  };
  const near = (k, list) => list.reduce((b, c) => dist(c, k) < dist(b, k) ? c : b, list[0]);
  t.refNets.forEach(net => {
    const pw = net.filter(k => Eng.isPower(t, k)), sg = net.filter(k => !Eng.isPower(t, k) && t.sigT.has(k)), c = net.filter(k => !Eng.isPower(t, k) && !t.sigT.has(k));
    const col = net.includes('XS:N') ? 'blue' : 'grey';
    chain(c).forEach(([a, b]) => out.push({ a, b, col, pw: false, sg: false }));
    chain(pw).forEach(([a, b]) => out.push({ a, b, col: 'black', pw: true, sg: false }));
    if (c.length && pw.length) out.push({ a: near(pw[0], c), b: pw[0], col: 'black', pw: true, sg: false });
    chain(sg).forEach(([a, b]) => out.push({ a, b, col, pw: false, sg: true }));
    const base = c.length ? c : pw;
    if (sg.length && base.length) out.push({ a: near(sg[0], base), b: sg[0], col, pw: false, sg: true });
  });
  return out.filter(w => !w.a.endsWith(':*') && !w.b.endsWith(':*'));
}

const LIST = [
  taskDOL('m1', 1, 1, 'Ovládání stykače z jednoho místa – silová, ovládací a signalizační část', lampsA, '2 4 5', ['VYP', 'ZAP'], 'Z 1 místa'),
  taskDOL('m2', 2, 2, 'Ovládání stykače z více míst (2 místa) – silová, ovládací a signalizační část', lampsA, '', null, 'Ze 2 míst'),
  taskDOL('m3', 3, 3, 'Ovládání stykače z více míst (3 místa) – silová, ovládací a signalizační část', lampsB, '2 4 5', null, 'Ze 3 míst'),
  taskREV(), taskYD()
];
/* ---------- úvodní průvodce: přívod → jistič → signálka ---------- */
function taskTUT() {
  const s = Sheet('Úvod: jistič a signálka'), X = 110, LX = 330, NX = 440;
  ['L1', 'L2', 'L3', 'N'].forEach(b => s.bus(b, 30, 480)); s.d(30, BY.PE, 480, BY.PE, 'pe');
  ['L1', 'L2', 'L3', 'N', 'PE'].forEach(b => s.t(488, BY[b] + 4, b, 'bus ' + b));
  s.w(X, BY.L1, X, 110); s.e('fuse', 'FU1', '1', '2', X, 110, X, 160, { tn: false, lab: 'FU1' }); s.w(X, 160, X, Y0);
  s.w(X, Y0, LX, Y0); s.e('lamp', 'H1', 'X1', 'X2', LX, Y0, LX + 60, Y0); s.w(LX + 60, Y0, NX, Y0); s.w(NX, BY.N, NX, Y0);
  s.h = 300; s.vb = [0, 0, 540, 260];
  const devs = { XS: { t: 'xs' }, FU1: { t: 'mcb1', role: 'Jistič' }, H1: { t: 'lamp', col: '#22b35b', role: 'Zelená' } };
  return {
    id: 'tut', name: 'Průvodce', tut: true, sheet: s, devs, ctrlPh: 'L1', ctrlFu: 'FU1', test: [],
    praxe: 'Nejjednodušší obvod: fáze L1 jde přes jistič FU1 na signálku H1 a z ní zpět na nulový vodič N. Jistič chrání vedení před zkratem a zároveň slouží jako vypínač.',
    steps: [['Fáze L1', 'Ze svorkovnice XS na horní svorku 1 jističe.'], ['Jistič FU1', 'Ze spodní svorky 2 na svorku X1 signálky.'], ['Návrat N', 'Ze svorky X2 signálky na modrou svorku N.']],
    fixedLayout: { XS: { x: -27.4, y: 9 }, FU1: { x: -21.6, y: 9 }, H1: { x: -15.2, y: 9 } },
    view2d: [-31.5, -16, 20, 13], view3d: { x: -21.4, y: 9, zoom: 2.3 },
    pre: [{ a: 'XS:L1', b: 'FU1:1', col: 'brown' }, { a: 'XS:N', b: 'H1:X2', col: 'blue' }]
  };
}
const termsOf = els => { const o = new Set(); els.forEach(e => { [e.ta !== undefined ? e.ta : e.dev + ':' + e.a, e.tb !== undefined ? e.tb : e.dev + ':' + e.b].forEach(k => { if (!k.endsWith(':*')) o.add(k); }); }); return o; };
const TUT = taskTUT();
LIST.concat([TUT]).forEach(t => {
  if (INFO[t.id]) Object.assign(t, INFO[t.id]);
  const g = Eng.sheetGraph(t.sheet, true, true);
  t.refNets = g.nets.map(s => s.filter(k => !k.endsWith(':*')));
  const cT = termsOf(t.sheet.els.filter(e => !e.sg));
  t.sigT = new Set([...termsOf(t.sheet.els.filter(e => e.sg))].filter(k => !cT.has(k)));
  t.sigDev = new Set(Object.keys(t.devs).filter(k => t.devs[k].t === 'lamp'));
  t.layout = t.fixedLayout || layout(t);
  t.refWires = refWires(t);
});

/* ---------- volná stavba ---------- */
const FREE_INFO = {
  praxe: 'Volná stavba: přidejte přístroje z nabídky vlevo, rozmístěte je na DIN lišty (přetažením) a propojte svorky podle vlastního návrhu. Napájení zapněte, až budete chtít obvod vyzkoušet – simulace ukáže, kudy teče proud, a při zkratu vypne jistič.',
  steps: [['Přidat přístroj', 'Klikněte na položku v nabídce, nebo ji přetáhněte přímo na lištu ve 2D.'], ['Přesunout', 'Táhněte tělo přístroje (ve 2D i v 3D). Přístroj se přichytí na nejbližší lištu.'], ['Odebrat', 'Nástroj Guma a klik na přístroj – smaže ho i s jeho vodiči.'], ['Zapojit', 'Táhněte ze svorky na svorku, nebo klikněte na jednu a pak na druhou.'], ['Ovládací napětí', 'Cívky 230 V patří mezi fázi a N. Mezi dvě fáze (400 V) by se spálily – simulátor upozorní.']]
};
function freeTask(devs, lay) {
  const t = { id: 'free', name: 'Volná stavba', free: true, sheet: null, devs, ctrlPh: '*', ctrlFu: null, layout: lay, refNets: [], refWires: [], test: [], sigT: new Set(), sigDev: new Set() };
  return Object.assign(t, FREE_INFO);
}
TUT.sigDev = new Set(); TUT.sigT = new Set();
G.TASKS = LIST; G.TUT = TUT; G.freeTask = freeTask;
if (typeof module !== 'undefined') module.exports = LIST;
})(typeof window !== 'undefined' ? window : globalThis);
