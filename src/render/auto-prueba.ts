import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  PlaneGeometry,
  SphereGeometry,
  Vector2,
} from 'three';
import { colorear, superficie, triangulos, unir } from './geometria';

/** Capa que solo ve la cámara de sombras. */
export const CAPA_SOMBRA = 1;

const LARGO = 4.4;
const RADIO_RUEDA = 0.33;
const EJE_DELANTERO = 1.32;
const EJE_TRASERO = -1.3;
const VIA = 0.79;

export interface DetalleAuto {
  carroceria: [number, number];
  cabina: [number, number];
  techo: [number, number];
  llanta: [number, number];
  radios: number;
  discos: number;
}

/** Cantidades elegidas para acercarse a los topes de la especificación: 50 000 y 15 000. */
export const DETALLE_JUGADOR: DetalleAuto = {
  carroceria: [128, 118],
  cabina: [50, 48],
  techo: [20, 20],
  llanta: [56, 22],
  radios: 10,
  discos: 40,
};
export const DETALLE_RIVAL: DetalleAuto = {
  carroceria: [68, 56],
  cabina: [28, 28],
  techo: [12, 12],
  llanta: [30, 12],
  radios: 7,
  discos: 24,
};
const DETALLE_SOMBRA: [number, number] = [18, 20];

