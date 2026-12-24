// Genera public/modelos/<modelo>.glb. Uso: npm run auto, o node herramientas/auto/generar.mjs <modelo> [--rapido]
import { mkdirSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { Arbol, hornear, juntar } from './geometria.mjs';
import { construir, EJE_D, EJE_T, RADIO, rueda, VIA } from './deportivo.mjs';

// --rapido omite la oclusión y la versión baja; sirve para revisar la forma.
const RAPIDO = process.argv.includes('--rapido');
const MODELO = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'deportivo';
const doc = new Document();
const buffer = doc.createBuffer();
const escena = doc.createScene(MODELO);
const materiales = new Map();
const material = (n) => { if (!materiales.has(n)) materiales.set(n, doc.createMaterial(n)); return materiales.get(n); };
const cuenta = {};
function malla(nombre, geo, mat) {
  const p = doc.createPrimitive().setMaterial(material(mat));
  p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(geo.getAttribute('position').array).setBuffer(buffer));
  p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(geo.getAttribute('normal').array).setBuffer(buffer));
  if (geo.getAttribute('color')) p.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(geo.getAttribute('color').array).setBuffer(buffer));
  cuenta[nombre] = geo.getAttribute('position').count / 3;
  return doc.createMesh(nombre).addPrimitive(p);
}

for (const [version, detalle, conAo] of RAPIDO ? [['alto', 0.8, false]] : [['alto', 1, true], ['medio', 0.33, true], ['bajo', 0.17, true], ['lejos', 0.07, true]]) {
  const sencillo = version === 'bajo' || version === 'lejos';
  const P = construir({ detalle, sencillo, modelo: MODELO });
  const G = Object.fromEntries(Object.entries(P).filter(([, l]) => l.length).map(([k, l]) => [k, juntar(l)]));
  const { P: W, pinza } = rueda({ detalle: detalle === 1 ? 1 : detalle > 0.3 ? 0.55 : detalle > 0.1 ? 0.3 : 0.1, sencillo });
  const R = Object.fromEntries(Object.entries(W).map(([k, l]) => [k, juntar(l)]));
  if (conAo) {
    const ruedas = [EJE_D, EJE_T].flatMap((z) => [VIA, -VIA].map((x) => { const g = R.caucho.clone(); g.translate(x, RADIO, z); return g; }));
    const arbol = new Arbol([...Object.entries(G).filter(([k]) => !['lente', 'vidrio'].includes(k)).map(([, g]) => g), ...ruedas]);
    for (const [k, g] of Object.entries(G)) if (!['lente', 'vidrio', 'luz', 'piloto'].includes(k)) hornear(g, arbol, { rayos: 36, fuerza: 0.95 });
    const propio = new Arbol(Object.values(R));
    for (const g of Object.values(R)) hornear(g, propio, { rayos: 28, alcance: 0.16, fuerza: 0.85 });
  }
  const raiz = doc.createNode(version);
  escena.addChild(raiz);
  for (const [k, g] of Object.entries(G)) raiz.addChild(doc.createNode(`${version}-${k}`).setMesh(malla(`${version}-${k}`, g, k)));
  const nr = doc.createNode(`${version}-rueda`);
  escena.addChild(nr);
  for (const [k, g] of Object.entries(R)) nr.addChild(doc.createNode(`${version}-rueda-${k}`).setMesh(malla(`${version}-rueda-${k}`, g, k)));
  const gp = juntar(pinza);
  escena.addChild(doc.createNode(`${version}-pinza`).setMesh(malla(`${version}-pinza`, gp, 'pinza')));
}
await MeshoptEncoder.ready;
await doc.transform(weld(), dedup({ propertyTypes: ['Accessor', 'Mesh'] }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10 }));
mkdirSync('public/modelos', { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await io.write(process.env.SALIDA ?? `public/modelos/${MODELO}.glb`, doc);
for (const v of RAPIDO ? ['alto'] : ['alto', 'medio', 'bajo', 'lejos']) { const c = Object.entries(cuenta).filter(([k]) => k.startsWith(v)), cuerpo = c.filter(([k]) => !/rueda|pinza/.test(k)).reduce((a, [, n]) => a + n, 0), r = c.filter(([k]) => /rueda|pinza/.test(k)).reduce((a, [, n]) => a + n, 0); console.log(v, 'cuerpo', cuerpo, 'rueda', r, 'total', cuerpo + r * 4); }
