// Post passes ported from the style prototype: ambient occlusion, bloom, haze, depth of field, ACES. Values blend with the hour.
import * as THREE from 'three';
import type { Shared } from './creature.ts';
import { NZ } from './glsl.ts';
import { mix } from './parts.ts';
import { blend3, key } from './stage.ts';
import type { Tier } from './view.ts';

const HF = THREE.HalfFloatType,
  VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const DEP =
  'uniform sampler2D dp;uniform vec2 nf,tf;uniform float sh;float ld(vec2 q){float z=texture2D(dp,q).r*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));}vec3 vp(vec2 q){float d=ld(q);return vec3((q*2.-1.+vec2(0.,sh))*tf*d,-d);}';
export class Post {
  R: THREE.WebGLRenderer;
  P: Record<string, { value: any }>;
  main: THREE.WebGLRenderTarget;
  rA: THREE.WebGLRenderTarget;
  rB: THREE.WebGLRenderTarget;
  b1: THREE.WebGLRenderTarget;
  b2: THREE.WebGLRenderTarget;
  rC: THREE.WebGLRenderTarget;
  private fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private fS = new THREE.Scene();
  private fC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private aoM: THREE.ShaderMaterial;
  private aoB: THREE.ShaderMaterial;
  private blM: THREE.ShaderMaterial;
  private mixM: THREE.ShaderMaterial;
  private outM: THREE.ShaderMaterial;
  private th = 1;
  private ap = 1;
  private samples = -1;
  private dof = -1;
  constructor(R: THREE.WebGLRenderer, U: Shared & Record<string, { value: any }>) {
    this.R = R;
    const mk = () => new THREE.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false });
    this.main = this.target(0);
    this.rA = mk();
    this.rB = mk();
    this.b1 = mk();
    this.b2 = mk();
    this.rC = mk();
    this.fs.frustumCulled = false;
    this.fS.add(this.fs);
    const P = (this.P = {
      t: { value: this.main.texture },
      dp: { value: this.main.depthTexture },
      ao: { value: this.rB.texture },
      bl: { value: this.b1.texture },
      rs: { value: new THREE.Vector2() },
      nf: { value: new THREE.Vector2(0.5, 400) },
      tf: { value: new THREE.Vector2() },
      sh: { value: 0 },
      foc: { value: 30 },
      ap: { value: 1 },
      bk: { value: 0.4 },
      ex: { value: 1 },
      tint: { value: new THREE.Color() },
      vig: { value: 0.4 },
      sat: { value: 1 },
      useAo: { value: 1 },
      fade: { value: 1 },
      ...U,
    });
    const M = (uniforms: any, fragmentShader: string) =>
      new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false });
    this.aoM = M(
      P,
      `varying vec2 u;uniform vec2 rs;${DEP}${NZ}void main(){vec3 p=vp(u);if(-p.z>150.){gl_FragColor=vec4(1.);return;}vec2 e=1.6/rs;vec3 r=vp(u+vec2(e.x,0.))-p,l=p-vp(u-vec2(e.x,0.)),t=vp(u+vec2(0.,e.y))-p,b=p-vp(u-vec2(0.,e.y));vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));float a0=h1(vec3(gl_FragCoord.xy,1.))*6.283,o=0.;for(int i=0;i<12;i++){float f=(float(i)+.5)/12.;float a=a0+f*24.;float R=.75*f;vec2 q=u+vec2(cos(a),sin(a))*R/(tf*-p.z)*.5;vec3 v=vp(q)-p;float d2=dot(v,v);o+=max(0.,dot(v,N)-.02*-p.z*.05)/(d2+.03)*smoothstep(1.,.2,sqrt(d2)/.95);}gl_FragColor=vec4(clamp(1.-o*.198,0.,1.));}`,
    );
    this.aoB = M(
      { ...P, s: { value: this.rA.texture } },
      `varying vec2 u;uniform sampler2D s;uniform vec2 rs;${DEP}void main(){float d=ld(u),a=0.,w=0.;for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 q=u+vec2(float(x),float(y))*2./rs;float k=exp(-abs(ld(q)-d)*3.);a+=texture2D(s,q).r*k;w+=k;}gl_FragColor=vec4(a/w);}`,
    );
    this.blM = M(
      { t: { value: null }, d: { value: new THREE.Vector2() }, th: { value: 0 } },
      'varying vec2 u;uniform sampler2D t;uniform vec2 d;uniform float th;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-6;i<=6;i++){float f=float(i),g=exp(-f*f/16.);vec3 c=min(texture2D(t,u+d*f).rgb,vec3(6.));if(th>0.)c*=smoothstep(th,th*2.,max(c.r,max(c.g,c.b)));s+=c*g;w+=g;}gl_FragColor=vec4(s/w,1.);}',
    );
    this.mixM = M(
      P,
      `varying vec2 u;uniform sampler2D t,ao,bl;uniform float bk,useAo;${DEP}void main(){vec3 c=texture2D(t,u).rgb;if(useAo>.5){float d=ld(u),a=texture2D(ao,u).r;a=mix(1.,a,smoothstep(200.,120.,d));c*=mix(vec3(.30,.26,.34),vec3(1.),a);}c+=texture2D(bl,u).rgb*bk;gl_FragColor=vec4(c,1.);}`,
    );
    this.outM = this.out(26);
  }
  private out(n: number) {
    return new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { ...this.P, m: { value: this.rC.texture } },
      vertexShader: VS,
      fragmentShader: `varying vec2 u;uniform sampler2D m;uniform vec2 rs;uniform float foc,ap,ex,uT,vig,sat,fade;uniform vec3 tint;${DEP}${NZ}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}vec3 srgb(vec3 c){return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055,c*12.92,step(c,vec3(.0031308)));}
float coc(float d){return clamp(abs(1./foc-1./d)*foc*ap,0.,1.);}
void main(){vec3 s=texture2D(m,u).rgb;float w=1.;${n ? `float d0=ld(u),c0=coc(d0);float R=.016*rs.y;for(int i=0;i<${n};i++){float f=sqrt((float(i)+.5)/${n}.),a=float(i)*2.39996;vec2 q=u+vec2(cos(a),sin(a))*f*R/rs*max(c0,.35);float dq=ld(q),k=coc(dq);float g=dq>d0+.4?smoothstep(f-.25,f+.05,min(k,c0*1.3)):smoothstep(f-.2,f+.1,k);if(ap*c0<.02&&k<.05)g=0.;vec3 v=texture2D(m,q).rgb;g*=1.+dot(v,vec3(.25));s+=v*g;w+=g;}` : ''}
vec3 c=aces(s/w*ex*tint);c=srgb(c);float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,sat);c*=1.-vig*smoothstep(.18,.75,length(u-.5));c+=(h1(vec3(gl_FragCoord.xy,floor(uT*20.)))-.5)*.02;gl_FragColor=vec4(c*fade,1.);}`,
    });
  }
  private target(samples: number) {
    const r = new THREE.WebGLRenderTarget(4, 4, { samples, type: HF });
    r.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    return r;
  }
  size(w: number, h: number, T: Tier) {
    if (T.msaa !== this.samples) {
      this.samples = T.msaa;
      this.main.dispose();
      this.main = this.target(T.msaa);
      this.P.t.value = this.main.texture;
      this.P.dp.value = this.main.depthTexture;
    }
    if (T.dof !== this.dof) {
      this.dof = T.dof;
      this.outM.dispose();
      this.outM = this.out(T.dof);
    }
    for (const r of [this.main, this.rC]) r.setSize(w, h);
    for (const r of [this.rA, this.rB]) r.setSize(w >> 1, h >> 1);
    for (const r of [this.b1, this.b2]) r.setSize(w >> 2, h >> 2);
    this.P.rs.value.set(w, h);
    this.P.useAo.value = T.ao ? 1 : 0;
  }
  look(n: number, fk: number) {
    const P = this.P;
    void fk;
    this.ap = blend3(1.7, 1.3, 0.5, n);
    P.bk.value = blend3(0.16, 0.3, 0.75, n);
    this.th = blend3(1.6, 1.4, 0.55, n);
    P.ex.value = blend3(0.92, 1.05, 1.12, n);
    key('tint', n, P.tint.value);
    P.vig.value = blend3(0.6, 0.6, 0.5, n);
    P.sat.value = blend3(1.04, 1, 1.18, n);
  }
  lens(cam: THREE.PerspectiveCamera, d: number, fk: number, _lift: number) {
    const P = this.P,
      E = cam.projectionMatrix.elements;
    P.nf.value.set(cam.near, cam.far);
    P.tf.value.set(1 / E[0], 1 / E[5]);
    P.sh.value = E[9];
    P.foc.value = d * mix(0.985, 1, fk);
    P.ap.value = this.ap * mix(1, 0.5, fk);
  }
  private pass(m: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null) {
    this.fs.material = m as any;
    this.R.setRenderTarget(rt);
    this.R.render(this.fS, this.fC);
  }
  render(S: THREE.Scene, cam: THREE.Camera, T: Tier) {
    const R = this.R,
      { b1, b2 } = this,
      g = this.blM.uniforms,
      w = 1.5 / b1.width,
      h = 1.5 / b1.height;
    R.setRenderTarget(this.main);
    R.render(S, cam);
    if (T.ao) {
      this.pass(this.aoM, this.rA);
      this.pass(this.aoB, this.rB);
    }
    g.t.value = this.main.texture;
    g.th.value = this.th;
    g.d.value.set(w, 0);
    this.pass(this.blM, b2);
    g.th.value = 0;
    g.t.value = b2.texture;
    g.d.value.set(0, h);
    this.pass(this.blM, b1);
    g.t.value = b1.texture;
    g.d.value.set(w * 2.6, 0);
    this.pass(this.blM, b2);
    g.t.value = b2.texture;
    g.d.value.set(0, h * 2.6);
    this.pass(this.blM, b1);
    this.pass(this.mixM, this.rC);
    this.pass(this.outM, null);
  }
}
