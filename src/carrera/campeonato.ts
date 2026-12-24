import { PARTICIPANTES } from './sesion';
import type { Dificultad } from '../ia/rival';

/** Puntos por puesto de llegada, del primero al décimo. */
export const PUNTOS: readonly number[] = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export interface Campeonato {
  dificultad: Dificultad;
  /** Próxima carrera, desde 0. Igual a la cantidad de pistas cuando terminó. */
  etapa: number;
  /** Puntos y victorias por piloto; el jugador es el índice 0. */
  puntos: number[];
  victorias: number[];
}

export function nuevoCampeonato(dificultad: Dificultad): Campeonato {
  return { dificultad, etapa: 0, puntos: Array<number>(PARTICIPANTES).fill(0), victorias: Array<number>(PARTICIPANTES).fill(0) };
}

/** Suma los puntos de una carrera. `orden` lleva los índices de los pilotos según su llegada. */
export function registrarCarrera(c: Campeonato, orden: readonly number[]): Campeonato {
  const puntos = [...c.puntos];
  const victorias = [...c.victorias];
  orden.forEach((piloto, i) => (puntos[piloto] += PUNTOS[i] ?? 0));
  victorias[orden[0]]++;
  return { ...c, etapa: c.etapa + 1, puntos, victorias };
}

/** Pilotos de mayor a menor puntaje. Los empates se deciden por victorias. */
export function clasificacion(c: Campeonato): number[] {
  return c.puntos.map((_, i) => i).sort((a, b) => c.puntos[b] - c.puntos[a] || c.victorias[b] - c.victorias[a] || a - b);
}

/** Lee un campeonato guardado; cualquier dato imposible lo descarta entero. */
export function interpretarCampeonato(d: unknown, etapas: number): Campeonato | null {
  const c = d as Partial<Campeonato> | null | undefined;
  const lista = (v: unknown, maximo: number): v is number[] => Array.isArray(v) && v.length === PARTICIPANTES && v.every((x) => Number.isInteger(x) && x >= 0 && x <= maximo);
  if (!c || !['novato', 'pro', 'leyenda'].includes(c.dificultad as string) || !Number.isInteger(c.etapa) || c.etapa! < 0 || c.etapa! > etapas) return null;
  if (!lista(c.puntos, etapas * PUNTOS[0]) || !lista(c.victorias, etapas)) return null;
  return { dificultad: c.dificultad!, etapa: c.etapa!, puntos: c.puntos, victorias: c.victorias };
}
