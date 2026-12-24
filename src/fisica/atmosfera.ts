export const DENSIDAD_MAR = 1.225;

/** Densidad del aire en kg/m³ con la atmósfera estándar y, si se indica, la temperatura real en °C. */
export function densidadAire(altitud: number, temperatura?: number): number {
  const estandar = 288.15 - 0.0065 * altitud;
  const presion = 101325 * Math.pow(estandar / 288.15, 5.2559);
  return presion / (287.05 * (temperatura === undefined ? estandar : temperatura + 273.15));
}
