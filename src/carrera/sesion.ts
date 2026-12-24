import { Pista } from '../circuito/pista';
import { calcularTrazada, curvaturaDe, perfilVelocidad } from '../circuito/trazada';
import type { DatosAuto, DatosCircuito } from '../datos/esquemas';
import { densidadAire } from '../fisica/atmosfera';
import { chocarAutos } from '../fisica/choques';
import { DT_FISICA } from '../fisica/paso-fijo';
import { Suelo } from '../fisica/superficie';
import { type Ayudas, AYUDAS_COMPLETAS, crearMandos, type Mandos, Vehiculo } from '../fisica/vehiculo';
import { CARACTER, type Dificultad, Rival, type Visible } from '../ia/rival';
import { crearAleatorio } from '../nucleo/aleatorio';
import { limitarEnCarril, recargarCombustible } from './combustible';
import { Cronometro, type Evento } from './cronometro';
import { recargarTurbo } from './turbo';

export const PARTICIPANTES = 10;
export const VUELTAS_CARRERA = 5;
const METROS_MARCA = 20;

/** Pilotos ficticios. El primer puesto de la lista es el jugador. */
export const PILOTOS = ['Tú', 'Inti Sarmiento', 'Lena Vogt', 'Kenji Arao', 'Mara Oduya', 'Tomás Rivas', 'Nadia Belkor', 'Óscar Lindahl', 'Yara Montes', 'Dario Falk'] as const;

export type TipoSesion = 'carrera' | 'contrarreloj';

/** Un auto en la sesión: física, mandos, tiempos y estado en los dos últimos pasos para interpolar el dibujo. */
export class AutoEnPista {
  readonly mandos: Mandos = crearMandos();
  readonly previaPos = new Float64Array(3);
  readonly previaRot = new Float64Array(4);
  cronometro: Cronometro;
  rival!: Rival;
  /** Puesto actual, desde 1. */
  puesto = 1;
  /** Tiempo total de carrera al terminar; -1 mientras corre. */
  final = -1;
  recargando = false;
  /** Segundos detenido fuera del carril de recarga. */
  detenido = 0;
  /** Momento en que pasó por cada tramo de la carrera, para medir diferencias en segundos. */
  readonly marcas: Float64Array;
  ultimaMarca = -1;

  constructor(
    readonly indice: number,
    readonly vehiculo: Vehiculo,
    pista: Pista,
    /** El jugador conduce con sus mandos; los demás, con la IA. */
    public automatico: boolean,
  ) {
    this.cronometro = new Cronometro(pista.longitud, pista.datos.sectores);
    this.marcas = new Float64Array(Math.ceil((pista.longitud * VUELTAS_CARRERA) / METROS_MARCA) + 1);
  }

  get nombre(): string {
    return PILOTOS[this.indice];
  }

  recordar(): void {
    this.previaPos.set(this.vehiculo.pos);
    this.previaRot.set(this.vehiculo.rot);
  }
}

/** Une física, pista, rivales y reglas. No conoce el render ni el navegador. */
export class Sesion {
  readonly pista: Pista;
  readonly autos: AutoEnPista[] = [];
  /** Orden de carrera: el primero es el líder. */
  readonly orden: AutoEnPista[] = [];
  readonly trazada: Float64Array;
  /** Velocidad de referencia en cada punto, para la línea de ayuda. */
  readonly ideal: Float64Array;
  ayudas: Ayudas = { ...AYUDAS_COMPLETAS };
  tipo: TipoSesion = 'contrarreloj';
  /** Segundos que faltan para la partida; los autos están retenidos. */
  cuenta = 0;
  /** Tiempo desde la largada. */
  tiempo = 0;
  /** Último evento de cronómetro del jugador sin atender por la interfaz. */
  evento: Evento = 'nada';
  /** Mayor golpe del jugador desde la última lectura, en m/s. */
  golpe = 0;
  private atascado = 0;
  private readonly visibles: Visible[] = [];
  private readonly curvatura: Float64Array;

  constructor(
    datosAuto: DatosAuto,
    readonly circuito: DatosCircuito,
  ) {
    this.pista = new Pista(circuito);
    const densidad = densidadAire(circuito.altitud, circuito.temperatura);
    this.trazada = calcularTrazada(this.pista);
    this.curvatura = curvaturaDe(this.pista, this.trazada);
    this.ideal = perfilVelocidad(this.pista, this.curvatura, datosAuto, densidad, 0.9);
    for (let i = 0; i < PARTICIPANTES; i++) {
      const v = new Vehiculo(datosAuto, densidad);
      v.clima = circuito.agarre;
      v.gasto = circuito.consumo;
      this.autos.push(new AutoEnPista(i, v, this.pista, true));
    }
    this.preparar('contrarreloj', 'pro', 1);
  }

  /** Autos que se simulan; el primero es el del jugador. */
  get activos(): number {
    return this.visibles.length;
  }

