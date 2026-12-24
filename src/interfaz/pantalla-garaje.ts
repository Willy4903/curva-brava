import type { DatosAuto } from '../datos/esquemas';
import { crear, elemento, entero, numero } from './dom';

/** Fuerza máxima del motor en caballos, desde la curva de par real de la simulación. */
export const caballos = (a: DatosAuto) => Math.max(...a.motor.curva.map(([rpm, par]) => (rpm * par * Math.PI) / 30 / 745.7));

/** Ficha del auto. Las barras comparan los mismos números que usa la física, no valores decorativos. */
export function pintarFicha(a: DatosAuto): void {
  elemento('auto-nombre').textContent = a.nombre;
  elemento('auto-lema').textContent = a.lema;
  const hp = caballos(a);
  const [ancho, , largo] = a.medidas;
  const filas: readonly (readonly [string, string, number])[] = [
    ['Potencia', `${entero(Math.round(hp / 5) * 5)} hp`, hp / 600],
    ['Peso', `${entero(a.masa)} kg`, a.masa / 1800],
    ['Potencia por tonelada', `${entero(Math.round(hp / (a.masa / 1000)))} hp`, hp / (a.masa / 1000) / 480],
    ['Agarre', numero((a.neumatico.agarre[0] + a.neumatico.agarre[1]) / 2, 2), (a.neumatico.agarre[0] + a.neumatico.agarre[1]) / 2 / 1.6],
    ['Apoyo aerodinámico', numero(a.aero.cla[0] + a.aero.cla[1], 2), (a.aero.cla[0] + a.aero.cla[1]) / 2.4],
    ['Medidas', `${numero(largo, 2)} x ${numero(ancho, 2)} m`, NaN],
  ];
  elemento('auto-datos').replaceChildren(
    ...filas.map(([t, v, f]) => {
      const d = crear('div');
      d.append(crear('dt', '', t), crear('dd', '', v));
      if (!Number.isNaN(f)) {
        const b = crear('i');
        b.style.setProperty('--v', Math.min(1, f).toFixed(3));
        d.append(b);
      }
      return d;
    }),
  );
}
