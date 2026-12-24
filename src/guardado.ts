import { type Campeonato, interpretarCampeonato } from './carrera/campeonato';
import type { Vuelta } from './carrera/cronometro';
import { AMBIENTES, type IdPista } from './datos/ambientes';
import { AUTOS } from './datos/autos';
import type { Dificultad } from './ia/rival';

export type Esquema = 'volante' | 'botones' | 'inclinacion';
export type { Dificultad };
export type NivelAyudas = 'completas' | 'medias' | 'ninguna';

export interface PosicionControl {
  /** Desplazamiento en píxeles respecto de la posición original. */
  x: number;
  y: number;
}

export interface Partida {
  esquema: number;
  controles: Esquema;
  ayudas: NivelAyudas;
  dificultad: Dificultad;
  /** Última pista y último auto elegidos. */
  pista: IdPista;
  auto: string;
  /** Campeonato en curso, o null si no hay. */
  campeonato: Campeonato | null;
  manual: boolean;
  trazada: boolean;
  calma: boolean;
  sonido: number;
  color: number;
  sensibilidad: number;
  zonaMuerta: number;
  tamano: number;
  opacidad: number;
  posiciones: Record<string, PosicionControl>;
  /** Mejor vuelta válida por circuito. */
  records: Record<string, Vuelta>;
  /** Mejor resultado en carrera por circuito y dificultad, con clave `peru-pro`. */
  carreras: Record<string, { puesto: number; tiempo: number }>;
}

export const ESQUEMA_PARTIDA = 1;
const CLAVE = 'curva-brava.partida';

export function partidaNueva(): Partida {
  return {
    esquema: ESQUEMA_PARTIDA, controles: 'volante', ayudas: 'completas', dificultad: 'novato', pista: 'peru', auto: 'deportivo', campeonato: null, manual: false, trazada: true, calma: false, sonido: 0.8, color: 0,
    sensibilidad: 1, zonaMuerta: 0.05, tamano: 1, opacidad: 0.8, posiciones: {}, records: {}, carreras: {},
  };
}

const numero = (v: unknown, a: number, b: number, defecto: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : defecto);
const uno = <T extends string>(v: unknown, opciones: readonly T[], defecto: T) => (opciones.includes(v as T) ? (v as T) : defecto);

/** Lee una partida guardada o importada. Cada campo se valida por separado: un dato dañado no borra los demás. */
export function interpretarPartida(texto: string | null): Partida {
  const n = partidaNueva();
  if (!texto) return n;
  let d: Record<string, unknown>;
  try {
    const crudo: unknown = JSON.parse(texto);
    if (typeof crudo !== 'object' || crudo === null || Array.isArray(crudo)) return n;
    d = crudo as Record<string, unknown>;
  } catch {
    return n;
  }
  // Aquí irán las migraciones cuando exista un esquema 2.
  if (d.esquema !== ESQUEMA_PARTIDA) return n;
  const posiciones: Partida['posiciones'] = {};
  if (typeof d.posiciones === 'object' && d.posiciones !== null) {
    for (const [k, v] of Object.entries(d.posiciones as Record<string, Partial<PosicionControl> | null>)) posiciones[k] = { x: numero(v?.x, -900, 900, 0), y: numero(v?.y, -900, 900, 0) };
  }
  const records: Partida['records'] = {};
  if (typeof d.records === 'object' && d.records !== null) {
    for (const [k, v] of Object.entries(d.records as Record<string, Partial<Vuelta> | null>)) {
      const s = v?.sectores;
      if (v && typeof v.tiempo === 'number' && v.tiempo > 5 && v.tiempo < 3600 && Array.isArray(s) && s.length === 3 && s.every((x) => typeof x === 'number' && x > 0)) records[k] = { tiempo: v.tiempo, sectores: s, valida: true };
    }
  }
  const carreras: Partida['carreras'] = {};
  if (typeof d.carreras === 'object' && d.carreras !== null) {
    for (const [k, v] of Object.entries(d.carreras as Record<string, { puesto?: unknown; tiempo?: unknown } | null>)) {
      if (v && Number.isInteger(v.puesto) && (v.puesto as number) >= 1 && (v.puesto as number) <= 10 && typeof v.tiempo === 'number' && v.tiempo > 60 && v.tiempo < 7200) carreras[k] = { puesto: v.puesto as number, tiempo: v.tiempo };
    }
  }
  return {
    esquema: ESQUEMA_PARTIDA,
    controles: uno(d.controles, ['volante', 'botones', 'inclinacion'], n.controles),
    ayudas: uno(d.ayudas, ['completas', 'medias', 'ninguna'], n.ayudas),
    dificultad: uno(d.dificultad, ['novato', 'pro', 'leyenda'], n.dificultad),
    pista: uno(d.pista, Object.keys(AMBIENTES) as IdPista[], n.pista),
    auto: uno(d.auto, AUTOS.map((a) => a.id), n.auto),
    campeonato: interpretarCampeonato(d.campeonato, Object.keys(AMBIENTES).length),
    manual: d.manual === true,
    trazada: d.trazada !== false,
    calma: d.calma === true,
    sonido: numero(d.sonido, 0, 1, n.sonido),
    color: Math.round(numero(d.color, 0, 5, 0)),
    sensibilidad: numero(d.sensibilidad, 0.4, 2, 1),
    zonaMuerta: numero(d.zonaMuerta, 0, 0.3, n.zonaMuerta),
    tamano: numero(d.tamano, 0.8, 1.4, 1),
    opacidad: numero(d.opacidad, 0.25, 1, n.opacidad),
    posiciones,
    records,
    carreras,
  };
}

export function cargarPartida(): Partida {
  try {
    return interpretarPartida(localStorage.getItem(CLAVE));
  } catch {
    return partidaNueva();
  }
}

export function guardarPartida(p: Partida): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(p));
  } catch {
    // Sin espacio o en modo privado: se juega igual, pero no se recuerda.
  }
}
