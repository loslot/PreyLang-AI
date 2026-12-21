/**
 * GLSL for the login solar system. Every surface is procedural (3D simplex noise in the
 * planet's own space), so there are no texture downloads and no UV seams; only Earth samples
 * a small land mask drawn from world-atlas.
 */

export const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){float f=0.,a=.5;for(int i=0;i<5;i++){f+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return f;}
float fbm3(vec3 p){float f=0.,a=.5;for(int i=0;i<3;i++){f+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return f;}
vec3 hash3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
/* Bowl-shaped craters: dark floor, bright rim. Returns a signed shading offset. */
float craters(vec3 p){
  vec3 i=floor(p),f=fract(p);float res=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 g=vec3(float(x),float(y),float(z));vec3 h=hash3(i+g);
    float d=length(g+h-f)/(.18+.3*h.x);
    if(d<1.&&h.y>.45){res+=smoothstep(.7,.95,d)*(1.-smoothstep(.95,1.,d))*.7-(1.-smoothstep(.2,.8,d))*.45;}
  }
  return res;
}
`;

const FILMIC = /* glsl */ `vec3 filmic(vec3 c){return 1.-exp(-c*1.55);}`;

export const PLANET_VERT = /* glsl */ `
varying vec3 vObj; varying vec3 vN; varying vec3 vWPos; varying vec2 vUv;
void main(){
  vObj=normalize(position); vUv=uv;
  vN=normalize(mat3(modelMatrix)*normal);
  vec4 w=modelMatrix*vec4(position,1.); vWPos=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

/**
 * KIND: 0 rocky/cratered (Mercury, Moon) · 1 Venus · 2 Earth · 3 Mars · 4 Jupiter · 5 Saturn · 6 Uranus · 7 Neptune
 */
export const PLANET_FRAG = /* glsl */ `
uniform vec3 uSun; uniform float uTime; uniform sampler2D uLand; uniform vec3 uAtmo; uniform float uAtmoStrength;
uniform vec3 uTintA; uniform vec3 uTintB;
varying vec3 vObj; varying vec3 vN; varying vec3 vWPos; varying vec2 vUv;
${NOISE}
${FILMIC}
vec3 storm(vec3 p, float lat0, float lon0, vec2 size, vec3 base, vec3 spotCol, float strength){
  vec3 c=vec3(cos(lat0)*cos(lon0),sin(lat0),cos(lat0)*sin(lon0));
  vec3 east=normalize(vec3(-sin(lon0),0.,cos(lon0)));vec3 north=cross(c,east);
  vec3 d=p-c; float e=pow(dot(d,east)/size.x,2.)+pow(dot(d,north)/size.y,2.);
  if(dot(p,c)<.5) return base;
  float swirl=snoise(vec3(e*6.,atan(dot(d,north),dot(d,east))*1.5,0.))*.5+.5;
  float spot=(1.-smoothstep(.55,1.,e));
  vec3 s=mix(spotCol,spotCol*1.25+.05,swirl*(1.-e));
  return mix(base,s,spot*strength);
}
void main(){
  vec3 p=vObj; float lat=p.y; vec3 col; float spec=0.; float lights=0.;
#if KIND==0
  float n=fbm(p*3.2);
  col=mix(uTintA,uTintB,n*.5+.5);
  col*=1.+craters(p*5.)*.35+craters(p*11.)*.22+craters(p*23.)*.12;
  col*=.9+.2*snoise(p*40.);
#elif KIND==1
  float w=fbm3(p*1.6+vec3(0.,0.,uTime*.008));
  float b=sin(lat*7.+w*4.+fbm3(p*4.)*1.4);
  col=mix(vec3(.80,.60,.32),vec3(.98,.88,.66),b*.5+.5);
  col=mix(col,vec3(.70,.48,.24),smoothstep(.15,.75,fbm3(p*3.+w*2.))*.4);
  col=mix(col,vec3(1.,.95,.82),smoothstep(.75,.98,abs(lat))*.4);
#elif KIND==2
  float land=smoothstep(.35,.65,texture2D(uLand,vUv).r);
  float coast=texture2D(uLand,vUv,4.).r;
  float alat=abs(lat);
  float n=fbm(p*6.);float d=fbm3(p*14.);
  vec3 tropical=vec3(.07,.24,.08),temperate=vec3(.16,.30,.11),boreal=vec3(.10,.19,.12);
  vec3 desert=vec3(.66,.52,.32),tundra=vec3(.42,.40,.34);
  vec3 g=mix(tropical,temperate,smoothstep(.25,.55,alat));
  g=mix(g,boreal,smoothstep(.6,.78,alat));
  float arid=smoothstep(.1,.45,n+.35-abs(alat-.38)*2.4);
  g=mix(g,desert,arid);
  g=mix(g,tundra,smoothstep(.78,.86,alat));
  g*=.85+.3*(d*.5+.5);
  vec3 ocean=mix(vec3(.01,.05,.16),vec3(.02,.12,.26),n*.3+.3);
  ocean=mix(ocean,vec3(.04,.32,.42),smoothstep(.15,.6,coast)*(1.-land)*.6);
  col=mix(ocean,g,land);
  float ice=smoothstep(.88,.93,alat+n*.04);
  col=mix(col,vec3(.9,.94,.97),ice);
  spec=(1.-land)*(1.-ice);
  lights=land*(1.-ice)*smoothstep(.2,.75,snoise(p*55.)*.5+.5+snoise(p*13.)*.3)*smoothstep(.75,.3,alat);
#elif KIND==3
  float n=fbm(p*2.6);float m=fbm3(p*7.+n);
  col=mix(vec3(.72,.36,.17),vec3(.86,.52,.28),m*.5+.5);
  col=mix(col,vec3(.36,.16,.09),smoothstep(.05,.45,n)*.75);
  col*=1.+craters(p*7.)*.22+craters(p*16.)*.12;
  float cap=smoothstep(.86,.92,abs(lat)+m*.04);
  col=mix(col,vec3(.95,.93,.9),cap);
#elif KIND==4
  float t=uTime*.004;
  float y=lat+fbm(vec3(p.x*2.,lat*9.,p.z*2.)+vec3(t,0.,0.))*.045;
  float bands=sin(y*24.)*.5+.5;float bands2=sin(y*9.+1.3)*.5+.5;
  vec3 cream=vec3(.93,.86,.72),tanC=vec3(.79,.60,.42),brown=vec3(.55,.36,.24),rust=vec3(.68,.42,.27);
  col=mix(cream,tanC,bands);
  col=mix(col,brown,smoothstep(.6,.95,bands2)*.55);
  col=mix(col,rust,smoothstep(.5,.9,sin(y*41.)*.5+.5)*.18);
  col*=.92+.16*fbm3(vec3(p.x*6.,lat*40.,p.z*6.));
  col=mix(col,vec3(.62,.52,.44),smoothstep(.82,.96,abs(lat)));
  col=storm(p,-.38,1.1,vec2(.24,.13),col,vec3(.72,.30,.17),.95);
#elif KIND==5
  float y=lat+fbm3(vec3(p.x*2.,lat*7.,p.z*2.))*.025;
  float b=sin(y*20.)*.5+.5;float b2=sin(y*7.+.8)*.5+.5;
  col=mix(vec3(.91,.82,.60),vec3(.80,.67,.45),b);
  col=mix(col,vec3(.70,.57,.38),smoothstep(.55,.95,b2)*.4);
  col=mix(col,vec3(.62,.62,.58),smoothstep(.8,.97,lat));
  col*=.95+.08*snoise(vec3(p.x*8.,lat*50.,p.z*8.));
#elif KIND==6
  float b=sin(lat*14.+fbm3(p*3.)*.6)*.5+.5;
  col=mix(vec3(.60,.84,.88),vec3(.68,.90,.92),b*.4);
  col=mix(col,vec3(.80,.95,.96),smoothstep(.6,.95,lat)*.35);
#else
  float y=lat+fbm3(vec3(p.x*2.,lat*6.,p.z*2.)+vec3(uTime*.01,0.,0.))*.05;
  float b=sin(y*16.)*.5+.5;
  col=mix(vec3(.13,.26,.72),vec3(.22,.40,.88),b*.6);
  col=storm(p,-.35,2.2,vec2(.2,.11),col,vec3(.06,.10,.36),.9);
  float streak=smoothstep(.55,.8,fbm3(vec3(p.x*3.,lat*30.,p.z*3.)+vec3(uTime*.02,0.,0.)));
  col=mix(col,vec3(.85,.9,1.),streak*.45*smoothstep(.1,.5,abs(lat)));
#endif
  vec3 N=normalize(vN);vec3 L=normalize(uSun-vWPos);vec3 V=normalize(cameraPosition-vWPos);
  float ndl=dot(N,L);
  float diff=clamp((ndl+.04)/1.04,0.,1.);
  vec3 sunCol=vec3(1.,.96,.9);
  vec3 c=col*(diff*sunCol*1.35+vec3(.012,.016,.03));
  vec3 H=normalize(L+V);
  c+=vec3(1.,.9,.75)*spec*pow(max(dot(N,H),0.),60.)*diff*.9;
  c+=vec3(1.,.72,.38)*lights*(1.-smoothstep(-.2,.05,ndl))*.9;
  float fres=pow(1.-max(dot(N,V),0.),2.6);
  c+=uAtmo*fres*smoothstep(-.25,.6,ndl)*uAtmoStrength;
  gl_FragColor=vec4(filmic(c),1.);
}`;

export const CLOUD_FRAG = /* glsl */ `
uniform vec3 uSun; uniform float uTime;
varying vec3 vObj; varying vec3 vN; varying vec3 vWPos; varying vec2 vUv;
${NOISE}
void main(){
  vec3 p=vObj;
  vec3 w=vec3(fbm3(p*2.+uTime*.004),fbm3(p*2.+7.3),0.);
  float c=fbm(p*3.2+w*1.4+vec3(uTime*.006,0.,0.));
  float a=smoothstep(.05,.5,c)*(.75+.25*snoise(p*20.));
  a*=1.-smoothstep(.93,1.,abs(p.y))*.4;
  vec3 N=normalize(vN);vec3 L=normalize(uSun-vWPos);
  float diff=clamp((dot(N,L)+.05)/1.05,0.,1.);
  gl_FragColor=vec4(vec3(1.)*(diff*1.05+.02),a*.85*(.15+.85*diff));
}`;

export const ATMO_VERT = /* glsl */ `
varying vec3 vNv; varying vec3 vNw;
void main(){ vNv=normalize(normalMatrix*normal); vNw=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** Outer halo shell, drawn BackSide: bright at the planet limb, fading to nothing at the shell edge. */
export const ATMO_FRAG = /* glsl */ `
uniform vec3 uColor; uniform vec3 uSunDir; uniform float uStrength;
varying vec3 vNv; varying vec3 vNw;
void main(){
  float k=smoothstep(0.,.42,-vNv.z);
  float lit=smoothstep(-.35,.55,dot(vNw,uSunDir));
  gl_FragColor=vec4(uColor*pow(k,1.6)*lit*uStrength,1.);
}`;

export const SUN_FRAG = /* glsl */ `
uniform float uTime;
varying vec3 vObj; varying vec3 vN; varying vec3 vWPos; varying vec2 vUv;
${NOISE}
void main(){
  vec3 p=vObj;float t=uTime;
  vec3 w=vec3(fbm3(p*3.+t*.02),fbm3(p*3.+vec3(5.2,1.3,2.)-t*.015),0.);
  float n1=fbm(p*4.+w*1.2+vec3(0.,t*.025,0.));
  float gran=snoise(p*38.+vec3(t*.18))*.5+.5;
  float spots=smoothstep(.62,.78,snoise(p*2.4+vec3(t*.006)))*smoothstep(.45,.15,abs(p.y));
  vec3 col=mix(vec3(1.,.40,.05),vec3(1.,.78,.32),n1*.6+.5);
  col=mix(col,vec3(1.,.96,.78),smoothstep(.35,.95,n1+gran*.25));
  col*=.86+.22*gran;
  col=mix(col,vec3(.55,.16,.02),spots*.75);
  vec3 V=normalize(cameraPosition-vWPos);float mu=max(dot(normalize(vN),V),0.);
  col*=.48+.52*pow(mu,.5);
  col+=vec3(1.,.55,.15)*pow(1.-mu,3.)*.6;
  gl_FragColor=vec4(min(col*1.18,vec3(1.)),1.);
}`;

export const CORONA_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** Camera-facing corona: soft glow, animated streamers and faint flares, added on top of the scene. */
export const CORONA_FRAG = /* glsl */ `
uniform float uTime; uniform float uInner;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 q=(vUv-.5)*2.;float d=length(q);float a=atan(q.y,q.x);
  float r=max(d-uInner,0.);
  float glow=exp(-r*8.)*.8+exp(-r*3.)*.28+exp(-r*1.1)*.06;
  float rays=snoise(vec3(cos(a)*2.2,sin(a)*2.2,uTime*.05))*.5+.5;
  float fine=snoise(vec3(cos(a)*9.,sin(a)*9.,uTime*.12+d))*.5+.5;
  float stream=pow(rays,3.)*.9+pow(fine,6.)*.6;
  float streak=stream*exp(-r*3.2)*smoothstep(0.,.03,r);
  float flare=pow(snoise(vec3(cos(a)*5.,sin(a)*5.,uTime*.08))*.5+.5,10.)*exp(-r*9.)*2.2;
  float inside=smoothstep(uInner*.96,uInner*1.01,d);
  float i=(glow+streak*.55+flare)*inside*(1.-smoothstep(.85,1.,d));
  vec3 col=mix(vec3(1.,.55,.16),vec3(1.,.88,.62),exp(-r*5.));
  gl_FragColor=vec4(col*i,1.);
}`;

export const RING_VERT = /* glsl */ `
varying vec3 vLocal; varying vec3 vWPos; varying vec3 vNw;
void main(){ vLocal=position; vNw=normalize(mat3(modelMatrix)*vec3(0.,0.,1.)); vec4 w=modelMatrix*vec4(position,1.); vWPos=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

/**
 * Saturn-style rings (radii in planet radii): C ring, B ring, Cassini division, A ring, Encke gap.
 * Shadowed by the planet with a ray-sphere test toward the Sun.
 */
export const RING_FRAG = /* glsl */ `
uniform vec3 uSun; uniform vec3 uPlanet; uniform float uPR; uniform float uScale; uniform vec3 uColor; uniform float uOpacity; uniform float uFaint;
varying vec3 vLocal; varying vec3 vWPos; varying vec3 vNw;
${NOISE}
void main(){
  float R=length(vLocal.xy)/uScale;
  float ang=atan(vLocal.y,vLocal.x);
  float fine=snoise(vec3(R*55.,0.,0.))*.5+.5;
  float med=snoise(vec3(R*14.,3.,0.))*.5+.5;
  float dens;
  if(uFaint>.5){ dens=smoothstep(1.5,1.55,R)*(1.-smoothstep(1.95,2.0,R))*(.35+.65*fine)*.6; }
  else {
    dens=.18*smoothstep(1.22,1.3,R);
    dens=mix(dens,.92,smoothstep(1.5,1.56,R));
    dens*=1.-smoothstep(1.93,1.96,R)*(1.-smoothstep(2.02,2.05,R))*.92;
    dens=mix(dens,.62,smoothstep(2.02,2.05,R));
    dens*=1.-(smoothstep(2.18,2.19,R)-smoothstep(2.21,2.22,R))*.85;
    dens*=1.-smoothstep(2.24,2.28,R);
    dens*=.65+.35*fine*(.7+.3*med);
  }
  dens*=.94+.06*snoise(vec3(R*20.,cos(ang)*4.,sin(ang)*4.));
  vec3 L=normalize(uSun-vWPos);
  vec3 toC=uPlanet-vWPos;float t=dot(toC,L);
  float shadow=1.;
  if(t>0.){float d2=dot(toC,toC)-t*t;shadow=smoothstep(uPR*uPR*.92,uPR*uPR*1.08,d2);}
  float lit=.45+.55*abs(dot(normalize(vNw),L));
  vec3 col=uColor*mix(.78,1.12,med)*(.6+.4*fine);
  col*=lit*(.12+.88*shadow);
  gl_FragColor=vec4(1.-exp(-col*1.5),dens*uOpacity);
}`;

export const ORBIT_VERT = /* glsl */ `attribute float aAngle; varying float vAngle; void main(){ vAngle=aAngle; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** Faint orbit with a brighter trail, in the planet's own colour near the head, fading out behind it. */
export const ORBIT_FRAG = /* glsl */ `
uniform float uHead; uniform vec3 uColor; uniform vec3 uGlow; uniform float uBase; uniform float uTrail; uniform float uDecay;
varying float vAngle;
void main(){
  float behind=mod(uHead-vAngle,6.2831853);
  float trail=exp(-behind*uDecay)*uTrail;
  vec3 col=mix(uColor,uGlow,clamp(trail*1.4,0.,1.));
  gl_FragColor=vec4(col*(uBase+trail),1.);
}`;

/** Comet tail: sparkling particles that stream off behind each planet and fade out. */
export const TAIL_VERT = /* glsl */ `
attribute float aT; attribute float aPhase;
uniform float uTime; uniform float uPixelRatio; uniform float uSize;
varying float vAlpha;
void main(){
  float spark=.65+.35*sin(uTime*(3.+aPhase*5.)+aPhase*40.);
  vAlpha=pow(1.-aT,1.6)*spark;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  gl_PointSize=uSize*(1.-aT*.7)*uPixelRatio*(28./-mv.z);
  gl_Position=projectionMatrix*mv;
}`;

export const TAIL_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uBoost;
varying float vAlpha;
void main(){
  float d=length(gl_PointCoord-.5);
  float a=smoothstep(.5,0.,d);
  gl_FragColor=vec4(uColor*(1.+uBoost),a*a*vAlpha*(.75+uBoost*.6));
}`;

export const STAR_VERT = /* glsl */ `
attribute float aSize; attribute float aPhase; attribute vec3 aColor;
uniform float uTime; uniform float uPixelRatio; uniform float uTwinkle;
varying vec3 vColor; varying float vAlpha;
void main(){
  vColor=aColor;
  float tw=1.-uTwinkle*(.5+.5*sin(uTime*(.6+fract(aPhase*13.7)*2.2)+aPhase*6.283));
  vAlpha=tw;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  gl_PointSize=aSize*uPixelRatio;
  gl_Position=projectionMatrix*mv;
}`;

export const STAR_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main(){
  float d=length(gl_PointCoord-.5);
  float core=smoothstep(.5,.0,d);
  float a=pow(core,2.2)+smoothstep(.16,0.,d)*.6;
  if(a<.01) discard;
  gl_FragColor=vec4(vColor*a*vAlpha,1.);
}`;

export const SKY_VERT = /* glsl */ `varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** Deep-space backdrop: navy gradient, a faint galactic band with purple/blue nebulae and dust lanes, a few distant galaxies. */
export const SKY_FRAG = /* glsl */ `
uniform float uTime;
varying vec3 vDir;
${NOISE}
float galaxy(vec3 d, vec3 c, vec3 u, float s, float tilt){
  float k=dot(d,c); if(k<.95) return 0.;
  vec3 v=normalize(cross(c,u)); vec3 uu=cross(v,c);
  vec2 q=vec2(dot(d,uu),dot(d,v))/s;
  q=vec2(q.x, q.y/tilt);
  float r=length(q); float a=atan(q.y,q.x);
  float arms=.5+.5*sin(a*2.-log(r+.001)*5.);
  return exp(-r*r*2.5)*(.55+.45*arms)+exp(-r*r*40.)*1.2;
}
void main(){
  vec3 d=normalize(vDir);
  vec3 col=mix(vec3(.008,.014,.035),vec3(.012,.018,.05),d.y*.5+.5);
  vec3 axis=normalize(vec3(.35,1.,.25));
  float band=exp(-pow(dot(d,axis),2.)*9.);
  float n=fbm(d*2.4+vec3(uTime*.002,0.,0.));
  float n2=fbm(d*5.+n*1.2);
  float neb=smoothstep(-.15,.7,n)*band;
  vec3 purple=vec3(.30,.12,.48),blue=vec3(.08,.20,.52),teal=vec3(.05,.28,.38);
  vec3 nc=mix(blue,purple,smoothstep(-.3,.5,n2));
  nc=mix(nc,teal,smoothstep(.35,.8,n2)*.4);
  col+=nc*neb*.16;
  col+=vec3(.55,.6,.85)*band*.022*(.6+.4*n2);
  float lane=smoothstep(.15,.55,fbm3(d*9.+3.))*band;
  col*=1.-lane*.5;
  float glow2=smoothstep(.1,.8,fbm(d*1.6+vec3(9.)))*.05;
  col+=vec3(.22,.08,.34)*glow2*(1.-band);
  col+=vec3(.85,.78,1.)*galaxy(d,normalize(vec3(-.6,.45,-.65)),vec3(0.,1.,.3),.035,.38)*.09;
  col+=vec3(.75,.85,1.)*galaxy(d,normalize(vec3(.7,.3,-.6)),vec3(.3,1.,0.),.022,.6)*.07;
  col+=vec3(1.,.85,.8)*galaxy(d,normalize(vec3(.2,-.4,-.9)),vec3(1.,.2,0.),.018,.3)*.06;
  gl_FragColor=vec4(col,1.);
}`;
