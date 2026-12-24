// Relieve lejano, cielo y materiales de cada pista, en GLSL. Una unidad equivale a un kilómetro.
// Cada ambiente define: monte(p, oct), cielo(d), material(p, n, t, emite), luces, bruma y astro.

const SOL_DISCO = 'if(!toca)col+=vec3(1.,.93,.8)*smoothstep(.99985,.99995,di)*3.;';
const LUNA = 'if(!toca){float l=smoothstep(.99955,.99968,di);vec3 q=normalize(cross(uSol,vec3(0,1,0)));vec2 w=vec2(dot(d,q),dot(d,cross(q,uSol)))*140.;col=mix(col,vec3(.98,.96,.88)*(.78+.3*nd(w*.9+3.).x-.16*smoothstep(.45,.7,nd(w*.45+8.).x)),l);}';
const ESTRELLAS = `float estrellas(vec3 d){vec2 q=vec2(atan(d.z,d.x)*160.,asin(clamp(d.y,-1.,1.))*160.);vec2 i=floor(q),f=fract(q)-.5;float r=h1(i+7.);vec2 o=(vec2(h1(i+1.3),h1(i+9.1))-.5)*.7;return step(.955,r)*smoothstep(.11,.02,length((f-o)*vec2(max(.25,cos(asin(d.y))),1.)))*(.35+.9*h1(i+3.));}`;

