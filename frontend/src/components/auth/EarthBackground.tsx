"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { FeatureCollection, Geometry, Position } from "geojson";
import world from "world-atlas/countries-50m.json";

const CAMBODIA = { lat: 12.57, lon: 104.99 };
type WorldTopology = Topology<{ countries: GeometryCollection }>;
type OrbitDotData = { phase: number; radius: number; speed: number };
const vertexShader = `varying vec3 vNormal; varying vec3 vPos; varying vec3 vLocal; varying vec2 vUv;
void main(){ vUv=uv; vLocal=normalize(normal); vNormal=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.0); vPos=p.xyz; gl_Position=projectionMatrix*p; }`;
const fragmentShader = `uniform sampler2D mapTex; uniform float time; varying vec3 vNormal; varying vec3 vPos; varying vec3 vLocal; varying vec2 vUv;
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 n=normalize(vNormal);vec3 local=normalize(vLocal);vec3 light=normalize(vec3(-.45,.32,1.));float day=smoothstep(-.20,.22,dot(n,light));vec3 tex=texture2D(mapTex,vUv).rgb;float land=tex.r;float camb=tex.b;float broad=noise(local*7.);float relief=noise(local*32.);float detail=noise(local*115.);float latitude=abs(local.y);float aridity=smoothstep(.54,.78,broad);float tropical=1.-smoothstep(.18,.55,latitude);vec3 forest=vec3(.035,.15,.075);vec3 plains=vec3(.20,.27,.16);vec3 dryland=vec3(.42,.32,.19);vec3 highland=vec3(.40,.39,.33);vec3 terrain=mix(plains,forest,tropical*.68);terrain=mix(terrain,dryland,aridity*(.38+tropical*.2));terrain=mix(terrain,highland,smoothstep(.69,.91,relief)*.42);float snow=smoothstep(.84,.98,latitude)*smoothstep(.56,.86,relief);terrain=mix(terrain,vec3(.72,.74,.72),snow);terrain*=.9+detail*.2;float seaNoise=noise(local*44.);vec3 ocean=mix(vec3(.004,.023,.065),vec3(.025,.12,.22),seaNoise*.38+.22);vec3 continent=mix(terrain*.42,terrain*1.46,day);vec3 color=mix(ocean,continent,land);float cloudShape=noise(local*9.+vec3(time*.012,0.,time*.006))*.72+noise(local*25.+vec3(time*.02,0.,time*.01))*.28;float clouds=smoothstep(.62,.77,cloudShape)*.24;color=mix(color,vec3(.88,.92,.95),clouds);color=mix(color,vec3(.95,.61,.24),camb*.72);float night=1.-smoothstep(-.18,.04,dot(n,light));float lights=land*night*(.10+.32*noise(local*150.));color+=vec3(1.,.56,.19)*lights;float rim=pow(1.-max(dot(n,normalize(-vPos)),0.),3.);color+=vec3(.08,.38,.78)*rim*.75;gl_FragColor=vec4(color,1.);}`;

