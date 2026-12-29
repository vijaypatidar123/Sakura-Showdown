import * as T from 'three';
import { cast } from './data.js';
import { fighterHeight } from './fighters.js';

const { sin, cos, PI, max, min, abs, sqrt } = Math,
  tau = 2 * PI;
const clamp = (x) => max(0, min(1, x)),
  ease = (x) => 1 - (1 - clamp(x)) ** 3;
const tint = cast.map((f) => new T.Color(f.color));
const pigment = [0xff4115, 0xff268c, 0xff9b12, 0x17caff, 0xac4cff, 0x00f3a0].map((c) => new T.Color(c));
const shadow = [0xa11323, 0x951050, 0xb04410, 0x1154c8, 0x5723cf, 0x008476].map((c) => new T.Color(c));
const white = new T.Color(0xfff8db),
  peach = new T.Color(0xff9541);
const ice = new T.Color(0x39abff),
  violet = new T.Color(0x9345ff);

// A backdrop in camera space, beyond both silhouettes and the warning marks.
// Speed strokes converge on the point of contact, even when the camera orbits.
// One pass for both players. Reduced motion skips the entire pass.
function backdrop(faces) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      faces: { value: faces },
      focal: { value: new T.Vector3() },
      accent: { value: new T.Color() },
      strength: { value: 0 },
      phase: { value: 0 },
      impact: { value: 0 },
    },
    vertexShader: `
      uniform vec3 faces[2],focal;
      varying vec2 delta;
      varying float high;
      void main(){
        vec4 focus=projectionMatrix*viewMatrix*vec4(focal,1.);
        float depth=min((viewMatrix*vec4(faces[0],1.)).z,(viewMatrix*vec4(faces[1],1.)).z);
        vec4 plane=projectionMatrix*vec4(0.,0.,depth-1.2,1.);
        delta=position.xy-clamp(focus.xy/max(.01,focus.w),-.75,.75);
        delta.x*=projectionMatrix[1].y/projectionMatrix[0].x;
        high=position.y;
        gl_Position=vec4(position.xy,plane.z/plane.w,1.);
      }`,
    fragmentShader: `
      uniform vec3 accent;
      uniform float strength,phase,impact;
      varying vec2 delta;
      varying float high;
      void main(){
        float r=length(delta);
        float theta=atan(delta.y,delta.x+.00001)*14.32394;
        float noise=fract(sin(floor(theta)*45.53)*9981.1);
        float blade=abs(fract(theta)-(.30+.40*noise));
        float spike=1.-smoothstep(.008,.06+.13*noise,blade);
        float ray=smoothstep(.48,1.58,r*(.58+noise)+.16*sin(phase+noise*9.));
        float core=1.-smoothstep(.08,1.2,r);
        vec3 dusk=mix(vec3(.003,.003,.018),accent*.29,core);
        vec3 brush=mix(dusk,accent*(.55+.46*impact),ray*spike*noise);
        brush+=accent*core*impact*.68;
        float cover=smoothstep(-.45,.13,high);
        gl_FragColor=vec4(brush,strength*cover);
        #include <colorspace_fragment>
      }`,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  plane.renderOrder = 7;
  plane.visible = false;
  return plane;
}

function spotlight(plane, point, id, strength, phase, impact) {
  const u = plane.material.uniforms;
  if (plane.visible && u.strength.value >= strength) return;
  plane.visible = true;
  u.focal.value.set(point.x, 1.22, point.z);
  u.accent.value.copy(pigment[id]);
  u.strength.value = strength;
  u.phase.value = phase;
  u.impact.value = impact;
}

