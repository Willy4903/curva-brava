// Autos de diseño propio que comparten plataforma: ejes, vía y ruedas iguales; cambia toda la carrocería. Ejes: x a la izquierda, y arriba, z adelante. Metros.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { espejo, perfilSuave, spline, superficie } from './geometria.mjs';

export const EJE_D = 1.3, EJE_T = -1.25, RADIO = 0.335, VIA = 0.8;
const ARCO = 0.378;
const Z = [-2.2, -2.0, -1.7, -1.25, -0.8, -0.3, 0.25, 0.8, 1.3, 1.7, 2.0, 2.2];
// Medio perfil, de abajo hacia el centro del capó. Cada punto evoluciona a lo largo del auto.
const TABLA = [
  [[0.62, 0.7, 0.74, 0.76, 0.78, 0.78, 0.78, 0.77, 0.75, 0.7, 0.62, 0.5], [0.33, 0.25, 0.19, 0.16, 0.14, 0.14, 0.14, 0.14, 0.14, 0.14, 0.15, 0.17]],
  [[0.78, 0.87, 0.93, 0.95, 0.92, 0.89, 0.885, 0.9, 0.92, 0.88, 0.79, 0.64], [0.4, 0.31, 0.25, 0.22, 0.17, 0.165, 0.165, 0.17, 0.2, 0.2, 0.2, 0.22]],
  [[0.86, 0.95, 1.0, 1.01, 0.945, 0.885, 0.875, 0.91, 0.975, 0.95, 0.85, 0.68], [0.55, 0.51, 0.49, 0.47, 0.41, 0.385, 0.385, 0.4, 0.43, 0.42, 0.39, 0.37]],
  [[0.86, 0.945, 0.995, 1.01, 0.97, 0.93, 0.925, 0.945, 0.975, 0.945, 0.84, 0.66], [0.7, 0.715, 0.73, 0.725, 0.67, 0.635, 0.62, 0.625, 0.65, 0.6, 0.52, 0.455]],
  [[0.78, 0.86, 0.9, 0.905, 0.865, 0.83, 0.82, 0.835, 0.855, 0.83, 0.73, 0.56], [0.875, 0.905, 0.93, 0.93, 0.855, 0.79, 0.775, 0.79, 0.815, 0.755, 0.645, 0.545]],
  [[0.54, 0.59, 0.61, 0.61, 0.63, 0.65, 0.65, 0.62, 0.57, 0.53, 0.47, 0.36], [0.9, 0.905, 0.88, 0.855, 0.845, 0.83, 0.815, 0.785, 0.725, 0.665, 0.6, 0.54]],
  [[0.27, 0.29, 0.3, 0.3, 0.31, 0.32, 0.32, 0.31, 0.29, 0.27, 0.24, 0.18], [0.915, 0.905, 0.885, 0.87, 0.865, 0.855, 0.845, 0.822, 0.772, 0.708, 0.628, 0.553]],
  [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0.918, 0.905, 0.885, 0.872, 0.87, 0.86, 0.848, 0.824, 0.773, 0.708, 0.628, 0.555]],
].map(([x, y]) => [spline(Z, x), spline(Z, y)]);

/**
 * Modelos. `cuerpo` y `cabina` deforman la forma base; hasta 0,74 m de alto no se mueve nada junto a las ruedas,
 * para que los arcos sigan siendo circulares. `barrido` indica cuánto retroceden las esquinas en planta.
 */
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const MODELOS = {
  deportivo: { barrido: 1, frente: 'afilado', cola: 'banda', ala: 'baja', cuerpo: (x, y, z) => [x, y, z], cabina: (x, y, z) => [x, y, z] },
  quebracho: {
    barrido: 0.3, frente: 'clasico', cola: 'barras', ala: 'pato',
    // Capó largo y alto, hombros marcados y voladizos rectos.
    cuerpo: (x, y, z) => { const a = Math.max(0, y - 0.62), del = suave(0.2, 1.9, z); return [x * (1 + 0.035 * suave(0.55, 0.8, y)), y + a * (0.34 + 0.75 * del), z + 0.16 * suave(1.72, 2.2, z) - 0.12 * suave(-1.7, -2.2, z)]; },
    cabina: (x, y, z) => [x * (1 + 0.05 * suave(0.9, 1.2, y)), y + 0.075 + 0.05 * suave(0.85, 1.2, y), z - 0.2],
  },
  illapa: {
    barrido: 1.12, frente: 'fino', cola: 'doble', ala: 'alta',
    // Bajo y ancho: lomos sobre las ruedas y cabina adelantada en forma de gota.
    cuerpo: (x, y, z) => { const lomo = suave(0.5, 0.78, x) * (suave(0.62, 0.2, Math.abs(z - 1.3)) + suave(0.7, 0.2, Math.abs(z + 1.25))); return [x * (1 + 0.045 * suave(0.6, 0.9, x)), y > 0.74 ? 0.74 + (y - 0.74) * (0.35 + 0.75 * lomo) : y, z + 0.1 * suave(1.72, 2.2, z) - 0.16 * suave(-1.7, -2.2, z)]; },
    cabina: (x, y, z) => { const t = suave(-0.2, -1.95, z); return [x * (0.96 - 0.42 * t), y - 0.045 - 0.06 * suave(0.85, 1.2, y), z + 0.27]; },
  },
};
let M = MODELOS.deportivo;
/** Deforma posiciones y normales; la normal usa el jacobiano numérico, para no perder el suavizado. */
function deformar(g, fn) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), e = 1e-3;
  for (let i = 0; i < p.count; i++) {
    // La mitad derecha es espejo de la izquierda: se deforma con x positiva.
    const x = p.getX(i), s = x < 0 ? -1 : 1, q = [x * s, p.getY(i), p.getZ(i)], o = fn(...q), J = [0, 1, 2].map((k) => { const w = [...q]; w[k] += e; return fn(...w).map((v, j) => (v - o[j]) / e); }), cof = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], C = [cof(J[1], J[2]), cof(J[2], J[0]), cof(J[0], J[1])], m = [n.getX(i) * s, n.getY(i), n.getZ(i)], r = [0, 1, 2].map((j) => C[0][j] * m[0] + C[1][j] * m[1] + C[2][j] * m[2]), l = Math.hypot(...r) || 1;
    p.setXYZ(i, o[0] * s, o[1], o[2]); n.setXYZ(i, (r[0] / l) * s, r[1] / l, r[2] / l);
  }
  return g;
}