export const CIELOS = {
  peru: {
    monte: `float monte(vec2 p,int oct){float r=length(p);float anillo=smoothstep(1.2,9.,r);float grande=nd(p*.09+3.).x;return (sierra(p*.23+7.3,oct)*(1.9+3.3*grande)*anillo)-1.05+.1*smoothstep(0.,3.,r);}`,
    cielo: `vec3 cielo(vec3 d){float s=max(0.,dot(d,uSol));float y=max(0.,d.y);vec3 c=mix(vec3(.50,.66,.86),vec3(.065,.17,.44),pow(y,.52));c=mix(c,vec3(.93,.86,.74),pow(1.-y,9.)*.55*(.35+.65*s));c+=vec3(1.,.82,.55)*(pow(s,6.)*.16+pow(s,60.)*.32);
 if(d.y>.012){vec2 p=d.xz/(d.y+.11);float w=nube(p*.55+4.);float n=nube(p*vec2(.62,.95)+w*1.5+9.);float cob=smoothstep(.49,.70,n);float den=nube(p*vec2(.62,.95)+w*1.5+9.+uSol.xz*.16);float ilum=clamp(.62+(n-den)*4.2,0.,1.);vec3 col=mix(vec3(.50,.55,.64),vec3(1.18,1.11,1.0),ilum);col+=vec3(1.,.8,.5)*pow(s,10.)*.5;c=mix(c,col,cob*.93*smoothstep(.012,.15,d.y));float cir=smoothstep(.45,.85,nube(p*vec2(.24,1.6)+20.));c=mix(c,vec3(1.05,1.03,1.),cir*.26*smoothstep(.1,.5,d.y));}
 return c;}`,
    material: `vec3 material(vec3 p,vec3 n,float t,inout vec3 emite){float on=nd(p.xz*1.6).x*3.4+nd(p.xz*5.).x*1.1;float est=mix(.5,nd(vec2(p.y*17.+on,p.x*1.5+on)).x,.6);vec3 roca=mix(vec3(.235,.19,.165),vec3(.43,.35,.295),est)*(.8+.35*nd(p.xz*9.).x);roca=mix(roca,vec3(.40,.24,.17),smoothstep(.5,.8,nd(p.xz*.6+11.).x)*.55);
  vec3 ichu=mix(vec3(.42,.36,.17),vec3(.27,.29,.13),nd(p.xz*2.3).x)*(.82+.3*nd(p.xz*30.).x);float llano=smoothstep(.62,.84,n.y+.12*(nd(p.xz*5.).x-.5));vec3 alb=mix(roca,ichu,llano*smoothstep(1.35,.55,p.y));
  float nieve=smoothstep(1.02,1.42,p.y+.5*(nube(p.xz*1.7)-.5)+.25*(n.y-.7))*smoothstep(.42,.66,n.y+.1*nd(p.xz*12.).x);alb=mix(alb,vec3(.88,.91,.96),nieve);return alb;}`,
    solP: 'vec3(2.55,2.22,1.78)', cieloP: 'vec3(.30,.40,.58)', reboteP: 'vec3(.30,.25,.19)',
    brumaD: '.043', brumaA: 'vec3(.55,.67,.83)', brumaB: 'vec3(.95,.84,.68)', astro: SOL_DISCO,
  },

  // Selva atlántica: morros de granito que asoman del dosel, bancos de niebla y cielo de lluvia.
  brasil: {
    monte: `float copas(vec2 p){vec2 i=floor(p),f=fract(p);float m=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 o=vec2(h1(i+g),h1(i+g+31.7))*.8+.1;m=min(m,length(g+o-f));}return sqrt(max(0.,1.-m*m));}
float morro(vec2 p){float h=0.;vec2 i=floor(p*.17);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=i+vec2(x,y);float r=h1(g+4.7);if(r<.52)continue;vec2 c=(g+.2+.6*vec2(h1(g+1.1),h1(g+2.3)))/.17;float R=.75+1.15*h1(g+5.5);vec2 z=(p-c)*vec2(1.,.62+.8*h1(g+8.8));z+=(nd(p*2.3+g).yz)*.10+vec2(nd(p*.9+g.yx).x-.5)*.55;float d=length(z)/R;h=max(h,(1.1+2.1*r)*pow(max(0.,1.-pow(d,1.9)),.8));}return h;}
float monte(vec2 p,int oct){float r=length(p);float a=smoothstep(.9,5.,r);float s=nd(p*.21+2.).x*1.25+nd(p*.55+9.).x*.42+nd(p*1.4).x*.15;float h=s*a*1.25+morro(p+nd(p*1.3).yz*.03)*smoothstep(2.6,5.5,r)*.82-.62;if(oct>7)h+=copas(p*26.)*.028+copas(p*61.)*.011;return h;}`,
    cielo: `vec3 cielo(vec3 d){float y=max(0.,d.y);vec2 p=d.xz/(y+.16);float n=nube(p*.7+3.);float m=nube(p*1.7+n*2.2);vec3 c=mix(vec3(.46,.50,.53),vec3(.74,.77,.77),smoothstep(.35,.68,m*.55+n*.5));c=mix(c,vec3(.33,.37,.41),smoothstep(.5,.72,n)*.75);c=mix(vec3(.80,.83,.82),c,smoothstep(0.,.3,y));float s=max(0.,dot(d,uSol));return c+vec3(.35,.32,.25)*pow(s,7.)*.55;}`,
    material: `vec3 material(vec3 p,vec3 n,float t,inout vec3 emite){float v=nd(p.xz*7.).x,w=nd(p.xz*31.).x,c=h1(floor(p.xz*26.));vec3 selva=mix(vec3(.035,.085,.022),vec3(.12,.20,.045),v*.6+c*.4)*(.65+.7*w);selva=mix(selva,vec3(.20,.19,.06),step(.93,c)*.6);selva=mix(selva,vec3(.28,.13,.24),step(.985,c)*.7);float ch=nd(vec2(p.x*9.+p.z*7.,p.y*1.6)).x;vec3 gra=mix(vec3(.15,.145,.14),vec3(.33,.32,.30),ch*.7+.3*w);gra=mix(gra,vec3(.05,.06,.045),smoothstep(.55,.75,nd(vec2(p.x*16.-p.z*13.,p.y*.8)).x)*.6);return mix(selva,gra,smoothstep(.60,.40,n.y+.12*(v-.5)));}`,
    solP: 'vec3(1.05,1.0,.88)', cieloP: 'vec3(.86,.95,.98)', reboteP: 'vec3(.12,.16,.09)',
    brumaD: '.075', brumaA: 'vec3(.66,.72,.73)', brumaB: 'vec3(.86,.86,.80)',
    capas: 'float ban=smoothstep(.62,.05,p.y+.28*(nube(p.xz*.42+5.)-.5))*smoothstep(1.4,5.,t)*smoothstep(.36,.62,nube(p.xz*.33+11.));bru=max(bru,ban*.86);', astro: '',
  },

  // Cornisa mediterránea: al sur (z positivo) mar abierto con islas; al norte, sierra caliza con terrazas.
  italia: {
    monte: `float monte(vec2 p,int oct){float r=length(p);float costa=p.y-.28-.55*(nd(p*.5+2.).x-.5)-.12*nd(p*2.1).x;float tierra=smoothstep(.12,-.5,costa);float h=tierra*(.12+sierra(p*.34+1.7,oct)*(.9+1.9*nd(p*.13+6.).x)*smoothstep(.5,6.,r));vec2 q=p-vec2(3.6,7.4);float isla=.95*exp(-dot(q,q)*1.1)+.5*exp(-dot(q-vec2(1.6,.5),q-vec2(1.6,.5))*1.7);vec2 w=p-vec2(-7.5,8.2);isla+=.8*exp(-dot(w*vec2(.55,1.),w*vec2(.55,1.))*.8);isla*=.75+.5*nd(p*1.7).x+.18*nd(p*5.).x;return max(h,isla)-.3;}`,
    cielo: `vec3 cielo(vec3 d){float s=max(0.,dot(d,uSol)),y=max(0.,d.y);vec3 c=mix(vec3(.62,.76,.90),vec3(.10,.27,.60),pow(y,.55));c=mix(c,vec3(1.,.84,.62),pow(1.-y,8.)*.62*(.25+.75*s));c+=vec3(1.,.76,.44)*(pow(s,5.)*.2+pow(s,70.)*.35);if(d.y>.012){vec2 p=d.xz/(d.y+.12);float w=nube(p*.5+14.);float n=nube(p*vec2(.4,1.1)+w*1.3+3.);float cob=smoothstep(.56,.78,n);c=mix(c,vec3(1.08,1.02,.94)*(.86+.22*s),cob*.7*smoothstep(.02,.2,d.y));}return c;}`,
    material: `vec3 material(vec3 p,vec3 n,float t,inout vec3 emite){if(p.y<-.292+.004*0.){vec3 v=normalize(p-vec3(0.,.42,0.));float e=clamp(6./t,.08,1.);vec3 a=nd(p.xz*vec2(38.,60.))-.5,b=nd(p.xz*vec2(110.,150.)+a.x)-.5;vec3 m=normalize(vec3((a.y*.02+b.y*.02)*e,1.,(a.z*.02+b.z*.02)*e));vec3 r=reflect(v,m);r.y=abs(r.y);float f=.03+.97*pow(1.-max(0.,dot(-v,m)),5.);vec3 agua=mix(vec3(.012,.13,.19),vec3(.02,.30,.32),exp(-max(0.,p.z-.5)*2.2));emite=mix(agua,cielo(r)*.92,min(.9,f*.95))+vec3(1.,.82,.56)*pow(max(0.,dot(r,uSol)),240.)*1.9;return vec3(0);}
 float est=nd(vec2(p.y*22.+nd(p.xz*2.).x*3.,p.x*2.)).x;vec3 cal=mix(vec3(.44,.38,.30),vec3(.70,.63,.52),est)*(.78+.4*nd(p.xz*11.).x);cal=mix(cal,vec3(.56,.36,.22),smoothstep(.55,.78,nd(p.xz*.9+4.).x)*.5);float te=smoothstep(.35,.65,fract(p.y*17.+nd(p.xz*3.).x));vec3 ver=mix(vec3(.13,.17,.06),vec3(.27,.27,.11),nd(p.xz*4.).x)*(.6+.75*nd(p.xz*42.).x);ver=mix(ver,vec3(.42,.33,.18),te*.35*step(p.y,.55));float k=smoothstep(.52,.78,n.y+.16*(nd(p.xz*6.).x-.5));vec3 alb=mix(cal,ver,k*smoothstep(2.1,.9,p.y));vec2 c=floor(p.xz*26.);float pueblo=step(.80,h1(c))*smoothstep(.60,.72,nd(p.xz*.8+17.).x)*step(p.y,.42)*step(-.2,p.y);vec2 f=fract(p.xz*26.);pueblo*=step(.18,f.x)*step(f.x,.82)*step(.2,f.y)*step(f.y,.8);return mix(alb,mix(vec3(.88,.80,.68),vec3(.80,.50,.34),h1(c+3.)),pueblo);}`,
    solP: 'vec3(2.7,2.15,1.5)', cieloP: 'vec3(.34,.43,.58)', reboteP: 'vec3(.32,.27,.2)',
    brumaD: '.05', brumaA: 'vec3(.66,.77,.88)', brumaB: 'vec3(1.,.84,.62)', astro: SOL_DISCO,
  },

  // Meseta volcánica en penumbra: cono activo con ríos de lava, glaciar y aurora.
  islandia: {
    monte: `const vec2 CRATER=vec2(4.6,-7.6);float monte(vec2 p,int oct){float r=length(p);float h=sierra(p*.2+4.1,oct)*(.7+2.6*nd(p*.13+1.).x)*smoothstep(1.5,8.,r)*.9-.55;float d=length(p-CRATER)+.35*(nd(p*.9).x-.5);float cono=4.3*exp(-pow(d*.33,1.15))-.42*smoothstep(.75,.15,d);cono+=.1*(nd(p*3.).x-.5)*smoothstep(5.,1.,d);float meseta=1.45*smoothstep(3.4,2.5,length((p-vec2(-11.,6.))*vec2(.62,1.))+.5*nd(p*.7).x);return max(max(h,cono-.55),meseta-.45);}`,
    cielo: `${ESTRELLAS}
vec3 cielo(vec3 d){float y=max(0.,d.y),s=max(0.,dot(d,uSol));vec3 c=mix(vec3(.10,.20,.27),vec3(.010,.022,.055),pow(y,.5));c+=vec3(.55,.30,.16)*pow(1.-y,10.)*pow(s,2.5)*.75;c+=vec3(.9,.95,1.)*estrellas(d)*smoothstep(.06,.4,d.y);
 float az=atan(d.z,d.x);for(int k=0;k<3;k++){float f=float(k);float o=.34+.17*f+.085*sin(az*(2.+f)+f*2.1)+.05*sin(az*5.3+f*4.)+.05*(nube(vec2(az*2.2+f*9.,f))-.5);float e=asin(clamp(d.y,-1.,1.));float x=(e-o*.9)/(.30+.12*f);float ray=.45+.9*nube(vec2(az*(24.+f*9.)+f*3.,x*.35));float corta=smoothstep(-.03,.05,x)*exp(-x*3.1);float ap=smoothstep(.28,.62,nube(vec2(az*1.15+f*5.7,3.+f)));vec3 col=mix(vec3(.10,.95,.46),vec3(.52,.18,.80),smoothstep(.16,.75,x));c+=col*corta*ray*ap*(.62-.13*f);}
 float n=nube(d.xz/(d.y+.2)*.8+2.);return mix(c,vec3(.055,.085,.10),smoothstep(.58,.78,n)*.6*smoothstep(0.,.12,d.y)*smoothstep(.55,.2,d.y));}`,
    material: `vec3 material(vec3 p,vec3 n,float t,inout vec3 emite){vec3 lava=mix(vec3(.045,.045,.05),vec3(.13,.125,.12),nd(p.xz*8.).x)*(.7+.6*nd(p.xz*33.).x);vec3 musgo=mix(vec3(.055,.085,.035),vec3(.10,.125,.05),nd(p.xz*3.).x);vec3 a=mix(lava,musgo,smoothstep(.72,.9,n.y)*smoothstep(.42,.6,nd(p.xz*1.3+7.).x)*.8*step(p.y,.6));float nie=smoothstep(.75,1.25,p.y+.5*(nube(p.xz*1.6)-.5))*smoothstep(.45,.7,n.y+.12*nd(p.xz*9.).x);float d=length(p.xz-CRATER);nie*=smoothstep(.9,2.,d);a=mix(a,vec3(.72,.80,.88),nie);
 vec2 q=p.xz-CRATER;float an=atan(q.y,q.x);float rio=0.;for(int k=0;k<4;k++){float f=float(k);float c=1.75+f*.42+.22*sin(d*1.7+f*2.3)+.1*sin(d*4.1+f);float w=(.055+.03*sin(f*5.))/(.55+d*.42);rio=max(rio,smoothstep(w,w*.25,abs(an-c))*smoothstep(3.2+f*.7,.6,d));}rio=max(rio,smoothstep(.62,.32,d));float cos_=nd(p.xz*14.).x;emite=mix(vec3(1.5,.24,.02),vec3(2.6,1.15,.24),smoothstep(.45,.8,cos_))*rio*(.45+.75*cos_);emite+=vec3(.5,.12,.03)*exp(-abs(d-.9)*1.5)*.22;return a;}`,
    solP: 'vec3(.52,.40,.36)', cieloP: 'vec3(.17,.31,.33)', reboteP: 'vec3(.05,.07,.07)',
    brumaD: '.028', brumaA: 'vec3(.095,.185,.22)', brumaB: 'vec3(.38,.25,.20)',
    astro: 'vec3 hc=normalize(vec3(CRATER.x,3.,CRATER.y));float hu=max(0.,dot(d,hc));if(!toca)col+=vec3(.95,.30,.07)*(pow(hu,260.)*.8+pow(hu,50.)*.16);',
  },

  // Paso de montaña de noche: luna, bosque en capas con niebla, un volcán nevado y el pueblo en el valle.
  japon: {
    monte: `const vec2 CONO=vec2(-3.,-13.);float monte(vec2 p,int oct){float r=length(p);float h=sierra(p*.27+12.4,oct)*(.7+1.5*nd(p*.16+3.).x)*smoothstep(.8,6.,r)*1.05-.62;float valle=smoothstep(.8,3.2,p.y)*smoothstep(8.,2.5,abs(p.x-1.));h=mix(h,-.60+.05*nd(p).x,valle*.96);float d=length(p-CONO);float cono=6.4*exp(-pow(d*.235,1.02))-.25*smoothstep(.7,.3,d);return max(h,cono-1.);}`,
    cielo: `${ESTRELLAS}
vec3 cielo(vec3 d){float y=max(0.,d.y),s=max(0.,dot(d,uSol));vec3 c=mix(vec3(.105,.15,.27),vec3(.012,.02,.062),pow(y,.48));c+=vec3(.42,.5,.66)*(pow(s,9.)*.17+pow(s,120.)*.35);c+=vec3(.9,.94,1.)*estrellas(d)*smoothstep(.05,.35,d.y);c+=vec3(.30,.19,.12)*pow(1.-y,12.)*smoothstep(.1,1.,d.z)*.6;if(d.y>.01){vec2 p=d.xz/(d.y+.13);float n=nube(p*vec2(.35,1.2)+nube(p*.5)*1.2+6.);c=mix(c,vec3(.16,.20,.30)+vec3(.55,.6,.7)*pow(s,14.)*.7,smoothstep(.50,.72,n)*.72*smoothstep(.01,.16,d.y));}return c;}`,
    material: `vec3 material(vec3 p,vec3 n,float t,inout vec3 emite){float v=nd(p.xz*24.).x,c=h1(floor(p.xz*34.));vec3 a=mix(vec3(.035,.07,.045),vec3(.085,.125,.065),v)*(.6+.8*c);a=mix(a,vec3(.42,.20,.26),step(.93,c)*.5*step(p.y,.2));a=mix(a,vec3(.16,.155,.16),smoothstep(.62,.45,n.y));float d=length(p.xz-CONO);a=mix(a,vec3(.86,.89,.95),smoothstep(1.55,2.1,p.y+.45*(nd(vec2(atan(p.z-CONO.y,p.x-CONO.x)*9.,d*.6)).x-.5))*step(d,9.));
 vec2 q=p.xz*vec2(13.,9.);vec2 i=floor(q),f=(fract(q)-.5)*vec2(1.,1.4);float r=h1(i);float zona=smoothstep(1.6,3.,p.z)*smoothstep(7.,2.,abs(p.x-1.))*step(p.y,-.42)*smoothstep(.3,.6,nd(p.xz*.7).x);emite=mix(vec3(1.,.62,.26),vec3(.75,.86,1.),step(.82,h1(i+5.)))*step(.62,r)*smoothstep(.34,.08,length(f))*zona*2.4;return a;}`,
    solP: 'vec3(.52,.60,.78)', cieloP: 'vec3(.115,.165,.27)', reboteP: 'vec3(.03,.04,.06)',
    brumaD: '.062', brumaA: 'vec3(.115,.165,.285)', brumaB: 'vec3(.30,.37,.50)',
    capas: 'float ban=smoothstep(.35,-.35,p.y+.25*(nube(p.xz*.5)-.5))*smoothstep(1.2,4.,t)*smoothstep(.4,.62,nube(p.xz*.4+3.));bru=max(bru,ban*.6);', astro: LUNA,
  },

  // Mar de dunas al atardecer: crestas afiladas, laderas lisas y montes de piedra al fondo.
  namibia: {
    monte: `float duna(vec2 p){p+=(nd(p*.55).x-.5)*vec2(1.5,.7);float a=nd(p*vec2(.62,.24)+1.7).x;float c=1.-abs(a*2.-1.);return pow(c,1.35);}
float monte(vec2 p,int oct){float r=length(p);float k=smoothstep(.4,4.5,r);float h=(duna(p)*.95+duna(p.yx*1.9+7.)*.22)*k*(.7+.9*nd(p*.12).x);float roca=sierra(p*.3+2.2,oct)*smoothstep(12.,17.,r)*1.5*smoothstep(.45,.7,nd(p*.07+8.).x);return max(h,roca)-.42;}`,
    cielo: `vec3 cielo(vec3 d){float s=max(0.,dot(d,uSol)),y=max(0.,d.y);vec3 c=mix(vec3(.80,.66,.56),vec3(.13,.27,.55),pow(y,.42));c=mix(c,vec3(1.,.62,.32),pow(1.-y,7.)*.75*(.2+.8*s));c+=vec3(1.,.62,.28)*(pow(s,4.)*.24+pow(s,45.)*.42);if(d.y>.02){vec2 p=d.xz/(d.y+.34);float n=nube(p*vec2(.9,2.6)+nube(p*1.3)*1.4+5.);c=mix(c,vec3(1.1,.80,.62)*(.8+.35*s),smoothstep(.5,.8,n)*.42*smoothstep(.02,.2,d.y));}return c;}`,
    material: `vec3 material(vec3 p,vec3 n,float t,inout vec3 emite){float v=nd(p.xz*1.1).x;vec3 a=mix(vec3(.62,.27,.10),vec3(.80,.42,.18),v);a*=.88+.24*nd(p.xz*vec2(70.,24.)+nd(p.xz*6.).x*4.).x;vec3 r=mix(vec3(.26,.14,.10),vec3(.44,.25,.17),nd(vec2(p.y*14.,p.x*1.4)).x);a=mix(a,r,smoothstep(.74,.5,n.y)*smoothstep(11.5,13.,length(p.xz)));a=mix(a,vec3(.74,.60,.42),smoothstep(-.33,-.41,p.y)*.7);return a;}`,
    solP: 'vec3(2.75,1.85,1.12)', cieloP: 'vec3(.36,.38,.50)', reboteP: 'vec3(.38,.22,.12)',
    brumaD: '.036', brumaA: 'vec3(.80,.66,.57)', brumaB: 'vec3(1.,.70,.42)', astro: SOL_DISCO,
  },
};
