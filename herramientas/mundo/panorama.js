// Panorama de 360° de una cordillera ficticia, trazado por rayos en un sombreador. Salida: imagen equirrectangular.
import * as THREE from 'three';

const FRAG = `
precision highp float; varying vec2 vUv; uniform vec4 uCaja; uniform vec3 uSol;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 nd(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);float a=h1(i),b=h1(i+vec2(1,0)),c=h1(i+vec2(0,1)),d=h1(i+vec2(1,1));return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));}
const mat2 R=mat2(.8,-.6,.6,.8);
// Ruido con crestas: la pendiente acumulada frena los detalles y deja valles lisos, como la erosión.
float sierra(vec2 p,int oct){float a=0.,b=1.;vec2 d=vec2(0);for(int i=0;i<12;i++){if(i>=oct)break;vec3 n=nd(p);d+=n.yz;float r=1.-abs(n.x*2.-1.);a+=b*mix(n.x,r*r,.45)/(1.+dot(d,d));b*=.5;p=R*p*2.;}return a;}
float monte(vec2 p,int oct){float r=length(p);float anillo=smoothstep(1.2,9.,r);float grande=nd(p*.09+3.).x;return (sierra(p*.23+7.3,oct)*(1.9+3.3*grande)*anillo)-1.05+.1*smoothstep(0.,3.,r);}
vec3 normal(vec2 p,float t){float e=.0011*t+.0006;int o=12;float h=monte(p,o);return normalize(vec3(h-monte(p+vec2(e,0),o),e,h-monte(p+vec2(0,e),o)));}
float nube(vec2 p){float a=0.,b=.5;vec2 q=p;for(int i=0;i<7;i++){a+=b*nd(q).x;b*=.52;q=R*q*2.03+vec2(1.7,.6);}return a;}
vec3 cielo(vec3 d){float s=max(0.,dot(d,uSol));float y=max(0.,d.y);vec3 c=mix(vec3(.50,.66,.86),vec3(.065,.17,.44),pow(y,.52));c=mix(c,vec3(.93,.86,.74),pow(1.-y,9.)*.55*(.35+.65*s));c+=vec3(1.,.82,.55)*(pow(s,6.)*.16+pow(s,60.)*.32);
 if(d.y>.012){vec2 p=d.xz/(d.y+.11);float w=nube(p*.55+4.);float n=nube(p*vec2(.62,.95)+w*1.5+9.);float cob=smoothstep(.49,.70,n);float den=nube(p*vec2(.62,.95)+w*1.5+9.+uSol.xz*.16);float ilum=clamp(.62+(n-den)*4.2,0.,1.);vec3 col=mix(vec3(.50,.55,.64),vec3(1.18,1.11,1.0),ilum);col+=vec3(1.,.8,.5)*pow(s,10.)*.5;c=mix(c,col,cob*.93*smoothstep(.012,.15,d.y));float cir=smoothstep(.45,.85,nube(p*vec2(.24,1.6)+20.));c=mix(c,vec3(1.05,1.03,1.),cir*.26*smoothstep(.1,.5,d.y));}
 return c;}
void main(){vec2 u=uCaja.xy+vUv*uCaja.zw;float a=(u.x-.5)*6.2831853,e=(u.y-.5)*3.14159265;vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));vec3 o=vec3(0.,.42,0.);vec3 col;
 float t=.6,h=0.;bool toca=false;if(d.y<.55){float ta=t;for(int i=0;i<620;i++){vec3 p=o+d*t;h=p.y-monte(p.xz,9);if(h<0.){toca=true;break;}ta=t;t+=max(h*.26,.0016*t);if(t>60.||p.y>5.2)break;}
  // Bisección: sin ella, el paso del rayo deja franjas horizontales en las laderas.
  if(toca){float tb=t;for(int i=0;i<14;i++){float tm=(ta+tb)*.5;vec3 p=o+d*tm;if(p.y<monte(p.xz,9))tb=tm;else ta=tm;}t=tb;}}
 vec3 s=cielo(d);
 if(toca){vec3 p=o+d*t;vec3 n=normal(p.xz,t);float som=1.;float q=.03;for(int i=0;i<60;i++){vec3 r=p+uSol*q;float k=r.y-monte(r.xz,7);som=min(som,.5+.5*k/(q*.05));if(k<-.02*q)break;q+=clamp(k*.8,.02,.5);if(r.y>4.6)break;}som=clamp(som,0.,1.);
  float dt=fract(sin(dot(floor(p.xz*300.),vec2(12.9,78.2)))*43758.5);float on=nd(p.xz*1.6).x*3.4+nd(p.xz*5.).x*1.1;float est=mix(.5,nd(vec2(p.y*17.+on,p.x*1.5+on)).x,.6);vec3 roca=mix(vec3(.235,.19,.165),vec3(.43,.35,.295),est)*(.8+.35*nd(p.xz*9.).x);roca=mix(roca,vec3(.40,.24,.17),smoothstep(.5,.8,nd(p.xz*.6+11.).x)*.55);
  vec3 ichu=mix(vec3(.42,.36,.17),vec3(.27,.29,.13),nd(p.xz*2.3).x)*(.82+.3*nd(p.xz*30.).x);float llano=smoothstep(.62,.84,n.y+.12*(nd(p.xz*5.).x-.5));vec3 alb=mix(roca,ichu,llano*smoothstep(1.35,.55,p.y));
  float nieve=smoothstep(1.02,1.42,p.y+.5*(nube(p.xz*1.7)-.5)+.25*(n.y-.7))*smoothstep(.42,.66,n.y+.1*nd(p.xz*12.).x);alb=mix(alb,vec3(.88,.91,.96),nieve);
  float dif=max(0.,dot(n,uSol))*som;vec3 luz=vec3(2.55,2.22,1.78)*dif+vec3(.30,.40,.58)*(.55+.45*n.y)+vec3(.30,.25,.19)*max(0.,.5-.5*n.y);col=alb*luz;
  float bru=1.-exp(-pow(t*.043,1.35));vec3 b=mix(vec3(.55,.67,.83),vec3(.95,.84,.68),pow(max(0.,dot(d,uSol)),4.)*.7);col=mix(col,b,clamp(bru,0.,.94));}
 else col=s;
 float di=dot(d,uSol);if(!toca)col+=vec3(1.,.93,.8)*smoothstep(.99985,.99995,di)*3.;
 col=pow(clamp(col,0.,1.),vec3(1./2.2));gl_FragColor=vec4(col,1.);}`;