// Inward distance in world units. Positive means a fighter's center will be hit.
// All marks are locked to the original cast position even if the player turns.
function dangerSurface(side) {
  const uniforms = {
    kind: { value: 0 },
    origin: { value: new T.Vector2() },
    aim: { value: new T.Vector2() },
    radius: { value: 1 },
    inner: { value: 0 },
    halfAngle: { value: 0 },
    corners: { value: [new T.Vector2(), new T.Vector2(), new T.Vector2()] },
    accent: { value: new T.Color() },
    charge: { value: 0 },
    motion: { value: 1 },
    after: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 ground;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        ground=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 ground;
      uniform vec2 origin,aim,corners[3];
      uniform vec3 accent;
      uniform float radius,inner,halfAngle,charge,motion,after;
      uniform int kind;
      float sideOf(vec2 a, vec2 b, vec2 p){
        vec2 edge=normalize(b-a);
        return dot(vec2(-edge.y,edge.x),p-a);
      }
      float inset(vec2 p) {
        vec2 v=p-origin;
        float x=abs(dot(v,vec2(aim.y,-aim.x))), z=dot(v,aim), d=length(v);
        if(kind==0) return radius-x;
        if(kind==1) return radius-min(x,abs(z));
        if(kind==2) return radius-d;
        if(kind==3) return min(radius-d,d-inner);
        if(kind==4) return min(sideOf(corners[0],corners[1],p),
                         min(sideOf(corners[1],corners[2],p),sideOf(corners[2],corners[0],p)));
        return min(radius-d,z*sin(halfAngle)-x*cos(halfAngle));
      }
      void main(){
        float d=min(inset(ground),5.66-length(ground));
        float edge=clamp(fwidth(d),.007,.12);
        if(d<-.045-edge) discard;
        vec2 v=ground-origin;
        float r=length(v);
        float x=abs(dot(v,vec2(aim.y,-aim.x))), z=dot(v,aim);
        // Each warning uses its own direction marks. The luminous line
        // tracks the fixed boundary. Motion is strictly inside it.
        float stripe=z-.68*x;
        if(kind==1) stripe=max(abs(z),x)-min(abs(z),x);
        if(kind==2) stripe=r;
        if(kind==3) stripe=min(x,abs(.5*x-.866*abs(z)));
        if(kind==4) stripe=d;
        if(kind==5) stripe=r+.24*x;
        float hatch=smoothstep(.48,.93,cos(10.*stripe-8.*charge*motion));
        float pulse=motion*(1.-smoothstep(.03,.18+edge,abs(d-.13-(1.-charge)*1.45)));
        float border=1.-smoothstep(.11,.21+edge,abs(d));
        float rim=1.-smoothstep(.015,.06+edge,abs(d-.041));
        float black=1.-smoothstep(-.02,.035+edge,d);
        vec3 core=accent*(.56+.14*hatch+.24*charge+border*.6);
        core=mix(core,vec3(1.,.91,.65),.32*pulse);
        core=mix(core,vec3(1.,.98,.91),.96*rim);
        core=mix(core,vec3(.009,.003,.024),black);
        float fill=mix(.61+.17*hatch+.14*charge,1.,border);
        // A spent attack leaves a short, unstriped wash on the floor.
        if(after>0.){
          core=accent*(1.6-after);
          fill=(1.-after)*(.52+.34*rim);
        }
        gl_FragColor=vec4(core,fill*smoothstep(-.04-edge,.0,d));
        #include <colorspace_fragment>
      }`,
  });
  const obj = new T.Mesh(new T.PlaneGeometry(11.32, 11.32), mat);
  obj.rotation.x = -PI / 2;
  obj.position.y = 0.024 + 0.002 * side;
  obj.renderOrder = 8 + side;
  obj.visible = false;
  return obj;
}
function showDanger(obj, w, reduced, after = 0) {
  obj.visible = true;
  const u = obj.material.uniforms;
  u.kind.value = w.id;
  u.origin.value.set(w.x, w.z);
  u.aim.value.set(w.fx, w.fz);
  u.radius.value = w.r;
  u.inner.value = w.inner || 0;
  u.halfAngle.value = w.angle || 0;
  w.points?.forEach((p, i) => u.corners.value[i].set(p.x, p.z));
  u.accent.value.copy(pigment[w.id]);
  u.charge.value = clamp(w.age / 0.7);
  u.after.value = after;
  u.motion.value = reduced ? 0 : 1;
}

// Additive triangles for every airborne shard, streak and spectral shape.
// Only upload the region actually used. No allocations on idle frames.
class Light {
  constructor(faces, glow = true) {
    const geo = new T.BufferGeometry();
    // Two successive Sky Circuits can overlap for most of a second.
    const capacity = glow ? 20480 : 16384;
    this.p = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
    this.c = new T.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position', this.p);
    geo.setAttribute('pigment', this.c);
    this.obj = new T.Mesh(
      geo,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        blending: glow ? T.AdditiveBlending : T.NormalBlending,
        uniforms: { faces: { value: faces } },
        // Project both faces into the effect's plane, then ease opacity
        // around each face, including when the camera orbits the fighters.
        vertexShader: `
          attribute vec4 pigment;
          uniform vec3 faces[2];
          varying vec4 paint, offset;
          vec2 fromFace(vec3 face,vec4 p){
            vec4 f=viewMatrix*vec4(face,1.);
            return p.xy-f.xy*p.z/min(-.01,f.z);
          }
          void main(){
            vec4 p=modelViewMatrix*vec4(position,1.);
            paint=pigment;
            offset=vec4(fromFace(faces[0],p),fromFace(faces[1],p));
            gl_Position=projectionMatrix*p;
          }`,
        fragmentShader: `
          varying vec4 paint, offset;
          void main(){
            float d2=min(dot(offset.xy,offset.xy),dot(offset.zw,offset.zw));
            gl_FragColor=vec4(paint.rgb,paint.a*mix(.015,1.,smoothstep(.079,.36,d2)));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.obj.visible = false;
    this.obj.frustumCulled = false;
    this.obj.renderOrder = glow ? 13 : 12;
  }
  reset() {
    this.n = 0;
    this.alpha = 1;
  }
  vertex(p, c, a) {
    this.p.setXYZ(this.n, p[0], p[1], p[2]);
    this.c.setXYZW(this.n++, c.r, c.g, c.b, a * this.alpha);
  }
  tri(p, q, r, c, a, b = a, d = a) {
    if (this.n + 3 > this.p.count) return;
    this.vertex(p, c, a);
    this.vertex(q, c, b);
    this.vertex(r, c, d);
  }
  quad(p, q, r, s, c, a, b = a) {
    this.tri(p, q, r, c, a, a, b);
    this.tri(r, s, p, c, b, b, a);
  }
  beam(a, b, w, color, alpha) {
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      dy = b[1] - a[1];
    const norm = w / (Math.hypot(dx, dy, dz) || 1);
    const u = norm * dx,
      v = norm * dy,
      t = norm * dz;
    const strip = (x, y, z) =>
      this.quad(
        [a[0] - x, a[1] - y, a[2] - z],
        [b[0] - x, b[1] - y, b[2] - z],
        [b[0] + x, b[1] + y, b[2] + z],
        [a[0] + x, a[1] + y, a[2] + z],
        color,
        alpha,
      );
    strip(-v, u, 0);
    strip(t, 0, -u);
    if (abs(t) > abs(u)) strip(0, -t, v);
  }
  ring(x, z, y, r, w, c, a, h = 0) {
    const at = (i, R, H) => [x + R * cos((i * tau) / 52), H, z + R * sin((i * tau) / 52)];
    let p = at(0, r, y),
      q = at(0, r + w, y + h);
    for (let i = 1; i <= 52; i++) {
      const b = at(i, r, y),
        d = at(i, r + w, y + h);
      this.quad(p, b, d, q, c, a, h ? 0 : a * 0.88);
      p = b;
      q = d;
    }
  }
  finish() {
    this.obj.visible = this.n > 0;
    if (!this.n) return;
    this.obj.geometry.setDrawRange(0, this.n);
    for (const attr of [this.p, this.c]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.n * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}
const circle = (e, r, a, y) => [e.x + r * cos(a), y, e.z + r * sin(a)];
function at(e, x, y, z) {
  return [e.x + e.fz * x + e.fx * z, y, e.z - e.fx * x + e.fz * z];
}
function chord(e, fx, fz) {
  const d = fx * e.x + fz * e.z;
  const h = sqrt(max(0, 5.65 ** 2 - e.x ** 2 - e.z ** 2 + d * d));
  return [-d - h, -d + h];
}

// Swept cutting edge with a narrow white bevel and a broad colored wake.
// Coordinates are local to the attack vector. Turn it through the victim
// during hit stop, then let the two tips peel away in opposite directions.
function arcBlade(l, e, u, slope, span, base, reach) {
  const point = (s, w) => {
    const a = (s - 0.5) * 2.62;
    const z = span * sin(a);
    const h = 0.48 - 1.35 * u + 0.59 * cos(a);
    return at(e, 0.41 * cos(a), 1.17 + z * slope + h - w, reach + z - 0.38 * w);
  };
  for (let j = 0; j < 28; j++) {
    const s = j / 28,
      t = (j + 1) / 28;
    const a = sin(s * PI),
      b = sin(t * PI);
    const x = point(s, 0),
      y = point(t, 0);
    l.fill.quad(x, y, point(t, 0.45 * b), point(s, 0.45 * a), base, 0.94, 0.02);
    l.quad(x, y, point(t, 0.25 * b), point(s, 0.25 * a), pigment[e.id], 0.95, 0.03);
    l.quad(x, y, point(t, 0.059 * b), point(s, 0.059 * a), white, 0.97, 0.9);
    l.quad(x, y, point(t, -0.15 * b), point(s, -0.15 * a), pigment[e.id], 0.45, 0);
  }
}

// A successful release breaks the surface at the actual contact point.
// Keep the launch point fixed as the opponent is thrown back.
function fracture(l, e, p, t) {
  const hot = pigment[e.id],
    dark = shadow[e.id],
    c = tint[e.id];
  const r = 0.19 + 1.15 * ease(t * 2.7);
  l.ring(p.x, p.z, 0.065, r, 0.09, white, 0.87, 0.05);
  l.ring(p.x, p.z, 0.055, r, 0.17, hot, 0.67, 0.49);
  const k = e.id === 2 ? 1.52 : 0.9;
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const reach = k * (0.74 + 0.4 * sin(i * 2.03)) * ease(t * 5);
    const crack = (r, turn) => circle(p, reach * r, a + turn, 0.064);
    const A = crack(0, 0),
      B = crack(0.5, 0.15),
      C = crack(0.58, 0.02),
      D = crack(1.45, 0.12);
    l.fill.tri(A, B, crack(0.35, 0.27), dark, 0.98);
    l.fill.tri(B, C, D, dark, 0.99);
    l.tri(A, B, C, c, 0.8, 0.67, 0.4);
    l.tri(B, D, crack(0.55, 0.09), white, 0.96, 0.7, 0.85);
    const size = k * (0.045 + (0.08 * (i % 4)) / 4);
    const h = max(0.04, (1.57 + 0.96 * sin(i)) * sin(PI * clamp(t * 1.58)));
    const dist = (0.14 + 0.95 * reach) * (1.04 + t);
    const v = (da, dr, lift) => circle(p, dist + dr * size, a + da * size, h + size * lift);
    const top = v(0.1, 0, 1.15),
      base = v(0.05, -0.65, -0.6),
      front = v(1, 0.63, -0.45),
      side = v(-1, 0.34, -0.35);
    l.fill.tri(top, front, base, dark, 0.95);
    l.fill.tri(top, base, side, hot, 0.96);
    l.fill.tri(top, front, side, c, 0.85);
    l.tri(top, base, v(0.22, -0.48, -0.3), white, 0.9);
  }
}

// A faceted fox mask rises behind Sumi. The red slits and folded ears
// stay sharp as the seal collapses into the two crossing paper cuts.
function mask(l, e, power, scale) {
  const c = shadow[1],
    base = pigment[1];
  const at = (x, y, z) => [e.x + x * scale, 1.44 + y * scale, e.z - 1.19 + 0.32 * z * scale];
  const nose = at(0, -0.74, 1.57),
    brow = at(0, 0.37, 0.9);
  for (const sign of [-1, 1]) {
    const p = (x, y, z) => at(sign * x, y, z);
    const cheek = p(0.88, -0.07, 0.53),
      ear = p(1.07, 1.16, -0.47),
      temple = p(0.55, 0.53, 0.19),
      edge = p(0.52, -0.59, 0.8);
    const bridge = p(0.17, -0.26, 1.25);
    l.fill.tri(ear, temple, cheek, white, power);
    l.fill.tri(p(0.93, 0.87, -0.19), p(0.63, 0.42, 0.27), p(0.81, 0.17, 0.37), base, power);
    l.fill.tri(temple, brow, cheek, white, power);
    l.fill.tri(cheek, brow, bridge, white, power);
    l.fill.tri(bridge, nose, brow, tint[1], power);
    l.fill.tri(cheek, edge, bridge, tint[1], power);
    l.fill.tri(edge, nose, bridge, white, power);
    l.fill.tri(p(0.08, -0.09, 1.19), p(0.69, 0.15, 0.79), p(0.36, -0.2, 1.09), c, power);
    l.fill.tri(p(0.51, -0.21, 0.85), p(0.86, -0.11, 0.54), p(0.27, -0.48, 1.09), base, power);
    l.beam(ear, cheek, 0.023, white, power);
    l.beam(ear, temple, 0.032, base, power);
    l.beam(cheek, edge, 0.041, base, power);
    l.beam(edge, nose, 0.027, white, power);
  }
}

// Carved studs, a bronze lip and linked bells circling the foundry drum.
function brass(l, e, y, r, u) {
  const hot = pigment[2];
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24;
    const q = (offset, h, dr = 0) => circle(e, r * (0.81 + dr), a + offset + 0.38 * u, y + h);
    const b = q(0, 0.91, 0.04),
      d = q(0, 0.44, 0.052),
      c = q(0.097, 0.67, 0.045),
      a1 = q(-0.097, 0.67, 0.045);
    l.fill.quad(b, c, d, a1, shadow[2], 0.66);
    l.beam(b, c, 0.014, peach, 0.86);
    l.beam(b, a1, 0.014, white, 0.74);
    l.tri(b, d, c, hot, 0.53, 0.22, 0.48);
    const s = q(0, 1.69, 0.012);
    l.fill.tri(s, q(0.047, 1.57, 0.016), q(-0.047, 1.57, 0.016), hot, 0.84);
    l.tri(s, q(0.047, 1.57, 0.016), q(0, 1.48, 0.021), white, 0.78);
  }
  l.ring(e.x, e.z, y + 0.08, r * 1.057, 0.09, hot, 0.95, 0.71);
  l.ring(e.x, e.z, y + 0.06, r * 1.04, 0.11, white, 0.96);
}

// Six points, each with a pair of distinct vanes. The snowflake grows
// through the crown before the outer spears fragment into airborne facets.
function snowflake(l, p, t) {
  const shape = (a, r, w) => [
    p.x + r * cos(a) - w * sin(a),
    1.19 + r * sin(a) + w * cos(a),
    p.z - 0.64,
  ];
  const r = 0.19 + 1.13 * ease(t * 2.85);
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3 + 0.27 * t;
    const v = (x, y = 0) => shape(a, x * r, y * r);
    l.fill.quad(v(0.09, -0.04), v(0.81, -0.077), v(1), v(0.82, 0.076), shadow[3], 0.95);
    l.beam(v(0.13), v(1), 0.031, white, 0.95);
    for (const side of [-1, 1]) {
      l.fill.tri(v(0.37), v(0.66, side * 0.28), v(0.47), pigment[3], 0.91);
      l.beam(v(0.34), v(0.69, side * 0.28), 0.02, white, 0.85);
      l.beam(v(0.66), v(0.89, side * 0.19), 0.016, ice, 0.97);
    }
  }
}

