import brasil from './brasil.json';
import { type DatosCircuito, validarCircuito } from './esquemas';
import islandia from './islandia.json';
import italia from './italia.json';
import japon from './japon.json';
import namibia from './namibia.json';
import peru from './peru.json';

/** Pistas en el orden del campeonato. */
export const CIRCUITOS: readonly DatosCircuito[] = [peru, brasil, italia, islandia, japon, namibia].map(validarCircuito);
