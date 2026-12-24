import { type Material, MeshStandardMaterial, type Texture, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import type { RecursosMundo } from './recursos';

/** Dirección hacia el sol; debe coincidir con herramientas/mundo/panorama.js. */
export const SOL: readonly [number, number, number] = [-0.6218, 0.5014, 0.6017];

type Parche = (s: WebGLProgramParametersWithUniforms) => void;

function parchar(m: Material, clave: string, parche: Parche): void {
  m.onBeforeCompile = parche;
  m.customProgramCacheKey = () => clave;
}

function cajaTerreno(r: RecursosMundo): Vector4 {
  const { cx, cz, lado } = r.alturas;
  return new Vector4(cx - lado / 2, cz - lado / 2, 1 / lado, 0);
}

const VERTICE = 'varying vec3 vMundo;\n#include <common>';
/** Funciona con mallas simples e instanciadas. */
const POSICION = `#include <project_vertex>
  vec4 mundoP = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mundoP = instanceMatrix * mundoP;
  #endif
  vMundo = (modelMatrix * mundoP).xyz;`;

/** Aplica el sol y la oclusión precalculados del relieve a un material iluminado. */
export function conLuzHorneada<T extends MeshStandardMaterial>(m: T, r: RecursosMundo, extra = ''): T {
  const caja = { value: cajaTerreno(r) };
  parchar(m, `luz-horneada${extra}`, (s) => {
    s.uniforms.uLuz = { value: r.luz };
    s.uniforms.uCaja = caja;
    s.vertexShader = s.vertexShader.replace('#include <common>', VERTICE).replace('#include <project_vertex>', POSICION);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', 'varying vec3 vMundo; uniform sampler2D uLuz; uniform vec4 uCaja;\n#include <common>')
      .replace('#include <map_fragment>', `#include <map_fragment>\n${extra}`)
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // La imagen tiene la fila superior en z mínimo.
        vec2 luzH = texture2D(uLuz, vec2((vMundo.x - uCaja.x) * uCaja.z, 1.0 - (vMundo.z - uCaja.y) * uCaja.z)).rg;
        reflectedLight.directDiffuse *= luzH.r; reflectedLight.directSpecular *= luzH.r;
        reflectedLight.indirectDiffuse *= luzH.g; reflectedLight.indirectSpecular *= luzH.g;`,
      );
  });
  return m;
}

/** Terreno con color e iluminación precalculados y detalle fino de cerca: pradera en llano y roca en pendiente. */
export function materialTerreno(m: Material, detalle: Texture): void {
  parchar(m, 'terreno', (s) => {
    s.uniforms.uDetalle = { value: detalle };
    s.vertexShader = s.vertexShader.replace('#include <common>', `varying vec3 vNormalT;\n${VERTICE}`).replace('#include <project_vertex>', `${POSICION}\n vNormalT = normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying vec3 vMundo; varying vec3 vNormalT; uniform sampler2D uDetalle;\n#include <common>').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float roca = smoothstep(.86, .70, normalize(vNormalT).y);
      float pasto = texture2D(uDetalle, vMundo.xz * .17).r * .62 + texture2D(uDetalle, vMundo.zx * .031).r * .38;
      float piedra = texture2D(uDetalle, vec2(vMundo.x + vMundo.z, vMundo.y * 1.3) * .085).g * .6 + texture2D(uDetalle, vMundo.xz * .021).g * .4;
      float cerca = exp(-length(vMundo - cameraPosition) * .0035);
      diffuseColor.rgb *= mix(1., mix(pasto, piedra, roca) * 2.15, .35 + .65 * cerca);`,
    );
  });
}

/** Sol que recibe el auto, de 0 a 1: así se oscurece al entrar en la sombra de un cerro, igual que la pista. */
export const solEnAuto = { value: 1 };
const SOL_EN_AUTO = '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= uSolAuto; reflectedLight.directSpecular *= uSolAuto;';

export function conSolDelAuto<T extends Material>(m: T): T {
  parchar(m, 'sol-auto', (s) => {
    s.uniforms.uSolAuto = solEnAuto;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform float uSolAuto;\n#include <common>').replace('#include <lights_fragment_end>', SOL_EN_AUTO);
  });
  return m;
}

/**
 * Un solo material para un auto entero: pintura, vidrio, goma y metal se distinguen por el atributo `acabado`
 * (pintura, rugosidad, metal, luz). Con `rivales`, cada instancia trae sus colores, su sol y sus luces de freno.
 */
export function materialUnido(rivales: boolean): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: 2 });
  parchar(m, rivales ? 'unido-rivales' : 'unido', (s) => {
    s.uniforms.uSolAuto = solEnAuto;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `attribute vec4 acabado; varying vec4 vAcabado; varying vec3 vPintura; varying vec2 vEstado; uniform float uSolAuto;
        ${rivales ? 'attribute vec3 iPintura; attribute vec3 iFranja; attribute vec2 iEstado;' : ''}\n#include <common>`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAcabado = acabado;
        ${rivales ? `vEstado = iEstado;
        // Dos franjas a lo largo de la carrocería.
        float franja = smoothstep(.09, .11, abs(position.x)) * smoothstep(.31, .29, abs(position.x)) * step(.35, normal.y);
        vPintura = mix(vec3(1.), mix(iPintura, iFranja, franja), acabado.x);` : 'vEstado = vec2(uSolAuto, 0.); vPintura = vec3(1.);'}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', 'varying vec4 vAcabado; varying vec3 vPintura; varying vec2 vEstado;\n#include <common>')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vPintura;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAcabado.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAcabado.z;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = vAcabado.w > 1.5 ? vec3(1., .07, .05) * (.35 + 2.6 * vEstado.y) : vAcabado.w > .5 ? vec3(1.3, 1.45, 1.7) : vec3(0.);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= vEstado.x; reflectedLight.directSpecular *= vEstado.x;');
  });
  return m;
}

/** Microescamas de la pintura metálica. Solo alteran la capa base; el barniz queda liso. */
export function conEscamas(m: MeshStandardMaterial): void {
  parchar(m, 'escamas', (s) => {
    s.uniforms.uSolAuto = solEnAuto;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform float uSolAuto;\n#include <common>').replace('#include <lights_fragment_end>', SOL_EN_AUTO);
    s.vertexShader = s.vertexShader.replace('#include <common>', 'varying vec3 vObj;\n#include <common>').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying vec3 vObj;\nfloat az(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\n#include <common>').replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      { vec3 c = floor(vObj * uEscala); float f = smoothstep(9., 2.5, length(vViewPosition)); normal = normalize(normal + (vec3(az(c), az(c + 7.), az(c + 13.)) - .5) * .055 * f); }`,
    );
    // Las posiciones del GLB están cuantizadas a [-1, 1]; la escala compensa el tamaño real.
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vObj;', 'varying vec3 vObj; const float uEscala = 2600.;');
  });
}