function makeMapTexture() {
  const c = document.createElement("canvas"); c.width=4096; c.height=2048;
  const ctx=c.getContext("2d",{willReadFrequently:true})!;
  try {
    const topo = world as unknown as WorldTopology;
    const countries = feature(topo, topo.objects.countries) as FeatureCollection;
    const project = (p: Position): [number, number] => [(p[0]+180)/360*c.width,(90-p[1])/180*c.height];
    ctx.fillStyle="#fff";
    for(const f of countries.features){ctx.beginPath(); drawGeometry(ctx,f.geometry,project); ctx.fill();}
    const kh = countries.features.find((f) => String(f.id) === "116");
    if(kh?.geometry){ctx.fillStyle="#fff";ctx.beginPath();drawGeometry(ctx,kh.geometry as Geometry,project);ctx.fill();}
  } catch { // graceful procedural fallback
    ctx.fillStyle="#092b38";ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle="#567454";
    for(let i=0;i<150;i++){const x=(i*7919)%c.width,y=(i*3253)%c.height;ctx.beginPath();ctx.ellipse(x,y,50+(i%11)*9,22+(i%7)*7,(i%9)/3,0,Math.PI*2);ctx.fill();}
  }
  const img=ctx.getImageData(0,0,c.width,c.height), d=img.data;
  for(let i=0;i<d.length;i+=4){const v=d[i];d[i]=v>40?255:0;d[i+1]=0;d[i+2]=0;d[i+3]=255;}
  // Cambodia highlight mask; no country borders are drawn.
  try {
    const overlay=document.createElement("canvas");overlay.width=c.width;overlay.height=c.height;const o=overlay.getContext("2d")!;
    const topo = world as unknown as WorldTopology, countries = feature(topo, topo.objects.countries) as FeatureCollection;
    const project = (p: Position): [number, number] => [(p[0]+180)/360*c.width,(90-p[1])/180*c.height];
    const kh = countries.features.find((f) => String(f.id) === "116");if(kh?.geometry){o.save();o.shadowColor="#ffae43";o.shadowBlur=26;o.fillStyle="white";o.beginPath();drawGeometry(o,kh.geometry as Geometry,project);o.fill();o.restore();const mask=o.getImageData(0,0,c.width,c.height).data;for(let i=0;i<d.length;i+=4)if(mask[i]>0)d[i+2]=255;}
  }catch{/* fallback texture is already usable */}
  ctx.putImageData(img,0,0);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function drawGeometry(ctx: CanvasRenderingContext2D, g: Geometry, project: (p: Position) => [number, number], fill = false) {
  const rings: Position[][] = [];
  const walk = (coords: unknown): void => {
    if (!Array.isArray(coords)) return;
    if (coords.length >= 2 && typeof coords[0] === "number" && typeof coords[1] === "number") return;
    const first = coords[0];
    if (Array.isArray(first) && typeof first[0] === "number") rings.push(coords as Position[]);
    else coords.forEach(walk);
  };
  if (g.type === "GeometryCollection") g.geometries.forEach((geometry) => drawGeometry(ctx, geometry, project, fill));
  else if (g.type === "Polygon" || g.type === "MultiPolygon" || g.type === "MultiLineString" || g.type === "LineString") walk(g.coordinates);
  for (const ring of rings) {
    let active = false;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      if (Math.abs(Math.abs(p[0]) - 180) < 1e-7 && Math.abs(Math.abs(q[0]) - 180) < 1e-7) { active = false; continue; }
      const [x, y] = project(p);
      if (!active) { ctx.moveTo(x, y); active = true; } else ctx.lineTo(x, y);
      if (Math.abs(q[0] - p[0]) > 180) active = false;
    }
    if (fill) ctx.closePath();
  }
}

