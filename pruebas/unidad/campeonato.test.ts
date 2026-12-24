import { describe, expect, it } from 'vitest';
import { clasificacion, interpretarCampeonato, nuevoCampeonato, PUNTOS, registrarCarrera } from '../../src/carrera/campeonato';
import { AMBIENTES } from '../../src/datos/ambientes';
import { CIRCUITOS } from '../../src/datos/circuitos';
import { interpretarPartida, partidaNueva } from '../../src/guardado';

const orden = [3, 0, 1, 2, 4, 5, 6, 7, 8, 9];

describe('Campeonato', () => {
  it('reparte los puntos por puesto y avanza de etapa sin tocar el estado anterior', () => {
    const a = nuevoCampeonato('pro');
    const b = registrarCarrera(a, orden);
    expect(a.etapa).toBe(0);
    expect(a.puntos.every((p) => p === 0)).toBe(true);
    expect(b.etapa).toBe(1);
    expect(b.puntos[3]).toBe(25);
    expect(b.puntos[0]).toBe(18);
    expect(b.victorias[3]).toBe(1);
    expect(b.puntos.reduce((x, y) => x + y)).toBe(PUNTOS.reduce((x, y) => x + y));
  });

  it('ordena por puntos y desempata por victorias', () => {
    const c = { ...nuevoCampeonato('pro'), etapa: 2, puntos: [30, 30, 40, 0, 0, 0, 0, 0, 0, 0], victorias: [0, 1, 1, 0, 0, 0, 0, 0, 0, 0] };
    expect(clasificacion(c).slice(0, 3)).toEqual([2, 1, 0]);
  });

  it('se guarda y se recupera; uno alterado se descarta sin perder el resto de la partida', () => {
    let c = nuevoCampeonato('leyenda');
    for (let i = 0; i < CIRCUITOS.length; i++) c = registrarCarrera(c, orden);
    const p = { ...partidaNueva(), pista: 'japon' as const, auto: 'illapa', campeonato: c };
    expect(interpretarPartida(JSON.stringify(p))).toEqual(p);
    expect(interpretarCampeonato({ ...c, puntos: [9999, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, 6)).toBeNull();
    expect(interpretarCampeonato({ ...c, etapa: 7 }, 6)).toBeNull();
    const rota = interpretarPartida(JSON.stringify({ ...p, pista: 'luna', auto: 'nave', campeonato: { etapa: 1 } }));
    expect([rota.pista, rota.auto, rota.campeonato]).toEqual(['peru', 'deportivo', null]);
  });

  it('cada circuito del campeonato tiene su ambiente', () => {
    expect(CIRCUITOS.map((c) => c.id).sort()).toEqual(Object.keys(AMBIENTES).sort());
  });
});
