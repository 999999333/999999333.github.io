/* Sdílená geometrie přístrojů (cm, střed přístroje = 0,0): rozměry čela a poloha svorek.
   Musí odpovídat 3D modelům v board3d.js. side: +1 = svorka nahoře (vodič odchází nahoru), -1 = dole. */
(function (G) {
'use strict';
const DZ = 0.8;
function geom(s) {
  const T = [];
  const add = (n, x, y, z, side) => T.push({ n, x, y, z, side });
  switch (s.t) {
    case 'km': {
      ['1', '3', '5'].forEach((t, i) => add(t, [-1.35, 0, 1.35][i], 3.3, DZ + 5.18, 1));
      ['2', '4', '6'].forEach((t, i) => add(t, [-1.35, 0, 1.35][i], -3.3, DZ + 5.18, -1));
      ['13', '21', 'A1'].forEach((t, i) => add(t, [-0.55, 0.55, 1.6][i], 2.25, DZ + 6.78, 1));
      ['14', '22', 'A2'].forEach((t, i) => add(t, [-0.55, 0.55, 1.6][i], -2.25, DZ + 6.78, -1));
      const aux = s.aux || [], ax = aux.length === 1 ? [0] : [-0.75, 0.75];
      aux.forEach(([a, b], i) => { add(a, ax[i], 1.0, DZ + 10.08, 1); add(b, ax[i], -0.85, DZ + 10.08, -1); });
      return { w: 4.5, h: 7.8, T };
    }
    case 'ol': {
      const xs = [-2.9, -1.45, 0, 1.45, 2.9];
      ['1', '97', '3', '95', '5'].forEach((t, i) => add(t, xs[i], 1.75, DZ + 4.78, 1));
      ['2', '98', '4', '96', '6'].forEach((t, i) => add(t, xs[i], -1.75, DZ + 4.78, -1));
      return { w: 8.4, h: 5.4, T };
    }
    case 'mcb1': case 'mcb3': case 'pb': case 'lamp': {
      const w = s.t === 'mcb3' ? 5.25 : 1.75, hh = s.t[0] === 'm' ? 8.6 : 8.4;
      const top = s.t === 'mcb1' ? ['1'] : s.t === 'mcb3' ? ['1', '3', '5'] : s.t === 'pb' ? [s.nc ? '11' : '13'] : ['X1'];
      const bot = s.t === 'mcb1' ? ['2'] : s.t === 'mcb3' ? ['2', '4', '6'] : s.t === 'pb' ? [s.nc ? '12' : '14'] : ['X2'];
      const xs = n => n === 1 ? [0] : [-1.75, 0, 1.75];
      top.forEach((t, i) => add(t, xs(top.length)[i], hh / 2 - 0.9, DZ + 4.58, 1));
      bot.forEach((t, i) => add(t, xs(bot.length)[i], -hh / 2 + 0.9, DZ + 4.58, -1));
      return { w, h: hh, T };
    }
    case 'xs': case 'xm': {
      const list = blockList(s);
      list.forEach((l, i) => add(l, (i - (list.length - 1) / 2) * 0.66, 1.7, DZ + 4.58, 1));
      return { w: list.length * 0.66, h: 4.8, T };
    }
  }
  return { w: 2, h: 2, T };
}
function blockList(s) { return s.t === 'xs' ? ['L1', 'L2', 'L3', 'N', 'PE'] : s.n === 6 ? ['U1', 'V1', 'W1', 'U2', 'V2', 'W2', 'PE'] : ['U1', 'V1', 'W1', 'PE']; }

/* katalog pro volnou stavbu */
const CATALOG = [
  { k: 'km0', name: 'Stykač', sub: 'LC1D09: 1-2, 3-4, 5-6, 13-14 NO, 21-22 NC', spec: { t: 'km', role: 'Stykač' }, pre: 'KM', rail: -8 },
  { k: 'km', name: 'Stykač + pomocný blok', sub: 'LC1D09 + LADN: navíc 53-54 NO, 61-62 NC', spec: { t: 'km', aux: [['53', '54', 'no'], ['61', '62', 'nc']], role: 'Stykač + LADN' }, pre: 'KM', rail: -8 },
  { k: 'pbg', name: 'Tlačítko zelené', sub: 'spínací 13-14 (NO)', spec: { t: 'pb', col: 'green', role: 'Start' }, pre: 'SB', rail: -8 },
  { k: 'pbr', name: 'Tlačítko červené', sub: 'rozpínací 11-12 (NC)', spec: { t: 'pb', nc: true, col: 'red', role: 'Stop' }, pre: 'SB', rail: -8 },
  { k: 'hg', name: 'Signálka zelená', sub: 'X1-X2, 230 V', spec: { t: 'lamp', col: '#22b35b', role: 'Zelená' }, pre: 'H', rail: 9 },
  { k: 'hr', name: 'Signálka červená', sub: 'X1-X2, 230 V', spec: { t: 'lamp', col: '#e0322b', role: 'Červená' }, pre: 'H', rail: 9 },
  { k: 'hy', name: 'Signálka žlutá', sub: 'X1-X2, 230 V', spec: { t: 'lamp', col: '#f2a900', role: 'Žlutá' }, pre: 'H', rail: 9 },
  { k: 'hw', name: 'Signálka bílá', sub: 'X1-X2, 230 V', spec: { t: 'lamp', col: '#f3f0e4', role: 'Bílá' }, pre: 'H', rail: 9 },
  { k: 'mcb1', name: 'Jistič 1f', sub: 'Eaton PL7 – ovládací obvod', spec: { t: 'mcb1', role: 'Jistič 1f' }, pre: 'FU', rail: 9 },
  { k: 'mcb3', name: 'Jistič 3f', sub: 'Eaton – motorový obvod', spec: { t: 'mcb3', role: 'Jistič 3f' }, pre: 'FU', rail: 9 },
  { k: 'ol', name: 'Tepelné relé', sub: 'R100A, 95-96 NC, 97-98 NO', spec: { t: 'ol', role: 'Tepelné relé' }, pre: 'FA', rail: 9, one: true },
  { k: 'xm3', name: 'Motor 3f', sub: 'svorkovnice U1 V1 W1 (vinutí do hvězdy)', spec: { t: 'xm', n: 3, role: 'Motor' }, pre: 'XM', rail: 9, one: true },
  { k: 'xm6', name: 'Motor Y/D', sub: 'svorkovnice U1 V1 W1 U2 V2 W2', spec: { t: 'xm', n: 6, role: 'Motor' }, pre: 'XM', rail: 9, one: true }
];

/* deska, lišty, žlaby (cm) */
const PLATE = [-32.6, 15.2, -16.4, 17.4];               /* x1, x2, y1, y2 */
const RAILS = [9, -8];
const DUCTS = [[-31.6, 13.6, 14.6, 16.6], [-29.4, -3.4, 12.6, 4.4], [-29.4, -15.6, 12.6, -12.6], [-31.6, -15.6, -29.4, 16.6], [12.6, -15.6, 14.6, 16.6]];
const DUCT = { T: [14.3, 0.3], M: [0.5, 0.3], B: [-13.1, -0.3] }, CH = { L: [-30.0, -0.28], R: [13.1, 0.28] };
/* vedení vodičů: svislý odchod ze svorky do nejbližšího žlabu, vodorovně žlabem, případně boční kanál.
   TP[k] = {x, y, side, rail}; vrací pro každý vodič lomenou čáru [[x,y],...] a čísla pruhů. */
/* ručně upravená trasa vodiče (w.r) – platí, jen když její konce sedí na svorkách */
function manual(w, TP) {
  const r = w && w.r, A = w && TP[w.a], B = w && TP[w.b]; if (!r || r.length < 2 || !A || !B) return null;
  const ok = (p, q) => Math.abs(p[0] - q.x) < 0.06 && Math.abs(p[1] - q.y) < 0.06;
  if (ok(r[0], A) && ok(r[r.length - 1], B)) return r;
  if (ok(r[0], B) && ok(r[r.length - 1], A)) return r.slice().reverse();
  return null;
}
function route(list, TP) {
  const man = list.map(w => manual(w, TP)), R = routeAuto(list.map((w, i) => man[i] ? null : w), TP);
  return list.map((w, i) => man[i] ? { pts: man[i], lane: i % 5, manual: true } : R[i]);
}
function routeAuto(list, TP) {
  const lanes = { T: [], M: [], B: [], L: [], R: [] }, out = [];
  const duct = k => { const p = TP[k]; return p.rail > 0 ? (p.side > 0 ? 'T' : 'M') : (p.side > 0 ? 'M' : 'B'); };
  const take = (dk, a, b) => { const L = lanes[dk]; let i = 0; for (; i < L.length; i++) if (L[i].every(([p, q]) => b < p - 0.3 || a > q + 0.3)) break; if (!L[i]) L[i] = []; L[i].push([a, b]); return i; };
  const pos = (dk, i) => dk === 'M' ? DUCT.M[0] + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * DUCT.M[1] : dk === 'L' || dk === 'R' ? CH[dk][0] + i * CH[dk][1] : DUCT[dk][0] + i * DUCT[dk][1];
  const span = w => Math.abs(TP[w.a].x - TP[w.b].x);
  list.map((w, i) => i).filter(i => list[i] && TP[list[i].a] && TP[list[i].b]).sort((i, j) => span(list[i]) - span(list[j])).forEach(i => {
    const w = list[i], A = TP[w.a], B = TP[w.b], da = duct(w.a), db = duct(w.b);
    if (da === db) {
      const l = take(da, Math.min(A.x, B.x), Math.max(A.x, B.x)), y = pos(da, l);
      out[i] = { pts: [[A.x, A.y], [A.x, y], [B.x, y], [B.x, B.y]], lane: l };
    } else {
      const side = (A.x + B.x) / 2 < -9 ? 'L' : 'R', xs0 = CH[side][0], ya0 = DUCT[da][0], yb0 = DUCT[db][0];
      const lc = take(side, Math.min(ya0, yb0), Math.max(ya0, yb0)), xs = pos(side, lc);
      const la = take(da, Math.min(A.x, xs0), Math.max(A.x, xs0)), lb = take(db, Math.min(B.x, xs0), Math.max(B.x, xs0));
      const ya = pos(da, la), yb = pos(db, lb);
      out[i] = { pts: [[A.x, A.y], [A.x, ya], [xs, ya], [xs, yb], [B.x, yb], [B.x, B.y]], lane: la + lc };
    }
  });
  return out;
}

/* barvy vodičů; NETCOLS = paleta pro barevné značení spojů */
const WCOL = { grey: '#8b9096', blue: '#2f78d6', brown: '#7a4a22', black: '#26272a', red: '#c8202a', gy: '#3a9a3a',
  orange: '#ee7d1a', yellow: '#f0c419', green: '#2fa84f', cyan: '#1fb5c9', violet: '#8a4fd0', pink: '#e85d9a', white: '#f2f2f2' };
const NETCOLS = [['red', 'červená'], ['orange', 'oranžová'], ['yellow', 'žlutá'], ['green', 'zelená'], ['cyan', 'tyrkysová'], ['blue', 'modrá'], ['violet', 'fialová'], ['pink', 'růžová'], ['brown', 'hnědá'], ['white', 'bílá']];
G.PARTS = { geom, blockList, CATALOG, DZ, PLATE, RAILS, DUCTS, route, WCOL, NETCOLS };
if (typeof module !== 'undefined') module.exports = G.PARTS;
})(typeof window !== 'undefined' ? window : globalThis);
