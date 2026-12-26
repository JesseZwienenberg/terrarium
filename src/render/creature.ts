// Creature meshes and the one material they all share. Pattern, colour, gait, breath and sleep live in the shader,
// so a whole species is a single draw call while every animal still looks and moves like itself.
import * as THREE from 'three';
import { G } from '../contracts/index.ts';
import { growBody, type BodyMesh } from './body.ts';
import { NZ } from './glsl.ts';
import { coat } from './palette.ts';

export interface Shared {
  uT: { value: number };
  uGl: { value: number };
  uCut: { value: THREE.Vector4 };
  [k: string]: { value: unknown };
}

export function toGeometry(b: BodyMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(b.nor, 3));
  g.setAttribute('aP', new THREE.BufferAttribute(b.skin, 4));
  g.setAttribute('aL', new THREE.BufferAttribute(b.limb, 4));
  g.setIndex(new THREE.BufferAttribute(b.pos.length / 3 < 65536 ? Uint16Array.from(b.index) : b.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, b.height / 2, 0), b.radius + b.height);
  return g;
}

const VERT = `
vec3 q=transformed;float rest=iA.z,mv=iA.y,ph=iA.x,juv=iA.w,hip=uB.x,lw=aL.z;
q+=(q-uHead)*smoothstep(.78,.92,aP.x)*(1.-lw)*juv*.42;                              // children: large heads
q.xz*=mix(1.,.985+.03*sin(uT*2.1+ph),(1.-lw)*(1.-mv)*step(aP.z,.5));                 // breath
float sw=sin(ph+aL.y),lf=max(0.,cos(ph+aL.y));
q.x+=lw*sw*mv*uB.z*(aL.x-q.y)/max(aL.x,.05);q.y+=lw*lf*mv*uB.z*.42*smoothstep(aL.x,0.,q.y);
float body=1.-lw;
q.y+=body*(abs(sin(ph))*.035*mv+uB.w*mv*abs(sin(ph*.5))*.22);
q.z+=sin(ph*(uB.y<1.?1.:.5)+q.x*(uB.y<1.?4.2:2.4))*mix(.04,.12,mv)*smoothstep(.1,-1.1,q.x-.1)*(uB.y<1.?2.:1.)*body;     // tail
if(uB.y<1.)q.z+=sin(ph+q.x*4.2)*.10*mv;
float nk=smoothstep(.62,.9,aP.x)*body;q.y-=nk*iB.z*(uHead.y-.12)*.72;q.x+=nk*iB.z*.10;      // head down to eat
q.z+=nk*sin(uT*.6+ph*.05+iB.w*40.)*.05*(1.-mv);                                      // looking around
q.y=mix(q.y,lw>.4?q.y*.3:q.y-hip*.72*smoothstep(0.,hip,q.y),rest);if(rest>.01&&q.y<.02)q.y=.02;
if(aL.w!=0.){float a=abs(q.z)-.25;q.y+=(iB.x>.5?sin(uT*1.3+ph)*.10*a+a*.34:-a*.30*(1.-iB.x));q.z*=mix(.62,1.,iB.x);}   // cloak: folded, or spread in the air
if(aP.z>.5&&aP.z<3.&&rest>.5)q=mix(q,uHead,.0);
transformed=q;vP=aP;vO=position;vC1=iC1;vC2=iC2;vPt=iP;vEye=1.-step(.5,rest);`;

