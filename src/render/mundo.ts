import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { ANCHO_PIANO, type Pista, SEPARADOR } from '../circuito/pista';
import { crearFarolas } from '../circuito/farolas';
import type { IdPista } from '../datos/ambientes';
import { crearAleatorio } from '../nucleo/aleatorio';
import { CAPA_SOMBRA } from './capas';
import { atributoEspecie, balizas, crearFaroles, crearMar, decorar, type Obra } from './decorado';
import { colorear, unir } from './geometria';
import { conFaros, conLuzHorneada, materialTerreno } from './materiales';
import { alturaTerreno, luzEn, type RecursosMundo } from './recursos';

const METROS_ASFALTO = 23;
export const VEGETACION_MAXIMA = 3;
const ICHU_BASE = 2400;
export const OBJETOS_MAXIMO = 300;

type Punto = readonly [lateral: number, alto: number, u: number];

/** Extruye un perfil transversal entre dos muestras. El perfil puede cambiar a lo largo de la pista. */
function cinta(pista: Pista, desde: number, hasta: number, paso: number, perfil: (i: number) => readonly Punto[], metros: number): BufferGeometry {
  const m = perfil(desde).length;
  const filas = Math.ceil((hasta - desde) / paso) + 1;
  const pos = new Float32Array(filas * m * 3);
  const uv = new Float32Array(filas * m * 2);
  const ind: number[] = [];
  const repeticiones = Math.round(pista.longitud / metros);
  for (let f = 0; f < filas; f++) {
    const j = Math.min(hasta, desde + f * paso);
    const i = j % pista.n;
    const puntos = perfil(i);
    for (let k = 0; k < m; k++) {
      const [lateral, alto, u] = puntos[k];
      const o = f * m + k;
      pos[o * 3] = pista.x[i] + pista.tz[i] * lateral;
      pos[o * 3 + 1] = pista.y[i] + pista.peralte[i] * lateral + alto;
      pos[o * 3 + 2] = pista.z[i] - pista.tx[i] * lateral;
      uv[o * 2] = u;
      uv[o * 2 + 1] = (j / pista.n) * repeticiones;
      if (f > 0 && k > 0) ind.push(o - m - 1, o - 1, o - m, o - m, o - 1, o);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(ind);
  g.computeVertexNormals();
  return g;
}

function rotulos(pista: Pista, telas: readonly string[]): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  // Franja superior: pórtico. Abajo: flechas de curva, distancias y banderola.
  g.fillStyle = '#12161b';
  g.fillRect(0, 0, 1024, 192);
  g.fillStyle = '#e9532a';
  g.fillRect(0, 160, 1024, 32);
  g.fillStyle = '#f4efe6';
  g.textBaseline = 'middle';
  g.font = '900 104px "Arial Narrow", Arial, sans-serif';
  g.fillText('CURVA BRAVA', 34, 84);
  g.font = '700 40px Arial, sans-serif';
  g.fillText(pista.datos.pais.toUpperCase(), 770, 58);
  g.fillText(`${pista.datos.altitud.toLocaleString('es-PE').replace(',', ' ')} m`, 770, 108);
  g.fillStyle = '#f2c21a';
  g.fillRect(0, 192, 256, 256);
  g.fillStyle = '#111';
  g.beginPath();
  for (const [x, y] of [[70, 222], [140, 222], [206, 320], [140, 418], [70, 418], [136, 320]]) g.lineTo(x, y);
  g.fill();
  for (const [i, t] of ['150', '100', '50'].entries()) {
    g.fillStyle = '#f4efe6';
    g.fillRect(256 + i * 128, 192, 128, 128);
    g.fillStyle = '#b3121d';
    g.font = '900 68px Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText(t, 320 + i * 128, 260);
    g.textAlign = 'left';
  }
  // Recarga: señal con flecha al carril y letrero del techo.
  g.fillStyle = '#1659a5';
  g.fillRect(256, 320, 384, 128);
  g.fillStyle = '#e9532a';
  g.fillRect(0, 448, 640, 64);
  g.fillStyle = '#f4efe6';
  g.font = '900 58px "Arial Narrow", Arial, sans-serif';
  g.fillText('RECARGA', 272, 386);
  g.beginPath();
  for (const [x, y] of [[548, 374], [584, 374], [584, 350], [626, 384], [584, 418], [584, 394], [548, 394]]) g.lineTo(x, y);
  g.fill();
  g.font = '900 52px "Arial Narrow", Arial, sans-serif';
  g.fillText('RECARGA    RECARGA', 40, 482);
  // Tejido de rombos escalonados, de diseño propio.
  for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
    const d = Math.abs((x % 8) - 3.5) + Math.abs((y % 8) - 3.5);
    g.fillStyle = telas[Math.floor(d) % 6];
    g.fillRect(640 + x * 12, 192 + y * 16, 12, 16);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Recorta una zona del atlas de rótulos para un plano. */
function plano(w: number, h: number, [x, y, a, b]: readonly [number, number, number, number]): BufferGeometry {
  const g = new PlaneGeometry(w, h);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < 4; i++) uv.setXY(i, (x + uv.getX(i) * a) / 1024, 1 - (y + (1 - uv.getY(i)) * b) / 512);
  return g;
}

/** Árboles por pista: cantidad, proporción de la primera especie, y alto mínimo, alto máximo y distancia al muro de cada una. */
const ARBOLES: Partial<Record<IdPista, { n: number; mezcla: number; altos: readonly [readonly [number, number], readonly [number, number]]; cerca: readonly [number, number]; lejos: number }>> = {
  brasil: { n: 1000, mezcla: 0.6, altos: [[13, 23], [8, 14]], cerca: [5, 2.5], lejos: 130 },
  italia: { n: 420, mezcla: 0.55, altos: [[7, 12], [7, 11]], cerca: [2.5, 5], lejos: 120 },
  islandia: { n: 620, mezcla: 0.16, altos: [[2, 3.6], [1.1, 1.9]], cerca: [2.5, 0.8], lejos: 60 },
  japon: { n: 950, mezcla: 0.7, altos: [[11, 20], [6, 9.5]], cerca: [5, 2.6], lejos: 125 },
  namibia: { n: 170, mezcla: 0.55, altos: [[5, 8], [4, 7]], cerca: [4, 4], lejos: 100 },
};
/** Rocas por zona: abundan en la puna y en la lava. */
const ROCAS: Record<IdPista, number> = { peru: 60, brasil: 14, italia: 26, islandia: 60, japon: 16, namibia: 34 };
/** Matas bajas respecto de Perú. */
const MATAS: Record<IdPista, number> = { peru: 1, brasil: 1.25, italia: 0.8, islandia: 0.7, japon: 1, namibia: 0.45 };
/** Paleta de las banderolas. */
const TELAS: Record<IdPista, readonly string[]> = {
  peru: ['#b3121d', '#e9a02c', '#1c7a5e', '#5b2a6e', '#e9532a', '#f4efe6'],
  brasil: ['#0f7a4a', '#f0c22e', '#1a4f9c', '#f4efe6', '#2fa36b', '#e9532a'],
  italia: ['#e8dcc0', '#c4563a', '#2f6f8f', '#e3b04b', '#5d7f4a', '#f4efe6'],
  islandia: ['#16304a', '#d9e4ea', '#b3302a', '#4d7f94', '#e9a02c', '#0f1c2a'],
  japon: ['#a8301c', '#f4efe6', '#1f2f4f', '#d98a9c', '#101317', '#e9a02c'],
  namibia: ['#d9772e', '#2f4f7f', '#f0d9a8', '#8c2f1c', '#4f7a4a', '#101317'],
};

/** Paisaje de una pista. Todo es geometría o textura propia. */
export class Mundo {
  readonly grupo = new Group();
  /** Uniformes de la línea de trazada: velocidad del auto y visibilidad. */
  readonly tiempo = { value: 0 };
  readonly trazada = { uVelocidad: { value: 0 }, uAuto: { value: new Vector3() } };
  readonly lineaTrazada: Mesh;
  private readonly matas: { malla: InstancedMesh; total: number }[] = [];
  private readonly extras: Mesh[] = [];

  constructor(
    private readonly pista: Pista,
    private readonly r: RecursosMundo,
    /** Velocidad ideal por muestra, en m/s. */
    ideal: Float64Array,
  ) {
    this.crearPista();
    this.crearTerreno();
    this.crearMatas();
    this.crearArboles();
    this.crearRocas();
    if (r.id === 'italia') this.grupo.add(crearMar(r.ambiente.sol, this.tiempo));
    this.crearConstrucciones();
    this.crearExtras();
    this.lineaTrazada = this.crearLinea(ideal);
    this.grupo.traverse((o) => {
      o.updateMatrixWorld();
      if (!this.extras.includes(o as Mesh)) o.matrixAutoUpdate = false;
    });
  }

  private crearPista(): void {
    const { pista: p, r } = this;
    const m = p.medio;
    const { mojado } = r.ambiente;
    const asfalto = conLuzHorneada(new MeshStandardMaterial({ map: r.asfalto, normalMap: r.asfaltoN, normalScale: new Vector2(0.9, 0.9), color: r.ambiente.asfalto, roughness: 0.82, envMapIntensity: 0.55 + 0.45 * mojado }), r, mojado);
    const berma = conLuzHorneada(new MeshStandardMaterial({ map: r.berma, normalMap: r.bermaN, normalScale: new Vector2(1.2, 1.2), roughness: 1, envMapIntensity: 0.5 }), r);
    const piedra = conLuzHorneada(new MeshStandardMaterial({ map: r.muro, normalMap: r.muroN, normalScale: new Vector2(1.5, 1.5), roughness: 0.95, envMapIntensity: 0.5 }), r);
    const piano = conLuzHorneada(new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, envMapIntensity: 0.6 }), r);
    const sectores = 12;
    for (let q = 0; q < sectores; q++) {
      const a = Math.floor((q / sectores) * p.n);
      const b = Math.floor(((q + 1) / sectores) * p.n);
      const poner = (l: BufferGeometry[], mat: MeshStandardMaterial): Mesh | undefined => {
        if (l.length === 0) return undefined;
        const malla = new Mesh(unir(l), mat);
        malla.receiveShadow = true;
        this.grupo.add(malla);
        return malla;
      };
      // Los dos lados van en una sola malla por sector y material: la mitad de draw calls.
      const bermas: BufferGeometry[] = [];
      const muretes: BufferGeometry[] = [];
      const bordes: BufferGeometry[] = [];
      const carril: BufferGeometry[] = [];
      poner([cinta(p, a, b, 1, () => [[-m, -0.03, 0], [-m * 0.96, 0, 0.02], [-m / 2, 0.012, 0.25], [0, 0.02, 0.5], [m / 2, 0.012, 0.75], [m * 0.96, 0, 0.98], [m, -0.03, 1]], METROS_ASFALTO)], asfalto);
      for (const s of [1, -1]) {
        const muros = s > 0 ? p.muroIzq : p.muroDer;
        const pianos = s > 0 ? p.pianoIzq : p.pianoDer;
        const orden = (l: Punto[]) => (s > 0 ? l : l.reverse());
        bermas.push(cinta(p, a, b, 2, (i) => orden([[s * (m - 0.02), -0.045, m / 6], [s * (m + 1.3), -0.075, (m + 1.3) / 6], [s * (muros[i] + 0.1), -0.05, (muros[i] + 0.1) / 6]]), 6));
        bermas.push(cinta(p, a, b, 4, (i) => orden([[s * (muros[i] + 0.4), -0.2, 1.1], [s * (muros[i] + 3), -0.75, 1.6], [s * (muros[i] + 7), -1.6, 2.3]]), 6));
        // Muro de piedra seca con remate irregular.
        const alto = (i: number) => 0.86 + Math.sin(i * 1.3) * 0.05 + Math.sin(i * 0.37) * 0.07;
        const g = cinta(p, a, b, 3, (i) => orden([[s * muros[i], -0.25, 0], [s * (muros[i] + 0.05), alto(i), 0.9], [s * (muros[i] + 0.4), alto(i) + 0.02, 1.2], [s * (muros[i] + 0.5), -0.6, 2.1]]), 4).toNonIndexed();
        // Las UV del muro van a lo largo de x en la textura.
        const uv = g.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
        g.computeVertexNormals();
        muretes.push(g);
        // Pianos: solo donde hay curva.
        for (let i = a; i < b; ) {
          if (pianos[i] < 0.35) {
            i++;
            continue;
          }
          let f = i;
          while (f < b && pianos[f % p.n] >= 0.35) f++;
          const g = cinta(p, i, f, 1, () => orden([[s * (m - 0.05), -0.02, 0], [s * (m + 0.25), 0.03, 0.3], [s * (m + ANCHO_PIANO - 0.1), 0.035, 0.9], [s * (m + ANCHO_PIANO), -0.06, 1]]), 6).toNonIndexed();
          const n = g.getAttribute('position').count;
          const col = new Float32Array(n * 3);
          const tonos = [new Color(0xa81c16), new Color(0xd9d5ca)];
          for (let k = 0; k < n; k++) tonos[(Math.floor(k / 18) + i) & 1].toArray(col, k * 3);
          g.setAttribute('color', new BufferAttribute(col, 3));
          bordes.push(g);
          i = f + 1;
        }
      }
      for (let i = a; i < b; ) {
        if (p.carril[i] < 0.03) {
          i++;
          continue;
        }
        let f = i;
        while (f < b && p.carril[f] >= 0.03) f++;
        this.pavimentarCarril(i, f, carril, bordes);
        i = f + 1;
      }
      poner(carril, asfalto);
      poner(bermas, berma);
      poner(bordes, piano);
      const muro = poner(muretes, piedra)!;
      muro.castShadow = true;
      muro.layers.enable(CAPA_SOMBRA);
    }
  }

  /** Carril de recarga: asfalto que se abre a la derecha, líneas y puestos pintados. */
  private pavimentarCarril(a: number, b: number, asfalto: BufferGeometry[], pintura: BufferGeometry[]): void {
    const { pista: p } = this;
    const m = p.medio;
    const fondo = (i: number) => m + (SEPARADOR + p.datos.recarga.ancho) * p.carril[i % p.n];
    // La zona u de 0,56 a 0,92 de la textura no tiene líneas pintadas.
    asfalto.push(cinta(p, a, b, 2, (i) => [[-fondo(i), -0.03, 0.56], [-(m + fondo(i)) / 2, 0, 0.74], [-m + 0.04, -0.012, 0.92]], METROS_ASFALTO));
    const blanco = (g: BufferGeometry) => pintura.push(colorear(g.toNonIndexed(), 0xd9d5ca));
    const franja = (desde: number, hasta: number, l: (i: number) => number, ancho: number) => {
      if (hasta > desde) blanco(cinta(p, desde, hasta, 2, (i) => [[-l(i) - ancho / 2, 0.022, 0], [-l(i) + ancho / 2, 0.022, 1]], 8));
    };
    franja(a, b, (i) => fondo(i) - 0.15, 0.14);
    // El separador se pinta solo donde el carril ya tiene su ancho completo.
    let i = a;
    while (i < b && p.carril[i] < 0.97) i++;
    let f = i;
    while (f < b && p.carril[f] >= 0.97) f++;
    franja(i, f, () => m + SEPARADOR * 0.5, 0.5);
    const { desde, hasta, ancho } = p.datos.recarga;
    const interior = m + SEPARADOR + ancho - 2.7;
    for (let s = desde + 57.5; s < hasta - 61; s += 9) {
      const k = Math.round(s / p.ds);
      if (k < a || k >= b) continue;
      const l = -(m + SEPARADOR + ancho - 0.2 + interior) / 2;
      const g = new PlaneGeometry(2.5, 0.12).rotateX(-Math.PI / 2).rotateY(Math.atan2(p.tx[k], p.tz[k]));
      blanco(g.translate(p.x[k] + p.tz[k] * l, p.altura(k * p.ds, l) + 0.024, p.z[k] - p.tx[k] * l));
    }
    franja(Math.max(a, Math.round((desde + 57.5) / p.ds)), Math.min(b, Math.round((hasta - 61) / p.ds)), () => interior, 0.12);
  }

  private crearTerreno(): void {
    const { r, pista } = this;
    const { muestras: n, lado, cx, cz, alturas } = r.alturas;
    const mat = new MeshBasicMaterial({ map: r.terreno, toneMapped: false });
    materialTerreno(mat, r.detalle);
    const celda = lado / (n - 1);
    const bloques = 8;
    const k = (n - 1) / bloques;
    for (let bj = 0; bj < bloques; bj++) for (let bi = 0; bi < bloques; bi++) {
      const x0 = cx - lado / 2 + bi * k * celda;
      const z0 = cz - lado / 2 + bj * k * celda;
      let d = Infinity;
      for (let i = 0; i < pista.n; i += 6) d = Math.min(d, Math.hypot(Math.max(x0 - pista.x[i], 0, pista.x[i] - x0 - k * celda), Math.max(z0 - pista.z[i], 0, pista.z[i] - z0 - k * celda)));
      const paso = d < 25 ? 1 : d < 110 ? 2 : 4;
      const f = k / paso + 1;
      const pos: number[] = [];
      const uv: number[] = [];
      const nor: number[] = [];
      const ind: number[] = [];
      const h = (i: number, j: number) => alturas[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
      // Una falda alrededor tapa las grietas entre bloques de distinto detalle.
      for (let j = -1; j <= f; j++) for (let i = -1; i <= f; i++) {
        const a = Math.min(f - 1, Math.max(0, i)) * paso + bi * k;
        const b = Math.min(f - 1, Math.max(0, j)) * paso + bj * k;
        const borde = i < 0 || j < 0 || i === f || j === f;
        pos.push(cx - lado / 2 + a * celda, h(a, b) - (borde ? 5 : 0), cz - lado / 2 + b * celda);
        uv.push(a / (n - 1), 1 - b / (n - 1));
        const dx = (h(a - 1, b) - h(a + 1, b)) / (2 * celda);
        const dz = (h(a, b - 1) - h(a, b + 1)) / (2 * celda);
        const l = 1 / Math.hypot(dx, 1, dz);
        nor.push(dx * l, l, dz * l);
        if (i >= 0 && j >= 0) {
          const w = f + 2;
          const o = (j + 1) * w + i + 1;
          ind.push(o - w - 1, o - 1, o - w, o - w, o - 1, o);
        }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
      g.setIndex(ind);
      this.grupo.add(new Mesh(g, mat));
    }
    // Anillo lejano: une el terreno con el horizonte del panorama.
    const anillo = new BufferGeometry();
    const p: number[] = [];
    const c: number[] = [];
    const ind: number[] = [];
    const lados = 72;
    const bruma = new Color(r.ambiente.horizonte);
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= lados; i++) {
      const a = (i / lados) * Math.PI * 2;
      const cua = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      const R = j === 0 ? (lado / 2 - 6) * cua : (lado / 2) * cua + j * j * 55;
      const x = cx + Math.cos(a) * R;
      const z = cz + Math.sin(a) * R;
      const h = alturaTerreno(r.alturas, x, z);
      p.push(x, j === 0 ? h - 3 : h - j * j * 9, z);
      const l = 0.35 + 0.3 * Math.sin(a * 5 + j) ** 2;
      c.push(bruma.r * l * 2, bruma.g * l * 2, bruma.b * l * 2);
      if (j > 0 && i > 0) {
        const o = j * (lados + 1) + i;
        ind.push(o - lados - 2, o - lados - 1, o - 1, o - lados - 1, o, o - 1);
      }
    }
    anillo.setAttribute('position', new Float32BufferAttribute(p, 3));
    anillo.setAttribute('color', new Float32BufferAttribute(c, 3));
    anillo.setIndex(ind);
    this.grupo.add(new Mesh(anillo, new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide })));
  }

  /** Punto al azar fuera de los muros, a una distancia dada del borde, sin caer sobre otro tramo. */
  private sembrar(azar: () => number, desde: number, minimo: number, maximo: number, salida: Vector3, holgura = 0): boolean {
    const p = this.pista;
    const s = desde * p.longitud;
    const izq = azar() < 0.5;
    const l = (p.valor(izq ? p.muroIzq : p.muroDer, s) + minimo + azar() ** 1.8 * (maximo - minimo)) * (izq ? 1 : -1);
    salida.x = p.valor(p.x, s) + p.valor(p.tz, s) * l;
    salida.z = p.valor(p.z, s) - p.valor(p.tx, s) * l;
    for (let i = 0; i < p.n; i += 4) if ((p.x[i] - salida.x) ** 2 + (p.z[i] - salida.z) ** 2 < (p.medio + 6.5 + holgura) ** 2) return false;
    salida.y = alturaTerreno(this.r.alturas, salida.x, salida.z);
    // Nada crece bajo el nivel del mar.
    return this.r.id !== 'italia' || salida.y > 2.5;
  }

  /** Color de una tarjeta según la luz precalculada de donde crece: cielo, sol o luna, y farolas. */
  private luzPlanta(pos: Vector3, azar: () => number, color: Color): Color {
    const { ambiente: a } = this.r;
    const k = 0.8 + azar() * 0.3;
    const sol = luzEn(this.r, pos.x, pos.z, 0);
    const matiz = 0.96 + azar() * 0.08;
    if (a.noche > 0) {
      const farol = new Color(a.farol);
      const f = luzEn(this.r, pos.x, pos.z, 2) * 0.7;
      const l = (0.24 + 0.2 * sol) * k;
      return color.setRGB(l * 0.72 + farol.r * f, l * 0.95 * matiz + farol.g * f, l * 1.25 + farol.b * f);
    }
    const l = a.lluvia ? 1.02 * k : 0.34 + 0.72 * sol * k;
    const c = new Color(a.colorSol);
    return color.setRGB(l * (0.5 + 0.5 * c.r), l * matiz * (0.5 + 0.5 * c.g), l * 0.96 * (0.5 + 0.5 * c.b));
  }

  private crearArboles(): void {
    const datos = ARBOLES[this.r.id];
    if (!datos || !this.r.plantas) return;
    const azar = crearAleatorio(77);
    const planos = [0, 1].map((i) => new PlaneGeometry(0.5, 1).translate(0, 0.49, 0).rotateY((i * Math.PI) / 2));
    const mat = conFaros(new MeshBasicMaterial({ map: this.r.plantas, alphaTest: 0.4, side: DoubleSide, toneMapped: false }), true);
    const sectores = 6;
    const n = Math.ceil(datos.n / sectores);
    const M = new Matrix4();
    const pos = new Vector3();
    const giro = new Quaternion();
    const eje = new Vector3(0, 1, 0);
    const esc = new Vector3();
    const color = new Color();
    const base = unir(planos);
    for (let q = 0; q < sectores; q++) {
      const g = base.clone();
      const especie = atributoEspecie(n, azar, datos.mezcla);
      g.setAttribute('especie', new InstancedBufferAttribute(especie.array, 1));
      const malla = new InstancedMesh(g, mat, n);
      for (let i = 0; i < n; ) {
        const e = especie.getX(i);
        const [bajo, alto] = datos.altos[e];
        if (!this.sembrar(azar, (q + azar()) / sectores, datos.cerca[e], datos.lejos, pos, 3)) continue;
        const h = bajo + azar() * (alto - bajo);
        pos.y -= h * 0.012;
        malla.setMatrixAt(i, M.compose(pos, giro.setFromAxisAngle(eje, azar() * 6.28), esc.set(h * (0.9 + azar() * 0.25), h, h)));
        malla.setColorAt(i++, this.luzPlanta(pos, azar, color));
      }
      malla.computeBoundingSphere();
      this.grupo.add(malla);
    }
  }

  private crearMatas(): void {
    const azar = crearAleatorio(12);
    const cruz: BufferGeometry[] = [];
    for (let i = 0; i < 2; i++) cruz.push(new PlaneGeometry(1.25, 1).translate(0, 0.46, 0).rotateY((i * Math.PI) / 2));
    const g = unir(cruz);
    const mat = conFaros(new MeshBasicMaterial({ map: this.r.mata, alphaTest: 0.42, side: DoubleSide, toneMapped: false }), false);
    const proporcion = MATAS[this.r.id];
    const sectores = 8;
    const total = Math.ceil((ICHU_BASE * proporcion * VEGETACION_MAXIMA) / sectores);
    const M = new Matrix4();
    const pos = new Vector3();
    const giro = new Quaternion();
    const esc = new Vector3();
    const eje = new Vector3(0, 1, 0);
    const color = new Color();
    for (let q = 0; q < sectores; q++) {
      const malla = new InstancedMesh(g, mat, total);
      for (let i = 0; i < total; ) {
        if (!this.sembrar(azar, (q + azar()) / sectores, 0.9, 58, pos)) continue;
        const e = 0.55 + azar() * 0.95;
        pos.y -= 0.06;
        malla.setMatrixAt(i, M.compose(pos, giro.setFromAxisAngle(eje, azar() * 6.28), esc.set(e, e * (0.8 + azar() * 0.4), e)));
        // La mata toma la luz precalculada de donde crece.
        malla.setColorAt(i++, this.luzPlanta(pos, azar, color));
      }
      malla.computeBoundingSphere();
      this.matas.push({ malla, total });
      this.grupo.add(malla);
    }
    this.vegetacion(1);
  }

  private crearRocas(): void {
    const azar = crearAleatorio(44);
    const mat = conLuzHorneada(new MeshStandardMaterial({ map: this.r.berma, normalMap: this.r.bermaN, color: 0xb9aea2, roughness: 0.95, envMapIntensity: 0.5 }), this.r);
    const M = new Matrix4();
    const pos = new Vector3();
    const giro = new Quaternion();
    const esc = new Vector3();
    const formas: BufferGeometry[] = [];
    // Tres formas detalladas y tres simples: las piedras chicas no necesitan más de veinte caras.
    for (let v = 0; v < 6; v++) {
      const g = new IcosahedronGeometry(1, v < 3 ? 1 : 0);
      const a = g.getAttribute('position');
      const uv = g.getAttribute('uv');
      const cortes = Array.from({ length: 9 }, () => new Vector3(azar() - 0.5, azar() - 0.4, azar() - 0.5).normalize());
      const w = new Vector3();
      for (let i = 0; i < a.count; i++) {
        w.fromBufferAttribute(a, i);
        // Cortes planos: dan caras de fractura en lugar de una esfera abollada.
        for (const c of cortes) {
          const d = w.dot(c);
          if (d > 0.68) w.addScaledVector(c, 0.68 - d);
        }
        a.setXYZ(i, w.x, w.y * 0.78, w.z);
        uv.setXY(i, w.x * 0.4 + w.y * 0.2, w.z * 0.4 + w.y * 0.35);
      }
      g.computeVertexNormals();
      formas.push(g);
    }
    // Geometría fija por zona: se descarta lo que no se ve y las tres formas comparten draw call.
    // Con pocas rocas conviene agruparlas en menos mallas.
    const zonas = ROCAS[this.r.id] > 40 ? 9 : 4;
    for (let q = 0; q < zonas; q++) {
      const rocas: BufferGeometry[] = [];
      while (rocas.length < (ROCAS[this.r.id] * 10) / zonas) {
        if (!this.sembrar(azar, (q + azar()) / zonas, 1.5, 85, pos)) continue;
        const e = 0.22 + azar() ** 3.2 * 2.9;
        pos.y += e * 0.12;
        giro.setFromAxisAngle(new Vector3(azar() - 0.5, azar() + 0.4, azar() - 0.5).normalize(), azar() * 6.28);
        rocas.push(formas[(rocas.length % 3) + (e < 0.75 ? 3 : 0)].clone().applyMatrix4(M.compose(pos, giro, esc.set(e * (0.8 + azar() * 0.7), e * (0.7 + azar() * 0.4), e))));
      }
      this.grupo.add(new Mesh(unir(rocas), mat));
    }
  }

  private crearConstrucciones(): void {
    const { pista: p, r } = this;
    const azar = crearAleatorio(5);
    const colorido = conLuzHorneada(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.55 }), r);
    const metal = conLuzHorneada(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.65 }), r);
    const atlas = rotulos(p, TELAS[r.id]);
    const cartel = conLuzHorneada(new MeshStandardMaterial({ map: atlas, roughness: 0.65, side: DoubleSide, envMapIntensity: 0.6 }), r);
    const ubicar = (g: BufferGeometry, s: number, lateral: number, alto: number, giro = 0): BufferGeometry => {
      const x = p.valor(p.x, s) + p.valor(p.tz, s) * lateral;
      const z = p.valor(p.z, s) - p.valor(p.tx, s) * lateral;
      return g.rotateY(Math.atan2(p.valor(p.tx, s), p.valor(p.tz, s)) + giro).translate(x, p.altura(s, lateral) + alto, z);
    };
    const poner = (l: BufferGeometry[], m: MeshStandardMaterial, sombra = false) => {
      if (l.length === 0) return;
      const malla = new Mesh(unir(l.map((g) => (g.index ? g.toNonIndexed() : g))), m);
      malla.receiveShadow = true;
      if (sombra) {
        malla.castShadow = true;
        malla.layers.enable(CAPA_SOMBRA);
      }
      this.grupo.add(malla);
    };

    // Pórtico de meta: dos torres de celosía y una viga con el letrero hacia los autos que llegan.
    const acero = 0x9aa0a6;
    const portico: BufferGeometry[] = [];
    const ancho = p.medio + 2.6;
    const barra = (a: Vector3, b: Vector3, grosor: number) => {
      const g = new CylinderGeometry(grosor, grosor, a.distanceTo(b), 6);
      g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      return colorear(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), acero);
    };
    const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
    for (const s of [-1, 1]) for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) {
      portico.push(barra(V(s * ancho + dx, -0.3, dz), V(s * ancho + dx, 7.4, dz), 0.05));
      for (let y = 0; y < 7; y++) portico.push(barra(V(s * ancho + dx, y, dz), V(s * ancho + (dz > 0 ? -dx : dx), y + 1, dz > 0 ? dz : -dz), 0.024));
    }
    for (const [y, z] of [[6.7, -0.3], [6.7, 0.3], [7.4, -0.3], [7.4, 0.3]]) portico.push(barra(V(-ancho, y, z), V(ancho, y, z), 0.05));
    // Techo de la zona de recarga: comparte malla con el pórtico, así proyecta sombra sin otro draw call.
    const { desde, hasta } = p.datos.recarga;
    const zona: BufferGeometry[] = [];
    const surtidores: BufferGeometry[] = [];
    const letreros: BufferGeometry[] = [];
    for (let s = desde + 66; s < hasta - 62; s += 12) {
      const muro = p.valor(p.muroDer, s);
      const caja = (w: number, h: number, d: number, color: number, l: number, y: number, dz = 0) => ubicar(colorear(new BoxGeometry(w, h, d).toNonIndexed(), color).translate(0, y, dz), s, -l, 0);
      zona.push(caja(8.4, 0.24, 12.1, 0xe4e0d6, muro - 1.9, 4.75), caja(8.5, 0.5, 0.1, 0xe9532a, muro - 1.9, 4.75, -6.05));
      zona.push(caja(0.28, 5.2, 0.28, 0x8a9096, muro + 1.7, 2.2));
      letreros.push(ubicar(plano(12, 0.62, [0, 448, 640, 64]).rotateY(Math.PI / 2).translate(0, 4.75, 0), s, -(muro - 6.18), 0));
      surtidores.push(caja(0.55, 1.75, 0.8, 0xe4e0d6, muro + 1, 0.8), caja(0.6, 0.5, 0.84, 0xe9532a, muro + 1, 1.45), caja(1.3, 0.08, 0.08, 0x20242a, muro + 0.45, 1.9, 0.2), caja(0.06, 1, 0.06, 0x20242a, muro - 0.15, 1.45, 0.2));
    }
    poner([ubicar(unir(portico), 0, 0, 0), ...zona], metal, true);
    const letrero = plano(ancho * 1.86, 1.75, [0, 0, 1024, 192]);
    const reverso = letrero.clone();
    poner([ubicar(letrero.rotateY(Math.PI).translate(0, 6.95, -0.42), 0, 0, 0), ubicar(reverso.translate(0, 6.95, 0.42), 0, 0, 0)], cartel);

    // Línea de meta a cuadros.
    const cuadros: BufferGeometry[] = [];
    for (let i = 0; i < 24; i++) for (let j = 0; j < 3; j++) if ((i + j) & 1) cuadros.push(new PlaneGeometry(p.datos.ancho / 24, 0.45).rotateX(-Math.PI / 2).translate(-p.medio + ((i + 0.5) * p.datos.ancho) / 24, 0, (j - 1) * 0.45));
    const linea = new Mesh(ubicar(unir(cuadros), 0, 0, 0.034), conLuzHorneada(new MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }), r));
    this.grupo.add(linea);

    for (const s of [-86, -35]) {
      const q = p.normalizar(s);
      const l = p.valor(p.muroDer, q) + 1.6;
      // Más alto que las banderolas y con dorso opaco: por detrás el texto se leería al revés.
      letreros.push(ubicar(plano(3.9, 1.3, [256, 320, 384, 128]).rotateY(Math.PI), q, -l, 5.6));
      surtidores.push(ubicar(colorear(new BoxGeometry(4, 1.4, 0.06).toNonIndexed(), 0x3b4249), q, -l, 5.6).translate(p.valor(p.tx, q) * 0.06, 0, p.valor(p.tz, q) * 0.06));
      for (const d of [-1.5, 1.5]) surtidores.push(ubicar(colorear(new CylinderGeometry(0.06, 0.06, 6.4, 6).toNonIndexed(), 0x6d747b), q, -l + d, 2.6).translate(p.valor(p.tx, q) * 0.12, 0, p.valor(p.tz, q) * 0.12));
    }

    // Señales: flechas en el exterior de las curvas y distancias antes de las frenadas fuertes.
    const carteles: BufferGeometry[] = [];
    const postes: BufferGeometry[] = [];
    let previa = -1e9;
    for (let i = 0; i < p.n; i++) {
      const c = p.curvatura[i];
      const s = i * p.ds;
      if (Math.abs(c) < 1 / 62 || s - previa < 9) continue;
      const lado = c > 0 ? -1 : 1;
      const l = (p.valor(c > 0 ? p.muroDer : p.muroIzq, s) + 0.9) * lado;
      const g = plano(1.25, 1.25, [0, 192, 256, 256]);
      // La flecha apunta hacia el interior de la curva, vista desde el auto.
      if (c > 0) g.scale(-1, 1, 1);
      carteles.push(ubicar(g.rotateY(Math.PI - c * 6), s, l, 1.75));
      postes.push(ubicar(colorear(new CylinderGeometry(0.04, 0.04, 2.6, 6), 0x8a8f94), s, l * 1.004, 0.6));
      previa = s;
    }
    for (let i = 0; i < p.n; i++) {
      const entra = Math.abs(p.curvatura[i]) > 1 / 32 && Math.abs(p.curvatura[(i + p.n - 1) % p.n]) <= 1 / 32;
      if (!entra) continue;
      for (const [k, d] of [150, 100, 50].entries()) {
        const s = p.normalizar(i * p.ds - 12 - d);
        const l = p.valor(p.muroDer, s) + 0.8;
        carteles.push(ubicar(plano(0.95, 0.95, [256 + k * 128, 192, 128, 128]).rotateY(Math.PI), s, -l, 1.65));
        postes.push(ubicar(colorear(new CylinderGeometry(0.035, 0.035, 2.4, 6), 0x8a8f94), s, -l * 1.004, 0.55));
      }
    }
    poner(postes, metal);

    // Banderolas tejidas en la recta principal.
    const tela: BufferGeometry[] = [];
    const mastiles: BufferGeometry[] = [];
    for (let k = 0; k < 12; k++) for (const lado of [1, -1]) {
      const s = p.normalizar(-95 + k * 17);
      const l = (p.valor(lado > 0 ? p.muroIzq : p.muroDer, s) + 1.1) * lado;
      const g = new PlaneGeometry(0.8, 3, 1, 8);
      const uv = g.getAttribute('uv');
      const a = g.getAttribute('position');
      for (let i = 0; i < a.count; i++) {
        uv.setXY(i, (640 + uv.getX(i) * 96) / 1024, 1 - (192 + (1 - uv.getY(i)) * 256) / 512);
        a.setZ(i, Math.sin(a.getY(i) * 1.7 + k) * 0.12 * (a.getX(i) + 0.4));
      }
      g.computeVertexNormals();
      tela.push(ubicar(g.translate(0.45, 3, 0), s, l, 0));
      mastiles.push(ubicar(colorear(new CylinderGeometry(0.035, 0.05, 4.9, 7), 0xc9ccd0).translate(0, 2.2, 0), s, l, 0));
    }
    poner([...carteles, ...tela, ...letreros], cartel);
    poner(mastiles, metal);

    const obra: Obra = {
      azar,
      terreno: (g, s, l, giro = 0, hundir = 0) => {
        const q = p.normalizar(s);
        const x = p.valor(p.x, q) + p.valor(p.tz, q) * l;
        const z = p.valor(p.z, q) - p.valor(p.tx, q) * l;
        return g.rotateY(Math.atan2(p.valor(p.tx, q), p.valor(p.tz, q)) + giro).translate(x, alturaTerreno(r.alturas, x, z) - hundir, z);
      },
      pista: (g, s, l, alto = 0, giro = 0) => ubicar(g, p.normalizar(s), l, alto, giro),
      libre: (s, minimo, maximo, salida) => this.sembrar(azar, p.normalizar(s) / p.longitud, minimo, maximo, salida),
      muroIzq: (s) => p.valor(p.muroIzq, s),
      muroDer: (s) => p.valor(p.muroDer, s),
    };
    const { grupos, luces } = decorar(r.id, obra);
    poner(surtidores, colorido);
    for (const g of grupos) poner(g, colorido);

    const { noche, farol } = r.ambiente;
    const { postes: astas, globos, brillo } = crearFaroles(crearFarolas(p, noche), farol, r.id === 'japon');
    poner(astas, metal);
    if (noche > 0) luces.push(...globos, ...balizas(obra, desde));
    if (luces.length > 0) this.grupo.add(new Mesh(unir(luces.map((g) => (g.index ? g.toNonIndexed() : g))), new MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    if (brillo) this.grupo.add(brillo);
  }

  /** Mallas sueltas para medir el costo de los draw calls en la prueba de rendimiento. */
  private crearExtras(): void {
    const g = unir([colorear(new ConeGeometry(0.17, 0.55, 12).translate(0, 0.3, 0), 0xd84d17), colorear(new BoxGeometry(0.42, 0.05, 0.42).translate(0, 0.025, 0), 0x222222)]);
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    for (let i = 0; i < OBJETOS_MAXIMO; i++) {
      const malla = new Mesh(g, m);
      malla.visible = false;
      this.extras.push(malla);
      this.grupo.add(malla);
    }
  }

  private crearLinea(ideal: Float64Array): Mesh {
    const p = this.pista;
    const g = cinta(p, 0, p.n, 1, () => [[-0.28, 0.045, 0], [0.28, 0.045, 1]], 8);
    const n = g.getAttribute('position').count;
    const v = new Float32Array(n);
    for (let i = 0; i < n; i++) v[i] = ideal[Math.floor(i / 2) % p.n];
    g.setAttribute('ideal', new BufferAttribute(v, 1));
    const m = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        uniforms: this.trazada,
        vertexShader: 'attribute float ideal; varying float vI; varying vec2 vU; varying float vD; uniform vec3 uAuto; void main(){ vI = ideal; vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vD = distance(w.xyz, uAuto); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying float vI; varying vec2 vU; varying float vD; uniform float uVelocidad;
          void main(){ float e = (uVelocidad - vI) / max(8., vI); vec3 c = mix(vec3(.16,.78,.42), vec3(.98,.72,.12), smoothstep(-.06,.08,e)); c = mix(c, vec3(.9,.12,.08), smoothstep(.08,.28,e));
          float a = step(.38, fract(vU.y * 1.)) * smoothstep(0.,.18,vU.x) * smoothstep(1.,.82,vU.x) * smoothstep(95.,55.,vD) * smoothstep(4.,9.,vD); gl_FragColor = vec4(c, a * .62); }`,
      }),
    );
    m.renderOrder = 2;
    m.visible = false;
    m.frustumCulled = false;
    this.grupo.add(m);
    return m;
  }

  vegetacion(factor: number): void {
    for (const { malla, total } of this.matas) {
      malla.count = Math.round((total * factor) / VEGETACION_MAXIMA);
      malla.visible = malla.count > 0;
      malla.instanceMatrix.setUsage(DynamicDrawUsage);
    }
  }

  objetos(cantidad: number): void {
    this.extras.forEach((m, i) => (m.visible = i < cantidad));
  }

  moverObjetos(s: number): void {
    const p = this.pista;
    for (let i = 0; i < this.extras.length; i++) {
      const m = this.extras[i];
      if (!m.visible) break;
      const q = Math.floor(s / 4) * 4 + 14 + Math.floor(i / 10) * 4;
      const k = i % 10;
      const l = (k < 5 ? 1 : -1) * (p.medio + 0.4 + (k % 5) * 0.55);
      m.position.set(p.valor(p.x, q) + p.valor(p.tz, q) * l, p.altura(q, l), p.valor(p.z, q) - p.valor(p.tx, q) * l);
    }
  }
}
