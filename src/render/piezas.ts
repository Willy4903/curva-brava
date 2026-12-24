import { BufferAttribute, type BufferGeometry, CanvasTexture, Color, type Mesh, type Object3D } from 'three';
import { unir } from './geometria';

/** El GLB guarda enteros cuantizados; para combinar geometrías hacen falta decimales de tres componentes. */
export function desempacar(g: BufferGeometry, nombre: string): BufferAttribute {
  const a = g.getAttribute(nombre);
  const d = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    d[i * 3] = a.getX(i);
    d[i * 3 + 1] = a.getY(i);
    d[i * 3 + 2] = a.getZ(i);
  }
  return new BufferAttribute(d, 3);
}

let mancha: CanvasTexture | undefined;
export function texturaMancha(): CanvasTexture {
  if (mancha) return mancha;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  d.addColorStop(0, 'rgba(255,255,255,1)');
  d.addColorStop(0.35, 'rgba(255,255,255,.55)');
  d.addColorStop(0.7, 'rgba(255,255,255,.12)');
  d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
  mancha = new CanvasTexture(c);
  return mancha;
}

/** Oscurecimiento bajo el auto: rectángulo redondeado, casi negro al centro y difuso en el borde. */
export function texturaContacto(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  const d = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const u = Math.abs(x + 0.5 - 32) / 32;
    const v = Math.abs(y + 0.5 - 64) / 64;
    const r = (u ** 5 + v ** 7) ** (1 / 6);
    const t = Math.min(1, Math.max(0, (1 - r) / 0.34));
    d.data[(y * 64 + x) * 4 + 3] = 255 * t * t * (3 - 2 * t);
  }
  g.putImageData(d, 0, 0);
  return new CanvasTexture(c);
}

export const EJES: readonly (readonly [number, number])[] = [[0.8, 1.3], [-0.8, 1.3], [0.8, -1.25], [-0.8, -1.25]];

type Acabado = readonly [tono: number, pintura: number, rugosidad: number, metal: number, luz: number];
/** Luz: 1 faro, 2 piloto trasero. */
const ACABADOS: Record<string, Acabado> = {
  pintura: [0xffffff, 1, 0.24, 0.3, 0],
  negro: [0x0c0d0f, 0, 0.32, 0.2, 0],
  mate: [0x050506, 0, 0.92, 0, 0],
  vidrio: [0x07090c, 0, 0.05, 0.1, 0],
  luz: [0xdfeaff, 0, 0.2, 0, 1],
  piloto: [0xc01410, 0, 0.3, 0, 2],
  cromo: [0xb4b8bc, 0, 0.2, 1, 0],
  interior: [0x17181b, 0, 0.85, 0, 0],
  caucho: [0x17171a, 0, 0.9, 0, 0],
  llanta: [0x34373c, 0, 0.32, 0.9, 0],
  disco: [0x868b91, 0, 0.32, 0.9, 0],
};

/** Copia una pieza del GLB con su acabado escrito en los vértices, para dibujar el auto entero de una vez. */
export function conAcabado(malla: Mesh, nombre: string): BufferGeometry {
  const [tono, pintura, rugosidad, metal, luz] = ACABADOS[nombre];
  const g = malla.geometry.clone();
  for (const a of ['position', 'normal']) g.setAttribute(a, desempacar(g, a));
  const n = g.getAttribute('position').count;
  const c = new Color(tono);
  const oclusion = g.hasAttribute('color') ? g.getAttribute('color') : undefined;
  const color = new Float32Array(n * 3);
  const acabado = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = oclusion ? oclusion.getX(i) : 1;
    color.set([c.r * o, c.g * o, c.b * o], i * 3);
    acabado.set([pintura, rugosidad, metal, luz], i * 4);
  }
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setAttribute('acabado', new BufferAttribute(acabado, 4));
  for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'acabado'].includes(a)) g.deleteAttribute(a);
  malla.updateMatrix();
  return g.applyMatrix4(malla.matrix);
}

export function piezas(modelo: Object3D, version: string): BufferGeometry[] {
  return modelo.getObjectByName(version)!.children.flatMap((h) => {
    const nombre = h.name.slice(version.length + 1);
    // Las tapas transparentes de los faros no se aprecian a esta distancia.
    return nombre === 'lente' ? [] : [conAcabado(h as Mesh, nombre)];
  });
}

export function ruedaUnida(modelo: Object3D, version: string): BufferGeometry {
  const r = modelo.getObjectByName(`${version}-rueda`)!;
  return unir(r.children.map((h) => conAcabado(h as Mesh, h.name.slice(version.length + 7))));
}

/** Silueta completa con ruedas fijas: sirve de versión lejana y de sombra. El origen es el centro de gravedad. */
export function siluetaLejana(modelo: Object3D, alturaCg: number, radio: number): BufferGeometry {
  const partes = piezas(modelo, 'lejos').map((g) => g.translate(0, -alturaCg - 0.02, 0));
  const rueda = ruedaUnida(modelo, 'lejos');
  for (const [x, z] of EJES) {
    const g = rueda.clone();
    if (x < 0) g.rotateY(Math.PI);
    partes.push(g.translate(x, radio - alturaCg, z));
  }
  return unir(partes);
}
