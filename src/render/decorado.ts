import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Mesh,
  PlaneGeometry,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { Farola } from '../circuito/farolas';
import type { IdPista } from '../datos/ambientes';
import { colorear, unir } from './geometria';
import { texturaMancha } from './piezas';

/** Construcciones, animales y objetos propios de cada país. Cada grupo es una malla, para descartar lo que no se ve. */
export interface Decorado {
  grupos: BufferGeometry[][];
  /** Ventanas, faroles y todo lo que brilla por sí mismo. */
  luces: BufferGeometry[];
}

export interface Obra {
  azar: () => number;
  /** Coloca una pieza sobre el terreno, a `lateral` metros del eje. `giro` se mide respecto de la pista. */
  terreno(g: BufferGeometry, s: number, lateral: number, giro?: number, hundir?: number): BufferGeometry;
  /** Coloca una pieza respecto de la superficie de la pista. */
  pista(g: BufferGeometry, s: number, lateral: number, alto?: number, giro?: number): BufferGeometry;
  /** Punto libre junto a la pista cerca de `s`, o falso si cae sobre otro tramo. */
  libre(s: number, minimo: number, maximo: number, salida: Vector3): boolean;
  muroIzq(s: number): number;
  muroDer(s: number): number;
}

const pieza = (g: BufferGeometry, color: number, x = 0, y = 0, z = 0) => colorear((g.index ? g.toNonIndexed() : g).translate(x, y, z), color);
const caja = (w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) => pieza(new BoxGeometry(w, h, d), color, x, y, z);

interface Casa {
  ancho: number;
  largo: number;
  alto?: number;
  muro: number;
  techo: number;
  zocalo?: number;
  puerta?: number;
  /** Cuánto sube el techo respecto del ancho. */
  pendiente?: number;
  alero?: number;
  ondas?: number;
}

function casa({ ancho, largo, alto = 2.7, muro, techo, zocalo = 0x6e6258, puerta = 0x2c5f73, pendiente = 0.27, alero = 0.45, ondas = 0.07 }: Casa, ventanas?: BufferGeometry[]): BufferGeometry {
  const p: BufferGeometry[] = [caja(ancho, alto, largo, muro, 0, alto / 2), caja(ancho + 0.1, 0.5, largo + 0.1, zocalo, 0, 0.25)];
  // Techo a dos aguas con tejas onduladas.
  const base = new PlaneGeometry(1, 1, ondas > 0 ? 20 : 1, 3);
  const q = base.getAttribute('position');
  for (const s of [1, -1]) {
    const g = base.clone();
    const a = g.getAttribute('position');
    for (let i = 0; i < a.count; i++) {
      const u = q.getX(i) + 0.5;
      const v = q.getY(i) + 0.5;
      a.setXYZ(i, s * (1 - v) * (ancho / 2 + alero), alto - 0.08 + v * ancho * pendiente + Math.abs(Math.sin(u * 20 * Math.PI)) * ondas, (u - 0.5) * (largo + 0.8) * -s);
    }
    g.computeVertexNormals();
    p.push(colorear(g.toNonIndexed(), techo));
  }
  for (const s of [-1, 1]) {
    const h = new BufferGeometry();
    h.setAttribute('position', new Float32BufferAttribute([(-s * ancho) / 2, alto, (s * largo) / 2, (s * ancho) / 2, alto, (s * largo) / 2, 0, alto + ancho * (pendiente - 0.02), (s * largo) / 2], 3));
    h.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
    h.computeVertexNormals();
    p.push(colorear(h, muro));
  }
  p.push(caja(0.12, 1.95, 0.95, puerta, ancho / 2 + 0.02, 0.98, largo * 0.12));
  // Una ventana por piso y cada 2,6 m, en las dos fachadas largas.
  const pisos = Math.max(1, Math.floor(alto / 2.6));
  for (let k = 0; k < pisos; k++) for (let z = -largo / 2 + 1.1; z < largo / 2 - 0.8; z += 2.6) for (const s of [1, -1]) {
    if (k === 0 && s > 0 && Math.abs(z - largo * 0.12) < 1) continue;
    const v = caja(0.1, 0.9, 0.75, ventanas ? 0xffc878 : 0x1a1512, s * (ancho / 2 + 0.02), 1.55 + k * 2.6, z);
    (ventanas ?? p).push(v);
  }
  return unir(p);
}