const escalon = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Las esquinas retroceden en planta, como en un parachoques envolvente. */
const barrido = (z) => M.barrido * (0.46 * escalon(1.35, 2.2, z) - 0.3 * escalon(1.45, 2.2, -z));

export function cuerpo(z, v) {
  const [x, y] = perfilSuave(TABLA.map(([a, b]) => [a(z), b(z)]), v);
  // Entalle del costado: una línea de carácter que sube hacia la rueda trasera.
  const e = 0.03 * Math.exp(-(((y - (0.47 + (0.25 - z) * 0.035)) / 0.085) ** 2)) * escalon(1.0, 0.55, z) * escalon(-0.95, -0.55, z);
  const nervio = 0.011 * Math.exp(-(((x - (0.36 + (z - 0.9) * 0.07)) / 0.045) ** 2)) * escalon(0.85, 1.1, z) * escalon(2.1, 1.7, z) * (v > 0.6 ? 1 : 0);
  return [Math.max(0, x - e), y + nervio, z - barrido(z) * (x / 0.9) ** 2];
}
const cuerpoU = (u, v) => cuerpo(-2.2 + 4.4 * u, v);
const aU = (z) => (z + 2.2) / 4.4;

// --- Cabina ---
const ZC = [-1.95, -1.65, -1.3, -0.95, -0.6, -0.25, 0.05, 0.35, 0.65, 0.95, 1.12];
const CAB = { techo: spline(ZC, [0.9, 0.965, 1.07, 1.165, 1.225, 1.243, 1.228, 1.155, 1.03, 0.875, 0.775]), base: spline(ZC, [0.6, 0.68, 0.735, 0.765, 0.78, 0.785, 0.785, 0.78, 0.76, 0.7, 0.62]), alto: spline(ZC, [0.4, 0.46, 0.51, 0.545, 0.56, 0.565, 0.56, 0.55, 0.53, 0.5, 0.46]) };
export function cabina(z, v) {
  const t = CAB.techo(z), b = CAB.base(z), a = CAB.alto(z), y0 = Math.min(t - 0.05, 0.78);
  const [x, y] = perfilSuave([[b + 0.02, y0 - 0.06], [b, y0 + 0.01], [(b + a) / 2 + 0.028, (y0 + t) / 2], [a + 0.012, t - 0.065], [a * 0.8, t - 0.008], [a * 0.42, t + 0.006], [0, t + 0.01]], v);
  return [x, y, z - (z > 0 ? 0.13 : -0.1) * (x / 0.75) ** 2 * Math.min(1, Math.abs(z))];
}

/** La versión simple es para rivales y sombras: sin interior, costuras ni piezas pequeñas. */
let simple = false;
const caja = (w, h, d, x, y, z, r = 0.01, giro = [0, 0, 0]) => { const g = simple ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)); g.rotateX(giro[0]); g.rotateY(giro[1]); g.rotateZ(giro[2]); return g.translate(x, y, z); };
const cil = (r1, r2, h, n, x, y, z, eje = 'z', abierto = false) => { const g = new THREE.CylinderGeometry(r1, r2, h, n, 1, abierto); if (eje === 'z') g.rotateX(Math.PI / 2); if (eje === 'x') g.rotateZ(Math.PI / 2); return g.translate(x, y, z); };
const tubo = (pts, r, n = 24, k = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, k);

