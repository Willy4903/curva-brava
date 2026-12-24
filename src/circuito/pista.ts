import type { DatosCircuito } from '../datos/esquemas';
import { type Contacto, crearContacto, Suelo, type Superficie } from '../fisica/superficie';

/**
 * Catmull-Rom centrípeta: con puntos muy juntos en las herraduras no forma lazos ni se pasa de largo.
 * `salida` recibe x, z y altura.
 */
function centripeta(puntos: readonly (readonly number[])[], j: number, u: number, salida: Float64Array): void {
  const k = puntos.length;
  const [p0, p1, p2, p3] = [puntos[(j + k - 1) % k], puntos[j % k], puntos[(j + 1) % k], puntos[(j + 2) % k]];
  const nudo = (a: readonly number[], b: readonly number[]) => Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1]));
  const t1 = nudo(p0, p1);
  const t2 = t1 + nudo(p1, p2);
  const t3 = t2 + nudo(p2, p3);
  const t = t1 + (t2 - t1) * u;
  for (let e = 0; e < 3; e++) {
    const a1 = (p0[e] * (t1 - t) + p1[e] * t) / t1;
    const a2 = (p1[e] * (t2 - t) + p2[e] * (t - t1)) / (t2 - t1);
    const a3 = (p2[e] * (t3 - t) + p3[e] * (t - t2)) / (t3 - t2);
    const b1 = (a1 * (t2 - t) + a2 * t) / t2;
    const b2 = (a2 * (t3 - t) + a3 * (t - t1)) / (t3 - t1);
    salida[e] = (b1 * (t2 - t) + b2 * (t - t1)) / (t2 - t1);
  }
}

/** Media móvil circular repetida: se aproxima a un filtro gaussiano. */
function suavizar(datos: Float64Array, radio: number, veces: number): void {
  const n = datos.length;
  const copia = new Float64Array(n);
  for (let k = 0; k < veces; k++) {
    copia.set(datos);
    let suma = 0;
    for (let j = -radio; j <= radio; j++) suma += copia[(j + n) % n];
    for (let i = 0; i < n; i++) {
      datos[i] = suma / (2 * radio + 1);
      suma += copia[(i + radio + 1) % n] - copia[(i - radio + n) % n];
    }
  }
}

export const ANCHO_PIANO = 1.1;
/** Franja entre la pista y el carril de recarga. */
export const SEPARADOR = 0.9;
const TRANSICION = 42;

/** Bacheo leve y continuo; en tierra es más fuerte. */
function rugosidad(x: number, z: number): number {
  return Math.sin(x * 1.7 + z * 0.6) * Math.sin(z * 1.9 - x * 0.4);
}

/**
 * Pista cerrada con ancho, peralte, pianos, escapatorias y muros.
 * Lateral positivo a la izquierda del sentido de marcha. No usa Three.js ni el DOM.
 */
export class Pista implements Superficie {
  readonly longitud: number;
  readonly n: number;
  /** Separación entre muestras en metros. */
  readonly ds: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly z: Float64Array;
  readonly tx: Float64Array;
  readonly tz: Float64Array;
  /** Pendiente longitudinal, y curvatura con signo (positiva si gira a la izquierda). */
  readonly pendiente: Float64Array;
  readonly curvatura: Float64Array;
  /** Tangente del peralte: positiva si el borde izquierdo está más alto. */
  readonly peralte: Float64Array;
  /** Distancia del eje al muro, a cada lado. */
  readonly muroIzq: Float64Array;
  readonly muroDer: Float64Array;
  /** Presencia de piano a cada lado, de 0 a 1. */
  readonly pianoIzq: Float64Array;
  readonly pianoDer: Float64Array;
  readonly medio: number;
  /** Apertura del carril de recarga, de 0 a 1. */
  readonly carril: Float64Array;