interface Pelaje {
  lana: number;
  cuello?: number;
  cuernos?: number;
  escala?: readonly [number, number, number];
}

/** Cuadrúpedo sencillo. El largo del cuello y los cuernos lo convierten en llama, oveja o antílope. */
function animal({ lana, cuello = 0.78, cuernos = 0, escala = [1, 1, 1] }: Pelaje): BufferGeometry {
  const p: BufferGeometry[] = [];
  const y = 1.06 + cuello;
  const z = 0.36 + cuello * 0.42;
  p.push(pieza(new SphereGeometry(0.34, 12, 9).scale(0.86, 0.92, 1.5), lana, 0, 0.98, 0));
  if (cuello > 0.1) p.push(pieza(new CylinderGeometry(0.11, 0.19, cuello, 9).rotateX(0.32), lana, 0, 1.06 + cuello / 2, 0.36 + cuello * 0.18));
  p.push(pieza(new SphereGeometry(0.13, 10, 8).scale(0.85, 0.85, 1.35), lana, 0, y, z), caja(0.1, 0.09, 0.1, 0x3a2c22, 0, y - 0.04, z + 0.17));
  for (const x of [-0.055, 0.055]) p.push(cuernos > 0 ? pieza(new ConeGeometry(0.02, cuernos, 5).rotateX(-0.35), 0x2b2320, x, y + cuernos / 2, z - 0.14) : pieza(new ConeGeometry(0.035, 0.2, 5), lana, x, y + 0.17, z - 0.08));
  for (const x of [-0.16, 0.16]) for (const k of [-0.34, 0.34]) p.push(pieza(new CylinderGeometry(0.065, 0.045, 0.72, 7), lana, x, 0.36, k));
  p.push(pieza(new SphereGeometry(0.1, 8, 6), lana, 0, 1.08, -0.55));
  return unir(p).scale(...escala);
}

/** Manadas junto a la pista: una malla por manada. */
function manadas(o: Obra, lugares: readonly number[], tipos: BufferGeometry[], cantidad: number): BufferGeometry[][] {
  const pos = new Vector3();
  return lugares.map((s) => {
    const l: BufferGeometry[] = [];
    for (let intento = 0; intento < 80 && l.length < cantidad; intento++) {
      if (!o.libre(s + o.azar() * 34, 3, 24, pos)) continue;
      const e = 0.8 + o.azar() * 0.25;
      l.push(tipos[Math.floor(o.azar() * tipos.length)].clone().scale(e, e, e).rotateY(o.azar() * 6.28).translate(pos.x, pos.y - 0.03, pos.z));
    }
    return l;
  }).filter((l) => l.length > 0);
}

/** Portal de madera roja sobre la pista. */
function portal(ancho: number): BufferGeometry {
  const rojo = 0xa8301c;
  const p: BufferGeometry[] = [];
  for (const s of [-1, 1]) p.push(pieza(new CylinderGeometry(0.3, 0.36, 7.4, 12), rojo, s * ancho, 3.4, 0), pieza(new CylinderGeometry(0.46, 0.5, 0.8, 12), 0x1b1b1e, s * ancho, 0.2, 0));
  p.push(caja(ancho * 2 + 0.8, 0.42, 0.42, rojo, 0, 5.6, 0), caja(0.5, 0.8, 0.3, rojo, 0, 6.2, 0));
  const viga = (g: BufferGeometry, y: number, color: number) => {
    const a = g.getAttribute('position');
    // Las puntas de la viga superior se curvan hacia arriba.
    for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) + 0.55 * (Math.abs(a.getX(i)) / (ancho + 1.6)) ** 3);
    g.computeVertexNormals();
    p.push(pieza(g, color, 0, y, 0));
  };
  viga(new BoxGeometry(ancho * 2 + 3.2, 0.5, 0.56, 16, 1, 1), 6.85, rojo);
  viga(new BoxGeometry(ancho * 2 + 3.6, 0.2, 0.8, 16, 1, 1), 7.2, 0x1b1b1e);
  return unir(p);
}