/** Cinta angosta pegada a una superficie: juntas de puerta, capó y molduras. */
function costura(fn, camino, ancho, alto = 0.0016) {
  const T = [], e = 1e-3, pts = camino.map(([u, v]) => { const p = fn(u, v), a = fn(u + e, v), b = fn(u, v + e), s = a.map((q, i) => q - p[i]), t = b.map((q, i) => q - p[i]), n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], l = Math.hypot(...n); return { p, n: n.map((q) => -q / l) }; });
  const borde = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(pts.length - 1, i + 1)].p, d = b.map((x, k) => x - a[k]), n = q.n, w = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], l = Math.hypot(...w) || 1; return [1, -1].map((s) => ({ p: q.p.map((x, k) => x + n[k] * alto + (s * w[k] * ancho) / 2 / l), n })); });
  for (let i = 0; i < borde.length - 1; i++) { const [a, b] = borde[i], [c, d] = borde[i + 1]; T.push(a, b, c, b, d, c); }
  // Doble cara: el sentido depende del camino.
  const M = []; for (let i = 0; i < T.length; i += 3) M.push(T[i], T[i + 1], T[i + 2], T[i], T[i + 2], T[i + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.flatMap((q) => q.p), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M.flatMap((q) => q.n), 3)); g.userData.costura = true; return g;
}
const tramo = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return a.map((x, k) => x + (b[k] - x) * t); });
const camino = (pts, n = 12) => pts.slice(1).flatMap((p, i) => tramo(pts[i], p, n).slice(i ? 1 : 0));

// --- Regiones recortadas, en coordenadas (z de estación, v de perfil) ---
const arcos = (x, y, z) => (x < 0.45 ? 1 : Math.min(Math.hypot(z - EJE_D, y - RADIO), Math.hypot(z - EJE_T, y - RADIO)) - ARCO);
/** Faro: gota horizontal sobre la aleta. Positivo dentro. */
const faro = (u, v) => { if (M.frente === 'clasico') return -1; const z = -2.2 + 4.4 * u, t = (z - 1.52) / 0.62, c = 0.648 - 0.062 * t, a = (M.frente === 'fino' ? 0.017 : 0.036) * Math.sqrt(Math.max(0, t * 1.2)) * (1.25 - 0.3 * t); return t <= 0 || t >= 1 ? -1 : Math.min(a - Math.abs(v - c), t * 0.5, (1 - t) * 0.5) * 10; };
/** Toma lateral delante de la rueda trasera. */
const toma = (u, v) => { const z = -2.2 + 4.4 * u, t = (z + 0.86) / 0.36; return t <= 0 || t >= 1 ? -1 : Math.min((0.075 * (1 - t) + 0.012 - Math.abs(v - 0.405 + 0.02 * t)) * 10, t * 4, (1 - t) * 4); };
const parabrisas = (z, v) => Math.min((v - (0.555 + 0.05 * (0.9 - z))) * 6, (z - 0.2 - 0.05 * (1 - v)) * 3, (1.06 - z) * 3);
const luneta = (z, v) => Math.min((v - 0.63) * 6, (-0.78 - z) * 3, (z + 1.72) * 3);
const ventana = (z, v) => Math.min((v - 0.2) * 6, (0.475 - v) * 6, (0.83 - z - v * 0.98 + 0.08) * 3, (z + 1.36 - (0.475 - v) * 0.4) * 3);

