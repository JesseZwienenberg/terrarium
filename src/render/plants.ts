// Plants. Every plant reads the living land texture in its vertex shader, so it swells and withers with the real vegetation of its cell.
import * as THREE from 'three';
import type { Shared } from './creature.ts';
import { NZ } from './glsl.ts';
import { blob, cl, fb, hsh, lerpC, Part, ss, T, tube, vn } from './parts.ts';

export const K = 9.2 / 30,
  RAD = 9.2;
/** world position -> land texture coordinates */
export const LUV = `vec2 luv(vec2 p){return (p/${K.toFixed(6)}+32.)/64.;}`;
export function plantMaterial(
  U: Shared,
  o: { r?: number; w?: number; ds?: boolean; mode: string; cc?: number },
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.r ?? 0.85, side: o.ds ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute vec3 aG;attribute vec4 iS;varying vec3 vG,vWp,vOp;varying vec4 vLa,vLb;uniform float uT;uniform vec4 uCut;uniform sampler2D tA,tB;${LUV}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vG=aG;vOp=position;vec4 wp0=instanceMatrix*vec4(0.,0.,0.,1.);vec2 lu=luv(wp0.xz);vec4 la=texture2D(tA,lu),lb=texture2D(tB,lu);vLa=la;vLb=lb;float gs=1.;${o.mode}
gs=mix(gs*step(.02,gs),1.,0.);transformed*=vec3(mix(.55,1.,gs),gs,mix(.55,1.,gs))*step(.03,gs);
float w0=position.y*position.y*.03*${(o.w ?? 1).toFixed(2)};transformed.x+=sin(uT*1.4+wp0.x*1.3+wp0.z*.7+position.y)*w0;transformed.z+=cos(uT*1.1+wp0.z*1.7)*w0*.7;
if(uCut.w>.01){vec3 cc=wp0.xyz+vec3(0.,.25,0.);vec3 a=uCut.xyz-cameraPosition;float L=length(a);a/=L;vec3 b=cc-cameraPosition;float t=dot(b,a),qq=length(b-a*t);float k=smoothstep(.30*L,.17*L,qq*mix(.8,1.7,clamp(t/L,0.,1.)))*(1.-smoothstep(.93*L,1.02*L,t))*uCut.w;transformed*=1.-clamp(k*1.3,0.,.94);}`,
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvec4 wq=instanceMatrix*vec4(transformed,1.);vWp=(modelMatrix*wq).xyz;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vG,vWp,vOp;varying vec4 vLa,vLb;uniform float uT,uGl;uniform float uSeason;${NZ}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb*=.90+.2*vn(vOp*26.);float dryv=smoothstep(.42,.16,vLa.z);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.4,.5,.1)))*vec3(1.35,1.05,.55),dryv*.75);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.90,.95),vLb.z*smoothstep(-.1,.7,normalize(vNormal).y+vOp.y*.2)*.85);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.18,.17),vLb.w*.7);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vG*uGl*smoothstep(.40,.62,vn(vOp*19.)*.7+vn(vOp*41.)*.3+.10*step(1.2,fwidth(vOp.y)*60.))*1.25*(.75+.35*sin(uT*1.6+vWp.x*2.+vWp.z*1.3));`,
      );
  };
  m.customProgramCacheKey = () => 'plant' + o.mode + (o.w ?? 1) + (o.ds ? 1 : 0);
  return m;
}
const TREE = 'gs=smoothstep(iS.x,iS.x+.28,la.y);',
  GRASS = 'gs=smoothstep(iS.x*.8,iS.x*.8+.5,la.x)*(1.-smoothstep(.02,.05,la.w))*(1.-.7*lb.x);',
  REED = 'gs=smoothstep(.55,.8,la.z)*smoothstep(.05+iS.x*.4,.4+iS.x*.4,la.x);',
  LILY = 'gs=smoothstep(.02,.06,la.w)*(1.-smoothstep(.5,.62,la.w))*smoothstep(iS.x*.5,iS.x*.5+.3,la.x);',
  FLOWER = 'gs=smoothstep(.3+iS.x*.3,.6+iS.x*.3,la.x)*(1.-smoothstep(.02,.05,la.w))*smoothstep(.3,.45,la.z);',
  STONE = 'gs=1.-smoothstep(.3,.5,la.w)*.0;';