export default function EarthBackground(){
  const host=useRef<HTMLDivElement>(null);
  useEffect(()=>{const el=host.current;if(!el)return;let renderer:THREE.WebGLRenderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}catch{return;}
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor(0x000000,1);renderer.domElement.className="absolute inset-0 h-full w-full touch-pan-y";renderer.domElement.style.touchAction="pan-y";renderer.domElement.style.pointerEvents="auto";el.appendChild(renderer.domElement);
    const scene=new THREE.Scene();scene.background=new THREE.Color(0x010207);const camera=new THREE.PerspectiveCamera(innerWidth<768?46:36,1,.1,100);camera.position.set(0,.05,4.3);
    const root=new THREE.Group();root.rotation.set(.08,-1.31,0);scene.add(root);const earth=new THREE.Mesh(new THREE.SphereGeometry(1,96,64),new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{mapTex:{value:makeMapTexture()},time:{value:0}},transparent:false}));root.add(earth);
    const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(1.035,64,48),new THREE.MeshBasicMaterial({color:0x3288ff,transparent:true,opacity:.1,side:THREE.BackSide,blending:THREE.AdditiveBlending}));root.add(atmosphere);
    const camb=new THREE.Vector3(-Math.cos(CAMBODIA.lat*Math.PI/180)*Math.sin(CAMBODIA.lon*Math.PI/180),Math.sin(CAMBODIA.lat*Math.PI/180),Math.cos(CAMBODIA.lat*Math.PI/180)*Math.cos(CAMBODIA.lon*Math.PI/180));
    const marker=new THREE.Mesh(new THREE.SphereGeometry(.025,16,12),new THREE.MeshBasicMaterial({color:0xffc15a}));marker.position.copy(camb).multiplyScalar(1.012);root.add(marker);
    const light=new THREE.PointLight(0xffbd55,1.6,1);light.position.copy(marker.position);root.add(light);
    scene.add(new THREE.AmbientLight(0xffffff,.7));const moon=new THREE.Mesh(new THREE.SphereGeometry(.19,32,24),new THREE.ShaderMaterial({vertexShader,fragmentShader:`varying vec3 vNormal;varying vec3 vPos;varying vec2 vUv;float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}void main(){float n=h(floor(normalize(vNormal)*48.));float crater=smoothstep(.25,.32,n)*(1.-smoothstep(.32,.38,n));vec3 c=vec3(.24,.25,.27)+n*.18-crater*.13;float l=.6+.4*max(dot(normalize(vNormal),normalize(vec3(-.4,.3,1.))),0.);gl_FragColor=vec4(c*l,1.);}`}));const moonOrbit=new THREE.Group();scene.add(moonOrbit);moon.position.set(1.75,.12,0);moonOrbit.add(moon);
    const uranus=new THREE.Mesh(new THREE.SphereGeometry(.11,24,18),new THREE.MeshBasicMaterial({color:0x9edcff}));uranus.position.set(-2.2,1.15,-1.5);scene.add(uranus);const uranusRing=new THREE.Mesh(new THREE.TorusGeometry(.17,.008,4,64),new THREE.MeshBasicMaterial({color:0xa9dff2,transparent:true,opacity:.28}));uranusRing.rotation.set(.5,.2,.25);uranus.add(uranusRing);
    const stars=new THREE.BufferGeometry(), pts=new Float32Array(1900*3);for(let i=0;i<1900;i++){const a=Math.random()*Math.PI*2,z=Math.random()*2-1,r=8+Math.random()*9;pts[i*3]=r*Math.sqrt(1-z*z)*Math.cos(a);pts[i*3+1]=r*z;pts[i*3+2]=r*Math.sqrt(1-z*z)*Math.sin(a);}stars.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));const starMesh=new THREE.Points(stars,new THREE.PointsMaterial({color:0xbac5d8,size:.018,transparent:true,opacity:.75}));scene.add(starMesh);const dustGeo=new THREE.BufferGeometry(),dust=new Float32Array(1400*3);for(let i=0;i<1400;i++){const t=(Math.random()-.5)*14;dust[i*3]=t;dust[i*3+1]=t*.34+(Math.random()-.5)*(.06+Math.random()*.2);dust[i*3+2]=-6-Math.random()*3;}dustGeo.setAttribute("position",new THREE.Float32BufferAttribute(dust,3));scene.add(new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0x76513f,size:.035,transparent:true,opacity:.24,blending:THREE.AdditiveBlending})));
    const orbits:THREE.Group[]=[];for(let i=0;i<7;i++){const g=new THREE.Group();g.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI);const radius=1.22+i*.09;const curve=new THREE.EllipseCurve(0,0,radius,radius);const path=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(curve.getPoints(160).map(p=>new THREE.Vector3(p.x,p.y,0))),new THREE.LineBasicMaterial({color:0x93c9e9,transparent:true,opacity:.18}));g.add(path);for(let j=0,n=2+Math.floor(Math.random()*4);j<n;j++){const dot=new THREE.Mesh(new THREE.SphereGeometry(.014,8,6),new THREE.MeshBasicMaterial({color:0xb8e5ff}));dot.userData={phase:Math.random()*Math.PI*2,radius,speed:.15+Math.random()*.2};g.add(dot);}scene.add(g);orbits.push(g);}
    const label=document.createElement("div");label.textContent="Cambodia";label.className="absolute z-10 rounded-full border border-white/20 bg-black/45 px-2.5 py-1 text-xs text-white backdrop-blur";el.appendChild(label);const moonLabel=document.createElement("div");moonLabel.textContent="Moon";moonLabel.className="absolute z-10 rounded-full bg-black/40 px-2 py-1 text-[11px] text-white";el.appendChild(moonLabel);const uranusLabel=document.createElement("div");uranusLabel.textContent="Uranus";uranusLabel.className="absolute left-[12%] top-[18%] z-10 rounded-full bg-black/40 px-2 py-1 text-[11px] text-white";el.appendChild(uranusLabel);
    const back=document.createElement("button");back.textContent="↩  Back to Cambodia";back.className="absolute bottom-5 right-5 z-20 rounded-full border border-amber-200/30 bg-black/45 px-4 py-2 text-xs text-white backdrop-blur transition hover:bg-black/70";back.style.pointerEvents="auto";back.type="button";el.appendChild(back);
    let dragging=false,lastX=0,lastY=0,manualUntil=0,raf=0,visible=true,homeAt=0;const staticMode=matchMedia("(prefers-reduced-motion: reduce)").matches,homeFrom=new THREE.Euler();const down=(e:PointerEvent)=>{dragging=true;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);};const move=(e:PointerEvent)=>{if(!dragging)return;root.rotation.y+=(e.clientX-lastX)*.005;root.rotation.x+=(e.clientY-lastY)*.004;lastX=e.clientX;lastY=e.clientY;manualUntil=performance.now()+2500;};const up=()=>{dragging=false;manualUntil=performance.now()+2500;};const home=()=>{homeFrom.copy(root.rotation);homeAt=performance.now();manualUntil=homeAt+2500;};renderer.domElement.addEventListener("pointerdown",down);renderer.domElement.addEventListener("pointermove",move);renderer.domElement.addEventListener("pointerup",up);renderer.domElement.addEventListener("pointercancel",up);back.addEventListener("click",home);
    const resize=()=>{const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.fov=innerWidth<innerHeight?46:36;camera.clearViewOffset();camera.updateProjectionMatrix();renderer.setSize(w,h,false);};const ro=new ResizeObserver(resize);ro.observe(el);resize();const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible&&!staticMode)raf=requestAnimationFrame(tick);});io.observe(el);
    let prev=0;const project=(obj:THREE.Object3D)=>{const p=obj.getWorldPosition(new THREE.Vector3()).project(camera);return{x:(p.x*.5+.5)*el.clientWidth,y:(-p.y*.5+.5)*el.clientHeight,z:p.z};};const tick=(now:number)=>{if(!visible)return;raf=0;const dt=Math.min(.05,(now-prev)/1000||0);prev=now;if(homeAt){const k=THREE.MathUtils.clamp((performance.now()-homeAt)/850,0,1),ease=1-Math.pow(1-k,3);root.rotation.x=THREE.MathUtils.lerp(homeFrom.x,.08,ease);root.rotation.y=THREE.MathUtils.lerp(homeFrom.y,-1.31,ease);if(k>=1)homeAt=0;}if(now>manualUntil&&!staticMode)root.rotation.y+=.03*dt;if(earth.material instanceof THREE.ShaderMaterial)earth.material.uniforms.time.value=now/1000;moonOrbit.rotation.y+=.075*dt;orbits.forEach(g=>{g.rotation.z+=.01*dt;g.children.slice(1).forEach(d=>{const u=d.userData as OrbitDotData,a=now/1000*u.speed+u.phase;d.position.set(Math.cos(a)*u.radius,Math.sin(a)*u.radius,0);});});renderer.render(scene,camera);const cp=camb.clone().applyEuler(root.rotation);const facing=camera.position.clone().normalize().dot(cp)>-.1;const lp=project(marker);label.style.display=facing&&lp.z<1?"block":"none";label.style.transform=`translate(${lp.x+10}px,${lp.y-12}px)`;const mp=project(moon);moonLabel.style.transform=`translate(${mp.x+8}px,${mp.y}px)`;if(!staticMode)raf=requestAnimationFrame(tick);};if(staticMode){tick(0);}else if(visible)raf=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(raf);ro.disconnect();io.disconnect();renderer.domElement.removeEventListener("pointerdown",down);renderer.domElement.removeEventListener("pointermove",move);renderer.domElement.removeEventListener("pointerup",up);renderer.domElement.removeEventListener("pointercancel",up);back.removeEventListener("click",home);label.remove();moonLabel.remove();uranusLabel.remove();back.remove();scene.traverse(o=>{const m=o as THREE.Mesh;if(m.geometry)m.geometry.dispose();const mat=m.material;if(Array.isArray(mat))mat.forEach(x=>x.dispose());else mat?.dispose();});renderer.dispose();renderer.domElement.remove();};
  },[]);
  return <div ref={host} aria-label="Animated Earth centered on Cambodia" className="absolute inset-0 overflow-hidden" style={{ background: "#02050a" }} />;
}
