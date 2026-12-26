// Everything around the island: glass, wood, brass, table, room, spores, rain, and the light. One continuous blend from noon to midnight.
import * as THREE from 'three';
import type { Shared } from './creature.ts';
import { NZ } from './glsl.ts';
import { cl, mix, ss } from './parts.ts';

const C = (k: string) => new THREE.Color(k),
  V3 = THREE.Vector3;
/** three keys, in linear light: noon, the last warm light, midnight */
const KEY = {
  sun: [C('#fff0dc'), C('#ffc9a0'), C('#6f92ff')],
  sky: [C('#cfd8e8'), C('#a7a6d2'), C('#23407c')],
  gr: [C('#4a4038'), C('#453a40'), C('#160a2c')],
  rim: [C('#ff9a50'), C('#ff9c7c'), C('#a04cff')],
  usky: [C('#c9d6e2'), C('#8f6f94'), C('#0a1c48')],
  hor: [C('#ffd9a8'), C('#ffb48a'), C('#0c4560')],
  deep: [C('#0f5f74'), C('#16405c'), C('#02131f')],
  shal: [C('#4fb8ae'), C('#5f8f95'), C('#07485a')],
  tint: [C('#fffaf4'), C('#fbf3f2'), C('#f2f8ff')],
};
export const blend3 = (a: number, b: number, c: number, n: number) => (n < 0.45 ? mix(a, b, ss(0, 0.45, n)) : mix(b, c, ss(0.45, 1, n)));
export function key(k: keyof typeof KEY, n: number, out: THREE.Color) {
  const [a, b, c] = KEY[k];
  return n < 0.45 ? out.copy(a).lerp(b, ss(0, 0.45, n)) : out.copy(b).lerp(c, ss(0.45, 1, n));
}

