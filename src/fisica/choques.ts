import type { Vehiculo } from './vehiculo';

/** Medio largo y medio ancho efectivos: las esquinas de un auto real son redondeadas. */
const LARGO = 2.12;
const ANCHO = 0.93;

/** Media sombra del rectángulo del auto sobre un eje. */
function radio(v: Vehiculo, ux: number, uz: number): number {
  return LARGO * Math.abs(v.m[6] * ux + v.m[8] * uz) + ANCHO * Math.abs(v.m[0] * ux + v.m[2] * uz);
}

/** Coordenada (0: x, 2: z) de la esquina que apunta hacia la normal. De frente o de lado, es el centro de la cara. */
function esquina(v: Vehiculo, nx: number, nz: number, signo: number, eje: 0 | 2): number {
  const f = (v.m[6] * nx + v.m[8] * nz) * signo;
  const i = (v.m[0] * nx + v.m[2] * nz) * signo;
  return v.pos[eje] + v.m[6 + eje] * LARGO * Math.max(-1, Math.min(1, f * 6)) + v.m[eje] * ANCHO * Math.max(-1, Math.min(1, i * 6));
}

/** Cuánto cede un auto, por kilo, a un empuje en (rx, rz) con dirección (ux, uz). */
function cesion(v: Vehiculo, rx: number, rz: number, ux: number, uz: number): number {
  const r = rz * ux - rx * uz;
  return 1 / v.datos.masa + (r * r) / v.datos.inercia[1];
}

/**
 * Choque entre dos autos, como rectángulos en el plano del suelo.
 * Separa los cuerpos y reparte un impulso con algo de rebote y fricción. Devuelve la rapidez del golpe.
 */
export function chocarAutos(a: Vehiculo, b: Vehiculo): number {
  const dx = b.pos[0] - a.pos[0];
  const dz = b.pos[2] - a.pos[2];
  if (dx * dx + dz * dz > 21.5 || Math.abs(b.pos[1] - a.pos[1]) > 1.4) return 0;
  // Ejes candidatos: adelante e izquierda de cada auto.
  let mejor = Infinity;
  let nx = 0;
  let nz = 0;
  for (let e = 0; e < 4; e++) {
    const m = e < 2 ? a.m : b.m;
    const c = e & 1 ? 0 : 6;
    const l = Math.hypot(m[c], m[c + 2]);
    const ux = m[c] / l;
    const uz = m[c + 2] / l;
    const d = dx * ux + dz * uz;
    const solape = radio(a, ux, uz) + radio(b, ux, uz) - Math.abs(d);
    if (solape <= 0) return 0;
    if (solape < mejor) {
      mejor = solape;
      const s = d < 0 ? -1 : 1;
      nx = ux * s;
      nz = uz * s;
    }
  }
  // Punto de contacto: esquina de cada auto más metida en el otro, promediada.
  const px = (esquina(a, nx, nz, 1, 0) + esquina(b, nx, nz, -1, 0)) / 2;
  const pz = (esquina(a, nx, nz, 1, 2) + esquina(b, nx, nz, -1, 2)) / 2;
  const mitad = mejor / 2;
  a.pos[0] -= nx * mitad;
  a.pos[2] -= nz * mitad;
  b.pos[0] += nx * mitad;
  b.pos[2] += nz * mitad;

  const ax = px - a.pos[0];
  const az = pz - a.pos[2];
  const bx = px - b.pos[0];
  const bz = pz - b.pos[2];
  const vx = b.vel[0] + b.angular[1] * bz - a.vel[0] - a.angular[1] * az;
  const vz = b.vel[2] - b.angular[1] * bx - a.vel[2] + a.angular[1] * ax;
  const contra = vx * nx + vz * nz;
  if (contra >= 0) return 0;
  const j = (-contra * 1.18) / (cesion(a, ax, az, nx, nz) + cesion(b, bx, bz, nx, nz));
  const tx = -nz;
  const tz = nx;
  const roce = Math.max(-j * 0.16, Math.min(j * 0.16, -(vx * tx + vz * tz) / (cesion(a, ax, az, tx, tz) + cesion(b, bx, bz, tx, tz))));
  const jx = nx * j + tx * roce;
  const jz = nz * j + tz * roce;
  a.vel[0] -= jx / a.datos.masa;
  a.vel[2] -= jz / a.datos.masa;
  b.vel[0] += jx / b.datos.masa;
  b.vel[2] += jz / b.datos.masa;
  // El giro se atenúa: un toque leve no debe mandar a nadie en trompo.
  a.angular[1] -= ((az * jx - ax * jz) / a.datos.inercia[1]) * 0.55;
  b.angular[1] += ((bz * jx - bx * jz) / b.datos.inercia[1]) * 0.55;
  a.golpe = Math.max(a.golpe, -contra);
  b.golpe = Math.max(b.golpe, -contra);
  return -contra;
}