export function sol() { return new THREE.Vector3(-0.62, 0.5, 0.6).normalize(); }

/** Renderiza la franja útil (de -14° a 90°) por baldosas, para no agotar el tiempo de la GPU. */
export function panorama(ancho) {
  const alto = Math.round(ancho / 2), y0 = 0.42, H = Math.round(alto * (1 - y0)), R = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }), B = 256, c = document.createElement('canvas'); c.width = ancho; c.height = H; const g = c.getContext('2d'); R.setSize(B, B, false);
  const m = new THREE.ShaderMaterial({ fragmentShader: FRAG, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', uniforms: { uCaja: { value: new THREE.Vector4() }, uSol: { value: sol() } }, toneMapped: false }), e = new THREE.Scene(), cam = new THREE.Camera(); e.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
  return { lienzo: c, y0, *baldosas() { for (let y = 0; y < H; y += B) for (let x = 0; x < ancho; x += B) { m.uniforms.uCaja.value.set(x / ancho, y0 + (y / H) * (1 - y0), B / ancho, (B / H) * (1 - y0)); R.render(e, cam); g.drawImage(R.domElement, x, H - y - B); yield (y * ancho + x * B) / (H * ancho); } } };
}
export default async (ancho) => { const p = panorama(+ancho); const b = p.baldosas(); while (!b.next().done) await new Promise((r) => setTimeout(r)); return { 'panorama.webp': p.lienzo.toDataURL('image/webp', 0.9) }; };
