/* 3D deska podle fotek z učebny: perforovaná deska, DIN lišty, kabelové žlaby, Eaton, Schneider LC1D09 + LADN, R100A, OEZ MTX/MSV.
   Každý přístroj má modelovaný vnitřek (průhledné kryty / pohled dovnitř). Zapojování tažením nebo klikem ze svorky na svorku. */
(function (G) {
'use strict';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DZ = PARTS.DZ;
const WIRE_COL = PARTS.WCOL;
const [PX1, PX2, PY1, PY2] = PARTS.PLATE, PCX = (PX1 + PX2) / 2, PCY = (PY1 + PY2) / 2, PW = PX2 - PX1, PH = PY2 - PY1;

function tex(items, w, h, o) {
  o = o || {}; const s = 110, c = document.createElement('canvas'); c.width = Math.max(8, Math.round(w * s)); c.height = Math.max(8, Math.round(h * s));
  const g = c.getContext('2d'); g.fillStyle = o.bg || '#000'; g.fillRect(0, 0, c.width, c.height);
  items.forEach(([x, y, t, sz, col, wt]) => {
    g.fillStyle = col || o.fg || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${wt || 600} ${Math.round((sz || 0.4) * s)}px Barlow, Arial, sans-serif`;
    g.fillText(t, (x / w + 0.5) * c.width, (0.5 - y / h) * c.height);
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t;
}
/* lomená čára se zaoblenými rohy (pro vodiče i vnitřní vodivé dráhy) */
function smooth(raw, rmax) {
  const res = [raw[0]];
  for (let i = 1; i < raw.length - 1; i++) {
    const p0 = raw[i - 1], p = raw[i], p1 = raw[i + 1], l1 = p.distanceTo(p0), l2 = p.distanceTo(p1), r = Math.min(rmax, l1 / 2.2, l2 / 2.2);
    if (r < 0.02) { res.push(p); continue; }
    const q0 = p.clone().addScaledVector(p0.clone().sub(p).normalize(), r), q1 = p.clone().addScaledVector(p1.clone().sub(p).normalize(), r);
    for (let k = 0; k <= 4; k++) { const t = k / 4; res.push(q0.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(q1, t * t)); }
  }
  res.push(raw[raw.length - 1]);
  return res.filter((p, i) => !i || p.distanceTo(res[i - 1]) > 0.01);
}
class Helix extends THREE.Curve { constructor(turns) { super(); this.n = turns || 7; } getPoint(t, v = new THREE.Vector3()) { const a = t * Math.PI * 2 * this.n; return v.set(Math.cos(a) * 0.2, t, Math.sin(a) * 0.2); } }

class Board {
  constructor(host, cb) {
    this.host = host; this.cb = cb; this.mode = 'ortho'; this.tool = 'wire'; this.col = 'grey'; this.power = false; this.sig = true; this.xray = false; this.free = false;
    const R = this.R = new THREE.WebGLRenderer({ antialias: true });
    R.setPixelRatio(Math.min(2, devicePixelRatio)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.outputEncoding = THREE.sRGBEncoding;
    host.prepend(R.domElement);
    const sc = this.scene = new THREE.Scene(); sc.background = new THREE.Color('#3a4147'); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.8;
    this.pc = new THREE.PerspectiveCamera(36, 1, 0.5, 600);
    this.oc = new THREE.OrthographicCamera(-30, 30, 20, -20, 0.1, 600);
    this.cp = new THREE.OrbitControls(this.pc, R.domElement); this.cp.enableDamping = true; this.cp.dampingFactor = 0.12; this.cp.minDistance = 5; this.cp.maxDistance = 180;
    this.co = new THREE.OrbitControls(this.oc, R.domElement); this.co.enableRotate = false; this.co.screenSpacePanning = true; this.co.minZoom = 0.8; this.co.maxZoom = 8;
    this.co.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.co.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    sc.add(new THREE.HemisphereLight(0xe4ebf2, 0x2c3238, 0.5));
    const fl = new THREE.DirectionalLight(0xdfe8ff, 0.14); fl.position.set(-40, -15, 45); sc.add(fl);
    const dl = new THREE.DirectionalLight(0xfff6ea, 0.62); dl.position.set(12, 26, 70); dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048);
    Object.assign(dl.shadow.camera, { left: -40, right: 40, top: 30, bottom: -30, near: 1, far: 200 }); dl.shadow.bias = -0.0004;
    sc.add(dl); sc.add(dl.target); dl.target.position.set(PCX, PCY, 0);
    this.helix = new THREE.TubeGeometry(new Helix(7), 160, 0.04, 5);
    this.coilGeo = new THREE.TubeGeometry(new Helix(10), 220, 0.05, 5);
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    this.labs = host.querySelector('.labs'); this.tip = host.querySelector('.tip');
    this.dash = this.mkDash(); this.solid = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.solid.needsUpdate = true;
    this.ringGeo = new THREE.TorusGeometry(0.42, 0.07, 8, 28); this.dotGeo = new THREE.CircleGeometry(0.3, 18);
    this.hitGeo = new THREE.SphereGeometry(0.45, 10, 8);
    this.bind();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
  }
  glowTex() {
    if (this._glow) return this._glow;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (this._glow = new THREE.CanvasTexture(c));
  }
  mkDash() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 4; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 4); const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, '#000'); gr.addColorStop(0.55, '#fff'); gr.addColorStop(0.7, '#fff'); gr.addColorStop(0.72, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 4);
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t;
  }
  get cam() { return this.mode === 'ortho' ? this.oc : this.pc; }
  get ctl() { return this.mode === 'ortho' ? this.co : this.cp; }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    this.R.setSize(w, h); this.pc.aspect = w / h; this.pc.updateProjectionMatrix();
    const a = w / h, fh = Math.max(PH / 2 + 0.6, (PW / 2 + 0.6) / a); Object.assign(this.oc, { left: -fh * a, right: fh * a, top: fh, bottom: -fh }); this.oc.updateProjectionMatrix();
    if (this.root && !this.sized) { this.sized = true; this.setCam(this.mode, true); }
  }
  M(c, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0.05 }, o || {})); }
  H(c, o) { const m = this.M(c, Object.assign({ roughness: 0.6 }, o)); this.hm.push(m); return m; }
  box(w, h, d, m, x, y, z, p) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; (p || this.root).add(b); return b; }
  cyl(r, l, m, x, y, z, p, seg) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, seg || 20), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); c.castShadow = true; (p || this.root).add(c); return c; }
  plane(w, h, t, x, y, z, p, o) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial(Object.assign({ map: t, roughness: 0.7 }, o || {}))); m.position.set(x, y, z); m.userData.skin = 1; (p || this.root).add(m); return m; }
  strip(m, x1, y1, x2, y2, z, p, t) { const L = Math.hypot(x2 - x1, y2 - y1), b = this.box(t || 0.14, L, 0.08, m, (x1 + x2) / 2, (y1 + y2) / 2, z, p); b.rotation.z = -Math.atan2(x2 - x1, y2 - y1); return b; }
  spring(x, y, z, len, p, axis) { const s = new THREE.Mesh(this.helix, this.mat.spring); s.position.set(x, y, z); s.scale.y = len; if (axis === 'z') s.rotation.x = -Math.PI / 2; s.userData.inner = true; p.add(s); return s; }
  dev(id, s) { const d = { id, s, g: new THREE.Group(), T: {}, anchors: [], ge: PARTS.geom(s) }; d.g.userData.dev = id; return d; }
  A(d, t, x, y, z, p) { const o = new THREE.Object3D(); o.position.set(x, y, z); (p || d.g).add(o); d.anchors.push([t, o]); }
  terms(d, r) {
    d.ge.T.forEach(T => {
      const g = d.g, z = T.z - 0.18;
      this.cyl(0.36, 0.1, this.mat.hole, T.x, T.y, z - 0.02, g, 16).userData.skin = 1;
      this.cyl(r || 0.24, 0.16, this.mat.screw, T.x, T.y, z + 0.06, g, 14).userData.skin = 1;
      const sl = this.box(0.34, 0.05, 0.04, this.mat.hole, T.x, T.y, z + 0.15, g); sl.rotation.z = 0.6; sl.userData.skin = 1;
      const hit = new THREE.Mesh(this.hitGeo, this.mat.hit); hit.position.set(T.x, T.y, z + 0.22); hit.userData = { term: d.id + ':' + T.n, dev: d.id }; g.add(hit); this.pick.push(hit);
      d.T[T.n] = { p: V(T.x, T.y, T.z), side: T.side, hit };
    });
  }

  /* vodivá dráha uvnitř přístroje mezi svorkami ta–tb: legs = [[strana 'a'|'b', body…]], parts = vodivé díly (kontakty, můstky…).
     Při průchodu proudu svítí a běžící vzor ukazuje směr – stejně jako vodiče. */
  cond(d, ta, tb, legs, parts) {
    const rec = { ek: ta + '|' + tb, ta: d.id + ':' + ta, tb: d.id + ':' + tb, legs: [], parts: [] };
    legs.forEach(([side, ...pts]) => {
      const P = smooth(pts.map(p => V(p[0], p[1], p[2])), 0.18);
      const c = new THREE.CatmullRomCurve3(P, false, 'centripetal'), geo = new THREE.TubeGeometry(c, Math.max(12, Math.ceil(c.getLength() * 8)), 0.075, 6);
      const t = this.dash.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, c.getLength() / 0.9), 1);
      const m = new THREE.Mesh(geo, this.M('#7a5536', { metalness: 0.55, roughness: 0.5, emissive: 0x000000, emissiveMap: this.solid }));
      m.userData.inner = true; m.castShadow = false; d.g.add(m); rec.legs.push({ side, m, t });
    });
    (parts || []).forEach(o => { o.material = o.material.clone(); rec.parts.push(o.material); });
    (d.cond = d.cond || []).push(rec);
  }
  condUpd(eng, dt) {
    if (this._int !== eng.int) { this._int = eng.int; this._im = {}; eng.int.forEach((e, i) => { this._im[e.dev + ':' + e.ta + '|' + e.tb] = i; }); }
    const v = eng.viz(), P = k => v.pot[eng.tix[k]] || 0;
    const glow = (p, f) => (p & 7) && (p & (p - 1)) ? [0xff00ff, 1] : (p & 7) ? [0xff2410, f ? 2.4 : 0.5] : (p & 8) && f ? [0x2a8cff, 2.4] : [0, 0];
    for (const d of Object.values(this.devs)) {
      if (d.hidden) continue;
      (d.bars || []).forEach(([k, m]) => { const p = P(k), [c] = glow(p, 1); m.emissive.setHex(c); m.emissiveIntensity = c ? 0.55 : 0; });
      (d.cond || []).forEach(c => {
        const i = this._im[d.id + ':' + c.ek]; if (i === undefined) return;
        const f = v.iflow[i] || 0, pa = P(c.ta), pb = P(c.tb), dir = f === 1 || f === -1;
        c.legs.forEach(L => {
          const m = L.m.material, [col, k] = glow(L.side === 'b' ? pb : pa, f);
          if (dir && k > 1) { if (m.emissiveMap !== L.t) { m.emissiveMap = L.t; m.needsUpdate = true; } L.t.offset.x -= dt * 1.6 * f; }
          else if (m.emissiveMap !== this.solid) { m.emissiveMap = this.solid; m.needsUpdate = true; }
          m.emissive.setHex(col); m.emissiveIntensity = k;
        });
        const [pc, pk] = glow(pa & 7 ? pa : pb, f);
        c.parts.forEach(m => { m.emissive.setHex(f ? pc : 0); m.emissiveIntensity = f ? Math.min(1, pk) : 0; });
      });
    }
  }

  /* ---------- stykač LC1D09 (+ přední pomocný blok LADN) ---------- */
  contactor(d) {
    const id = d.id, spec = d.s, g = d.g, blk = this.H('#2b2e31'), blk2 = this.H('#34383b');
    this.box(4.5, 7.8, 5.0, blk, 0, 0, DZ + 2.5, g);
    this.box(4.5, 6.0, 1.6, blk2, 0, 0, DZ + 5.8, g);
    this.terms(d);
    const lt = (items, y, z) => this.plane(4.4, 0.5, tex(items, 4.4, 0.5, { bg: '#2b2e31', fg: '#e8e8e8' }), 0, y, z, g);
    lt([[-1.35, 0, '1L1', 0.3], [0, 0, '3L2', 0.3], [1.35, 0, '5L3', 0.3]], 3.85, DZ + 5.01);
    lt([[-1.35, 0, '2T1', 0.3], [0, 0, '4T2', 0.3], [1.35, 0, '6T3', 0.3]], -3.85, DZ + 5.01);
    lt([[-1.6, 0, 'LC1D09', 0.26], [-0.55, 0, '13 NO', 0.26], [0.55, 0, '21 NC', 0.26], [1.6, 0, 'A1', 0.26]], 2.85, DZ + 6.61);
    lt([[-0.55, 0, '14 NO', 0.26], [0.55, 0, '22 NC', 0.26], [1.6, 0, 'A2', 0.26]], -2.85, DZ + 6.61);
    this.box(4.2, 2.9, 1.3, this.H('#1d2022'), 0, 0.1, DZ + 7.25, g);
    this.plane(4.1, 0.85, tex([[-1.1, 0.02, 'TeSys', 0.42, '#fff', 500], [0.95, 0.1, 'Schneider', 0.3, '#fff', 700], [1.1, -0.2, 'Electric', 0.22, '#fff', 500]], 4.1, 0.85, { bg: '#2fa84f' }), 0, 1.07, DZ + 7.91, g);
    this.plane(4.1, 1.95, tex([[-1.25, 0.6, 'Control', 0.24, '#d8d8d8', 500]], 4.1, 1.95, { bg: '#141618' }), 0, -0.36, DZ + 7.91, g, { transparent: true, opacity: 0.88 });
    const aux = spec.aux || [];
    const ZM = DZ + 2.8, st = this.mat.steel, ag = this.mat.silver, pl = this.mat.plastic, cu = this.mat.copper;
    this.box(4.0, 0.5, 2.2, st, 0, -3.25, ZM, g);
    [-1.4, 0, 1.4].forEach(x => this.box(0.55, 1.0, 2.2, st, x, -2.55, ZM, g));
    d.coilM = this.M('#b8692e', { metalness: 0.4, roughness: 0.4 });
    this.box(2.2, 0.95, 2.25, d.coilM, 0, -2.55, ZM, g);
    const mov = d.mov = new THREE.Group(); g.add(mov);
    this.box(4.0, 0.5, 2.2, st, 0, -1.3, ZM, mov);
    [-1.95, 1.95].forEach(x => this.box(0.24, 4.2, 0.3, pl, x, 0.85, ZM, mov));
    this.box(4.2, 0.28, 2.0, pl, 0, 2.95, ZM - 0.4, mov);
    const TZ = DZ + 5.18 - 0.25, TA = DZ + 6.78 - 0.25;
    [-1.35, 0, 1.35].forEach((x, i) => {
      const br = this.box(0.85, 0.16, 0.7, ag, x, 2.12, ZM, mov); this.box(0.1, 0.7, 0.1, pl, x, 2.5, ZM, mov);
      const fx = [-0.26, 0.26].map(o => this.box(0.3, 0.18, 0.7, ag, x + o, 1.6, ZM, g));
      this.cond(d, String(2 * i + 1), String(2 * i + 2), [
        ['a', [x, 3.3, TZ], [x, 3.3, ZM + 0.45], [x - 0.3, 3.0, ZM + 0.45], [x - 0.3, 1.75, ZM + 0.45], [x - 0.26, 1.6, ZM + 0.36]],
        ['b', [x + 0.26, 1.6, ZM + 0.36], [x + 0.3, 1.45, ZM + 0.6], [x + 0.3, 0.9, ZM + 1.35], [x + 0.3, -3.0, ZM + 1.35], [x, -3.3, ZM + 1.6], [x, -3.3, TZ]]
      ], fx.concat([br]));
    });
    const b13 = this.box(0.7, 0.16, 0.5, ag, -0.6, 1.0, ZM - 1.1, mov); this.box(0.08, 1.9, 0.08, pl, -0.6, 2.0, ZM - 1.1, mov);
    const f13 = [-0.2, 0.2].map(o => this.box(0.26, 0.16, 0.5, ag, -0.6 + o, 0.5, ZM - 1.1, g));
    const b21 = this.box(0.7, 0.16, 0.5, ag, 0.6, 0.3, ZM - 1.1, mov); this.box(0.08, 2.6, 0.08, pl, 0.6, 1.65, ZM - 1.1, mov);
    const f21 = [-0.2, 0.2].map(o => this.box(0.26, 0.16, 0.5, ag, 0.6 + o, 0.47, ZM - 1.1, g));
    [[-1, '13', '14', 0.5, f13.concat([b13])], [1, '21', '22', 0.47, f21.concat([b21])]].forEach(([sg, a, b, yc, parts]) => {
      const xt = 0.55 * sg, xo = 0.8 * sg, xi = 0.4 * sg;
      this.cond(d, a, b, [
        ['a', [xt, 2.25, TA], [xt, 2.25, ZM - 0.7], [0.95 * sg, 1.8, ZM - 0.7], [0.95 * sg, yc + 0.2, ZM - 0.7], [xo, yc, ZM - 0.84]],
        ['b', [xi, yc, ZM - 0.84], [0.3 * sg, yc - 0.25, ZM - 1.45], [0.3 * sg, -3.7, ZM - 1.45], [xt, -3.75, ZM], [xt, -3.75, DZ + 5.6], [xt, -2.25, DZ + 5.6], [xt, -2.25, TA]]
      ], parts);
    });
    this.cond(d, 'A1', 'A2', [
      ['a', [1.6, 2.25, TA], [1.6, 2.25, ZM + 1.75], [1.9, 1.9, ZM + 1.75], [1.9, -1.9, ZM + 1.75], [1.15, -2.3, ZM + 0.9]],
      ['b', [1.15, -2.8, ZM + 0.9], [1.6, -2.75, ZM + 1.75], [1.6, -2.25, ZM + 2.1], [1.6, -2.25, TA]]
    ]);
    /* ukazatel sepnutí (bílý → zelený) a oranžová kontrolka cívky – na čele stykače, s nástavbou na čele LADN */
    d.flagM = this.M('#f2f2f2', { roughness: 0.5 }); d.dotM = this.M('#1c130e', { roughness: 0.4 });
    const zf = aux.length ? DZ + 9.93 : DZ + 7.95;
    /* s nástavbou LADN stačí oranžová kontrolka – praporek by byl zbytečně dvakrát */
    if (!aux.length) d.flag3 = this.box(1.1, 0.35, 0.05, d.flagM, -1.1, -0.5, zf, mov);
    const dot = new THREE.Mesh(this.kmDotGeo || (this.kmDotGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 24)), d.dotM);
    dot.rotation.x = Math.PI / 2; dot.position.set(1.55, aux.length ? -0.7 : -0.9, zf); g.add(dot);
    d.spr = [-1.95, 1.95].map(x => this.spring(x, -3.0, ZM, 1.95, g));
    this.A(d, 'Cívka A1–A2', 0, -2.55, ZM + 1.15); this.A(d, 'Pevné jádro', -1.9, -3.3, ZM + 1.1); this.A(d, 'Kotva (pohyblivá)', -1.4, -1.3, ZM + 1.1, mov);
    this.A(d, 'Vratná pružina', 1.95, -2.4, ZM + 0.25); this.A(d, 'Nosič kontaktů', 0.4, 2.95, ZM + 0.6, mov);
    this.A(d, 'Hlavní kontakty 1-2, 3-4, 5-6', -1.35, 1.6, ZM + 0.35); this.A(d, 'Pomocný 13-14 (NO)', -0.6, 1.25, ZM - 0.85); this.A(d, 'Pomocný 21-22 (NC)', 0.6, 0.47, ZM - 0.85);
    if (aux.length) {
      this.box(3.8, 3.1, 2.0, this.H('#3a3d40'), 0, 0.1, DZ + 8.9, g);
      const ax = aux.length === 1 ? [0] : [-0.75, 0.75], ZA = DZ + 8.9, bm = new THREE.Group(); g.add(bm); d.auxM = bm;
      /* táhlo bloku zapadá do nosiče kontaktů stykače – pohybuje se s ním */
      this.box(0.4, 0.4, 1.6, pl, 0, 0.8, ZA - 0.4, bm); [this.box(0.4, 2.55, 0.4, pl, 0, 1.875, DZ + 7.45, bm),
       this.box(0.5, 0.35, DZ + 7.3 - (ZM + 0.55), this.M('#e0a030'), 0, 2.95, (DZ + 7.3 + ZM + 0.55) / 2, mov)]
        .forEach(m => { m.userData.inner = true; m.visible = !!this.xray; m.castShadow = false; });
      this.A(d, 'Spojka: blok jede s nosičem kontaktů', 0.3, 2.95, DZ + 6.0, mov);
      const TL = DZ + 10.08 - 0.25;
      aux.forEach(([a, b, k], i) => {
        const x = ax[i], yb = k === 'no' ? 0.68 : -0.08;
        const fx = [-0.22, 0.22].map(o => this.box(0.22, 0.14, 0.4, ag, x + o, 0.05, ZA, g));
        const br = this.box(0.62, 0.12, 0.4, ag, x, yb, ZA, bm); this.box(0.06, 0.95 - yb, 0.06, pl, x, (yb + 0.95) / 2, ZA - 0.25, bm);
        this.cond(d, a, b, [
          ['a', [x, 1.0, TL], [x, 1.0, ZA + 0.38], [x - 0.22, 0.8, ZA + 0.38], [x - 0.22, 0.2, ZA + 0.38], [x - 0.22, 0.05, ZA + 0.21]],
          ['b', [x + 0.22, 0.05, ZA + 0.21], [x + 0.22, -0.1, ZA + 0.38], [x + 0.22, -0.65, ZA + 0.38], [x, -0.85, ZA + 0.38], [x, -0.85, TL]]
        ], fx.concat([br]));
      });
      this.plane(3.6, 0.42, tex(aux.map(([a, b, k], i) => [ax[i], 0, a + ' ' + k.toUpperCase(), 0.24]).concat([[1.45, 0, 'LADN', 0.2, '#9aa']]), 3.6, 0.42, { bg: '#3a3d40' }), 0, 1.5, DZ + 9.91, g);
      this.plane(3.6, 0.42, tex(aux.map(([a, b], i) => [ax[i], 0, b, 0.24]), 3.6, 0.42, { bg: '#3a3d40' }), 0, -1.35, DZ + 9.91, g);
      this.A(d, 'Pomocný blok ' + aux.map(a => a[0] + '-' + a[1]).join(', '), ax[0], 0.05, ZA + 0.3);
    }
    this.plane(1.4, 0.5, tex([[0, 0, id, 0.36, '#15191b', 700]], 1.4, 0.5, { bg: '#f4f1e2' }), 1.35, -1.55, aux.length ? DZ + 9.92 : DZ + 7.92, g);
    d.upd = eng => {
      const s = eng.d[id]; mov.position.y = -0.5 * s.pos; if (d.auxM) d.auxM.position.y = -0.5 * s.pos;
      d.spr.forEach(sp => sp.scale.y = 1.95 - 0.5 * s.pos);
      d.coilM.emissive.setRGB(s.coil ? 0.6 : 0, s.coil ? 0.2 : 0, 0);
      const on = s.pos > 0.5; if (d.flagOn !== on) { d.flagOn = on; d.flagM.color.set(on ? '#0e6a28' : '#f2f2f2'); }
      if (d.dotOn !== !!s.coil) { d.dotOn = !!s.coil; d.dotM.color.set(s.coil ? '#ff3c00' : '#1c130e'); d.dotM.emissive.set(s.coil ? '#5a1200' : '#000000'); }
    };
    d.focus = V(0, -0.3, DZ + 4);
  }

  /* ---------- tepelné relé R100A ---------- */
  thermal(d) {
    const id = d.id, g = d.g, br = this.H('#4b2c27'), br2 = this.H('#5a3630'), cu = this.mat.copper, ag = this.mat.silver;
    this.box(8.4, 5.4, 0.25, this.mat.steel, 0, 0, DZ - 0.2, g);
    this.box(7.4, 4.6, 3.2, br, 0, 0, DZ + 1.6, g);
    this.box(7.4, 1.0, 1.4, br, 0, 1.8, DZ + 3.9, g); this.box(7.4, 1.0, 1.4, br, 0, -1.8, DZ + 3.9, g);
    this.box(7.4, 2.5, 1.2, br2, 0, 0, DZ + 5.2, g);
    /* výplň mezi řadami svorek – bez ní by mechanismus koukal ven (při průhledných krytech zprůhlední) */
    this.box(7.4, 2.62, 1.42, br, 0, 0, DZ + 3.9, g);
    this.terms(d);
    const xs = [-2.9, -1.45, 0, 1.45, 2.9];
    this.plane(7.2, 0.4, tex(['1', '97', '3', '95', '5'].map((t, i) => [xs[i], 0, t, 0.3, '#ddd']), 7.2, 0.4, { bg: '#4b2c27' }), 0, 2.3, DZ + 4.62, g);
    this.plane(7.2, 0.4, tex(['2', '98', '4', '96', '6'].map((t, i) => [xs[i], 0, t, 0.3, '#ddd']), 7.2, 0.4, { bg: '#4b2c27' }), 0, -2.3, DZ + 4.62, g);
    const dial = new THREE.Group(); dial.position.set(-1.6, 0, DZ + 5.95); g.add(dial);
    this.cyl(1.0, 0.3, this.M('#d6d8d4'), 0, 0, 0, dial, 32); this.cyl(0.22, 0.32, this.M('#c8302a'), 0, 0, 0.02, dial, 16);
    this.box(0.12, 0.8, 0.05, this.M('#333'), 0, 0.45, 0.17, dial);
    dial.traverse(o => { if (o.isMesh) o.userData.skin = 1; });
    const rs = d.rs = this.box(1.2, 0.5, 0.4, this.M('#141414'), 0.8, 0, DZ + 5.95, g); rs.userData = { act: 'reset', dev: id }; this.pick.push(rs);
    this.plane(0.9, 1.8, tex([[0, 0, 'R 100 A', 0.3, '#111', 700]], 0.9, 1.8, { bg: '#f5f5f2' }), 2.85, 0, DZ + 5.81, g);
    d.flag = this.box(0.5, 0.5, 0.1, this.M('#ff3a2a', { emissive: 0x551000 }), 0.8, 0.7, DZ + 5.84, g);
    this.plane(1.6, 0.4, tex([[0, 0, id, 0.32, '#15191b', 700]], 1.6, 0.4, { bg: '#f4f1e2' }), 0.6, -0.85, DZ + 5.81, g);
    const ZI = DZ + 3.4, bim = this.M('#b9bec2', { metalness: 0.7, roughness: 0.35 }), bim2 = this.M('#c87f4a', { metalness: 0.7, roughness: 0.35 });
    const TT = DZ + 4.78 - 0.25;
    d.bims = [-2.9, 0, 2.9].map((x, i) => {
      const p = new THREE.Group(); p.position.set(x, -1.25, ZI); g.add(p);
      this.box(0.12, 2.2, 0.14, bim, -0.06, 1.1, 0, p); this.box(0.12, 2.2, 0.14, bim2, 0.06, 1.1, 0, p);
      const hc = new THREE.Mesh(this.coilGeo, cu); hc.scale.set(0.85, 1.5, 0.85); hc.position.set(0, 0.2, 0); p.add(hc);
      this.cond(d, String(2 * i + 1), String(2 * i + 2), [
        ['a', [x, 1.75, TT], [x, 1.75, ZI - 0.45], [x - 0.4, 1.45, ZI - 0.45], [x - 0.4, -1.0, ZI - 0.45], [x - 0.2, -1.05, ZI - 0.05]],
        ['b', [x + 0.2, 0.55, ZI - 0.05], [x + 0.4, 0.4, ZI - 0.45], [x + 0.4, -1.45, ZI - 0.45], [x, -1.75, ZI - 0.45], [x, -1.75, TT]]
      ], [hc]);
      return p;
    });
    /* diferenciální šoupátko: ohnuté bimetaly ho posouvají doprava */
    const bar = d.bar = new THREE.Group(); g.add(bar);
    const ZS = ZI + 1.15, pl = this.mat.plastic, red = this.M('#d23a2a'), blu = this.M('#2f6fd0');
    this.box(6.3, 0.16, 0.16, pl, 0, 1.05, ZI + 0.05, bar);
    [-2.9, 0, 2.9].forEach(x => this.box(0.1, 0.3, 0.2, pl, x + 0.2, 1.05, ZI + 0.05, bar));
    this.box(0.14, 0.14, ZS - ZI - 0.05, pl, 3.08, 1.05, (ZI + 0.05 + ZS) / 2, bar);
    /* kompenzační páka (úhlová, sama je z bimetalu – vyrovná teplotu okolí) */
    const cl = d.cl = new THREE.Group(); cl.position.set(3.3, 1.5, ZS); g.add(cl);
    this.cyl(0.12, 0.3, this.mat.steel, 0, 0, 0, cl, 12);
    this.box(0.14, 0.62, 0.14, bim, 0, -0.31, 0, cl); this.box(0.95, 0.14, 0.14, bim, -0.475, 0, 0, cl);
    /* táhlo z konce páky dolů na kolébku */
    const pr = d.pr = this.box(0.12, 1.595, 0.12, red, 2.35, 1.5 - 1.595 / 2, ZS, g);
    /* skoková kolébka s můstky obou kontaktů */
    const ss = d.ss = new THREE.Group(); ss.position.set(0, -0.55, ZS); g.add(ss);
    this.box(4.2, 0.14, 0.14, blu, 0.35, 0, 0, ss); this.cyl(0.14, 0.3, this.mat.steel, 0, 0, 0, ss, 12);
    this.box(0.1, 0.1, 0.3, blu, 0, 0, 0.15, ss); this.box(0.1, 0.6, 0.1, blu, 0, 0.3, 0.3, ss);
    { const an = this.box(0.4, 0.16, 0.3, this.mat.steel, 0, -1.58, ZS + 0.3, g); an.userData.inner = true; }
    d.snap = this.spring(0, -1.5, ZS + 0.3, 1, g); d.snap.scale.set(0.7, 1, 0.7);
    [[1.45, '95', '96'], [-1.45, '97', '98']].forEach(([x, a1, b1]) => {
      const fx = [-0.3, 0.3].map(o => this.box(0.26, 0.14, 0.4, ag, x + o, -0.12, ZS, g));
      const br = this.box(0.85, 0.13, 0.4, ag, x, 0.15, 0, ss);
      this.cond(d, a1, b1, [
        ['a', [x, 1.75, TT], [x, 1.75, ZS + 0.45], [x - 0.3, 1.4, ZS + 0.45], [x - 0.3, 0.1, ZS + 0.45], [x - 0.3, -0.05, ZS + 0.21]],
        ['b', [x + 0.3, -0.05, ZS + 0.21], [x + 0.3, 0.1, ZS + 0.45], [x + 0.3, 1.2, ZS + 0.45], [x + 0.55, 1.4, ZS + 0.45], [x + 0.55, -1.75, ZS + 0.45], [x, -1.75, ZS + 0.45], [x, -1.75, TT]]
      ], fx.concat([br]));
    });
    /* reset: tyčka stlačí levou stranu kolébky zpět přes mrtvý bod */
    const RL = DZ + 5.75 - ZS - 0.1;
    this.box(1.75, 0.14, 0.14, pl, -0.875, -0.55, -0.25, rs); this.box(0.14, 0.14, RL, pl, -1.75, -0.55, -0.25 - RL / 2, rs);
    d.tp = 0;
    this.A(d, '1. Proud motoru ohřeje bimetaly – ohnou se', 0, 0.2, ZI + 0.2);
    this.A(d, '2. Diferenciální šoupátko jede doprava', -2.0, 1.05, ZI + 0.2, bar);
    this.A(d, '3. Kompenzační páka se pootočí a táhlem tlačí na kolébku', -0.5, 0.1, 0.1, cl);
    this.A(d, '4. Skoková pružina – za mrtvým bodem kolébku překlopí', 0, -1.2, ZS + 0.35);
    this.A(d, '95-96 (NC): v klidu sepnut, po vybavení rozepne', 1.45, 0.3, 0.25, ss); this.A(d, '97-98 (NO): po vybavení sepne', -1.45, 0.3, 0.25, ss);
    this.A(d, 'Nastavení proudu', -1.6, 0.9, DZ + 6.1); this.A(d, 'Reset – stlačí kolébku zpět', 0.8, -0.2, DZ + 6.2);
    const AS = 0.1;
    d.upd = (eng, dt) => {
      const s = eng.d[id], h = Math.min(1.1, s.heat);
      d.flag.visible = s.trip; rs.position.z = DZ + 5.95 + (s.trip ? 0.35 : 0);
      d.bims.forEach(p => p.rotation.z = -h * 0.18);
      bim2.emissive.setRGB(0.5 * Math.min(1, h), 0.08 * Math.min(1, h), 0);
      bar.position.x = h * 0.38;
      const tc = Math.max(0, bar.position.x - 0.08) / 0.45; cl.rotation.z = tc;
      const tipY = 1.5 - 0.95 * Math.sin(tc), tipX = 3.3 - 0.95 * Math.cos(tc);
      pr.position.set(tipX, tipY - 1.595 / 2, ZS);
      const sp = Math.max(-1, Math.min(1, (tipY - 1.595 + 0.48) / 2.35)), thp = Math.max(0.004, Math.min(AS, Math.asin(sp)));
      d.tp += ((s.trip ? 1 : 0) - d.tp) * Math.min(1, dt * (s.trip ? 40 : 12));
      const th = (1 - d.tp) * thp + d.tp * -AS; ss.rotation.z = th;
      const P = V(-0.6 * Math.sin(th), -0.55 + 0.6 * Math.cos(th), 0), A0 = V(0, -1.5, 0), dv = P.clone().sub(A0);
      d.snap.rotation.z = -Math.atan2(dv.x, dv.y); d.snap.scale.y = dv.length();
    };
    d.focus = V(0, 0, DZ + 3.2);
  }

  /* ---------- modulové přístroje: jistič Eaton, tlačítko OEZ MTX, signálka MSV ---------- */
  modular(d) {
    const id = d.id, s = d.s, kind = s.t, g = d.g;
    const eaton = kind === 'mcb1' || kind === 'mcb3', w = d.ge.w, hh = d.ge.h;
    const H = this.H(eaton ? '#f1f1ef' : '#dcdfe1');
    this.box(w, hh, 4.4, H, 0, 0, DZ + 2.2, g);
    this.box(w, 4.6, 2.2, H, 0, 0, DZ + 5.5, g);
    [1, -1].forEach(sg => { const b = this.box(w, 0.6, 1.0, H, 0, sg * 2.6, DZ + 4.9, g); b.rotation.x = sg * 0.5; });
    this.terms(d);
    const bg = eaton ? '#f1f1ef' : '#dcdfe1', T = d.ge.T;
    const top = T.filter(t => t.side > 0), bot = T.filter(t => t.side < 0);
    this.plane(w - 0.1, 0.4, tex(top.map(t => [t.x, 0, t.n, 0.28, '#333']), w - 0.1, 0.4, { bg }), 0, hh / 2 - 1.55, DZ + 4.41, g);
    this.plane(w - 0.1, 0.4, tex(bot.map(t => [t.x, 0, t.n, 0.28, '#333']), w - 0.1, 0.4, { bg }), 0, -hh / 2 + 1.55, DZ + 4.41, g);
    const zf = DZ + 6.61, ZI = DZ + 2.6, cu = this.mat.copper, ag = this.mat.silver;
    if (eaton) {
      this.plane(Math.min(w - 0.2, 1.6), 0.4, tex([[0, 0, 'E·T·N', 0.3, '#111', 800]], 1.6, 0.4, { bg }), 0, 1.85, zf, g);
      const lev = d.lev = new THREE.Group(); lev.position.set(0, 0.6, zf); g.add(lev);
      const lm = this.box(kind === 'mcb3' ? 4.7 : 0.75, 1.3, 0.9, kind === 'mcb3' ? this.M('#1c1c1c') : this.M('#9aa0a6'), 0, 0, 0.35, lev);
      lm.userData = { act: 'mcb', dev: id }; this.pick.push(lm);
      d.ind = (kind === 'mcb3' ? [-1.75, 0, 1.75] : [0]).map(x => this.box(0.45, 0.28, 0.05, this.M('#d22'), x, -1.0, zf + 0.02, g));
      this.plane(w - 0.3, 0.32, tex([[0, 0, kind === 'mcb3' ? 'AZ-3-C16' : 'PL7-B6/1', 0.24, '#333']], w - 0.3, 0.32, { bg }), 0, -1.7, zf, g);
      const TM = DZ + 4.58 - 0.25, ty = hh / 2 - 0.9, poles = kind === 'mcb3' ? [-1.75, 0, 1.75] : [0], st = this.mat.steel, pl = this.mat.plastic;
      const red = this.M('#d23a2a'), bimM = this.M('#b9bec2', { metalness: 0.7, roughness: 0.35 });
      d.arcM = this.M('#30363b', { metalness: 0.5, emissive: 0x000000 });
      const link = (m) => { const b = this.box(0.1, 1, 0.1, m, 0, 0, 0, g); return b; };
      const orient = (b, p, q) => { const dv = q.clone().sub(p); b.position.copy(p).add(q).multiplyScalar(0.5); b.scale.y = Math.max(0.01, dv.length()); b.quaternion.setFromUnitVectors(V(0, 1, 0), dv.normalize()); };
      d.P = poles.map((px, pi) => {
        const o = { px };
        /* zkratová spoušť: cívka s úderníkem míří na pohyblivý kontakt */
        const c = new THREE.Mesh(this.coilGeo, cu); c.scale.set(1.5, 1.0, 1.5); c.rotation.x = Math.PI / 2; c.position.set(px, 1.3, DZ + 2.8); g.add(c);
        o.pl = this.box(0.14, 0.14, 1.4, st, px, 1.3, DZ + 3.1, g);
        const fc = this.box(0.3, 0.3, 0.2, ag, px, 1.0, DZ + 2.4, g);
        this.box(0.1, 1.15, 0.06, st, px, 0.45, DZ + 2.55, g);
        [0, 1, 2, 3, 4, 5].forEach(k => this.box(0.55, 0.05, 0.9, d.arcM, px, -0.15 - k * 0.17, DZ + 2.3, g));
        /* pohyblivý kontakt na otočném raménku */
        const arm = o.arm = new THREE.Group(); arm.position.set(px, -0.3, DZ + 1.2); g.add(arm);
        const ab = this.box(0.12, 1.64, 0.12, cu, 0, 0.65, 0.5, arm); ab.rotation.x = 0.656;
        const at = this.box(0.3, 0.6, 0.18, ag, 0, 1.3, 1.0, arm);
        this.cyl(0.1, 0.3, st, 0, 0, 0, arm, 10).rotation.set(0, 0, Math.PI / 2);
        const ts = this.spring(px, -1.1, DZ + 1.05, 0.7, g); ts.scale.set(0.6, 0.7, 0.6);
        /* bimetal (přetížení) */
        const bm = this.box(0.14, 1.4, 0.12, bimM, px, -2.4, DZ + 3.3, g);
        o.tr = this.box(0.1, 1.9, 0.1, pl, px, -0.75, DZ + 3.1, g);
        /* mechanismus: páčka – horní táhlo – západka – dolní táhlo – raménko */
        o.l1 = link(pl); o.l2 = link(pl); o.lat = this.box(0.26, 0.22, 0.26, red, px, 0, 0, g);
        this.cond(d, String(2 * pi + 1), String(2 * pi + 2), [
          ['a', [px, ty, TM], [px, ty, DZ + 3.95], [px, 1.75, DZ + 3.95], [px, 1.3, DZ + 3.85]],
          ['a', [px, 1.3, DZ + 2.75], [px, 1.0, DZ + 2.55]],
          ['b', [px, -0.3, DZ + 1.15], [px, -1.0, DZ + 0.75], [px, -1.6, DZ + 3.0], [px, -1.7, DZ + 3.3]],
          ['b', [px, -3.1, DZ + 3.3], [px, -ty, DZ + 3.3], [px, -ty, TM]]
        ], [c, fc, ab, at, bm]);
        if (pi === poles.length - 1) {
          this.A(d, 'Zkratová spoušť – cívka s úderníkem', px, 1.3, DZ + 3.6); this.A(d, 'Pevný kontakt', px, 1.0, DZ + 2.4);
          this.A(d, 'Pohyblivý kontakt', 0, 1.3, 1.0, arm); this.A(d, 'Zhášecí komora – oblouk se rozdělí na plíšky', px, -0.6, DZ + 2.4);
          this.A(d, 'Bimetal – při přetížení se ohne a táhlem uvolní západku', px, -2.4, DZ + 3.35);
          this.A(d, 'Pružina kontaktu – po uvolnění západky odmrští raménko', px, -0.9, DZ + 1.05);
          o.labLat = true;
        }
        return o;
      });
      if (poles.length > 1) { this.box(4.0, 0.12, 0.12, pl, 0, 0.25, DZ + 3.1, g); this.A(d, 'Společná vypínací lišta – vypne všechny 3 póly', -1.0, 0.25, DZ + 3.15); }
      d.latA = this.A(d, 'Západka – spojuje páčku s kontaktem', poles[poles.length - 1], 0.25, DZ + 3.1);
      this.A(d, 'Ovládací páčka', 0, 0.6, zf + 0.8);
      d.hp = 1; d.ap = 0; d.strike = 0; d.wasOn = true;
      d.side = true; d.sideOff = V(11, 1.2, 2.2); d.focus = V(0, 0.2, DZ + 3.0);
      const R = (y, z, a) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
      d.upd = (eng, dt) => {
        const on = eng.d[id].on;
        if (d.wasOn && !on && eng.fault && eng.fault.dev === id) d.strike = 1;
        d.wasOn = on;
        d.hp += ((on ? 1 : 0) - d.hp) * Math.min(1, dt * 12);
        const tripping = d.strike > 0.01;
        d.ap += ((on ? 0 : 1) - d.ap) * Math.min(1, dt * (on ? 10 : tripping ? 60 : 25));
        d.strike = Math.max(0, d.strike - dt * 2.2);
        lev.rotation.x = 0.5 - d.hp;
        d.ind.forEach(m => m.material.color.set(on ? '#d42020' : '#20a040'));
        d.arcM.emissive.setHex(d.strike > 0.55 ? 0xff7a20 : 0); d.arcM.emissiveIntensity = d.strike > 0.55 ? 1.5 : 0;
        const ang = -0.6 * d.ap, hr = lev.rotation.x;
        d.P.forEach(o => {
          o.arm.rotation.x = ang;
          o.pl.position.z = DZ + 3.1 - 0.6 * Math.min(1, d.strike * 2.2);
          const [cy, cz] = R(-0.3, -1.25, hr), C = V(o.px, 0.6 + cy, zf + cz);
          const [ay, az] = R(0.55, 0.45, ang), Aw = V(o.px, -0.3 + ay, DZ + 1.2 + az);
          const L = C.clone().lerp(Aw, 0.6); o.lat.position.copy(L);
          orient(o.l1, C, L); orient(o.l2, L, Aw);
          o.tr.position.set(o.px, -0.75 + (L.y - 0.25) * 0.5 + 0.15 * d.strike, DZ + 3.1);
        });
      };
    } else {
      this.plane(1.6, 0.5, tex([[-0.25, 0.05, 'OEZ', 0.3, '#1f4fa8', 800], [0.45, -0.1, 'Minia', 0.16, '#1f4fa8']], 1.6, 0.5, { bg }), 0, 1.85, zf, g);
      this.plane(1.6, 0.36, tex([[0, 0, kind === 'pb' ? 'MTX' : 'MSV', 0.24, '#555']], 1.6, 0.36, { bg }), 0, -1.9, zf, g);
      if (kind === 'pb') {
        const col = s.col === 'red' ? '#d9262a' : s.col === 'black' ? '#202020' : '#2db34a';
        const mv = new THREE.Group(); g.add(mv); d.mv = mv; d.side = true; d.focus = V(0, 0.9, DZ + 2.4);
        const b = this.box(1.05, 0.95, 0.6, this.M(col, { roughness: 0.35 }), 0, 0.9, zf + 0.3, mv); b.userData = { act: 'press', dev: id }; this.pick.push(b);
        this.box(1.0, 1.0, 0.05, this.M('#f4f4f2'), 0, -0.45, zf + 0.02, g);
        /* táhlo hmatníku nese kontaktní můstek a talířek pružiny; pružina se opírá o dno pouzdra a stiskem se stlačuje */
        this.box(0.22, 0.22, 5.6, this.mat.plastic, 0, 0.9, DZ + 3.45, mv);
        this.box(0.75, 0.75, 0.12, this.mat.plastic, 0, 0.9, DZ + 1.4, mv);
        this.box(0.85, 0.85, 0.08, this.mat.steel, 0, 0.9, DZ + 0.3, g);
        d.spr = this.spring(0, 0.9, DZ + 1.34, 1.0, g, 'z'); d.spr.scale.set(1.5, 1.0, 1.5);
        const ZC = DZ + 2.0; d.fx = [];
        [-0.5, 0.5].forEach(o => d.fx.push(this.box(0.3, 0.3, 0.2, this.M('#d9dcdf', { metalness: 0.9, roughness: 0.25 }), o, 0.9, ZC, g)));
        const br = this.box(1.35, 0.32, 0.14, ag, 0, 0.9, ZC + (s.nc ? -0.17 : 0.55), mv), TP = DZ + 4.58 - 0.25, ty = hh / 2 - 0.9;
        this.cond(d, s.nc ? '11' : '13', s.nc ? '12' : '14', [
          ['a', [0, ty, TP], [0, ty, ZC - 0.25], [-0.5, 1.4, ZC - 0.25], [-0.5, 0.9, ZC - 0.11]],
          ['b', [0.5, 0.9, ZC - 0.11], [0.5, 0.4, ZC - 0.25], [0, -ty + 0.4, ZC - 0.25], [0, -ty, ZC - 0.1], [0, -ty, TP]]
        ], [br]);
        this.A(d, 'Hmatník', 0, 0.9, zf + 0.6, mv); this.A(d, 'Vratná pružina (stlačí se stiskem)', 0.3, 0.9, DZ + 0.8);
        this.A(d, s.nc ? 'Můstek – v klidu přitlačen ke kontaktům' : 'Můstek – v klidu odtažen od kontaktů', 0, 0.75, ZC + (s.nc ? -0.17 : 0.55), mv);
        this.A(d, s.nc ? 'Rozpínací kontakt 11-12 (NC)' : 'Spínací kontakt 13-14 (NO)', 0.5, 0.9, ZC + 0.2);
        d.p = 0;
        d.upd = (eng, dt) => {
          const pr = eng.d[id].pr; d.p += ((pr ? 1 : 0) - d.p) * Math.min(1, dt * 30);
          mv.position.z = -0.4 * d.p; d.spr.position.z = DZ + 1.34 + mv.position.z; d.spr.scale.y = d.spr.position.z - (DZ + 0.34);
          const closed = s.nc ? !pr : pr; d.fx.forEach(m => m.material.emissive.setHex(closed ? 0x1d8f3a : 0));
        };
      } else {
        const c = new THREE.Color(s.col);
        d.lm = this.M(c.clone().multiplyScalar(0.3), { roughness: 0.25, emissive: 0x000000, transparent: true, opacity: 0.92 });
        d.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex(), color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
        d.glow.scale.set(3.6, 3.6, 1); d.glow.position.set(0, 0.3, zf + 0.6); g.add(d.glow);
        this.box(1.05, 1.05, 0.3, d.lm, 0, 0.3, zf + 0.15, g);
        this.box(1.3, 2.6, 0.08, this.M('#1f6b3a'), 0, 0.0, DZ + 3.2, g);
        d.led = this.M(c, { emissive: 0x000000, roughness: 0.3 });
        [-0.25, 0.25].forEach(x => [0.05, 0.55].forEach(y => this.cyl(0.14, 0.4, d.led, x, y, DZ + 6.1, g, 12)));
        const rz = this.box(0.55, 0.2, 0.2, this.M('#c8b48a'), 0, -0.8, DZ + 3.35, g);
        const rc = this.box(0.35, 0.35, 0.15, this.M('#222'), 0, -1.3, DZ + 3.35, g), TP = DZ + 4.58 - 0.25, ty = hh / 2 - 0.9;
        this.cond(d, 'X1', 'X2', [
          ['a', [0, ty, TP], [0, ty, DZ + 3.32], [0, 1.3, DZ + 3.32], [0, 0.85, DZ + 5.9]],
          ['b', [0, -0.15, DZ + 5.9], [0, -0.5, DZ + 3.5], [0, -0.68, DZ + 3.4]],
          ['b', [0, -1.48, DZ + 3.35], [0, -2.0, DZ + 3.32], [0, -ty, DZ + 3.32], [0, -ty, TP]]
        ], [rz, rc]);
        this.A(d, 'LED diody', 0.3, 0.3, DZ + 6.3); this.A(d, 'Předřadný odpor', 0.3, -0.8, DZ + 3.5); this.A(d, 'Usměrňovač', 0.2, -1.3, DZ + 3.5);
        d.upd = eng => { const on = eng.d[id].on; d.lm.emissive.set(on ? c : 0x000000); d.lm.emissiveIntensity = on ? 2.2 : 0; d.led.emissive.set(on ? c : 0x000000); d.led.emissiveIntensity = on ? 2 : 0; d.glow.material.opacity = on ? 0.95 : 0; };
      }
    }
    this.plane(1.5, 0.42, tex([[0, 0, id, 0.3, '#15191b', 700]], 1.5, 0.42, { bg: '#f4f1e2' }), 0, -2.9, DZ + 4.45, g);
    d.focus = d.focus || V(0, 0, DZ + 3.5);
  }

  /* ---------- svorkovnice ---------- */
  block(d) {
    const id = d.id, g = d.g, list = PARTS.blockList(d.s), sp = 0.66;
    list.forEach((l, i) => {
      const x = (i - (list.length - 1) / 2) * sp, col = l === 'N' ? '#2f6fd0' : l === 'PE' ? '#2e9a3c' : '#9aa1a6';
      this.box(0.6, 4.8, 4.4, this.H(col), x, 0, DZ + 2.2, g);
      if (l === 'PE') this.box(0.62, 0.5, 4.42, this.H('#e8d21e'), x, 0.6, DZ + 2.2, g);
      this.cyl(0.2, 0.12, this.mat.screw, x, -1.7, DZ + 4.46, g, 12).userData.skin = 1;
      (d.bars = d.bars || []).push([id + ':' + l, this.box(0.3, 3.8, 0.12, this.mat.copper.clone(), x, 0, DZ + 3.2, g).material]);
      [1.7, -1.7].forEach(y => this.box(0.44, 0.6, 0.6, this.mat.steel, x, y, DZ + 3.6, g));
    });
    this.terms(d, 0.2);
    const w = list.length * sp;
    this.plane(w, 0.5, tex(list.map((l, i) => [(i - (list.length - 1) / 2) * sp, 0, l, 0.26, '#111', 700]), w, 0.5, { bg: '#f4f4f0' }), 0, 0.1, DZ + 4.41, g);
    this.plane(Math.max(2.2, w), 0.45, tex([[0, 0, id + (d.s.t === 'xs' ? ' přívod' : ' motor'), 0.26, '#111', 700]], Math.max(2.2, w), 0.45, { bg: '#f4f1e2' }), 0, -3.0, DZ + 0.02, g);
    this.A(d, 'Proudová spojka (mosaz)', 0, 0, DZ + 3.3); this.A(d, 'Šroubová klec', 0, 1.7, DZ + 3.9);
    d.focus = V(0, 0, DZ + 2.5);
  }

  motor(x, y, z, six) {
    const g = new THREE.Group(); g.position.set(x, y, z); this.root.add(g);
    const body = this.M('#3d6e88', { roughness: 0.45, metalness: 0.2 });
    this.cyl(3.4, 8.5, body, 0, 0, 0, g, 40);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; if (Math.abs(a - Math.PI / 2) < 0.4) continue; const f = this.box(0.16, 0.55, 7.6, body, Math.cos(a) * 3.55, Math.sin(a) * 3.55, 0, g); f.rotation.z = a + Math.PI / 2; }
    this.cyl(3.5, 0.8, body, 0, 0, 4.5, g, 40); this.cyl(3.3, 2.1, this.M('#273339'), 0, 0, -5.3, g, 40);
    this.box(3.0, 1.5, 3.2, body, 0, 4.1, 0, g);
    const rot = this.rotor = new THREE.Group(); rot.position.set(0, 0, 5); g.add(rot);
    this.cyl(0.45, 3, this.mat.screw, 0, 0, 1.4, rot, 16);
    this.cyl(2.0, 0.6, this.M('#e0e2e3', { metalness: 0.6, roughness: 0.3 }), 0, 0, 2.9, rot, 36);
    this.box(0.45, 1.9, 0.08, this.M('#f2b705'), 0, 0.95, 3.24, rot); this.box(0.45, 0.45, 0.08, this.M('#15191b'), 0, -1.5, 3.24, rot);
    const pl = this.plane(2.4, 1.2, tex([[0, 0.15, 'M 3~', 0.5, '#111'], [0, -0.3, six ? '400/690 V' : '230/400 V', 0.26, '#333']], 2.4, 1.2, { bg: '#c9ced1' }), 3.6, 0, 0.4, g); pl.rotation.y = Math.PI / 2;
    return g;
  }

  /* ---------- sestavení desky ---------- */
  load(task) {
    this.cancel();
    if (this.root) { this.scene.remove(this.root); this.root.traverse(o => { if (o.geometry && ![this.helix, this.coilGeo, this.hitGeo, this.ringGeo, this.dotGeo, this.kmDotGeo].includes(o.geometry)) o.geometry.dispose(); }); }
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.task = task; this.free = !!task.free; this.hm = []; this.pick = []; this.devs = {}; this.wires = []; this.wkey = ''; this.sel = null; this.focusDev = null;
    this.mat = {
      screw: this.M('#c9ccce', { metalness: 0.85, roughness: 0.3 }), hole: this.M('#121416'), steel: this.M('#59616a', { metalness: 0.6, roughness: 0.45 }),
      silver: this.M('#d9dcdf', { metalness: 0.9, roughness: 0.25 }), plastic: this.M('#e6d9b8'), spring: this.M('#8c949b', { metalness: 0.9, roughness: 0.3 }),
      copper: this.M('#c87533', { metalness: 0.8, roughness: 0.35 }), braid: this.M('#d8a070', { metalness: 0.6, roughness: 0.6 }),
      flag: this.M('#f2f2f2'), hit: new THREE.MeshBasicMaterial({ visible: false })
    };
    for (const [id, s] of Object.entries(task.devs)) this.addDev(id, s);
    const pc = document.createElement('canvas'); pc.width = pc.height = 64; const pg = pc.getContext('2d');
    pg.fillStyle = '#fff'; pg.fillRect(0, 0, 64, 64); pg.clearRect(14, 14, 36, 36);
    const pt = new THREE.CanvasTexture(pc); pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.repeat.set(PW / 1.1, PH / 1.1);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(PW, PH, 0.2), this.M('#545b60', { alphaMap: pt, alphaTest: 0.5, metalness: 0.15, roughness: 0.75 }));
    plate.position.set(PCX, PCY, -0.1); plate.receiveShadow = true; this.root.add(plate);
    const rt = document.createElement('canvas'); rt.width = 256; rt.height = 32; const rg = rt.getContext('2d');
    rg.fillStyle = '#fff'; rg.fillRect(0, 0, 256, 32); for (let i = 0; i < 4; i++) rg.clearRect(20 + i * 64, 12, 34, 8);
    const rtx = new THREE.CanvasTexture(rt); rtx.wrapS = THREE.RepeatWrapping; rtx.repeat.set(PW / 8, 1);
    PARTS.RAILS.forEach(y => { const r = this.box(PW - 2.4, 3.5, 0.75, this.M('#a7adb1', { metalness: 0.35, roughness: 0.5, alphaMap: rtx, alphaTest: 0.5 }), PCX, y, DZ / 2); r.castShadow = false; });
    /* kabelové žlaby s hřebínkovými stěnami */
    const tc = document.createElement('canvas'); tc.width = 64; tc.height = 32; const tg = tc.getContext('2d');
    tg.fillStyle = '#fff'; tg.fillRect(0, 0, 64, 32); tg.clearRect(40, 0, 18, 24);
    const ductM = this.M('#6a7075', { roughness: 0.85 });
    const ductW = len => { const t = new THREE.CanvasTexture(tc); t.wrapS = THREE.RepeatWrapping; t.repeat.set(len / 1.0, 1); return this.M('#767c80', { roughness: 0.85, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide }); };
    PARTS.DUCTS.forEach(([x1, y1, x2, y2]) => {
      const w = x2 - x1, h = y2 - y1, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, hor = w > h;
      this.box(w, h, 0.1, ductM, cx, cy, 0.05).castShadow = false;
      if (hor) [y1, y2].forEach(y => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.0), ductW(w)); m.rotation.x = Math.PI / 2; m.position.set(cx, y, 1.0); this.root.add(m); });
      else [x1, x2].forEach(x => { const m = new THREE.Mesh(new THREE.PlaneGeometry(h, 2.0), ductW(h)); m.rotation.set(Math.PI / 2, Math.PI / 2, 0); m.position.set(x, cy, 1.0); this.root.add(m); });
    });
    this.box(400, 200, 0.4, this.M('#20262b', { roughness: 0.95 }), PCX, 0, -6).castShadow = false;
    const six = task.devs.XM && task.devs.XM.n === 6;
    this.motorG = this.motor(PX2 + 7, PY1 + 2, 6, six);
    const cab = this.M('#2a2d30', { roughness: 0.7 }), cabW = this.M('#f2f2f0', { roughness: 0.6 });
    const mgeo = this.tube([V(PX2 - 1, PY2 - 1.5, 1.2), V(PX2 + 1, PY2 - 2, 2), V(PX2 + 4, 0, 4), V(PX2 + 7, PY1 + 6, 6)], 0.35);
    this.mdash = this.dash.clone(); this.mdash.needsUpdate = true; this.mdash.repeat.set(Math.max(1, mgeo.parameters.path.getLength() / 1.2), 1);
    this.mcable = new THREE.Mesh(mgeo, this.M('#2a2d30', { roughness: 0.7, emissive: 0xff7a1a, emissiveIntensity: 0, emissiveMap: this.mdash })); this.root.add(this.mcable);
    this.mring = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.16, 8, 48), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0 }));
    this.mring.position.set(0, 0, 3.0); this.motorG.add(this.mring);
    this.root.add(new THREE.Mesh(this.tube([V(PX1 + 1, PY2 - 1, 1.2), V(PX1 - 1, PY2 + 1, 2), V(PX1 - 3, PY2 + 8, 3), V(PX1 - 4, PY2 + 30, 3)], 0.38), cabW));
    this.home = { t: V(PCX, PCY, 2) };
    this.hiG = new THREE.Group(); this.root.add(this.hiG); this.fxG = new THREE.Group(); this.root.add(this.fxG);
    this.applyVis(); this.setCam(this.mode === 'mech' ? 'ortho' : this.mode, true);
  }
  addDev(id, s) {
    const d = this.dev(id, s);
    if (s.t === 'km') this.contactor(d);
    else if (s.t === 'ol') this.thermal(d);
    else if (s.t === 'mcb1' || s.t === 'mcb3' || s.t === 'pb' || s.t === 'lamp') this.modular(d);
    else if (s.t === 'xs' || s.t === 'xm') this.block(d);
    else return;
    const L = this.task.layout[id] || { x: 0, y: 9 };
    d.g.position.set(L.x, L.y, 0); this.root.add(d.g); this.devs[id] = d;
    d.g.traverse(o => { if (o.isMesh && !o.userData.term && !o.userData.act) o.userData.dev = id; });
  }
  sync(id) { const d = this.devs[id], L = this.task.layout[id]; if (d && L) { d.g.position.set(L.x, L.y, 0); this.wkey = ''; } }
  applyVis() {
    const t = this.task;
    for (const [id, d] of Object.entries(this.devs)) {
      const pw = d.s.t === 'mcb3' || d.s.t === 'xm', sg = t.sigDev && t.sigDev.has(id);
      d.hidden = (!this.power && pw) || (!this.sig && sg);
      d.g.visible = !d.hidden && (this.mode !== 'mech' || d === this.focusDev);
      for (const [n, T] of Object.entries(d.T)) { const k = id + ':' + n; T.off = d.hidden || (!this.power && Eng.isPower(t, k)) || (!this.sig && Eng.isSignal(t, k)); T.hit.userData.off = T.off; }
    }
    this.wkey = '';
  }
  setVis(power, sig) { this.power = power; this.sig = sig; if (this.root) this.applyVis(); }

  /* ---------- vodiče ve žlabech ---------- */
  tube(P, r) { const c = new THREE.CatmullRomCurve3(P, false, 'centripetal'); return new THREE.TubeGeometry(c, Math.min(500, Math.max(16, Math.ceil(c.getLength() * 3))), r || 0.12, 6); }
  port(key) {
    const [id, t] = key.split(':'), d = this.devs[id]; if (!d || !d.T[t]) return null;
    return { p: d.T[t].p.clone().add(d.g.position), side: d.T[t].side, d };
  }
  /* 2D trasa → 3D: ze svorky nad čelem přístroje, přes okraj žlabu do jeho hloubky */
  path3(pts, a, b, lane, ka, kb) {
    const zd = 0.55 + (lane % 5) * 0.22;
    const end = (P, nxt, off) => {
      const d = P.d, edge = d.g.position.y + P.side * (d.ge.h / 2 + 0.35), z = P.p.z, x = P.p.x + off;
      const r = [V(x, P.p.y, z), V(x, P.p.y + P.side * 0.35, z + 0.3), V(x, edge, z + 0.3)];
      if (Math.abs(nxt[1] - edge) > 0.9) r.push(V(x, edge + P.side * 0.6, Math.max(2.4, Math.min(z, 3.2))));
      r.push(V(x, nxt[1], zd));
      return r;
    };
    const A = end(a, pts[1], ka), B = end(b, pts[pts.length - 2], kb).reverse();
    return smooth(A.concat(pts.slice(2, -2).map(([x, y]) => V(x, y, zd)), B), 0.4);
  }
  setWires(list, nUser) {
    const key = list.map(w => w.a + w.b + w.col + (w.r ? JSON.stringify(w.r) : '')).join('|') + nUser + this.power + this.sig + Object.values(this.devs).map(d => d.g.position.x + ',' + d.g.position.y).join();
    if (key === this.wkey) return; this.wkey = key; this.nUser = nUser;
    this.wires.forEach(w => { if (w.m.parent) this.root.remove(w.m); if (w.m.geometry) w.m.geometry.dispose(); if (w.hm) w.hm.geometry.dispose(); if (w.t) w.t.dispose(); });
    const TP = {}, cnt = {};
    const vis = list.map((w, i) => {
      if (i >= nUser) return null;
      const a = this.port(w.a), b = this.port(w.b); if (!a || !b || a.d.hidden || b.d.hidden) return null;
      TP[w.a] = { x: a.p.x, y: a.p.y, side: a.side, rail: a.d.g.position.y }; TP[w.b] = { x: b.p.x, y: b.p.y, side: b.side, rail: b.d.g.position.y };
      return w;
    });
    const R = PARTS.route(vis, TP);
    this.wires = list.map((w, i) => {
      if (!vis[i] || !R[i]) return { m: new THREE.Mesh(), w, none: true };
      const a = this.port(w.a), b = this.port(w.b);
      const ka = (cnt[w.a] = (cnt[w.a] || 0) + 1) - 1, kb = (cnt[w.b] = (cnt[w.b] || 0) + 1) - 1;
      const path = this.path3(R[i].pts, a, b, R[i].lane, ka * 0.14, kb * 0.14), geo = this.tube(path, 0.12), t = this.dash.clone(); t.needsUpdate = true;
      t.repeat.set(Math.max(1, geo.parameters.path.getLength() / 1.4), 1);
      const m = new THREE.Mesh(geo, this.M(WIRE_COL[w.col] || w.col || '#888', { roughness: 0.45, emissive: 0x000000, emissiveMap: this.solid }));
      m.userData = { wire: i }; this.root.add(m);
      /* neviditelná silnější trubka – snazší najetí a klik na vodič */
      const hm = new THREE.Mesh(this.tube(path, 0.34), this.hitMat || (this.hitMat = new THREE.MeshBasicMaterial({ visible: false })));
      hm.userData = m.userData; m.add(hm);
      return { m, w, t, hm };
    });
  }
  flash(a, b) { this.flashKey = a + '|' + b; this.flashT = 0.9; }

  /* ---------- zvýraznění ---------- */
  ring(p, col, s) { const r = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true })); r.position.copy(p); r.position.z += 0.25; r.renderOrder = 10; if (s) r.scale.setScalar(s); this.hiG.add(r); return r; }
  highlight(h) {
    this.hiG.clear(); this.hovR = null; this.hiTerms = new Set();
    if (h) {
      (h.net || h.terms || (h.term ? [h.term] : [])).forEach(k => { this.hiTerms.add(k); const p = this.port(k); if (p && !p.d.hidden) this.ring(p.p, 0xffb000); });
      this.hiNet = !!h.net;
      if (h.dev && !h.term && !h.terms && !h.net && this.devs[h.dev] && !this.devs[h.dev].hidden) { const b = new THREE.BoxHelper(this.devs[h.dev].g, 0xffb000); b.material.depthTest = false; b.renderOrder = 9; this.hiG.add(b); }
    }
    this.drawErr();
  }
  setErrors(list) { this.err = list || []; this.drawErr(); }
  drawErr() { (this.errR || []).forEach(r => this.hiG.remove(r)); this.errR = (this.err || []).map(k => { const p = this.port(k); return p && !p.d.hidden ? this.ring(p.p, 0xff2020, 1.15) : null; }).filter(Boolean); }

  /* ---------- kamera, pohled dovnitř ---------- */
  setCam(mode, now) {
    this.mode = mode; this.focusDev = null; this.cp.enabled = mode === 'persp'; this.co.enabled = mode === 'ortho';
    if (this.root) this.applyVis();
    this.labs.innerHTML = ''; this.labEls = [];
    if (this.hm) this.setX(this.xray);
    const v3 = this.task && this.task.view3d;
    if (mode === 'ortho' && v3) { this.fly(V(v3.x, v3.y, 100), V(v3.x, v3.y, 0), true, this.oc, this.co); this.oc.zoom = v3.zoom; this.oc.updateProjectionMatrix(); }
    else if (mode === 'ortho') this.fly(V(PCX, PCY, 100), V(PCX, PCY, 0), true, this.oc, this.co);
    else {
      const tn = Math.tan(18 * Math.PI / 180), d = Math.max((PW / 2 + 1) / (tn * this.pc.aspect), (PH / 2 + 1) / tn) * 1.02;
      this.fly(this.home.t.clone().add(V(0.18 * d, 0.08 * d, d * 0.98)), this.home.t, now, this.pc, this.cp);
    }
  }
  setX(on) {
    const f = this.mode === 'mech' ? this.focusDev : null;
    this.hm.forEach(m => { m.transparent = on || !!f; m.opacity = on || f ? 0.13 : 1; m.depthWrite = !(on || f); m.needsUpdate = true; });
    for (const d of Object.values(this.devs)) d.g.traverse(o => { const ins = !!((on && !f) || (f && d === f)); if (o.userData.skin) o.visible = !ins; if (o.userData.inner) o.visible = ins; });
  }
  setXray(on) { this.xray = on; if (this.hm) this.setX(on); }
  mech(id) {
    const d = this.devs[id]; if (!d || d.hidden) return false;
    this.cancel(); this.mode = 'mech'; this.focusDev = d; this.cp.enabled = true; this.co.enabled = false;
    this.applyVis(); this.setX(this.xray);
    const c = d.g.position.clone().add(d.focus || V(0, 0, 3)), sz = Math.max(d.ge.w, d.ge.h);
    this.pc.position.copy(V(PCX, PCY, 90)); this.cp.target.copy(V(PCX, PCY, 0));
    /* tlačítko má mechanismus v hloubce – díváme se víc z boku */
    const off = d.sideOff ? d.sideOff.clone() : d.side ? V(10.5, 3, 8.5) : V(sz * 0.5, sz * 0.25, sz * 1.15 + 5);
    this.fly(c.clone().add(off), c, false, this.pc, this.cp);
    this.labs.innerHTML = '';
    this.labEls = d.anchors.map(([t, o]) => { const e = document.createElement('div'); e.className = 'lab'; e.textContent = t; this.labs.appendChild(e); return [e, o]; });
    return true;
  }
  fly(p, t, now, cam, ctl) {
    cam = cam || this.cam; ctl = ctl || this.ctl;
    if (now) { cam.position.copy(p); ctl.target.copy(t); if (cam.isOrthographicCamera) { cam.zoom = 1; cam.updateProjectionMatrix(); } ctl.update(); this.anim = null; return; }
    this.anim = { cam, ctl, p0: cam.position.clone(), t0: ctl.target.clone(), p, t, k: 0 };
  }

  /* ---------- snímek ---------- */
  update(eng, dt) {
    for (const d of Object.values(this.devs)) if (d.upd) d.upd(eng, dt);
    this.condUpd(eng, dt);
    this.setWires(eng.all, eng.user.length);
    const mech = this.mode === 'mech', v = eng.viz();
    if (this.flashT > 0) this.flashT -= dt;
    this.wires.forEach((o, i) => {
      if (o.none) return;
      o.m.visible = !mech;
      const w = o.w, f = v.wflow[i] || 0, pa = v.pot[eng.tix[w.a]] || 0, m = o.m.material;
      let col = 0, inten = 0;
      if ((pa & 7) && (pa & (pa - 1))) { col = 0xff00ff; inten = 1; }
      else if (pa & 7) { col = w.pw ? 0xff7a1a : 0xff2a1a; inten = f ? 1.6 : 0.2; }
      else if (pa & 8 && f) { col = 0x2a8cff; inten = 1.6; }
      const hl = this.sel === i || this.hovW === i || (this.hiTerms && (this.hiNet ? this.hiTerms.has(w.a) && this.hiTerms.has(w.b) : this.hiTerms.has(w.a) || this.hiTerms.has(w.b)));
      const fl = this.flashT > 0 && this.flashKey === w.a + '|' + w.b;
      if (f && !hl && !fl) { if (m.emissiveMap !== o.t) { m.emissiveMap = o.t; m.needsUpdate = true; } o.t.offset.x -= dt * 1.6 * (f === -1 ? -1 : 1); }
      else if (m.emissiveMap !== this.solid) { m.emissiveMap = this.solid; m.needsUpdate = true; }
      if (fl) { col = 0x40ff70; inten = 0.3 + 0.7 * Math.abs(Math.sin(this.flashT * 10)); }
      else if (hl) { col = 0xffb000; inten = 0.9; }
      m.emissive.setHex(col); m.emissiveIntensity = inten;
    });
    if (this.rotor) this.rotor.rotation.z -= eng.d.M.w * dt * Math.PI * 2 * 2;
    /* proud do motoru: běžící pruhy na kabelu a svítící prstenec, síla podle proudu */
    const M = eng.d.M, mon = eng.supply && !['off', 'open'].includes(M.mode) && M.I > 0.02;
    if (this.mcable) { this.mcable.material.emissiveIntensity = mon ? Math.min(2.2, 0.8 + M.I * 0.5) : 0; if (mon) this.mdash.offset.x -= dt * 1.8; }
    if (this.mring) this.mring.material.opacity = mon ? 0.35 + 0.25 * Math.sin(performance.now() / 160) : 0;
  }
  frame(dt) {
    if (this.anim) {
      const a = this.anim; a.k = Math.min(1, a.k + dt / 0.6); const e = 1 - Math.pow(1 - a.k, 3);
      a.cam.position.lerpVectors(a.p0, a.p, e); a.ctl.target.lerpVectors(a.t0, a.t, e); if (a.k >= 1) this.anim = null;
    }
    this.ctl.update();
    if (this.wd && this.startRing) this.startRing.scale.setScalar(1.3 + 0.3 * Math.sin(performance.now() / 120));
    this.R.render(this.scene, this.cam);
    if (this.labEls && this.labEls.length) {
      const w = this.host.clientWidth, h = this.host.clientHeight, v = new THREE.Vector3();
      this.labEls.forEach(([e, o]) => { o.getWorldPosition(v); v.project(this.cam); e.style.display = v.z < 1 ? '' : 'none'; e.style.transform = `translate(${((v.x + 1) / 2 * w).toFixed(1)}px,${((1 - v.y) / 2 * h).toFixed(1)}px)`; });
    }
  }

  /* ---------- myš ---------- */
  setPtr(ev) { const r = this.R.domElement.getBoundingClientRect(); this.ptr.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1); this.ray.setFromCamera(this.ptr, this.cam); }
  hit(ev) {
    if (!this.root) return null;
    this.setPtr(ev);
    const vis = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const list = this.pick.filter(o => !o.userData.off && vis(o));
    const wl = []; this.wires.forEach(w => { if (!w.none && w.m.visible) wl.push(w.hm || w.m); });
    const h0 = this.ray.intersectObjects(list, false)[0], hw = this.ray.intersectObjects(wl, false)[0];
    /* svorky a ovládací prvky mají přednost před širokou zónou vodiče */
    const h = h0 && (!hw || h0.distance < hw.distance + 1.2) ? h0 : hw;
    if (h) return h.object.userData;
    const d = this.ray.intersectObjects(Object.values(this.devs).filter(d => d.g.visible).map(d => d.g), true)[0];
    return d ? { dev: d.object.userData.dev, body: true } : null;
  }
  planePt(z) { const p = new THREE.Vector3(); return this.ray.ray.intersectPlane(new THREE.Plane(V(0, 0, 1), -z), p) ? p : null; }
  bind() {
    const host = this.host, cv = this.R.domElement; let held = null, down = null, drag = null;
    const release = () => { this.cp.enabled = this.mode !== 'ortho'; this.co.enabled = this.mode === 'ortho'; };
    host.addEventListener('pointerdown', ev => {
      if (ev.target !== cv) return;
      down = { x: ev.clientX, y: ev.clientY, u: null };
      if (ev.button === 2) { if (this.wd) { this.cancel(); ev.stopPropagation(); } return; }
      const u = this.hit(ev); down.u = u;
      const grab = () => { this.cp.enabled = this.co.enabled = false; try { cv.setPointerCapture(ev.pointerId); } catch (e) { } };
      if (!u) { if (this.wd) this.cancel(); return; }
      if (u.act === 'press') { held = u.dev; this.cb.press(held, true); grab(); return; }
      if (u.act === 'mcb') { this.cb.mcb(u.dev); grab(); down.done = true; return; }
      if (u.act === 'reset') { this.cb.reset(); grab(); down.done = true; return; }
      if (this.tool === 'erase') { if (u.wire !== undefined || (u.body && this.free && u.dev !== 'XS')) grab(); return; }
      if (u.term) { grab(); if (this.wd) { this.finish(u.term); down.done = true; } else { this.begin(u.term); drag = { t: u.term }; } return; }
      if (this.wd) { this.cancel(); return; }
      if (u.body && u.dev !== 'XS' && (this.free || this.mode === 'ortho')) {
        const d = this.devs[u.dev], p = this.planePt(0); if (!p) return;
        drag = { dev: u.dev, dx: d.g.position.x - p.x, dy: d.g.position.y - p.y }; grab();
      }
    }, true);
    const up = ev => {
      if (held) { this.cb.press(held, false); held = null; }
      const moved = down && ev && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 6;
      if (drag && drag.t) {
        const u = ev && this.hit(ev);
        if (u && u.term && u.term !== drag.t) this.finish(u.term);
        else if (moved && !(u && u.term)) this.cancel();
      } else if (drag && drag.dev) { if (drag.moved) this.cb.moveDev(drag.dev, drag.nx, drag.ny); }
      else if (down && !moved && ev && !down.done) {
        const u = down.u;
        if (this.tool === 'erase' && u) { if (u.wire !== undefined) this.cb.remove(u.wire); else if (u.body && this.free && u.dev !== 'XS') this.cb.removeDev(u.dev); }
        else if (u && u.wire !== undefined) { this.sel = this.sel === u.wire ? null : u.wire; this.cb.select(this.sel === null ? null : this.wires[u.wire].w); }
        else if (!u && this.sel !== null) { this.sel = null; this.cb.select(null); }
      }
      drag = null; down = null; release();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => up(null));
    cv.addEventListener('contextmenu', ev => { if (this.wd) ev.preventDefault(); });
    cv.addEventListener('pointerleave', () => { if (this.tip) this.tip.hidden = true; if (!drag && this.hkey) { this.hkey = ''; this.hovW = null; this.highlight(null); this.cb.hover(null); } });
    cv.addEventListener('dblclick', ev => { const u = this.hit(ev); if (u && u.dev && !u.term && this.mode !== 'mech') this.cb.mech(u.dev); });
    cv.addEventListener('pointermove', ev => {
      if (drag && drag.dev) {
        this.setPtr(ev); const p = this.planePt(0); if (!p) return;
        const y = p.y + drag.dy, ry = PARTS.RAILS.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a);
        if (!drag.moved && down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < 5) return;
        drag.moved = true; drag.nx = Math.round((p.x + drag.dx) * 10) / 10; drag.ny = ry + (this.task.devs[drag.dev].t === 'ol' ? 0.4 : 0);
        this.devs[drag.dev].g.position.set(drag.nx, drag.ny, 0); return;
      }
      const u = this.hit(ev), tOk = u && u.term;
      if (this.wd) this.drawPrev(tOk ? u.term : null);
      const key = u ? (u.term || (u.wire !== undefined ? 'w' + u.wire : u.act ? 'a' + u.dev : u.dev)) : '';
      cv.style.cursor = !u ? (this.wd ? 'crosshair' : '') : this.tool === 'erase' && (u.wire !== undefined || (u.body && this.free)) ? 'not-allowed' : (u.body && !u.act && u.dev !== 'XS') ? 'grab' : (u.act || u.term || u.wire !== undefined) ? 'pointer' : '';
      if (key !== this.hkey) {
        this.hkey = key; this.hovW = null; this.highlight(null);
        if (this.hovR) { this.hiG.remove(this.hovR); this.hovR = null; }
        if (tOk) { const p = this.port(u.term); this.hovR = this.ring(p.p, this.wd ? 0x22dd55 : 0xffd000, 1.6); this.cb.hover({ dev: u.dev, term: u.term }); this.showTip(ev, this.termLabel(u.term)); }
        else if (u && u.wire !== undefined) { const w = this.wires[u.wire].w; this.hovW = u.wire; this.cb.hover({ terms: [w.a, w.b], wire: true }); this.showTip(ev, 'Vodič ' + w.a + ' ↔ ' + w.b + (this.tool === 'erase' ? ' – klikněte pro smazání' : ' – klik = připnout (pak Delete smaže)')); }
        else if (u && u.act) { this.cb.hover({ dev: u.dev }); this.showTip(ev, { press: 'Držte pro stisk tlačítka ' + u.dev, mcb: 'Klik: zapnout / vypnout ' + u.dev, reset: 'Reset tepelného relé ' + u.dev }[u.act]); }
        else if (u && u.dev) { this.cb.hover({ dev: u.dev }); this.showTip(ev, u.dev + ' – ' + (this.task.devs[u.dev].role || '') + (u.dev !== 'XS' ? (this.tool === 'erase' && this.free ? ' · klik = odebrat' : ' · tažením přesunete') : '') + ' · dvojklik = pohled dovnitř'); }
        else { this.cb.hover(null); if (this.tip) this.tip.hidden = true; }
      } else if (this.tip && !this.tip.hidden) this.moveTip(ev);
    });
    addEventListener('keydown', ev => { if (ev.key === 'Escape') this.cancel(); });
  }
  termLabel(k) {
    const t = k.split(':')[1], kind = { '13': 'NO', '14': 'NO', '21': 'NC', '22': 'NC', '11': 'NC', '12': 'NC', '33': 'NO', '34': 'NO', '53': 'NO', '54': 'NO', '61': 'NC', '62': 'NC', '95': 'NC', '96': 'NC', '97': 'NO', '98': 'NO', A1: 'cívka', A2: 'cívka', X1: 'signálka', X2: 'signálka' }[t];
    return k + (kind ? ' (' + kind + ')' : '') + (this.tool === 'erase' ? '' : this.wd ? (this.wd.t === k ? ' – začátek vodiče' : ' – pusťte / klikněte: konec vodiče') : ' – táhněte na jinou svorku, nebo klikněte');
  }
  begin(t) {
    this.wd = { t };
    const p = this.port(t);
    this.startRing = this.ring(p.p, 0x22dd55, 1.3); this.hiG.remove(this.startRing); this.fxG.add(this.startRing);
    for (const d of Object.values(this.devs)) if (!d.hidden) for (const [n, T] of Object.entries(d.T)) if (!T.off && d.id + ':' + n !== t) {
      const m = new THREE.Mesh(this.dotGeo, new THREE.MeshBasicMaterial({ color: 0x22dd55, transparent: true, opacity: 0.45, depthTest: false }));
      m.position.copy(T.p).add(d.g.position); m.position.z += 0.3; m.renderOrder = 8; this.fxG.add(m);
    }
    this.prevM = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: WIRE_COL[this.col] || this.col, depthTest: false, transparent: true, opacity: 0.9 }));
    this.prevM.renderOrder = 11; this.fxG.add(this.prevM);
    this.cb.status('Vodič z ' + t + ' → pusťte nebo klikněte na cílovou svorku (zelené body). Esc nebo pravé tlačítko zruší.', true);
  }
  drawPrev(target) {
    const A = this.port(this.wd.t), snap = target && target !== this.wd.t;
    let B = snap ? this.port(target).p.clone() : this.planePt(A.p.z + 0.5);
    if (!B) return;
    if (snap) B.z += 0.3;
    const a = A.p.clone(); a.z += 0.3;
    const mid = a.clone().lerp(B, 0.5); mid.z = Math.max(a.z, B.z) + 1.2;
    this.prevM.geometry.dispose(); this.prevM.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, B), 24, 0.13, 6);
    this.prevM.material.color.set(snap ? 0x22dd55 : (WIRE_COL[this.col] || this.col));
  }
  finish(t) { const a = this.wd.t; this.cancel(); if (a !== t) this.cb.add(a, t); }
  cancel() {
    if (!this.wd) return; this.wd = null;
    this.fxG.clear(); this.startRing = null; if (this.prevM) { this.prevM.geometry.dispose(); this.prevM = null; }
    this.cb.status('');
  }
  showTip(ev, t) { if (!this.tip) return; this.tip.textContent = t; this.tip.hidden = false; this.moveTip(ev); }
  moveTip(ev) { const r = this.host.getBoundingClientRect(); this.tip.style.transform = `translate(${ev.clientX - r.left + 14}px,${ev.clientY - r.top + 16}px)`; }
}
G.Board = Board; G.WIRE_COL = WIRE_COL;
})(window);