  constructor(readonly datos: DatosCircuito) {
    const p = datos.puntos;
    const k = p.length;
    const finos = k * 80;
    const fx = new Float64Array(finos + 1);
    const fy = new Float64Array(finos + 1);
    const fz = new Float64Array(finos + 1);
    const recorrido = new Float64Array(finos + 1);
    const punto = new Float64Array(3);
    for (let i = 0; i <= finos; i++) {
      centripeta(p, Math.floor(i / 80), (i % 80) / 80, punto);
      fx[i] = punto[0];
      fz[i] = punto[1];
      fy[i] = punto[2];
      if (i > 0) recorrido[i] = recorrido[i - 1] + Math.hypot(fx[i] - fx[i - 1], fz[i] - fz[i - 1]);
    }
    const n = Math.round(recorrido[finos] / 2);
    this.n = n;
    const crear = () => new Float64Array(n);
    this.x = crear();
    this.y = crear();
    this.z = crear();
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = (i / n) * recorrido[finos];
      while (recorrido[j + 1] < s) j++;
      const f = (s - recorrido[j]) / (recorrido[j + 1] - recorrido[j]);
      this.x[i] = fx[j] + (fx[j + 1] - fx[j]) * f;
      this.y[i] = fy[j] + (fy[j + 1] - fy[j]) * f;
      this.z[i] = fz[j] + (fz[j + 1] - fz[j]) * f;
    }
    // El suavizado quita los quiebres de curvatura en los puntos de control.
    suavizar(this.x, 3, 2);
    suavizar(this.z, 3, 2);
    suavizar(this.y, 9, 3);
    let total = 0;
    for (let i = 0; i < n; i++) total += Math.hypot(this.x[(i + 1) % n] - this.x[i], this.z[(i + 1) % n] - this.z[i]);
    this.longitud = total;
    this.ds = total / n;