export interface Kind {
  name: string;
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
  count: number;
  sep: number;
  size: [number, number];
  cast: boolean;
  fits: (s: Site) => boolean;
}
export interface Site {
  x: number;
  z: number;
  h: number;
  t: number;
  moist: number;
  slope: number;
  n: number;
}
export function kinds(U: Shared, density: number): Kind[] {
  const out: Kind[] = [];
  const add = (
    name: string,
    p: Part,
    mode: string,
    count: number,
    sep: number,
    size: [number, number],
    fits: (s: Site) => boolean,
    o: { r?: number; w?: number; ds?: boolean; cast?: boolean } = {},
  ) =>
    out.push({
      name,
      geo: p.geo(),
      mat: plantMaterial(U, { ...o, mode }),
      count: Math.round(count * density),
      sep,
      size,
      cast: o.cast !== false,
      fits,
    });
  {
    const p = new Part();
    p.add(
      tube(
        [
          [0, 0, 0, 0.13],
          [0.04, 0.4, 0.02, 0.08],
          [-0.03, 0.9, 0, 0.06],
          [0.02, 1.3, 0, 0.03],
        ],
        5,
        5,
      ),
      null,
      '#6b4a33',
    );
    let i = 0;
    for (const [x, y, z, r] of [
      [0, 1.35, 0, 0.52],
      [0.38, 1.15, 0.1, 0.36],
      [-0.36, 1.2, 0.16, 0.38],
      [0.02, 1.12, -0.36, 0.36],
      [0.1, 1.7, 0.05, 0.34],
    ])
      p.add(blob(r, i++ * 7.3, 2), T(x, y, z), '#4f8a35', {
        glow: '#3bffb0',
        f: (k, v, n) => {
          lerpC(k, '#a8c94f', ss(0, 0.95, n.y) * 0.75);
          lerpC(k, '#24542f', ss(0, -0.8, n.y));
          return hsh(v.x * 31, v.y * 47 + v.z * 13) > 0.95 ? 0.8 : 0;
        },
      });
    add('round', p, TREE, 150, 0.42, [0.42, 0.74], s => s.t > 0.33 && s.t < 0.68 && s.moist < 0.74 && s.h < 1.6 && s.n > 0.4);
  }
  {
    const prof = [
        [0, 0.52],
        [0.18, 0.5],
        [0.42, 0.4],
        [0.62, 0.22],
        [0.72, 0.04],
        [0.69, -0.02],
        [0.45, 0.05],
        [0.1, 0.12],
      ]
        .map(q => new THREE.Vector2(q[0], q[1]))
        .reverse(),
      cap = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(11), 14),
      p = new Part();
    p.add(
      tube(
        [
          [0, 0, 0, 0.15],
          [0.05, 0.5, 0, 0.09],
          [0, 1.15, 0, 0.075],
          [0, 1.4, 0, 0.1],
        ],
        6,
        6,
      ),
      null,
      '#efe0c4',
      { f: (k, v) => lerpC(k, '#c7a67c', ss(0.5, 0, v.y)) && undefined },
    );
    p.add(cap, T(0, 1.3, 0, 0.06), '#c8432f', {
      glow: '#ff5fc0',
      f: (k, v, n) => {
        if (n.y < -0.05) {
          k.set('#f4dfc0');
          return 0.9;
        }
        const a = Math.atan2(v.z, v.x),
          r = Math.hypot(v.x, v.z),
          s = vn(a * 2.6 + 20, r * 7.5) > 0.6 ? 1 : 0;
        if (s) k.set('#fff3dc');
        else lerpC(k, '#7d1f2b', ss(0.4, 0.75, r) * 0.7);
        return s;
      },
    });
    p.add(cap, T(0.36, 0.52, 0.18, 0.1, 0, -0.15, 0.42), '#dd6a3c', {
      glow: '#ff5fc0',
      f: (k, _v, n) => {
        if (n.y < -0.05) {
          k.set('#f4dfc0');
          return 0.9;
        }
        return 0.15;
      },
    }).add(
      tube(
        [
          [0.3, 0, 0.16, 0.05],
          [0.37, 0.3, 0.18, 0.035],
          [0.36, 0.56, 0.18, 0.04],
        ],
        4,
        5,
      ),
      null,
      '#efe0c4',
    );
    add('mushroom', p, TREE, 70, 0.5, [0.32, 0.62], s => s.moist > 0.55 && s.t > 0.3 && s.h < 1.1 && s.n < 0.62, { r: 0.42, w: 0.4 });
  }
  {
    const p = new Part();
    p.add(
      tube(
        [
          [0, 0, 0, 0.1],
          [0.1, 0.5, 0, 0.07],
          [0.12, 1, 0.02, 0.055],
          [0.06, 1.5, 0.02, 0.05],
        ],
        8,
        5,
      ),
      null,
      '#8b6a45',
      {
        f: (k, v) => {
          if (Math.sin(v.y * 44) > 0.2) lerpC(k, '#5d442c', 0.7);
        },
      },
    );
    let sd = 3;
    const rnd = (a: number, b: number) => {
      sd = (sd * 16807) % 2147483647;
      return a + ((b - a) * sd) / 2147483647;
    };
    const fr = (L: number, dr: number, w: number) => {
      const pos: number[] = [],
        ix: number[] = [],
        n = 8;
      let v = 0;
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          x = Math.sin(t * 1.5) * L,
          y = 0.3 * Math.sin(t * 2.4) * L - t * t * dr,
          wd = w * Math.sin(Math.min(1, t * 1.15 + 0.06) * 3) * (i % 2 ? 1 : 0.55);
        pos.push(x, y - 0.04 * (i % 2), -wd, x, y + 0.03, 0, x, y - 0.04 * (i % 2), wd);
        if (i) ix.push(v - 3, v - 2, v, v - 2, v + 1, v, v - 2, v - 1, v + 1, v - 1, v + 2, v + 1);
        v += 3;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(ix);
      g.computeVertexNormals();
      return g;
    };
    for (let i = 0; i < 9; i++)
      p.add(
        fr(rnd(0.8, 1.05), rnd(0.3, 0.75), 0.17),
        T(0.06, 1.48, 0.02, 0, i * 0.698 + rnd(0, 0.2), rnd(-0.05, 0.3)),
        i % 2 ? '#5fae5a' : '#3f9068',
        {
          glow: '#7dffcf',
          f: (k, v) => {
            const r = Math.hypot(v.x, v.z);
            lerpC(k, '#d6d65e', ss(0.5, 1, r) * 0.6);
            return ss(0.75, 0.95, r) * 0.8;
          },
        },
      );
    add('palm', p, TREE, 80, 0.5, [0.42, 0.68], s => s.t > 0.55 && s.h < 0.9, { r: 0.6, ds: true });
  }
  {
    const p = new Part();
    p.add(new THREE.CylinderGeometry(0.045, 0.08, 0.5, 5), T(0, 0.22, 0), '#5a3d2b');
    for (let i = 0; i < 5; i++) {
      const g = new THREE.ConeGeometry(0.5 - i * 0.082, 0.5, 11, 2),
        P = g.attributes.position;
      for (let k = 0; k < P.count; k++) {
        const a = Math.atan2(P.getZ(k), P.getX(k)),
          q = 1 + 0.2 * Math.sin(a * 5 + i * 2) * (P.getY(k) < 0 ? 1 : 0.4);
        P.setX(k, P.getX(k) * q);
        P.setZ(k, P.getZ(k) * q);
      }
      g.computeVertexNormals();
      p.add(g, T(0, 0.5 + i * 0.27, 0, 0, i), '#2f5f4a', {
        glow: '#59a8ff',
        f: (k, v, n) => {
          lerpC(k, '#77996a', ss(0.2, 0.75, n.y) * 0.5);
          return hsh(v.x * 40, v.z * 40) > 0.95 ? 0.8 : 0;
        },
      });
    }
    add('fir', p, TREE, 190, 0.34, [0.34, 0.62], s => (s.t < 0.42 || s.h > 1.0) && s.h < 3, { w: 0.6 });
  }
  {
    const p = new Part();
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3 + 0.3,
        r = 0.13 + 0.05 * (i % 2);
      p.add(
        tube(
          [
            [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05, 0.02],
            [Math.cos(a) * r * 0.7, 0.24, Math.sin(a) * r * 0.7, 0.07],
            [Math.cos(a) * r, 0.52 + 0.1 * (i % 3), Math.sin(a) * r, 0.055],
            [Math.cos(a) * r, 0.68 + 0.1 * (i % 3), Math.sin(a) * r, 0.008],
          ],
          5,
          5,
        ),
        null,
        '#6f9a6a',
        {
          glow: '#ffa63d',
          f: (k, v) => {
            lerpC(k, '#b7c98a', ss(0.3, 0.7, v.y));
            lerpC(k, '#c96f5a', ss(0.6, 0.78, v.y));
            return ss(0.55, 0.75, v.y);
          },
        },
      );
    }
    add(
      'succulent',
      p,
      'gs=smoothstep(.62,.38,la.z)*smoothstep(iS.x*.6,iS.x*.6+.3,lb.y+.35)*(1.-smoothstep(.02,.05,la.w));',
      90,
      0.3,
      [0.3, 0.6],
      s => s.moist < 0.5 && s.t > 0.35 && s.h < 1.5,
      { r: 0.5, w: 0.2 },
    );
  }
  {
    const p = new Part(),
      bl = (n: number, h: number, w: number, sp: number, c: string, tip: string, glow?: string) => {
        for (let i = 0; i < n; i++) {
          const a = i * 2.4,
            r = sp * Math.sqrt((i + 0.4) / n),
            x = Math.cos(a) * r,
            z = Math.sin(a) * r,
            H = h * (0.65 + 0.5 * hsh(i, 3)),
            lx = Math.cos(a) * H * 0.35,
            lz = Math.sin(a) * H * 0.35,
            px = -Math.sin(a) * w,
            pz = Math.cos(a) * w,
            g = new THREE.BufferGeometry();
          g.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(
              [
                x - px,
                0,
                z - pz,
                x + px,
                0,
                z + pz,
                x + lx * 0.4 + px * 0.7,
                H * 0.6,
                z + lz * 0.4 + pz * 0.7,
                x + lx * 0.4 - px * 0.7,
                H * 0.6,
                z + lz * 0.4 - pz * 0.7,
                x + lx,
                H,
                z + lz,
              ],
              3,
            ),
          );
          g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
          g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
          p.add(g, null, c, {
            glow,
            f: (k, v) => {
              lerpC(k, tip, cl(v.y / h));
              return glow ? ss(0.7, 1, v.y / h) * 0.6 : 0;
            },
          });
        }
      };
    bl(11, 0.2, 0.016, 0.11, '#4f7d2e', '#a9c65a');
    add('grass', p, GRASS, 2400, 0.09, [0.6, 1.15], s => s.h < 2.2, { ds: true, cast: false, w: 6 });
  }
  {
    const p = new Part();
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        r = 0.03 + 0.028 * i,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        h = 0.42 + 0.3 * hsh(i, 9);
      p.add(new THREE.CylinderGeometry(0.006, 0.011, h, 3), T(x, h / 2, z), '#7d9a4a');
      if (i % 2 === 0) p.add(new THREE.CapsuleGeometry(0.022, 0.09, 2, 5), T(x, h, z), '#6e4a2a', { glow: '#33e0ff' });
    }
    add('reed', p, REED, 420, 0.14, [0.6, 1.0], s => s.h < 0.8, { ds: true, cast: false, w: 2.5 });
  }
  {
    const p = new Part();
    p.add(new THREE.CircleGeometry(0.16, 9, 0.35, 5.6), T(0, 0.012, 0, -Math.PI / 2), '#5d9a4c', {
      glow: '#1fd6c9',
      f: (k, v) => {
        lerpC(k, '#8dbb58', ss(0.05, 0.15, Math.hypot(v.x, v.z)));
        return 0.35;
      },
    });
    p.add(new THREE.CircleGeometry(0.1, 8, 0.2, 5.6), T(0.22, 0.01, 0.1, -Math.PI / 2, 0, 1), '#6aa552', {
      glow: '#1fd6c9',
      f: () => 0.35,
    });
    p.add(new THREE.SphereGeometry(0.045, 6, 4), T(0.02, 0.04, 0.02), '#f3c9d8', { glow: '#ff7fd0' });
    add('lily', p, LILY, 260, 0.26, [0.6, 1.1], () => true, { ds: true, cast: false, w: 0 });
  }
  {
    const p = new Part(),
      cols = ['#f2c14e', '#e8757c', '#f4efe2', '#9d8df0'];
    for (let i = 0; i < 5; i++) {
      const a = i * 1.9,
        r = 0.05 + 0.02 * i,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        h = 0.12 + 0.05 * hsh(i, 5);
      p.add(new THREE.CylinderGeometry(0.004, 0.006, h, 3), T(x, h / 2, z), '#5f8a3a');
      p.add(new THREE.ConeGeometry(0.03, 0.022, 6), T(x, h, z, Math.PI, 0, 0), cols[i % 4], { glow: '#ffb0f0' });
    }
    add('flower', p, FLOWER, 300, 0.2, [0.7, 1.2], s => s.t > 0.3 && s.h < 1.3 && s.n > 0.45, { ds: true, cast: false, w: 4 });
  }
  {
    const p = new Part();
    p.add(blob(0.16, 3, 1), T(0, 0.05, 0), '#8c8378', { f: (k, _v, n) => lerpC(k, '#b9b1a2', ss(0, 1, n.y) * 0.6) && undefined }).add(
      blob(0.09, 8, 1),
      T(0.18, 0.03, 0.06),
      '#7b736b',
    );
    add('stone', p, STONE, 90, 0.3, [0.4, 1.3], s => s.h > 0.05 && (s.slope > 0.25 || s.n > 0.6), { w: 0 });
  }
  void fb;
  return out;
}
