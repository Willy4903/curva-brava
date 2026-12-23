import {
  Color,
  DirectionalLight,
  Fog,
  type Material,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  type Texture,
  Vector2,
  Vector3,
} from 'three';
import { crearPunto, type Trazado } from '../circuito/trazado';
import { DT_FISICA } from '../fisica/paso-fijo';
import type { ConfigEscena } from '../rendimiento/escena-config';
import {
  AutoPrueba,
  CAPA_SOMBRA,
  crearGeometrias,
  DETALLE_JUGADOR,
  DETALLE_RIVAL,
  type MaterialesAuto,
} from './auto-prueba';
import { crearTrazadoPrueba, PistaPrueba } from './pista-prueba';
import { SOL, texturaAsfalto, texturaCesped, texturaCielo, texturaContacto, texturaEscamas } from './texturas';

const COLORES = [0xc8102e, 0x1450a3, 0xf2b705, 0x1f8a5b, 0xe8e8ea, 0x5b2a86];
/** Rivales delante del jugador, todos dentro de la vista: es el peor caso de una carrera. */
const PARRILLA: readonly (readonly [adelanto: number, lateral: number])[] = [
  [0, 0], [7.5, 2.9], [10, -2.8], [17, 1.2], [23, -3], [29, 2.4],
];

type Pintura = ConfigEscena['pintura'];

export class EscenaCarga {
  readonly escena = new Scene();
  readonly camara = new PerspectiveCamera(48, 16 / 9, 0.25, 2200);
  readonly luz = new DirectionalLight(0xfff1dc, 3.4);
  readonly texturas: Texture[];
  readonly trazado: Trazado;
  private readonly pista: PistaPrueba;
  private readonly autos: AutoPrueba[] = [];
  private readonly pinturas: Record<Pintura, Material>[] = [];

  private s = 0;
  private sPrevio = 0;
  private velocidad = 40;
  private tiempo = 0;

  private readonly p = crearPunto();
  private readonly q = crearPunto();
  private readonly mira = new Vector3();
  private readonly ojo = new Vector3();
  private readonly sol = new Vector3(...SOL).normalize();
  private camaraLista = false;

  constructor() {
    const asfalto = texturaAsfalto();
    const cesped = texturaCesped();
    const escamas = texturaEscamas();
    const contacto = texturaContacto();
    const cielo = texturaCielo();
    this.texturas = [asfalto, cesped, escamas, contacto, cielo];

    this.escena.background = cielo;
    this.escena.environment = cielo;
    this.escena.environmentIntensity = 0.75;
    this.escena.fog = new Fog(0xa9bccb, 140, 1300);

    this.trazado = crearTrazadoPrueba();
    this.pista = new PistaPrueba(this.trazado, asfalto, cesped);
    this.escena.add(this.pista.grupo);

    this.luz.castShadow = true;
    const cs = this.luz.shadow.camera;
    cs.left = -30;
    cs.right = 30;
    cs.top = 30;
    cs.bottom = -30;
    cs.near = 10;
    cs.far = 160;
    cs.layers.set(CAPA_SOMBRA);
    this.luz.shadow.bias = -0.0004;
    this.luz.shadow.normalBias = 0.03;
    this.escena.add(this.luz, this.luz.target);

    this.crearAutos(escamas, contacto);
  }