    this.tx = crear();
    this.tz = crear();
    this.pendiente = crear();
    this.curvatura = crear();
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      const dx = this.x[b] - this.x[a];
      const dz = this.z[b] - this.z[a];
      const l = Math.hypot(dx, dz);
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
      this.pendiente[i] = (this.y[b] - this.y[a]) / l;
    }
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      // Con x a la izquierda de z, girar a la izquierda aumenta x: signo del producto cruzado.
      this.curvatura[i] = (this.tz[a] * this.tx[b] - this.tx[a] * this.tz[b]) / (2 * this.ds);
    }
    suavizar(this.curvatura, 3, 2);

    this.medio = datos.ancho / 2;
    this.peralte = crear();
    this.muroIzq = crear();
    this.muroDer = crear();
    this.pianoIzq = crear();
    this.pianoDer = crear();
    for (let i = 0; i < n; i++) {
      const c = this.curvatura[i];
      const fuerza = Math.min(1, Math.abs(c) * 32);
      // El lado exterior queda más alto; girando a la izquierda, el exterior es la derecha.
      this.peralte[i] = -Math.sign(c) * fuerza * datos.peralteMaximo;
      const escape = 3.4 + 5.2 * Math.min(1, Math.abs(c) * 40);
      this.muroIzq[i] = this.medio + (c < 0 ? escape : 3.4);
      this.muroDer[i] = this.medio + (c > 0 ? escape : 3.4);
      const curva = Math.min(1, Math.max(0, (Math.abs(c) - 0.006) * 400));
      this.pianoIzq[i] = curva;
      this.pianoDer[i] = curva;
    }
    this.carril = crear();
    const { desde, hasta } = datos.recarga;
    for (let i = 0; i < n; i++) {
      const s = i * this.ds;
      const t = Math.min(1, Math.max(0, Math.min(s - desde, hasta - s) / TRANSICION));
      this.carril[i] = t * t * (3 - 2 * t);
    }
    suavizar(this.peralte, 9, 2);
    suavizar(this.muroIzq, 14, 3);
    suavizar(this.muroDer, 14, 3);
    for (let i = 0; i < n; i++) if (this.carril[i] > 0) this.muroDer[i] = Math.max(this.muroDer[i], this.medio + (SEPARADOR + datos.recarga.ancho) * this.carril[i] + 1.1);
    suavizar(this.pianoIzq, 4, 2);
    suavizar(this.pianoDer, 4, 2);
  }

  /** Centro del carril de recarga; `fondo` va de 0 (junto a la pista) a 1 (junto al muro). */
  lateralRecarga(fondo: number): number {
    return -(this.medio + SEPARADOR + 1.25 + (this.datos.recarga.ancho - 2.5) * fondo);
  }

  /** Distancia con signo de `a` hasta `b` por el camino más corto. */
  separacion(a: number, b: number): number {
    let d = (b - a) % this.longitud;
    if (d > this.longitud / 2) d -= this.longitud;
    else if (d < -this.longitud / 2) d += this.longitud;
    return d;
  }

  /** Lleva `s` al rango de una vuelta. */
  normalizar(s: number): number {
    const r = s % this.longitud;
    return r < 0 ? r + this.longitud : r;
  }

  valor(arreglo: Float64Array, s: number): number {
    const u = this.normalizar(s) / this.ds;
    const i = Math.floor(u) % this.n;
    const f = u - Math.floor(u);
    return arreglo[i] + (arreglo[(i + 1) % this.n] - arreglo[i]) * f;
  }

  /** Altura de la superficie a `lateral` metros del eje, sin rugosidad. */
  altura(s: number, lateral: number): number {
    return this.valor(this.y, s) + lateral * this.valor(this.peralte, s);
  }

  /** Búsqueda global. Es lenta: solo para colocar autos o corregir una posición perdida. */
  buscar(x: number, z: number): number {
    let mejor = Infinity;
    let indice = 0;
    for (let i = 0; i < this.n; i++) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < mejor) {
        mejor = d;
        indice = i;
      }
    }
    return indice * this.ds;
  }

  private readonly auxiliar = crearContacto();

  /** Posición sobre el eje cerca de una ya conocida. */
  buscarCerca(x: number, z: number, pista: number): number {
    this.consultar(x, z, pista, this.auxiliar);
    return this.auxiliar.s;
  }

  consultar(x: number, z: number, pista: number, c: Contacto): void {
    const { n, ds } = this;
    let i = Math.round(this.normalizar(pista) / ds) % n;
    let d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
    // Descenso local desde la última posición conocida; en 1/120 s apenas avanza medio metro.
    for (let k = 0; k < 40; k++) {
      const a = (i + 1) % n;
      const b = (i + n - 1) % n;
      const da = (this.x[a] - x) ** 2 + (this.z[a] - z) ** 2;
      const db = (this.x[b] - x) ** 2 + (this.z[b] - z) ** 2;
      if (da < d && da <= db) {
        i = a;
        d = da;
      } else if (db < d) {
        i = b;
        d = db;
      } else break;
    }
    // Proyección fina sobre la tangente de la muestra más cercana.
    const f0 = ((x - this.x[i]) * this.tx[i] + (z - this.z[i]) * this.tz[i]) / ds;
    const avance = f0 < -1 ? -1 : f0 > 1 ? 1 : f0;
    const j = avance >= 0 ? i : (i + n - 1) % n;
    const f = avance >= 0 ? avance : 1 + avance;
    const b = (j + 1) % n;
    const mezcla = (v: Float64Array) => v[j] + (v[b] - v[j]) * f;
    let tx = mezcla(this.tx);
    let tz = mezcla(this.tz);
    const l = Math.hypot(tx, tz);
    tx /= l;
    tz /= l;
    const ex = mezcla(this.x);
    const ez = mezcla(this.z);
    const lateral = (x - ex) * tz - (z - ez) * tx;
    const peralte = mezcla(this.peralte);
    const pendiente = mezcla(this.pendiente);
    c.s = this.normalizar((j + f) * ds);
    c.lateral = lateral;

    const izquierda = lateral >= 0;
    const fuera = Math.abs(lateral) - this.medio;
    let relieve = rugosidad(x, z) * 0.0012;
    const carril = izquierda ? 0 : mezcla(this.carril);
    c.recarga = carril > 0.97 && fuera > SEPARADOR && fuera < SEPARADOR + this.datos.recarga.ancho;
    if (fuera <= 0 || fuera < (SEPARADOR + this.datos.recarga.ancho) * carril) c.suelo = Suelo.Asfalto;
    else if (fuera < ANCHO_PIANO && mezcla(izquierda ? this.pianoIzq : this.pianoDer) > 0.35) {
      c.suelo = Suelo.Piano;
      relieve = 0.018 + Math.sin(c.s * 6.6) * 0.008;
    } else {
      c.suelo = Suelo.Tierra;
      relieve = rugosidad(x, z) * 0.014 - Math.min(0.05, fuera * 0.03);
    }
    c.altura = mezcla(this.y) + lateral * peralte + relieve;

    // Normal: adelante x izquierda = arriba.
    const nx = pendiente * -tx - peralte * tz;
    const nz = peralte * tx - pendiente * tz;
    const nl = 1 / Math.hypot(nx, 1, nz);
    c.nx = nx * nl;
    c.ny = nl;
    c.nz = nz * nl;

    c.muro = Math.abs(lateral) - mezcla(izquierda ? this.muroIzq : this.muroDer);
    const signo = izquierda ? -1 : 1;
    c.mx = tz * signo;
    c.mz = -tx * signo;
  }
}
