import type { Mandos, Vehiculo } from '../fisica/vehiculo';

/** Límite del carril de recarga, en m/s: 60 km/h. */
export const LIMITE_CARRIL = 16.7;
/** Segundos para llenar el depósito vacío. */
export const TIEMPO_LLENADO = 7;

/** Limitador automático dentro del carril: corta el gas y frena si hace falta. */
export function limitarEnCarril(v: Vehiculo, m: Mandos): void {
  const exceso = v.velocidad - LIMITE_CARRIL;
  if (exceso <= -1) return;
  m.turbo = false;
  m.acelerador = Math.min(m.acelerador, Math.max(0, -exceso));
  if (exceso > 0) m.freno = Math.max(m.freno, Math.min(0.9, exceso * 0.25));
}

/** Llena el depósito con el auto casi detenido. Devuelve si está recargando. */
export function recargarCombustible(v: Vehiculo, enCarril: boolean, dt: number): boolean {
  if (!enCarril || Math.abs(v.velocidad) > 1.4 || v.combustible >= 1) return false;
  v.combustible = Math.min(1, v.combustible + dt / TIEMPO_LLENADO);
  return true;
}