function molino(): BufferGeometry {
  const p: BufferGeometry[] = [];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const g = new CylinderGeometry(0.05, 0.07, 9, 5).rotateZ(x * 0.085).rotateX(-z * 0.085);
    p.push(pieza(g, 0x8d8478, x * 0.62, 4.5, z * 0.62));
  }
  for (const y of [2, 4, 6]) p.push(caja(2.1 - y * 0.2, 0.06, 0.06, 0x8d8478, 0, y, 0.8 - y * 0.08), caja(0.06, 0.06, 2.1 - y * 0.2, 0x8d8478, 0.8 - y * 0.08, y, 0));
  for (let i = 0; i < 14; i++) p.push(pieza(new BoxGeometry(0.3, 1.35, 0.03).rotateY(0.45).translate(0, 0.95, 0).rotateZ((i / 14) * Math.PI * 2), 0xb9b2a6, 0, 9.3, 0.5));
  p.push(pieza(new BoxGeometry(0.03, 0.8, 1.4), 0xa8432a, 0, 9.3, -1.5), pieza(new CylinderGeometry(0.04, 0.04, 2.6, 5).rotateX(Math.PI / 2), 0x8d8478, 0, 9.3, -0.5));
  return unir(p);
}

function faro(): BufferGeometry {
  const p: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) p.push(pieza(new CylinderGeometry(2.3 - i * 0.22, 2.52 - i * 0.22, 3.6, 18), i & 1 ? 0xb3402e : 0xeae4d6, 0, 1.8 + i * 3.6, 0));
  p.push(pieza(new CylinderGeometry(2, 2, 0.3, 18), 0x33383d, 0, 18.2, 0), pieza(new CylinderGeometry(1, 1, 1.9, 14), 0x9fc3cf, 0, 19.2, 0), pieza(new ConeGeometry(1.5, 1.3, 16), 0xb3402e, 0, 20.8, 0));
  return unir(p);
}

function barco(color: number): BufferGeometry {
  const casco = new BoxGeometry(2, 1.1, 7, 4, 1, 8);
  const a = casco.getAttribute('position');
  for (let i = 0; i < a.count; i++) {
    const z = a.getZ(i) / 3.5;
    a.setX(i, a.getX(i) * (1 - Math.max(0, z) ** 2 * 0.96) * (a.getY(i) < 0 ? 0.55 : 1));
  }
  casco.computeVertexNormals();
  const vela = (x: number, alto: number, z0: number, z1: number) => {
    const g = new BufferGeometry();
    const v = [[x, 1, z0], [x, 1, z1], [x, alto, z0]];
    g.setAttribute('position', new Float32BufferAttribute([...v, v[0], v[2], v[1]].flat(), 3));
    g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(12), 2));
    g.computeVertexNormals();
    return colorear(g, 0xf2efe6);
  };
  return unir([pieza(casco, color, 0, 0.35, 0), caja(1, 0.5, 2, 0xe9e2d2, 0, 1.05, -1), pieza(new CylinderGeometry(0.05, 0.07, 8.5, 6), 0xcfc7b6, 0, 4.8, 0.2), vela(0.08, 8.6, 0.1, -3), vela(0.08, 7.4, 0.35, 3.1)]);
}

/** Columnas hexagonales de basalto, agrupadas como un órgano. */
function basalto(azar: () => number): BufferGeometry {
  const p: BufferGeometry[] = [];
  for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) {
    const h = 1.2 + (3.4 - Math.hypot(i * 0.7, j)) * 1.35 + azar() * 1.3;
    if (h > 0.6) p.push(pieza(new CylinderGeometry(0.47, 0.49, h, 6), i + j & 1 ? 0x35363a : 0x2a2b2f, (i + (j & 1) * 0.5) * 0.84, h / 2 - 0.4, j * 0.73));
  }
  return unir(p);
}