export function creatureMaterial(U: Shared, o: { cut?: boolean; phys?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = o.phys
    ? new THREE.MeshPhysicalMaterial({
        roughness: 0.6,
        clearcoat: 0.18,
        clearcoatRoughness: 0.4,
        sheen: 0.5,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color('#ffe9c8'),
      })
    : new THREE.MeshStandardMaterial({ roughness: 0.62 });
  const uB = { value: new THREE.Vector4(0.5, 4, 0.3, 0) },
    uHead = { value: new THREE.Vector3() },
    uBelly = { value: new THREE.Color() },
    uHorn = { value: new THREE.Color() },
    uIris = { value: new THREE.Color() },
    uFur = { value: 0 };
  m.userData = { uB, uHead, uBelly, uHorn, uIris, uFur };
  const head = `attribute vec4 aP,aL,iC1,iC2,iP,iA,iB;uniform vec4 uB,uCut;uniform vec3 uHead;uniform float uT;varying vec4 vP,vC1,vC2,vPt;varying vec3 vO,vWp;varying float vEye;`;
  const cut =
    o.cut === false
      ? ''
      : `if(uCut.w>.01){vec3 cc=(instanceMatrix*vec4(0.,.5,0.,1.)).xyz;vec3 a=uCut.xyz-cameraPosition;float L=length(a);a/=L;vec3 b=cc-cameraPosition;float t=dot(b,a),qq=length(b-a*t);float k=smoothstep(.20*L,.11*L,qq)*(1.-smoothstep(.80*L,.88*L,t))*uCut.w;transformed*=1.-clamp(k*1.3,0.,1.);}`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uB, uHead, uBelly, uHorn, uIris, uFur });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + head)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT + cut)
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec4 vP,vC1,vC2,vPt;varying vec3 vO,vWp;varying float vEye;uniform float uT,uGl,uFur;uniform vec3 uBelly,uHorn,uIris;${NZ}
float mark(vec4 p,vec3 o,vec4 t){float ty=t.x*4.999,sc=mix(3.2,9.,t.y);vec3 q=vec3(o.x,o.y,abs(o.z));float n=vn(q*2.3+3.),r=0.;
float spots=smoothstep(.56,.62,vn(q*sc)),bands=smoothstep(-.05,.18,sin(p.x*sc*7.+n*2.2)),strip=smoothstep(.0,.25,sin(p.y*sc*2.6+n*1.6+p.x*2.)),blot=smoothstep(.47,.53,fb(q*sc*.42+5.)),sad=smoothstep(.55,.72,p.y+.16*n)*smoothstep(.2,.3,p.x);
r=ty<1.?spots:ty<2.?bands:ty<3.?strip:ty<4.?blot:sad;return r*smoothstep(.22,.5,p.y);}`,
      )
      .replace(
        '#include <color_fragment>',
        `float part=vP.z,mk=0.;vec3 base=vC1.rgb;
if(part<.5){mk=mark(vP,vO,vPt);base=mix(base,uBelly,smoothstep(.46,.12,vP.y)*.85);base=mix(base,vC2.rgb,mk*vPt.z);base=mix(base,vC2.rgb,smoothstep(.93,1.,vP.x)*.35*vPt.z);base*=.90+.2*vn(vO*mix(26.,60.,uFur))*(.6+uFur);base*=mix(.62,1.,vP.w);}
else if(part<1.5)base=mix(vec3(.93,.90,.82),uIris,.28);else if(part<2.5)base=vec3(.012,.009,.010);else if(part<3.5)base=uHorn*(.8+.3*vn(vO*30.));else if(part<4.5){mk=smoothstep(.45,.9,vP.y);base=mix(mix(vC1.rgb,vec3(.75,.38,.36),.30),vC2.rgb,mk*(.4+.6*vPt.z));base*=.85+.25*vn(vO*18.);}else base=vec3(.95,.93,.88);
if(vEye<.5&&part>.5&&part<2.5)base=vC1.rgb*.8;
diffuseColor.rgb=base;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{float g=vC1.w,pulse=.78+.22*sin(uT*1.4+vC2.w*30.+vO.x*3.);vec3 gc=vPt.w<0.?vec3(0.):clamp(abs(fract(vPt.w+vec3(0.,.6667,.3333))*6.-3.)-1.,0.,1.);gc=mix(gc,vec3(dot(gc,vec3(.33))),.12);float spot=part<.5?mk*.9+.10:part<4.5&&part>3.5?mk*.9+.15:part>1.5&&part<2.5?0.:part<1.5?.35:.25;
totalEmissiveRadiance+=gc*uGl*pulse*spot*g*g*2.4;totalEmissiveRadiance+=diffuseColor.rgb*uGl*.035;if(part>.5&&part<1.5)totalEmissiveRadiance+=vec3(.25,.35,.3)*uGl*.12*vEye;}`,
      );
  };
  m.customProgramCacheKey = () => 'creature' + (o.phys ? 1 : 0) + (o.cut === false ? 0 : 1);
  return m;
}
/** Same vertex motion for the shadow pass. */
export function creatureDepth(U: Shared, src: THREE.Material): THREE.MeshDepthMaterial {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
    u = src.userData;
  d.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uT: U.uT, uCut: U.uCut, uB: u.uB, uHead: u.uHead });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute vec4 aP,aL,iC1,iC2,iP,iA,iB;uniform vec4 uB,uCut;uniform vec3 uHead;uniform float uT;varying vec4 vP,vC1,vC2,vPt;varying vec3 vO;varying float vEye;`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
  };
  d.customProgramCacheKey = () => 'cdepth';
  return d;
}

