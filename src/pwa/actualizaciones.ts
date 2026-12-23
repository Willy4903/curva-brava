export interface EstadoSinConexion {
  version: string;
  guardados: number;
  total: number;
}

export interface Actualizaciones {
  /** Aplica la versión en espera y recarga. Solo debe llamarse fuera de una prueba o carrera. */
  aplicar(): void;
  buscar(): void;
}

function consultarEstado(sw: ServiceWorker): Promise<EstadoSinConexion> {
  return new Promise((resolver) => {
    const canal = new MessageChannel();
    canal.port1.onmessage = (e: MessageEvent<EstadoSinConexion>) => resolver(e.data);
    sw.postMessage('estado', [canal.port2]);
  });
}

export async function registrarServiceWorker(
  alListo: (estado: EstadoSinConexion) => void,
  alHaberNueva: () => void,
): Promise<Actualizaciones | undefined> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return undefined;
  const registro = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
  let aceptada = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // El primer control tras instalar no exige recargar; solo una actualización aceptada.
    if (aceptada) location.reload();
  });

  const vigilar = (sw: ServiceWorker | null) => {
    if (!sw) return;
    const revisar = () => {
      if (sw.state === 'installed' && registro.active) alHaberNueva();
    };
    revisar();
    sw.addEventListener('statechange', revisar);
  };
  vigilar(registro.waiting);
  vigilar(registro.installing);
  registro.addEventListener('updatefound', () => vigilar(registro.installing));

  void navigator.serviceWorker.ready.then(async (r) => {
    if (r.active) alListo(await consultarEstado(r.active));
  });

  return {
    aplicar() {
      if (!registro.waiting) return;
      aceptada = true;
      registro.waiting.postMessage('activar');
    },
    buscar() {
      // Sin conexión falla y es normal: se intentará la próxima vez.
      registro.update().catch(() => undefined);
    },
  };
}