export function decorar(id: IdPista, o: Obra): Decorado {
  const grupos: BufferGeometry[][] = [];
  const luces: BufferGeometry[] = [];
  const { azar } = o;
  type Lugar = readonly [s: number, lateral: number, ancho: number, largo: number, giro: number];
  const poblado = (lugares: readonly Lugar[], estilo: (i: number) => Omit<Casa, 'ancho' | 'largo'>, encendidas = false) => {
    const g: BufferGeometry[] = [];
    lugares.forEach(([s, l, ancho, largo, giro], i) => {
      const v: BufferGeometry[] = [];
      g.push(o.terreno(casa({ ancho, largo, ...estilo(i) }, encendidas ? v : undefined), s, l, Math.PI + giro, 0.35));
      for (const w of v) luces.push(o.terreno(w, s, l, Math.PI + giro, 0.35));
    });
    grupos.push(g);
  };

  if (id === 'peru') {
    const adobe = () => ({ muro: 0xa87a55, techo: 0x8c4327 });
    poblado([[60, 24, 5, 8, 0.1], [78, 27, 4.5, 6.5, -0.3], [44, 33, 4.5, 7, 1.4], [98, 25, 5, 9, 0.2], [66, 41, 4, 6, 0.8], [120, 30, 4.6, 7, -0.1], [-160, 26, 5, 8, 0.2], [-182, 30, 4.4, 6.4, -0.5]], adobe);
    poblado([[1010, 26, 4.6, 7, 0.3], [1032, 31, 4.2, 6, -0.4]], adobe);
    grupos.push(...manadas(o, [300, 640, 905, 1290, 1720, 2060, 2380], [0xe6dcc8, 0x8a5f3c, 0xf0e9da, 0x4a3427, 0xb98d5f].map((lana) => animal({ lana })), 5));
  } else if (id === 'brasil') {
    const colores = [0xd98f2b, 0x3f7f9c, 0xb8493a, 0xe3d9bf, 0x5a8f5c, 0xc9657a];
    const colonial = (i: number) => ({ muro: colores[i % 6], techo: 0x9a4a2c, alto: 3.1, puerta: 0xe9e2d0, zocalo: 0xd6cdb8, alero: 0.7 });
    poblado([[52, 22, 6, 9, 0.05], [70, 23, 5.4, 8, -0.05], [88, 22, 6, 10, 0.1], [107, 24, 5.4, 8, 0], [126, 23, 6, 9, -0.1], [62, 37, 5.6, 8, 0.4]], colonial);
    poblado([[1180, 21, 6, 9, 0.1], [1204, 23, 5.4, 8, -0.2], [1226, 21, 5.6, 8, 0.1]], colonial);
    grupos.push(...manadas(o, [420, 980, 1650, 2300], [0x7a5636, 0x8c6644].map((lana) => animal({ lana, cuello: 0.08, escala: [0.9, 0.62, 0.8] })), 5));
  } else if (id === 'italia') {
    const colores = [0xe0a878, 0xe8cf9c, 0xd98f7c, 0xf0e6d0, 0xd9b45f, 0xc98a6a];
    const pueblo = (i: number) => ({ muro: colores[i % 6], techo: 0xb0603c, alto: i % 3 === 0 ? 8 : 5.4, puerta: 0x3f6b5a, zocalo: 0xcabfa6, pendiente: 0.2 });
    poblado([[40, 22, 7, 8, 0.02], [51, 23, 7, 9, 0], [62, 22, 6.4, 8, 0.05], [73, 24, 7, 9, -0.05], [84, 22, 6.6, 8, 0], [96, 23, 7, 9, 0.03], [108, 22, 6.8, 8, 0], [46, 37, 7, 9, 0.1], [60, 39, 7, 8, -0.1], [76, 38, 6.6, 9, 0.05], [92, 39, 7, 8, 0], [68, 53, 8, 9, 0.1]], pueblo);
    poblado([[1240, 24, 7, 9, 0.1], [1262, 25, 6.6, 8, -0.1], [1284, 24, 7, 8, 0]], pueblo);
    grupos.push([o.terreno(faro(), 330, -19, 0, 0.6)]);
    const flota: BufferGeometry[] = [];
    for (let i = 0; i < 16; i++) flota.push(barco([0xe9e2d2, 0x2f5f8a, 0xb3402e][i % 3]).rotateY(azar() * 6.28).translate(-420 + azar() * 900, -0.1, 340 + azar() * 330));
    grupos.push(flota);
  } else if (id === 'islandia') {
    const turba = () => ({ muro: 0x3b3a3c, techo: 0x55692f, alto: 2.3, pendiente: 0.42, puerta: 0x9c2f24, zocalo: 0x2a2a2c, ondas: 0 });
    poblado([[58, 23, 5, 7, 0.1], [70, 24, 5, 7, 0.05], [82, 23, 5, 7, 0.1], [96, 26, 5.6, 9, -0.1], [900, 24, 5, 7, 0.2], [913, 25, 5, 7, 0.15]], turba, true);
    for (const s of [380, 760, 1180, 1560, 1940, 2360, 2700]) {
      const lado = azar() < 0.5 ? 1 : -1;
      const l = ((lado > 0 ? o.muroIzq(s) : o.muroDer(s)) + 6 + azar() * 6) * lado;
      grupos.push([o.terreno(basalto(azar), s, l, azar() * 3, 0.5), o.terreno(basalto(azar).scale(0.7, 0.62, 0.7), s + 7, l + lado * 3, azar() * 3, 0.5)]);
    }
    grupos.push(...manadas(o, [520, 1380, 2150], [0xd9d4c8, 0x3a3430, 0xb8b0a2].map((lana) => animal({ lana, cuello: 0.12, escala: [1, 0.72, 0.85] })), 6));
  } else if (id === 'japon') {
    const madera = (i: number) => ({ muro: i & 1 ? 0x4a3527 : 0xcfc4ae, techo: 0x2b3036, alto: i % 3 === 0 ? 5.4 : 2.9, pendiente: 0.34, alero: 1, puerta: 0x2a1e17, zocalo: 0x6d6a66, ondas: 0.05 });
    poblado([[48, 22, 6, 9, 0.05], [62, 23, 6, 8, 0], [76, 22, 6.4, 10, 0.04], [92, 23, 6, 8, -0.05], [108, 22, 6, 9, 0], [70, 37, 6, 8, 0.2]], madera, true);
    poblado([[1500, 22, 6, 9, 0.1], [1516, 23, 6, 8, 0], [2360, 22, 6, 8, 0.1], [2376, 23, 6, 9, 0]], madera, true);
    for (const s of [330, 1120, 1980]) grupos.push([o.pista(portal(Math.max(o.muroIzq(s), o.muroDer(s)) + 1.2), s, 0)]);
    // Linternas de piedra a los lados de cada portal.
    for (const s of [330, 1120, 1980]) for (const d of [-9, 9]) for (const lado of [1, -1]) {
      const l = ((lado > 0 ? o.muroIzq(s + d) : o.muroDer(s + d)) + 1.3) * lado;
      grupos[grupos.length - 1].push(o.pista(unir([caja(0.7, 0.3, 0.7, 0x77787c, 0, 0.1), pieza(new CylinderGeometry(0.13, 0.17, 1.1, 8), 0x77787c, 0, 0.8), caja(0.6, 0.12, 0.6, 0x77787c, 0, 1.4), pieza(new ConeGeometry(0.58, 0.36, 4).rotateY(Math.PI / 4), 0x66676b, 0, 2.05)]), s + d, l));
      luces.push(o.pista(caja(0.34, 0.4, 0.34, 0xffb45e, 0, 1.66), s + d, l));
    }
  } else {
    const refugio = (i: number) => ({ muro: i & 1 ? 0xc98a5a : 0xe2c39a, techo: 0x8d8a80, alto: 2.8, pendiente: 0.14, alero: 0.9, puerta: 0x3f6b73, zocalo: 0xa8704a, ondas: 0.04 });
    poblado([[56, 24, 6, 11, 0.05], [76, 26, 5, 8, -0.1], [94, 24, 6, 9, 0.1], [1640, 24, 5.6, 9, 0.2]], refugio);
    grupos.push([o.terreno(molino(), 112, 27, 0.3, 0.2)], [o.terreno(molino(), 1662, 28, 1, 0.2)]);
    grupos.push(...manadas(o, [430, 900, 1420, 2050, 2600], [0xa98f74, 0xb99c7e].map((lana) => animal({ lana, cuello: 0.42, cuernos: 0.85, escala: [1.05, 1.1, 1.15] })), 5));
  }
  return { grupos, luces };
}

