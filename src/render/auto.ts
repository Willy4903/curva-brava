import {
  AdditiveBlending,
  Color,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import type { AutoEnPista } from '../carrera/sesion';
import { CAPA_SOMBRA } from './capas';
import { conEscamas, conSolDelAuto, materialUnido } from './materiales';
import { EJES, ruedaUnida, siluetaLejana, texturaContacto, texturaMancha } from './piezas';

export type Pintura = 'estandar' | 'fisica' | 'escamas';
export type Detalle = 'alto' | 'medio';

export const COLORES = [
  { nombre: 'Rojo brasa', hex: 0xa30d14 },
  { nombre: 'Azul laguna', hex: 0x0a3a78 },
  { nombre: 'Naranja sol', hex: 0xd0480a },
  { nombre: 'Verde puna', hex: 0x14523a },
  { nombre: 'Plata', hex: 0xa9adb2 },
  { nombre: 'Negro noche', hex: 0x0b0d11 },
] as const;

/** Sin mapas de textura: cada material se distingue por su respuesta a la luz. */
function materialesComunes(): Record<string, Material> {
  const v = { vertexColors: true };
  return {
    negro: new MeshStandardMaterial({ ...v, color: 0x0c0d0f, roughness: 0.3, metalness: 0.25, side: 2 }),
    mate: new MeshStandardMaterial({ ...v, color: 0x050506, roughness: 0.92, side: 2 }),
    vidrio: new MeshPhysicalMaterial({ color: 0x06080a, roughness: 0.03, transparent: true, opacity: 0.74, specularIntensity: 1, envMapIntensity: 1.25 }),
    lente: new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.13, envMapIntensity: 1.4 }),
    luz: new MeshStandardMaterial({ color: 0xcfd8e6, emissive: 0xdfeaff, emissiveIntensity: 1.7, roughness: 0.2 }),
    cromo: new MeshStandardMaterial({ ...v, color: 0xc4c8cc, roughness: 0.16, metalness: 1 }),
    interior: new MeshStandardMaterial({ ...v, color: 0x17181b, roughness: 0.82 }),
    pinza: new MeshStandardMaterial({ color: 0xd9a017, roughness: 0.38, metalness: 0.1 }),
  };
}
let comunes: Record<string, Material> | undefined;

export class AutoVisual {
  readonly grupo = new Group();
  /** Carrocería: se separa de las ruedas para inclinarse con la suspensión simulada. */
  private readonly cuerpo = new Group();
  private readonly versiones = new Map<Detalle, { cuerpo: Group; ruedas: Group[] }>();
  private readonly cubos: Group[] = [];
  private readonly pinturas: Record<Pintura, MeshStandardMaterial>;
  private readonly pintadas: Mesh[] = [];
  private readonly piloto = new MeshStandardMaterial({ color: 0x3a0306, emissive: 0xff1712, emissiveIntensity: 0.6, roughness: 0.3 });
  private readonly llamas: Sprite[] = [];
  private readonly contacto: Mesh;
  private readonly q0 = new Quaternion();
  private readonly q1 = new Quaternion();
  private readonly v = new Vector3();
  private readonly alturaCg: number;

