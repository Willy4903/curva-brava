import type { Pista } from './pista';

export interface Farola {
  x: number;
  y: number;
  z: number;
  /** Posición sobre la pista y desvío lateral, para orientar el poste. */
  s: number;
  lateral: number;
  /** Bajo el techo de recarga no hay poste: la luz cuelga del techo. */
  techo: boolean;
}

/** Luces fijas de las pistas nocturnas. Las comparten el dibujo y la luz precalculada del terreno. */
export function crearFarolas(pista: Pista, noche: number): Farola[] {
  const lista: Farola[] = [];
  if (noche <= 0) return lista;
  const poner = (s: number, lateral: number, alto: number, techo: boolean) => {
    const q = pista.normalizar(s);
    lista.push({ x: pista.valor(pista.x, q) + pista.valor(pista.tz, q) * lateral, y: pista.altura(q, lateral) + alto, z: pista.valor(pista.z, q) - pista.valor(pista.tx, q) * lateral, s: q, lateral, techo });
  };
  const { desde, hasta } = pista.datos.recarga;
  const paso = noche > 0.9 ? 31 : 62;
  const n = Math.round(pista.longitud / paso);
  for (let i = 0; i < n; i++) {
    const s = (i / n) * pista.longitud;
    const lado = i & 1 ? 1 : -1;
    if (lado < 0 && s > desde && s < hasta) continue;
    poner(s, lado * ((lado > 0 ? pista.valor(pista.muroIzq, s) : pista.valor(pista.muroDer, s)) + 0.75), 4.3, false);
  }
  for (let s = desde + 66; s < hasta - 62; s += 12) poner(s, -(pista.valor(pista.muroDer, s) - 2.6), 4.55, true);
  return lista;
}
