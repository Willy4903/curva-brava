import { formatearTiempo } from '../carrera/cronometro';
import { type Campeonato, clasificacion, PUNTOS } from '../carrera/campeonato';
import { type AutoEnPista, PILOTOS, type Sesion, VUELTAS_CARRERA } from '../carrera/sesion';
import { LIBREAS } from '../datos/libreas';
import { crear, elemento, numero } from './dom';

/** Lienzos pequeños por CPU: por GPU, WebKit se cerraba en las pruebas. */
const CPU: CanvasRenderingContext2DSettings = { willReadFrequently: true };
const COLOR_JUGADOR = '#e9532a';
const color = (a: AutoEnPista) => (a.indice === 0 ? COLOR_JUGADOR : `#${LIBREAS[a.indice - 1][0].toString(16).padStart(6, '0')}`);

/** Tablero de carrera. Solo toca el DOM cuando un texto cambia. */
export class Tablero {
  private readonly previo = new Map<string, string>();
  private readonly mapa: HTMLCanvasElement;
  private readonly fondo: HTMLCanvasElement;
  private readonly cx: number;
  private readonly cz: number;
  private readonly k: number;
  private readonly colores: string[];
  private readonly filas: { color: HTMLElement; nombre: HTMLElement; dato: HTMLElement }[];
  private mensajeHasta = 0;
  private cuadro = 0;

  constructor(private readonly sesion: Sesion) {
    const p = sesion.pista;
    this.colores = sesion.autos.map(color);
    this.filas = [...elemento('cerca').children].map((li) => {
      const [c, nombre, dato] = [...li.children] as HTMLElement[];
      return { color: c, nombre, dato };
    });
    this.mapa = elemento<HTMLCanvasElement>('mapa');
    const L = this.mapa.width;
    const minX = Math.min(...p.x);
    const maxX = Math.max(...p.x);
    const minZ = Math.min(...p.z);
    const maxZ = Math.max(...p.z);
    this.k = Math.min((L - 34) / (maxX - minX), (this.mapa.height - 34) / (maxZ - minZ));
    this.cx = (minX + maxX) / 2;
    this.cz = (minZ + maxZ) / 2;
    this.fondo = document.createElement('canvas');
    this.fondo.width = L;
    this.fondo.height = this.mapa.height;
    const g = this.fondo.getContext('2d', CPU)!;
    const trazo = (desde: number, hasta: number, ancho: number, tono: string) => {
      g.lineWidth = ancho;
      g.strokeStyle = tono;
      g.lineJoin = 'round';
      g.beginPath();
      for (let i = desde; i < hasta; i += 5) g.lineTo(...this.punto(p.x[i % p.n], p.z[i % p.n]));
      if (hasta - desde >= p.n) g.closePath();
      g.stroke();
    };
    trazo(0, p.n, 12, 'rgba(10,13,16,.6)');
    trazo(0, p.n, 5, 'rgba(244,239,230,.9)');
    // Tramo de recarga, en azul.
    trazo(Math.round(p.datos.recarga.desde / p.ds), Math.round(p.datos.recarga.hasta / p.ds), 6, '#4d9be8');
    const [x, y] = this.punto(p.x[0], p.z[0]);
    g.fillStyle = COLOR_JUGADOR;
    g.fillRect(x - 2, y - 9, 5, 18);
  }

  /** El mapa se ve desde arriba: x del mundo apunta a la izquierda del auto, por eso no hace falta espejo. */
  private punto(x: number, z: number): [number, number] {
    return [this.mapa.width / 2 + (x - this.cx) * this.k, this.mapa.height / 2 + (z - this.cz) * this.k];
  }

  private texto(id: string, valor: string, e: HTMLElement = elemento(id)): void {
    if (this.previo.get(id) === valor) return;
    this.previo.set(id, valor);
    e.textContent = valor;
  }

  mensaje(texto: string, tipo: 'bien' | 'mal' | '' = '', segundos = 2.6): void {
    const m = elemento('mensaje');
    m.textContent = texto;
    m.className = `ver ${tipo}`;
    this.mensajeHasta = this.sesion.tiempo + segundos;
  }

  reiniciar(): void {
    this.mensajeHasta = 0;
    elemento('mensaje').className = '';
  }

  actualizar(): void {
    const { sesion: s } = this;
    const v = s.jugador.vehiculo;
    const c = s.cronometro;
    this.texto('velocidad', String(Math.round(Math.abs(v.velocidad) * 3.6)));
    this.texto('marcha', v.marcha < 0 ? 'R' : v.marcha === 0 ? 'N' : String(v.marcha));
    const rpm = Math.min(1, v.rpm / v.datos.motor.corte);
    const arco = elemento('rpm');
    arco.style.setProperty('--r', rpm.toFixed(3));
    arco.classList.toggle('corte', v.rpm > v.datos.caja.subir);
    const turbo = elemento('turbo-nivel');
    turbo.style.setProperty('--e', v.energia.toFixed(3));
    turbo.classList.toggle('activo', v.presion > 0.2);
    this.texto('t-actual', c.enVuelta ? formatearTiempo(c.actual) : '0:00,000');
    if (s.tipo === 'carrera') this.actualizarCarrera();
    else {
      this.texto('t-ultima', c.ultima ? formatearTiempo(c.ultima.tiempo) : 'sin tiempo');
      this.texto('t-mejor', c.mejor ? formatearTiempo(c.mejor.tiempo) : 'sin tiempo');
      this.texto('t-vuelta', `Vuelta ${c.vueltas + 1}`);
    }
    elemento('tiempos').classList.toggle('anulada', s.tipo !== 'carrera' && c.enVuelta && !c.valida);
    elemento('contrario').hidden = !c.sentidoContrario;
    const luces = [v.absActivo, v.traccionActiva, v.estabilidadActiva].map(Number).join('');
    if (this.previo.get('luces') !== luces) {
      this.previo.set('luces', luces);
      for (const [i, id] of ['l-abs', 'l-tc', 'l-esc'].entries()) elemento(id).classList.toggle('on', luces[i] === '1');
    }
    if (this.mensajeHasta && s.tiempo > this.mensajeHasta) this.reiniciar();
    // Veinte veces por segundo bastan para el mapa.
    if (this.cuadro++ % 3 === 0) this.dibujarMapa();
  }