/** Postes y globos de luz. El resplandor es una nube de puntos: un solo draw call para toda la pista. */
export function crearFaroles(farolas: readonly Farola[], color: number, japones: boolean): { postes: BufferGeometry[]; globos: BufferGeometry[]; brillo: Points | undefined } {
  const postes: BufferGeometry[] = [];
  const globos: BufferGeometry[] = [];
  const p: number[] = [];
  for (const f of farolas) {
    p.push(f.x, f.y, f.z);
    if (f.techo) {
      globos.push(caja(0.9, 0.07, 0.3, color, f.x, f.y + 0.05, f.z));
      continue;
    }
    postes.push(pieza(new CylinderGeometry(0.05, 0.08, 4.9, 6), japones ? 0x3a2a20 : 0x4a5056, f.x, f.y - 2.1, f.z), caja(0.55, 0.06, 0.55, 0x24282c, f.x, f.y + 0.36, f.z));
    globos.push(japones ? pieza(new SphereGeometry(0.29, 8, 6).scale(1, 1.15, 1), color, f.x, f.y, f.z) : caja(0.34, 0.5, 0.34, color, f.x, f.y, f.z));
  }
  if (p.length === 0) return { postes, globos, brillo: undefined };
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  const brillo = new Points(g, new PointsMaterial({ map: texturaMancha(), color, size: 4.6, transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false }));
  brillo.renderOrder = 4;
  return { postes, globos, brillo };
}

