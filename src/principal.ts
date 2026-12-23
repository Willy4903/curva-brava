import './interfaz/estilos.css';
import { bloquearGestos } from './entrada/bloqueos';
import { DT_FISICA, PasoFijo } from './fisica/paso-fijo';
import { abrirDialogo, cerrarDialogo, elemento, entero, numero } from './interfaz/dom';
import { mostrarResultados } from './interfaz/pantalla-resultados';
import { PantallaTactil } from './interfaz/pantalla-tactil';
import { Bucle } from './nucleo/bucle';
import { type Actualizaciones, registrarServiceWorker } from './pwa/actualizaciones';
import { CargaCpu } from './rendimiento/carga-cpu';
import { CONFIG_BASE, type ConfigEscena } from './rendimiento/escena-config';
import { VentanaCuadros } from './rendimiento/estadisticas';
import { Barrido, DURACIONES, type Duraciones, type Medidor, Resistencia } from './rendimiento/pruebas-rendimiento';
import { medirRefresco } from './rendimiento/refresco';
import { cargarRegistro, compartirRegistro, guardarRegistro } from './rendimiento/registro';
import { ResolucionDinamica } from './rendimiento/resolucion-dinamica';
import type { Visor } from './render/visor';

type Pantalla = 'inicio' | 'escena' | 'tactil' | 'resultados';
type Modo = 'libre' | 'barrido' | 'resistencia';

const parametros = new URLSearchParams(location.search);
/** ?prueba=1 expone controles internos y acorta las duraciones para las pruebas automáticas. */
const MODO_PRUEBA = parametros.get('prueba') === '1';
const duraciones: Duraciones = MODO_PRUEBA
  ? { calentamiento: 0.05, medicion: 0.2, resistencia: 2, tramo: 0.5, cuadrosForzados: 1 }
  : DURACIONES;

const registro = cargarRegistro();
const lienzo = elemento<HTMLCanvasElement>('lienzo');
const panel = elemento<HTMLPreElement>('panel');
const barra = elemento('avance-barra');
const textoAvance = elemento('avance-texto');
const paso = new PasoFijo();
const carga = new CargaCpu();
const ventana = new VentanaCuadros(120);
const bucle = new Bucle(alCuadro);

let visor: Visor | undefined;
let config: ConfigEscena = { ...CONFIG_BASE };
let resolucion: ResolucionDinamica | undefined;
let prueba: Barrido | Resistencia | undefined;
let enPausa = false;
let preparando = false;
let guardados = 0;
let hastaPanel = 0;
let bloqueoPantalla: WakeLockSentinel | undefined;
let actualizaciones: Actualizaciones | undefined;

const vertical = matchMedia('(orientation: portrait) and (pointer: coarse)');

function pantalla(): Pantalla {
  return document.body.dataset.pantalla as Pantalla;
}

function irA(destino: Pantalla): void {
  document.body.dataset.pantalla = destino;
}

// --- Escena y mediciones ---

const medidor: Medidor = {
  aplicar(nueva, dinamica) {
    config = nueva;
    resolucion = dinamica ? new ResolucionDinamica() : undefined;
    visor?.aplicar(nueva);
  },
  medirForzado(cuadros) {
    if (!visor) return 0;
    visor.dibujar(1, 1 / 60);
    visor.esperarGpu();
    const inicio = performance.now();
    for (let i = 0; i < cuadros; i++) {
      for (let k = 0; k < 2; k++) {
        visor.escena.paso();
        carga.ejecutar(config.cargaCpu / 2);
      }
      visor.dibujar(1, 1 / 60);
      visor.esperarGpu();
    }
    const ms = (performance.now() - inicio) / cuadros;
    // El bloqueo fue intencional: no debe aparecer como un cuadro lento.
    bucle.saltar();
    return ms;
  },
  contadores: () => ({ drawCalls: visor?.drawCalls ?? 0, triangulos: visor?.triangulos ?? 0, densidad: visor?.densidad ?? 0 }),
};

function alCuadro(intervaloMs: number): void {
  if (!visor || visor.contextoPerdido) return;
  const inicio = performance.now();
  const pasos = paso.avanzar(intervaloMs / 1000);
  for (let i = 0; i < pasos; i++) {
    visor.escena.paso();
    // La carga se expresa por cuadro de 60 Hz, es decir, dos pasos de física.
    carga.ejecutar(config.cargaCpu * DT_FISICA * 60);
  }
  visor.dibujar(paso.alfa, intervaloMs / 1000);
  const cpu = performance.now() - inicio;

  ventana.agregar(intervaloMs, cpu);
  if (resolucion?.registrar(intervaloMs)) visor.fijarDensidad(resolucion.densidad);
  if (prueba) {
    prueba.cuadro(intervaloMs, cpu);
    guardarAvance();
    if (prueba.terminado) terminarPrueba();
  }
  hastaPanel -= intervaloMs;
  if (hastaPanel <= 0) {
    hastaPanel = 500;
    actualizarTextos();
  }
}

