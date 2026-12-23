import { cumpleMetas, METAS, type Resumen } from '../rendimiento/estadisticas';
import type { Registro } from '../rendimiento/registro';
import { crear, entero, numero } from './dom';

function tabla(cabeceras: string[], filas: (string | HTMLElement)[][]): HTMLElement {
  const t = crear('table');
  const cabeza = crear('tr');
  cabeza.append(...cabeceras.map((c) => crear('th', '', c)));
  const thead = crear('thead');
  thead.append(cabeza);
  const cuerpo = crear('tbody');
  for (const fila of filas) {
    const tr = crear('tr');
    for (const celda of fila) {
      const td = crear('td');
      td.append(celda);
      tr.append(td);
    }
    cuerpo.append(tr);
  }
  t.append(thead, cuerpo);
  return t;
}

function veredicto(r: Resumen): HTMLElement {
  const ok = cumpleMetas(r);
  return crear('span', ok ? 'si' : 'no', ok ? 'Cumple' : 'No cumple');
}

export function mostrarResultados(raiz: HTMLElement, registro: Registro): void {
  const nodos: HTMLElement[] = [];
  if (registro.refresco?.limitadoA30) {
    nodos.push(crear('p', 'no', 'Estas mediciones se hicieron con el refresco limitado a 30 fps. Desactiva el modo de bajo consumo y repite.'));
  }
  if (registro.barrido) {
    const b = registro.barrido;
    nodos.push(
      crear('h3', '', b.completo ? 'Rendimiento por configuración' : 'Rendimiento por configuración (incompleto)'),
      crear('p', '', `Metas: p95 ≤ ${numero(METAS.p95)} ms, menos de ${METAS.lentos} % de cuadros sobre 25 ms y CPU p95 ≤ ${METAS.cpuP95} ms. "Forzado" es el cuadro completo sin sincronía vertical: cuanto más bajo de 16,7 ms, más margen.`),
      tabla(
        ['Caso', 'fps', 'p95 ms', '> 25 ms', 'CPU p95', 'Forzado ms', 'Draw calls', 'Triángulos', 'Meta'],
        b.casos.map((c) => [
          c.nombre, numero(c.resumen.fps), numero(c.resumen.p95), `${numero(c.resumen.lentos)} %`, numero(c.resumen.cpuP95),
          numero(c.cuadroForzadoMs), String(c.drawCalls), entero(c.triangulos), veredicto(c.resumen),
        ]),
      ),
    );
  }
  if (registro.resistencia) {
    const r = registro.resistencia;
    nodos.push(
      crear('h3', '', r.completa ? 'Prueba de 10 minutos' : 'Prueba de 10 minutos (incompleta)'),
      tabla(
        ['Minuto', 'fps', 'p95 ms', '> 25 ms', 'CPU p95', 'Densidad', 'Meta'],
        r.tramos.map((t) => [
          numero(t.minuto), numero(t.resumen.fps), numero(t.resumen.p95), `${numero(t.resumen.lentos)} %`,
          numero(t.resumen.cpuP95), `${numero(t.densidad, 2)}x`, veredicto(t.resumen),
        ]),
      ),
    );
  }
  if (registro.tactil) {
    const t = registro.tactil;
    const faltan = t.zonas.filter((z) => !z.tocada).map((z) => z.nombre);
    nodos.push(
      crear('h3', '', 'Diagnóstico táctil'),
      crear(
        'p',
        '',
        `Dedos simultáneos: ${t.maximoSimultaneo}. Toques: ${t.toques}. Cancelados: ${t.cancelados.length}. ` +
          `Latencia media: ${numero(t.latenciaMediaMs)} ms. ` +
          (faltan.length ? `Zonas sin registrar: ${faltan.join(', ')}.` : 'Todas las zonas respondieron.'),
      ),
    );
  }
  if (nodos.length === 0) nodos.push(crear('p', '', 'Todavía no hay mediciones. Empieza por "Medir rendimiento" en la pantalla de inicio.'));
  raiz.replaceChildren(...nodos);
}