/** Mar con oleaje fino: refleja el cielo por ángulo y lleva el camino de sol. */
export function crearMar(sol: readonly [number, number, number], tiempo: { value: number }): Mesh {
  const g = new PlaneGeometry(5200, 2600, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 1520);
  const m = new Mesh(
    g,
    new ShaderMaterial({
      uniforms: { uTiempo: tiempo, uSol: { value: new Vector3(...sol).normalize() } },
      vertexShader: 'varying vec3 vM; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vM = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vM; uniform float uTiempo; uniform vec3 uSol;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        vec3 nd(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f), du = 6.*f*(1.-f); float a = h(i), b = h(i+vec2(1,0)), c = h(i+vec2(0,1)), d = h(i+vec2(1,1)); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
        void main(){ vec3 v = normalize(vM - cameraPosition); float t = length(vM - cameraPosition); float k = 1. / (1. + t * .006);
          vec2 p = vM.xz; vec2 o = nd(p * .06 + uTiempo * vec2(.22, .31)).yz * .10 + nd(p * .23 - uTiempo * vec2(.5, .22)).yz * .09 + nd(p * .8 + uTiempo * vec2(.7, -.9)).yz * .06 * k;
          vec3 n = normalize(vec3(-o.x * (.35 + .65 * k), 1., -o.y * (.35 + .65 * k)));
          vec3 r = reflect(v, n); r.y = abs(r.y); float f = .03 + .97 * pow(1. - max(0., dot(-v, n)), 5.); f = min(f, .82);
          vec3 cielo = mix(vec3(.62, .76, .90), vec3(.13, .31, .62), pow(r.y, .6)); cielo = mix(cielo, vec3(1., .84, .62), pow(1. - r.y, 8.) * .5 * max(0., dot(normalize(vec3(r.x, 0., r.z)), normalize(vec3(uSol.x, 0., uSol.z)))));
          float orilla = smoothstep(330., 268., vM.z); vec3 agua = mix(vec3(.010, .115, .17), vec3(.035, .34, .34), orilla * .85);
          vec3 c = mix(agua, cielo, f) + vec3(1., .82, .56) * pow(max(0., dot(r, uSol)), 220.) * 1.7;
          float esp = smoothstep(.70, .82, nd(p * .09 + uTiempo * .06).x * .55 + nd(p * .5 - uTiempo * .1).x * .45) * k * .3; c = mix(c, vec3(.92, .95, .95), esp);
          c = mix(c, vec3(.74, .82, .88), smoothstep(700., 2600., t) * .75); gl_FragColor = vec4(pow(c, vec3(.4545)), 1.); }`,
    }),
  );
  m.frustumCulled = false;
  return m;
}

/** Aro de advertencia de la zona de recarga de noche: marca la entrada del carril. */
export function balizas(o: Obra, desde: number): BufferGeometry[] {
  return [0, 8, 16, 24].map((d) => o.pista(new TorusGeometry(0.16, 0.05, 6, 12).toNonIndexed(), desde + 34 + d, -(o.muroDer(desde + 34 + d) - 0.1), 1.05)).map((g) => colorear(g, 0x4d9be8));
}

export const atributoEspecie = (n: number, azar: () => number, proporcion: number) => new BufferAttribute(Float32Array.from({ length: n }, () => (azar() < proporcion ? 0 : 1)), 1);
