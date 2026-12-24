import { formatearTiempo } from '../carrera/cronometro';
import type { Sesion } from '../carrera/sesion';
import { elemento } from './dom';

/** Lienzos pequeños por CPU: por GPU, WebKit se cerraba en las pruebas. */
const CPU: CanvasRenderingContext2DSettings = { willReadFrequently: true };

/** Tablero de carrera. Solo toca el DOM cuando un texto cambia. */
export class Tablero {
  private readonly previo = new Map<string, string>();
  private readonly mapa: HTMLCanvasElement;
  private readonly fondo: HTMLCanvasElement;
  private readonly cx: number;
  private readonly cz: number;
  private readonly k: number;
  private mensajeHasta = 0;

  constructor(private readonly sesion: Sesion) {
    const p = sesion.pista;
    this.mapa = elemento<HTMLCanvasElement>('mapa');
    const L = this.mapa.width;
    const minX = Math.min(...p.x);
    const maxX = Math.max(...p.x);
    const minZ = Math.min(...p.z);
    const maxZ = Math.max(...p.z);
    this.k = (L - 26) / Math.max(maxX - minX, maxZ - minZ);
    this.cx = (minX + maxX) / 2;
    this.cz = (minZ + maxZ) / 2;
    this.fondo = document.createElement('canvas');
    this.fondo.width = L;
    this.fondo.height = this.mapa.height;
    const g = this.fondo.getContext('2d', CPU)!;
    for (const [ancho, color] of [[11, 'rgba(10,13,16,.75)'], [5, '#f4efe6']] as const) {
      g.lineWidth = ancho;
      g.strokeStyle = color;
      g.lineJoin = 'round';
      g.beginPath();
      for (let i = 0; i < p.n; i += 5) g.lineTo(...this.punto(p.x[i], p.z[i]));
      g.closePath();
      g.stroke();
    }
    const [x, y] = this.punto(p.x[0], p.z[0]);
    g.fillStyle = '#e9532a';
    g.fillRect(x - 2, y - 9, 5, 18);
  }

  /** El mapa se ve desde arriba: x del mundo apunta a la izquierda del auto, por eso no hace falta espejo. */
  private punto(x: number, z: number): [number, number] {
    return [this.mapa.width / 2 + (x - this.cx) * this.k, this.mapa.height / 2 + (z - this.cz) * this.k];
  }

  private texto(id: string, valor: string): void {
    if (this.previo.get(id) === valor) return;
    this.previo.set(id, valor);
    elemento(id).textContent = valor;
  }

  mensaje(texto: string, tipo: 'bien' | 'mal' | '' = '', segundos = 2.6): void {
    const m = elemento('mensaje');
    m.textContent = texto;
    m.className = `ver ${tipo}`;
    this.mensajeHasta = this.sesion.tiempo + segundos;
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
    this.texto('t-ultima', c.ultima ? formatearTiempo(c.ultima.tiempo) : 'sin tiempo');
    this.texto('t-mejor', c.mejor ? formatearTiempo(c.mejor.tiempo) : 'sin tiempo');
    this.texto('t-vuelta', `Vuelta ${c.vueltas + 1}`);
    elemento('tiempos').classList.toggle('anulada', c.enVuelta && !c.valida);
    elemento('contrario').hidden = !c.sentidoContrario;
    const luces = [v.absActivo, v.traccionActiva, v.estabilidadActiva].map(Number).join('');
    if (this.previo.get('luces') !== luces) {
      this.previo.set('luces', luces);
      for (const [i, id] of ['l-abs', 'l-tc', 'l-esc'].entries()) elemento(id).classList.toggle('on', luces[i] === '1');
    }
    if (this.mensajeHasta && s.tiempo > this.mensajeHasta) {
      this.mensajeHasta = 0;
      elemento('mensaje').className = '';
    }
    const g = this.mapa.getContext('2d', CPU)!;
    g.clearRect(0, 0, this.mapa.width, this.mapa.height);
    g.drawImage(this.fondo, 0, 0);
    const [x, y] = this.punto(v.pos[0], v.pos[2]);
    g.fillStyle = '#e9532a';
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, 8, 0, 7);
    g.fill();
    g.stroke();
  }
}