export function construir({ detalle = 1, sencillo = false, modelo = 'deportivo' } = {}) {
  simple = sencillo; M = MODELOS[modelo]; let enCabina = false, rigida = false; const deCabina = new Set(), rigidas = new Set();
  const N = (n) => Math.max(3, Math.round(n * detalle)), P = { pintura: [], negro: [], mate: [], vidrio: [], lente: [], luz: [], piloto: [], cromo: [], interior: [], rejilla: [] }, dos = (m, g) => { if (simple) { g.computeBoundingSphere(); if ((g.boundingSphere.radius < 0.12 && m !== 'piloto') || g.userData.costura) return; } const e = espejo(g); if (enCabina) deCabina.add(g).add(e); if (rigida) rigidas.add(g).add(e); P[m].push(g, e); };
  const terminar = () => { if (modelo !== 'deportivo') for (const l of Object.values(P)) for (const g of l) if (!rigidas.has(g)) deformar(g, deCabina.has(g) ? M.cabina : M.cuerpo); return P; };

  // Carrocería principal, con huecos para ruedas, faros y tomas.
  dos('pintura', superficie(cuerpoU, N(150), N(64), { recorte: (u, v, x, y, z) => Math.min(arcos(x, y, z) * 10, -faro(u, v), -toma(u, v)) }));
  dos('negro', superficie(cuerpoU, N(90), N(12), { u0: aU(-0.84), u1: aU(0.9), v0: 0.02, v1: 0.17, desplazar: 0.003, recorte: (u, v, x, y, z) => Math.min(arcos(x, y, z) * 10, (0.155 + 0.02 * Math.max(0, -(-2.2 + 4.4 * u)) - v) * 10) }));
  // Frentes: cierran la carrocería adelante y atrás.
  const tapa = (z, bulto) => (t, v) => { const [x, y] = cuerpo(z, v), s = Math.sign(z), q = (x * t) / 0.9; return [x * t, y, z - barrido(z) * q * q + s * bulto * (1 - t * t) * Math.sin(Math.min(1, v * 1.08) * Math.PI) ** 0.6]; };
  const frente = tapa(2.2, 0.05), cola = tapa(-2.2, 0.03);
  const clasico = M.frente === 'clasico', fino = M.frente === 'fino';
  const boca = (t, v, x, y) => clasico ? Math.min((0.105 - Math.abs(y - 0.4)) * 10, (0.56 - x) * 6) : fino ? Math.min((0.07 - Math.abs(y - 0.27)) * 10, (0.56 - x) * 6) : Math.min((0.092 - Math.abs(y - 0.3)) * 10, (0.47 + (y - 0.3) * 0.5 - x) * 6), ceja = (t, v, x, y) => clasico || fino ? -1 : Math.min((0.014 - Math.abs(y - 0.495)) * 40, (0.4 - x) * 6);
  dos('pintura', superficie(frente, N(34), N(56), { recorte: (t, v, x, y) => -Math.max(boca(t, v, x, y), ceja(t, v, x, y)), invertir: true }));
  dos('mate', superficie((t, v) => { const p = frente(t, v); return [p[0] * 0.97, p[1], p[2] - 0.1]; }, N(8), N(12), { invertir: true }));
  if (clasico) {
    // Parrilla ancha con cuatro ópticas redondas y marco cromado.
    const zf = (x) => 2.2 - barrido(2.2) * (x / 0.9) ** 2;
    for (let i = 0; i < 6; i++) dos('cromo', superficie((u, v) => [u * 0.55, 0.32 + i * 0.032 + (v - 0.5) * 0.007, zf(u * 0.55) + 0.012], 14, 1, { invertir: true }));
    for (const [x, r] of [[0.46, 0.066], [0.31, 0.052]]) { dos('luz', new THREE.SphereGeometry(r * 0.8, 18, 12).scale(1, 1, 0.45).translate(x, 0.4, zf(x) + 0.012)); dos('cromo', new THREE.TorusGeometry(r, 0.009, 8, 26).translate(x, 0.4, zf(x) + 0.026)); dos('lente', new THREE.SphereGeometry(r, 18, 10).scale(1, 1, 0.4).translate(x, 0.4, zf(x) + 0.03)); }
    dos('cromo', caja(0.66, 0.05, 0.05, 0.33, 0.255, zf(0.33) + 0.012, 0.02)); dos('negro', caja(0.2, 0.075, 0.62, 0.14, 0.742, 1.12, 0.03, [0.13, 0, 0])); dos('mate', caja(0.15, 0.04, 0.02, 0.14, 0.722, 1.432, 0.008));
  } else for (let i = 0; i < (fino ? 3 : 5); i++) dos('negro', superficie((u, v) => { const x = u * (fino ? 0.55 : 0.46), p = 0.235 + i * 0.032; return [x, p + (v - 0.5) * 0.009, 2.2 - 0.46 * (x / 0.9) ** 2 + 0.028 * (1 - (x / 0.62) ** 2)]; }, 14, 1, { invertir: true }));
  const banda = (t, v, x, y) => M.cola === 'barras' ? Math.min((0.062 - Math.abs(y - 0.7)) * 20, (0.71 - x) * 5) : Math.min((0.034 - Math.abs(y - 0.72 - x * 0.02)) * 20, (0.7 - x) * 5), placa = (t, v, x, y) => Math.min((0.11 - Math.abs(y - 0.545)) * 10, (0.3 + (y - 0.545) * 0.3 - x) * 5);
  dos('pintura', superficie(cola, N(34), N(56), { recorte: (t, v, x, y) => Math.min(-banda(t, v, x, y), -placa(t, v, x, y), (y - 0.43) * 10) }));
  dos('mate', superficie((t, v) => { const p = cola(t, v); return [p[0] * 0.985, p[1], p[2] + 0.045]; }, N(10), N(24)));
  // Las barras son piezas propias: recortadas de la superficie se verían dentadas en las versiones ligeras.
  if (M.cola === 'barras') for (let i = 0; i < 4; i++) { const x = 0.385 + i * 0.086; dos('piloto', caja(0.042, 0.105, 0.03, x, 0.7, -2.2 - barrido(-2.2) * (x / 0.9) ** 2 + 0.002, 0.012, [0, 0.12, 0])); }
  else dos('piloto', superficie((t, v) => { const p = cola(t, v); return [p[0], p[1], p[2] + 0.02]; }, N(40), N(70), { recorte: (t, v, x, y) => M.cola === 'doble' ? Math.min((0.006 - Math.abs(Math.abs(y - 0.72 - x * 0.02) - 0.017)) * 60, (0.69 - x) * 5) : Math.min((0.011 - Math.abs(y - 0.72 - x * 0.02)) * 40, (0.685 - x) * 5) }));
  dos('piloto', superficie((t, v) => { const p = cola(t, v); return [p[0], p[1], p[2] + 0.024]; }, N(40), N(70), { recorte: (t, v, x, y) => M.cola !== 'banda' ? -1 : Math.min((0.029 - Math.abs(y - 0.72 - x * 0.02)) * 40, (0.685 - x) * 5, (x - 0.42) * 5) }));
  dos('lente', superficie(cola, N(30), N(50), { recorte: (t, v, x, y) => banda(t, v, x, y) }));

  // Faros: cuenco oscuro, tres proyectores, firma luminosa y lente al ras.
  if (!clasico) {
  dos('mate', superficie(cuerpoU, N(40), N(40), { u0: aU(1.6), u1: aU(2.14), v0: 0.5, v1: 0.75, desplazar: -0.05 }));
  dos('lente', superficie(cuerpoU, N(60), N(36), { u0: aU(1.6), u1: aU(2.14), v0: 0.5, v1: 0.75, recorte: (u, v) => faro(u, v) }));
  dos('luz', superficie(cuerpoU, N(60), N(60), { u0: aU(1.6), u1: aU(2.14), v0: 0.5, v1: 0.75, desplazar: -0.008, recorte: (u, v) => Math.min(faro(u, v) - 0.03, 0.09 - faro(u, v), (0.648 - 0.062 * ((-2.2 + 4.4 * u - 1.52) / 0.62) - v) * 10) * 5 }));
  for (const [z, r] of [[1.84, 0.019], [1.925, 0.021], [2.01, 0.021]]) { const p = cuerpo(z, 0.648 - 0.062 * ((z - 1.52) / 0.62) + 0.006), g = new THREE.SphereGeometry(r, 16, 12); g.translate(p[0] - 0.02, p[1] - 0.026, p[2] - 0.006); dos('luz', g); const a = new THREE.TorusGeometry(r * 1.18, 0.005, 6, 20); a.rotateY(0.4); a.translate(p[0] - 0.012, p[1] - 0.022, p[2] + 0.004); if (!fino) dos('cromo', a); }
  }

  // Tomas laterales y entradas de las esquinas.
  dos('mate', superficie(cuerpoU, N(20), N(20), { u0: aU(-0.9), u1: aU(-0.46), v0: 0.26, v1: 0.54, desplazar: -0.055 }));
  for (let i = 0; i < 3; i++) dos('negro', superficie(cuerpoU, N(24), 2, { u0: aU(-0.88), u1: aU(-0.5), v0: 0.362 + i * 0.04, v1: 0.37 + i * 0.04, desplazar: -0.012, recorte: (u, v) => toma(u, v) }));
  dos('negro', superficie(cuerpoU, N(20), N(20), { u0: aU(2.0), u1: aU(2.19), v0: 0.16, v1: 0.42, desplazar: 0.003, recorte: (u, v) => { const z = -2.2 + 4.4 * u; return Math.min((z - 2.03) * 8, (2.17 - z) * 8, (v - 0.19 - (2.17 - z) * 0.2) * 6, (0.38 - v) * 6); } }));

  // Pasos de rueda: labio que sigue la carrocería e interior oscuro.
  for (const eje of [EJE_D, EJE_T]) {
    const lado = (z, y) => { let v = 0.2; for (let i = 0; i < 2; i++) { let mejor = 9; const c = v, a = i ? 0.02 : 0.45; for (let k = -30; k <= 30; k++) { const q = c + (a * k) / 30; if (q < 0.1 || q > 0.75) continue; const e = Math.abs(cuerpo(z + barrido(z) * 1.0, q)[1] - y); if (e < mejor) { mejor = e; v = q; } } } return cuerpo(z + barrido(z) * 1.0, v)[0]; };
    const A = (t) => -0.42 + t * (Math.PI + 0.84), pt = (t, r, h) => { const a = A(t), y = RADIO + Math.sin(a) * r, z = eje + Math.cos(a) * r; return [lado(z, Math.max(0.17, y)) + h, y, z]; };
    dos('pintura', superficie((t, w) => { const k = w * 3, b = pt(t, ARCO, 0); return k < 1 ? pt(t, ARCO + 0.016 * (1 - k), 0.002 + 0.007 * Math.sin((k * Math.PI) / 2)) : [b[0] + 0.009 - (k - 1) * 0.045, b[1], b[2]]; }, N(56), 6));
    dos('mate', superficie((t, w) => { const a = A(t); return [0.93 - w * 0.4, RADIO + Math.sin(a) * (ARCO + 0.004), eje + Math.cos(a) * (ARCO + 0.004)]; }, N(28), 1));
    dos('mate', cil(ARCO, ARCO, 0.01, 28, 0.53, RADIO, eje, 'x'));
  }

  // Cabina: techo pintado, vidrios y marcos.
  enCabina = true;
  const cab = (u, v) => cabina(-1.95 + 3.07 * u, v), zc = (u) => -1.95 + 3.07 * u, union = (u, v) => Math.max(parabrisas(zc(u), v), luneta(zc(u), v), ventana(zc(u), v));
  dos('pintura', superficie(cab, N(120), N(48), { recorte: (u, v) => Math.min(-union(u, v) - 0.02, 1) }));
  dos('negro', superficie(cab, N(130), N(52), { desplazar: -0.004, recorte: (u, v) => Math.min(union(u, v) + 0.03, 0.09 - union(u, v)) }));
  dos('vidrio', superficie(cab, N(120), N(46), { desplazar: -0.003, recorte: (u, v) => union(u, v) - 0.07 }));

  enCabina = false;
  // Juntas de paneles.
  const C = (pts, a = 0.0085) => dos('mate', costura(cuerpo, camino(pts), a));
  C([[0.72, 0.62], [0.74, 0.5], [0.7, 0.3], [0.6, 0.2]]); C([[0.6, 0.2], [-0.42, 0.2]]); C([[-0.42, 0.2], [-0.5, 0.33], [-0.56, 0.5], [-0.52, 0.62]]);
  C([[0.98, 0.99], [0.96, 0.86], [1.0, 0.72], [1.4, 0.7], [1.75, 0.735], [2.02, 0.8], [2.1, 0.99]], 0.005); C([[-1.72, 0.99], [-1.74, 0.8], [-1.9, 0.73], [-2.14, 0.72]], 0.005);
  C([[1.62, 0.6], [1.68, 0.5], [1.7, 0.4]], 0.004); C([[-1.66, 0.3], [-1.72, 0.45], [-1.98, 0.55], [-2.16, 0.56]], 0.004);
  // Salidas de aire del capó, tirador y tapa de combustible.
  for (let i = 0; i < 4; i++) dos('mate', costura(cuerpo, camino([[1.36 - i * 0.055, 0.79], [1.33 - i * 0.055, 0.88]]), 0.02));
  dos('negro', costura(cuerpo, camino([[-0.3, 0.51], [-0.44, 0.512]]), 0.018)); dos('mate', costura(cuerpo, Array.from({ length: 25 }, (_, i) => [-1.1 + 0.06 * Math.cos((i / 24) * 6.283), 0.6 + 0.032 * Math.sin((i / 24) * 6.283)]), 0.004));

  // Aerodinámica: labio, faldones, difusor y alerón.
  dos('negro', superficie((u, v) => { const x = u * 0.8, z = 2.2 - 0.46 * (x / 0.9) ** 2 + 0.05 * (1 - (x / 0.8) ** 2), a = v * 2 * Math.PI, r = 0.011; return [x, 0.128 + Math.sin(a) * r, z + (Math.cos(a) > 0 ? Math.cos(a) * 0.03 + 0.035 : Math.cos(a) * 0.32)]; }, N(30), 12));
  dos('negro', superficie((u, v) => { const z = 0.86 - u * 1.66, a = v * 2 * Math.PI; return [0.875 + Math.cos(a) * 0.055 + 0.02 * Math.sin(u * Math.PI), 0.128 + Math.sin(a) * 0.016, z]; }, N(20), 12, { invertir: true }));
  dos('negro', superficie((u, v) => [u * 0.72, 0.16 + 0.24 * v ** 1.5, -1.72 - 0.5 * v + 0.05 * u * u], N(12), N(10), { invertir: true })); for (const x of [0.1, 0.28, 0.46]) dos('negro', caja(0.011, 0.13, 0.44, x, 0.235, -2.0, 0.004, [0.33, 0, 0]));
  dos('mate', superficie((u, v) => [u * 0.76, 0.135 + 0.0 * v, -1.75 + v * 3.75 * (1 - 0.03 * u)], 6, 10, { invertir: true }));
  for (const x of [0.4, 0.51]) { dos('cromo', cil(0.043, 0.043, 0.12, 28, x, 0.335, -2.2, 'z', true)); dos('cromo', new THREE.TorusGeometry(0.043, 0.0045, 8, 28).translate(x, 0.335, -2.26)); dos('mate', cil(0.041, 0.041, 0.1, 24, x, 0.335, -2.19)); }
  const ala = (u, v) => { const x = u * 0.74, a = v * 2 * Math.PI, c = 0.115; return [x, 0.995 + Math.sin(a) * 0.011 - Math.cos(a) * 0.012 - 0.025 * u ** 4, -2.03 + Math.cos(a) * c + 0.08 * u * u]; };
  if (M.ala === 'baja') { dos('negro', superficie(ala, N(24), 16)); dos('negro', caja(0.01, 0.075, 0.23, 0.742, 0.99, -1.95, 0.005)); dos('negro', caja(0.014, 0.12, 0.1, 0.4, 0.945, -2.0, 0.005, [0.25, 0, 0])); }
  // Cola de pato: labio que nace de la tapa trasera.
  if (M.ala === 'pato') dos('pintura', superficie((u, v) => { const x = u * 0.72, a = v * 2 * Math.PI; return [x, 0.885 + Math.sin(a) * 0.02 + (Math.cos(a) < 0 ? 0.052 : -0.02) - 0.03 * u ** 3, -2.05 + Math.cos(a) * 0.12 + 0.07 * u * u]; }, N(24), 14));
  if (M.ala === 'alta') {
    const alta = (dy, dz, c) => (u, v) => { const a = v * 2 * Math.PI; return [u * 0.9, 1.1 + dy + Math.sin(a) * 0.013 - Math.cos(a) * 0.028, -2.16 + dz + Math.cos(a) * c]; };
    rigida = true;
    dos('negro', superficie(alta(0, 0, 0.15), N(18), 16)); dos('negro', superficie(alta(0.07, -0.17, 0.06), N(18), 12)); dos('pintura', caja(0.014, 0.24, 0.46, 0.905, 1.07, -2.2, 0.006)); dos('negro', caja(0.018, 0.34, 0.17, 0.36, 0.93, -2.07, 0.006, [-0.2, 0, 0])); rigida = false;
    // Aleta central y toma de aire sobre el techo.
    if (!simple) P.pintura.push(superficie((u, v) => [(v - 0.5) * 0.016, 0.86 + (0.3 - 0.13 * u) * Math.min(1, u * 9) * (v > 0.5 ? 1 : 1) * 0.9, -0.78 - u * 1.05], 10, 2));
    enCabina = true; dos('mate', caja(0.17, 0.075, 0.03, 0.085, 1.235, 0.0, 0.01)); dos('pintura', caja(0.2, 0.09, 0.84, 0.1, 1.222, -0.42, 0.045, [-0.09, 0, 0])); enCabina = false;
    dos('negro', caja(0.74, 0.014, 0.24, 0.37, 0.118, 1.98, 0.006));
  }

  // Espejos.
  enCabina = true;
  dos('pintura', superficie((u, v) => { const a = u * Math.PI, b = v * 2 * Math.PI, r = Math.sin(a) ** 0.7; return [0.985 - Math.cos(a) * 0.105, 0.905 + Math.sin(b) * 0.058 * r, 0.5 + Math.cos(b) * (Math.cos(b) > 0 ? 0.075 : 0.03) * r]; }, N(16), N(18))); dos('cromo', caja(0.165, 0.088, 0.006, 0.985, 0.905, 0.474, 0.003)); dos('negro', caja(0.16, 0.018, 0.045, 0.845, 0.855, 0.53, 0.007, [0, 0.2, 0.35]));
  if (simple) return terminar();
  const antes = new Set(Object.values(P).flat());
  P.negro.push(tubo([[0.05, 0.835, 1.02], [0.3, 0.862, 0.99], [0.52, 0.87, 0.9]], 0.006, 14, 5), tubo([[-0.4, 0.845, 1.0], [-0.15, 0.852, 1.02], [0.12, 0.848, 1.03]], 0.006, 14, 5));

  // Interior: tablero, volante, asientos y jaula.
  P.interior.push(caja(1.36, 0.16, 0.42, 0, 0.76, 0.6, 0.06), caja(0.24, 0.24, 1.1, 0, 0.5, 0.05, 0.04), caja(1.5, 0.03, 2.2, 0, 0.24, -0.2, 0.01), caja(1.4, 0.5, 0.06, 0, 0.6, -0.95, 0.03)); for (const x of [-0.37, 0.37]) P.interior.push(caja(0.48, 0.14, 0.5, x, 0.42, -0.12, 0.05), caja(0.46, 0.64, 0.14, x, 0.7, -0.46, 0.06, [-0.24, 0, 0]), caja(0.25, 0.16, 0.1, x, 1.04, -0.55, 0.04, [-0.2, 0, 0]));
  const vol = new THREE.TorusGeometry(0.165, 0.016, 8, 28); vol.rotateX(-0.35); vol.translate(0.37, 0.79, 0.3); P.interior.push(vol, caja(0.3, 0.03, 0.02, 0.37, 0.79, 0.305, 0.008)); for (const x of [-0.5, 0.5]) P.negro.push(tubo([[x * 1.2, 0.3, -0.75], [x * 1.08, 0.95, -0.72], [x * 0.75, 1.14, -0.68], [0, 1.16, -0.68]], 0.02, 20, 7));
  for (const g of Object.values(P).flat()) if (!antes.has(g)) deCabina.add(g);
  return terminar();
}

