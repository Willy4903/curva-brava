// Árboles pintados trazo a trazo sobre fondo transparente. Cada imagen reúne dos especies de 512 x 1024, lado a lado.
import { azar, escalon, mezcla } from './ruido.js';

const W = 512, H = 1024;
const rgb = (c, k = 1) => `rgb(${c.map((q) => Math.max(0, Math.min(255, q * k)) | 0)})`;

/** Follaje por racimos: cada racimo se ilumina según mire hacia arriba y hacia el sol (izquierda). */
function follaje(g, r, racimos, tonos, { hoja = 7, densidad = 1, alargada = 1.8, caida = 0 } = {}) {
  // De atrás hacia adelante: los racimos bajos y profundos primero, más oscuros.
  for (const [cx, cy, R, prof = r()] of racimos.sort((a, b) => (a[3] ?? 0) - (b[3] ?? 0))) {
    const n = Math.round(R * R * 0.055 * densidad);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.82, luz = 0.5 - (Math.sin(a) * d * 0.55 + Math.cos(a) * d * 0.3) / R * 0.62, k = (0.36 + 0.8 * luz) * (0.58 + 0.5 * prof) * (0.8 + r() * 0.36);
      g.fillStyle = rgb(mezcla(tonos[0], tonos[1 + ((r() * (tonos.length - 1)) | 0)], escalon(0.2, 0.9, luz + (r() - 0.5) * 0.4)), k * 1.25);
      g.save(); g.translate(x, y); g.rotate(caida ? 1.3 + (r() - 0.5) * 0.7 : r() * 3.14); const t = hoja * (0.55 + r() * 0.8); g.beginPath(); g.ellipse(0, 0, t * alargada * 0.5, t * 0.5, 0, 0, 6.283); g.fill(); g.restore();
    }
  }
}
function rama(g, r, x, y, a, largo, grosor, nivel, color, puntas, apertura = 0.55) {
  const x2 = x + Math.sin(a) * largo, y2 = y - Math.cos(a) * largo, k = g.createLinearGradient(x - grosor / 2, 0, x + grosor / 2, 0); k.addColorStop(0, rgb(color, 1.1)); k.addColorStop(1, rgb(color, 0.5));
  g.strokeStyle = k; g.lineWidth = grosor; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(a) * largo * 0.5 + (r() - 0.5) * largo * 0.14, y - Math.cos(a) * largo * 0.5, x2, y2); g.stroke();
  if (nivel === 0) { puntas.push([x2, y2]); return; }
  const n = 2 + (r() > 0.6 ? 1 : 0); for (let i = 0; i < n; i++) rama(g, r, x2, y2, a + (i - (n - 1) / 2) * apertura * (0.8 + r() * 0.6), largo * (0.66 + r() * 0.18), grosor * 0.62, nivel - 1, color, puntas, apertura);
}

