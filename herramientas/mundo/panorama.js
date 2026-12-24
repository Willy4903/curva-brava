// Panorama de 360° de cada pista, trazado por rayos en un sombreador. El relieve y el cielo están en cielos.js.
import * as THREE from 'three';
import { AMBIENTES } from '/src/datos/ambientes.ts';
import { CIELOS } from './cielos.js';

const FRAG = (B) => `
precision highp float; varying vec2 vUv; uniform vec4 uCaja; uniform vec3 uSol;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 nd(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);float a=h1(i),b=h1(i+vec2(1,0)),c=h1(i+vec2(0,1)),d=h1(i+vec2(1,1));return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));}
const mat2 R=mat2(.8,-.6,.6,.8);
// Ruido con crestas: la pendiente acumulada frena los detalles y deja valles lisos, como la erosión.
float sierra(vec2 p,int oct){float a=0.,b=1.;vec2 d=vec2(0);for(int i=0;i<12;i++){if(i>=oct)break;vec3 n=nd(p);d+=n.yz;float r=1.-abs(n.x*2.-1.);a+=b*mix(n.x,r*r,.45)/(1.+dot(d,d));b*=.5;p=R*p*2.;}return a;}
${B.monte}
vec3 normal(vec2 p,float t){float e=.0011*t+.0006;int o=12;float h=monte(p,o);return normalize(vec3(h-monte(p+vec2(e,0),o),e,h-monte(p+vec2(0,e),o)));}
float nube(vec2 p){float a=0.,b=.5;vec2 q=p;for(int i=0;i<7;i++){a+=b*nd(q).x;b*=.52;q=R*q*2.03+vec2(1.7,.6);}return a;}
${B.cielo}
${B.material}
void main(){vec2 u=uCaja.xy+vUv*uCaja.zw;float a=(u.x-.5)*6.2831853,e=(u.y-.5)*3.14159265;vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));vec3 o=vec3(0.,.42,0.);vec3 col;
 float t=.6,h=0.;bool toca=false;if(d.y<.62){float ta=t;for(int i=0;i<620;i++){vec3 p=o+d*t;h=p.y-monte(p.xz,9);if(h<0.){toca=true;break;}ta=t;t+=max(h*.26,.0016*t);if(t>60.||p.y>5.2)break;}
  // Bisección: sin ella, el paso del rayo deja franjas horizontales en las laderas.
  if(toca){float tb=t;for(int i=0;i<14;i++){float tm=(ta+tb)*.5;vec3 p=o+d*tm;if(p.y<monte(p.xz,9))tb=tm;else ta=tm;}t=tb;}}
 vec3 s=cielo(d);
 if(toca){vec3 p=o+d*t;vec3 n=normal(p.xz,t);float som=1.;float q=.03;for(int i=0;i<60;i++){vec3 r=p+uSol*q;float k=r.y-monte(r.xz,7);som=min(som,.5+.5*k/(q*.05));if(k<-.02*q)break;q+=clamp(k*.8,.02,.5);if(r.y>4.6)break;}som=clamp(som,0.,1.);
  vec3 emite=vec3(0);vec3 alb=material(p,n,t,emite);
  float dif=max(0.,dot(n,uSol))*som;vec3 luz=${B.solP}*dif+${B.cieloP}*(.55+.45*n.y)+${B.reboteP}*max(0.,.5-.5*n.y);col=alb*luz+emite;
  float bru=1.-exp(-pow(t*${B.brumaD},1.35));${B.capas??""}vec3 b=mix(${B.brumaA},${B.brumaB},pow(max(0.,dot(d,uSol)),4.)*.7);col=mix(col,b,clamp(bru,0.,.94));}
 else col=s;
 float di=dot(d,uSol);${B.astro}
 col=pow(clamp(col,0.,1.),vec3(1./2.2));gl_FragColor=vec4(col,1.);}`;

export const sol = (id) => new THREE.Vector3(...AMBIENTES[id].sol).normalize();

/** Renderiza la franja útil (de -14° a 90°) por baldosas, para no agotar el tiempo de la GPU. */
export function panorama(id, ancho) {
  const alto = Math.round(ancho / 2), y0 = 0.42, H = Math.round(alto * (1 - y0)), R = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }), B = 256, c = document.createElement('canvas'); c.width = ancho; c.height = H; const g = c.getContext('2d'); R.setSize(B, B, false);
  const m = new THREE.ShaderMaterial({ fragmentShader: FRAG(CIELOS[id]), vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', uniforms: { uCaja: { value: new THREE.Vector4() }, uSol: { value: sol(id) } }, toneMapped: false }), e = new THREE.Scene(), cam = new THREE.Camera(); e.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
  return { lienzo: c, y0, *baldosas() { for (let y = 0; y < H; y += B) for (let x = 0; x < ancho; x += B) { m.uniforms.uCaja.value.set(x / ancho, y0 + (y / H) * (1 - y0), B / ancho, (B / H) * (1 - y0)); R.render(e, cam); g.drawImage(R.domElement, x, H - y - B); yield (y * ancho + x * B) / (H * ancho); } } };
}
export default async (id, ancho) => { const p = panorama(id, +ancho); const b = p.baldosas(); while (!b.next().done) await new Promise((r) => setTimeout(r)); return { 'panorama.webp': p.lienzo.toDataURL('image/webp', 0.9) }; };
