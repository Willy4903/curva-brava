import {
  type BufferGeometry,
  type Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three';
import { AMBIENTES, type Ambiente, type IdPista } from '../datos/ambientes';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface MapaAlturas {
  muestras: number;
  lado: number;
  cx: number;
  cz: number;
  alturas: Float32Array;
}

export interface RecursosMundo {
  id: IdPista;
  ambiente: Ambiente;
  panorama: Texture;
  terreno: Texture;
  luz: Texture;
  /** Píxeles del mapa de luz: sol en R y cielo visible en G. */
  luzDatos: Uint8ClampedArray;
  detalle: Texture;
  asfalto: Texture;
  asfaltoN: Texture;
  berma: Texture;
  bermaN: Texture;
  muro: Texture;
  muroN: Texture;
  mata: Texture;
  /** Dos especies de árbol, lado a lado. Perú no tiene. */
  plantas: Texture | undefined;
  alturas: MapaAlturas;
  modelo: Group;
}

async function imagen(ruta: string): Promise<HTMLImageElement> {
  const im = new Image();
  im.src = ruta;
  await im.decode();
  return im;
}

function textura(im: HTMLImageElement, color: boolean, repetir: boolean, anisotropia = 4): Texture {
  const t = new Texture(im);
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  if (repetir) t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = anisotropia;
  t.needsUpdate = true;
  return t;
}

/** Lo que comparten todas las pistas y los autos ya cargados se conserva al cambiar de pista. */
let comunes: Promise<HTMLImageElement[]> | undefined;
const autos = new Map<string, Promise<Group>>();

export async function cargarRecursos(id: IdPista, auto: string, alAvanzar: (fraccion: number) => void): Promise<RecursosMundo> {
  const base = `mundo/${id}/`;
  const ambiente = AMBIENTES[id];
  let listos = 0;
  const total = 12;
  const contar = async <T>(p: Promise<T>): Promise<T> => {
    const r = await p;
    alAvanzar(++listos / total);
    return r;
  };
  const im = (n: string) => contar(imagen(`${base}${n}.webp`));
  comunes ??= Promise.all(['asfalto', 'asfalto-n', 'detalle'].map((n) => imagen(`mundo/comun/${n}.webp`)));
  if (!autos.has(auto)) autos.set(auto, new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`modelos/${auto}.glb`).then((g) => g.scene));
  // Una descarga fallida no debe quedar guardada: el siguiente intento empieza de nuevo.
  comunes.catch(() => (comunes = undefined));
  autos.get(auto)!.catch(() => autos.delete(auto));
  const [panorama, terreno, luz, berma, bermaN, muro, muroN, mata, plantas, bin, [asfalto, asfaltoN, detalle], modelo] = await Promise.all([
    im('panorama'), im('terreno'), im('luz'), im('berma'), im('berma-n'), im('muro'), im('muro-n'), im('mata'), id === 'peru' ? contar(Promise.resolve(undefined)) : im('plantas'),
    contar(fetch(`${base}terreno.bin`).then((r) => {
      if (!r.ok) throw new Error('No se pudo cargar el terreno');
      return r.arrayBuffer();
    })),
    contar(comunes),
    contar(autos.get(auto)!),
  ]);
  const [muestras, lado, cx, cz, minimo, maximo] = new Float32Array(bin, 0, 6);
  const crudas = new Uint16Array(bin, 24, muestras * muestras);
  const alturas = Float32Array.from(crudas, (v) => minimo + (v / 65535) * (maximo - minimo));

  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(luz, 0, 0);
  const tp = textura(panorama, true, false, 1);
  tp.wrapS = RepeatWrapping;
  tp.generateMipmaps = false;
  tp.minFilter = LinearFilter;
  return {
    id,
    ambiente,
    panorama: tp,
    terreno: textura(terreno, true, false, 8),
    luz: textura(luz, false, false, 1),
    luzDatos: g.getImageData(0, 0, 512, 512).data,
    detalle: textura(detalle, false, true),
    asfalto: textura(asfalto, true, true, 8),
    asfaltoN: textura(asfaltoN, false, true, 4),
    berma: textura(berma, true, true),
    bermaN: textura(bermaN, false, true),
    muro: textura(muro, true, true),
    muroN: textura(muroN, false, true),
    mata: textura(mata, true, false),
    plantas: plantas && textura(plantas, true, false),
    alturas: { muestras, lado, cx, cz, alturas },
    modelo,
  };
}

export function alturaTerreno(m: MapaAlturas, x: number, z: number): number {
  const n = m.muestras;
  const u = Math.min(n - 1.001, Math.max(0, ((x - m.cx) / m.lado + 0.5) * (n - 1)));
  const v = Math.min(n - 1.001, Math.max(0, ((z - m.cz) / m.lado + 0.5) * (n - 1)));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = u - i;
  const b = v - j;
  const h = m.alturas;
  const k = j * n + i;
  return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b;
}

/** Luz precalculada en un punto: canal 0 es el sol directo, 1 el cielo visible y 2 las farolas, de 0 a 1. */
export function luzEn(r: RecursosMundo, x: number, z: number, canal: 0 | 1 | 2): number {
  const { cx, cz, lado } = r.alturas;
  const i = Math.min(511, Math.max(0, Math.round(((x - cx) / lado + 0.5) * 511)));
  const j = Math.min(511, Math.max(0, Math.round(((z - cz) / lado + 0.5) * 511)));
  return r.luzDatos[(j * 512 + i) * 4 + canal] / 255;
}

export function contarTriangulos(g: BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
}