// Paired links alternately turn edge-on, like the chain on Raito's sickle.
function chains(l, e, u) {
  const center = [e.x, 1.22, e.z];
  for (const p of e.points) {
    for (let j = 0; j < 10; j++) {
      const s = j / 10;
      const h = sin(u * 7 + s * 4) * (0.22 + u * 0.41);
      const link = (a) => {
        const k = s + 0.04 + 0.06 * cos(a);
        const width = 0.084 * sin(a) * (j % 2 ? 0.33 : 1);
        return [
          center[0] + (p.x - e.x) * k,
          center[1] + k * 0.92 + h + width,
          center[2] + (p.z - e.z) * k + (j % 2 ? 0.08 : 0.023) * sin(a),
        ];
      };
      for (let m = 0; m < 6; m++) {
        const t = (m * PI) / 3;
        const a = link(t),
          b = link(t + PI / 3);
        l.fill.beam(a, b, 0.034, shadow[4], 0.98);
        l.beam(a, b, 0.012, tint[4], 0.96);
      }
    }
  }
}

// An open, articulated iron fan visible behind each arm at peak charge.
// Gold fan ribs drive the two blades of the wind funnel.
function wings(l, f, t) {
  const spread = 1.1 * ease(t * 2);
  for (const s of [-1, 1]) {
    const p = (i, r) => {
      const a = (i / 9 - 0.34) * spread * 1.82;
      return [f.x + s * (0.19 + r * cos(a)), 0.93 + r * sin(a), f.z - 0.82 - r * 0.16];
    };
    for (let i = 0; i < 9; i++) {
      const r = 1.46 + 0.06 * (i % 2);
      l.fill.quad(
        p(i, 0.32),
        p(i + 1, 0.32),
        p(i + 1, r),
        p(i, r),
        i % 2 ? shadow[5] : pigment[5],
        0.44,
        0.91,
      );
      l.beam(p(i, 0.14), p(i, r), 0.013, white, 0.67);
      l.beam(p(i, r), p(i + 1, r), 0.032, white, 0.91);
      l.fill.quad(p(i, r), p(i + 1, r), p(i + 1, r - 0.09), p(i, r - 0.09), peach, 0.95);
      l.tri(p(i, r), p(i + 1, r), p(i + 0.5, r + 0.23), pigment[5], 0.82, 0.77, 0.03);
    }
  }
}

