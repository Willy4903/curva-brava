// Texturas repetibles de cada pista. Todo se calcula; no hay fotografías.
// Uso: texturas.js public/mundo/comun comun, o texturas.js public/mundo/<id> <id>
import { plantas } from './plantas.js';
import { azar, celdas, escalon, imagen, mezcla, normales, octavas, webp } from './ruido.js';

const reducir = (c, k) => { const d = document.createElement('canvas'); d.width = c.width / k; d.height = c.height / k; const g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, d.width, d.height); return d; };

/** Asfalto: el ancho de la imagen es el ancho de la pista (11,5 m) y el alto, 23 m. */
function asfalto() {
  const W = 1024, H = 2048, a = octavas(3, 4, 7, 0.55), b = octavas(9, 16, 5, 0.6), c = octavas(21, 3, 6), grano = azar(5), piedra = celdas(8, 256, 512), alt = new Float32Array(W * H), r = azar(77);
  const parches = Array.from({ length: 5 }, () => [0.1 + r() * 0.65, r(), 0.08 + r() * 0.16, 0.03 + r() * 0.07, r()]), grietas = Array.from({ length: 9 }, () => { let x = r(), y = r(), d = r() * 6.28; return Array.from({ length: 90 }, () => { d += (r() - 0.5) * 0.9; x += Math.cos(d) * 0.006; y += Math.sin(d) * 0.003; return [x, y]; }); }), G = new Float32Array(W * H);
  for (const g of grietas) for (const [x, y] of g) for (let k = -3; k <= 3; k++) for (let j = -3; j <= 3; j++) { const X = ((Math.round(x * W) + k) % W + W) % W, Y = ((Math.round(y * H) + j) % H + H) % H; G[Y * W + X] = Math.max(G[Y * W + X], 1 - Math.hypot(k, j) / 3); }
  const im = imagen(W, H, (x, y) => {
    const u = x / W, v = y / H, m = a(u, v), f = b(u, v), [d1, d2, id] = piedra(u, v), i = y * W + x; let l = 70 + (m - 0.5) * 46 + (f - 0.5) * 34 + (id - 0.5) * 26 * escalon(0.0, 0.3, d2 - d1) + (grano() - 0.5) * 14, h = (id * 0.4 + Math.min(1, (d2 - d1) * 2.6) * 0.6) * 0.8 + f * 0.5;
    // Trazada: dos huellas de goma y el centro algo más claro.
    const goma = Math.exp(-(((u - 0.33) / 0.075) ** 2)) + Math.exp(-(((u - 0.67) / 0.075) ** 2)); l -= goma * (15 + 12 * c(u, v)); h -= goma * 0.14;
    for (const [px, py, pw, ph, t] of parches) { const q = Math.min(pw / 2 - Math.abs(u - px - pw / 2), (ph / 2 - Math.abs(v - py)) * 2) * 40 + (f - 0.5) * 0.6; if (q > 0) { l += (t - 0.7) * 26 * Math.min(1, q * 3); if (q < 0.18) { l -= 18; h -= 0.3; } } }
    const g = G[i]; l -= g * 46; h -= g * 1.3; const borde = Math.max(escalon(0.035, 0, u), escalon(0.965, 1, u)); l += borde * 26 * (m + 0.2);
    let p = [l * 1.02, l, l * 0.965]; p = mezcla(p, [118, 98, 74], borde * 0.55 * escalon(0.35, 0.7, m + f * 0.4 - 0.1));
    // Pintura gastada: bordes blancos y doble línea amarilla central.
    const uso = escalon(0.34, 0.5, f * 0.7 + m * 0.35) * (1 - g); const ln = (q, w) => escalon(w, w * 0.82, Math.abs(u - q)); const bl = Math.max(ln(0.045, 0.0062), ln(0.955, 0.0062)) * uso, am = Math.max(ln(0.4915, 0.0045), ln(0.5085, 0.0045)) * uso * 0.85; if (bl > 0) { p = mezcla(p, [206, 204, 196], bl * 0.9); h += bl * 0.22; } if (am > 0) { p = mezcla(p, [196, 148, 40], am * 0.85); h += am * 0.2; }
    alt[i] = h; return p;
  });
  return { 'asfalto.webp': webp(im, 0.84), 'asfalto-n.webp': webp(reducir(normales(alt, W, H, 1.5), 2), 0.8) };
}
/** Paletas: tierra oscura y clara, piedra chica, piedra grande, hierba oscura y clara, y cuánta hierba (umbral). */
const BERMAS = {
  peru: [[92, 68, 48], [150, 120, 88], [118, 108, 96], [138, 130, 120], [112, 92, 42], [182, 154, 82], 0.52],
  brasil: [[70, 40, 26], [118, 72, 46], [92, 80, 68], [96, 92, 86], [38, 66, 24], [96, 132, 48], 0.4],
  italia: [[136, 112, 80], [190, 166, 128], [176, 164, 142], [204, 194, 174], [92, 96, 46], [168, 156, 92], 0.55],
  islandia: [[30, 29, 31], [66, 63, 62], [58, 56, 57], [84, 82, 82], [58, 72, 30], [110, 122, 56], 0.56],
  japon: [[66, 56, 46], [112, 98, 82], [104, 102, 98], [124, 122, 120], [44, 62, 34], [92, 110, 58], 0.46],
  namibia: [[178, 112, 68], [222, 162, 106], [150, 104, 74], [168, 126, 96], [150, 122, 70], [204, 178, 116], 0.66],
};
/** Grava, tierra y matas al borde de la pista: 6 m por lado. */
function berma(id) {
  const [T0, T1, G0, G1, V0, V1, umbral] = BERMAS[id];
  const N = 1024, a = octavas(31, 4, 7, 0.55), b = octavas(37, 9, 6, 0.6), p1 = celdas(33, 90, 90), p2 = celdas(35, 34, 34), h = new Float32Array(N * N), pasto = octavas(41, 6, 6), hebra = octavas(43, 64, 3, 0.6);
  const im = imagen(N, N, (x, y) => { const u = x / N, v = y / N, m = a(u, v), f = b(u, v), [d1, d2, i1] = p1(u, v), [e1, , i2] = p2(u + f * 0.012, v), g = escalon(umbral, umbral + 0.14, pasto(u, v)), gr = i2 > 0.62 ? escalon(0.34, 0.2, e1) : 0; let c = mezcla(T0, T1, m); c = mezcla(c, G0.map((q) => q * (0.6 + i1 * 0.7)), escalon(0.1, 0.35, d2 - d1) * 0.55); c = mezcla(c, G1.map((q) => q * (0.65 + i2 * 0.45) * (0.75 + 0.5 * (0.34 - e1))), gr * 0.95); const hb = hebra(u + v * 0.3, v * 0.35); c = mezcla(c, mezcla(V0, V1, hb), g * (1 - gr) * 0.85); c = c.map((q) => q * (0.72 + f * 0.56)); h[y * N + x] = f * 0.7 + Math.min(1, (d2 - d1) * 2) * 0.35 + gr * (1.3 - e1 * 2) + g * hb * 1.4; return c; });
  return { 'berma.webp': webp(im, 0.82), 'berma-n.webp': webp(reducir(normales(h, N, N, 2), 2), 0.84) };
}
/** Cuatro tonos de piedra, color y umbral del liquen, celdas por metro, desorden y sombra de la junta. */
const MUROS = {
  peru: [[[126, 112, 96], [104, 96, 88], [146, 126, 102], [92, 82, 74]], [168, 158, 112], 0.56, 15, 5, 0.72, 0.16],
  brasil: [[[104, 104, 96], [84, 88, 80], [120, 116, 104], [70, 74, 66]], [62, 88, 36], 0.36, 13, 4, 0.8, 0.16],
  italia: [[[206, 190, 160], [188, 168, 136], [220, 208, 182], [174, 156, 128]], [148, 140, 92], 0.62, 12, 4, 0.55, 0.38],
  islandia: [[[62, 62, 66], [48, 48, 52], [78, 77, 79], [40, 40, 43]], [104, 118, 58], 0.5, 9, 4, 0.42, 0.12],
  japon: [[[118, 118, 120], [100, 101, 104], [132, 131, 130], [88, 90, 94]], [72, 92, 54], 0.5, 10, 4, 0.5, 0.18],
  namibia: [[[190, 126, 84], [168, 104, 68], [206, 146, 100], [150, 90, 60]], [214, 178, 128], 0.6, 11, 5, 0.75, 0.24],
};
/** Muro de piedra: 4 m de largo por 1 m de alto. */
function muro(id) {
  const [tonos, liquen, umbral, CX, CY, desorden, junta] = MUROS[id];
  const W = 1024, H = 256, p = celdas(51, CX, CY, desorden), b = octavas(53, 8, 6, 0.6), l = octavas(57, 5, 5), h = new Float32Array(W * H), r = azar(4);
  const im = imagen(W, H, (x, y) => { const u = x / W, v = y / H, f = b(u, v * 0.25), [d1, d2, ident] = p(u + (f - 0.5) * 0.02, v + (f - 0.5) * 0.05), j = escalon(0.03, 0.17, d2 - d1), t = tonos[Math.floor(ident * 4)]; let c = t.map((q) => q * (0.62 + f * 0.72) * (0.88 + 0.24 * ((ident * 7) % 1))); const li = escalon(umbral, umbral + 0.16, l(u, v * 0.25)) * escalon(0.4, 0.62, f); c = mezcla(c, liquen, li * 0.5); c = c.map((q) => q * (junta + (1 - junta) * j) * (0.94 + r() * 0.12)); h[y * W + x] = j * (1.7 - d1 * 1.1) + f * 0.8; return c; });
  return { 'muro.webp': webp(im, 0.85), 'muro-n.webp': webp(normales(h, W, H, 2.6), 0.86) };
}
/** Detalle fino del terreno: rojo para pradera y verde para roca, centrados en gris medio. */
function detalle() {
  const N = 1024, a = octavas(61, 14, 6, 0.62), b = octavas(67, 5, 7, 0.6), g = celdas(63, 46, 46), h = octavas(69, 40, 4, 0.7), s = octavas(71, 8, 6, 0.6);
  return { 'detalle.webp': webp(imagen(N, N, (x, y) => { const u = x / N, v = y / N, [d1, , id] = g(u, v), mata = escalon(0.52, 0.12, d1) * (0.4 + id * 0.6), P = 70 + a(u, v) * 70 + mata * 78 * (0.5 + h(u, v)) - escalon(0.4, 0.7, d1) * 26, gr = Math.abs(b(u, v) - 0.5) * 2, R = 60 + s(u, v) * 135 - escalon(0.07, 0, gr) * 62; return [P, R, 128]; }), 0.8) };
}
/** Hojas de la mata baja: tres tonos, cantidad, curvatura y grosor. */
const MATAS = {
  peru: [[[120, 116, 52], [190, 158, 84], [216, 186, 116]], 620, 1.75, 1.5],
  brasil: [[[34, 70, 24], [62, 108, 34], [112, 148, 52]], 300, 2.5, 6],
  italia: [[[104, 108, 52], [150, 146, 78], [142, 112, 168]], 560, 1.5, 1.8],
  islandia: [[[62, 74, 36], [96, 104, 50], [126, 122, 66]], 520, 2.2, 2],
  japon: [[[40, 62, 34], [70, 96, 46], [112, 128, 66]], 480, 1.9, 2.6],
  namibia: [[[168, 136, 74], [212, 180, 110], [232, 206, 144]], 420, 2, 1.4],
};
/** Mata con transparencia, para tarjetas cruzadas. */
function mata(id) {
  const [tonos, cantidad, curva, grosor] = MATAS[id], N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = azar(91); g.lineCap = 'round';
  for (let i = 0; i < cantidad; i++) { const t = i / cantidad, x0 = N / 2 + (r() - 0.5) * 120, a = (r() - 0.5) * curva, L = (0.5 + r() * 0.5) * N * 0.93 * (1 - Math.abs(a) * 0.24), x1 = x0 + Math.sin(a) * L * 0.42, y1 = N - Math.cos(a) * L * 0.62, x2 = x0 + Math.sin(a) * L * 0.95 + (r() - 0.5) * 50, y2 = N - Math.max(0.05, Math.cos(a)) * L, b = 0.42 + t * 0.62 + r() * 0.12, k = g.createLinearGradient(x0, N, x2, y2), q = r(), A = tonos[q < 0.25 ? 0 : q < 0.7 ? 1 : 2]; k.addColorStop(0, `rgb(${A.map((z) => (z * b * 0.38) | 0)})`); k.addColorStop(0.5, `rgb(${A.map((z) => (z * b * 0.85) | 0)})`); k.addColorStop(1, `rgb(${A.map((z) => Math.min(255, z * b * 1.08) | 0)})`); g.strokeStyle = k; g.lineWidth = grosor * (1 + r() * 1.7); g.beginPath(); g.moveTo(x0, N + 4); g.quadraticCurveTo(x1, y1, x2, y2); g.stroke(); }
  return { 'mata.webp': webp(c, 0.85) };
}
export default async (id) => (id === 'comun' ? { ...asfalto(), ...detalle() } : { ...berma(id), ...muro(id), ...mata(id), ...(plantas(id) ? { 'plantas.webp': webp(plantas(id), 0.86) } : {}) });
