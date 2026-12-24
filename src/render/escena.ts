import { DirectionalLight, Fog, PerspectiveCamera, Scene, type Texture, Vector3 } from 'three';
import type { Sesion } from '../carrera/sesion';
import type { ConfigEscena } from '../rendimiento/escena-config';
import { AutoVisual, COLORES } from './auto';
import { ControlCamara } from './camara';
import { CAPA_SOMBRA } from './capas';
import { crearCupula, crearEntorno } from './cielo';
import { Marcas, Particulas } from './efectos';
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
  readonly autos: AutoVisual[] = [];
  /** Altura del lienzo en píxeles, para el tamaño de las partículas. */
  altoPx = 720;
  private readonly cupula;
  private readonly marcas = new Marcas();
  private readonly particulas = new Particulas();
  private readonly sol = new Vector3(...SOL).normalize();
  private readonly w = new Vector3();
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

    this.mundo = new MundoPeru(sesion.pista, r, sesion.jugador.piloto.limite);
    this.escena.add(this.mundo.grupo, this.marcas.malla, this.particulas.puntos);

    this.luz.castShadow = true;
    const c = this.luz.shadow.camera;
    Object.assign(c, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 120 });
    c.layers.set(CAPA_SOMBRA);
    this.luz.shadow.mapSize.set(2048, 2048);
    this.luz.shadow.bias = -0.0005;
    this.luz.shadow.normalBias = 0.025;
    this.escena.add(this.luz, this.luz.target);

    const cg = sesion.jugador.vehiculo.datos.alturaCg;
    this.autos.push(new AutoVisual(r.modelo, ['medio', 'alto'], COLORES[0].hex, cg));
    this.escena.add(this.autos[0].grupo);
    this.control = new ControlCamara(this.camara);
  }

  /** Los rivales de la prueba de rendimiento se crean solo si hacen falta. */
  private asegurarAutos(n: number): void {
    while (this.autos.length < n) {
      const a = new AutoVisual(this.recursos.modelo, ['bajo'], COLORES[this.autos.length % COLORES.length].hex, this.sesion.jugador.vehiculo.datos.alturaCg);
      this.autos.push(a);
      this.escena.add(a.grupo);
    }
  }

  aplicar(config: ConfigEscena): void {
    this.asegurarAutos(config.autos);
    this.autos.forEach((a, i) => {
      a.grupo.visible = i < config.autos;
      a.pintar(config.pintura);
    });
    this.sesion.activos = config.autos;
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
    for (let i = 0; i < sesion.activos; i++) this.autos[i].actualizar(sesion.autos[i], alfa, this.tiempo);
    const jugador = sesion.jugador;
    const g = this.autos[0].grupo;
    this.control.actualizar(jugador, this.autos[0], dt, this.tiempo, (x, z) => alturaTerreno(r.alturas, x, z));

    // El auto entra y sale de la sombra de los cerros con la luz precalculada del relieve.
    const directa = luzEn(r, g.position.x, g.position.z, 0);
    this.luzSuave += (directa - this.luzSuave) * Math.min(1, dt * 7);
    solEnAuto.value = this.luzSuave;
    this.escena.environmentIntensity = 0.5 + 0.42 * this.luzSuave;

    this.marcas.actualizar(jugador, this.autos[0]);
    if (dt > 0) {
      for (let i = 0; i < sesion.activos; i++) this.particulas.emitir(sesion.autos[i], this.autos[i], dt);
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
