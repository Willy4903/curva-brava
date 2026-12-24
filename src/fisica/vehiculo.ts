import type { DatosAuto } from '../datos/esquemas';
import { DENSIDAD_MAR } from './atmosfera';
import { AGARRE, ARRASTRE, crearContacto, Suelo, type Superficie } from './superficie';

const GRAVEDAD = 9.81;
/** Subpasos internos: la goma y la rueda son rígidas y necesitan más resolución que el chasis. */
const SUBPASOS = 4;

export interface Mandos {
  /** -1 a 1, positivo a la derecha. */
  direccion: number;
  acelerador: number;
  freno: number;
  frenoMano: boolean;
  turbo: boolean;
  /** Pulsos de cambio manual; el vehículo los consume. */
  subir: boolean;
  bajar: boolean;
}

export interface Ayudas {
  abs: boolean;
  traccion: boolean;
  estabilidad: boolean;
  cambioAutomatico: boolean;
  /** 0 a 1: limita el ángulo según la velocidad y ayuda a contravolantear. */
  direccion: number;
}

export function crearMandos(): Mandos {
  return { direccion: 0, acelerador: 0, freno: 0, frenoMano: false, turbo: false, subir: false, bajar: false };
}

export const AYUDAS_COMPLETAS: Readonly<Ayudas> = { abs: true, traccion: true, estabilidad: true, cambioAutomatico: true, direccion: 1 };
export const SIN_AYUDAS: Readonly<Ayudas> = { abs: false, traccion: false, estabilidad: false, cambioAutomatico: true, direccion: 0 };

/** Orden de ruedas: delantera izquierda, delantera derecha, trasera izquierda, trasera derecha. */
export class Rueda {
  /** Posición del anclaje respecto del centro de gravedad. */
  readonly ax: number;
  readonly az: number;
  readonly delantera: boolean;
  /** Velocidad y ángulo de giro. */
  omega = 0;
  giro = 0;
  /** Deformación de la goma en metros; da rigidez en parado y retardo en marcha. */
  u = 0;
  v = 0;
  compresion = 0;
  carga = 0;
  /** Uso del agarre: 1 es el pico, por encima patina. */
  uso = 0;
  /** Velocidad de deslizamiento en m/s, para humo, marcas y sonido. */
  derrape = 0;
  suelo: Suelo = Suelo.Asfalto;
  angulo = 0;
  readonly contacto = crearContacto();

  constructor(ax: number, az: number) {
    this.ax = ax;
    this.az = az;
    this.delantera = az > 0;
  }
}