  constructor(modelo: Group, detalles: readonly Detalle[], color: number, alturaCg: number, radio: number) {
    if (!comunes) {
      comunes = materialesComunes();
      for (const m of Object.values(comunes)) conSolDelAuto(m);
      comunes.rueda = materialUnido(false);
    }
    this.alturaCg = alturaCg;
    const base = { color: new Color(color), vertexColors: true };
    this.pinturas = {
      estandar: new MeshStandardMaterial({ ...base, roughness: 0.24, metalness: 0.45 }),
      fisica: new MeshPhysicalMaterial({ ...base, roughness: 0.4, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.025 }),
      escamas: new MeshPhysicalMaterial({ ...base, roughness: 0.4, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.025 }),
    };
    conSolDelAuto(this.pinturas.estandar);
    conSolDelAuto(this.pinturas.fisica);
    conEscamas(this.pinturas.escamas);
    this.grupo.add(this.cuerpo);
    for (let i = 0; i < 4; i++) {
      const cubo = new Group();
      cubo.rotation.order = 'YXZ';
      this.cubos.push(cubo);
      this.grupo.add(cubo);
    }
    for (const d of detalles) this.agregarVersion(modelo, d);
    this.mostrar(detalles[0]);
    // Doble cara: la carrocería es una cáscara abierta y, con una sola, la sombra tendría huecos.
    const sombra = new Mesh(siluetaLejana(modelo, alturaCg, radio), new MeshBasicMaterial({ side: 2, shadowSide: 2 }));
    sombra.layers.set(CAPA_SOMBRA);
    sombra.castShadow = true;
    this.cuerpo.add(sombra);

    this.contacto = new Mesh(new PlaneGeometry(2.5, 5.2).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: texturaContacto(), color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, toneMapped: false }));
    this.contacto.renderOrder = 1;
    this.grupo.add(this.contacto);
    for (const x of [0.455, -0.455]) {
      const s = new Sprite(new SpriteMaterial({ map: texturaMancha(), color: 0xff7a2a, blending: AdditiveBlending, depthWrite: false, transparent: true }));
      s.position.set(x, 0.335 - alturaCg, -2.42);
      s.visible = false;
      this.llamas.push(s);
      this.cuerpo.add(s);
    }
  }

  private agregarVersion(modelo: Group, d: Detalle): void {
    const cuerpo = new Group();
    const origen = modelo.getObjectByName(d)!;
    for (const hijo of origen.children) {
      const m = hijo as Mesh;
      const nombre = m.name.slice(d.length + 1);
      const pintado = nombre === 'pintura';
      const copia = new Mesh(m.geometry, pintado ? this.pinturas.escamas : nombre === 'piloto' ? this.piloto : comunes![nombre]);
      copia.position.copy(m.position);
      copia.quaternion.copy(m.quaternion);
      copia.scale.copy(m.scale);
      copia.receiveShadow = nombre !== 'vidrio' && nombre !== 'lente';
      if (nombre === 'vidrio' || nombre === 'lente') copia.renderOrder = 3;
      if (pintado) this.pintadas.push(copia);
      cuerpo.add(copia);
    }
    // Dos centímetros más bajo que el cálculo: cierra el hueco entre rueda y guardabarro.
    cuerpo.position.y = -this.alturaCg - 0.02;
    this.cuerpo.add(cuerpo);
    // En carrera la cámara va detrás: las ruedas delanteras y las pinzas casi no se ven.
    const unida = ruedaUnida(modelo, d);
    const delantera = d === 'medio' ? ruedaUnida(modelo, 'bajo') : unida;
    const pinza = modelo.getObjectByName(`${d}-pinza`) as Mesh;
    const ruedas = EJES.map(([x], i) => {
      const fijo = new Group();
      const giro = new Group();
      const rueda = new Mesh(i < 2 ? delantera : unida, comunes!.rueda);
      rueda.receiveShadow = true;
      giro.add(rueda);
      giro.name = 'giro';
      fijo.add(giro);
      if (x < 0) fijo.rotation.y = Math.PI;
      this.cubos[i].add(fijo);
      if (d === 'medio') return fijo;
      const p = new Mesh(pinza.geometry, comunes!.pinza);
      p.position.copy(pinza.position);
      p.quaternion.copy(pinza.quaternion);
      p.scale.copy(pinza.scale);
      const soporte = new Group();
      // La pinza va detrás del eje delantero y delante del trasero.
      soporte.rotation.x = i < 2 ? Math.PI : 0;
      soporte.add(p);
      fijo.add(soporte);
      return fijo;
    });
    this.versiones.set(d, { cuerpo, ruedas });
  }

  mostrar(d: Detalle): void {
    for (const [n, v] of this.versiones) {
      v.cuerpo.visible = n === d;
      for (const r of v.ruedas) r.visible = n === d;
    }
  }

  pintar(p: Pintura): void {
    for (const m of this.pintadas) m.material = this.pinturas[p];
  }

  color(hex: number): void {
    for (const m of Object.values(this.pinturas)) m.color.setHex(hex);
  }

  /** Copia el estado simulado, interpolado entre los dos últimos pasos. */
  actualizar(a: AutoEnPista, alfa: number, tiempo: number): void {
    const v = a.vehiculo;
    const { previaPos: p, previaRot: q } = a;
    this.grupo.position.set(p[0] + (v.pos[0] - p[0]) * alfa, p[1] + (v.pos[1] - p[1]) * alfa, p[2] + (v.pos[2] - p[2]) * alfa);
    this.q0.set(q[0], q[1], q[2], q[3]);
    this.q1.set(v.rot[0], v.rot[1], v.rot[2], v.rot[3]);
    this.grupo.quaternion.slerpQuaternions(this.q0, this.q1, alfa);
    const s = v.datos.suspension;
    let baja = 0;
    for (let i = 0; i < 4; i++) {
      const r = v.ruedas[i];
      const cubo = this.cubos[i];
      const [x, z] = EJES[i];
      // La rueda cuelga del chasis según la compresión real de su suspensión.
      const y = v.datos.radioRueda - this.alturaCg + (Math.min(r.compresion, s.recorrido) - s.reposo);
      cubo.position.set(x, y, z);
      cubo.rotation.y = r.angulo;
      baja += r.compresion / 4;
      for (const { ruedas } of this.versiones.values()) ruedas[i].children[0].rotation.x = x < 0 ? -r.giro : r.giro;
    }
    this.contacto.position.y = -this.alturaCg + 0.03 + (baja - s.reposo);
    (this.contacto.material as MeshBasicMaterial).opacity = v.ruedas.some((r) => r.carga > 0) ? 0.82 : 0.25;
    const frena = (v.marcha < 0 ? a.mandos.acelerador : a.mandos.freno) > 0.04 || a.mandos.frenoMano;
    this.piloto.emissiveIntensity += ((frena ? 3.4 : 0.55) - this.piloto.emissiveIntensity) * 0.4;
    // Fuego del escape: con turbo y en los cambios a fondo.
    const fuego = Math.max(v.presion, v.cambiando > 0 && v.rpm > 5200 && v.carga > 0.7 ? 0.9 : 0);
    for (const [i, l] of this.llamas.entries()) {
      l.visible = fuego > 0.12;
      const t = 0.75 + 0.25 * Math.sin(tiempo * 91 + i * 2.3) * Math.sin(tiempo * 57 + i);
      l.scale.set(0.3 * t, 0.3 * t, 1).multiplyScalar(0.55 + fuego * 0.9);
      l.position.z = -2.36 - 0.16 * fuego * t;
      l.material.color.setHex(v.presion > 0.4 ? 0x7fb4ff : 0xff8a34);
    }
  }

  /** Posición de una rueda en el mundo, a la altura del suelo. */
  huella(i: number, salida: Vector3): Vector3 {
    const [x, z] = EJES[i];
    return salida.copy(this.v.set(x, this.cubos[i].position.y - 0.33, z)).applyQuaternion(this.grupo.quaternion).add(this.grupo.position);
  }
}
