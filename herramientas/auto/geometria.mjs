// Utilidades para modelar superficies suaves, recortarlas y hornear oclusión. Corre en Node.
import * as THREE from 'three';

/** Spline cúbica natural: continua hasta la segunda derivada, para que los reflejos no se quiebren. */
export function spline(xs, ys) {
  const n = xs.length;
  const h = xs.slice(1).map((x, i) => x - xs[i]);
  const a = new Array(n).fill(0), m = new Array(n).fill(0), l = new Array(n).fill(1), z = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const al = (3 * (ys[i + 1] - ys[i])) / h[i] - (3 * (ys[i] - ys[i - 1])) / h[i - 1];
    l[i] = 2 * (xs[i + 1] - xs[i - 1]) - h[i - 1] * m[i - 1];
    m[i] = h[i] / l[i];
    z[i] = (al - h[i - 1] * z[i - 1]) / l[i];
  }
  for (let j = n - 2; j >= 0; j--) a[j] = z[j] - m[j] * a[j + 1];
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const t = x - xs[i];
    const b = (ys[i + 1] - ys[i]) / h[i] - (h[i] * (a[i + 1] + 2 * a[i])) / 3;
    return ys[i] + b * t + a[i] * t * t + ((a[i + 1] - a[i]) / (3 * h[i])) * t * t * t;
  };
}

/** B-spline cúbica abierta sobre puntos 2D; el último se refleja para llegar plano al centro. */
export function perfilSuave(p, t) {
  const n = p.length;
  const q = [[2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]], ...p, [-p[n - 2][0], p[n - 2][1]]];
  const u = Math.min(n - 1 - 1e-9, Math.max(0, t * (n - 1)));
  const i = Math.floor(u), f = u - i;
  const b = [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
  let x = 0, y = 0;
  for (let k = 0; k < 4; k++) { x += b[k] * q[i + k][0]; y += b[k] * q[i + k][1]; }
  return [x, y];
}

/** Superficie paramétrica con normales por diferencias (v x u; `invertir` da u x v). `recorte(u, v, x, y, z) > 0` conserva. */
export function superficie(fn, nu, nv, { recorte, invertir = false, desplazar = 0, u0 = 0, u1 = 1, v0 = 0, v1 = 1 } = {}) {
  const V = [];
  const e = 1e-4;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = u0 + ((u1 - u0) * i) / nu, v = v0 + ((v1 - v0) * j) / nv;
    const p = fn(u, v), a = fn(Math.min(u1, u + e), v), b = fn(Math.max(u0, u - e), v), c = fn(u, Math.min(v1, v + e)), d = fn(u, Math.max(v0, v - e));
    const s = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    let n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    const l = Math.hypot(...n) || 1; n = n.map((q) => (invertir ? q : -q) / l);
    const pos = desplazar ? p.map((q, k) => q + n[k] * desplazar) : p;
    V.push({ p: pos, n, f: recorte ? recorte(u, v, ...p) : 1 });
  }
  const T = [];
  const poner = (a, b, c) => T.push(...(invertir ? [a, b, c] : [a, c, b]));
  const corte = (a, b) => { const t = a.f / (a.f - b.f); const n = a.n.map((q, k) => q + (b.n[k] - q) * t), l = Math.hypot(...n) || 1; return { p: a.p.map((q, k) => q + (b.p[k] - q) * t), n: n.map((q) => q / l), f: 0 }; };
  const tri = (a, b, c) => {
    const k = [a, b, c], d = k.filter((x) => x.f > 0).length;
    if (d === 3) poner(a, b, c);
    else if (d === 0) return;
    else { const i = d === 1 ? k.findIndex((x) => x.f > 0) : k.findIndex((x) => x.f <= 0), A = k[i], B = k[(i + 1) % 3], C = k[(i + 2) % 3], ab = corte(A, B), ac = corte(A, C); if (d === 1) poner(A, ab, ac); else { poner(ab, B, C); poner(ab, C, ac); } }
  };
  const w = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = V[i * w + j], b = V[(i + 1) * w + j], c = V[(i + 1) * w + j + 1], d = V[i * w + j + 1]; tri(a, b, c); tri(a, c, d); }
  return deTriangulos(T);
}

export function deTriangulos(T) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(T.flatMap((v) => v.p), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(T.flatMap((v) => v.n), 3));
  return g;
}

/** Copia reflejada en x, con las caras reordenadas. */
export function espejo(g) {
  const s = g.index ? g.toNonIndexed() : g.clone();
  for (const k of ['position', 'normal']) { const a = s.getAttribute(k).array; for (let i = 0; i < a.length; i += 3) a[i] = -a[i]; for (let i = 0; i < a.length; i += 9) for (let q = 0; q < 3; q++) { const t = a[i + 3 + q]; a[i + 3 + q] = a[i + 6 + q]; a[i + 6 + q] = t; } }
  return s;
}