function suave(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function superelipse(angulo: number, exponente: number): [number, number] {
  const c = Math.cos(angulo);
  const s = Math.sin(angulo);
  return [Math.sign(c) * Math.abs(c) ** (2 / exponente), Math.sign(s) * Math.abs(s) ** (2 / exponente)];
}

function puntoCarroceria(u: number, v: number, salida: [number, number, number]): void {
  const e = u * 2 - 1;
  const z = (e * LARGO) / 2;
  const cierre = (1 - Math.abs(e) ** 7) ** (1 / 3);
  const piso = 0.2 + 0.1 * suave(0.75, 1, Math.abs(e));
  // Cofre bajo adelante, cintura alta atrás.
  const lomo = 0.92 - 0.26 * suave(0.3, 2.1, z) - 0.03 * suave(-1.2, -2.2, z);
  const centro = (piso + lomo) / 2;
  const alto = ((lomo - piso) / 2) * cierre;
  const caderas = 0.045 * Math.exp(-(((z - EJE_TRASERO) / 0.6) ** 2)) + 0.03 * Math.exp(-(((z - EJE_DELANTERO) / 0.55) ** 2));
  const ancho = (0.87 + caderas - 0.1 * suave(1.2, 2.2, z)) * (0.35 + 0.65 * cierre) * (cierre > 0 ? 1 : 0);
  const [cx, cy] = superelipse(v * Math.PI * 2, 3.6);
  let x = cx * ancho;
  const y = centro + cy * alto;
  // Pasos de rueda: los costados se hunden alrededor de cada eje.
  for (const eje of [EJE_DELANTERO, EJE_TRASERO]) {
    const d = Math.hypot(z - eje, y - RADIO_RUEDA);
    const hundir = 1 - suave(0.37, 0.41, d);
    const limite = 0.58;
    if (Math.abs(x) > limite) x = Math.sign(x) * (Math.abs(x) + (limite - Math.abs(x)) * hundir);
  }
  salida[0] = x;
  salida[1] = y;
  salida[2] = z;
}

function puntoCabina(u: number, v: number, salida: [number, number, number], escala = 1): void {
  const z = -1.75 + u * 2.35;
  const e = (z + 0.45) / 1.35;
  const domo = Math.max(0, 1 - Math.abs(e) ** 2.3) ** 0.75;
  const angulo = v * Math.PI;
  const [cx, cy] = superelipse(angulo, 2.9);
  const altura = 0.46 * domo * cy;
  salida[0] = cx * (0.74 - 0.38 * altura) * (0.55 + 0.45 * domo) * escala;
  salida[1] = 0.78 + altura * escala;
  salida[2] = z;
}

function geometriaRueda(d: DetalleAuto): BufferGeometry {
  const [segmentos, perfil] = d.llanta;
  const puntos: Vector2[] = [];
  for (let i = 0; i <= perfil; i++) {
    const [cx, cy] = superelipse((i / perfil) * Math.PI, 3.4);
    // De -y a +y: así las caras del torno miran hacia afuera.
    puntos.push(new Vector2(0.225 + cy * (RADIO_RUEDA - 0.225), -cx * 0.115));
  }
  const goma = colorear(new LatheGeometry(puntos, segmentos), 0x101114);
  const aro = colorear(new CylinderGeometry(0.226, 0.215, 0.2, segmentos, 1, true), 0x8d9299);
  const disco = colorear(new CylinderGeometry(0.17, 0.17, 0.025, d.discos), 0x55585c);
  const buje = colorear(new CylinderGeometry(0.045, 0.05, 0.05, 12), 0xa9adb3);
  buje.translate(0, 0.09, 0);
  const partes: BufferGeometry[] = [goma, aro, disco, buje];
  for (let i = 0; i < d.radios; i++) {
    const radio = colorear(new BoxGeometry(0.19, 0.022, 0.035, 2, 1, 1), 0xa9adb3);
    radio.translate(0.125, 0.085, 0);
    radio.rotateY((i / d.radios) * Math.PI * 2);
    partes.push(radio);
  }
  const g = unir(partes);
  // La cara vista apunta hacia +X.
  g.rotateZ(-Math.PI / 2);
  return g;
}

function geometriaFaros(z: number, ancho: number, alto: number, y: number, segmentos: number): BufferGeometry {
  const lado = (signo: number) => {
    const g = new SphereGeometry(1, segmentos, segmentos / 2);
    g.scale(ancho, alto, 0.09);
    g.translate(signo * 0.56, y, z);
    return g;
  };
  return unir([lado(1), lado(-1)]);
}

export interface GeometriasAuto {
  carroceria: BufferGeometry;
  techo: BufferGeometry;
  cabina: BufferGeometry;
  rueda: BufferGeometry;
  faros: BufferGeometry;
  pilotos: BufferGeometry;
  sombra: BufferGeometry;
  contacto: BufferGeometry;
}

export function crearGeometrias(d: DetalleAuto): GeometriasAuto {
  return {
    carroceria: superficie(...d.carroceria, true, puntoCarroceria),
    techo: superficie(...d.techo, false, (u, v, s) => puntoCabina(0.34 + u * 0.3, 0.2 + v * 0.6, s, 1.008)),
    cabina: superficie(...d.cabina, false, (u, v, s) => puntoCabina(u, v, s)),
    rueda: geometriaRueda(d),
    faros: geometriaFaros(2.03, 0.17, 0.055, 0.56, 16),
    pilotos: geometriaFaros(-2.1, 0.22, 0.045, 0.7, 16),
    sombra: unir([
      superficie(...DETALLE_SOMBRA, true, puntoCarroceria),
      superficie(12, 10, false, (u, v, s) => puntoCabina(u, v, s)),
    ]),
    contacto: new PlaneGeometry(2.5, 5.1).rotateX(-Math.PI / 2),
  };
}

/** Triángulos del auto dibujado, sin la malla de sombras. */
export function triangulosAuto(g: GeometriasAuto): number {
  return (
    triangulos(g.carroceria) +
    triangulos(g.techo) +
    triangulos(g.cabina) +
    triangulos(g.rueda) * 4 +
    triangulos(g.faros) +
    triangulos(g.pilotos) +
    triangulos(g.contacto)
  );
}

export interface MaterialesAuto {
  pintura: Material;
  vidrio: Material;
  rueda: Material;
  faros: Material;
  pilotos: Material;
  sombra: Material;
  contacto: Material;
}

/** Auto geométrico provisional: sirve para medir costo, no representa el diseño final. */
export class AutoPrueba {
  readonly grupo = new Group();
  readonly ruedas: Mesh[] = [];
  private readonly pintadas: Mesh[];

  constructor(g: GeometriasAuto, m: MaterialesAuto) {
    const carroceria = new Mesh(g.carroceria, m.pintura);
    const techo = new Mesh(g.techo, m.pintura);
    this.pintadas = [carroceria, techo];
    const contacto = new Mesh(g.contacto, m.contacto);
    contacto.position.y = 0.03;
    contacto.renderOrder = 1;
    const sombra = new Mesh(g.sombra, m.sombra);
    sombra.layers.set(CAPA_SOMBRA);
    sombra.castShadow = true;
    this.grupo.add(
      carroceria,
      techo,
      new Mesh(g.cabina, m.vidrio),
      new Mesh(g.faros, m.faros),
      new Mesh(g.pilotos, m.pilotos),
      contacto,
      sombra,
    );
    for (const x of [VIA, -VIA]) {
      for (const z of [EJE_DELANTERO, EJE_TRASERO]) {
        const rueda = new Mesh(g.rueda, m.rueda);
        rueda.position.set(x, RADIO_RUEDA, z);
        rueda.rotation.order = 'YXZ';
        if (x < 0) rueda.rotation.y = Math.PI;
        this.ruedas.push(rueda);
        this.grupo.add(rueda);
      }
    }
  }

  pintar(material: Material): void {
    for (const malla of this.pintadas) malla.material = material;
  }

  girarRuedas(distancia: number): void {
    const angulo = distancia / RADIO_RUEDA;
    for (const rueda of this.ruedas) rueda.rotation.x = rueda.position.x > 0 ? angulo : -angulo;
  }
}
