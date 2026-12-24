import { DirectionalLight, Fog, PerspectiveCamera, Scene, type Texture, Vector3 } from 'three';
import type { Sesion } from '../carrera/sesion';
import type { ConfigEscena } from '../rendimiento/escena-config';
import { AutoVisual, COLORES } from './auto';
import { ControlCamara } from './camara';
import { CAPA_SOMBRA } from './capas';
import { crearCupula, crearEntorno } from './cielo';
import { Marcas, Particulas } from './efectos';
import { Flota } from './flota';
import { SOL, solEnAuto } from './materiales';
import { MundoPeru } from './mundo-peru';
import { alturaTerreno, luzEn, type RecursosMundo } from './recursos';

/** Dibuja una sesión. Lee el estado de la física y nunca lo modifica. */
export class Escena {
  readonly escena = new Scene();
  readonly camara = new PerspectiveCamera(50, 16 / 9, 0.12, 3200);
  readonly luz = new DirectionalLight(0xfff0d8, 4.1);
  readonly texturas: Texture[];
  readonly control: ControlCamara;
  readonly mundo: MundoPeru;
  readonly auto: AutoVisual;
  readonly flota: Flota;
  /** Altura del lienzo en píxeles, para el tamaño de las partículas. */
  altoPx = 720;
  private readonly cupula;
  private readonly marcas = new Marcas();
  private readonly particulas = new Particulas();
  private readonly sol = new Vector3(...SOL).normalize();
  private readonly w = new Vector3();
  private readonly mira = new Vector3();
  private readonly luzRival = (x: number, z: number) => luzEn(this.recursos, x, z, 0);
  private tiempo = 0;
  private luzSuave = 1;

  constructor(
    readonly sesion: Sesion,
    private readonly recursos: RecursosMundo,
  ) {
    const r = recursos;
    const entorno = crearEntorno(r.panorama);
    this.texturas = [r.panorama, r.terreno, r.luz, r.detalle, r.asfalto, r.asfaltoN, r.berma, r.bermaN, r.muro, r.muroN, r.ichu, entorno];
    this.escena.environment = entorno;
    this.escena.fog = new Fog(0xb4bcc4, 260, 2300);
    this.cupula = crearCupula(r.panorama);
    this.escena.add(this.cupula);

    this.mundo = new MundoPeru(sesion.pista, r, sesion.ideal);
    this.escena.add(this.mundo.grupo, this.marcas.malla, this.particulas.puntos);

    this.luz.castShadow = true;
    const c = this.luz.shadow.camera;
    Object.assign(c, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 120 });
    c.layers.set(CAPA_SOMBRA);
    this.luz.shadow.mapSize.set(2048, 2048);
    this.luz.shadow.bias = -0.0005;
    this.luz.shadow.normalBias = 0.025;
    this.escena.add(this.luz, this.luz.target);

    const { alturaCg, radioRueda } = sesion.jugador.vehiculo.datos;
    this.auto = new AutoVisual(r.modelo, ['medio', 'alto'], COLORES[0].hex, alturaCg, radioRueda);
    this.flota = new Flota(r.modelo, alturaCg, radioRueda);
    this.escena.add(this.auto.grupo, this.flota.grupo);
    this.control = new ControlCamara(this.camara);
  }

  aplicar(config: ConfigEscena): void {
    this.auto.pintar(config.pintura);
    this.mundo.vegetacion(config.vegetacion);
    this.mundo.objetos(config.objetosExtra);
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

  reiniciar(): void {
    this.control.saltar();
    this.marcas.limpiar();
  }

  preparar(alfa: number, dt: number): void {
    this.tiempo += dt;
    const { sesion, recursos: r } = this;
    const jugador = sesion.jugador;
    this.auto.actualizar(jugador, alfa, this.tiempo);
    const g = this.auto.grupo;
    this.control.actualizar(jugador, this.auto, dt, this.tiempo, (x, z) => alturaTerreno(r.alturas, x, z));

    // El auto entra y sale de la sombra de los cerros con la luz precalculada del relieve.
    const directa = luzEn(r, g.position.x, g.position.z, 0);
    this.luzSuave += (directa - this.luzSuave) * Math.min(1, dt * 7);
    solEnAuto.value = this.luzSuave;
    this.escena.environmentIntensity = 0.5 + 0.42 * this.luzSuave;

    this.camara.getWorldDirection(this.w);
    this.flota.actualizar(sesion, alfa, dt, this.tiempo, this.camara.position, this.mira.copy(this.w), this.luzRival);

    this.marcas.actualizar(jugador, this.auto);
    if (dt > 0) {
      for (let i = 0; i < sesion.activos; i++) if (i === 0 || sesion.autos[i].vehiculo.golpe > 2 || Math.abs(this.sesion.pista.separacion(jugador.vehiculo.ruedas[0].contacto.s, sesion.autos[i].vehiculo.ruedas[0].contacto.s)) < 90) this.particulas.emitir(sesion.autos[i], dt);
      this.particulas.avanzar(dt, this.altoPx, this.luzSuave);
    }
    this.mundo.trazada.uVelocidad.value = jugador.vehiculo.velocidad;
    this.mundo.trazada.uAuto.value.copy(g.position);
    this.mundo.moverObjetos(jugador.vehiculo.ruedas[0].contacto.s);

    this.cupula.position.copy(this.camara.position);
    this.cupula.updateMatrixWorld();
    // La sombra se centra algo por delante del auto y avanza a saltos de un píxel del mapa.
    this.w.set(0, 0, 5).applyQuaternion(g.quaternion).add(g.position);
    const q = 34 / this.luz.shadow.mapSize.x;
    this.luz.target.position.set(Math.round(this.w.x / q) * q, Math.round(this.w.y / q) * q, Math.round(this.w.z / q) * q);
    this.luz.position.copy(this.luz.target.position).addScaledVector(this.sol, 60);
  }
}
