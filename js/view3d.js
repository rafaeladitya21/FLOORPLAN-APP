/* DenahKu — tampilan 3D & "lihat dari kamera" (Three.js, tanpa internet).
   Satuan: cm. Denah (x, y) → 3D (x, tinggi, y). Rotasi denah searah jarum jam → rotation.y = -rad(rot).
   Arah depan objek = sumbu -Y denah = -Z lokal 3D. */
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoundedBoxGeometry } from './vendor/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/addons/environments/RoomEnvironment.js';
import { EffectComposer } from './vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/addons/postprocessing/RenderPass.js';
import { GTAOPass } from './vendor/addons/postprocessing/GTAOPass.js';
import { OutputPass } from './vendor/addons/postprocessing/OutputPass.js';

const DK = window.DK;
const $ = s => document.querySelector(s);
const rad = d => d * Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const WALL_H = 280, DOOR_H = 210, SILL_H = 90, WIN_TOP = 215;
const CAM_H = { tripod: 150, dolly: 130, gimbal: 150, handheld: 160, crane: 300, drone: 1200 };
const camElev = it => it.elev ?? CAM_H[it.rig] ?? 150;
const lightElev = it => it.elev ?? (it.kind === 'practical' ? 230 : it.kind === 'tube' || it.kind === 'mini' ? 120 : 210);
const ASPECTS = { '16:9': 16 / 9, '2.39:1': 2.39, '1.85:1': 1.85, '4:3': 4 / 3, '9:16': 9 / 16 };