// An upright seal behind the caster keeps the entire 0.7s wind-up readable
// when a shallow camera angle foreshortens the warning on the deck.
function summon(l, f, w, reduced) {
  const id = w.id,
    base = pigment[id],
    c = tint[id],
    ink = l.fill;
  const u = clamp(w.age / 0.7),
    t = reduced ? 0.4 : u;
  const size = ((0.73 + 0.34 * ease(t * 3) - 0.2 * ease((t - 0.84) * 6)) * fighterHeight[id]) / 2.3;
  const h = fighterHeight[id] * 0.48;
  l.alpha = ink.alpha = (0.71 + 0.29 * u) * (reduced ? 0.78 : 1);
  if (id === 1) mask(l, f, 0.25 + 0.75 * ease(t * 1.87), 0.53 + 0.76 * ease(t * 1.65));
  if (id === 5) wings(l, f, t);
  const p = (a, r) => [f.x + cos(a) * size * r, h + sin(a) * size * r, f.z - 0.55];
  const n = [12, 8, 8, 6, 3, 10][id];
  for (let i = 0; i < 64; i++) {
    const a = t * 0.89 + (i * tau) / 64,
      b = a + tau / 64;
    ink.quad(p(a, 0.93), p(b, 0.93), p(b, 1.03), p(a, 1.03), shadow[id], 0.85);
    ink.quad(p(a, 0.3), p(b, 0.3), p(b, 0.93), p(a, 0.93), base, 0.02, 0.41);
    l.quad(p(a, 0.945), p(b, 0.945), p(b, 0.988), p(a, 0.988), i % 16 < 13 ? c : white, 0.94);
    l.quad(p(a, 0.985), p(b, 0.985), p(b, 1.14), p(a, 1.14), base, 0.44, 0);
    if (i % 8 < 5) l.quad(p(-a, 0.784), p(-b, 0.784), p(-b, 0.803), p(-a, 0.803), white, 0.8);
  }
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n + t * (id === 5 ? -1.8 : 0.85);
    const root = p(a, 0.65),
      left = p(a - 0.13, 0.95),
      right = p(a + 0.13, 0.95);
    const tip = p(a + (id === 0 ? 0.13 : 0), id === 0 ? 1.39 : 1.23);
    if (id === 0) {
      ink.tri(left, right, p(a + 0.2, 1.72), shadow[0], 0.99, 0.86, 0.18);
      l.tri(left, p(a, 0.72), p(a + 0.2, 1.72), peach, 0.93, 0.6, 0);
    } else if (id === 4) {
      const next = p(a + tau / 3, 1.13);
      ink.beam(tip, next, 0.069, shadow[id], 0.91);
      l.beam(tip, next, 0.032, white, 0.92);
      bolt(l, tip, p(a + 1.2, 0.65), i + 3 * t, c, 0.022);
    } else if (id === 3) {
      l.beam(root, tip, 0.032, c, 0.96);
      for (const s of [-1, 1]) l.beam(p(a, 0.98), p(a + s * 0.19, 1.14), 0.03, white, 0.93);
    } else if (id === 2) {
      ink.quad(p(a - 0.21, 0.87), p(a + 0.21, 0.87), p(a + 0.21, 1.13), p(a - 0.21, 1.13), base, 0.85);
      l.tri(left, right, p(a, 1.1), white, 0.96);
    } else if (id === 5) {
      ink.tri(root, p(a - 0.03, 1.17), p(a + 0.5, 0.91), base, 0.93);
      l.tri(p(a, 1.17), p(a, 1.1), p(a + 0.56, 0.87), white, 0.95, 0.85, 0);
    } else {
      ink.tri(left, right, tip, base, 1);
      l.tri(left, root, tip, white, 0.96, 0.18, 0.79);
      l.tri(right, root, tip, c, 0.75, 0.19, 0.41);
    }
  }
  // Inward, hand-height streamers signal the moment of release.
  for (let k = 0; k < 3; k++) {
    const arc = (j, w) => {
      const s = j / 15,
        a = (k * tau) / 3 + s * 2.2 + t * 4.6;
      return circle(f, 0.6 + 0.71 * s - 0.22 * t, a, 0.88 - 0.7 * s + w * s + 0.11 * sin(a));
    };
    for (let j = 0; j < 15; j++) {
      l.quad(arc(j, 0), arc(j + 1, 0), arc(j + 1, 0.16), arc(j, 0.16), c, 0.93, 0);
      ink.quad(arc(j, -0.04), arc(j + 1, -0.04), arc(j + 1, 0.13), arc(j, 0.13), base, 0.75, 0);
    }
  }
}