export class Stage {
  sun = new THREE.DirectionalLight('#fff', 3);
  fill = new THREE.HemisphereLight('#fff', '#333', 1);
  rim = new THREE.DirectionalLight('#88f', 0);
  group = new THREE.Group();
  private envs: (THREE.Texture | undefined)[] = [];
  private pm: THREE.PMREMGenerator;
  private spores: THREE.Points;
  private drops: THREE.LineSegments;
  private pc: CanvasRenderingContext2D;
  private pt: THREE.CanvasTexture;
  private txt = '';
  private px = { value: 1 };
  private uWet = { value: 0 };
  S: THREE.Scene;
  U: Shared & Record<string, { value: any }>;
  R: THREE.WebGLRenderer;
  constructor(S: THREE.Scene, U: Shared & Record<string, { value: any }>, R: THREE.WebGLRenderer) {
    this.S = S;
    this.U = U;
    this.R = R;
    const st = this.group;
    S.add(st);
    let sd = 7;
    const rnd = (a: number, b: number) => {
      sd = (sd * 16807) % 2147483647;
      return a + ((b - a) * sd) / 2147483647;
    };
    const grained = (m: THREE.MeshStandardMaterial, code: string) => {
      m.onBeforeCompile = s => {
        s.uniforms.uM = U.uM;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vq;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvq=position;');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec3 vq;uniform float uM;${NZ}`)
          .replace('#include <color_fragment>', code);
      };
      m.customProgramCacheKey = () => code.slice(0, 40);
      return m;
    };
    const wood = grained(
      new THREE.MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
      'float g=vn(vec3(vq.x*.5,vq.y*9.,vq.z*3.5))*.6+vn(vec3(vq.x*1.1,vq.y*30.,vq.z*17.))*.4;diffuseColor.rgb=mix(vec3(.085,.034,.016),vec3(.30,.135,.058),g)*(1.-.5*smoothstep(.55,1.,uM));',
    );
    const pr = [
      [0, -2.55],
      [9.75, -2.55],
      [10, -2.62],
      [10.05, -2.85],
      [9.9, -2.98],
      [10.25, -3.1],
      [10.5, -3.35],
      [10.5, -3.7],
      [10.2, -3.8],
      [0, -3.8],
    ]
      .map(q => new THREE.Vector2(q[0], q[1]))
      .reverse();
    const base = new THREE.Mesh(new THREE.LatheGeometry(pr, 100), wood);
    base.receiveShadow = base.castShadow = true;
    const brassM = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.25 }),
      brass = new THREE.Mesh(new THREE.TorusGeometry(9.86, 0.09, 10, 140), brassM);
    brass.rotation.x = Math.PI / 2;
    brass.position.y = -2.5;
    st.add(base, brass);
    // knob on top of the glass
    const knob = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          [0, 0.72],
          [0.2, 0.68],
          [0.3, 0.5],
          [0.22, 0.3],
          [0.1, 0.2],
          [0.14, 0.08],
          [0.5, 0.02],
          [0.52, -0.03],
          [0, -0.04],
        ]
          .map(q => new THREE.Vector2(q[0], q[1]))
          .reverse(),
        28,
      ),
      brassM,
    );
    knob.position.y = 9.9;
    st.add(knob);
    const table = new THREE.Mesh(
      new THREE.CircleGeometry(120, 60),
      grained(
        new THREE.MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 0.6 }),
        'float pl=floor(vq.y/5.);float g=vn(vec3(vq.x*.12+pl*9.,vq.y*2.2,pl))*.6+vn(vec3(vq.x*.4,vq.y*9.,2.))*.4;diffuseColor.rgb=mix(vec3(.030,.017,.011),vec3(.105,.060,.036),g)*(.75+.5*h1(vec3(pl,3.,1.)));diffuseColor.rgb*=smoothstep(.0,.03,abs(fract(vq.y/5.)-.0));diffuseColor.rgb*=(1.-.80*smoothstep(.55,1.,uM))*mix(1.,smoothstep(60.,9.,length(vq.xy)),.75);',
      ),
    );
    table.rotation.x = -Math.PI / 2;
    table.position.y = -3.8;
    table.receiveShadow = true;
    st.add(table);
    const cv = document.createElement('canvas');
    cv.width = 640;
    cv.height = 120;
    this.pc = cv.getContext('2d')!;
    this.pt = new THREE.CanvasTexture(cv);
    this.pt.colorSpace = THREE.SRGBColorSpace;
    this.pt.anisotropy = 8;
    const pl = new THREE.Mesh(
      new THREE.CylinderGeometry(10.56, 10.56, 0.42, 30, 1, true, -0.21, 0.42),
      new THREE.MeshStandardMaterial({ map: this.pt, metalness: 0.55, roughness: 0.35 }),
    );
    pl.position.y = -3.5;
    st.add(pl);
    this.plaque = this.plaque.bind(this);
    this.plaqueMesh = pl;
    this.plaque('Terrarium');
    const dome = new THREE.Mesh(
      new THREE.LatheGeometry(
        new THREE.SplineCurve(
          [
            [9.86, -2.5],
            [9.86, 0],
            [9.86, 2.2],
            [9.6, 4.2],
            [8.8, 6.1],
            [7.3, 7.8],
            [5.2, 9],
            [2.7, 9.7],
            [0, 9.9],
          ].map(q => new THREE.Vector2(q[0], q[1])),
        ).getPoints(44),
        96,
      ),
      new THREE.ShaderMaterial({
        uniforms: { ...U, uWet: this.uWet },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader:
          'varying vec3 n,w;void main(){n=normalize(mat3(modelMatrix)*normal);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
        fragmentShader: `varying vec3 n,w;uniform float uM,uWet;uniform vec3 uSunC;${NZ}void main(){vec3 V=normalize(cameraPosition-w),N=normalize(n);float ndv=dot(N,V);float f=pow(1.-abs(ndv),3.2);vec3 Rr=reflect(-V,ndv<0.?-N:N);vec3 q=normalize(vec3(-.55,.62,.56));vec3 a=normalize(cross(q,vec3(0,1,0))),b=cross(a,q);vec2 p=vec2(dot(Rr,a),dot(Rr,b))/max(dot(Rr,q),.01);float win=0.;if(dot(Rr,q)>0.){vec2 z=abs(p);win=smoothstep(.36,.33,z.x)*smoothstep(.5,.47,z.y)*smoothstep(.012,.025,z.x)*smoothstep(.012,.025,abs(z.y-.06));}float fr=ndv>0.?1.:.45;
vec3 day=vec3(1.,.93,.82)*f*.20+vec3(1.,.95,.86)*win*.17,dusk=vec3(1.,.62,.40)*f*.18+vec3(1.,.55,.28)*win*.20,night=vec3(.20,.42,.80)*f*.075+vec3(.35,.5,.9)*win*.018;vec3 c=uM<.45?mix(day,dusk,smoothstep(0.,.45,uM)):mix(dusk,night,smoothstep(.45,1.,uM));
float an=atan(w.z,w.x);float mist=uWet*smoothstep(.45,.8,fb(vec3(an*5.,w.y*.8,2.)))*smoothstep(8.5,2.,w.y);float dr=smoothstep(.80,.86,vn(vec3(an*70.,w.y*7.,3.)))*uWet;c+=(mist*.035+dr*.05)*(uSunC+.05);
gl_FragColor=vec4(c*fr,1.);}`,
      }),
    );
    dome.renderOrder = 9;
    st.add(dome);
    // the room: lamps far out of focus, a window that changes with the hour
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(300, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: U,
        vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec3 d;uniform float uM,uT;${NZ}
void main(){vec3 v=normalize(d);float y=v.y;float dk=smoothstep(.1,.5,uM),nt=smoothstep(.5,1.,uM);vec3 c=mix(vec3(.10,.050,.028),vec3(.022,.014,.014),smoothstep(-.1,.7,y));c=mix(c,vec3(.085,.030,.026)*(1.-.6*smoothstep(-.1,.7,y)),dk);c=mix(c,mix(vec3(.0022,.0050,.011),vec3(.0012,.0016,.006),smoothstep(-.2,.6,y)),nt);
vec2 p=vec2(atan(v.x,-v.z),y);for(int i=0;i<26;i++){float f=float(i);vec2 q=vec2(h1(vec3(f,1.,2.))*6.283-3.1416,h1(vec3(f,5.,3.))*.62-.18);float r=.035+.05*h1(vec3(f,9.,1.));float e=length((p-q)*vec2(cos(y),1.));float bl=step(.8,h1(vec3(f,4.,4.)));vec3 k=mix(vec3(1.,.55,.2),vec3(1.,.82,.55),h1(vec3(f,2.,7.)));k=mix(k,vec3(.45,.65,1.),bl);float on=mix(1.,mix(.035,.10,bl),nt)*(1.+.7*dk*(1.-nt));c+=k*smoothstep(r,r*.86,e)*(.10+.22*h1(vec3(f,7.,7.)))*(.8+.35*smoothstep(r*.6,r,e))*on;}
float n=fb(v*3.);c+=nt*(vec3(.001,.007,.013)*n*n);gl_FragColor=vec4(c,1.);}`,
      }),
    );
    S.add(sky);
    {
      const n = 420,
        p: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.28),
          r = Math.sqrt(rnd(0, 1)) * 9.4;
        p.push(Math.cos(a) * r, rnd(-0.5, 7), Math.sin(a) * r);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      this.spores = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...U, px: this.px },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader:
            'uniform float uT,px;varying float a;void main(){vec3 p=position;p.y=mod(p.y+uT*.12*(.5+fract(p.x*9.)),7.5)-.4;p.x+=sin(uT*.3+p.z*2.)*.4;p.z+=cos(uT*.25+p.x*2.)*.4;a=fract(p.z*31.);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(px*(.045+.07*a)/-v.z,14.);}',
          fragmentShader:
            'uniform float uGl;uniform vec3 uSunC;varying float a;void main(){float d=length(gl_PointCoord-.5);float s=smoothstep(.5,.05,d);vec3 c=mix(vec3(.2,.9,1.),vec3(1.,.45,.85),step(.7,a))*.62*uGl+uSunC*.09;gl_FragColor=vec4(c*s,1.);}',
        }),
      );
      this.spores.frustumCulled = false;
      this.spores.renderOrder = 8;
      S.add(this.spores);
    }
    {
      const n = 700,
        p: number[] = [],
        e: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.28),
          r = Math.sqrt(rnd(0, 1)) * 9,
          x = Math.cos(a) * r,
          z = Math.sin(a) * r,
          y = rnd(0, 8),
          s = rnd(0, 1);
        p.push(x, y, z, x, y, z);
        e.push(0, s, 1, s);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('e', new THREE.Float32BufferAttribute(e, 2));
      this.drops = new THREE.LineSegments(
        g,
        new THREE.ShaderMaterial({
          uniforms: U,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader:
            'attribute vec2 e;uniform float uT,uIce;varying float a;void main(){vec3 p=position;float ic=smoothstep(.4,.7,uIce);p.y=mod(p.y-uT*mix(9.+3.*e.y,.8+.5*e.y,ic),8.)-.2+e.x*mix(.34,.05,ic);p.x+=ic*sin(uT*.8+e.y*30.)*.25;a=1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
          fragmentShader:
            'uniform float uRain,uIce;uniform vec3 uSunC,uSky;varying float a;void main(){gl_FragColor=vec4((uSky*.35+uSunC*.16+.012)*uRain*mix(.55,1.6,smoothstep(.4,.7,uIce)),1.);}',
        }),
      );
      this.drops.frustumCulled = false;
      this.drops.renderOrder = 8;
      this.drops.visible = false;
      S.add(this.drops);
    }
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 5, far: 70 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 5;
    S.add(this.sun, this.sun.target, this.fill, this.rim);
    this.pm = new THREE.PMREMGenerator(R);
  }
  plaqueMesh: THREE.Mesh;
  plaque(text: string) {
    if (text === this.txt) return;
    this.txt = text;
    const g = this.pc;
    g.fillStyle = '#c8973c';
    g.fillRect(0, 0, 640, 120);
    g.strokeStyle = '#5a3a12';
    g.lineWidth = 4;
    g.strokeRect(12, 12, 616, 96);
    g.fillStyle = '#3a240a';
    g.font = '46px "IM Fell Double Pica","Old Standard TT",Georgia,serif';
    g.textAlign = 'center';
    g.fillText(text, 320, 75, 590);
    this.pt.needsUpdate = true;
  }
  /** reflections of the room for this hour; baked in a few steps and kept */
  private env(n: number) {
    const i = Math.round(n * 5);
    const have = this.envs[i];
    if (have) return have;
    const s = new THREE.Scene(),
      u = i / 5,
      c = new THREE.Color(),
      box = (k: THREE.Color, m: number, w: number, h: number, d: number, x: number, y: number, z: number) => {
        const b = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          new THREE.MeshBasicMaterial({ color: k.clone().multiplyScalar(m), side: THREE.DoubleSide }),
        );
        b.position.set(x, y, z);
        s.add(b);
      },
      day = 1 - ss(0.35, 0.9, u),
      nt = ss(0.4, 1, u);
    box(c.set('#4a3c34').lerp(C('#0b1d3c'), nt), 0.8, 30, 30, 30, 0, 8, 0);
    box(c.set('#fff0d8').lerp(C('#ff9048'), ss(0.1, 0.5, u)), 14 * day + 0.01, 7, 9, 0.2, -9, 11, 10);
    box(c.set('#ffb066'), 7 * day + 0.05, 5, 5, 0.2, 12, 6, -8);
    box(c.set('#8fb4ff'), 3 * day, 9, 3, 0.2, 4, 13, 6);
    box(c.set('#2a6cff'), 2 * nt, 12, 5, 0.2, 0, 12, -12);
    box(c.set('#b03cff'), 1.4 * nt, 0.2, 8, 8, 13, 5, 0);
    return (this.envs[i] = this.pm.fromScene(s, 0.03).texture);
  }
  light(n: number, ash: number) {
    const { sun, fill, rim, U } = this,
      dim = 1 - 0.5 * cl(ash),
      lo = ss(0, 0.55, n),
      up = ss(0.62, 1, n);
    key('sun', n, sun.color);
    if (n < 0.6) {
      sun.position.set(mix(-13, -19, lo), mix(19, 5.5, lo), mix(13, 9, lo));
      sun.intensity = 4.4 * (1 - 0.35 * lo) * (1 - ss(0.44, 0.6, n)) * dim;
    } else {
      sun.position.set(-10, mix(9, 16, up), -12);
      sun.intensity = 1.3 * up * dim;
      sun.color.copy(KEY.sun[2]);
    }
    U.uSunD.value.copy(sun.position).normalize();
    sun.position.multiplyScalar(1.5);
    this.sunAt.copy(sun.position);
    this.aimed = -1;
    U.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity * 0.28);
    key('sky', n, fill.color);
    key('gr', n, fill.groundColor);
    fill.intensity = blend3(0.75, 0.72, 0.5, n) * dim;
    key('rim', n, rim.color);
    rim.intensity = blend3(1.5, 1.6, 0.35, n);
    rim.position.set(14, 6, mix(-14, 6, ss(0.5, 1, n)));
    this.S.environment = this.env(n);
    this.S.environmentIntensity = blend3(0.9, 0.7, 0.45, n) * dim;
    U.uGl.value = 1.6 * ss(0.34, 0.95, n);
    U.uM.value = n;
    key('usky', n, U.uSky.value);
    key('hor', n, U.uHor.value);
    key('deep', n, U.uDeep.value);
    key('shal', n, U.uShal.value);
  }
  private sunAt = new THREE.Vector3();
  private aimed = -1;
  /** Close to an animal the shadow map covers only its surroundings, so that small shadows stay crisp. */
  aim(at: THREE.Vector3, close: number) {
    if (!close && this.aimed === 0) return;
    this.aimed = close;
    const half = 11 * Math.pow(0.17, close),
      s = this.sun.shadow,
      c = s.camera;
    this.sun.target.position.copy(at).multiplyScalar(close);
    this.sun.target.updateMatrixWorld();
    this.sun.position.copy(this.sunAt).add(this.sun.target.position);
    s.bias = (-0.0006 * half) / 11;
    s.normalBias = (0.03 * half) / 11;
    Object.assign(c, { left: -half, right: half, top: half, bottom: -half });
    c.updateProjectionMatrix();
  }
  shadow(size: number) {
    this.sun.castShadow = size > 0;
    if (size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }
  update(time: number, dt: number, cam: THREE.PerspectiveCamera, rain: number, ice: number) {
    void time;
    void ice;
    this.px.value = this.R.domElement.height / Math.tan((cam.fov * Math.PI) / 360) / 2;
    this.drops.visible = rain > 0.02;
    this.uWet.value += (rain - this.uWet.value) * Math.min(1, dt * (rain > this.uWet.value ? 0.15 : 0.03));
    this.group.children[1].visible = true;
  }
}
void V3;