function acotar(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

/**
 * Cuerpo rígido con cuatro ruedas. Ejes locales: x a la izquierda, y arriba, z adelante.
 * No crea objetos al avanzar y no depende de Three.js ni del navegador.
 */
export class Vehiculo {
  readonly pos = new Float64Array(3);
  /** Cuaternión x, y, z, w. */
  readonly rot = new Float64Array([0, 0, 0, 1]);
  readonly vel = new Float64Array(3);
  readonly angular = new Float64Array(3);
  /** Matriz de rotación por columnas: izquierda, arriba y adelante. */
  readonly m = new Float64Array(9);
  readonly ruedas: readonly Rueda[];

  rpm: number;
  marcha = 1;
  /** Presión del refuerzo de turbo, de 0 a 1, y energía disponible. */
  presion = 0;
  energia = 1;
  /** Combustible de 0 a 1. Sin `consume`, no se gasta. */
  combustible = 1;
  consume = false;
  /** Clima de la pista: agarre del suelo y factor de consumo. */
  clima = 1;
  gasto = 1;
  /** Reducción del arrastre por ir detrás de otro auto, de 0 a 1. */
  rebufo = 0;
  velocidad = 0;
  /** Aceleraciones locales en g: lateral positiva a la izquierda y longitudinal positiva al acelerar. */
  gLateral = 0;
  gLongitudinal = 0;
  /** Golpe más fuerte del último paso, en m/s, y en qué lado ocurrió. */
  golpe = 0;
  roceMuro = 0;
  absActivo = false;
  traccionActiva = false;
  estabilidadActiva = false;
  cambiando = 0;
  /** Carga del motor de 0 a 1, para el sonido. */
  carga = 0;

  private direccion = 0;
  private embragado = true;
  private esperaCambio = 0;
  private readonly fuerza = new Float64Array(3);
  private readonly par = new Float64Array(3);
  private readonly esquina = crearContacto();
  private readonly alturaAnclaje: number;
  private readonly cargaNominal: number;

  constructor(
    readonly datos: DatosAuto,
    public densidad = DENSIDAD_MAR,
  ) {
    const d = datos;
    const zDelante = d.batalla * (1 - d.repartoDelantero);
    const zDetras = -d.batalla * d.repartoDelantero;
    this.ruedas = [new Rueda(d.via / 2, zDelante), new Rueda(-d.via / 2, zDelante), new Rueda(d.via / 2, zDetras), new Rueda(-d.via / 2, zDetras)];
    // Con la suspensión en reposo, el centro de gravedad queda a la altura de los datos.
    this.alturaAnclaje = d.radioRueda + (d.suspension.recorrido - d.suspension.reposo) - d.alturaCg;
    this.cargaNominal = (d.masa * GRAVEDAD) / 4;
    this.rpm = d.motor.ralenti;
    this.actualizarMatriz();
  }

  /** Coloca el auto quieto sobre la superficie, mirando hacia (dx, dz). */
  colocar(x: number, z: number, dx: number, dz: number, superficie: Superficie, pista = 0): void {
    superficie.consultar(x, z, pista, this.esquina);
    const e = this.esquina;
    this.pos[0] = x;
    this.pos[1] = e.altura + this.datos.alturaCg + 0.02;
    this.pos[2] = z;
    // Base ortonormal con la normal del suelo: arriba = n, adelante = dirección proyectada.
    let fx = dx;
    let fy = -(dx * e.nx + dz * e.nz) / e.ny;
    let fz = dz;
    const l = Math.hypot(fx, fy, fz);
    fx /= l;
    fy /= l;
    fz /= l;
    const ix = e.ny * fz - e.nz * fy;
    const iy = e.nz * fx - e.nx * fz;
    const iz = e.nx * fy - e.ny * fx;
    this.cuaternionDesde(ix, iy, iz, e.nx, e.ny, e.nz, fx, fy, fz);
    this.vel.fill(0);
    this.angular.fill(0);
    for (const r of this.ruedas) {
      r.omega = r.u = r.v = r.derrape = r.uso = 0;
      r.compresion = this.datos.suspension.reposo;
      r.contacto.s = pista;
    }
    this.marcha = 1;
    this.rpm = this.datos.motor.ralenti;
    this.direccion = this.presion = this.golpe = this.roceMuro = this.cambiando = this.esperaCambio = 0;
    this.gLateral = this.gLongitudinal = this.velocidad = 0;
    this.actualizarMatriz();
  }

  private cuaternionDesde(a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number): void {
    // Columnas: (a,b,c), (d,e,f), (g,h,i).
    const q = this.rot;
    const t = a + e + i;
    if (t > 0) {
      const s = Math.sqrt(t + 1) * 2;
      q[3] = s / 4;
      q[0] = (f - h) / s;
      q[1] = (g - c) / s;
      q[2] = (b - d) / s;
    } else if (a > e && a > i) {
      const s = Math.sqrt(1 + a - e - i) * 2;
      q[3] = (f - h) / s;
      q[0] = s / 4;
      q[1] = (d + b) / s;
      q[2] = (g + c) / s;
    } else if (e > i) {
      const s = Math.sqrt(1 + e - a - i) * 2;
      q[3] = (g - c) / s;
      q[0] = (d + b) / s;
      q[1] = s / 4;
      q[2] = (h + f) / s;
    } else {
      const s = Math.sqrt(1 + i - a - e) * 2;
      q[3] = (b - d) / s;
      q[0] = (g + c) / s;
      q[1] = (h + f) / s;
      q[2] = s / 4;
    }
  }

  private actualizarMatriz(): void {
    const [x, y, z, w] = this.rot;
    const m = this.m;
    m[0] = 1 - 2 * (y * y + z * z);
    m[1] = 2 * (x * y + z * w);
    m[2] = 2 * (x * z - y * w);
    m[3] = 2 * (x * y - z * w);
    m[4] = 1 - 2 * (x * x + z * z);
    m[5] = 2 * (y * z + x * w);
    m[6] = 2 * (x * z + y * w);
    m[7] = 2 * (y * z - x * w);
    m[8] = 1 - 2 * (x * x + y * y);
  }

  /** Par del motor a plena carga al nivel del mar, en Nm. */
  parMotor(rpm: number): number {
    const c = this.datos.motor.curva;
    if (rpm <= c[0][0]) return c[0][1];
    for (let i = 1; i < c.length; i++) {
      if (rpm <= c[i][0]) return c[i - 1][1] + ((c[i][1] - c[i - 1][1]) * (rpm - c[i - 1][0])) / (c[i][0] - c[i - 1][0]);
    }
    return 0;
  }

  private relacion(): number {
    const c = this.datos.caja;
    if (this.marcha === 0) return 0;
    return (this.marcha < 0 ? -c.reversa : c.marchas[this.marcha - 1]) * c.final;
  }

  avanzar(dt: number, mandos: Mandos, ayudas: Ayudas, superficie: Superficie): void {
    this.golpe = 0;
    this.roceMuro = 0;
    this.absActivo = this.traccionActiva = this.estabilidadActiva = false;
    const vx0 = this.vel[0];
    const vy0 = this.vel[1];
    const vz0 = this.vel[2];
    this.actualizarDireccion(dt, mandos, ayudas);
    this.actualizarTurbo(dt, mandos);
    this.actualizarCaja(dt, mandos, ayudas);
    const h = dt / SUBPASOS;
    for (let i = 0; i < SUBPASOS; i++) this.subpaso(h, mandos, ayudas, superficie);
    this.chocarMuros(superficie);

    const m = this.m;
    this.velocidad = this.vel[0] * m[6] + this.vel[1] * m[7] + this.vel[2] * m[8];
    const ax = (this.vel[0] - vx0) / dt;
    const ay = (this.vel[1] - vy0) / dt;
    const az = (this.vel[2] - vz0) / dt;
    const filtro = Math.min(1, dt * 12);
    this.gLateral += ((ax * m[0] + ay * m[1] + az * m[2]) / GRAVEDAD - this.gLateral) * filtro;
    this.gLongitudinal += ((ax * m[6] + ay * m[7] + az * m[8]) / GRAVEDAD - this.gLongitudinal) * filtro;
  }

  private actualizarDireccion(dt: number, mandos: Mandos, ayudas: Ayudas): void {
    const d = this.datos;
    const m = this.m;
    const adelante = this.vel[0] * m[6] + this.vel[1] * m[7] + this.vel[2] * m[8];
    const izquierda = this.vel[0] * m[0] + this.vel[1] * m[1] + this.vel[2] * m[2];
    const v = Math.abs(adelante);
    const maximo = d.direccion.anguloMaximo;
    // Ángulo que lleva las ruedas delanteras justo al pico de agarre a esta velocidad.
    const util = Math.min(maximo, d.neumatico.derivaPico * 1.12 + Math.atan((d.batalla * 11) / Math.max(20, v * v)));
    const limite = maximo + (util - maximo) * ayudas.direccion;
    let objetivo = -acotar(mandos.direccion, -1, 1) * limite;
    if (ayudas.direccion > 0 && adelante > 5) {
      const deriva = Math.atan2(izquierda, adelante);
      const exceso = Math.abs(deriva) > 0.045 ? deriva - Math.sign(deriva) * 0.045 : 0;
      objetivo += exceso * 0.75 * ayudas.direccion;
    }
    objetivo = acotar(objetivo, -maximo, maximo);
    const paso = (v < 15 ? 4.2 : 3.2) * dt;
    this.direccion += acotar(objetivo - this.direccion, -paso, paso);
    // Geometría Ackermann parcial: la rueda interior gira algo más.
    const t = Math.tan(this.direccion);
    const k = (0.5 * d.via * t) / d.batalla;
    this.ruedas[0].angulo = Math.atan(t / (1 - k * 0.6));
    this.ruedas[1].angulo = Math.atan(t / (1 + k * 0.6));
  }

  private actualizarTurbo(dt: number, mandos: Mandos): void {
    const t = this.datos.turbo;
    const activo = mandos.turbo && this.energia > 0 && mandos.acelerador > 0.3 && this.marcha > 0;
    this.presion += ((activo ? 1 : 0) - this.presion) * Math.min(1, dt / t.retardo);
    if (activo) this.energia = Math.max(0, this.energia - dt / t.duracion);
  }

  private actualizarCaja(dt: number, mandos: Mandos, ayudas: Ayudas): void {
    const c = this.datos.caja;
    this.cambiando = Math.max(0, this.cambiando - dt);
    this.esperaCambio = Math.max(0, this.esperaCambio - dt);
    const n = c.marchas.length;
    if (!ayudas.cambioAutomatico) {
      if (mandos.subir && this.marcha < n) this.cambiar(this.marcha + 1);
      else if (mandos.bajar && this.marcha > -1 && (this.marcha > 1 || Math.abs(this.velocidad) < 2)) this.cambiar(this.marcha - 1);
    } else if (this.marcha === 0) this.cambiar(1);
    else if (this.marcha < 0) {
      // En reversa, el freno acelera hacia atrás y el acelerador frena; al detenerse vuelve a primera.
      if (mandos.acelerador > 0.1 && this.velocidad > -0.8) this.cambiar(1);
    } else {
      if (mandos.freno > 0.3 && mandos.acelerador < 0.1 && this.velocidad < 0.4 && this.esperaCambio === 0) this.cambiar(-1);
      else if (this.cambiando === 0 && this.esperaCambio === 0) {
        const ruedas = Math.abs(this.velocidad) / this.datos.radioRueda;
        const rpmDe = (g: number) => ruedas * c.marchas[g - 1] * c.final * 9.5493;
        const patina = this.ruedas[2].uso > 2.5 || this.ruedas[3].uso > 2.5;
        if (this.marcha < n && this.rpm > c.subir && !patina && rpmDe(this.marcha) > c.subir * 0.93) this.cambiar(this.marcha + 1);
        else if (this.marcha > 1) {
          // Al frenar baja antes, para salir de la curva en la marcha correcta.
          const limite = mandos.freno > 0.2 || mandos.acelerador > 0.7 ? c.bajar + 700 : c.bajar - 700;
          if (rpmDe(this.marcha) < limite && rpmDe(this.marcha - 1) < c.subir * 0.9) this.cambiar(this.marcha - 1);
        }
      }
    }
    mandos.subir = mandos.bajar = false;
  }

  private cambiar(marcha: number): void {
    this.marcha = marcha;
    this.cambiando = this.datos.caja.tiempoCambio;
    this.esperaCambio = 0.32;
  }

  private subpaso(dt: number, mandos: Mandos, ayudas: Ayudas, superficie: Superficie): void {
    const d = this.datos;
    const { pos, vel, angular, m, fuerza, par, ruedas } = this;
    const sus = d.suspension;
    const goma = d.neumatico;
    const radio = d.radioRueda;

    // Aire: densidad según altitud. El arrastre actúa en el centro y la carga en cada eje.
    const rapidez = Math.hypot(vel[0], vel[1], vel[2]);
    const presionDinamica = 0.5 * this.densidad * rapidez;
    const arrastre = presionDinamica * d.aero.cda * (1 - 0.32 * this.rebufo);
    fuerza[0] = -arrastre * vel[0];
    fuerza[1] = -arrastre * vel[1] - d.masa * GRAVEDAD;
    fuerza[2] = -arrastre * vel[2];
    par[0] = par[1] = par[2] = 0;
    const adelante = vel[0] * m[6] + vel[1] * m[7] + vel[2] * m[8];
    const qa = 0.5 * this.densidad * adelante * adelante;

    // En reversa automática los pedales se intercambian.
    const reversa = this.marcha < 0 && ayudas.cambioAutomatico;
    const gas = reversa ? mandos.freno : mandos.acelerador;
    const freno = reversa ? mandos.acelerador : mandos.freno;

    const barraDelante = (ruedas[0].compresion - ruedas[1].compresion) * sus.barra[0];
    const barraDetras = (ruedas[2].compresion - ruedas[3].compresion) * sus.barra[1];
    const parRuedas = this.transmision(dt, gas, ayudas);
    const correccion = ayudas.estabilidad ? this.estabilizar(adelante) : 0;

    for (let i = 0; i < 4; i++) {
      const r = ruedas[i];
      const eje = r.delantera ? 0 : 1;
      const izquierda = (i & 1) === 0;
      const lx = r.ax;
      const ly = this.alturaAnclaje;
      const lz = r.az;
      const px = pos[0] + m[0] * lx + m[3] * ly + m[6] * lz;
      const py = pos[1] + m[1] * lx + m[4] * ly + m[7] * lz;
      const pz = pos[2] + m[2] * lx + m[5] * ly + m[8] * lz;
      const c = r.contacto;
      superficie.consultar(px, pz, c.s, c);
      r.suelo = c.suelo;
      const { nx, ny, nz } = c;
      const alineado = Math.max(0.2, m[3] * nx + m[4] * ny + m[5] * nz);
      const distancia = ((py - c.altura) * ny) / alineado;
      const comp = sus.recorrido - (distancia - radio);

      // Punto de contacto respecto del centro de gravedad.
      const rx = px - m[3] * distancia - pos[0];
      const ry = py - m[4] * distancia - pos[1];
      const rz = pz - m[5] * distancia - pos[2];
      const vx = vel[0] + angular[1] * rz - angular[2] * ry;
      const vy = vel[1] + angular[2] * rx - angular[0] * rz;
      const vz = vel[2] + angular[0] * ry - angular[1] * rx;

      let normal = 0;
      if (comp > 0) {
        const velComp = -(vx * nx + vy * ny + vz * nz);
        normal = sus.rigidez[eje] * comp + sus.amortiguacion[eje] * velComp * (velComp > 0 ? 0.8 : 1.2);
        normal += (eje === 0 ? barraDelante : barraDetras) * (izquierda ? 1 : -1);
        // Tope progresivo: evita que el chasis atraviese el suelo.
        const tope = comp - sus.recorrido * 0.82;
        if (tope > 0) normal += 260000 * tope + 9000 * Math.max(0, velComp);
        normal = Math.max(0, normal);
      }
      r.compresion = Math.max(0, comp);
      r.carga = normal;

      // Direcciones de la goma proyectadas sobre el suelo.
      const sen = Math.sin(r.angulo);
      const cos = Math.cos(r.angulo);
      let fx = m[0] * sen + m[6] * cos;
      let fy = m[1] * sen + m[7] * cos;
      let fz = m[2] * sen + m[8] * cos;
      const fn = fx * nx + fy * ny + fz * nz;
      fx -= fn * nx;
      fy -= fn * ny;
      fz -= fn * nz;
      const fl = 1 / Math.hypot(fx, fy, fz);
      fx *= fl;
      fy *= fl;
      fz *= fl;
      const sx = ny * fz - nz * fy;
      const sy = nz * fx - nx * fz;
      const sz = nx * fy - ny * fx;
      const vLong = vx * fx + vy * fy + vz * fz;
      const vLat = vx * sx + vy * sy + vz * sz;

      const desLong = r.omega * radio - vLong;
      const desLat = -vLat;
      const rodando = Math.abs(vLong);
      const LONG = 0.24;
      const LAT = 0.34;
      r.u = (r.u + desLong * dt) / (1 + (rodando * dt) / LONG);
      r.v = (r.v + desLat * dt) / (1 + (rodando * dt) / LAT);
      let kx = r.u / LONG / goma.deslizamientoPico;
      let ky = r.v / LAT / goma.derivaPico;
      let uso = Math.hypot(kx, ky);
      if (uso > 5) {
        const e = 5 / uso;
        r.u *= e;
        r.v *= e;
        kx *= e;
        ky *= e;
        uso = 5;
      }
      if (normal <= 0) r.u = r.v = 0;

      const sensibilidad = 1 - goma.sensibilidadCarga * (normal / this.cargaNominal - 1);
      const mu = goma.agarre[eje] * this.clima * AGARRE[c.suelo] * Math.max(0.55, sensibilidad);
      const maxima = mu * normal;
      const B = Math.tan(Math.PI / (2 * goma.forma));
      const curva = uso > 1e-6 ? (Math.sin(goma.forma * Math.atan(B * uso)) / uso) * maxima : 0;
      let longitudinal = curva * kx;
      let transversal = curva * ky;
      // Casi parado, la goma se comporta como resorte: sin amortiguar, el auto temblaría.
      const lento = 1 - rodando / 3;
      if (lento > 0) {
        longitudinal += desLong * 2600 * lento;
        transversal += desLat * 2600 * lento;
        const total = Math.hypot(longitudinal, transversal);
        if (total > maxima) {
          longitudinal *= maxima / total;
          transversal *= maxima / total;
        }
      }
      r.uso = normal > 0 ? uso : 0;
      r.derrape = normal > 0 && uso > 1 ? Math.hypot(desLong, desLat) : 0;

      // Giro de la rueda: motor y goma primero; el freno solo puede detenerla, nunca invertirla.
      let motriz = r.delantera ? 0 : parRuedas[i - 2];
      const inercia = d.inerciaRueda + (r.delantera ? 0 : this.inerciaReflejada);
      if (ayudas.traccion && !r.delantera && motriz > 0 && kx > 1.05 && rapidez > 0.5) {
        motriz *= Math.max(0.05, 1 - (kx - 1.05) * 1.6);
        this.traccionActiva = true;
      }
      r.omega += ((motriz - longitudinal * radio) / inercia) * dt;
      let frenado = freno * d.frenos.parMaximo * (r.delantera ? d.frenos.repartoDelantero : 1 - d.frenos.repartoDelantero) * 0.5;
      if (ayudas.abs && frenado > 0 && rodando > 2.5 && kx < -1) {
        frenado *= Math.max(0, 1 + (kx + 1) * 2.4);
        this.absActivo = true;
      }
      if (mandos.frenoMano && !r.delantera) frenado += d.frenos.mano * 0.5;
      // Corrección de estabilidad: frena una rueda delantera para enderezar el auto.
      if (r.delantera && correccion !== 0 && izquierda === correccion > 0) frenado += Math.abs(correccion);
      frenado += normal * radio * (goma.rodadura + ARRASTRE[c.suelo]);
      const quita = (frenado / inercia) * dt;
      r.omega = Math.abs(r.omega) <= quita ? 0 : r.omega - Math.sign(r.omega) * quita;
      r.giro += r.omega * dt;

      const ax = nx * normal + fx * longitudinal + sx * transversal;
      const ay = ny * normal + fy * longitudinal + sy * transversal;
      const az = nz * normal + fz * longitudinal + sz * transversal;
      const carga = (qa * d.aero.cla[eje]) / 2;
      fuerza[0] += ax - m[3] * carga;
      fuerza[1] += ay - m[4] * carga;
      fuerza[2] += az - m[5] * carga;
      par[0] += ry * az - rz * ay;
      par[1] += rz * ax - rx * az;
      par[2] += rx * ay - ry * ax;
      // La carga aerodinámica también cabecea el auto según el eje donde actúa.
      const bx = m[6] * lz;
      const by = m[7] * lz;
      const bz = m[8] * lz;
      par[0] -= (by * m[5] - bz * m[4]) * carga;
      par[1] -= (bz * m[3] - bx * m[5]) * carga;
      par[2] -= (bx * m[4] - by * m[3]) * carga;
    }

    vel[0] += (fuerza[0] / d.masa) * dt;
    vel[1] += (fuerza[1] / d.masa) * dt;
    vel[2] += (fuerza[2] / d.masa) * dt;
    this.girar(dt);
    pos[0] += vel[0] * dt;
    pos[1] += vel[1] * dt;
    pos[2] += vel[2] * dt;
  }

  /** Integra la rotación en ejes locales, donde la inercia es diagonal. */
  private girar(dt: number): void {
    const { angular: w, par: t, m, rot: q } = this;
    const [ix, iy, iz] = this.datos.inercia;
    let a = w[0] * m[0] + w[1] * m[1] + w[2] * m[2];
    let b = w[0] * m[3] + w[1] * m[4] + w[2] * m[5];
    let c = w[0] * m[6] + w[1] * m[7] + w[2] * m[8];
    const ta = t[0] * m[0] + t[1] * m[1] + t[2] * m[2];
    const tb = t[0] * m[3] + t[1] * m[4] + t[2] * m[5];
    const tc = t[0] * m[6] + t[1] * m[7] + t[2] * m[8];
    const na = a + ((ta - (iz - iy) * b * c) / ix) * dt;
    const nb = b + ((tb - (ix - iz) * c * a) / iy) * dt;
    const nc = c + ((tc - (iy - ix) * a * b) / iz) * dt;
    const freno = 1 - 0.05 * dt;
    a = na * freno;
    b = nb * freno;
    c = nc * freno;
    w[0] = m[0] * a + m[3] * b + m[6] * c;
    w[1] = m[1] * a + m[4] * b + m[7] * c;
    w[2] = m[2] * a + m[5] * b + m[8] * c;
    const h = dt / 2;
    const [x, y, z, s] = q;
    q[0] = x + h * (w[0] * s + w[1] * z - w[2] * y);
    q[1] = y + h * (w[1] * s + w[2] * x - w[0] * z);
    q[2] = z + h * (w[2] * s + w[0] * y - w[1] * x);
    q[3] = s - h * (w[0] * x + w[1] * y + w[2] * z);
    const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]);
    q[0] *= l;
    q[1] *= l;
    q[2] *= l;
    q[3] *= l;
    this.actualizarMatriz();
  }

  private inerciaReflejada = 0;
  private readonly parEjes = new Float64Array(2);

  /** Motor, embrague, caja y diferencial. Devuelve el par de cada rueda trasera. */
  private transmision(dt: number, gas: number, ayudas: Ayudas): Float64Array {
    const d = this.datos;
    const motor = d.motor;
    const izq = this.ruedas[2];
    const der = this.ruedas[3];
    const relacion = this.relacion();
    const eje = (izq.omega + der.omega) / 2;
    const rpmRuedas = eje * relacion * 9.5493;
    const aire = this.densidad / DENSIDAD_MAR;
    const abierto = this.cambiando > 0 || relacion === 0;
    const entrega = abierto ? 0 : gas;

    // El embrague patina mientras las ruedas no alcanzan el régimen de salida.
    const salida = motor.ralenti + (motor.salida - motor.ralenti) * entrega;
    this.embragado = !abierto && rpmRuedas > salida;
    const objetivo = this.embragado ? rpmRuedas : abierto ? Math.max(motor.ralenti, Math.abs(rpmRuedas)) : Math.max(salida, rpmRuedas);
    this.rpm += (objetivo - this.rpm) * Math.min(1, dt * (this.embragado ? 90 : 14));

    let par = this.parMotor(this.rpm) * aire * (1 + d.turbo.refuerzo * this.presion * acotar((this.rpm - 1800) / 1500, 0, 1));
    par *= entrega;
    if (this.consume) {
      const potencia = par * Math.max(0, this.rpm) * 0.10472;
      this.combustible = Math.max(0, this.combustible - ((potencia * (1 + 0.55 * this.presion) + 9000) * this.gasto * dt) / (d.motor.tanque * 1e6));
      // Reserva: sin combustible solo queda empuje para llegar despacio a la recarga.
      if (this.combustible === 0) par *= eje * d.radioRueda < 12.5 ? 0.45 : 0;
    }
    // Corte de inyección suave en el límite.
    par *= acotar((motor.corte + 120 - this.rpm) / 120, 0, 1);
    if (this.embragado) par -= motor.frenoMotor * (1 - entrega) * (this.rpm / motor.corte);
    this.carga += (gas - this.carga) * Math.min(1, dt * 20);
    this.inerciaReflejada = this.embragado ? (motor.inercia * relacion * relacion) / 2 : 0;
    if (!ayudas.traccion && entrega > 0.9 && !this.embragado) par *= 1.05;

    const total = abierto ? 0 : par * relacion * motor.eficiencia;
    const diferencia = izq.omega - der.omega;
    const tope = d.diferencial.precarga + Math.abs(total) * d.diferencial.bloqueo;
    const bloqueo = acotar(diferencia * 160, -tope, tope) / 2;
    this.parEjes[0] = total / 2 - bloqueo;
    this.parEjes[1] = total / 2 + bloqueo;
    return this.parEjes;
  }

  /** Par de freno correctivo: positivo frena la delantera izquierda. */
  private estabilizar(adelante: number): number {
    if (adelante < 8) return 0;
    const d = this.datos;
    const m = this.m;
    const giro = this.angular[0] * m[3] + this.angular[1] * m[4] + this.angular[2] * m[5];
    const agarre = (d.neumatico.agarre[0] * this.clima * AGARRE[this.ruedas[0].suelo] * GRAVEDAD) / adelante;
    const pedido = acotar((adelante * Math.tan(this.direccion)) / (d.batalla * (1 + 0.0022 * adelante * adelante)), -agarre, agarre);
    const error = giro - pedido;
    const margen = 0.16;
    // Solo corrige el sobreviraje: cuando gira más de lo pedido o en sentido contrario.
    if (Math.abs(error) < margen || Math.sign(error) !== Math.sign(giro)) return 0;
    this.estabilidadActiva = true;
    const par = Math.min(2600, (Math.abs(error) - margen) * 7000);
    // Si gira de más a la izquierda, frenar la delantera derecha lo endereza.
    return giro > 0 ? -par : par;
  }

  /** Impulso en las cuatro esquinas. El muro es un semiespacio, así que no se puede atravesar. */
  private chocarMuros(superficie: Superficie): void {
    const { pos, vel, angular, m, datos: d, esquina: e } = this;
    const medio = d.medidas[0] / 2;
    const largo = d.medidas[2] / 2;
    for (let i = 0; i < 4; i++) {
      const lx = i & 1 ? -medio : medio;
      const lz = i & 2 ? -largo : largo;
      const rx = m[0] * lx + m[6] * lz;
      const ry = m[1] * lx + m[7] * lz;
      const rz = m[2] * lx + m[8] * lz;
      superficie.consultar(pos[0] + rx, pos[2] + rz, this.ruedas[i & 2 ? 2 : 0].contacto.s, e);
      if (e.muro <= 0) continue;
      pos[0] += e.mx * e.muro;
      pos[2] += e.mz * e.muro;
      const vx = vel[0] + angular[1] * rz - angular[2] * ry;
      const vz = vel[2] + angular[0] * ry - angular[1] * rx;
      const contra = vx * e.mx + vz * e.mz;
      if (contra >= 0) continue;
      const brazo = rz * e.mx - rx * e.mz;
      const masa = 1 / (1 / d.masa + (brazo * brazo) / d.inercia[1]);
      const impulso = -contra * 1.12 * masa;
      // Fricción contra el muro: frena el roce sin clavar el auto.
      const tx = -e.mz;
      const tz = e.mx;
      const desliza = vx * tx + vz * tz;
      const brazoT = rz * tx - rx * tz;
      const masaT = 1 / (1 / d.masa + (brazoT * brazoT) / d.inercia[1]);
      const roce = acotar(-desliza * masaT, -impulso * 0.22, impulso * 0.22);
      const jx = e.mx * impulso + tx * roce;
      const jz = e.mz * impulso + tz * roce;
      vel[0] += jx / d.masa;
      vel[2] += jz / d.masa;
      angular[1] += (rz * jx - rx * jz) / d.inercia[1];
      this.golpe = Math.max(this.golpe, -contra);
      this.roceMuro = Math.max(this.roceMuro, Math.abs(desliza));
    }
  }
}