// Sunbreak turns the corona into a slashing, curling firefront.
function fire(l, e, u, c) {
  const [a, b] = chord(e, e.fx, e.fz);
  const sweep = ease(u * 2.45),
    reach = min(b, 1.52);
  arcBlade(l, e, sweep, -0.42, 2.85, shadow[0], reach);
  const wave = a + (b - a) * ease(u * 3.4);
  const line = (z, h) => at(e, 0, h, z);
  l.fill.beam(line(a, 0.44), line(wave, 0.44), 0.14, shadow[0], 0.87);
  l.beam(line(a, 0.44), line(wave, 0.44), 0.028, white, 0.97);
  l.beam(line(a, 0.44), line(wave, 0.44), 0.16, pigment[0], 0.32);
  for (let i = 0; i < 32; i++) {
    const step = (b - a) / 32;
    const z = a + i * step;
    if (z > wave) break;
    const age = clamp((wave - z) * 0.09 + 0.57 * u);
    const h = (0.24 + (1.72 + 0.94 * sin(i * 2.47)) * (0.5 + 0.5 * sin(PI * age))) * (1 - 0.32 * u);
    const x = (i % 2 ? 0.61 : -0.57) * e.r;
    const p = (t, o) => {
      const drift = t * t * (0.78 + 0.51 * age) + t * 0.25 * sin(t * 8 + i + u * 7);
      return at(e, x * (1 - 0.43 * t), 0.06 + t * h, z + drift + o);
    };
    for (let j = 0; j < 6; j++) {
      const v = j / 6,
        w = (j + 1) / 6;
      const width = (t) => (0.18 + 0.11 * sin(PI * t)) * (1 - t * t);
      const A = p(v, -width(v)),
        B = p(w, -width(w)),
        C = p(w, width(w)),
        D = p(v, width(v));
      l.fill.quad(A, D, C, B, j < 2 ? pigment[0] : shadow[0], 1 - v * 0.55, 1 - w * 0.51);
      l.quad(A, D, C, B, peach, 0.68 * (1 - v), 0.56 * (1 - w));
      l.quad(A, p(v, -width(v) * 0.65), p(w, -width(w) * 0.65), B, j < 3 ? white : peach, 1 - v, 1 - w);
      l.tri(p(v, 0), D, p(w, 0), c, 0.65 * (1 - v), 0.09, 0.41 * (1 - w));
    }
  }
}