export function limpia(g) { const s = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(s.attributes)) if (k !== 'position' && k !== 'normal') s.deleteAttribute(k); if (!s.getAttribute('normal')) s.computeVertexNormals(); return s; }

export function juntar(lista) {
  const L = lista.map(limpia), n = L.reduce((a, g) => a + g.getAttribute('position').count, 0), p = new Float32Array(n * 3), q = new Float32Array(n * 3);
  let o = 0; for (const g of L) { p.set(g.getAttribute('position').array, o); q.set(g.getAttribute('normal').array, o); o += g.getAttribute('position').array.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); return g;
}

/** Árbol de cajas mínimo para lanzar rayos de oclusión. */
export class Arbol {
  constructor(geos) {
    this.t = geos.flatMap((g) => { const a = g.getAttribute('position').array, r = []; for (let i = 0; i < a.length; i += 9) r.push(a.slice(i, i + 9)); return r; });
    this.raiz = this.armar(this.t.map((_, i) => i));
  }
  armar(ids) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of ids) for (let k = 0; k < 9; k++) { const v = this.t[i][k], e = k % 3; if (v < lo[e]) lo[e] = v; if (v > hi[e]) hi[e] = v; }
    if (ids.length <= 6) return { lo, hi, ids };
    const e = [0, 1, 2].reduce((a, b) => (hi[b] - lo[b] > hi[a] - lo[a] ? b : a)), c = (i) => this.t[i][e] + this.t[i][e + 3] + this.t[i][e + 6]; ids.sort((a, b) => c(a) - c(b)); const m = ids.length >> 1;
    return { lo, hi, a: this.armar(ids.slice(0, m)), b: this.armar(ids.slice(m)) };
  }
  /** Distancia al primer choque hasta `max`, o Infinity. */
  rayo(o, d, max, nodo = this.raiz) {
    let t0 = 0, t1 = max; for (let k = 0; k < 3; k++) { const i = 1 / d[k]; let a = (nodo.lo[k] - o[k]) * i, b = (nodo.hi[k] - o[k]) * i; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return Infinity; }
    if (nodo.ids) { let m = Infinity; for (const i of nodo.ids) { const h = this.cara(this.t[i], o, d); if (h < m) m = h; } return m < max ? m : Infinity; }
    const a = this.rayo(o, d, max, nodo.a); return Math.min(a, this.rayo(o, d, Math.min(max, a), nodo.b));
  }
  cara(t, o, d) {
    const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]], p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-12) return Infinity;
    const i = 1 / det, s = [o[0] - t[0], o[1] - t[1], o[2] - t[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * i; if (u < 0 || u > 1) return Infinity; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * i; if (v < 0 || u + v > 1) return Infinity; const h = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * i; return h > 1e-4 ? h : Infinity;
  }
}

/** Oclusión por vértice con el suelo incluido. Guarda el resultado en `color`. */
export function hornear(g, arbol, { rayos = 40, alcance = 0.9, fuerza = 1 } = {}) {
  const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, c = new Float32Array(p.length), memoria = new Map(), dirs = [];
  for (let i = 0; i < rayos; i++) { const u = (i + 0.5) / rayos, f = i * 2.399963, r = Math.sqrt(u); dirs.push([r * Math.cos(f), r * Math.sin(f), Math.sqrt(1 - u)]); }
  for (let i = 0; i < p.length; i += 3) {
    const k = [0, 1, 2].map((q) => Math.round(p[i + q] * 400)).join() + [0, 1, 2].map((q) => Math.round(n[i + q] * 4)).join(); let ao = memoria.get(k);
    if (ao === undefined) {
      const N = [n[i], n[i + 1], n[i + 2]], a = Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], T = [a[1] * N[2] - a[2] * N[1], a[2] * N[0] - a[0] * N[2], a[0] * N[1] - a[1] * N[0]], l = Math.hypot(...T); for (let q = 0; q < 3; q++) T[q] /= l; const B = [N[1] * T[2] - N[2] * T[1], N[2] * T[0] - N[0] * T[2], N[0] * T[1] - N[1] * T[0]], o = [0, 1, 2].map((q) => p[i + q] + N[q] * 0.004); let s = 0;
      for (const d of dirs) { const D = [0, 1, 2].map((q) => T[q] * d[0] + B[q] * d[1] + N[q] * d[2] + 1e-7); let h = arbol.rayo(o, D, alcance); if (D[1] < 0) h = Math.min(h, (o[1] / -D[1]) * 1.6); s += h >= alcance ? 1 : Math.sqrt(h / alcance); }
      ao = 1 - (1 - s / rayos) * fuerza; memoria.set(k, ao);
    }
    c[i] = c[i + 1] = c[i + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