  get jugador(): AutoEnPista {
    return this.autos[0];
  }

  /** Cronómetro del jugador. */
  get cronometro(): Cronometro {
    return this.jugador.cronometro;
  }

  /** Deja todo listo para largar. La misma semilla repite la misma carrera. */
  preparar(tipo: TipoSesion, dificultad: Dificultad, semilla: number, participantes = tipo === 'carrera' ? PARTICIPANTES : 1): void {
    const { pista } = this;
    this.tipo = tipo;
    this.visibles.length = 0;
    for (let i = 0; i < participantes; i++) this.visibles.push({ s: 0, lateral: 0, velocidad: 0, enRecarga: false });
    const azar = crearAleatorio(semilla);
    const base = CARACTER[dificultad];
    this.orden.length = 0;
    for (const [i, a] of this.autos.entries()) {
      // Los mejores largan adelante; el jugador, al final.
      const puesto = i === 0 ? participantes - 1 : i - 1;
      const nivel = i === 0 ? 0 : 1 - (i - 1) / 8;
      const ritmo = base.ritmo * (0.955 + 0.06 * nivel + (azar() - 0.5) * 0.02);
      a.rival = new Rival(pista, this.trazada, perfilVelocidad(pista, this.curvatura, a.vehiculo.datos, a.vehiculo.densidad, ritmo), { ...base, ritmo, agresividad: Math.min(1, base.agresividad * (0.8 + azar() * 0.4)) }, crearAleatorio(Math.floor(azar() * 1e9)));
      a.cronometro = new Cronometro(pista.longitud, this.circuito.sectores);
      const lateral = participantes === 1 ? 0 : puesto % 2 ? -2.5 : 2.5;
      this.colocar(a, pista.longitud - 13 - puesto * 8.2, lateral);
      a.rival.reiniciar(lateral);
      Object.assign(a.mandos, crearMandos());
      Object.assign(a, { final: -1, detenido: 0, recargando: false, ultimaMarca: -1, puesto: puesto + 1 });
      Object.assign(a.vehiculo, { energia: 1, combustible: 1, consume: tipo === 'carrera', rebufo: 0 });
      if (i < participantes) this.orden.push(a);
    }
    this.orden.sort((a, b) => a.puesto - b.puesto);
    this.tiempo = this.atascado = this.golpe = 0;
    this.evento = 'nada';
  }

  colocar(a: AutoEnPista, s: number, lateral: number): void {
    const p = this.pista;
    const q = p.normalizar(s);
    a.vehiculo.colocar(p.valor(p.x, q) + p.valor(p.tz, q) * lateral, p.valor(p.z, q) - p.valor(p.tx, q) * lateral, p.valor(p.tx, q), p.valor(p.tz, q), p, q);
    a.recordar();
  }

  /** Devuelve un auto a la pista, en el lugar libre más cercano. Anula la vuelta en curso. */
  reubicar(a: AutoEnPista = this.jugador): void {
    const p = this.pista;
    let s = a.vehiculo.ruedas[0].contacto.s;
    for (let k = 0; k < 12; k++) {
      const libre = this.autos.every((o, i) => o === a || i >= this.activos || Math.abs(p.separacion(s, o.vehiculo.ruedas[0].contacto.s)) > 7);
      if (libre) break;
      s = p.normalizar(s - 5);
    }
    this.colocar(a, s, 0);
    a.rival.reiniciar(0);
    a.cronometro.anular();
    a.detenido = 0;
    if (a === this.jugador) this.atascado = 0;
  }

  /** Verdadero cuando el jugador ya cumplió sus vueltas. */
  get terminada(): boolean {
    return this.tipo === 'carrera' && this.jugador.final >= 0;
  }

