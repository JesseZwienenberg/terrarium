// The dome. Takes state from the simulation (ViewFrame, LandFrame) and shows it; it never changes an outcome.
import * as THREE from 'three';
import { ACT, G, N, NC, NG, V, VF, type LandFrame, type ViewFrame } from '../contracts/index.ts';
import { CreatureMesh, type Shared } from './creature.ts';
import { NZ } from './glsl.ts';
import { hueDeg, oklch } from './palette.ts';
import { cl, fb, hsh, mix, ss, vn } from './parts.ts';
import { K, kinds, LUV, RAD, type Kind, type Site } from './plants.ts';
import { Post } from './post.ts';
import { Stage } from './stage.ts';

const V3 = THREE.Vector3,
  C = (k: string) => new THREE.Color(k);
export interface Tier {
  scale: number;
  shadow: number;
  dof: number;
  ao: boolean;
  msaa: number;
  plants: number;
  far: boolean;
}
export const TIERS: Tier[] = [
  { scale: 0.75, shadow: 0, dof: 0, ao: false, msaa: 0, plants: 0.35, far: true },
  { scale: 1, shadow: 1024, dof: 10, ao: false, msaa: 0, plants: 0.55, far: true },
  { scale: 1.25, shadow: 1024, dof: 14, ao: true, msaa: 2, plants: 0.8, far: true },
  { scale: 1.6, shadow: 2048, dof: 26, ao: true, msaa: 4, plants: 1, far: false },
];
export type Overlay = 'none' | 'scent' | 'hunter' | 'pressure';
interface Actor {
  id: number;
  sp: number;
  x: number;
  z: number;
  a: number;
  ph: number;
  mv: number;
  rest: number;
  graze: number;
  glide: number;
  hurt: number;
  scale: number;
  seen: number;
  y: number;
  act: number;
  born: number;
  gone: number;
  nx: number;
  nz: number;
  juv: number;
  g: Float32Array;
  tx: number;
  tz: number;
  px: number;
  pz: number;
  pa: number;
  ta: number;
  target: number;
  glow: number;
  emote: number;
}

export class View {
  R: THREE.WebGLRenderer;
  S = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, 1, 0.5, 420);
  post: Post;
  stage: Stage;
  tier: number;
  T: Tier;
  U: Shared & Record<string, { value: any }>;
  h = new Float32Array(NC);
  hTarget = new Float32Array(NC);
  water = new Float32Array(NC);
  surf = new Float32Array(NC);
  A = new Uint8Array(NC * 4);
  B = new Uint8Array(NC * 4);
  Cc = new Uint8Array(NC * 4);
  fa = new Float32Array(NC * 4);
  fb = new Float32Array(NC * 4);
  tA: THREE.DataTexture;
  tB: THREE.DataTexture;
  tC: THREE.DataTexture;
  land!: THREE.Mesh;
  side!: THREE.Mesh;
  lake!: THREE.Mesh;
  wSide!: THREE.Mesh;
  plants: { k: Kind; mesh: THREE.InstancedMesh; sites: Site[] }[] = [];
  actors = new Map<number, Actor>();
  species = new Map<number, { crowd: CreatureMesh; genome: Uint8Array; n: number; key: string }>();
  genomes = new Map<number, Uint8Array>();
  hero: CreatureMesh | null = null;
  heroId = 0;
  heroG: Uint8Array | null = null;
  yaw = 0.32;
  pit = 0.42;
  zoom = 1;
  ty = 0.32;
  tp = 0.42;
  tz = 1;
  fk = 0;
  tgt = new V3(0, 0.1, 0);
  follow = 0;
  /** seconds until the camera looks for a side from which no hill is in the way; 0 when it is content */
  private seek = 0;
  focus: { x: number; z: number; k: number } | null = null;
  night = 0;
  time = 0;
  autoTurn = true;
  frameNo = 0;
  W = 1;
  H = 1;
  reduced = false;
  tickMs = 3000;
  tickAt = 0;
  lapse = false;
  crowdCap = 720;
  senses: { id: number; how: string }[] = [];
  extra = new THREE.Group();
  onTier: ((t: number) => void) | null = null;
  slow = 0;
  slowN = 0;
  ice = 0;
  ash = 0;
  rain = 0;
  raining = false;
  marker: THREE.Mesh;
  lines: THREE.LineSegments;
  private lastLand = 0;
  private raise = 0;
  drew = 0;
  constructor(canvas: HTMLCanvasElement, tier = 2, preserve = false) {
    this.tier = tier;
    this.T = TIERS[tier];
    const R = (this.R = new THREE.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: preserve,
      antialias: false,
    }));
    R.outputColorSpace = THREE.LinearSRGBColorSpace;
    R.toneMapping = THREE.NoToneMapping;
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFShadowMap;
    R.shadowMap.autoUpdate = false;
    const tex = (d: Uint8Array) => {
      const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return t;
    };
    this.tA = tex(this.A);
    this.tB = tex(this.B);
    this.tC = tex(this.Cc);
    this.U = {
      uT: { value: 0 },
      uGl: { value: 0 },
      uM: { value: 0 },
      uSunD: { value: new V3(-0.5, 0.7, 0.5) },
      uSunC: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() },
      uHor: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color() },
      uShal: { value: new THREE.Color() },
      uCut: { value: new THREE.Vector4() },
      tA: { value: this.tA },
      tB: { value: this.tB },
      tC: { value: this.tC },
      uSea: { value: 0 },
      uSeason: { value: 0 },
      uOver: { value: 0 },
      tStrata: { value: null },
      uRain: { value: 0 },
      uIce: { value: 0 },
    };
    this.setStrata([]);
    this.buildLand();
    this.stage = new Stage(this.S, this.U, R);
    this.S.add(this.extra);
    this.post = new Post(R, this.U);
    this.plantAll(true);
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 40),
      new THREE.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: 0.85, depthTest: false }),
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    this.marker.renderOrder = 6;
    this.S.add(this.marker);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    this.lines = new THREE.LineSegments(
      lg,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthTest: false }),
    );
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.lines.renderOrder = 7;
    this.S.add(this.lines);
    this.size();
    this.setNight(0);
  }
  /* ---------- ground ---------- */
  /** ground height in world units, smooth between cells, with fine detail that is only for show */
  hAt(x: number, z: number): number {
    const gx = x / K + 32 - 0.5,
      gy = z / K + 32 - 0.5,
      i = Math.floor(gx),
      j = Math.floor(gy),
      f = gx - i,
      g = gy - j,
      H = this.h,
      at = (a: number, b: number) => H[cl(b, 0, N - 1) * N + cl(a, 0, N - 1)],
      w = (t: number) => [
        (((-t + 2) * t - 1) * t) / 2,
        ((3 * t - 5) * t * t + 2) / 2,
        (((-3 * t + 4) * t + 1) * t) / 2,
        ((t - 1) * t * t) / 2,
      ],
      wx = w(f),
      wy = w(g);
    let s = 0;
    for (let b = 0; b < 4; b++) {
      let r = 0;
      for (let a = 0; a < 4; a++) r += at(i + a - 1, j + b - 1) * wx[a];
      s += r * wy[b];
    }
    const m = ss(0.9, 2.2, s);
    return s + m * (1 - Math.abs(fb(x * 1.5 + 3, z * 1.5, 3) * 2 - 0.95)) * 0.42 - m * 0.26 + (vn(x * 3.1, z * 3.1) - 0.5) * 0.05;
  }
  buildLand() {
    const RI = 96,
      SE = 220,
      p: number[] = [],
      ix: number[] = [];
    for (let i = 0; i <= RI; i++)
      for (let j = 0; j <= SE; j++) {
        const r = RAD * Math.pow(i / RI, 0.82),
          a = (j / SE) * Math.PI * 2;
        p.push(Math.cos(a) * r, 0, Math.sin(a) * r);
        if (i && j) {
          const b = i * (SE + 1) + j;
          ix.push(b - SE - 2, b, b - SE - 1, b - SE - 2, b - 1, b);
        }
      }
    for (let i = 0; i < ix.length; i += 3) {
      const k = ix[i + 1];
      ix[i + 1] = ix[i + 2];
      ix[i + 2] = k;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).fill(0), 3));
    g.setIndex(ix);
    g.boundingSphere = new THREE.Sphere(new V3(), 20);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.93 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.U);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp,vNn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position;vNn=normal;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vWp,vNn;uniform sampler2D tA,tB,tC;uniform float uT,uGl,uSea,uOver,uRain;${NZ}${LUV}`,
        )
        .replace(
          '#include <color_fragment>',
          `vec2 lu=luv(vWp.xz)+(vec2(vn(vWp*2.3),vn(vWp*2.3+9.))-.5)*.022;vec4 a=texture2D(tA,lu),b=texture2D(tB,lu),c3=texture2D(tC,lu);