// Four angular fox spirits bound along the crossed lanes, then scatter into paper.
function paper(l, e, u, c) {
  for (const sign of [-1, 1]) arcBlade(l, e, ease(u * 2.3), 0.65 * sign, 1.69, shadow[1], 0);
  for (let j = 0; j < 4; j++) {
    const a = (j * PI) / 2,
      fx = e.fx * cos(a) + e.fz * sin(a),
      fz = e.fz * cos(a) - e.fx * sin(a);
    const [start, end] = chord(e, fx, fz);
    // Converge in two pairs before the spirits bound out of the cross.
    // Starting a full arena away would whisk them out of a phone's frame.
    const t = clamp((u - (j % 2) * 0.12) * 1.36);
    const z = max(start, -2.5) + (min(3.5, end) - max(start, -2.5)) * t;
    const h = 0.38 + [0.14, 0.48, 0.74, 0.32][j] * sin(PI * t);
    const p = (dx, y, dz) => [
      e.x + fx * (z + dz * 1.34) + fz * dx * 1.34,
      h + y * 1.34,
      e.z + fz * (z + dz * 1.34) - fx * dx * 1.34,
    ];
    l.fill.tri(p(0, 0.25, -0.2), p(0, -0.22, -0.2), p(0, 0.1, -2.35), pigment[1], 0.91, 0.92, 0);
    l.beam(p(0, 0, -1.23), p(0, 0, 0), 0.041, c, 0.83);
    const nose = p(0, 0.06, 0.45),
      throat = p(0, -0.18, 0.08),
      spine = p(0, 0.18, -0.39);
    for (const sign of [-1, 1]) {
      const ear = p(sign * 0.19, 0.49, 0.1),
        jaw = p(sign * 0.22, 0.08, 0.02);
      l.fill.tri(nose, ear, jaw, white, 1);
      l.fill.tri(jaw, ear, spine, pigment[1], 1);
      l.fill.tri(jaw, throat, nose, c, 1);
      l.fill.tri(throat, jaw, spine, white, 0.98);
      l.fill.tri(jaw, p(0, -0.27, -0.45), spine, pigment[1], 1);
      l.fill.tri(spine, p(0, -0.27, -0.45), p(sign * 0.16, 0.4, -1.04), white, 0.98);
      l.fill.tri(
        p(sign * 0.114, 0.108, 0.273),
        p(sign * 0.192, 0.2, 0.135),
        p(sign * 0.17, 0.106, 0.19),
        shadow[1],
        1,
      );
      l.beam(ear, nose, 0.023, c, 0.97);
      l.tri(p(0, -0.18, -0.43), p(sign * 0.16, 0.4, -1.04), p(0, 0.18, -1.71), c, 0.73, 0.87, 0);
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4 + u,
      r = 0.25 + (1 + sin(i * 0.64) * 0.57) * u * 2.3,
      h = 0.11 + (i % 9) * 0.41 * sin(2.6 * u);
    const p = circle(e, r, a, h),
      b = circle(e, r + 0.14, a + 0.08, h + 0.12),
      d = circle(e, r + 0.17, a - 0.08, h + 0.07);
    l.tri(p, b, d, i % 3 ? c : white, 0.85);
    l.fill.tri(p, d, [p[0], h - 0.18, p[2]], pigment[1], 0.9);
  }
}
function bell(l, e, u, c) {
  const y = 2.68 * (1 - ease(u * 5)) + 0.04;
  const r = e.r * 0.87;
  brass(l, e, y, r, u);
  const rows = [
    [1.03, 0],
    [1.01, 0.18],
    [0.86, 0.39],
    [0.79, 1.69],
    [0.75, 2.03],
    [0.55, 2.38],
    [0.15, 2.52],
  ];
  const v = (i, k) => circle(e, r * rows[k][0], (i * tau) / 32, y + rows[k][1]);
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < 32; i++) {
      l.fill.quad(
        v(i, j),
        v(i + 1, j),
        v(i + 1, j + 1),
        v(i, j + 1),
        i % 4 === 0 ? pigment[2] : shadow[2],
        j === 2 ? 0.17 : 0.48,
      );
      if (i % 4 === 0) l.beam(v(i, j), v(i, j + 1), 0.028, c, 0.68);
    }
    l.ring(e.x, e.z, y + rows[j][1], r * rows[j][0], 0.063, peach, 0.91);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16,
      b = ((i + 1) * tau) / 16;
    const top = (t) => [e.x + 0.22 * cos(t), y + 2.68 + 0.24 * sin(t), e.z];
    l.beam(top(a), top(b), 0.044, c, 0.85);
  }
  if (u > 0.1) {
    for (let i = 0; i < 18; i++) {
      const a = (i * tau) / 18;
      const p = (t, h) => circle(e, (r + 0.33) * ease((u - 0.1) * 5), a + t, h);
      const s = sin(PI * clamp((u - 0.1) * 1.6));
      l.fill.tri(
        p(-0.1, 0.06),
        p(0.1, 0.06),
        p(0, 0.06 + s * (0.64 + 0.35 * cos(i * 4))),
        pigment[2],
        0.93,
        0.95,
        0.19,
      );
      l.tri(p(-0.055, 0.07), p(0.055, 0.07), p(0, 0.07 + s * 0.64), white, 0.96, 0.96, 0);
    }
    l.ring(e.x, e.z, 0.06, r * ease(u * 2.6), 0.11, white, 0.88);
    l.ring(e.x, e.z, 0.07, r * (0.8 + u * 0.86), 0.36, c, 0.62, 0.35);
  }
}