const ESPECIES = {
  /** Gigante de la selva: tronco claro con raíces tabulares, copa ancha y lianas. */
  ceiba(g, r) { const p = []; for (const d of [-46, -24, 22, 48]) { g.fillStyle = rgb([96, 88, 74], 0.6 + r() * 0.3); g.beginPath(); g.moveTo(256 + d, H); g.quadraticCurveTo(256 + d * 0.35, H - 60, 256, H - 190); g.lineTo(256 + d * 0.3, H); g.fill(); } rama(g, r, 256, H, 0.02, 300, 38, 3, [128, 118, 100], p, 0.6); follaje(g, r, [...p.map(([x, y]) => [Math.max(96, Math.min(416, x)), Math.max(120, y), 76 + r() * 30, r()]), ...Array.from({ length: 24 }, () => [256 + (r() - 0.5) * 330, 130 + r() * 330, 64 + r() * 36, r()])], [[14, 34, 10], [48, 88, 26], [82, 122, 38], [118, 146, 52]], { hoja: 13 }); g.lineWidth = 2; for (let i = 0; i < 26; i++) { const x = 90 + r() * 330, y = 380 + r() * 90; g.strokeStyle = rgb([42, 62, 26], 0.7 + r() * 0.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 12, y + 80 + r() * 260); g.stroke(); } },
  /** Palmera con hojas de nervio curvo. */
  palmera(g, r) { const k = g.createLinearGradient(240, 0, 275, 0); k.addColorStop(0, '#8d8064'); k.addColorStop(1, '#403826'); g.strokeStyle = k; g.lineWidth = 19; g.beginPath(); g.moveTo(248, H); g.quadraticCurveTo(232, 640, 262, 300); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(30,26,18,.5)'; for (let y = 310; y < H; y += 13) { g.beginPath(); g.moveTo(228, y); g.lineTo(278, y + 4); g.stroke(); } const hojas = Array.from({ length: 24 }, (_, i) => [(-2.45 + (i / 23) * 4.9) + (r() - 0.5) * 0.2, r()]).sort((a, b) => a[1] - b[1]); for (const [a, q] of hojas) { const L = 205 + r() * 55, pts = Array.from({ length: 26 }, (_, i) => { const t = i / 25; return [262 + Math.sin(a) * L * t, 300 - Math.cos(a) * L * t * 0.8 + t * t * L * 0.62]; }); const base = mezcla([30, 66, 22], [104, 142, 48], q * 0.7 + 0.3 * (a < 0)); for (let i = 2; i < 26; i++) { const [x, y] = pts[i], [px, py] = pts[i - 1], d = Math.atan2(y - py, x - px), l = 62 * Math.sin(((i + 3) / 30) * 3.14); for (const s of [-1, 1]) { g.strokeStyle = rgb(base, 0.62 + r() * 0.5); g.lineWidth = 4.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(d + s * 1.05) * l, y + Math.sin(d + s * 1.05) * l + l * 0.3); g.stroke(); } } g.strokeStyle = rgb([126, 138, 62]); g.lineWidth = 3; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); } },
  /** Ciprés: llama angosta de follaje apretado. */
  cipres(g, r) { g.fillStyle = '#5b4a38'; g.fillRect(248, H - 60, 16, 60); const c = []; for (let i = 0; i < 74; i++) { const t = i / 73, y = 40 + t * 920, w = 78 * Math.sin(Math.min(1, t * 1.25 + 0.04) * 1.57) * (1 - 0.35 * escalon(0.8, 1, t)); c.push([256 + (r() - 0.5) * w * 1.1, y, 22 + w * 0.36, r()]); } follaje(g, r, c, [[16, 30, 16], [40, 62, 28], [66, 88, 40]], { hoja: 9, densidad: 2.3, alargada: 2.6, caida: 1 }); },
  /** Pino piñonero: tronco desnudo y sombrilla. */
  pinonero(g, r) { const p = []; rama(g, r, 256, H, -0.03, 440, 27, 0, [132, 96, 70], p); for (const a of [-0.95, -0.5, 0, 0.45, 0.9]) rama(g, r, 243, H - 436, a, 230 * (1 - Math.abs(a) * 0.12), 12, 0, [120, 86, 62], p); follaje(g, r, Array.from({ length: 46 }, () => { const x = (r() - 0.5) * 2; return [256 + x * 210, 330 - 110 * Math.sqrt(1 - x * x * 0.92) + r() * 95, 44 + r() * 20, r()]; }), [[22, 38, 16], [58, 80, 32], [92, 112, 46]], { hoja: 9, densidad: 1.7 }); },
  /** Abedul bajo y retorcido por el viento. */
  abedul(g, r) { const p = []; for (const a of [-0.45, -0.1, 0.35]) rama(g, r, 256 + a * 40, H, a, 215, 13, 3, [176, 170, 162], p, 0.55); follaje(g, r, Array.from({ length: 44 }, () => { const a = r() * 6.28, d = Math.sqrt(r()); return [256 + Math.cos(a) * d * 175, 400 + Math.sin(a) * d * 215, 44 + r() * 20, r()]; }), [[34, 42, 20], [80, 88, 36], [126, 116, 48], [150, 124, 46]], { hoja: 10, densidad: 0.95 }); },
  /** Lupinos: espigas violetas sobre hojas palmeadas. */
  lupino(g, r) { follaje(g, r, Array.from({ length: 26 }, () => [256 + (r() - 0.5) * 400, H - 40 - r() * 190, 54, r()]), [[24, 40, 20], [58, 84, 38], [88, 110, 52]], { hoja: 13, alargada: 2.4 }); for (let i = 0; i < 30; i++) { const x = 60 + r() * 392, h = 250 + r() * 330, c = mezcla([86, 66, 150], [146, 118, 196], r()); g.strokeStyle = '#46582e'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, H); g.lineTo(x, H - h); g.stroke(); for (let k = 0; k < 70; k++) { const t = k / 70; g.fillStyle = rgb(c, 0.6 + r() * 0.6); g.beginPath(); g.ellipse(x + (r() - 0.5) * 44 * (1 - t * 0.85), H - h * (0.42 + t * 0.58), 8, 6, r() * 3, 0, 6.28); g.fill(); } } },
  /** Cedro: ramas en pisos que caen, copa cónica. */
  cedro(g, r) { const k = g.createLinearGradient(238, 0, 274, 0); k.addColorStop(0, '#6b4c38'); k.addColorStop(1, '#2c1f18'); g.fillStyle = k; g.beginPath(); g.moveTo(238, H); g.lineTo(252, 60); g.lineTo(260, 60); g.lineTo(276, H); g.fill(); const c = []; for (let i = 0; i < 120; i++) { const t = i / 119, w = 18 + 178 * t ** 0.85 * (1 - 0.25 * escalon(0.85, 1, t)), x = (r() - 0.5) * 2; c.push([256 + x * w, 46 + t * 790 + Math.abs(x) * w * 0.32, 18 + w * 0.17, 0.35 + r() * 0.65]); } follaje(g, r, c, [[10, 24, 18], [32, 58, 38], [58, 86, 52]], { hoja: 9, densidad: 2.1, alargada: 2.8, caida: 1 }); },
  /** Cerezo en flor. */
  cerezo(g, r) { const p = []; for (const a of [-0.3, 0.28]) rama(g, r, 256, H - 90, a, 230, 24, 3, [78, 58, 54], p, 0.78); g.fillStyle = '#3f2f2c'; g.fillRect(238, H - 110, 34, 110); follaje(g, r, [...p.map(([x, y]) => [Math.max(80, Math.min(432, x)), Math.max(90, y), 62 + r() * 26, r()]), ...Array.from({ length: 14 }, () => [256 + (r() - 0.5) * 340, 230 + r() * 260, 54, r()])], [[150, 78, 104], [228, 156, 178], [246, 196, 208], [255, 226, 230]], { hoja: 8, densidad: 1.7, alargada: 1.2 }); },
  /** Acacia de copa plana. */
  acacia(g, r) { const p = []; for (const a of [-0.34, 0.3]) rama(g, r, 256, H - 120, a, 215, 22, 3, [92, 72, 54], p, 0.62); g.fillStyle = '#4e3d2e'; g.fillRect(242, H - 140, 26, 140); follaje(g, r, Array.from({ length: 58 }, () => { const x = (r() - 0.5) * 2; return [256 + x * 212, 250 - 60 * (1 - x * x) + r() * 150 * (1 - Math.abs(x) * 0.6), 32 + r() * 18, r()]; }), [[44, 48, 22], [96, 98, 44], [140, 134, 66]], { hoja: 7, densidad: 1.5 }); },
  /** Árbol suculento de tronco grueso y rosetas en las puntas. */
  suculento(g, r) { const p = []; rama(g, r, 256, H, 0, 400, 66, 0, [196, 158, 104], []); for (const a of [-0.55, -0.16, 0.2, 0.6]) rama(g, r, 256, H - 390, a, 118, 38, 3, [186, 146, 96], p, 0.62); for (const [x, y] of p) for (let i = 0; i < 20; i++) { const a = -1.75 + (i / 19) * 3.5, L = 40 + r() * 18; g.strokeStyle = rgb(mezcla([84, 104, 76], [142, 154, 108], r()), 0.7 + r() * 0.4); g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * L, y - Math.cos(a) * L * 0.9); g.stroke(); } },
};

const POR_PISTA = { brasil: ['ceiba', 'palmera'], italia: ['cipres', 'pinonero'], islandia: ['abedul', 'lupino'], japon: ['cedro', 'cerezo'], namibia: ['acacia', 'suculento'] };

export function plantas(id) {
  const par = POR_PISTA[id]; if (!par) return undefined;
  const c = document.createElement('canvas'); c.width = 2 * W; c.height = H; const g = c.getContext('2d');
  par.forEach((n, i) => { const h = document.createElement('canvas'); h.width = W; h.height = H; ESPECIES[n](h.getContext('2d'), azar(500 + i * 37)); g.drawImage(h, i * W, 0); });
  return c;
}