// ---------- Tekstur prosedural (abu-abu, diwarnai lewat material) ----------
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvasTex(size, paint, tile) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData.tile = tile; return t;
}
function noise(ctx, S, n, a, r, size = 1) { for (let i = 0; i < n; i++) { const v = Math.floor(r() * 255); ctx.fillStyle = `rgba(${v},${v},${v},${a})`; ctx.fillRect(r() * S, r() * S, size, size); } }
const TEX = {};
function tex(name) {
  if (TEX[name]) return TEX[name];
  const r = rng(name.length * 977 + 13);
  switch (name) {
    case 'parquet': return TEX[name] = canvasTex(1024, (x, S) => {
      const rows = 8, rh = S / rows;
      for (let i = 0; i < rows; i++) {
        let px = -r() * S * .5;
        while (px < S) {
          const L = S * (.45 + r() * .4), l = 78 + r() * 18;
          x.fillStyle = `hsl(0,0%,${l}%)`; x.fillRect(px, i * rh, L, rh);
          for (let g = 0; g < 9; g++) { x.strokeStyle = `rgba(0,0,0,${.03 + r() * .05})`; x.lineWidth = 1 + r() * 1.5; x.beginPath(); const gy = i * rh + r() * rh; x.moveTo(px, gy); x.bezierCurveTo(px + L * .3, gy + (r() - .5) * 8, px + L * .7, gy + (r() - .5) * 8, px + L, gy + (r() - .5) * 4); x.stroke(); }
          x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(px, i * rh, 2, rh);
          px += L;
        }
        x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(0, i * rh, S, 2);
      }
    }, 120);
    case 'grain': return TEX[name] = canvasTex(512, (x, S) => {
      x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, S, S);
      for (let g = 0; g < 70; g++) { x.strokeStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${.04 + r() * .07})`; x.lineWidth = .6 + r() * 2.2; x.beginPath(); const gy = r() * S; x.moveTo(0, gy); for (let k = 1; k <= 8; k++) x.lineTo(S * k / 8, gy + Math.sin(k + g) * 3 + (r() - .5) * 3); x.stroke(); }
    }, 90);
    case 'plaster': return TEX[name] = canvasTex(512, (x, S) => { x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, S, S); noise(x, S, 9000, .05, r, 2); noise(x, S, 1500, .04, r, 5); }, 160);
    case 'fabric': return TEX[name] = canvasTex(256, (x, S) => {
      x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < S; i += 2) { x.fillStyle = `rgba(0,0,0,${.04 + r() * .04})`; x.fillRect(i, 0, 1, S); x.fillStyle = `rgba(255,255,255,${.04 + r() * .05})`; x.fillRect(0, i, S, 1); }
      noise(x, S, 2500, .05, r, 1);
    }, 25);
    case 'concrete': return TEX[name] = canvasTex(512, (x, S) => { x.fillStyle = '#cfcfcf'; x.fillRect(0, 0, S, S); noise(x, S, 14000, .07, r, 2); noise(x, S, 900, .06, r, 7); }, 300);
    case 'marble': return TEX[name] = canvasTex(512, (x, S) => {
      x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, S, S);
      for (let g = 0; g < 14; g++) { x.strokeStyle = `rgba(90,90,90,${.06 + r() * .1})`; x.lineWidth = .5 + r() * 1.5; x.beginPath(); let px = r() * S, py = 0; x.moveTo(px, py); while (py < S) { px += (r() - .5) * 40; py += 20 + r() * 30; x.lineTo(px, py); } x.stroke(); }
    }, 120);
    case 'rug': return TEX[name] = canvasTex(512, (x, S) => {
      x.fillStyle = '#cfcfcf'; x.fillRect(0, 0, S, S);
      x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = 10; x.strokeRect(24, 24, S - 48, S - 48);
      x.lineWidth = 3; x.strokeRect(48, 48, S - 96, S - 96);
      for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(S / 2, 80 + i * 30); x.lineTo(S - 80 - i * 30, S / 2); x.lineTo(S / 2, S - 80 - i * 30); x.lineTo(80 + i * 30, S / 2); x.closePath(); x.stroke(); }
      noise(x, S, 8000, .06, r, 2);
    }, 0);
  }
}

// Pemetaan UV dari ukuran nyata (cm) supaya tekstur tidak melar
function worldUV(geo, tile) {
  if (!tile) return geo;
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  if (!uv || !n) return geo;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u / tile, v / tile);
  }
  uv.needsUpdate = true; return geo;
}

// ---------- Material ----------
const MAT = {};
function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (MAT[k]) return MAT[k];
  const m = new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? .82, metalness: o.metal ?? 0, transparent: o.op != null, opacity: o.op ?? 1,
    side: o.side ?? THREE.FrontSide, emissive: o.em ?? 0x000000, emissiveIntensity: o.emI ?? 1, flatShading: !!o.flat,
    map: o.tex ? tex(o.tex) : null, depthWrite: o.op == null || o.op > .5,
  });
  return MAT[k] = m;
}
const C = {
  wall: 0xEFEAE2, floor: 0xC99A63, ground: 0xB9B6B0, wood: 0xB98A58, woodL: 0xD9B07C, woodD: 0x6E4A2C, fabric: 0xA9A59D, fabricD: 0x6F6B66,
  dark: 0x2B2B2B, black: 0x161616, metal: 0xC9CDD1, white: 0xF5F4F1, acc: 0xD08A2E, green: 0x4F7F3A, stone: 0xE9E7E2, skin: 0xE2B894,
};
const W = (color = C.wood) => ({ c: color, o: { tex: 'grain', rough: .55 } });
const F = (color = C.fabric) => ({ c: color, o: { tex: 'fabric', rough: .95 } });

// ---------- Pembantu geometri ----------
function mesh(g, geo, color, o, x, y, z) {
  const m = new THREE.Mesh(worldUV(geo, o && o.tex ? tex(o.tex).userData.tile : 0), mat(color, o));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
}
// box(g, w, h, d, warna|{c,o}, x, y0 (dasar), z, opsi) — opsi.r = radius sudut membulat
function box(g, w, h, d, col, x = 0, y0 = 0, z = 0, o = {}) {
  if (typeof col === 'object') { o = { ...col.o, ...o }; col = col.c; }
  w = Math.max(w, .1); h = Math.max(h, .1); d = Math.max(d, .1);
  const r = o.r ? Math.min(o.r, w / 2 - .01, h / 2 - .01, d / 2 - .01) : 0;
  const geo = r > .2 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d);
  const { r: _r, ...mo } = o;
  return mesh(g, geo, col, mo, x, y0 + h / 2, z);
}
function cyl(g, rt, rb, h, col, x = 0, y0 = 0, z = 0, seg = 24, o = {}) {
  if (typeof col === 'object') { o = { ...col.o, ...o }; col = col.c; }
  return mesh(g, new THREE.CylinderGeometry(rt, rb, h, seg), col, o, x, y0 + h / 2, z);
}
function sphere(g, r, col, x, y, z, o = {}, sx = 1, sy = 1, sz = 1) {
  if (typeof col === 'object') { o = { ...col.o, ...o }; col = col.c; }
  const m = mesh(g, new THREE.SphereGeometry(r, 24, 16), col, o, x, y, z); m.scale.set(sx, sy, sz); return m;
}
function capsule(g, r, len, col, x, y, z, o = {}) { return mesh(g, new THREE.CapsuleGeometry(r, len, 6, 14), col, o, x, y, z); }
// batang miring dari titik a ke b
function rod(g, a, b, r, col, o = {}) {
  const v = new THREE.Vector3().subVectors(b, a), L = v.length();
  const m = mesh(g, new THREE.CylinderGeometry(r, r, L, 10), col, o, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); return m;
}
function place(obj, it) { obj.position.set(it.x, 0, it.y); obj.rotation.y = -rad(it.rot || 0); return obj; }
function kelvinRGB(k) {
  const t = k / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -.1332); g = 288.12 * Math.pow(t - 60, -.0755); b = 255; }
  return new THREE.Color(clamp(r, 0, 255) / 255, clamp(g, 0, 255) / 255, clamp(b, 0, 255) / 255);
}
let glowTex = null;
function glow(col, size) {
  if (!glowTex) glowTex = canvasTex(128, (x, S) => { const gr = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, S, S); }, 0);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 }));
  s.scale.set(size, size, 1); return s;
}

// ---------- Furnitur ----------
function legs4(g, w, d, H, inset, col = W(C.woodD), rt = 2.4, rb = 1.6) {
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(g, rt, rb, H, col, lx * (w / 2 - inset), 0, lz * (d / 2 - inset), 12);
}
function chair(w = 44, d = 46, seat = F(0x8D7B68)) {
  const g = new THREE.Group();
  legs4(g, w, d, 44, 4, W(C.woodD), 1.8, 1.4);
  box(g, w * .94, 5, d * .9, seat, 0, 43, d * .03, { r: 2 });
  for (const s of [-1, 1]) cyl(g, 1.6, 1.6, 42, W(C.woodD), s * (w / 2 - 4), 44, -d / 2 + 4, 10);
  box(g, w * .9, 16, 3, W(C.wood), 0, 70, -d / 2 + 4, { r: 1.2 });
  return g;
}
function seatsForTable(sh, w, h) {
  const cw = 44, tuck = 12, out = [];
  if (sh === 'roundtable') {
    const m = Math.min(w, h), n = Math.max(2, Math.round(Math.PI * m / 55)), dd = m / 2 + cw / 2 - tuck;
    for (let i = 0; i < n; i++) { const a = i * 360 / n; out.push([Math.sin(rad(a)) * dd, -Math.cos(rad(a)) * dd, a]); }
    return out;
  }
  const long = Math.max(w, h), per = Math.max(1, Math.round((long - 10) / 62)), off = cw / 2 - tuck;
  for (let i = 0; i < per; i++) {
    const t = -long / 2 + long * (i + .5) / per;
    if (w >= h) out.push([t, -h / 2 - off, 0], [t, h / 2 + off, 180]);
    else out.push([-w / 2 - off, t, -90], [w / 2 + off, t, 90]);
  }
  if (long >= 200) {
    if (w >= h) out.push([-w / 2 - off, 0, -90], [w / 2 + off, 0, 90]);
    else out.push([0, -h / 2 - off, 0], [0, h / 2 + off, 180]);
  }
  return out;
}
const BOOKS = [0x7A2E2A, 0x2F4A6B, 0xD9C9A3, 0x3C5A3A, 0x1E1E1E, 0xB8862B, 0x6B5B95, 0xE8E3D8, 0x8C3B1E];

// ---------- Kendaraan (depan = -z) ----------
const VPAINT = { car: 0x2E4D7B, suv: 0x2A2C30, van: 0xEDEDEB, moto: 0xC8102E, scooter: 0xEDE6D6, bicycle: 0x1F7A5C };
// [kaca depan bawah, atap depan, atap belakang, kaca belakang bawah] (fraksi panjang), ground clearance, tinggi bodi, tinggi kabin, radius roda
const VEH3 = { car: [-.22, -.06, .17, .30, 18, 46, 40, 31], suv: [-.27, -.14, .40, .47, 26, 56, 50, 36], van: [-.47, -.33, .48, .5, 22, 60, 88, 33] };
const V3v = (x, y, z) => new THREE.Vector3(x, y, z);
function wheel(g, r, t, x, y, z, rim = .62) {
  cyl(g, r, r, t, C.black, x, y - t / 2, z, 28, { rough: .9 }).rotation.z = Math.PI / 2;
  cyl(g, r * rim, r * rim, t + 1, C.metal, x, y - (t + 1) / 2, z, 20, { metal: .85, rough: .3 }).rotation.z = Math.PI / 2;
}
function vehicle(g, sh, w, d, paint) {
  const P = { c: paint ? parseInt(paint.slice(1), 16) : VPAINT[sh], o: { metal: .45, rough: .3 } };
  const GLS = { c: 0x1B232B, o: { metal: .6, rough: .08 } }, SEAT = { c: 0x262626, o: { rough: .85 } };
  const RED = { c: 0xB3261E, o: { em: 0x8A1010, emI: .6, rough: .3 } }, LAMP = { c: 0xFFF6DD, o: { em: 0xFFF0C8, emI: .8, rough: .2 } };
  if (VEH3[sh]) {
    const [fa, fb, fc, fe, clr, low, cab, r] = VEH3[sh], top = clr + low, cw = w * .8, wt = 22;
    const zA = fa * d, zB = fb * d, zC = fc * d, zE = fe * d;
    for (const z of [-d * (sh === 'van' ? .35 : .32), d * .3]) for (const s of [-1, 1]) wheel(g, r, wt, s * (w / 2 - wt / 2 - 1), r, z);
    box(g, w, low, d, P, 0, clr, 0, { r: Math.min(16, low * .45) });
    for (const s of [-1, 1]) box(g, w + 2, 12, 10, C.black, 0, clr - 2, s * (d / 2 - 4), { r: 4, rough: .7 });
    const sp = new THREE.Shape();
    sp.moveTo(-zA, 0); sp.lineTo(-zE, 0); sp.lineTo(-zC, cab); sp.lineTo(-zB, cab); sp.closePath();
    const geo = new THREE.ExtrudeGeometry(sp, { depth: cw, bevelEnabled: true, bevelSize: 3, bevelThickness: 3, bevelSegments: 2 });
    geo.translate(0, 0, -cw / 2); geo.rotateY(Math.PI / 2);
    mesh(g, geo, P.c, P.o, 0, top - 2, 0);
    const slope = (z0, z1, front) => {
      const dz = Math.abs(z1 - z0), L = Math.hypot(dz, cab), ang = Math.atan2(cab, dz), m = box(g, cw * .94, 1.2, L * .88, GLS);
      m.position.set(0, top - 2 + cab / 2 + 3.4 * Math.cos(ang), (z0 + z1) / 2 + (front ? -1 : 1) * 3.4 * Math.sin(ang));
      m.rotation.x = front ? -ang : ang;
    };
    slope(zA, zB, true); if (zE - zC > 2) slope(zC, zE, false);
    for (const s of [-1, 1]) {
      box(g, 1.2, cab * .58, (zC - zB) * .94, GLS, s * (cw / 2 + 3.4), top + cab * .18, (zB + zC) / 2);
      box(g, w * .2, 9, 3, LAMP, s * w * .3, top - 20, -d / 2 + .6, { r: 2 });
      box(g, w * .18, 8, 3, RED, s * w * .32, top - 18, d / 2 - .6, { r: 2 });
      box(g, 9, 7, 5, P, s * (w / 2 + 4), top + 4, zA + 8, { r: 2 });
      if (sh === 'suv') box(g, 3, 3, (zC - zB) * .9, C.metal, s * cw * .38, top + cab + 1, (zB + zC) / 2, { metal: .8, rough: .3 });
    }
    box(g, w * .36, 10, 2, C.black, 0, top - 24, -d / 2 - .3);
    return;
  }
  if (sh === 'moto') {
    const r = 30, zf = -d * .34, zr = d * .34;
    wheel(g, r, 11, 0, r, zf, .55); wheel(g, r, 14, 0, r, zr, .55);
    for (const s of [-1, 1]) rod(g, V3v(s * 7, r, zf), V3v(s * 7, 94, zf + 22), 2.2, C.metal, { metal: .8, rough: .25 });
    box(g, 14, 5, 34, P, 0, r * 1.7, zf, { r: 2 });
    rod(g, V3v(-w * .45, 98, zf + 26), V3v(w * .45, 98, zf + 26), 1.8, C.dark);
    sphere(g, 9, LAMP, 0, 86, zf + 16);
    rod(g, V3v(0, 92, zf + 22), V3v(0, 74, d * .22), 3, C.dark);
    rod(g, V3v(0, 40, d * .06), V3v(0, r, zr), 2.6, C.dark);
    box(g, w * .5, 34, 46, C.dark, 0, 30, d * .02, { r: 5, metal: .5, rough: .4 });
    sphere(g, 20, P, 0, 82, -d * .08, {}, .95, .55, 1.3);
    box(g, 26, 9, d * .26, SEAT, 0, 76, d * .15, { r: 4 });
    box(g, 20, 10, d * .16, P, 0, 80, d * .33, { r: 4 }); box(g, 12, 4, 2, RED, 0, 83, d * .41 + 1);
    const ex = cyl(g, 4.5, 4.5, d * .36, C.metal, 0, 0, 0, 16, { metal: .85, rough: .25 }); ex.rotation.x = Math.PI / 2; ex.position.set(w * .22, 34, d * .24);
    return;
  }
  if (sh === 'scooter') {
    wheel(g, 20, 10, 0, 20, -d * .36, .5); wheel(g, 20, 12, 0, 20, d * .36, .5);
    rod(g, V3v(0, 20, -d * .36), V3v(0, 88, -d * .28), 2.4, C.metal, { metal: .8, rough: .25 });
    box(g, w * .6, 62, 14, P, 0, 24, -d * .24, { r: 6 });
    box(g, w * .36, 10, 22, P, 0, 90, -d * .27, { r: 4 });
    rod(g, V3v(-w * .46, 97, -d * .27), V3v(w * .46, 97, -d * .27), 1.6, C.dark);
    sphere(g, 6, LAMP, 0, 95, -d * .33);
    box(g, w * .42, 6, d * .26, C.dark, 0, 22, -d * .04, { r: 2 });
    box(g, w * .58, 40, d * .42, P, 0, 28, d * .22, { r: 12 });
    box(g, w * .42, 9, d * .32, { c: 0x3A2F28, o: { rough: .8 } }, 0, 67, d * .18, { r: 4 });
    box(g, w * .24, 4, 2, RED, 0, 56, d * .43 + 1);
    return;
  }
  // sepeda
  const r = 33, zf = -d * .31, zr = d * .31;
  for (const z of [zf, zr]) { mesh(g, new THREE.TorusGeometry(r, 2.2, 8, 40), C.black, { rough: .8 }, 0, r, z).rotation.y = Math.PI / 2; sphere(g, 3, C.metal, 0, r, z, { metal: .8, rough: .3 }); }
  const BB = V3v(0, 30, d * .04), ST = V3v(0, 80, d * .12), HD = V3v(0, 78, zf + 16);
  rod(g, V3v(0, r, zr), BB, 1.6, P.c, P.o); rod(g, V3v(0, r, zr), ST, 1.4, P.c, P.o); rod(g, BB, ST, 2, P.c, P.o); rod(g, BB, HD, 2.2, P.c, P.o); rod(g, V3v(0, 74, d * .11), HD, 2, P.c, P.o);
  rod(g, V3v(0, r, zf), V3v(0, 96, zf + 18), 1.6, C.metal, { metal: .8, rough: .25 });
  rod(g, V3v(-w * .48, 96, zf + 20), V3v(w * .48, 96, zf + 20), 1.4, C.dark);
  box(g, 12, 4, 24, SEAT, 0, 82, d * .13, { r: 2 });
  const cr = cyl(g, 9, 9, 1.5, C.metal, 0, 0, 0, 24, { metal: .85, rough: .3 }); cr.rotation.z = Math.PI / 2; cr.position.set(4, 30, d * .04);
}
function furn(it) {
  const g = new THREE.Group(), w = it.w || 50, d = it.h || 50, m = Math.min(w, d), sh = it.shape;
  const addChairs = () => seatsForTable(sh, w, d).forEach(([x, z, a]) => { const c = chair(); c.position.set(x, 0, z); c.rotation.y = -rad(a); g.add(c); });
  switch (sh) {
    case 'round': case 'roundtable':
      cyl(g, w / 2, w / 2, 3.5, W(C.wood), 0, 72, 0, 48);
      cyl(g, 3.5, 3.5, 70, C.dark, 0, 2, 0, 16, { metal: .5, rough: .4 }); cyl(g, w * .22, w * .26, 2.5, C.dark, 0, 0, 0, 32, { metal: .5, rough: .4 });
      if (sh === 'roundtable') addChairs();
      break;
    case 'table': case 'rect':
      box(g, w, 3.5, d, W(C.wood), 0, 72, 0, { r: 1.2 }); box(g, w - 10, 8, d - 10, W(C.woodD), 0, 64); legs4(g, w, d, 72, 5);
      if (sh === 'table') addChairs();
      break;
    case 'desk':
      box(g, w, 3, d, W(C.woodL), 0, 72, 0, { r: 1 }); for (const s of [-1, 1]) box(g, 3, 72, d - 4, C.dark, s * (w / 2 - 4), 0, 0, { metal: .5, rough: .4 });
      box(g, w * .38, 26, 2, C.black, 0, 85, -d / 2 + 12, { rough: .25 }); box(g, 6, 12, 6, C.dark, 0, 75, -d / 2 + 12);
      box(g, w * .3, 1.5, 14, C.dark, 0, 75, d * .08, { r: .6 }); break;
    case 'chair': g.add(chair(w, d)); break;
    case 'officechair': {
      for (let i = 0; i < 5; i++) { const a = rad(i * 72); rod(g, new THREE.Vector3(0, 8, 0), new THREE.Vector3(Math.sin(a) * m * .42, 5, Math.cos(a) * m * .42), 1.8, C.dark); sphere(g, 3, C.black, Math.sin(a) * m * .42, 3, Math.cos(a) * m * .42); }
      cyl(g, 2.6, 2.6, 36, C.metal, 0, 8, 0, 12, { metal: .8, rough: .25 });
      box(g, w * .7, 9, d * .7, F(0x2E2E30), 0, 44, d * .04, { r: 3.5 });
      box(g, w * .64, 56, 7, F(0x2E2E30), 0, 56, -d * .32, { r: 3.5 });
      for (const s of [-1, 1]) { box(g, 5, 3, d * .42, C.dark, s * w * .38, 64, 0, { r: 1.2 }); box(g, 2.5, 14, 2.5, C.dark, s * w * .38, 50, 0); }
      break;
    }
    case 'dirchair':
      for (const s of [-1, 1]) { rod(g, new THREE.Vector3(s * w / 2, 0, -d / 2), new THREE.Vector3(s * w / 2, 48, d / 2), 1.6, W(C.wood)); rod(g, new THREE.Vector3(s * w / 2, 0, d / 2), new THREE.Vector3(s * w / 2, 48, -d / 2), 1.6, W(C.wood)); box(g, 4, 3, d, W(C.wood), s * w / 2, 66, 0); cyl(g, 1.6, 1.6, 66, W(C.wood), s * w / 2, 0, -d / 2 + 2, 8); }
      box(g, w - 4, 1.2, d * .85, F(0x1C1C1C), 0, 48, 0); box(g, w - 4, 24, 1.2, F(0x1C1C1C), 0, 74, -d / 2 + 2); break;
    case 'stool': cyl(g, m * .4, m * .38, 6, F(0x5A4636), 0, 70, 0, 28); cyl(g, 2.4, 2.4, 70, C.metal, 0, 0, 0, 12, { metal: .8, rough: .3 }); cyl(g, m * .34, m * .36, 1.5, C.metal, 0, 0, 0, 28, { metal: .8, rough: .3 }); cyl(g, m * .26, m * .26, 1, C.metal, 0, 25, 0, 24, { metal: .8, rough: .3 }); break;
    case 'sofa': {
      const a = Math.min(w * .1, 22), col = F(0x7D776F);
      box(g, w, 24, d, col, 0, 10, 0, { r: 4 }); box(g, w - 2 * a, 40, d * .24, col, 0, 30, -d / 2 + d * .12, { r: 6 });
      for (const s of [-1, 1]) box(g, a, 30, d, col, s * (w / 2 - a / 2), 10, 0, { r: 6 });
      const n = Math.max(1, Math.round((w - 2 * a) / 65)), cw = (w - 2 * a) / n;
      for (let i = 0; i < n; i++) { box(g, cw - 2, 14, d * .72, F(0x8A847B), -w / 2 + a + cw * (i + .5), 32, d * .12, { r: 5 }); box(g, cw - 8, 34, 14, F(0x8A847B), -w / 2 + a + cw * (i + .5), 44, -d / 2 + d * .22, { r: 6 }); }
      for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(g, 2, 1.5, 10, W(C.woodD), lx * (w / 2 - 6), 0, lz * (d / 2 - 6), 10);
      break;
    }
    case 'bed':
      box(g, w, 26, d, W(C.woodD), 0, 6, 0, { r: 1.5 }); legs4(g, w, d, 6, 5);
      box(g, w - 6, 20, d - 8, C.white, 0, 30, 2, { r: 5, tex: 'fabric' });
      box(g, w - 2, 7, d * .68, F(0xD9C7A8), 0, 47, d * .15, { r: 3 }); box(g, w - 2, 6, d * .1, F(0xEFE9DE), 0, 47, -d * .2, { r: 3 });
      box(g, w + 4, 100, 7, W(C.woodD), 0, 6, -d / 2 + 3, { r: 2 });
      for (const s of (w > 120 ? [-1, 1] : [0])) box(g, w > 120 ? w * .4 : w * .72, 12, d * .15, F(0xFAF8F4), s * w * .23, 48, -d / 2 + d * .13, { r: 5 });
      break;
    case 'counter': box(g, w - 4, 95, d - 4, W(C.woodD), 0, 0, 2, { r: 1 }); box(g, w + 2, 4, d + 2, C.stone, 0, 95, 0, { tex: 'marble', rough: .25, r: .8 }); box(g, w - 8, 8, 2, C.black, 0, 0, d / 2 - 6); break;
    case 'glass':
      box(g, w, 50, d, W(C.woodD), 0, 0, 0, { r: 1 }); box(g, w - 4, 1.5, d - 4, C.metal, 0, 50, 0, { metal: .7, rough: .3 });
      for (let i = 0; i < Math.max(2, Math.round(w / 30)); i++) { const x = -w / 2 + 15 + i * (w - 30) / Math.max(1, Math.round(w / 30) - 1); cyl(g, 7, 7, 6, i % 2 ? 0xE9C38A : 0x8B4A2B, x, 52, 0, 20, { rough: .6 }); }
      box(g, w, 40, d, 0xFFFFFF, 0, 51, 0, { op: .15, rough: .05, metal: .1 }); break;
    case 'shelf': {
      const H = d > 60 ? 160 : 190, col = W(C.woodD);
      box(g, w, H, 2, col, 0, 0, -d / 2 + 1); for (const s of [-1, 1]) box(g, 2.5, H, d, col, s * (w / 2 - 1.25), 0, 0);
      const r = rng(Math.round(w * 7 + d));
      for (let y = 0; y < H - 10; y += 38) {
        box(g, w, 2.5, d, col, 0, y);
        let x = -w / 2 + 4;
        while (x < w / 2 - 8) { const bw = 2.5 + r() * 3.5, bh = 20 + r() * 12; if (r() > .08) box(g, bw, bh, d * (.6 + r() * .25), BOOKS[Math.floor(r() * BOOKS.length)], x + bw / 2, y + 2.5, 0, { rough: .7 }); x += bw + .3; }
      }
      break;
    }
    case 'cabinet': { const H = d > 50 ? 200 : 130; box(g, w, H, d, W(C.woodL), 0, 4, 0, { r: 1 }); box(g, .8, H - 6, 1, C.dark, 0, 7, d / 2 + .2); for (const s of [-1, 1]) cyl(g, .8, .8, 18, C.metal, s * 4, H * .45, d / 2 + 1.5, 8, { metal: .9, rough: .2 }); box(g, w - 4, 4, d - 4, C.black, 0, 0); break; }
    case 'fridge': box(g, w, 180, d, C.metal, 0, 0, 0, { metal: .55, rough: .35, r: 2 }); box(g, w - 2, .6, 1, C.dark, 0, 120, d / 2 + .1); cyl(g, 1, 1, 40, C.dark, -w / 2 + 6, 125, d / 2 + 2, 8); cyl(g, 1, 1, 30, C.dark, -w / 2 + 6, 80, d / 2 + 2, 8); break;
    case 'stove':
      box(g, w, 86, d, C.white, 0, 0, 0, { r: 1 }); box(g, w, 3, d, C.black, 0, 86, 0, { rough: .2 });
      for (const [a, b] of [[-.25, -.2], [.25, -.2], [-.25, .2], [.25, .2]]) cyl(g, m * .12, m * .12, 1.5, C.dark, a * w, 89, b * d, 24, { metal: .6, rough: .4 }); break;
    case 'sink': box(g, w, 85, d, W(C.woodL), 0, 0, 0, { r: 1 }); box(g, w + 2, 3, d + 2, C.stone, 0, 85, 0, { tex: 'marble', rough: .25 }); box(g, w * .6, 1, d * .5, C.metal, 0, 88, d * .05, { metal: .9, rough: .2 }); cyl(g, 1.2, 1.2, 25, C.metal, 0, 88, -d * .32, 10, { metal: .9, rough: .15 }); break;
    case 'machine': box(g, w, 42, d, C.metal, 0, 0, 0, { metal: .7, rough: .3, r: 2 }); box(g, w * .8, 10, d * .5, C.black, 0, 42, -d * .1, { r: 1 }); break;
    case 'tv': box(g, w, 68, 4, C.black, 0, 80, 0, { rough: .15, r: .8 }); box(g, w - 3, 64, .3, 0x0A0F14, 0, 82, 2.1, { rough: .05, metal: .3 }); box(g, w * .3, 2, 22, C.dark, 0, 72, 0); box(g, 6, 8, 3, C.dark, 0, 74, 0); break;
    case 'tvstand': box(g, w, 48, d, W(C.woodL), 0, 4, 0, { r: 1 }); box(g, w - 6, 4, d - 6, C.black, 0, 0); box(g, w * .8, 66, 4, C.black, 0, 60, -d * .2, { rough: .15, r: .8 }); box(g, w * .25, 2, 20, C.dark, 0, 52, -d * .2); box(g, 6, 8, 3, C.dark, 0, 54, -d * .2); break;
    case 'toilet': box(g, w * .95, 36, d * .26, C.white, 0, 40, -d / 2 + d * .13, { r: 3, rough: .2 }); cyl(g, w * .42, w * .32, 40, C.white, 0, 0, d * .1, 28, { rough: .2 }); cyl(g, w * .44, w * .44, 3, C.white, 0, 40, d * .1, 28, { rough: .2 }); break;
    case 'tub': box(g, w, 55, d, C.white, 0, 0, 0, { r: 6, rough: .15 }); box(g, w - 12, 4, d - 12, 0xDDE6EA, 0, 52, 0, { r: 10, rough: .05 }); break;
    case 'shower': box(g, w, 4, d, C.stone, 0, 0, 0, { tex: 'marble' }); box(g, w, 200, d, 0xFFFFFF, 0, 4, 0, { op: .12, rough: .05 }); cyl(g, 10, 10, 1.5, C.metal, -w * .3, 200, -d * .3, 20, { metal: .9, rough: .2 }); break;
    case 'plant': {
      const s = m / 50, pot = cyl(g, 15 * s, 11 * s, 32 * s, 0xB5653A, 0, 0, 0, 24, { rough: .9 }); pot.castShadow = true;
      cyl(g, 14 * s, 14 * s, 1, 0x3B2A1E, 0, 30 * s, 0, 24);
      const r = rng(Math.round(m * 13)), n = Math.round(10 * s + 6);
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, rr = r() * m * .32, y = 32 * s + 10 + r() * m * .9;
        rod(g, new THREE.Vector3(0, 30 * s, 0), new THREE.Vector3(Math.cos(a) * rr * .6, y - 6, Math.sin(a) * rr * .6), .6 * s, 0x5A6B2F);
        const lf = mesh(g, new THREE.IcosahedronGeometry(m * (.1 + r() * .1), 0), [C.green, 0x3E6B2F, 0x5E9147][i % 3], { flat: true, rough: .7 }, Math.cos(a) * rr, y, Math.sin(a) * rr);
        lf.scale.set(1.4, .55, .9); lf.rotation.set(r() * 3, r() * 3, r() * 3);
      }
      break;
    }
    case 'rug': { const mm = box(g, w, .8, d, 0xB88E66, 0, 0, 0, { rough: 1 }); mm.material = new THREE.MeshStandardMaterial({ color: 0xB88E66, map: tex('rug'), roughness: 1 }); mm.castShadow = false; break; }
    case 'stairs': {
      const n = Math.max(2, Math.round(d / 28)), sh2 = WALL_H / n;
      for (let i = 0; i < n; i++) { box(g, w, sh2 * (i + 1) - 3, d / n, C.white, 0, 0, d / 2 - d / n * (i + .5)); box(g, w + 1, 3, d / n + 2, W(C.wood), 0, sh2 * (i + 1) - 3, d / 2 - d / n * (i + .5), { r: .8 }); }
      break;
    }
    case 'column': box(g, w, WALL_H, d, C.wall, 0, 0, 0, { tex: 'plaster' }); break;
    case 'track': for (const s of [-1, 1]) cyl(g, 2, 2, w, C.metal, 0, 4, s * d * .34, 12, { metal: .85, rough: .25 }).rotation.z = Math.PI / 2; for (let x = -w / 2 + 12; x < w / 2; x += 30) box(g, 8, 3, d, W(C.woodD), x, 0); g.children.forEach(c => { if (c.rotation.z) c.position.y = 6; }); break;
    case 'monitor': tripodLegs(g, 140, 30); box(g, w * .85, 38, 6, C.black, 0, 140, 0, { r: 1.5, rough: .3 }); box(g, w * .8, 33, .3, 0x10161C, 0, 142.5, 3.1, { rough: .05 }); break;
    case 'cstand': tripodLegs(g, 200, m * .45); rod(g, new THREE.Vector3(0, 190, 0), new THREE.Vector3(0, 195, -m * .6), 1.2, C.metal, { metal: .8 }); break;
    case 'boom': tripodLegs(g, 180, 30); rod(g, new THREE.Vector3(0, 180, 0), new THREE.Vector3(0, 230, -d * .5), 1.5, C.dark); break;
    case 'reflector': { tripodLegs(g, 110, 30); const r = cyl(g, w / 2, w / 2, 1, 0xE6E6E6, 0, 0, 0, 40, { metal: .9, rough: .25 }); r.rotation.x = Math.PI / 2; r.position.set(0, 110 + w / 2, 0); break; }
    case 'flag': tripodLegs(g, 120, 30); box(g, w, 75, 1, F(0x111111), 0, 120); break;
    case 'diffusion': for (const s of [-1, 1]) { tripodLegs(g, 30, 22, s * w / 2); cyl(g, 1.3, 1.3, 200, C.metal, s * w / 2, 0, 0, 8, { metal: .8 }); } box(g, w, 170, .5, 0xFFFFFF, 0, 30, 0, { op: .55, rough: 1 }); break;
    case 'applebox': box(g, w, 20, d, W(C.woodL), 0, 0, 0, { r: .8 }); break;
    case 'car': case 'suv': case 'van': case 'moto': case 'scooter': case 'bicycle': vehicle(g, sh, w, d, it.paint); break;
    default: box(g, w, 75, d, W(C.wood), 0, 0, 0, { r: 1.5 });
  }
  return place(g, it);
}
function tripodLegs(g, H, spread, ox = 0) {
  for (let i = 0; i < 3; i++) { const a = rad(i * 120 + 60); rod(g, new THREE.Vector3(ox, H * .55, 0), new THREE.Vector3(ox + Math.sin(a) * spread, 0, Math.cos(a) * spread), 1.1, C.dark, { metal: .5, rough: .4 }); }
  cyl(g, 1.4, 1.4, H, C.metal, ox, 0, 0, 10, { metal: .8, rough: .3 });
}

// ---------- Dinding dengan lubang pintu/jendela ----------
function wallSegments(items) {
  const segs = [];
  for (const it of items) {
    if (it.type === 'wall') segs.push({ a: { x: it.x1, y: it.y1 }, b: { x: it.x2, y: it.y2 }, t: it.t ?? 15 });
    if (it.type === 'room' && (it.t ?? 15) > 0) { const c = DK.corners(it); for (let i = 0; i < 4; i++) segs.push({ a: c[i], b: c[(i + 1) % 4], t: it.t ?? 15 }); }
  }
  return segs;
}
function buildWall(g, s, openings) {
  const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, L = Math.hypot(dx, dy); if (L < 1) return;
  const ux = dx / L, uy = dy / L, ang = Math.atan2(dy, dx);
  const ops = [];
  for (const o of openings) {
    const along = (o.x - s.a.x) * ux + (o.y - s.a.y) * uy, perp = Math.abs((o.x - s.a.x) * -uy + (o.y - s.a.y) * ux);
    const da = Math.abs(((((o.rot || 0) - ang * 180 / Math.PI) % 180) + 180) % 180);
    if (perp > s.t / 2 + 12 || along < -5 || along > L + 5 || Math.min(da, 180 - da) > 20) continue;
    ops.push({ s0: clamp(along - o.w / 2, 0, L), s1: clamp(along + o.w / 2, 0, L), it: o });
  }
  ops.sort((p, q) => p.s0 - q.s0);
  const put = (m, s0, s1) => { const c = (s0 + s1) / 2; m.position.x = s.a.x + ux * c; m.position.z = s.a.y + uy * c; m.rotation.y = -ang; };
  const piece = (s0, s1, y0, y1) => {
    if (s1 - s0 < .5 || y1 - y0 < .5) return;
    put(box(g, s1 - s0, y1 - y0, s.t, C.wall, 0, y0, 0, { tex: 'plaster', rough: .9 }), s0, s1);
    if (y0 === 0) { const sk = box(g, s1 - s0, 9, s.t + 2.4, 0xFBFAF7, 0, 0, 0, { rough: .4 }); put(sk, s0, s1); sk.castShadow = false; }
  };
  let cur = 0;
  for (const o of ops) {
    piece(cur, o.s0, 0, WALL_H);
    if (o.it.type === 'door') piece(o.s0, o.s1, DOOR_H, WALL_H);
    else { piece(o.s0, o.s1, 0, SILL_H); piece(o.s0, o.s1, WIN_TOP, WALL_H); }
    cur = Math.max(cur, o.s1);
  }
  piece(cur, L, 0, WALL_H);
}
function door(it) {
  const g = new THREE.Group(), w = it.w, f = it.flip ? -1 : 1, mx = it.mirror ? -1 : 1, dep = (it.h || 21) + 3, frame = W(0xEDE6DA);
  for (const s of [-1, 1]) box(g, 5, DOOR_H, dep, frame, s * (w / 2 - 2.5), 0, 0, { r: .6 });
  box(g, w, 5, dep, frame, 0, DOOR_H - 5, 0, { r: .6 });
  if (it.sliding) {
    for (const s of [-1, 1]) { box(g, w * .53, DOOR_H - 8, 3, 0xFFFFFF, s * w * .235 * mx, 0, s * 3, { op: .3, rough: .05 }); box(g, w * .53, 4, 4, C.dark, s * w * .235 * mx, 0, s * 3); box(g, w * .53, 4, 4, C.dark, s * w * .235 * mx, DOOR_H - 12, s * 3); }
  } else {
    const leaf = (hx, len, dir) => {
      const lg = new THREE.Group(); lg.position.set(hx * mx, 0, 0);
      const lw = len - 5;
      box(lg, lw, DOOR_H - 7, 4, W(0xA8774A), dir * mx * (lw / 2 + 2), 1, 0, { r: .8 });
      box(lg, lw - 16, 70, .6, W(0x9A6B40), dir * mx * (lw / 2 + 2), 110, 2.2); box(lg, lw - 16, 70, .6, W(0x9A6B40), dir * mx * (lw / 2 + 2), 25, 2.2);
      for (const sd of [-1, 1]) { const hd = box(lg, 12, 2, 2, C.metal, dir * mx * (lw - 6), 99, sd * 3.5, { metal: .9, rough: .2 }); hd.castShadow = false; }
      lg.rotation.y = dir * mx * f * rad(80); g.add(lg);
    };
    if (it.double) { leaf(-w / 2 + 5, w / 2, 1); leaf(w / 2 - 5, w / 2, -1); } else leaf(-w / 2 + 5, w, 1);
  }
  return place(g, it);
}
function windowObj(it) {
  const g = new THREE.Group(), w = it.w, dep = (it.h || 15) + 3, fr = 0xF7F6F2, H = WIN_TOP - SILL_H;
  for (const s of [-1, 1]) box(g, 5, H, dep, fr, s * (w / 2 - 2.5), SILL_H, 0, { rough: .4 });
  box(g, w, 5, dep, fr, 0, WIN_TOP - 5, 0, { rough: .4 }); box(g, w + 8, 3, dep + 6, W(0xEDE6DA), 0, SILL_H - 3, 1.5, { r: .8 });
  const n = Math.max(1, Math.round(w / 70));
  for (let i = 1; i < n; i++) box(g, 4, H - 5, 6, fr, -w / 2 + w * i / n, SILL_H, 0, { rough: .4 });
  box(g, w - 8, 4, 6, fr, 0, SILL_H + H * .62, 0, { rough: .4 });
  const gl = box(g, w - 6, H - 5, 1, 0xCFE4F2, 0, SILL_H, 0, { op: .22, rough: .02, metal: .2 }); gl.castShadow = false;
  return place(g, it);
}

// ---------- Orang, kamera, lampu ----------
function person(it) {
  const g = new THREE.Group(), crew = it.role === 'crew';
  const shirt = crew ? 0x2F3237 : 0xC07A2C, pants = crew ? 0x4A4E55 : 0x33415C, o = { tex: 'fabric', rough: .95 };
  for (const s of [-1, 1]) { capsule(g, 6.5, 38, pants, s * 9, 52, 0, o); capsule(g, 5.5, 36, pants, s * 9, 22, 1, o); box(g, 10, 7, 25, 0x1B1B1B, s * 9, 0, -4, { r: 3 }); }
  const torso = capsule(g, 15, 28, shirt, 0, 112, 0, o); torso.scale.set(1.25, 1, .72);
  for (const s of [-1, 1]) {
    const up = capsule(g, 5, 24, shirt, s * 23, 118, 0, o); up.rotation.z = s * .12;
    const lo = capsule(g, 4.4, 22, C.skin, s * 26, 90, -3, { rough: .7 }); lo.rotation.set(-.25, 0, s * .06);
    sphere(g, 4.6, C.skin, s * 27, 74, -7, { rough: .7 });
  }
  cyl(g, 5, 5.5, 8, C.skin, 0, 140, 0, 14, { rough: .7 });
  sphere(g, 11, C.skin, 0, 158, 0, { rough: .65 }, .9, 1.12, 1);
  sphere(g, 11.6, crew ? 0x1A1A1A : 0x2B1D12, 0, 162, 1.8, { rough: .9 }, .93, 1, 1);
  sphere(g, 2.2, C.skin, 0, 157, -10.5, { rough: .65 });
  return place(g, it);
}
function cameraObj(it, color) {
  const g = new THREE.Group(), h = camElev(it);
  if (it.rig === 'dolly') { box(g, 70, 18, 82, C.dark, 0, 10, 0, { r: 3, metal: .4, rough: .5 }); for (const [x, z] of [[-30, -34], [30, -34], [-30, 34], [30, 34]]) { const wh = cyl(g, 8, 8, 6, C.black, x, 0, z, 20); wh.rotation.z = Math.PI / 2; wh.position.y = 8; } cyl(g, 4, 4, h - 28, C.metal, 0, 28, 0, 12, { metal: .8, rough: .3 }); }
  else if (it.rig === 'tripod' || it.rig === 'crane' || !it.rig) for (let i = 0; i < 3; i++) {
    const a = rad(i * 120 + 60);
    rod(g, new THREE.Vector3(0, h - 12, 0), new THREE.Vector3(Math.sin(a) * h * .3, 0, Math.cos(a) * h * .3), 1.6, C.dark, { metal: .4, rough: .5 });
  }
  const head = new THREE.Group(); head.position.y = h; head.rotation.x = rad(it.tilt || 0); g.add(head);
  box(head, 14, 9, 9, C.dark, 0, -4.5, 2, { r: 1.2, rough: .5 }); box(head, 4, 7, 6, C.black, 8, -4, 1, { r: 1 });
  const lens = cyl(head, 3.6, 3.4, 13, C.black, 0, 0, 0, 20, { rough: .4 }); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0, -8.5);
  const ring = cyl(head, 3.8, 3.8, 2, 0x404040, 0, 0, 0, 20); ring.rotation.x = Math.PI / 2; ring.position.set(0, 0, -11);
  if (V3.mode !== 'pov') {
    const hf = rad(DK.fovOf(it.lens, it.sensor)) / 2, vf = Math.atan(Math.tan(hf) / (16 / 9)), Lr = Math.min(it.range || 300, 400);
    const P = (sx, sy) => new THREE.Vector3(Math.tan(hf) * Lr * sx, Math.tan(vf) * Lr * sy, -Lr);
    const pts = [], o = new THREE.Vector3(), cs = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)];
    cs.forEach((p, i) => { pts.push(o, p, p, cs[(i + 1) % 4]); });
    head.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: .85 })));
  }
  g.userData.camId = it.id;
  return place(g, it);
}
function lightObj(it, lights, shadowBudget) {
  const g = new THREE.Group(), h = lightElev(it), col = kelvinRGB(it.kelvin || 5600), on = (it.dim ?? 100) > 0, em = { em: col, emI: on ? 2.2 : 0, rough: .4 };
  const head = new THREE.Group(); head.position.y = h; g.add(head);
  if (it.kind === 'practical') {
    cyl(g, 1, 1, WALL_H - h, C.dark, 0, h + 8, 0, 6);
    cyl(head, 14, 20, 18, 0xF1E6D2, 0, 0, 0, 28, { side: THREE.DoubleSide, tex: 'fabric', em: col, emI: on ? .35 : 0 });
    sphere(head, 5, 0xFFFFFF, 0, 6, 0, em);
  } else if (it.kind === 'tube' || it.kind === 'mini') {
    if (it.kind === 'tube') { const t = cyl(head, 2.2, 2.2, 120, 0xFFFFFF, 0, 0, 0, 12, em); t.position.y = -40; for (const s of [-1, 1]) cyl(head, 2.6, 2.6, 4, C.black, 0, -40 + s * 60 - 2, 0, 12); cyl(g, 1.2, 1.2, h - 100, C.dark, 0, 0, 0, 8); tripodLegs(g, 20, 25); }
    else { tripodLegs(g, h, 18); box(head, 8, 10, 6, C.black, 0, -5, 0, { r: 1 }); box(head, 7, 8, .5, 0xFFFFFF, 0, -4, -3.1, em); }
  } else {
    tripodLegs(g, h, h * .22);
    const yoke = new THREE.Group(); head.add(yoke);
    if (it.kind === 'softbox' || it.mod === 'dome') {
      const sb = mesh(yoke, new THREE.CylinderGeometry(9, 38, 40, 4, 1, true), C.black, { side: THREE.DoubleSide, rough: .9 }, 0, 0, -22); sb.rotation.set(Math.PI / 2, Math.PI / 4, 0);
      box(yoke, 52, 52, .6, 0xFFFFFF, 0, -26, -42.5, em);
      box(yoke, 16, 16, 14, C.black, 0, -8, 4, { r: 2 });
    } else if (it.mod === 'lantern') {
      sphere(yoke, 30, 0xFFFFFF, 0, -6, -10, { ...em, emI: on ? .9 : 0, tex: 'fabric' });
    } else if (it.kind === 'led') {
      box(yoke, 56, 30, 6, C.black, 0, -15, 0, { r: 2 }); box(yoke, 52, 26, .5, 0xFFFFFF, 0, -13, -3.3, em);
    } else {
      box(yoke, 24, 24, 30, C.black, 0, -12, 4, { r: 3, rough: .5 });
      const lensF = cyl(yoke, 10, 10, 1, 0xFFFFFF, 0, 0, 0, 24, em); lensF.rotation.x = Math.PI / 2; lensF.position.set(0, 0, -11.2);
      for (const s of [-1, 1]) box(yoke, 1, 24, 10, C.dark, s * 13, -12, -14); box(yoke, 24, 1, 10, C.dark, 0, 11, -14);
    }
  }
  if (on) {
    const I = (150 + (it.watt || 200) * 1.4) * (it.dim ?? 100) / 100, dist = (it.range || 400) * 2.2;
    let L;
    if (it.angle > 0) {
      L = new THREE.SpotLight(col, I, dist, clamp(rad(it.angle) / 2, .1, 1.4), .55, 1);
      const tgt = new THREE.Object3D(); tgt.position.set(0, -h * .55, -(it.range || 400) * .8); head.add(tgt); L.target = tgt;
      L.position.set(0, 0, -14);
    } else { L = new THREE.PointLight(col, I * .7, dist, 1); L.position.set(0, -2, 0); }
    if (shadowBudget.n > 0) { L.castShadow = true; L.shadow.mapSize.set(1024, 1024); L.shadow.bias = -.0006; L.shadow.radius = 4; L.shadow.camera.near = 10; L.shadow.camera.far = dist; shadowBudget.n--; }
    head.add(L); lights.push(L);
    const gl = glow(col, it.kind === 'practical' ? 60 : 45); gl.position.set(0, it.kind === 'practical' ? 2 : -10, it.kind === 'practical' ? 0 : -16); head.add(gl); V3.glows.push(gl);
  }
  return place(g, it);
}

// ---------- Kendali utama ----------
const V3 = {
  open: false, mode: 'orbit', camId: null, aspect: '16:9', onlySet: false, glows: [],
  renderer: null, scene: null, root: null, orbitCam: null, controls: null, hemi: null, sun: null, fitted: false,
};
function skyTex(night) {
  return canvasTex(256, (x, S) => {
    const gr = x.createLinearGradient(0, 0, 0, S);
    if (night) { gr.addColorStop(0, '#0C1018'); gr.addColorStop(1, '#1D2230'); }
    else { gr.addColorStop(0, '#9EC3E6'); gr.addColorStop(.6, '#DCE9F4'); gr.addColorStop(1, '#F1F3F2'); }
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
  }, 0);
}

function ensure() {
  if (V3.renderer) return;
  const wrap = $('#v3Wrap');
  const r = V3.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.15;
  r.domElement.className = 'v3-canvas';
  wrap.appendChild(r.domElement);
  const sc = V3.scene = new THREE.Scene();
  V3.skyDay = skyTex(false); V3.skyNight = skyTex(true);
  const pm = new THREE.PMREMGenerator(r);
  sc.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
  V3.hemi = new THREE.HemisphereLight(0xEAF2FF, 0x8C7B66, .6); sc.add(V3.hemi);
  const sun = V3.sun = new THREE.DirectionalLight(0xFFF1DD, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0003; sun.shadow.normalBias = .6; sun.shadow.radius = 3;
  sc.add(sun); sc.add(sun.target);
  V3.orbitCam = new THREE.PerspectiveCamera(45, 1, 5, 60000);
  V3.povCam = new THREE.PerspectiveCamera(40, 16 / 9, 5, 60000); V3.povCam.rotation.order = 'YXZ';
  V3.comp = {};
  for (const [k, cam] of [['orbit', V3.orbitCam], ['pov', V3.povCam]]) {
    const c = new EffectComposer(r, new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 }));
    c.addPass(new RenderPass(sc, cam));
    try { const ao = new GTAOPass(sc, cam, 16, 16); ao.updateGtaoMaterial({ radius: 35, distanceExponent: 1.5, thickness: 8, scale: 1 }); ao.blendIntensity = .9; c.addPass(ao); } catch (e) { console.warn('AO tidak tersedia', e); }
    c.addPass(new OutputPass());
    V3.comp[k] = c;
  }
  const ctl = V3.controls = new OrbitControls(V3.orbitCam, r.domElement);
  ctl.maxPolarAngle = Math.PI * .495; ctl.screenSpacePanning = true;
  ctl.addEventListener('change', draw);
  new ResizeObserver(() => { if (V3.open) draw(); }).observe(wrap);
  bindPov(r.domElement);
  r.domElement.addEventListener('dblclick', pickCamera);
}

function rebuild() {
  if (!V3.renderer) return;
  if (V3.root) { V3.scene.remove(V3.root); V3.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose(); if (o.isSprite) o.material.dispose(); if (o.material && o.material.map === tex('rug')) o.material.dispose(); }); }
  V3.glows = [];
  const root = V3.root = new THREE.Group(), items = DK.items(), lights = [], budget = { n: 4 };
  const gnd = mesh(root, new THREE.PlaneGeometry(30000, 30000), C.ground, { tex: 'concrete', rough: .95 }, 0, -.5, 0);
  gnd.geometry.rotateX(-Math.PI / 2); worldUV(gnd.geometry, 300); gnd.castShadow = false;
  const openings = items.filter(i => i.type === 'door' || i.type === 'window');
  const walls = new THREE.Group(); root.add(walls);
  for (const it of items) if (it.type === 'room') {
    const fg = new THREE.Group();
    const fl = mesh(fg, new THREE.PlaneGeometry(it.w, it.h).rotateX(-Math.PI / 2), C.floor, { tex: 'parquet', rough: .55 }, 0, .3, 0); fl.castShadow = false;
    worldUV(fl.geometry, 120);
    if (V3.mode === 'pov') { const ce = mesh(fg, new THREE.PlaneGeometry(it.w, it.h).rotateX(Math.PI / 2), 0xF6F4F0, { tex: 'plaster', rough: .95 }, 0, WALL_H, 0); ce.castShadow = false; }
    root.add(place(fg, it));
  }
  wallSegments(items).forEach(s => buildWall(walls, s, openings));
  for (const it of items) {
    if (it.type === 'furn') root.add(furn(it));
    else if (it.type === 'door') root.add(door(it));
    else if (it.type === 'window') root.add(windowObj(it));
    else if (it.type === 'person') root.add(person(it));
    else if (it.type === 'camera') { if (!(V3.mode === 'pov' && it.id === V3.camId)) root.add(cameraObj(it, DK.lensBand(it.lens, it.sensor)[2])); }
    else if (it.type === 'light') root.add(lightObj(it, lights, budget));
  }
  V3.scene.add(root);
  const bb = new THREE.Box3();
  if (walls.children.length) bb.setFromObject(walls);
  else bb.setFromPoints(items.filter(i => i.x != null).map(i => new THREE.Vector3(i.x, 0, i.y)).concat([new THREE.Vector3(0, 0, 0)]));
  const ctr = bb.getCenter(new THREE.Vector3()), size = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, 400);
  V3.bounds = { ctr, size };
  V3.sun.position.set(ctr.x - size * .5, size * 1.2, ctr.z - size * .7); V3.sun.target.position.copy(ctr);
  const sc = V3.sun.shadow.camera; sc.left = sc.bottom = -size * .75; sc.right = sc.top = size * .75; sc.near = 10; sc.far = size * 4; sc.updateProjectionMatrix();
  applyLightMode();
  if (!V3.fitted) { fitOrbit(); V3.fitted = true; }
  fillCamSelect();
}
function applyLightMode() {
  const n = V3.onlySet;
  V3.hemi.intensity = n ? .03 : .6;
  V3.sun.intensity = n ? 0 : 2.6;
  V3.scene.environmentIntensity = n ? .03 : .55;
  V3.scene.background = n ? V3.skyNight : V3.skyDay;
  V3.glows.forEach(g => { g.material.opacity = n ? .9 : .35; });
}
function fitOrbit() {
  const { ctr, size } = V3.bounds;
  V3.orbitCam.position.set(ctr.x + size * .55, size * .85, ctr.z + size * .95);
  V3.controls.target.copy(ctr); V3.controls.update();
}

function viewRect() {
  const wrap = $('#v3Wrap'), Wd = wrap.clientWidth, H = wrap.clientHeight;
  if (V3.mode !== 'pov') return { x: 0, y: 0, w: Wd, h: H };
  const a = ASPECTS[V3.aspect] || 16 / 9; let w = Wd, h = Wd / a;
  if (h > H) { h = H; w = H * a; }
  return { x: Math.round((Wd - w) / 2), y: Math.round((H - h) / 2), w: Math.round(w), h: Math.round(h) };
}
function draw() {
  if (!V3.open || !V3.renderer) return;
  if (V3.mode === 'pov' && !syncPov()) { setMode('orbit'); return; }
  const r = V3.renderer, vr = viewRect(), cam = V3.mode === 'pov' ? V3.povCam : V3.orbitCam, comp = V3.comp[V3.mode];
  if (vr.w < 2 || vr.h < 2) return;
  const cv = r.domElement;
  if (cv.style.width !== vr.w + 'px' || cv.style.height !== vr.h + 'px') { r.setSize(vr.w, vr.h); comp.setSize(vr.w, vr.h); }
  else if (comp._w !== vr.w || comp._h !== vr.h) comp.setSize(vr.w, vr.h);
  comp._w = vr.w; comp._h = vr.h;
  cv.style.left = vr.x + 'px'; cv.style.top = vr.y + 'px';
  cam.aspect = vr.w / vr.h; cam.updateProjectionMatrix();
  comp.render();
  const g = $('#v3Guides');
  g.hidden = V3.mode !== 'pov';
  Object.assign(g.style, { left: vr.x + 'px', top: vr.y + 'px', width: vr.w + 'px', height: vr.h + 'px' });
}
function camItem() { return DK.items().find(i => i.id === V3.camId && i.type === 'camera'); }
function syncPov() {
  const it = camItem(); if (!it) return false;
  const a = ASPECTS[V3.aspect] || 16 / 9, hf = rad(DK.fovOf(it.lens, it.sensor));
  const pc = V3.povCam;
  pc.fov = 2 * Math.atan(Math.tan(hf / 2) / a) * 180 / Math.PI;
  pc.position.set(it.x, camElev(it), it.y);
  pc.rotation.set(rad(it.tilt || 0), -rad(it.rot || 0), 0);
  $('#v3Info').textContent = `${it.label}${it.shotNo ? ' · ' + it.shotNo : ''} · ${Math.round(it.lens)}mm · ${DK.sensorName(it.sensor)} · ${DK.lensBand(it.lens, it.sensor)[1]} ${Math.round(DK.fovOf(it.lens, it.sensor))}° · tinggi ${Math.round(camElev(it))} cm · tilt ${Math.round(it.tilt || 0)}°`;
  return true;
}

// Seret di mode kamera = pan/tilt, roda = ganti lensa (disimpan ke denah)
function bindPov(el) {
  let drag = null, wheelT = null, wheelOrig = null;
  el.addEventListener('pointerdown', e => {
    if (V3.mode !== 'pov' || e.button !== 0) return;
    const it = camItem(); if (!it) return;
    drag = { sx: e.clientX, sy: e.clientY, rot: it.rot || 0, tilt: it.tilt || 0, it }; el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    const it = drag.it, k = DK.fovOf(it.lens, it.sensor) / el.clientWidth;
    it.rot = ((drag.rot - (e.clientX - drag.sx) * k) % 360 + 360) % 360;
    it.tilt = clamp(drag.tilt + (e.clientY - drag.sy) * k, -80, 80);
    draw();
  });
  const up = () => {
    if (!drag) return; const d = drag; drag = null;
    const rot = Math.round(d.it.rot * 10) / 10, tilt = Math.round(d.it.tilt * 10) / 10;
    d.it.rot = d.rot; d.it.tilt = d.tilt;
    if (rot !== d.rot || tilt !== d.tilt) DK.patch(d.it.id, { rot, tilt });
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => {
    if (V3.mode !== 'pov') return;
    e.preventDefault();
    const it = camItem(); if (!it) return;
    if (wheelOrig == null) wheelOrig = it.lens;
    it.lens = clamp(Math.round(it.lens * (e.deltaY < 0 ? 1.06 : 1 / 1.06) * 10) / 10, 8, 300);
    draw();
    clearTimeout(wheelT); const id = it.id, lens = it.lens;
    wheelT = setTimeout(() => { it.lens = wheelOrig; wheelOrig = null; DK.patch(id, { lens }); }, 350);
  }, { passive: false });
}
function pickCamera(e) {
  if (V3.mode !== 'orbit') return;
  const rc = new THREE.Raycaster(), r = V3.renderer.domElement.getBoundingClientRect();
  rc.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), V3.orbitCam);
  for (const h of rc.intersectObjects(V3.root.children, true)) {
    let o = h.object; while (o && !o.userData.camId) o = o.parent;
    if (o) { setMode('pov', o.userData.camId); return; }
  }
}

function fillCamSelect() {
  const sel = $('#v3Cam'), cams = DK.items().filter(i => i.type === 'camera');
  sel.innerHTML = `<option value="">Tampilan bebas (putar)</option>` + cams.map(c => `<option value="${c.id}">Lihat dari ${DK.esc(c.label)}${c.shotNo ? ' · ' + DK.esc(c.shotNo) : ''} · ${Math.round(c.lens)}mm</option>`).join('');
  sel.value = V3.mode === 'pov' ? V3.camId : '';
}
function setMode(mode, camId) {
  V3.mode = mode; V3.camId = mode === 'pov' ? camId : null;
  V3.controls.enabled = mode === 'orbit';
  $('#view3d').classList.toggle('pov', mode === 'pov');
  $('#v3Shot').disabled = mode !== 'pov';
  if (mode === 'orbit') $('#v3Info').textContent = 'Seret = putar · klik kanan/Shift+seret = geser · roda = zoom · klik dua kali kamera = lihat dari kamera';
  rebuild(); draw();
}
function snapshotBoard() {
  const it = camItem(); if (!it) return;
  draw();
  const src = V3.renderer.domElement, c = document.createElement('canvas'), s = Math.min(1, 1280 / src.width);
  c.width = Math.round(src.width * s); c.height = Math.round(src.height * s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  DK.setBoard(it.id, c.toDataURL('image/jpeg', .88));
}

window.DK3D = {
  isOpen: () => V3.open,
  open(camId) {
    ensure(); V3.open = true; $('#view3d').hidden = false; $('#btn3d').classList.add('on'); $('#btn2d').classList.remove('on');
    setMode(camId ? 'pov' : (V3.mode === 'pov' && camItem() ? 'pov' : 'orbit'), camId || V3.camId);
  },
  close() { V3.open = false; $('#view3d').hidden = true; $('#btn3d').classList.remove('on'); $('#btn2d').classList.add('on'); },
  toggle(camId) { V3.open && !camId ? this.close() : this.open(camId); },
  refresh() { if (V3.open) { rebuild(); draw(); } },
};

$('#v3Close').addEventListener('click', () => window.DK3D.close());
$('#v3Cam').addEventListener('change', e => setMode(e.target.value ? 'pov' : 'orbit', e.target.value));
$('#v3Aspect').addEventListener('change', e => { V3.aspect = e.target.value; draw(); });
$('#v3Night').addEventListener('change', e => { V3.onlySet = e.target.checked; applyLightMode(); draw(); });
$('#v3Fit').addEventListener('click', () => { if (V3.mode !== 'orbit') setMode('orbit'); fitOrbit(); draw(); });
$('#v3Shot').addEventListener('click', snapshotBoard);
$('#btn3d').addEventListener('click', () => { if (!V3.open) window.DK3D.open(); });
$('#btn2d').addEventListener('click', () => { if (V3.open) window.DK3D.close(); });
