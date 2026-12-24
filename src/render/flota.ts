import {
  AdditiveBlending,
  Box3,
  type BufferAttribute,
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import type { Sesion } from '../carrera/sesion';
import { LIBREAS } from '../datos/libreas';
import { CAPA_SOMBRA } from './capas';
import { unir } from './geometria';
import { materialUnido } from './materiales';
import { EJES, piezas, ruedaUnida, siluetaLejana, texturaContacto, texturaMancha } from './piezas';

/** Distancia a la cámara desde la que un rival usa la versión sencilla. */
const LEJOS = 28;
const INVISIBLE = 420;
const SOMBRA = 24;

/** Una malla instanciada con los datos propios de cada auto. */
class Lote {
  readonly malla: InstancedMesh;
  private readonly pintura: InstancedBufferAttribute;
  private readonly franja: InstancedBufferAttribute;
  /** x: sol recibido; y: luces de freno. */
  private readonly estado: InstancedBufferAttribute;
  n = 0;

  constructor(geometria: BufferGeometry, material: Material, maximo: number) {
    this.malla = new InstancedMesh(geometria, material, maximo);
    const crear = (t: number) => new InstancedBufferAttribute(new Float32Array(maximo * t), t).setUsage(DynamicDrawUsage);
    this.pintura = crear(3);
    this.franja = crear(3);
    this.estado = crear(2);
    geometria.setAttribute('iPintura', this.pintura);
    geometria.setAttribute('iFranja', this.franja);
    geometria.setAttribute('iEstado', this.estado);
    this.malla.instanceMatrix.setUsage(DynamicDrawUsage);
    this.malla.frustumCulled = false;
    this.malla.matrixAutoUpdate = false;
  }

  agregar(m: Matrix4, pintura: Color, franja: Color, sol: number, freno: number): void {
    const i = this.n++;
    this.malla.setMatrixAt(i, m);
    this.pintura.setXYZ(i, pintura.r, pintura.g, pintura.b);
    this.franja.setXYZ(i, franja.r, franja.g, franja.b);
    this.estado.setXY(i, sol, freno);
  }

  cerrar(): void {
    this.malla.count = this.n;
    this.malla.visible = this.n > 0;
    if (this.n > 0) for (const a of [this.malla.instanceMatrix, this.pintura, this.franja, this.estado]) a.needsUpdate = true;
    this.n = 0;
  }
}

/** Dibuja a todos los rivales con seis draw calls (siete de noche), sin importar cuántos sean. */
export class Flota {
  readonly grupo = new Group();
  private readonly cuerpos: Lote;
  private readonly ruedas: Lote;
  private readonly lejanos: Lote;
  private readonly sombras: Lote;
  private readonly contactos: Lote;
  private readonly llamas: Lote;
  /** Mancha de luz de los faros sobre el asfalto. Solo de noche. */
  private readonly haces: Lote;
  private readonly pinturas = LIBREAS.map(([a]) => new Color(a));
  private readonly franjas = LIBREAS.map(([, b]) => new Color(b));
  private readonly m = new Matrix4();
  private readonly local = new Matrix4();
  private readonly total = new Matrix4();
  private readonly pos = new Vector3();
  private readonly uno = new Vector3(1, 1, 1);
  private readonly q0 = new Quaternion();
  private readonly q1 = new Quaternion();
  private readonly giro = new Quaternion();
  private readonly eje = new Quaternion();
  private readonly w = new Vector3();
  private readonly X = new Vector3(1, 0, 0);
  private readonly Y = new Vector3(0, 1, 0);
  private readonly blanco = new Color(1, 1, 1);
  private readonly sol = new Float32Array(LIBREAS.length).fill(1);

  constructor(modelo: Object3D, private readonly alturaCg: number, private readonly radio: number, private readonly noche = 0) {
    const n = LIBREAS.length;
    const material = materialUnido(true);
    const cuerpo = unir(piezas(modelo, 'bajo')).translate(0, -alturaCg - 0.02, 0);
    const silueta = siluetaLejana(modelo, alturaCg, radio);
    this.cuerpos = new Lote(cuerpo, material, n);
    this.ruedas = new Lote(ruedaUnida(modelo, 'bajo'), material, n * 4);
    this.lejanos = new Lote(silueta, material, n);
    this.sombras = new Lote(silueta.clone(), new MeshBasicMaterial({ side: 2, shadowSide: 2 }), n);
    this.sombras.malla.layers.set(CAPA_SOMBRA);
    this.sombras.malla.castShadow = true;
    this.contactos = new Lote(new PlaneGeometry(2.5, 5.2).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: texturaContacto(), color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, toneMapped: false }), n);
    this.contactos.malla.renderOrder = 1;
    // Dos planos cruzados por escape: se ven desde atrás y de costado sin orientarlos a la cámara.
    const fuego = [0.455, -0.455].flatMap((x) => [0, Math.PI / 2].map((a) => new PlaneGeometry(0.42, 0.42).rotateY(a).translate(x, 0, 0)));
    this.llamas = new Lote(unir(fuego), new MeshBasicMaterial({ map: texturaMancha(), color: 0x86b4ff, transparent: true, blending: AdditiveBlending, depthWrite: false, side: 2, toneMapped: false }), n);
    this.haces = new Lote(new PlaneGeometry(4.6, 15).rotateX(-Math.PI / 2).translate(0, 0, 8.6), new MeshBasicMaterial({ map: texturaMancha(), color: 0xfff0d0, transparent: true, opacity: 0.3 * noche, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false }), n);
    for (const l of [this.cuerpos, this.ruedas, this.lejanos]) l.malla.receiveShadow = true;
    for (const l of this.lotes) this.grupo.add(l.malla);
    this.ocultar();
  }

  private get lotes(): Lote[] {
    return [this.cuerpos, this.ruedas, this.lejanos, this.sombras, this.contactos, this.llamas, this.haces];
  }

  ocultar(): void {
    for (const l of this.lotes) l.cerrar();
  }

  /** Tamaño del auto dibujado, para comprobar que coincide con el de los choques. */
  medidas(): Vector3 {
    return new Box3().setFromBufferAttribute(this.lejanos.malla.geometry.getAttribute('position') as BufferAttribute).getSize(new Vector3());
  }

  actualizar(sesion: Sesion, alfa: number, dt: number, tiempo: number, camara: Vector3, mira: Vector3, luz: (x: number, z: number) => number): void {
    for (let i = 1; i < sesion.activos; i++) {
      const a = sesion.autos[i];
      const v = a.vehiculo;
      const p = a.previaPos;
      this.pos.set(p[0] + (v.pos[0] - p[0]) * alfa, p[1] + (v.pos[1] - p[1]) * alfa, p[2] + (v.pos[2] - p[2]) * alfa);
      const k = i - 1;
      const sol = (this.sol[k] += (luz(this.pos.x, this.pos.z) - this.sol[k]) * Math.min(1, dt * 7 + (dt === 0 ? 1 : 0)));
      const d = this.pos.distanceTo(camara);
      // Detrás de la cámara no se dibuja, pero cerca su sombra sí puede verse.
      const detras = this.w.copy(this.pos).sub(camara).dot(mira) < -4;
      if (d > INVISIBLE || (detras && d > SOMBRA)) continue;
      const r = a.previaRot;
      this.q0.set(r[0], r[1], r[2], r[3]);
      this.q1.set(v.rot[0], v.rot[1], v.rot[2], v.rot[3]);
      this.q0.slerp(this.q1, alfa);
      this.m.compose(this.pos, this.q0, this.uno);
      const color = this.pinturas[k];
      const franja = this.franjas[k];
      const freno = a.mandos.freno > 0.04 || a.mandos.frenoMano ? 1 : 0;
      if (d < SOMBRA) this.sombras.agregar(this.m, color, franja, sol, 0);
      if (detras) continue;
      if (d < LEJOS) {
        this.cuerpos.agregar(this.m, color, franja, sol, freno);
        const s = v.datos.suspension;
        for (let j = 0; j < 4; j++) {
          const rueda = v.ruedas[j];
          const [x, z] = EJES[j];
          this.eje.setFromAxisAngle(this.Y, rueda.angulo + (x < 0 ? Math.PI : 0));
          this.eje.multiply(this.giro.setFromAxisAngle(this.X, x < 0 ? -rueda.giro : rueda.giro));
          this.local.compose(this.w.set(x, this.radio - this.alturaCg + Math.min(rueda.compresion, s.recorrido) - s.reposo, z), this.eje, this.uno);
          this.ruedas.agregar(this.total.multiplyMatrices(this.m, this.local), color, franja, sol, 0);
        }
      } else this.lejanos.agregar(this.m, color, franja, sol, freno);
      if (d < 130) {
        this.local.makeTranslation(0, -this.alturaCg + 0.03, 0);
        this.contactos.agregar(this.total.multiplyMatrices(this.m, this.local), color, franja, sol, 0);
        if (this.noche > 0) this.haces.agregar(this.total, this.blanco, this.blanco, 1, 0);
      }
      if (v.presion > 0.15 && d < 90) {
        const t = (0.75 + 0.25 * Math.sin(tiempo * 91 + i * 2.3)) * v.presion;
        this.local.makeScale(1, t, t).setPosition(0, 0.335 - this.alturaCg, -2.46);
        this.llamas.agregar(this.total.multiplyMatrices(this.m, this.local), this.blanco, this.blanco, 1, 0);
      }
    }
    this.cuerpos.cerrar();
    this.ruedas.cerrar();
    this.lejanos.cerrar();
    this.sombras.cerrar();
    this.contactos.cerrar();
    this.llamas.cerrar();
    this.haces.cerrar();
  }
}
