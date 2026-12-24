import { Suelo } from '../fisica/superficie';
import type { Vehiculo } from '../fisica/vehiculo';

/** La recarga premia conducir limpio: curvas al límite sin derrapar, siempre sobre el asfalto. */
export function recargarTurbo(auto: Vehiculo, dt: number): number {
  if (auto.presion > 0.2 || auto.velocidad < 12) return 0;
  let uso = 0;
  for (const r of auto.ruedas) {
    if (r.suelo === Suelo.Tierra || r.suelo === Suelo.Cesped) return 0;
    uso = Math.max(uso, r.uso);
  }
  const curva = Math.min(1, Math.max(0, Math.abs(auto.gLateral) - 0.35) / 0.55);
  const limpia = uso < 1.5 ? 1 : 0;
  const recarga = (0.018 + 0.11 * curva * limpia) * dt;
  auto.energia = Math.min(1, auto.energia + recarga);
  return recarga;
}