/** Rueda con la cara vista hacia +x. `pinza` no gira. */
export function rueda({ detalle = 1, sencillo = false } = {}) {
  if (sencillo) return detalle < 0.2 ? ruedaSencilla(9, 0) : ruedaSencilla();
  simple = false;
  const N = (n) => Math.max(8, Math.round(n * detalle)), R = RADIO, seg = N(56), P = { caucho: [], llanta: [], disco: [], cromo: [] }, torno = (pts, n = seg) => new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), n).rotateZ(-Math.PI / 2);
  const w = 0.135, b = []; b.push([0.248, -w * 0.9], [0.262, -w * 1.0], [0.29, -w * 1.06], [0.316, -w * 1.0], [0.328, -w * 0.88]); for (const [a, c] of [[-0.8, -0.56], [-0.46, -0.1], [0.1, 0.46], [0.56, 0.8]]) b.push([R - 0.001, w * a], [R, w * (a + c) / 2], [R - 0.001, w * c], [R - 0.0085, w * (c + 0.012)], [R - 0.0085, w * (c + 0.088)]); b.splice(-2); b.push([0.328, w * 0.88], [0.316, w * 1.0], [0.29, w * 1.06], [0.262, w * 1.0], [0.248, w * 0.9]); P.caucho.push(torno(b));
  P.llanta.push(torno([[0.25, 0.118], [0.256, 0.126], [0.25, 0.132], [0.243, 0.126], [0.236, 0.11], [0.226, 0.07], [0.222, -0.02], [0.236, -0.1], [0.25, -0.12]]));
  // Diez radios dobles, cóncavos hacia el centro.
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const T = 8, g = new THREE.BufferGeometry(), v = [], id = []; for (let k = 0; k <= T; k++) { const t = k / T, r = 0.048 + t * 0.19, x = 0.052 + 0.062 * t ** 1.7, a = s * (0.03 + 0.115 * t ** 1.2), h = 0.0095 - 0.002 * t, e = 0.03 - 0.012 * t; for (const [q, f] of [[-h, -e], [-h * 0.72, 0], [h * 0.72, 0], [h, -e]]) { const c = Math.cos(a), d = Math.sin(a); v.push(x + f, r * c - q * d, r * d + q * c); } } for (let k = 0; k < T; k++) for (let q = 0; q < 3; q++) { const A = k * 4 + q, B = A + 4; id.push(A, A + 1, B, A + 1, B + 1, B); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(id); const n = g.toNonIndexed(); n.computeVertexNormals(); n.rotateX((i / 10) * Math.PI * 2); P.llanta.push(n); }
  P.llanta.push(torno([[0.0, 0.066], [0.03, 0.066], [0.036, 0.058], [0.07, 0.052], [0.074, 0.03], [0.07, 0.0]], N(28))); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; P.cromo.push(cil(0.0085, 0.0085, 0.014, 6, 0.06, Math.cos(a) * 0.052, Math.sin(a) * 0.052, 'x')); }
  P.disco.push(torno([[0.075, 0.012], [0.186, 0.012], [0.188, 0.0], [0.186, -0.016], [0.075, -0.016]], N(44)), torno([[0.0, 0.03], [0.085, 0.028], [0.09, 0.012]], N(28)));
  const pinza = [caja(0.075, 0.2, 0.07, -0.005, 0.0, 0.0, 0.016).translate(0, 0, 0.165), caja(0.02, 0.12, 0.05, 0.038, 0, 0.165, 0.008)];
  return { P, pinza };
}

function ruedaSencilla(n = 22, radios = 10) {
  const torno = (pts, n) => new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), n).rotateZ(-Math.PI / 2), w = 0.135, aro = [];
  for (let i = 0; i < radios; i++) { const g = new THREE.BoxGeometry(0.02, 0.19, 0.03).translate(0.09, 0.145, 0); g.rotateX((i / radios) * Math.PI * 2); aro.push(g); }
  return { P: { caucho: [torno([[0.248, -w * 0.9], [0.3, -w * 1.05], [RADIO, -w * 0.8], [RADIO, w * 0.8], [0.3, w * 1.05], [0.248, w * 0.9]], n)], llanta: [torno([[0.25, 0.12], [0.236, 0.1], [0.222, -0.02], [0.25, -0.12]], n), ...aro], disco: [torno([[0.0, 0.012], [0.186, 0.012], [0.186, -0.016]], n)], cromo: [new THREE.BoxGeometry(0.02, 0.05, 0.05).translate(0.06, 0, 0)] }, pinza: [new THREE.BoxGeometry(0.075, 0.2, 0.07).translate(-0.005, 0, 0.165)] };
}