  private actualizarCarrera(): void {
    const { sesion: s } = this;
    const j = s.jugador;
    const f = j.vehiculo.combustible;
    this.texto('t-vuelta', `Vuelta ${Math.min(VUELTAS_CARRERA, j.cronometro.vueltas + 1)} de ${VUELTAS_CARRERA}`);
    this.texto('t-puesto', String(j.puesto));
    this.texto('t-total', `/${s.activos}`);
    this.texto('t-combustible', `${Math.ceil(f * 100)} %`);
    const caja = elemento('combustible');
    caja.style.setProperty('--f', f.toFixed(3));
    const estado = j.recargando ? 'llenando' : f < 0.12 ? 'vacio' : f < 0.3 ? 'bajo' : '';
    if (caja.className !== estado) caja.className = estado;
    // El de adelante, tú y el de atrás. En los extremos se muestran los dos más cercanos.
    const primero = Math.max(0, Math.min(s.activos - 3, j.puesto - 2));
    for (const [i, fila] of this.filas.entries()) {
      const a = s.orden[primero + i];
      this.texto(`cerca${i}`, `${a.puesto}. ${a.nombre}`, fila.nombre);
      const c = this.colores[a.indice];
      if (this.previo.get(`cc${i}`) !== c) {
        this.previo.set(`cc${i}`, c);
        fila.color.style.setProperty('--c', c);
      }
      fila.nombre.parentElement!.style.fontWeight = a === j ? '800' : '500';
      const d = a === j ? NaN : a.puesto < j.puesto ? s.diferencia(a, j) : s.diferencia(j, a);
      this.texto(`cd${i}`, Number.isNaN(d) ? '' : `${a.puesto < j.puesto ? '−' : '+'}${numero(Math.max(0, d), 1)} s`, fila.dato);
    }
  }

  private dibujarMapa(): void {
    const { sesion: s, mapa } = this;
    const g = mapa.getContext('2d', CPU)!;
    g.clearRect(0, 0, mapa.width, mapa.height);
    g.drawImage(this.fondo, 0, 0);
    // El jugador va al final, para quedar siempre encima.
    for (let i = s.activos - 1; i >= 0; i--) {
      const p = s.autos[i].vehiculo.pos;
      const [x, y] = this.punto(p[0], p[2]);
      g.fillStyle = this.colores[i];
      g.strokeStyle = i === 0 ? '#fff' : 'rgba(255,255,255,.75)';
      g.lineWidth = i === 0 ? 4 : 1.5;
      g.beginPath();
      g.arc(x, y, i === 0 ? 10 : 6.5, 0, 7);
      g.fill();
      g.stroke();
    }
  }

  /** Tabla de llegada. Quien no terminó aparece «en pista» hasta que cruza la meta. Con campeonato, suma los puntos. */
  resultados(campeonato: Campeonato | null): void {
    const { orden, jugador } = this.sesion;
    const clave = orden.map((a) => `${a.indice}:${a.final}`).join();
    if (this.previo.get('final') === clave) return;
    this.previo.set('final', clave);
    elemento('final-titulo').textContent = jugador.puesto === 1 ? 'Ganaste la carrera' : `Llegaste en el puesto ${jugador.puesto} de ${orden.length}`;
    tabla(
      ['Puesto', 'Piloto', 'Tiempo', 'Mejor vuelta', ...(campeonato ? ['Puntos'] : [])],
      orden.map((a) => {
        const tiempo = a.final < 0 ? 'en pista' : a === orden[0] ? formatearTiempo(a.final) : `+${numero(a.final - orden[0].final, 3)} s`;
        return { yo: a === jugador, celdas: [String(a.puesto), a.nombre, tiempo, a.cronometro.mejor ? formatearTiempo(a.cronometro.mejor.tiempo) : 'sin tiempo', ...(campeonato ? [`+${PUNTOS[a.puesto - 1]}`] : [])] };
      }),
    );
  }
}

function tabla(titulos: string[], filas: { yo: boolean; celdas: string[] }[]): void {
  elemento('final-titulos').replaceChildren(...titulos.map((t) => crear('th', '', t)));
  elemento('final-cuerpo').replaceChildren(
    ...filas.map(({ yo, celdas }) => {
      const f = crear('tr', yo ? 'yo' : '');
      f.append(...celdas.map((c) => crear('td', '', c)));
      return f;
    }),
  );
}

/** Tabla general del campeonato. */
export function mostrarClasificacion(c: Campeonato, etapas: number): void {
  const orden = clasificacion(c);
  const mio = orden.indexOf(0) + 1;
  elemento('final-titulo').textContent = c.etapa < etapas ? `Campeonato, tras ${c.etapa} de ${etapas} carreras` : mio === 1 ? 'Ganaste el campeonato' : `Campeonato: terminaste en el puesto ${mio}`;
  tabla(['Puesto', 'Piloto', 'Victorias', 'Puntos'], orden.map((p, i) => ({ yo: p === 0, celdas: [String(i + 1), PILOTOS[p], String(c.victorias[p]), String(c.puntos[p])] })));
}