  private crearAutos(escamas: Texture, contacto: Texture): void {
    const comunes: Omit<MaterialesAuto, 'pintura'> = {
      vidrio: new MeshPhysicalMaterial({ color: 0x05070a, roughness: 0.06, metalness: 0, specularIntensity: 1, clearcoat: 1 }),
      rueda: new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }),
      faros: new MeshStandardMaterial({ color: 0xdfe8f2, roughness: 0.1, metalness: 0.3, emissive: 0xcfe2ff, emissiveIntensity: 0.9 }),
      pilotos: new MeshStandardMaterial({ color: 0x4a0508, roughness: 0.2, emissive: 0xff1a12, emissiveIntensity: 1.1 }),
      sombra: new MeshBasicMaterial(),
      contacto: new MeshBasicMaterial({ map: contacto, color: 0x000000, transparent: true, depthWrite: false, toneMapped: false }),
    };
    const jugador = crearGeometrias(DETALLE_JUGADOR);
    const rival = crearGeometrias(DETALLE_RIVAL);
    COLORES.forEach((hex, i) => {
      const color = new Color(hex);
      const base = { color, roughness: 0.42, metalness: 0.55 };
      const capa = { ...base, clearcoat: 1, clearcoatRoughness: 0.03 };
      const pinturas: Record<Pintura, Material> = {
        estandar: new MeshStandardMaterial({ ...base, roughness: 0.25 }),
        fisica: new MeshPhysicalMaterial(capa),
        escamas: new MeshPhysicalMaterial({ ...capa, normalMap: escamas, normalScale: new Vector2(0.16, 0.16) }),
      };
      const auto = new AutoPrueba(i === 0 ? jugador : rival, { ...comunes, pintura: pinturas.escamas });
      this.pinturas.push(pinturas);
      this.autos.push(auto);
      this.escena.add(auto.grupo);
    });
  }

  aplicar(config: ConfigEscena): void {
    this.autos.forEach((auto, i) => {
      auto.grupo.visible = i < config.autos;
      auto.pintar(this.pinturas[i][config.pintura]);
    });
    this.pista.vegetacion(config.vegetacion);
    this.pista.objetos(config.objetosExtra);
    // Apagar castShadow de la luz recompila materiales; ocurre durante el calentamiento.
    this.luz.castShadow = config.sombras > 0;
    if (config.sombras > 0 && this.luz.shadow.mapSize.x !== config.sombras) {
      this.luz.shadow.mapSize.set(config.sombras, config.sombras);
      this.luz.shadow.map?.dispose();
      this.luz.shadow.map = null;
    }
  }

  proporcion(valor: number): void {
    this.camara.aspect = valor;
    this.camara.updateProjectionMatrix();
  }

  /** Movimiento guiado sobre el trazado a 120 Hz. No es la física del juego. */
  paso(): void {
    this.trazado.leer(this.s + this.velocidad * 0.8, this.p);
    const objetivo = Math.min(58, Math.max(20, Math.sqrt(11 / Math.max(0.002, this.p.curvatura))));
    const cambio = objetivo - this.velocidad;
    this.velocidad += Math.max(-9 * DT_FISICA, Math.min(5 * DT_FISICA, cambio));
    this.sPrevio = this.s;
    this.s += this.velocidad * DT_FISICA;
    this.tiempo += DT_FISICA;
    if (this.s > this.trazado.longitud) {
      this.s -= this.trazado.longitud;
      this.sPrevio -= this.trazado.longitud;
    }
  }

  /** Coloca todo para dibujar entre los dos últimos pasos. `dt` solo suaviza la cámara. */
  preparar(alfa: number, dt: number): void {
    const s = this.sPrevio + (this.s - this.sPrevio) * alfa;
    for (let i = 0; i < this.autos.length; i++) {
      const auto = this.autos[i];
      if (!auto.grupo.visible) continue;
      const [adelanto, lateral] = PARRILLA[i];
      const si = s + adelanto + (i > 0 ? Math.sin(this.tiempo * 0.4 + i * 1.7) * 1.2 : 0);
      this.trazado.leer(si, this.p);
      this.trazado.leer(si + 1.5, this.q);
      const g = auto.grupo;
      g.position.set(this.p.x + this.p.tz * lateral, this.p.y + 0.09, this.p.z - this.p.tx * lateral);
      g.rotation.order = 'YXZ';
      g.rotation.y = Math.atan2(this.p.tx, this.p.tz);
      g.rotation.x = -Math.atan2(this.q.y - this.p.y, 1.5);
      auto.girarRuedas(si);
    }

    this.trazado.leer(s, this.p);
    this.ojo.set(this.p.x - this.p.tx * 5.9, this.p.y + 1.95, this.p.z - this.p.tz * 5.9);
    this.trazado.leer(s + 9, this.q);
    this.mira.set(this.q.x, this.q.y + 0.75, this.q.z);
    if (this.camaraLista) this.camara.position.lerp(this.ojo, 1 - Math.exp(-dt * 30));
    else this.camara.position.copy(this.ojo);
    this.camaraLista = true;
    this.camara.lookAt(this.mira);

    this.pista.moverObjetos(s);
    this.trazado.leer(s + 17, this.q);
    // Se ajusta a la grilla para que el borde de la sombra no tiemble al avanzar.
    this.luz.target.position.set(Math.round(this.q.x), Math.round(this.q.y), Math.round(this.q.z));
    this.luz.position.copy(this.luz.target.position).addScaledVector(this.sol, 80);
  }

  /** Tras una pausa larga la cámara debe saltar, no volar hasta el auto. */
  reiniciarCamara(): void {
    this.camaraLista = false;
  }
}
