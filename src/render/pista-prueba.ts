import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  type Texture,
  Vector3,
} from 'three';
import { crearPunto, Trazado } from '../circuito/trazado';
import { crearAleatorio } from '../nucleo/aleatorio';
import { CAPA_SOMBRA } from './auto-prueba';
import { colorear, unir } from './geometria';

const ANCHO = 12;
const CONTROL: readonly (readonly [number, number])[] = [
  [0, -260], [130, -250], [235, -190], [250, -70], [180, 10], [205, 110], [160, 215],
  [40, 245], [-50, 180], [-120, 90], [-225, 70], [-265, -40], [-215, -170], [-120, -245],
];
const SECTORES = 24;
const ARBOLES_BASE = 900;
export const VEGETACION_MAXIMA = 3;
export const OBJETOS_MAXIMO = 300;

export function alturaTerreno(x: number, z: number): number {
  return 5 * Math.sin(x / 95) * Math.cos(z / 110) + 2.5 * Math.sin((x + z) / 140);
}

export function crearTrazadoPrueba(): Trazado {
  return new Trazado(CONTROL, alturaTerreno);
}

type PerfilPunto = readonly [desplazamiento: number, alto: number, u: number];

/** Extruye un perfil transversal a lo largo del trazado. */
function cinta(
  trazado: Trazado,
  perfil: readonly PerfilPunto[],
  metrosTextura: number,
): BufferGeometry {
  const n = Math.round(trazado.longitud / 3);
  const m = perfil.length;
  const posicion = new Float32Array((n + 1) * m * 3);
  const uv = new Float32Array((n + 1) * m * 2);
  const indices: number[] = [];
  const p = crearPunto();
  // La textura debe cerrar en la meta: se ajusta a un número entero de repeticiones.
  const repeticiones = Math.round(trazado.longitud / metrosTextura);
  for (let i = 0; i <= n; i++) {
    trazado.leer((i / n) * trazado.longitud, p);
    for (let j = 0; j < m; j++) {
      const [lado, alto, u] = perfil[j];
      const k = i * m + j;
      const x = p.x + p.tz * lado;
      const z = p.z - p.tx * lado;
      posicion.set([x, alturaTerreno(x, z) + 0.06 + alto, z], k * 3);
      uv.set([u, (i / n) * repeticiones], k * 2);
      if (i < n && j < m - 1) indices.push(k, k + m, k + 1, k + 1, k + m, k + m + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(posicion, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Colorea por tramos con borde nítido: los vértices no se comparten entre franjas. */
function pintarFranjas(cintaBase: BufferGeometry, triangulosPorTramo: number, colores: readonly Color[]): BufferGeometry {
  const g = cintaBase.toNonIndexed();
  cintaBase.dispose();
  const datos = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < datos.length / 3; i++) {
    colores[Math.floor(i / 3 / triangulosPorTramo) % colores.length].toArray(datos, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(datos, 3));
  return g;
}

function geometriaArbol(): BufferGeometry {
  const partes: BufferGeometry[] = [colorear(new CylinderGeometry(0.12, 0.2, 1.6, 6, 1, true).translate(0, 0.8, 0), 0x4a3626)];
  const verdes = [0x263f22, 0x2d4a27, 0x35562d, 0x3f6335];
  for (let i = 0; i < 4; i++) {
    const cono = new ConeGeometry(1.75 - i * 0.36, 2.3 - i * 0.15, 10, 2, true);
    cono.rotateY(i * 0.7);
    cono.translate(0, 2.2 + i * 1.25, 0);
    partes.push(colorear(cono, verdes[i]));
  }
  return unir(partes);
}

export class PistaPrueba {
  readonly grupo = new Group();
  private readonly arboles: InstancedMesh[] = [];
  private readonly extras: Mesh[] = [];

  constructor(
    readonly trazado: Trazado,
    asfalto: Texture,
    cesped: Texture,
  ) {
    const media = ANCHO / 2;
    const pista = new Mesh(
      cinta(trazado, [[-media, 0, 0], [-media / 2, 0.03, 0.25], [0, 0.05, 0.5], [media / 2, 0.03, 0.75], [media, 0, 1]], ANCHO),
      new MeshStandardMaterial({ map: asfalto, roughness: 0.88 }),
    );
    const coloresPiano = [new Color(0xc22a1c), new Color(0xe9e6de)];
    const materialPiano = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    const materialMuro = new MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.38, metalness: 0.85, side: 2 });
    this.grupo.add(pista);
    for (const s of [1, -1]) {
      const piano: PerfilPunto[] = [[s * media, 0, 0], [s * (media + 0.6), 0.05, 0.5], [s * (media + 1.2), 0, 1]];
      const muro: PerfilPunto[] = [[s * (media + 6), 0.35, 0], [s * (media + 5.93), 0.6, 0.5], [s * (media + 6), 0.85, 1]];
      if (s < 0) {
        piano.reverse();
        muro.reverse();
      }
      this.grupo.add(new Mesh(pintarFranjas(cinta(trazado, piano, 6), 4, coloresPiano), materialPiano));
      this.grupo.add(new Mesh(cinta(trazado, muro, 6), materialMuro));
    }

    const lado = 1100;
    const suelo = new PlaneGeometry(lado, lado, 128, 128).rotateX(-Math.PI / 2);
    const pos = suelo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, alturaTerreno(pos.getX(i), pos.getZ(i)));
    suelo.computeVertexNormals();
    cesped.repeat.set(lado / 9, lado / 9);
    // El desplazamiento de profundidad evita parpadeo entre césped y asfalto a lo lejos.
    const terreno = new Mesh(
      suelo,
      new MeshStandardMaterial({ map: cesped, roughness: 1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }),
    );
    this.grupo.add(terreno);
    for (const hijo of this.grupo.children) hijo.receiveShadow = true;

    this.plantar();
    this.crearExtras();
  }

  private distanciaAlTrazado(x: number, z: number, puntos: Float32Array): number {
    let minimo = Infinity;
    for (let i = 0; i < puntos.length; i += 2) {
      const d = (puntos[i] - x) ** 2 + (puntos[i + 1] - z) ** 2;
      if (d < minimo) minimo = d;
    }
    return Math.sqrt(minimo);
  }

  private plantar(): void {
    const azar = crearAleatorio(7);
    const p = crearPunto();
    const n = 300;
    const puntos = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      this.trazado.leer((i / n) * this.trazado.longitud, p);
      puntos[i * 2] = p.x;
      puntos[i * 2 + 1] = p.z;
    }
    const geometria = geometriaArbol();
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const porSector = Math.ceil((ARBOLES_BASE * VEGETACION_MAXIMA) / SECTORES);
    const matriz = new Matrix4();
    const posicion = new Vector3();
    const giro = new Quaternion();
    const escala = new Vector3();
    const arriba = new Vector3(0, 1, 0);
    for (let s = 0; s < SECTORES; s++) {
      const malla = new InstancedMesh(geometria, material, porSector);
      let i = 0;
      while (i < porSector) {
        this.trazado.leer(((s + azar()) / SECTORES) * this.trazado.longitud, p);
        const lateral = (15 + azar() * 60) * (azar() < 0.5 ? -1 : 1);
        const x = p.x + p.tz * lateral;
        const z = p.z - p.tx * lateral;
        if (this.distanciaAlTrazado(x, z, puntos) < 14.5) continue;
        const e = 0.8 + azar() * 0.9;
        posicion.set(x, alturaTerreno(x, z) - 0.1, z);
        giro.setFromAxisAngle(arriba, azar() * Math.PI * 2);
        escala.set(e, e * (0.9 + azar() * 0.35), e);
        malla.setMatrixAt(i++, matriz.compose(posicion, giro, escala));
      }
      malla.computeBoundingSphere();
      malla.castShadow = true;
      malla.layers.enable(CAPA_SOMBRA);
      this.arboles.push(malla);
      this.grupo.add(malla);
    }
    this.vegetacion(1);
  }

  /** Conos sueltos que siguen al jugador, para que siempre estén a la vista. */
  private crearExtras(): void {
    const geometria = unir([
      colorear(new ConeGeometry(0.17, 0.55, 12).translate(0, 0.3, 0), 0xe2571b),
      colorear(new BoxGeometry(0.42, 0.05, 0.42).translate(0, 0.025, 0), 0x222222),
    ]);
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    for (let i = 0; i < OBJETOS_MAXIMO; i++) {
      const malla = new Mesh(geometria, material);
      malla.visible = false;
      this.extras.push(malla);
      this.grupo.add(malla);
    }
  }

  vegetacion(factor: number): void {
    for (const malla of this.arboles) {
      malla.count = Math.round((malla.instanceMatrix.count * factor) / VEGETACION_MAXIMA);
      malla.visible = malla.count > 0;
    }
  }

  objetos(cantidad: number): void {
    this.extras.forEach((malla, i) => (malla.visible = i < cantidad));
  }

  private readonly aux = crearPunto();

  moverObjetos(s: number): void {
    for (let i = 0; i < this.extras.length; i++) {
      const malla = this.extras[i];
      if (!malla.visible) break;
      const fila = Math.floor(i / 10);
      const base = Math.floor(s / 4) * 4 + 14 + fila * 4;
      this.trazado.leer(base, this.aux);
      const k = i % 10;
      const lateral = (k < 5 ? 1 : -1) * (7.6 + (k % 5) * 0.8);
      const x = this.aux.x + this.aux.tz * lateral;
      const z = this.aux.z - this.aux.tx * lateral;
      malla.position.set(x, alturaTerreno(x, z), z);
    }
  }
}