function actualizarTextos(): void {
  if (prueba) {
    textoAvance.textContent = prueba.etiqueta;
    barra.style.transform = `scaleX(${prueba.avance})`;
  }
  if (panel.hidden || !visor) return;
  const r = ventana.resumir();
  panel.textContent =
    `fps        ${numero(r.fps)}\n` +
    `p95        ${numero(r.p95)} ms\n` +
    `CPU        ${numero(r.cpuMedia)} ms\n` +
    `draw calls ${visor.drawCalls}\n` +
    `triángulos ${entero(visor.triangulos)}\n` +
    `texturas   ≈ ${numero(visor.memoriaMB(), 0)} MB\n` +
    `densidad   ${numero(visor.densidad, 2)}x (${lienzo.width} x ${lienzo.height})`;
}

/** Cada resultado se guarda al obtenerlo, para no perderlo si iOS cierra la app. */
function guardarAvance(forzar = false): void {
  const p = prueba;
  if (!p) return;
  const cantidad = p instanceof Barrido ? p.resultados.length : p.tramos.length;
  if (cantidad === 0 || (cantidad === guardados && !forzar)) return;
  guardados = cantidad;
  const fecha = new Date().toISOString();
  if (p instanceof Barrido) {
    registro.barrido = { fecha, interrupciones: p.interrupciones, completo: p.terminado, casos: p.resultados };
  } else {
    registro.resistencia = { fecha, interrupciones: p.interrupciones, completa: p.terminado, tramos: p.tramos };
  }
  guardarRegistro(registro);
}

function esperarCuadros(n: number): Promise<void> {
  return new Promise((resolver) => {
    const siguiente = () => (n-- > 0 ? requestAnimationFrame(siguiente) : resolver());
    siguiente();
  });
}

async function obtenerVisor(): Promise<Visor> {
  if (visor) return visor;
  const modulo = await import('./render/visor');
  visor = new modulo.Visor(lienzo, alPerderContexto, alRecuperarContexto);
  const instalada = estaInstalada();
  registro.dispositivo = {
    agente: navigator.userAgent,
    pantalla: `${screen.width} x ${screen.height}, vista ${innerWidth} x ${innerHeight}`,
    densidadPantalla: devicePixelRatio,
    instalada,
    gpu: visor.descripcionGpu(),
    texturaMaxima: visor.renderer.capabilities.maxTextureSize,
  };
  return visor;
}

async function abrirEscena(modo: Modo): Promise<void> {
  if (preparando) return;
  preparando = true;
  irA('escena');
  elemento('avance').hidden = false;
  barra.style.transform = 'scaleX(0)';
  textoAvance.textContent = 'Preparando la escena';
  try {
    void pedirPantallaEncendida();
    await esperarCuadros(2);
    if (modo !== 'libre') {
      registro.refresco = await medirRefresco();
      if (registro.refresco.limitadoA30 && !(await aceptarLimite())) {
        salir();
        return;
      }
      textoAvance.textContent = 'Preparando la escena';
      await esperarCuadros(2);
    }
    const v = await obtenerVisor();
    // Durante la espera el usuario pudo pausar y salir.
    if (pantalla() !== 'escena') return;
    carga.calibrar();
    v.ajustar();
    v.escena.reiniciarCamara();
    paso.reiniciar();
    ventana.vaciar();
    guardados = 0;
    if (modo === 'barrido') prueba = new Barrido(medidor, duraciones);
    else if (modo === 'resistencia') prueba = new Resistencia(medidor, duraciones);
    else {
      prueba = undefined;
      medidor.aplicar({ ...CONFIG_BASE }, true);
    }
    if (prueba) registro.memoriaTexturasMB = v.memoriaMB();
    elemento('avance').hidden = modo === 'libre';
    if (vertical.matches || document.visibilityState === 'hidden') pausar();
    if (!enPausa) bucle.iniciar();
  } catch (error) {
    salir();
    const detalle = error instanceof Error ? error.message : String(error);
    abrirDialogo('No se pudo abrir la escena', detalle, [{ texto: 'Cerrar', principal: true, accion: () => undefined }]);
  } finally {
    preparando = false;
  }
}

function aceptarLimite(): Promise<boolean> {
  return new Promise((resolver) => {
    abrirDialogo(
      'El iPhone limita la animación a 30 fps',
      'Suele ser el modo de bajo consumo. Desactívalo en Ajustes, Batería, y vuelve a medir. Con el límite activo la medición no sirve.',
      [
        { texto: 'Volver', principal: true, accion: () => resolver(false) },
        { texto: 'Medir igual', accion: () => resolver(true) },
      ],
    );
  });
}

function terminarPrueba(): void {
  guardarAvance(true);
  salir();
  abrirResultados();
}

function salir(): void {
  bucle.detener();
  if (prueba && !prueba.terminado) guardarAvance(true);
  prueba = undefined;
  enPausa = false;
  cerrarDialogo();
  void bloqueoPantalla?.release();
  bloqueoPantalla = undefined;
  irA('inicio');
}

function abrirResultados(): void {
  mostrarResultados(elemento('resultados-cuerpo'), registro);
  irA('resultados');
}

// --- Ciclo de vida ---