export type Detail = 'far' | 'low' | 'mid' | 'high';
export class CreatureMesh {
  mesh: THREE.InstancedMesh;
  body: BodyMesh;
  cap: number;
  c1: THREE.InstancedBufferAttribute;
  c2: THREE.InstancedBufferAttribute;
  pt: THREE.InstancedBufferAttribute;
  an: THREE.InstancedBufferAttribute;
  bn: THREE.InstancedBufferAttribute;
  genome: Uint8Array;
  gait: number;
  constructor(genome: Uint8Array, cap: number, U: Shared, detail: Detail = 'low', o: { cut?: boolean; phys?: boolean } = {}) {
    this.genome = genome.slice(0, 48);
    this.cap = cap;
    const b = (this.body = growBody(this.genome, detail)),
      g = toGeometry(b),
      mk = (n: string) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(n, a);
        return a;
      };
    this.c1 = mk('iC1');
    this.c2 = mk('iC2');
    this.pt = mk('iP');
    this.an = mk('iA');
    this.bn = mk('iB');
    const m = creatureMaterial(U, o),
      c = coat(this.genome),
      q = (k: number) => genome[k] / 255;
    this.gait = 0.16 + 0.3 * b.hip;
    m.userData.uB.value.set(b.hip, b.legs, this.gait, b.legs === 2 ? 0.7 : q(G.legLen) > 0.6 && q(G.size) < 0.3 ? 0.5 : 0);
    m.userData.uHead.value.set(...b.head);
    m.userData.uBelly.value.setRGB(...c.belly);
    m.userData.uHorn.value.setRGB(...c.horn);
    m.userData.uIris.value.setRGB(...c.iris);
    m.userData.uFur.value = q(G.fur);
    if ('sheen' in m) (m as THREE.MeshPhysicalMaterial).sheen = 0.2 + 0.8 * q(G.fur);
    m.roughness = 0.5 + 0.35 * q(G.fur);
    this.mesh = new THREE.InstancedMesh(g, m, cap);
    this.mesh.customDepthMaterial = creatureDepth(U, m);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  /** colours of one individual, from its own genes */
  paint(i: number, g: Uint8Array | number[]) {
    const c = coat(g),
      q = (k: number) => g[k] / 255;
    this.c1.setXYZW(i, c.base[0], c.base[1], c.base[2], q(G.glow));
    this.c2.setXYZW(i, c.mark[0], c.mark[1], c.mark[2], q(G.callRhythm));
    this.pt.setXYZW(i, q(G.pattern), q(G.patScale), 0.25 + 0.75 * q(G.patContrast), q(G.glowHue));
  }
  pose(i: number, phase: number, move: number, rest: number, juv: number, glide: number, hurt: number, graze: number, look: number) {
    this.an.setXYZW(i, phase, move, rest, juv);
    this.bn.setXYZW(i, glide, hurt, graze, look);
  }
  flush(n: number) {
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const a of [this.c1, this.c2, this.pt, this.an, this.bn]) a.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.mesh.dispose();
  }
}