float n=fb(vWp*1.6),n2=fb(vWp*5.),gr=vn(vWp*24.),h=vWp.y-uSea*.9,sl=1.-vNn.y;
vec3 soil=mix(vec3(.30,.175,.085),vec3(.135,.085,.045),smoothstep(.25,.7,a.z)),dry=vec3(.50,.36,.185),mud=vec3(.085,.075,.038),sand=vec3(.74,.57,.30);
vec3 k=mix(dry,soil,smoothstep(.12,.42,a.z));k=mix(k,mud,smoothstep(.62,.9,a.z)*.8);
vec3 g1=mix(vec3(.30,.33,.07),vec3(.135,.29,.045),smoothstep(.25,.6,a.z)),g2=mix(vec3(.24,.27,.06),vec3(.055,.17,.03),smoothstep(.3,.7,a.z));float cov=smoothstep(.0,.2,a.x+(n2-.5)*.12);k=mix(k,mix(g1,g2,smoothstep(.35,.7,n)),cov*.96);k=mix(k,vec3(.045,.115,.03),smoothstep(.15,.7,a.y)*.62);
k=mix(k,sand,smoothstep(.30,.10,h+(n-.5)*.22)*smoothstep(.95,.55,a.z*(1.-.5*step(h,.12))));
k=mix(k,vec3(.31,.24,.155),smoothstep(.10,.9,b.x+(n2-.5)*.25)*.85*step(.0,h));
float dg=smoothstep(.25,.75,b.y+(n2-.5)*.3);k=mix(k,vec3(.20,.115,.055),dg*.8);
vec3 rock=mix(vec3(.17,.145,.125),vec3(.34,.30,.265),n2);k=mix(k,rock,max(smoothstep(1.15,1.9,h+(n-.5)*1.1),smoothstep(.20,.42,sl)*step(.35,h)));
float crack=smoothstep(.06,.0,abs(vn(vWp*vec3(7.,1.,7.)+n*2.)-.5))*smoothstep(.26,.10,a.z)*step(.05,h)*(1.-cov);k*=1.-.6*crack;
k=mix(k,vec3(.26,.18,.10)*(.7+.5*vn(vWp*vec3(40.,8.,14.))),smoothstep(.12,.5,c3.x));
k=mix(k,vec3(.13,.125,.12),b.w*.85);float sn=smoothstep(.25,.7,b.z+(n-.5)*.5-sl*.7);k=mix(k,vec3(.82,.86,.92),sn);
if(h<.05){k=mix(k,mix(vec3(.42,.32,.17),vec3(.10,.16,.10),smoothstep(-.1,-1.1,h)),smoothstep(.05,-.02,h));k=mix(k,vec3(.05,.13,.04),smoothstep(.15,.6,a.x)*.6*step(h,-.02));}
k*=.76+.34*n2+.18*gr;k*=mix(1.,.72,smoothstep(.0,.05,a.w)*step(.05,h)+uRain*.35);
k=mix(k,vec3(.5,.05,.04),smoothstep(.1,.35,c3.y)*.55*smoothstep(.5,.6,gr));
if(uOver>.5){float q=uOver<1.5?c3.z:c3.w;vec3 oc=uOver<1.5?vec3(.05,.75,.80):vec3(1.,.22,.10);k=mix(k*.45,oc,smoothstep(.02,.7,q)*.85);}
diffuseColor.rgb=k;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
float shr=smoothstep(.15,.0,abs(h-.03))+smoothstep(.0,.03,a.w)*smoothstep(.12,.04,a.w)*step(.05,h);totalEmissiveRadiance+=vec3(.01,.36,.44)*uGl*shr*(.12+.88*smoothstep(.35,.75,vn(vWp*9.+uT*.4)))*step(length(vWp.xz),9.15);totalEmissiveRadiance+=vec3(.02,.20,.13)*uGl*smoothstep(.3,.8,a.y)*smoothstep(.62,.75,vn(vWp*13.))*.8;if(uOver>.5)totalEmissiveRadiance+=diffuseColor.rgb*.35;`,
        );
    };
    this.land = new THREE.Mesh(g, m);
    this.land.receiveShadow = true;
    this.land.castShadow = true;
    this.S.add(this.land);
    // cut-away side: the island's own strata
    {
      const NS = 300,
        RY = 20,
        q: number[] = [],
        i2: number[] = [];
      for (let j = 0; j <= NS; j++)
        for (let i = 0; i <= RY; i++) {
          q.push(0, 0, 0);
          if (j && i < RY) {
            const b = j * (RY + 1) + i,
              c = b - RY - 1;
            i2.push(c, c + 1, b, b, c + 1, b + 1);
          }
        }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
      g2.setAttribute('top', new THREE.Float32BufferAttribute(new Float32Array(q.length / 3), 1));
      g2.setIndex(i2);
      g2.boundingSphere = new THREE.Sphere(new V3(), 20);
      const m2 = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
      m2.onBeforeCompile = s => {
        Object.assign(s.uniforms, this.U);
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float top;varying vec3 vq;varying float vt;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvq=position;vt=top;');
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>\nvarying vec3 vq;varying float vt;uniform sampler2D tStrata;uniform float uGl;${NZ}`,
          )
          .replace(
            '#include <color_fragment>',
            `float d=vt-vq.y;float a=atan(vq.z,vq.x);float w=max(0.,d+(fb(vec3(a*7.,vq.y*1.6,2.))-.5)*.42);vec3 k=texture2D(tStrata,vec2(clamp(w/2.75,.002,.998),.5)).rgb;k*=.72+.56*vn(vec3(a*70.,vq.y*13.,1.));vec3 cp=vec3(a*20.,vq.y*3.,0.);float st=smoothstep(.66,.72,vn(cp*1.4));k=mix(k,vec3(.42,.38,.34)*(.7+.5*vn(cp*6.)),st*step(.5,w)*.8);float ro=smoothstep(.035,.0,abs(vn(vec3(a*16.,vq.y*2.2,5.))-.5))*smoothstep(1.1,.1,d);k=mix(k,vec3(.55,.40,.25),ro*.6);k=mix(k,vec3(.10,.20,.05),smoothstep(.09,.0,d)*step(.1,vt));diffuseColor.rgb=k;`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\nfloat fs=smoothstep(.90,.93,vn(vec3(atan(vq.z,vq.x)*34.,vq.y*11.,7.)))*step(.55,vt-vq.y);totalEmissiveRadiance+=vec3(.9,.8,.5)*fs*uGl*.10;',
          );
      };
      this.side = new THREE.Mesh(g2, m2);
      this.side.receiveShadow = true;
      this.S.add(this.side);
    }
    // water: one sheet that follows the real water level of every cell
    {
      const n = 150,
        q: number[] = [],
        i3: number[] = [],
        idx = new Map<number, number>();
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          let x = ((i / n) * 2 - 1) * RAD,
            z = ((j / n) * 2 - 1) * RAD;
          const r = Math.hypot(x, z);
          if (r > RAD * 1.012) continue;
          if (r > RAD * 0.992) {
            x *= RAD / r;
            z *= RAD / r;
          }
          idx.set(j * (n + 1) + i, q.length / 3);
          q.push(x, 0, z);
        }
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = idx.get(j * (n + 1) + i),
            b = idx.get(j * (n + 1) + i + 1),
            c = idx.get((j + 1) * (n + 1) + i),
            d = idx.get((j + 1) * (n + 1) + i + 1),
            t = [a, b, c, d].filter(v => v !== undefined) as number[];
          if (t.length === 4) i3.push(a!, c!, b!, b!, c!, d!);
          else if (t.length === 3) {
            const [p0, p1, p2] = t,
              cr = (q[p1 * 3] - q[p0 * 3]) * (q[p2 * 3 + 2] - q[p0 * 3 + 2]) - (q[p1 * 3 + 2] - q[p0 * 3 + 2]) * (q[p2 * 3] - q[p0 * 3]);
            if (cr > 0) i3.push(p0, p2, p1);
            else i3.push(p0, p1, p2);
          }
        }
      const g3 = new THREE.BufferGeometry();
      g3.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
      g3.setAttribute('dep', new THREE.Float32BufferAttribute(new Float32Array(q.length / 3), 1));
      g3.setIndex(i3);
      g3.boundingSphere = new THREE.Sphere(new V3(), 20);
      this.lake = new THREE.Mesh(
        g3,
        new THREE.ShaderMaterial({
          uniforms: this.U,
          transparent: true,
          depthWrite: false,
          vertexShader:
            'attribute float dep;varying vec3 w;varying float d0;void main(){w=position;d0=dep;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
          fragmentShader: `varying vec3 w;varying float d0;uniform float uT,uGl,uM,uRain,uIce;uniform vec3 uSunD,uSunC,uSky,uHor,uDeep,uShal;${NZ}
void main(){if(d0<-.004)discard;float d=max(d0,0.);vec2 p=w.xz;float e=.04,sc=2.6;
#define WV(q) (fb(vec3((q)*sc+vec2(uT*.16,uT*.1),uT*.22))+.5*fb(vec3((q)*sc*2.7-uT*.2,uT*.3)))
float a=WV(p),b=WV(p+vec2(e,0.)),c=WV(p+vec2(0.,e));float am=.085+.06*uRain;vec3 N=normalize(vec3((a-b)/e*am,1.,(a-c)/e*am));vec3 V=normalize(cameraPosition-w);float F=.03+.97*pow(1.-max(dot(N,V),0.),5.);vec3 Rf=reflect(-V,N);vec3 sky=mix(uHor,uSky,smoothstep(0.,.5,Rf.y));vec3 col=mix(mix(uShal,uDeep,smoothstep(.0,1.25,d)),sky,clamp(F*1.1,0.,1.));
float sp=pow(max(dot(Rf,uSunD),0.),260.)*3.+pow(max(dot(Rf,uSunD),0.),28.)*.16;col+=uSunC*sp;float fo=smoothstep(.13,.02,d+.05*sin(uT*1.2+a*9.)-.02)*smoothstep(.35,.6,a);col=mix(col,vec3(.95)*(uSunC*.35+.1)+uGl*vec3(.04,.5,.58),fo*.45);col+=uGl*vec3(.0,.30,.38)*smoothstep(.62,.8,fb(vec3(p*2.2,uT*.12)))*.5;float fr=smoothstep(.45,.6,vn(vec3(p*3.,2.)))*uIce;col=mix(col,vec3(.75,.84,.90)*(uSunC*.5+.05),fr*.8);
gl_FragColor=vec4(col,mix(.36,.93,smoothstep(0.,.7,d))*smoothstep(-.004,.03,d0));}`,
        }),
      );
      this.lake.renderOrder = 2;
      this.S.add(this.lake);
      const NSx = 300,
        w2: number[] = [],
        wi: number[] = [];
      for (let j = 0; j <= NSx; j++) {
        w2.push(0, 0, 0, 0, 0, 0);
        if (j) {
          const v = j * 2;
          wi.push(v - 2, v, v - 1, v, v + 1, v - 1);
        }
      }
      const g4 = new THREE.BufferGeometry();
      g4.setAttribute('position', new THREE.Float32BufferAttribute(w2, 3));
      g4.setIndex(wi);
      g4.boundingSphere = new THREE.Sphere(new V3(), 20);
      this.wSide = new THREE.Mesh(
        g4,
        new THREE.ShaderMaterial({
          uniforms: this.U,
          transparent: true,
          side: THREE.DoubleSide,
          vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader: `varying vec3 p;uniform vec3 uShal,uDeep,uSunC;uniform float uT,uGl,uSea;${NZ}void main(){float y=p.y-uSea*.9;vec3 c=mix(uDeep,uShal,smoothstep(-1.4,0.,y));float s=smoothstep(.05,.0,abs(y+.02));float ray=fb(vec3(p.x*1.4+p.y*.5,uT*.15,p.z*.6));c+=uSunC*.05*ray*smoothstep(-1.6,0.,y);gl_FragColor=vec4(c+s*uShal*1.0,.78+.2*s);}`,
        }),
      );
      this.wSide.renderOrder = 3;
      this.S.add(this.wSide);
    }
  }
  /** layers: [thickness, r, g, b] from the surface down */
  setStrata(layers: [number, number, number, number][]) {
    const base: [number, number, number, number][] = [
        [0.22, 0.1, 0.055, 0.03],
        [0.55, 0.26, 0.13, 0.065],
        [0.5, 0.5, 0.27, 0.12],
        [0.42, 0.62, 0.42, 0.22],
        [0.5, 0.3, 0.24, 0.21],
        [1.2, 0.17, 0.15, 0.16],
      ],
      all = layers.length ? [base[0], ...layers, ...base.slice(1)] : base,
      n = 512,
      d = new Uint8Array(n * 4);
    let total = 0;
    for (const l of all) total += l[0];
    let k = 0,
      acc = all[0][0];
    for (let i = 0; i < n; i++) {
      const y = (i / n) * 2.75;
      while (y > acc && k < all.length - 1) {
        k++;
        acc += all[k][0];
      }
      const l = all[k];
      d[i * 4] = cl(l[1]) * 255;
      d[i * 4 + 1] = cl(l[2]) * 255;
      d[i * 4 + 2] = cl(l[3]) * 255;
      d[i * 4 + 3] = 255;
    }
    void total;
    const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.U.tStrata.value?.dispose?.();
    this.U.tStrata.value = t;
  }
  /** Accept a new land state. blend 0..1 moves the visible land towards it (1 = at once). */
  setLand(L: LandFrame, blend = 1, sea = 0) {
    const a = this.fa,
      b = this.fb;
    let moved = 0;
    for (let c = 0; c < NC; c++) {
      const i = c * 4;
      a[i] += (L.grass[c] - a[i]) * blend;
      a[i + 1] += (L.trees[c] - a[i + 1]) * blend;
      a[i + 2] += (L.moist[c] - a[i + 2]) * blend;
      a[i + 3] += (Math.min(255, L.water[c] * 255) - a[i + 3]) * blend;
      b[i] += (L.wear[c] - b[i]) * blend;
      b[i + 1] += (L.burrow[c] - b[i + 1]) * blend;
      b[i + 2] += (L.snow[c] - b[i + 2]) * blend;
      b[i + 3] += (L.ash[c] - b[i + 3]) * blend;
      this.Cc[i] = L.heap[c];
      this.Cc[i + 1] = L.meat[c];
      this.Cc[i + 2] = L.scent[c];
      this.Cc[i + 3] = L.hunter[c];
      const wet = L.water[c],
        inl = L.h[c] > sea,
        t = (L.h[c] - (inl ? 0.17 * ss(0.02, 0.09, wet) : 0)) * 0.9,
        d = t - this.h[c];
      if (Math.abs(d) > 0.004) moved = Math.max(moved, Math.abs(d));
      this.h[c] += d * blend;
      const s = wet > 0.035 ? (L.h[c] + (inl ? Math.min(wet, 0.5) * 0.5 - 0.07 : wet)) * 0.9 : -9;
      this.surf[c] = s;
      this.water[c] = wet;
    }
    this.A.set(a);
    this.B.set(b);
    this.tA.needsUpdate = this.tB.needsUpdate = this.tC.needsUpdate = true;
    this.U.uSea.value = mix(this.U.uSea.value, sea, blend);
    // extend the water surface one cell under its banks, so the shore is cut by the ground itself
    const s2 = this.surf.slice();
    for (let c = N; c < NC - N; c++)
      if (s2[c] < -5) {
        let m = -9;
        for (const o of [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) m = Math.max(m, s2[c + o]);
        this.surf[c] = m > -5 ? Math.min(m, this.h[c] - 0.03) : this.h[c] - 0.3;
      }
    if (moved > 0.02 || blend === 1) this.relief(blend === 1);
    this.waterMesh();
  }
  relief(plants: boolean) {
    const P = this.land.geometry.attributes.position as THREE.BufferAttribute,
      Nn = this.land.geometry.attributes.normal as THREE.BufferAttribute,
      p = P.array as Float32Array,
      n = Nn.array as Float32Array;
    for (let i = 0; i < p.length; i += 3) p[i + 1] = this.hAt(p[i], p[i + 2]);
    const e = 0.07;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i],
        z = p[i + 2],
        dx = this.hAt(x + e, z) - this.hAt(x - e, z),
        dz = this.hAt(x, z + e) - this.hAt(x, z - e),
        l = Math.hypot(dx, 2 * e, dz);
      n[i] = -dx / l;
      n[i + 1] = (2 * e) / l;
      n[i + 2] = -dz / l;
    }
    P.needsUpdate = Nn.needsUpdate = true;
    const Q = this.side.geometry.attributes.position as THREE.BufferAttribute,
      q = Q.array as Float32Array,
      tp = this.side.geometry.attributes.top.array as Float32Array,
      NS = 300,
      RY = 20,
      B = -2.55,
      W = this.wSide.geometry.attributes.position.array as Float32Array,
      sl = this.U.uSea.value * 0.9;
    for (let j = 0; j <= NS; j++) {
      const a = (j / NS) * Math.PI * 2,
        x = Math.cos(a) * RAD,
        z = Math.sin(a) * RAD,
        h = this.hAt(x, z);
      for (let i = 0; i <= RY; i++) {
        const k = j * (RY + 1) + i,
          y = mix(B, h, i / RY),
          rr = 1 - (0.012 + 0.035 * fb(Math.cos(a) * 9 + 30, Math.sin(a) * 9 + y * 1.4 + 30)) * ss(0, 0.3, h - y);
        q[k * 3] = x * rr;
        q[k * 3 + 1] = y;
        q[k * 3 + 2] = z * rr;
        tp[k] = h;
      }
      W[j * 6] = x;
      W[j * 6 + 1] = Math.min(h, sl);
      W[j * 6 + 2] = z;
      W[j * 6 + 3] = x;
      W[j * 6 + 4] = sl;
      W[j * 6 + 5] = z;
    }
    Q.needsUpdate = true;
    this.side.geometry.attributes.top.needsUpdate = true;
    this.side.geometry.computeVertexNormals();
    (this.wSide.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (plants) this.plantAll(false);
    else for (const k of this.plants) this.seat(k);
  }
  waterMesh() {
    const P = this.lake.geometry.attributes.position as THREE.BufferAttribute,
      D = this.lake.geometry.attributes.dep as THREE.BufferAttribute,
      p = P.array as Float32Array,
      d = D.array as Float32Array,
      S = this.surf;
    for (let i = 0; i < d.length; i++) {
      const x = p[i * 3],
        z = p[i * 3 + 2],
        gx = cl(x / K + 31.5, 0, N - 1.001),
        gy = cl(z / K + 31.5, 0, N - 1.001),
        a = gx | 0,
        b = gy | 0,
        f = gx - a,
        g = gy - b,
        s = mix(mix(S[b * N + a], S[b * N + a + 1], f), mix(S[b * N + N + a], S[b * N + N + a + 1], f), g);
      p[i * 3 + 1] = s;
      d[i] = s - this.hAt(x, z);
    }
    P.needsUpdate = D.needsUpdate = true;
  }
  /* ---------- plants ---------- */
  plantAll(first: boolean) {
    if (first || !this.plants.length) {
      for (const p of this.plants) {
        this.S.remove(p.mesh);
        p.mesh.dispose();
        p.k.geo.dispose();
        p.k.mat.dispose();
      }
      this.plants = kinds(this.U, this.T.plants).map(k => {
        const mesh = new THREE.InstancedMesh(k.geo, k.mat, k.count);
        mesh.castShadow = k.cast;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        k.geo.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(k.count * 4), 4));
        if (k.cast) {
          const src = k.mat,
            dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
          dm.onBeforeCompile = s => {
            Object.assign(s.uniforms, this.U);
            const md = /gs=.*?;/.exec(src.customProgramCacheKey())?.[0] ?? '';
            s.vertexShader = s.vertexShader
              .replace('#include <common>', `#include <common>\nattribute vec4 iS;uniform sampler2D tA,tB;${LUV}`)
              .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>\nvec4 wp0=instanceMatrix*vec4(0.,0.,0.,1.);vec2 lu=luv(wp0.xz);vec4 la=texture2D(tA,lu),lb=texture2D(tB,lu);float gs=1.;${md}transformed*=vec3(mix(.55,1.,gs),gs,mix(.55,1.,gs))*step(.03,gs);`,
              );
          };
          dm.customProgramCacheKey = () => 'pdepth' + src.customProgramCacheKey();
          mesh.customDepthMaterial = dm;
        }
        this.S.add(mesh);
        return { k, mesh, sites: [] };
      });
    }
    if (!this.lastLand) return;
    let sd = 911;
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647,
      trees: Site[] = [];
    for (const p of this.plants) {
      p.sites = [];
      const own = p.k.sep < 0.27 ? ([] as Site[]) : trees;
      let g = 0;
      while (p.sites.length < p.k.count && g++ < p.k.count * 14) {
        const a = rnd() * 6.283,
          r = Math.sqrt(rnd()) * (RAD - 0.3),
          x = Math.cos(a) * r,
          z = Math.sin(a) * r,
          h = this.hAt(x, z),
          c = this.cell(x, z),
          e = 0.12,
          s: Site = {
            x,
            z,
            h,
            t: this.tempAt(c),
            moist: this.fa[c * 4 + 2] / 255,
            slope: Math.hypot(this.hAt(x + e, z) - h, this.hAt(x, z + e) - h) / e,
            n: fb(x * 0.55 + 80, z * 0.55),
          };
        if (s.slope > 1.5 || !p.k.fits(s)) continue;
        if (p.k.sep > 0.2 && own.some(q => Math.abs(q.x - x) < p.k.sep && Math.hypot(q.x - x, q.z - z) < p.k.sep)) continue;
        p.sites.push(s);
        own.push(s);
      }
      this.seat(p);
    }
  }
  seat(p: { k: Kind; mesh: THREE.InstancedMesh; sites: Site[] }) {
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      iS = p.k.geo.attributes.iS as THREE.InstancedBufferAttribute,
      col = new THREE.Color(),
      lil = p.k.name === 'lily';
    p.sites.forEach((s, i) => {
      const r = hsh(i, 7),
        u = mix(p.k.size[0], p.k.size[1], hsh(i, 3));
      e.set((hsh(i, 1) - 0.5) * 0.16, r * 6.28, (hsh(i, 2) - 0.5) * 0.16);
      if (lil) e.set(0, r * 6.28, 0);
      q.setFromEuler(e);
      m.compose(
        new V3(s.x, lil ? Math.max(this.surfAt(s.x, s.z), -2) + 0.004 : this.hAt(s.x, s.z) - 0.015, s.z),
        q,
        new V3(u, u * (0.88 + 0.28 * hsh(i, 5)), u),
      );
      p.mesh.setMatrixAt(i, m);
      iS.setXYZW(i, hsh(i, 11) * 0.62, r, 0, 0);
      const v = 0.84 + 0.3 * hsh(i, 13),
        au = p.k.name === 'round' && hsh(i, 17) > 0.86;
      col.setRGB(v * (au ? 1.7 : 1), v * (au ? 0.86 : 1), v * (au ? 0.5 : 1));
      p.mesh.setColorAt(i, col);
    });
    p.mesh.count = p.sites.length;
    p.mesh.instanceMatrix.needsUpdate = true;
    iS.needsUpdate = true;
    if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
  }
  t0 = new Float32Array(NC).fill(0.5);
  tempAt(c: number) {
    return this.t0[c] - Math.max(0, this.h[c]) * 0.13;
  }
  setClimate(t0: Float32Array) {
    this.t0.set(t0);
  }
  cell(x: number, z: number) {
    return cl(Math.floor(z / K + 32), 0, N - 1) * N + cl(Math.floor(x / K + 32), 0, N - 1);
  }
  surfAt(x: number, z: number) {
    return this.surf[this.cell(x, z)];
  }
  /** full land replacement, for a new world or a jump in time */
  reset(L: LandFrame, sea: number) {
    this.lastLand = 1;
    this.fa.fill(0);
    this.fb.fill(0);
    this.setLand(L, 1, sea);
  }
  /* ---------- creatures ---------- */
  setGenome(sp: number, g: Uint8Array) {
    this.genomes.set(sp, g);
  }
  private crowd(sp: number) {
    const g = this.genomes.get(sp);
    if (!g) return null;
    const key = shapeKey(g);
    let s = this.species.get(sp);
    if (s && s.key === key) return s;
    if (s) {
      const d = morphGap(s.genome, g);
      if (d < 14) return s;
      this.S.remove(s.crowd.mesh);
      s.crowd.dispose();
    }
    const c = new CreatureMesh(g, this.crowdCap, this.U, this.T.far ? 'far' : 'low');
    this.S.add(c.mesh);
    s = { crowd: c, genome: g, n: 0, key };
    this.species.set(sp, s);
    return s;
  }
  /** A new tick (or snapshot) from the simulation. Creatures glide from where they are to where they must be. */
  setFrame(F: ViewFrame, ms: number, lapse = false) {
    this.lapse = lapse;
    this.tickMs = ms;
    this.tickAt = this.time * 1000;
    const now = this.time,
      seen = new Set<number>();
    for (let k = 0; k < F.n; k++) {
      const o = k * VF,
        id = F.c[o],
        x = (F.c[o + V.x] - 32) * K,
        z = (F.c[o + V.y] - 32) * K,
        ta = Math.atan2(-F.c[o + V.hy], F.c[o + V.hx]);
      seen.add(id);
      let a = this.actors.get(id);
      if (!a) {
        a = {
          id,
          sp: 0,
          x,
          z,
          a: ta,
          ph: hsh(id, 1) * 6,
          mv: 0,
          rest: 0,
          graze: 0,
          glide: 0,
          hurt: 0,
          scale: 0,
          seen: now,
          y: 0,
          act: 0,
          born: now,
          gone: 0,
          nx: 0,
          nz: 0,
          juv: 1,
          g: new Float32Array(VF),
          tx: x,
          tz: z,
          px: x,
          pz: z,
          pa: ta,
          ta,
          target: 0,
          glow: 0,
          emote: 0,
        };
        this.actors.set(id, a);
      }
      a.sp = F.c[o + V.sp];
      a.px = a.x;
      a.pz = a.z;
      a.pa = a.a;
      a.tx = x;
      a.tz = z;
      a.ta = ta;
      a.act = F.c[o + V.act];
      a.target = F.c[o + V.target];
      a.gone = 0;
      a.g.set(F.c.subarray(o, o + VF));
      if (a.act >= ACT.attack && a.act <= ACT.call) a.emote = now;
    }
    for (const [id, a] of this.actors) if (!seen.has(id) && !a.gone) a.gone = now;
    this.ice = F.ice;
    this.ash = F.ash;
    this.rain = F.rain;
    this.U.uIce.value += (F.ice - this.U.uIce.value) * 0.3;
    this.U.uSeason.value = F.season;
  }
  private step(dt: number) {
    const t = this.time * 1000,
      u = cl((t - this.tickAt) / Math.max(1, this.tickMs)),
      e = this.lapse ? u : u * u * (3 - 2 * u) * 0.55 + u * 0.45,
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      q2 = new THREE.Quaternion(),
      up = new V3(0, 1, 0),
      nn = new V3(),
      pos = new V3(),
      sc = new V3(),
      counts = new Map<number, number>(),
      fade = this.lapse ? 0.25 : 1.6;
    for (const s of this.species.values()) s.n = 0;
    let heroPlaced = false;
    for (const [id, a] of this.actors) {
      const gone = a.gone ? cl(1 - (this.time - a.gone) / fade) : 1;
      if (gone <= 0) {
        this.actors.delete(id);
        continue;
      }
      const ox = a.x,
        oz = a.z;
      if (!a.gone) {
        let dx = a.tx - a.px,
          dz = a.tz - a.pz;
        const L = Math.hypot(dx, dz),
          h = L * 0.35; // curve that leaves along the old heading and arrives along the new one
        const c0x = a.px + Math.cos(a.pa) * h,
          c0z = a.pz - Math.sin(a.pa) * h,
          c1x = a.tx - Math.cos(a.ta) * h,
          c1z = a.tz + Math.sin(a.ta) * h,
          w = 1 - e;
        a.x = w * w * w * a.px + 3 * w * w * e * c0x + 3 * w * e * e * c1x + e * e * e * a.tx;
        a.z = w * w * w * a.pz + 3 * w * w * e * c0z + 3 * w * e * e * c1z + e * e * e * a.tz;
        const tar = a.act === ACT.attack || a.act === ACT.mate ? this.actors.get(a.target) : undefined;
        let want = a.ta;
        const vx = a.x - ox,
          vz = a.z - oz,
          v = Math.hypot(vx, vz);
        if (v > 1e-4 && L > 0.04) want = Math.atan2(-vz, vx);
        if (tar && u > 0.35) {
          const X = tar.x - a.x,
            Z = tar.z - a.z,
            D = Math.hypot(X, Z);
          if (D > 0.02) want = Math.atan2(-Z, X);
          if (a.act === ACT.attack && u > 0.35 && u < 0.85) {
            const k = Math.sin(((u - 0.35) / 0.5) * Math.PI) * Math.max(0, D - 0.16) * 0.8;
            a.x += (X / (D + 1e-5)) * k;
            a.z += (Z / (D + 1e-5)) * k;
          }
        }
        let d = ((want - a.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        if (d < -Math.PI) d += Math.PI * 2;
        a.a += d * Math.min(1, dt * (this.lapse ? 9 : 4));
        void dx;
        void dz;
        const spd = Math.hypot(a.x - ox, a.z - oz) / Math.max(dt, 1e-3),
          S = a.g[V.scale] * SCALE;
        const s0 = this.species.get(a.sp);
        a.mv += (Math.min(1, spd / (S * 0.5 + 0.02)) - a.mv) * Math.min(1, dt * 5);
        a.ph += Math.min((spd * dt) / (S * (s0 ? s0.crowd.gait : 0.25) * 1.5 + 1e-3), 0.9);
        const k = Math.min(1, dt * 1.8),
          rs = a.act === ACT.rest ? 1 : 0;
        a.rest += (rs - a.rest) * k;
        a.graze += ((a.act === ACT.eat || a.act === ACT.dig ? (this.isBrowser(a.sp) ? -0.15 : 1) : 0) - a.graze) * k;
        a.glide += (a.g[V.glide] - a.glide) * k;
        a.hurt = a.act === ACT.hurt ? 1 : a.hurt * (1 - k);
        a.scale += (S - a.scale) * Math.min(1, dt * (this.lapse ? 8 : 1.4));
        a.juv += (cl(1.5 - a.g[V.age] * 6) - a.juv) * k;
      }
      const s = this.crowd(a.sp);
      if (!s) continue;
      const f = 0.12,
        hy = this.hAt(a.x, a.z),
        wl = this.surfAt(a.x, a.z),
        deep = wl - hy,
        k = Math.min(1, dt * 7 + (a.nx === 0 ? 1 : 0));
      a.nx += ((this.hAt(a.x - f, a.z) - this.hAt(a.x + f, a.z)) / (2 * f) - a.nx) * k;
      a.nz += ((this.hAt(a.x, a.z - f) - this.hAt(a.x, a.z + f)) / (2 * f) - a.nz) * k;
      const hip = s.crowd.body.hip * a.scale,
        float = deep > hip * 0.8 ? deep - hip * 0.75 + Math.sin(this.time * 1.7 + a.ph) * 0.008 : 0,
        fly = a.glide * (0.35 + 0.12 * Math.sin(this.time * 0.8 + a.ph)),
        hop = a.act === ACT.mate ? Math.abs(Math.sin(this.time * 5 + id)) * 0.05 : 0;
      a.y = hy + float + fly + hop - 0.004;
      nn.set(cl(a.nx, -0.8, 0.8) * 0.7 * (float ? 0 : 1), 1, cl(a.nz, -0.8, 0.8) * 0.7 * (float ? 0 : 1)).normalize();
      q.setFromUnitVectors(up, nn);
      q2.setFromAxisAngle(up, a.a);
      q.multiply(q2);
      if (a.gone) {
        q2.setFromAxisAngle(new V3(1, 0, 0), (1 - gone) * 1.4);
        q.multiply(q2);
      }
      const S = a.scale * (this.lapse ? gone : Math.min(1, gone * 3));
      m.compose(pos.set(a.x, a.y, a.z), q, sc.setScalar(Math.max(S, 1e-4)));
      const shake = a.hurt * 0.4;
      if (id === this.heroId && this.hero) {
        this.hero.mesh.setMatrixAt(0, m);
        this.hero.pose(0, a.ph, a.mv, a.rest, a.juv, a.glide, shake, a.graze, hsh(id, 5));
        heroPlaced = true;
        if (this.fk > 0.25) continue;
      }
      if (s.n >= this.crowdCap) continue;
      const i = s.n++;
      s.crowd.mesh.setMatrixAt(i, m);
      s.crowd.pose(i, a.ph, a.mv, a.rest, a.juv, a.glide, shake, a.graze, hsh(id, 5));
      this.tint(s.crowd, i, a, s.genome);
    }
    for (const [sp, s] of this.species) {
      if (!s.n) counts.set(sp, (counts.get(sp) ?? 0) + 1);
      s.crowd.flush(s.n);
      if (!s.n && !this.genomes.has(sp)) {
        this.S.remove(s.crowd.mesh);
        s.crowd.dispose();
        this.species.delete(sp);
      }
    }
    if (this.hero) {
      this.hero.flush(heroPlaced && this.fk > 0.25 ? 1 : 0);
    }
  }
  private isBrowser(sp: number) {
    const g = this.genomes.get(sp);
    return !!g && g[G.neck] > 115;
  }
  private tint(c: CreatureMesh, i: number, a: Actor, g: Uint8Array) {
    const L = 0.46 + 0.38 * a.g[V.light],
      Ch = 0.035 + 0.105 * a.g[V.sat],
      h = hueDeg(a.g[V.hue]),
      key = a.g[V.hue] * 97 + a.g[V.light] * 13 + a.g[V.sat];
    let q = TINT.get(key);
    if (!q) {
      const b = oklch(L, Ch, h),
        off = (g[G.hue2] / 255 - 0.5) * 2,
        h2 = h + Math.sign(off) * (12 + 150 * Math.abs(off) ** 1.6),
        con = g[G.patContrast] / 255,
        dk = a.g[V.light] > 0.42,
        k2 = oklch(cl(dk ? L - 0.1 - 0.3 * con : L + 0.1 + 0.3 * con, 0.24, 0.93), Ch * (dk ? 0.95 : 0.7), h2);
      q = [...b, ...k2] as unknown as number[];
      if (TINT.size > 6000) TINT.clear();
      TINT.set(key, q);
    }
    const sick = a.g[V.sick] ? 0.62 : 1;
    c.c1.setXYZW(i, q[0] * sick, q[1] * (a.g[V.sick] ? 0.75 : 1), q[2] * sick, a.g[V.glow]);
    c.c2.setXYZW(i, q[3], q[4], q[5], hsh(a.id, 9));
    c.pt.setXYZW(i, g[G.pattern] / 255, g[G.patScale] / 255, 0.25 + (0.75 * g[G.patContrast]) / 255, g[G.glowHue] / 255);
  }
  setHero(id: number, g: Uint8Array | null) {
    if (this.hero && (id !== this.heroId || !g)) {
      this.S.remove(this.hero.mesh);
      this.hero.dispose();
      this.hero = null;
    }
    this.heroId = id;
    this.follow = id;
    this.heroG = g;
    if (id && g && !this.hero) {
      this.hero = new CreatureMesh(g, 1, this.U, this.tier > 1 ? 'high' : 'mid', { cut: false, phys: this.tier > 1 });
      this.hero.paint(0, g);
      this.S.add(this.hero.mesh);
    }
    if (id) {
      this.tz = 1;
      this.tp = 0.3;
      this.seek = 0.8;
    } else {
      this.tp = 0.42;
      this.tz = 1;
    }
  }
  pick(px: number, py: number): number {
    let b = 0,
      bd = 44;
    const v = new V3();
    for (const a of this.actors.values()) {
      if (a.gone) continue;
      v.set(a.x, a.y + a.scale * 0.6, a.z).project(this.cam);
      if (v.z > 1) continue;
      const d = Math.hypot(((v.x + 1) / 2) * this.W - px, ((1 - v.y) / 2) * this.H - py);
      if (d < bd) {
        bd = d;
        b = a.id;
      }
    }
    return b;
  }
  /** where a tap meets the ground, in grid units */
  ground(px: number, py: number): [number, number] | null {
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, 1 - (py / this.H) * 2), this.cam);
    const o = r.ray.origin,
      d = r.ray.direction;
    for (let t = 0; t < 90; t += 0.08) {
      const x = o.x + d.x * t,
        y = o.y + d.y * t,
        z = o.z + d.z * t;
      if (Math.hypot(x, z) < RAD - 0.1 && y < Math.max(this.hAt(x, z), this.U.uSea.value * 0.9)) return [x / K + 32, z / K + 32];
    }
    return null;
  }
  /** does a tap hit the cut-away side? returns angle and depth */
  cut(px: number, py: number): { angle: number; depth: number } | null {
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, 1 - (py / this.H) * 2), this.cam);
    const h = r.intersectObject(this.side)[0];
    if (!h) return null;
    const d = this.hAt(h.point.x, h.point.z) - h.point.y;
    return d > 0.12 ? { angle: Math.atan2(h.point.z, h.point.x), depth: d } : null;
  }
  screenOf(x: number, y: number): [number, number] {
    const X = (x - 32) * K,
      Z = (y - 32) * K,
      v = new V3(X, this.hAt(X, Z) + 0.3, Z).project(this.cam);
    return [((v.x + 1) / 2) * this.W, ((1 - v.y) / 2) * this.H];
  }
  /* ---------- light, camera, frame ---------- */
  /** 0 = full day, 1 = full night, continuous in between; dusk is warm */
  setNight(n: number) {
    this.night = n;
    this.stage.light(n, this.ash);
    this.post.look(n, this.fk);
  }
  size() {
    const c = this.R.domElement;
    this.W = c.clientWidth || innerWidth;
    this.H = c.clientHeight || innerHeight;
    const s = Math.min(this.T.scale, (globalThis.devicePixelRatio || 1) * 1);
    this.R.setPixelRatio(s);
    this.R.setSize(this.W, this.H, false);
    this.cam.aspect = this.W / this.H;
    this.post.size(Math.max(8, (this.W * s) | 0), Math.max(8, (this.H * s) | 0), this.T);
    this.stage.shadow(this.T.shadow);
  }
  setTier(t: number) {
    t = cl(t, 0, 3) | 0;
    if (t === this.tier) return;
    this.tier = t;
    this.T = TIERS[t];
    for (const s of this.species.values()) {
      this.S.remove(s.crowd.mesh);
      s.crowd.dispose();
    }
    this.species.clear();
    this.plantAll(true);
    this.size();
    if (this.heroId && this.heroG) {
      const id = this.heroId,
        g = this.heroG;
      this.setHero(0, null);
      this.setHero(id, g);
    }
  }
  private camera(dt: number, snap = false) {
    const k = snap ? 1 : 1 - Math.pow(0.0035, dt),
      k2 = snap ? 1 : 1 - Math.pow(0.03, dt);
    this.yaw += (this.ty - this.yaw) * k;
    this.pit += (this.tp - this.pit) * k;
    this.zoom += (this.tz - this.zoom) * k;
    const f = this.follow ? this.actors.get(this.follow) : undefined;
    this.fk += ((f ? 1 : this.focus ? this.focus.k : 0) - this.fk) * k2;
    const a = this.cam.aspect,
      half = Math.tan((15 * Math.PI) / 180),
      far = Math.max((9.35 / (half * Math.min(a, 1.4))) * 0.94, (9.6 / half) * 0.92) * this.zoom,
      F = f
        ? { x: f.x, y: f.y + f.scale * (this.hero ? this.hero.body.height * 0.55 : 0.7), z: f.z }
        : this.focus
          ? { x: this.focus.x, y: this.hAt(this.focus.x, this.focus.z) + 0.2, z: this.focus.z }
          : { x: 0, y: a < 0.8 ? 0.3 : 0.1, z: 0 };
    this.tgt.x += (F.x - this.tgt.x) * k2;
    this.tgt.y += (F.y - this.tgt.y) * k2;
    this.tgt.z += (F.z - this.tgt.z) * k2;
    const near =
        (f ? Math.max(f.scale, 0.12) * (this.hero ? Math.max(this.hero.body.height, this.hero.body.length * 0.7) : 1.4) : 0.8) *
        (a < 1 ? 8.8 : 6) *
        this.zoom,
      d = Math.exp(mix(Math.log(far), Math.log(near), this.fk)),
      c = this.cam;
    c.near = Math.max(0.08, d * 0.12);
    c.far = 420;
    let up = this.pit;
    const at = (p: number, yaw = this.yaw) =>
      c.position.set(
        this.tgt.x + Math.sin(yaw) * Math.cos(p) * d,
        this.tgt.y + Math.sin(p) * d,
        this.tgt.z + Math.cos(yaw) * Math.cos(p) * d,
      );
    if (this.fk > 0.3) {
      const hid = (yaw = this.yaw) => {
        at(up, yaw);
        const P = c.position;
        for (let s = 0.12; s <= 1; s += 0.11) {
          const x = mix(this.tgt.x, P.x, s),
            z = mix(this.tgt.z, P.z, s);
          if (x * x + z * z < 84 && this.hAt(x, z) + 0.05 + 0.1 * s > mix(this.tgt.y, P.y, s)) return true;
        }
        return false;
      };
      if (f && this.seek > 0 && (this.seek -= dt) <= 0) {
        this.seek = 0;
        for (let k = 0; k < 13; k++) {
          const yaw = this.ty + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
          if (!hid(yaw)) {
            this.ty = yaw;
            break;
          }
        }
      }
      for (let k = 0; k < 9 && up < 1.25 && hid(); k++) up += 0.1;
    }
    this.raise += (up - this.pit - this.raise) * k2;
    at(this.pit + this.raise);
    const r = Math.hypot(c.position.x, c.position.z),
      g = r < RAD ? this.hAt(c.position.x, c.position.z) : -3;
    c.position.y = Math.max(c.position.y, Math.max(g, this.U.uSea.value) + 0.16);
    c.lookAt(this.tgt);
    const lift = mix(0.055, 0.14, this.fk);
    c.setViewOffset(this.W, this.H, 0, this.H * lift * (a < 0.8 ? 1 : 0.4), this.W, this.H);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.U.uCut.value.set(this.tgt.x, this.tgt.y, this.tgt.z, f ? this.fk : 0);
    this.post.lens(c, d, this.fk, lift);
    this.stage.aim(this.tgt, f || this.focus ? ss(0.35, 1, this.fk) : 0);
  }
  frame(dt: number, snap = false) {
    this.time += dt;
    this.U.uT.value = this.time;
    if (this.autoTurn && !this.reduced && !this.follow && !this.focus) this.ty += dt * 0.03;
    this.U.uRain.value += ((this.raining ? 1 : 0) - this.U.uRain.value) * Math.min(1, dt);
    this.camera(dt, snap);
    this.step(dt);
    this.post.look(this.night, this.fk);
    this.stage.update(this.time, dt, this.cam, this.U.uRain.value, this.ice);
    if (this.senses.length && this.follow) {
      const p = this.lines.geometry.attributes.position.array as Float32Array,
        c = this.lines.geometry.attributes.color.array as Float32Array,
        me = this.actors.get(this.follow);
      let n = 0;
      if (me)
        for (const s of this.senses.slice(0, 12)) {
          const o = this.actors.get(s.id);
          if (!o) continue;
          p.set([me.x, me.y + me.scale * 0.9, me.z, o.x, o.y + o.scale * 0.6, o.z], n * 6);
          const k = s.how === 'sees' ? [1, 0.85, 0.4] : [0.4, 0.8, 1];
          c.set([...k, ...k], n * 6);
          n++;
        }
      this.lines.geometry.setDrawRange(0, n * 2);
      this.lines.geometry.attributes.position.needsUpdate = this.lines.geometry.attributes.color.needsUpdate = true;
      this.lines.visible = n > 0;
    } else this.lines.visible = false;
    if (this.T.shadow && this.frameNo++ % (this.fk > 0.5 ? 1 : 2) === 0) this.R.shadowMap.needsUpdate = true;
    this.post.render(this.S, this.cam, this.T);
    this.drew++;
  }
  /** keeps the frame rate up by stepping quality down, and never up again in the same session */
  pace(ms: number) {
    if (ms > 250) return;
    this.slow = this.slow * 0.95 + ms * 0.05;
    if (++this.slowN > 100 && this.slow > 30 && this.tier > 0) {
      this.setTier(this.tier - 1);
      this.onTier?.(this.tier);
      this.slowN = 0;
      this.slow = 0;
    }
  }
}
const TINT = new Map<number, number[]>();
/** creature genes -> world size: small and precious, but readable */
export const SCALE = 0.235;
const SHAPE = [
  'size',
  'elong',
  'neck',
  'legs',
  'legLen',
  'tail',
  'jaws',
  'armour',
  'spines',
  'fur',
  'eyes',
  'ears',
  'web',
  'glide',
  'crest',
  'snout',
  'diet',
] as const;
export const shapeKey = (g: Uint8Array) => SHAPE.map(k => g[G[k]] >> 5).join();
export const morphGap = (a: Uint8Array, b: Uint8Array) => {
  let d = 0;
  for (const k of SHAPE) d = Math.max(d, Math.abs(a[G[k]] - b[G[k]]));
  return d;
};
void C;
void NG;
