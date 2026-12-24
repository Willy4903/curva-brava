import type { ResultadoCaso, TramoResistencia } from './pruebas-rendimiento';
import type { Resumen } from './estadisticas';
import type { Refresco } from './refresco';

export const ESQUEMA_REGISTRO = 1;
const CLAVE = 'curva-brava.registro';

export interface RegistroTactil {
  maximoSimultaneo: number;
  toques: number;
  cancelados: { x: number; y: number; tipo: string }[];
  latenciaMediaMs: number;
  latenciaMaximaMs: number;
  zonas: { nombre: string; tocada: boolean; canceladas: number }[];
}

export interface Dispositivo {
  agente: string;
  pantalla: string;
  densidadPantalla: number;
  instalada: boolean;
  gpu: string;
  texturaMaxima: number;
}

export interface Registro {
  esquema: number;
  version: string;
  commit: string;
  fecha: string;
  dispositivo?: Dispositivo;
  refresco?: Refresco;
  memoriaTexturasMB?: number;
  barrido?: { fecha: string; interrupciones: number; completo: boolean; casos: ResultadoCaso[] };
  resistencia?: { fecha: string; interrupciones: number; completa: boolean; tramos: TramoResistencia[] };
  tactil?: RegistroTactil;
  /** Rendimiento de la última carrera real, sin escena de prueba. */
  carrera?: { fecha: string; vueltas: number; resumen: Resumen; densidad: number };
}

export function registroVacio(): Registro {
  return { esquema: ESQUEMA_REGISTRO, version: __VERSION__, commit: __COMMIT__, fecha: new Date().toISOString() };
}

/** Un registro dañado o de otro esquema se descarta: son mediciones, no progreso del jugador. */
export function interpretarRegistro(texto: string | null): Registro {
  if (texto === null) return registroVacio();
  try {
    const dato: unknown = JSON.parse(texto);
    if (typeof dato === 'object' && dato !== null && 'esquema' in dato && dato.esquema === ESQUEMA_REGISTRO) {
      return dato as Registro;
    }
  } catch {
    // Texto ilegible: se empieza de nuevo.
  }
  return registroVacio();
}

export function cargarRegistro(): Registro {
  try {
    return interpretarRegistro(localStorage.getItem(CLAVE));
  } catch {
    return registroVacio();
  }
}

export function guardarRegistro(registro: Registro): void {
  registro.fecha = new Date().toISOString();
  registro.version = __VERSION__;
  registro.commit = __COMMIT__;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(registro));
  } catch {
    // Sin espacio o en modo privado: el registro sigue en memoria y se puede compartir.
  }
}

/** Debe llamarse directamente desde un toque: iOS exige gesto del usuario para compartir. */
export function compartirRegistro(registro: Registro): Promise<'compartido' | 'descargado' | 'cancelado'> {
  return compartirArchivo(`curva-brava-${registro.fecha.slice(0, 19).replaceAll(':', '-')}.json`, JSON.stringify(registro, null, 1));
}

/** Debe llamarse directamente desde un toque: iOS exige gesto del usuario para compartir. */
export async function compartirArchivo(nombre: string, contenido: string): Promise<'compartido' | 'descargado' | 'cancelado'> {
  const archivo = new File([contenido], nombre, { type: 'application/json' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] });
      return 'compartido';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelado';
    }
  }
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'descargado';
}