function crown(l, e, u, c) {
  const lift = ease(u * 5.6);
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4,
      radius = e.inner + 0.2 + (e.r - e.inner - 0.48) * ((i % 5) / 4);
    const peak = (i % 4 === 0 ? 3.42 : 1.45 + 1.11 * sin(i * 6.91) ** 2) * (1 - 0.49 * max(0, sin(a)));
    const h = max(0.025, lift - 0.12 * (i % 3)) * peak * (1 - 0.24 * u);
    const lean = 0.31 + 0.19 * sin(i * 3.51 + u);
    const length = 0.55 + 0.19 * sin(i * 1.5);
    const offset = 0.13 * sin(2.3 * i);
    const fracture = clamp((u - 0.27) * 2.1);
    const chip = circle(e, radius + lean + fracture * length, a + offset, h + 0.14 + fracture * length);
    const edge = (d, y) => circle(e, radius + lean + fracture * length - d, a + offset + 0.04, h + y);
    l.fill.tri(chip, edge(0.08, 0.09), edge(0.13, -0.11), ice, 0.86);
    l.tri(chip, edge(0.04, 0.06), edge(0.11, -0.11), white, 0.73, 0.25, 0.93);
    const center = circle(e, radius, a, 0.044);
    if (Math.hypot(center[0], center[2]) > 5.93) continue;
    const tip = circle(e, radius + lean, a + offset, h);
    const width = 0.15 + 0.089 * h;
    const base = (j) => [
      center[0] + width * cos(j * PI * 0.4),
      0.04,
      center[2] + width * sin(j * PI * 0.4),
    ];
    for (let j = 0; j < 5; j++) {
      const col = j % 2 ? ice : c;
      l.fill.tri(base(j), base(j + 1), tip, j % 2 ? shadow[3] : pigment[3], 0.68, 0.74, 0.42);
      l.tri(base(j), base(j + 1), tip, col, 0.05, 0.08, 0.41);
      if (j === 1 || j === 4) l.beam(base(j), tip, 0.022, white, 0.69);
    }
  }
  for (const r of [e.inner, e.r]) {
    l.ring(e.x, e.z, 0.044, r, 0.03, white, 0.68);
    l.ring(e.x, e.z, 0.04, r, 0.18, c, 0.46, 0.47);
  }
}
function bolt(l, p, q, seed, c, width) {
  let a = p;
  for (let j = 1; j <= 9; j++) {
    const b = q.map(
      (v, k) => p[k] + ((v - p[k]) * j) / 9 + (j === 9 ? 0 : 0.21 * sin(j * 5.36 + seed + k * 12.35)),
    );
    l.fill.beam(a, b, width * 3, shadow[4], 0.79);
    l.beam(a, b, width * 5, c, 0.35);
    l.beam(a, b, width, white, 0.91);
    a = b;
  }
}
function storm(l, e, u, c) {
  const seed = u * 18;
  chains(l, e, u);
  const cap = e.points.map((p) => [p.x, 2.33, p.z]);
  for (let i = 0; i < 3; i++) {
    const p = cap[i],
      q = cap[(i + 1) % 3],
      a = [p[0], 0.06, p[2]],
      b = [q[0], 0.06, q[2]];
    l.fill.quad(a, b, q, p, shadow[4], 0.57, 0.04);
    l.ring(a[0], a[2], 0.05, 0.3, 0.04, c, 0.93);
    bolt(l, a, p, i * 3.67 + seed, c, 0.029);
    bolt(l, p, q, i + seed, c, 0.019);
    l.beam(a, b, 0.075, c, 0.94);
    bolt(l, p, [e.x, 0.48, e.z], i - seed, violet, 0.033);
  }
  bolt(l, [e.x, 4.54, e.z], [e.x, 0.08, e.z], seed, c, 0.064);
}
function gale(l, e, u, c) {
  const center = at(e, 0, 0, e.r * (0.14 + 0.43 * ease(u)));
  for (const dir of [-1, 1]) arcBlade(l, e, ease(u * 2.7), 0.12 * dir, 1.82, shadow[5], 1.62);
  for (let n = 0; n < 6; n++) {
    const p = (s, k) => {
      const r = (0.18 + s * 1.44) * (1 + 0.2 * sin(n * 4.22)),
        theta = tau * (n / 6 + s * 1.27 - u * 0.93);
      return [
        center[0] + r * cos(theta),
        0.06 + 3.02 * s + k * 0.42 * sin(PI * s),
        center[2] + r * sin(theta),
      ];
    };
    for (let j = 0; j < 29; j++) {
      const a = j / 29,
        b = (j + 1) / 29;
      l.fill.quad(p(a, 0), p(b, 0), p(b, 1), p(a, 1), n % 2 ? shadow[5] : pigment[5], 0.91, 0.05);
      l.quad(p(a, 0), p(b, 0), p(b, 0.58), p(a, 0.58), n % 3 ? c : white, 0.95, 0.08);
    }
  }
  for (let i = 0; i < 42; i++) {
    const angle = i * 2.4 + u * tau,
      r = 0.36 + 1.72 * ((i % 13) / 13);
    const h = 0.15 + ((i * 0.445 + u * 2.1) % 2.77),
      x = center[0] + r * cos(angle),
      z = center[2] + r * sin(angle);
    const v = [x, h, z],
      p = [x + 0.19 * sin(angle), h - 0.05, z - 0.19 * cos(angle)];
    const leaf = (s, t) => [
      x + 0.14 * cos(angle) * s + 0.14 * sin(angle) * t,
      h + 0.16 * t,
      z + 0.14 * sin(angle) * s - 0.14 * cos(angle) * t,
    ];
    const tip = leaf(0, 1),
      root = leaf(0, -0.65);
    l.fill.tri(leaf(-1, 0.24), tip, root, peach, 0.94);
    l.fill.tri(leaf(1, 0.24), tip, root, pigment[5], 0.94);
    l.tri(v, p, tip, i % 3 ? c : peach, 0.93);
  }
  const point = (a, d) => at(e, sin(a) * d, 0.07, cos(a) * d);
  const reach = e.r * ease(u * 2.9);
  for (let j = -18; j < 18; j++) {
    const a = (j / 18) * e.angle,
      b = ((j + 1) / 18) * e.angle;
    l.quad(
      point(a, reach),
      point(b, reach),
      point(b, reach * 0.65),
      point(a, reach * 0.65),
      c,
      0.88,
      0,
    );
  }
}
function burst(l, e, u) {
  const h = 1.08;
  for (const d of [-1, 1]) {
    const color = d < 0 ? ice : peach;
    const size = 0.45 + 0.7 * ease(u * 4);
    const a = [e.x + d * size, h + size, e.z],
      b = [e.x - d * size, h - size, e.z];
    l.beam(a, b, 0.24, color, 0.36);
    l.beam(a, b, 0.061, white, 0.98);
    const point = (i) => [
      e.x + cos((i * tau) / 40) * size * 1.5,
      h + sin((i * tau) / 40) * size * 0.66,
      e.z + d * sin((i * tau) / 40) * size,
    ];
    for (let i = 0; i < 40; i++) l.beam(point(i), point(i + 1), 0.021, color, 0.83);
  }
  l.ring(e.x, e.z, 0.04, ease(u) * 3, 0.07, white, 0.86);
}
const moves = [fire, paper, bell, crown, storm, gale];
function sparks(l, e, u, col) {
  const d = e.type === 'clash' ? 1.06 : 0.19;
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4,
      r = 0.24 + (i % 9) * 0.33;
    const pos = (k) => circle(e, k * r, a, max(0.055, d + k * (1.27 + sin(i) * 2.1) - k * k * 0.85));
    l.beam(pos(u), pos(max(0, u - 0.09)), 0.014, i % 4 ? col : white, 0.86);
  }
}