  paso(): void {
    const { pista: p, autos, visibles, activos } = this;
    const dt = DT_FISICA;
    this.cuenta = Math.max(0, this.cuenta - dt);
    const retenido = this.cuenta > 0;
    if (!retenido) this.tiempo += dt;

    for (let i = 0; i < activos; i++) {
      const v = autos[i].vehiculo;
      const c = v.ruedas[0].contacto;
      const d = v.ruedas[3].contacto;
      const o = visibles[i];
      o.s = c.s;
      // Promedio de dos ruedas opuestas: posición lateral del centro del auto.
      o.lateral = (c.lateral + d.lateral) / 2;
      o.velocidad = v.velocidad;
      o.enRecarga = c.recarga || d.recarga;
    }

    for (let i = 0; i < activos; i++) {
      const a = autos[i];
      const v = a.vehiculo;
      const o = visibles[i];
      a.recordar();
      if (a.automatico && !retenido) {
        a.rival.vueltasRestantes = this.tipo === 'carrera' ? VUELTAS_CARRERA - a.cronometro.vueltas : 99;
        a.rival.conducir(v, a.mandos, o.s, o.lateral, a.cronometro.vueltas, visibles, i, dt);
        // Terminada la carrera, sigue despacio para no estorbar.
        if (a.final >= 0) {
          a.mandos.turbo = false;
          if (v.velocidad > 26) a.mandos.acelerador = 0;
        }
      }
      if (o.enRecarga && !retenido) limitarEnCarril(v, a.mandos);
      const { frenoMano, freno } = a.mandos;
      if (retenido) {
        a.mandos.frenoMano = true;
        a.mandos.freno = 0;
      }
      this.aplicarRebufo(i, dt);
      v.avanzar(dt, a.mandos, i === 0 && !a.automatico ? this.ayudas : AYUDAS_COMPLETAS, p);
      if (retenido) {
        // Retenido en la parrilla: el motor puede acelerar, pero el auto no se mueve.
        v.vel[0] = v.vel[2] = 0;
        a.mandos.frenoMano = frenoMano;
        a.mandos.freno = freno;
      }
      recargarTurbo(v, dt);
      a.recargando = v.consume && recargarCombustible(v, o.enRecarga, dt);
    }

    for (let i = 0; i < activos; i++) for (let j = i + 1; j < activos; j++) chocarAutos(autos[i].vehiculo, autos[j].vehiculo);

    if (!retenido) for (let i = 0; i < activos; i++) this.vigilar(autos[i], visibles[i], dt);
    this.golpe = Math.max(this.golpe, this.jugador.vehiculo.golpe);
    this.ordenar();
  }

  /** Detrás de otro auto hay menos aire: más velocidad y algo de turbo. */
  private aplicarRebufo(i: number, dt: number): void {
    const { visibles, activos, pista: p } = this;
    const yo = visibles[i];
    let mejor = 0;
    if (yo.velocidad > 20) {
      for (let j = 0; j < activos; j++) {
        if (j === i || Math.abs(visibles[j].lateral - yo.lateral) > 1.7) continue;
        const d = p.separacion(yo.s, visibles[j].s);
        if (d > 4 && d < 32) mejor = Math.max(mejor, 1 - (d - 4) / 28);
      }
    }
    const v = this.autos[i].vehiculo;
    v.rebufo += (mejor - v.rebufo) * Math.min(1, dt * 3);
    if (v.rebufo > 0.2 && v.presion < 0.2) v.energia = Math.min(1, v.energia + 0.055 * v.rebufo * dt);
  }

  private vigilar(a: AutoEnPista, o: Visible, dt: number): void {
    const v = a.vehiculo;
    let fuera = true;
    for (let i = 0; i < 4; i++) if (v.ruedas[i].suelo !== Suelo.Tierra && v.ruedas[i].suelo !== Suelo.Cesped) fuera = false;
    const e = a.cronometro.avanzar(dt, v.ruedas[0].contacto.s, fuera);
    if (a === this.jugador && e !== 'nada') this.evento = e;
    const marca = Math.min(a.marcas.length - 1, Math.floor(a.cronometro.distancia / METROS_MARCA));
    while (a.ultimaMarca < marca) a.marcas[++a.ultimaMarca] = this.tiempo;
    if (e === 'vuelta' && this.tipo === 'carrera' && a.final < 0 && a.cronometro.vueltas >= VUELTAS_CARRERA) {
      a.final = this.tiempo;
      a.vehiculo.consume = false;
      // El jugador entrega el auto al piloto automático para la vuelta de regreso.
      a.automatico = true;
    }
    a.detenido = Math.abs(v.velocidad) < 1 && !o.enRecarga ? a.detenido + dt : 0;
    const volcado = v.m[4] < 0.35;
    if (a === this.jugador) {
      this.atascado = volcado ? this.atascado + dt : 0;
      if (this.atascado > 2) this.reubicar();
      else if (a.automatico && a.detenido > 4) this.reubicar();
    } else if (volcado || a.detenido > 3.5) this.reubicar(a);
  }

  /** Segundos que separan a dos autos, medidos en el último punto por el que pasó el de atrás. NaN si aún no hay datos. */
  diferencia(delante: AutoEnPista, detras: AutoEnPista): number {
    const m = Math.min(delante.ultimaMarca, detras.ultimaMarca);
    return m < 0 ? NaN : detras.marcas[m] - delante.marcas[m];
  }

  private ordenar(): void {
    const { orden } = this;
    // Inserción: casi siempre ya está ordenado y no crea objetos.
    for (let i = 1; i < orden.length; i++) {
      const a = orden[i];
      let j = i - 1;
      while (j >= 0 && this.vaDelante(a, orden[j])) {
        orden[j + 1] = orden[j];
        j--;
      }
      orden[j + 1] = a;
    }
    for (let i = 0; i < orden.length; i++) orden[i].puesto = i + 1;
  }

  private vaDelante(a: AutoEnPista, b: AutoEnPista): boolean {
    if (a.final >= 0 || b.final >= 0) return b.final < 0 || (a.final >= 0 && a.final < b.final);
    return a.cronometro.distancia > b.cronometro.distancia;
  }
}