async function pedirPantallaEncendida(): Promise<void> {
  if (!('wakeLock' in navigator)) return;
  try {
    bloqueoPantalla = await navigator.wakeLock.request('screen');
    if (pantalla() !== 'escena') await bloqueoPantalla.release();
  } catch {
    // iOS puede negarlo, por ejemplo con batería baja. La prueba sigue; el bloqueo solo la pausaría.
  }
}

function pausar(): void {
  if (pantalla() !== 'escena' || enPausa) return;
  const corria = bucle.activo;
  if (!corria && !preparando) return;
  enPausa = true;
  bucle.detener();
  prueba?.interrumpir();
  mostrarPausa();
}

function mostrarPausa(): void {
  if (visor?.contextoPerdido) {
    abrirDialogo('Recuperando los gráficos', 'iOS liberó la memoria gráfica. Tu avance está guardado.', [{ texto: 'Salir', accion: salir }]);
    return;
  }
  const detalle = prueba instanceof Barrido ? 'El caso en curso se repetirá al continuar.' : 'La escena está detenida.';
  abrirDialogo('En pausa', detalle, [
    { texto: 'Continuar', principal: true, accion: reanudar },
    { texto: 'Salir', accion: salir },
  ]);
}

function reanudar(): void {
  if (!enPausa) return;
  if (visor?.contextoPerdido) {
    mostrarPausa();
    return;
  }
  enPausa = false;
  void pedirPantallaEncendida();
  paso.reiniciar();
  resolucion?.descartarVentana();
  ventana.vaciar();
  bucle.iniciar();
}

function alPerderContexto(): void {
  if (enPausa) mostrarPausa();
  else pausar();
}

function alRecuperarContexto(): void {
  visor?.ajustar();
  if (enPausa) mostrarPausa();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') pausar();
  else if (pantalla() === 'inicio') actualizaciones?.buscar();
});
window.addEventListener('pagehide', pausar);
vertical.addEventListener('change', () => {
  if (vertical.matches) pausar();
});
new ResizeObserver(() => {
  if (pantalla() === 'tactil') tactil.ubicarZonas();
  if (!visor || visor.contextoPerdido || pantalla() !== 'escena') return;
  visor.ajustar();
  // Cambiar el tamaño borra el lienzo: en pausa hay que redibujar a mano.
  if (!bucle.activo) visor.dibujar(paso.alfa, 0);
}).observe(document.body);

// --- Inicio ---

function estaInstalada(): boolean {
  return matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true);
}

const tactil = new PantallaTactil(elemento('tactil'), (resultado) => {
  registro.tactil = resultado;
  guardarRegistro(registro);
  irA('inicio');
});

function alPulsar(id: string, accion: () => void): void {
  elemento(id).addEventListener('click', accion);
}

alPulsar('b-barrido', () => void abrirEscena('barrido'));
alPulsar('b-resistencia', () => void abrirEscena('resistencia'));
alPulsar('b-escena', () => void abrirEscena('libre'));
alPulsar('b-tactil', () => {
  irA('tactil');
  tactil.abrir();
});
alPulsar('b-resultados', abrirResultados);
alPulsar('b-volver', () => irA('inicio'));
alPulsar('b-salir', () => {
  if (!preparando) salir();
});
alPulsar('b-compartir', () => void compartirRegistro(registro));
alPulsar('b-actualizar', () => actualizaciones?.aplicar());
alPulsar('b-panel', () => {
  panel.hidden = !panel.hidden;
  elemento('b-panel').setAttribute('aria-pressed', String(!panel.hidden));
  hastaPanel = 0;
});

// En iPhone la API Fullscreen no existe para elementos comunes; en PC sí.
if (typeof document.documentElement.requestFullscreen === 'function' && !estaInstalada()) {
  const boton = elemento('b-completa');
  boton.hidden = false;
  boton.addEventListener('click', () => {
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  });
}

elemento('est-version').textContent = `${__VERSION__} (${__COMMIT__})`;
elemento('est-instalada').textContent = estaInstalada() ? 'Sí' : 'No, abierta en el navegador';
elemento('ayuda-instalar').hidden = estaInstalada() || !/iPhone|iPad/.test(navigator.userAgent);
bloquearGestos(document.body);

const textoOffline = elemento('est-offline');
if (!import.meta.env.PROD || !('serviceWorker' in navigator)) textoOffline.textContent = 'No disponible aquí';
registrarServiceWorker(
  (estado) => {
    textoOffline.textContent = estado.guardados >= estado.total ? 'Listo' : `Incompleto (${estado.guardados}/${estado.total})`;
  },
  () => {
    elemento('actualizacion').hidden = false;
    // Ocupan el mismo lugar; quien recibe una versión nueva ya conoce la app.
    elemento('ayuda-instalar').hidden = true;
  },
)
  .then((a) => (actualizaciones = a))
  .catch(() => (textoOffline.textContent = 'No se pudo preparar'));

if (MODO_PRUEBA) {
  Object.assign(globalThis, {
    __curvaBrava: { visor: () => visor, registro, activo: () => bucle.activo, enPausa: () => enPausa },
  });
}