export function makeSupers(scene) {
  const waves = [];
  const faces = [new T.Vector3(), new T.Vector3()];
  let zones, light, backdropFX;
  function prepare() {
    zones = [dangerSurface(0), dangerSurface(1)];
    light = new Light(faces);
    light.fill = new Light(faces, false);
    backdropFX = backdrop(faces);
    scene.add(...zones, light.fill.obj, light.obj, backdropFX);
  }
  function event(e) {
    if (e.type === 'hit' && e.action === 'super') {
      const wave = waves.find((x) => x.effect.side === e.side);
      if (wave) wave.contact = { x: e.x, z: e.z };
    }
    if (e.type === 'release' || e.type === 'clash') {
      waves.push({ effect: e, age: 0, life: e.type === 'clash' ? 0.72 : 0.9 });
    }
  }
  function update(m, t, dt, reduced) {
    if (!zones) {
      if (!m.warnings.length && !waves.length) return;
      prepare();
    }
    for (const zone of zones) zone.visible = false;
    backdropFX.visible = false;
    light.reset();
    light.fill.reset();
    if (m.warnings.length || waves.length) {
      for (const f of m.fighters) faces[f.side].set(f.x, fighterHeight[f.id] * 0.813, f.z);
    }
    for (const w of m.warnings) {
      if (!reduced)
        spotlight(backdropFX, m.fighters[w.side], w.id, 0.72 * ease(w.age / 0.56), w.age * 8, 0);
      showDanger(zones[w.side], w, reduced);
      summon(light, m.fighters[w.side], w, reduced);
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const wave = waves[i],
        e = wave.effect;
      const progress = clamp(wave.age / wave.life);
      // Show the attack at contact, including the first held impact frame.
      const start = e.id === 2 ? 0.072 : 0.127;
      const focus = wave.contact ?? e;
      if (!reduced)
        spotlight(
          backdropFX,
          focus,
          e.id,
          0.91 * (1 - ease(max(0, (progress - 0.33) / 0.67))),
          5.6 + progress * 10,
          e.hit ? 1 - ease(progress * 2.24) : 0,
        );
      const u = reduced ? 0.33 : start + (1 - start) * progress;
      const color = tint[e.id] || white;
      light.alpha = light.fill.alpha =
        (reduced ? 0.68 : 1) * (1 - clamp((progress - 0.37) / 0.63) ** 1.33);
      if (e.type === 'clash') burst(light, e, u);
      else {
        if (progress < 0.55) showDanger(zones[e.side], e, reduced, max(0.001, progress / 0.55));
        moves[e.id](light, e, u, color);
        if (e.id === 3) snowflake(light, focus, u);
        if (e.hit && !reduced) fracture(light, e, focus, u);
      }
      if (!reduced) sparks(light, e, u, color);
      wave.age += dt;
      if (wave.age >= wave.life) waves.splice(i, 1);
    }
    light.finish();
    light.fill.finish();
  }
  function clear() {
    waves.length = 0;
    if (!zones) return;
    for (const obj of [...zones, light.fill.obj, light.obj, backdropFX]) {
      scene.remove(obj);
      obj.material.dispose();
      obj.geometry.dispose();
    }
    zones = light = backdropFX = null;
  }
  return { update, event, clear };
}
