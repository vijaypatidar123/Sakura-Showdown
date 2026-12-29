// Sakura Showdown character workshop. Each moving part is a single mesh assembled
// from lofts, armor inlays, ribbons and faceted forms in bone-local space.
import * as T from 'three';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const { PI, cos, sin, sqrt } = Math,
  tau = 2 * PI;
const black = 0x181729,
  ink = 0x29283d,
  seam = 0x484960,
  gold = 0xf3b65b,
  light = 0xffe7a0,
  red = 0xd7263c,
  snow = 0xfaf7ff,
  iron = 0x9396b0;
const palettes = [
  [0xb91b27, 0x681633, 0xff5022, 0x281a2c, 0x542d37, 0xe39261],
  [0xfff9ff, 0xa993c9, 0xff347c, 0x211e41, 0x353466, 0xffcca8],
  [0xd29332, 0x864127, 0xff931a, 0xb0a3a5, 0xfbe7da, 0x92482e],
  [0xf5f9ff, 0x315599, 0x29ccff, 0xc6cbee, 0xfefaff, 0xffd6bd],
  [0x7f31ca, 0x482878, 0xbd54ff, 0xe3d2ff, 0xfff5ff, 0xb96b42],
  [0x107460, 0x164043, 0x18ffc0, 0x76292c, 0xbd4b35, 0xffb787],
];
const axesY = V(0, 1, 0),
  axesZ = V(0, 0, 1);
const angle = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
const colors = new Map();
function paint(c) {
  if (!colors.has(c)) colors.set(c, new T.Color(c));
  return colors.get(c);
}
function cel(aura) {
  return new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    uniforms: {
      blink: { value: 0 },
      time: { value: 0 },
      air: { value: 0 },
      accent: { value: paint(aura) },
      power: { value: 0 },
      flash: { value: 0 },
      block: { value: 0 },
    },
    vertexShader: `
      attribute float trim;
      uniform float blink;
      varying vec3 vN,vTint,vEye;
      varying float vTrim;
      void main(){
        vec3 p=position;
        if(trim< -2.8 && trim> -3.3) p.y=mix(p.y,.099+.105*(abs(p.x)-.065),blink);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        vN=normalMatrix*normal;
        vTint=color;
        vEye=-mv.xyz;
        vTrim=trim;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec3 vN,vTint,vEye;
      varying float vTrim;
      uniform vec3 accent;
      uniform float power,flash,block;
      void main(){
        vec3 N=normalize(vN),V=normalize(vEye);
        if(dot(N,V)<0.) N=-N;
        vec3 L=vec3(-.44,.78,.447);
        float d=dot(N,L);
        float bright=smoothstep(.00,.15,d);
        float rim=1.-smoothstep(.035,.37,dot(N,V));
        float metal=clamp(vTrim,0.,1.);
        vec3 H=normalize(V+L);
        float shine=max(dot(N,H),0.);
        vec3 shade=mix(vec3(.41,.42,.64),vec3(.96,.891,.96),bright);
        vec3 c=vTint*shade*(.922+.229*d+.255*smoothstep(.605,.757,d));
        // Warm highlights above a blue-purple fill keep dark fabrics legible.
        vec3 bounce=vec3(.022,.013,.036)*(1.-bright)*(.6+.4*max(-N.y,0.));
        c+=bounce+vec3(1.,.82,.53)*pow(shine,36.)*(.018+metal*.482);
        c+=metal*(.17*smoothstep(.90,.968,shine)+.218*pow(.5+.5*N.y,12.))*mix(vTint,vec3(1.,.81,.7),.28);
        if(vTrim<-.5) {
          if(vTrim> -1.6) c=vTint*mix(vec3(.76,.53,.595),vec3(1.12,.986,.921),smoothstep(-.26,.21,d));
          else if(vTrim> -3.5) c=vTint*1.14;
          else c+=vTint*.22*pow(shine,8.)+vec3(.07,.045,.074)*smoothstep(.83,.877,shine);
        }
        float emissive=smoothstep(1.,2.,vTrim);
        c=mix(c,vTint*1.31+vec3(.036),emissive);
        float edge=rim*(.123+.226*max(N.y,0.)+.191*metal+power*.48);
        c+=edge*mix(vec3(.524,.578,.97),accent,.5);
        c+=accent*max(power-.7,0.)*(.43*rim+.39*emissive+.045*metal);
        c+=block*vec3(.21,.72,1.)*(.43*rim+.08*metal);
        c+=max(dot(N,vec3(.96,.22,-.13)),0.)*vec3(.137,.068,.048)*(.28+metal+.27*rim);
        // A hot edge catches the impact without bleaching faces or costume colours.
        c*=1.+flash*vec3(.61,.22,.16);
        c+=flash*vec3(1.,.235,.091)*(.017+.34*rim+.029*bright);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
}
function joint(parent, x = 0, y = 0, z = 0) {
  const n = new T.Group();
  parent.add(n);
  n.position.set(x, y, z);
  return n;
}
// Profiles run from bottom to top. Entries give height, half width, depth,
// fore/aft and lateral offsets. Interpolated normals keep the face soft.
class Parts {
  pos = [];
  indices = [];
  color = [];
  trim = [];
  v(p, c, finish = 0) {
    const rgb = paint(c);
    this.pos.push(p.x, p.y, p.z);
    this.color.push(rgb.r, rgb.g, rgb.b);
    this.trim.push(finish);
    return this.trim.length - 1;
  }
  form(rows, c, n = 10, m = 0, origin = null, q = null) {
    let base = this.trim.length;
    for (let j = 0; j < rows.length; j++) {
      const [y, xr, zr = xr, z = 0, x = 0] = rows[j];
      for (let i = 0; i < n; i++) {
        const a = (i * tau) / n;
        const point = V(x + xr * sin(a), y, z + zr * cos(a));
        if (q) point.applyQuaternion(q);
        if (origin) point.add(origin);
        const k = this.v(point, c, m),
          u = base + j * n + ((i + 1) % n);
        if (j) this.indices.push(k - n, u - n, k, k, u - n, u);
      }
    }
    const end = base + (rows.length - 1) * n;
    for (let i = 1; i < n - 1; i++)
      this.indices.push(base, base + i + 1, base + i, end, end + i, end + i + 1);
  }
  oval(x, y, z, a, b, d, c, m = 0, q = null, n = 10) {
    const rows = [];
    for (let i = -3; i <= 3; i++) {
      const u = (i * 1.55) / 3;
      rows.push([sin(u) * b, a * cos(u), d * cos(u)]);
    }
    this.form(rows, c, n, m, V(x, y, z), q);
  }
  bar(a, b, r1, r2, c, m = 0, n = 7) {
    const d = V(...b).sub(V(...a)),
      len = d.length();
    this.form(
      [
        [0, r1],
        [len, r2],
      ],
      c,
      n,
      m,
      V(...a),
      new T.Quaternion().setFromUnitVectors(axesY, d.normalize()),
    );
  }
  face(c, points, m = 0) {
    const start = this.trim.length;
    for (const p of points) this.v(V(...p), c, m);
    for (let i = 1; i < points.length - 1; i++) this.indices.push(start, start + i, start + i + 1);
  }
  // Curved, folded strips with a bevel. Used for hair locks, folds and tails.
  ribbon(sections, c, shine, side = 0, m = 0) {
    for (let j = 1; j < sections.length; j++) {
      const pts = ([x, y, z, w]) => [
        [x - w * cos(side), y, z + w * sin(side)],
        [x + w * cos(side), y, z - w * sin(side)],
        [x + w * 0.16 * sin(side), y + 0.003, z + w * 0.29 * cos(side)],
      ];
      const [a, b, k] = pts(sections[j - 1]),
        [u, v, l] = pts(sections[j]);
      this.face(c, [a, k, l, u], m);
      this.face(shine, [k, b, v, l], m);
    }
  }
  // A curved elliptical loft along a tapered Catmull-Rom spine. Parallel
  // transport across each ring keeps the tips smooth and the silhouette
  // coherent even where the lock sweeps over the crown and bends down.
  lock(knots, base, highlight, facing = 0, depth = 0.43) {
    const spine = new T.CatmullRomCurve3(knots.map(([x, y, z]) => V(x, y, z)));
    const count = 2 * knots.length,
      sides = 7;
    const axis = V(cos(facing), 0, -sin(facing)),
      up = V(),
      pt = V();
    const start = this.trim.length;
    for (let i = 0; i <= count; i++) {
      const u = i / count,
        q = u * (knots.length - 1),
        k = Math.min(knots.length - 2, Math.floor(q));
      const w = Math.max(0.00025, mix(knots[k][3], knots[k + 1][3], q - k));
      const center = spine.getPoint(u),
        dir = spine.getTangent(u);
      axis.addScaledVector(dir, -axis.dot(dir)).normalize();
      up.crossVectors(dir, axis).normalize();
      for (let j = 0; j < sides; j++) {
        const a = (j * tau) / sides;
        pt.copy(center)
          .addScaledVector(axis, w * cos(a))
          .addScaledVector(up, w * depth * sin(a));
        const n = this.v(pt, j === 1 || j === 5 ? highlight : base, -4);
        const next = start + i * sides + ((j + 1) % sides);
        if (i) this.indices.push(n - sides, next - sides, n, n, next - sides, next);
      }
    }
  }
  fabric(at, uCount, vCount, color, finish = 0) {
    for (let j = 0; j <= vCount; j++)
      for (let i = 0; i <= uCount; i++) {
        const u = i / uCount,
          v = j / vCount;
        const idx = this.v(V(...at(u, v)), typeof color === 'function' ? color(u, v) : color, finish);
        if (i && j) {
          const low = idx - uCount - 1;
          this.indices.push(low - 1, low, idx, low - 1, idx, idx - 1);
        }
      }
  }
  finish(parent, material) {
    const geo = new T.BufferGeometry();
    for (const [name, arr, k] of [
      ['position', this.pos, 3],
      ['color', this.color, 3],
      ['trim', this.trim, 1],
    ])
      geo.setAttribute(name, new T.Float32BufferAttribute(arr, k));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, material);
    parent.add(mesh);
    return mesh;
  }
}
function band(b, y, r, d, h, c, m = 0, z = 0) {
  b.form(
    [
      [y - h / 2, r, d, z],
      [y + h / 2, r, d, z],
    ],
    c,
    12,
    m,
  );
}
function disc(b, x, y, z, r, c, m = 1) {
  b.bar([x, y, z], [x, y, z + 0.012], r, r, c, m, 10);
}
function portrait(id, p) {
  const [coat, shade, glow, hair, glint, skin] = p;
  const b = new Parts(),
    elder = id === 2,
    lady = id % 2 === 1;
  const jaw = elder ? 0.127 : lady ? 0.078 : 0.096,
    eyes = [0xe88125, 0xdb2a64, 0x963810, 0x3684d8, 0x9644ea, 0x068265][id];
  b.form(
    [
      [-0.039, 0.019, 0.026, 0.089],
      [-0.023, jaw * 0.679, 0.074, 0.056],
      [0.016, jaw, 0.115, 0.026],
      [0.052, 0.129, 0.13, 0.017],
      [0.092, 0.146, 0.141, 0.009],
      [0.145, 0.151, 0.143, 0.004],
      [0.19, 0.153, 0.141, -0.004],
      [0.23, 0.146, 0.139, -0.01],
      [0.276, 0.124, 0.116, -0.023],
      [0.318, 0.064, 0.071, -0.029],
    ],
    skin,
    26,
    -1,
  );
  // Bridge, cupid's bow and shaded lower lip. The three swaggering fighters smile.
  for (const s of [-1, 1]) {
    b.face(
      skin,
      [
        [0, 0.044, 0.153],
        [s * 0.017, 0.062, 0.146],
        [0, 0.073, 0.176],
        [0, 0.132, 0.15],
      ],
      -1,
    );
    b.face(
      0xb16750,
      [
        [0, 0.052, 0.16],
        [s * 0.008, 0.059, 0.159],
        [0, 0.069, 0.172],
      ],
      -1,
    );
    const smile = id === 0 || id === 4 ? 0.014 : id === 5 ? 0.009 : 0;
    b.face(
      0x732d34,
      [
        [0, 0.029, 0.153],
        [s * 0.019, 0.028, 0.152],
        [s * 0.044, 0.028 + smile, 0.14],
        [s * 0.019, 0.021, 0.152],
        [0, 0.021, 0.153],
      ],
      -2,
    );
    if (smile > 0.01)
      b.face(
        0xfff8cc,
        [
          [0, 0.027, 0.154],
          [s * 0.018, 0.026, 0.154],
          [s * 0.038, 0.029 + smile, 0.143],
          [s * 0.016, 0.018, 0.152],
          [0, 0.017, 0.153],
        ],
        -2,
      );
    b.oval(s * 0.145, 0.084, -0.007, 0.027, 0.044, 0.026, skin, -1, angle(0, 0.16 * s, 0.28 * s));
    b.oval(s * 0.165, 0.084, 0.001, 0.012, 0.021, 0.015, 0xc77a61, -1);
    b.bar([s * 0.165, 0.057, -0.007], [s * 0.165, 0.032, -0.007], 0.008, 0.013, gold, 1);
    b.oval(s * 0.166, 0.026, -0.007, 0.013, 0.016, 0.013, id === 5 ? light : gold, 1);
    const eyeH = elder ? 0.013 : lady ? 0.021 : 0.0165,
      ang = (id === 5 ? 0.065 : 0.179) + (id === 4 ? 0.113 : 0);
    const at = (x, y, d) => [
      s * x,
      0.107 + (x - 0.064) * ang + y,
      0.014 + 0.143 * sqrt(1 - Math.min(0.989, (x / 0.151) ** 2)) + d,
    ];
    function plate(shape, c, d, offset = 0) {
      b.face(
        c,
        shape.map(([x, y]) => at(x, eyeH * y + offset, d)),
        -3,
      );
    }
    // Almond-shaped lids on curved sockets; the shader blinks the entire eye surface.
    const outer = [
      [0.019, -0.07],
      [0.044, 1.09],
      [0.084, 1.32],
      [0.13, 1.45],
      [0.113, 0.19],
      [0.091, -0.89],
      [0.054, -1],
      [0.035, -0.64],
    ];
    plate(outer, black, 0.002);
    plate(
      [
        [0.023, -0.09],
        [0.047, 0.73],
        [0.078, 0.89],
        [0.11, 0.68],
        [0.1, -0.14],
        [0.086, -0.79],
        [0.054, -0.911],
        [0.036, -0.57],
      ],
      snow,
      0.0047,
    );
    const iris = lady ? 0.018 : 0.0145;
    function eyeOval(x, y, rx, ry, c, d) {
      const points = [];
      for (let k = 0; k < 14; k++)
        points.push(at(x + rx * cos((k * tau) / 14), y + ry * sin((k * tau) / 14), d));
      b.face(c, points, -3);
    }
    eyeOval(0.063, 0, iris * 1.08, eyeH, black, 0.008);
    eyeOval(0.063, -0.001, iris * 0.83, eyeH * 0.83, eyes, 0.0096);
    eyeOval(0.063, 0.004, iris * 0.462, eyeH * 0.651, black, 0.011);
    eyeOval(0.059, 0.009, 0.005, 0.005, snow, 0.013);
    eyeOval(0.069, -0.009, 0.003, 0.0027, 0xffe8bb, 0.0129);
    b.face(
      elder ? 0xc5bdb6 : id === 3 ? 0x5b5178 : black,
      [
        [0.021, 0.136],
        [0.019, 0.143],
        [0.092, 0.171],
        [0.129, 0.172],
        [0.093, 0.161],
        [0.045, 0.139],
      ].map(([x, y]) => at(x, y - 0.107, 0.005)),
      -2,
    );
    if (lady)
      plate(
        [
          [0.085, 1],
          [0.123, 1.17],
          [0.143, 1.76],
          [0.113, 0.602],
        ],
        black,
        0.0051,
      );
    if (id === 0)
      b.face(
        red,
        [
          at(0.125, -0.011, 0.004),
          at(0.106, -0.027, 0.006),
          at(0.092, -0.061, 0.003),
          at(0.12, -0.032, 0.004),
        ],
        -2,
      );
    if (id === 4 && s < 0) {
      b.bar([-0.049, 0.079, 0.176], [-0.134, 0.114, 0.113], 0.005, 0.009, glow, 2);
      b.bar([-0.134, 0.114, 0.113], [-0.17, 0.164, 0.022], 0.012, 0.019, glow, 2);
      b.bar([-0.17, 0.164, 0.025], [-0.16, 0.13, -0.063], 0.021, 0.016, ink, 0.67);
    }
  }
  b.oval(0, 0.212, -0.044, 0.173, 0.155, 0.167, hair, -4, null, 16);
  b.oval(0, 0.134, -0.083, 0.165, 0.153, 0.129, hair, -4, null, 14);
  if (elder) {
    b.form(
      [
        [-0.063, 0.044, 0.049, 0.068],
        [-0.017, 0.132, 0.107, 0.043],
        [0.046, 0.153, 0.129, 0.013],
        [0.067, 0.146, 0.12, 0.009],
      ],
      hair,
      14,
    );
    b.bar([-0.04, 0.022, 0.153], [0.04, 0.022, 0.153], 0.006, 0.006, black);
    for (let s of [-1, 1])
      b.ribbon(
        [
          [0, 0.061, 0.152, 0.019],
          [s * 0.049, 0.045, 0.162, 0.033],
          [s * 0.109, 0.012, 0.123, 0],
        ],
        glint,
        hair,
      );
  }
  // Layered hair follows the reference silhouettes, including the cropped
  // bob, swept undercut, high knot and the two broad, tied buns.
  for (const s of [-1, 1]) {
    if (id === 5) {
      b.oval(s * 0.163, 0.298, -0.108, 0.099, 0.107, 0.1, hair, -4);
      for (let i = -2; i <= 2; i++) {
        const x = 0.17 + i * 0.038,
          r = sqrt(0.011 - (x - 0.17) ** 2);
        b.lock(
          [
            [s * x, 0.27, -0.115 - r, 0.012],
            [s * x, 0.306 + r, -0.119, 0.034],
            [s * x, 0.31, -0.102 + r, 0.029],
            [s * x, 0.231, -0.068, 0.011],
          ],
          hair,
          glint,
          0.26 * s,
        );
      }
      b.bar([s * 0.095, 0.271, -0.13], [s * 0.311, 0.36, -0.096], 0.006, 0.005, gold, 1);
      b.bar([s * 0.105, 0.288, -0.17], [s * 0.292, 0.326, -0.039], 0.006, 0.005, gold, 1);
      b.bar([s * 0.224, 0.266, -0.035], [s * 0.222, 0.116, -0.044], 0.005, 0.008, gold, 1);
      b.oval(s * 0.222, 0.108, -0.044, 0.016, 0.031, 0.015, gold, 1);
    }
    const len = id === 1 ? 0.112 : lady ? 0.077 : 0;
    if (!elder && id !== 4) {
      b.lock(
        [
          [s * 0.069, 0.302, 0.063, 0.037],
          [s * 0.134, 0.209, 0.113, 0.051],
          [s * 0.145, 0.122, 0.066, 0.031],
          [s * 0.132, 0.045 - len, 0.09, 0],
        ],
        hair,
        glint,
        s * 0.78,
      );
      b.lock(
        [
          [s * 0.091, 0.29, 0.051, 0.022],
          [s * 0.159, 0.187, 0.066, 0.026],
          [s * 0.17, 0.125, 0.044, 0.023],
          [s * 0.181, 0.033 - len, 0.057, 0],
        ],
        hair,
        glint,
        s * 0.97,
      );
    }
    for (let i = id === 4 ? 2 : 0; i < 5; i++) {
      const a = s * (i * 0.326 + 1.3),
        x = sin(a),
        z = cos(a);
      const extent = id === 1 ? 0.185 : elder ? 0.155 : 0.179,
        tip = id === 1 ? -0.063 - 0.012 * i : 0.031 + cos(i) * 0.047;
      b.lock(
        [
          [x * 0.019, 0.319, -0.024, 0.019],
          [x * 0.153, 0.266, z * 0.174 - 0.029, 0.062],
          [x * 0.176, 0.152, z * 0.165 - 0.027, 0.064],
          [x * extent, tip + 0.051, z * 0.204 - 0.059, 0.039],
          [x * (extent + 0.017), tip, z * 0.204 - 0.114, 0.001],
        ],
        hair,
        glint,
        a,
      );
    }
  }
  if (!elder) {
    const offset = [0.029, 0.034, 0, 0.114, 0.138, -0.089][id];
    const fringe = [0.135, 0.132, 0.133, 0.157, 0.161, 0.142][id];
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.037,
        z = 0.16 - 0.0059 * i * i;
      const tip = x - offset * 0.399 + 0.016 * sin(i * 2.7);
      b.lock(
        [
          [offset * 0.61, 0.328, -0.008, 0.025],
          [x * 0.48 + offset * 0.611, 0.313, 0.089, 0.05],
          [x, 0.237, z, 0.047],
          [x - offset * 0.164, 0.177, z + 0.024, 0.023],
          [tip, fringe + 0.04 * Math.abs(sin(i * 2.213)) + 0.004 * i * i, z + 0.016, 0.001],
        ],
        hair,
        glint,
        x * 3.68,
        0.456,
      );
    }
  }
  if (id === 4) {
    for (let i = -4; i <= 4; i++) {
      const x = 0.039 * i;
      b.lock(
        [
          [x * 0.722, 0.219, 0.026, 0.027],
          [x, 0.287, 0.048, 0.039],
          [x * 1.07, 0.383, 0.084 + 0.054 * cos(i), 0.052],
          [x * 0.906 - 0.033, 0.473 - 0.022 * Math.abs(i), 0.061 + 0.083 * cos(i * 0.7), 0.024],
          [x * 0.651 - 0.097, 0.504 - 0.023 * Math.abs(i), -0.026 + 0.105 * sin(i * 0.72), 0.0005],
        ],
        hair,
        glint,
        0.56 * i,
      );
    }
    b.oval(-0.166, 0.13, 0.038, 0.034, 0.054, 0.039, black, 0.71);
    b.oval(-0.187, 0.13, 0.038, 0.019, 0.04, 0.029, glow, 2);
    b.bar([-0.19, 0.131, 0.048], [-0.136, 0.14, 0.119], 0.013, 0.009, glow, 2);
    b.bar([-0.166, 0.08, -0.046], [-0.179, 0.176, 0.021], 0.009, 0.018, gold, 0.54);
  }
  if (id === 0 || id === 4 || elder) {
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.43,
        offset = id === 4 ? -0.1 : 0;
      const apex = elder ? 0.322 : id === 0 ? 0.358 : 0.389;
      b.lock(
        [
          [0.124 * sin(a), 0.243, 0.114 * cos(a) - 0.023, 0.027],
          [0.149 * sin(a), 0.303, 0.113 * cos(a) - 0.047, 0.048],
          [0.173 * sin(a) + offset * 0.5, apex + 0.045 * cos(i * 2.71), -0.132 + 0.054 * cos(a), 0.049],
          [
            sin(a) * 0.203 + offset,
            apex + 0.027 * cos(i * 2.53),
            (id === 4 ? -0.219 : -0.291) + 0.088 * sin(i * 2.11),
            0,
          ],
        ],
        hair,
        glint,
        a,
      );
    }
    if (elder) {
      for (let i = -2; i <= 2; i++) {
        const x = i * 0.052;
        b.lock(
          [
            [x, 0.207, 0.132 - x * x * 2, 0.018],
            [x, 0.298, 0.121 - x * x, 0.037],
            [x * 0.81, 0.345, -0.015, 0.049],
            [x * 0.459, 0.354, -0.164, 0.008],
          ],
          glint,
          hair,
          x * 5,
        );
      }
    }
  }
  if (elder) {
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.022;
      b.lock(
        [
          [x, 0.028, 0.141, 0.016],
          [x, -0.009, 0.151, 0.026],
          [x * 0.692, -0.04, 0.155, 0.014],
          [x * 0.6, -0.088 + Math.abs(i) * 0.008, 0.129, 0.0001],
        ],
        hair,
        glint,
        x * 6,
      );
    }
  }
  if (id === 1) {
    // Faceted fox half-mask high on the temple.
    const maskStart = b.pos.length;
    const A = [0.166, 0.178, 0.16],
      B = [0.06, 0.281, 0.143],
      C = [0.202, 0.332, 0.054],
      D = [0.242, 0.23, 0.079],
      E = [0.175, 0.268, 0.157];
    b.face(snow, [A, B, E]);
    b.face(0xffeddf, [B, C, E]);
    b.face(0xd7d9f5, [C, D, E]);
    b.face(snow, [A, D, E]);
    b.face(snow, [B, [0.033, 0.408, 0.085], [0.142, 0.304, 0.096]]);
    b.face(red, [
      [0.046, 0.382, 0.099],
      [0.082, 0.298, 0.139],
      [0.123, 0.302, 0.112],
    ]);
    b.face(snow, [C, [0.255, 0.405, 0.004], D]);
    b.face(red, [
      [0.212, 0.318, 0.054],
      [0.248, 0.38, 0.027],
      [0.234, 0.293, 0.071],
    ]);
    b.bar([0.096, 0.267, 0.161], [0.169, 0.226, 0.168], 0.012, 0.006, red, 1);
    b.bar([0.177, 0.228, 0.165], [0.232, 0.261, 0.111], 0.007, 0.013, red, 1);
    b.oval(0.168, 0.18, 0.164, 0.014, 0.01, 0.01, black);
    for (let i = maskStart; i < b.pos.length; i += 3) {
      const x = b.pos[i],
        z = b.pos[i + 2];
      b.pos[i] = -x - 0.371 * (z - 0.093);
      b.pos[i + 2] = z - 0.26 * (x - 0.168);
    }
  }
  return b;
}

function tiedHair(id, [coat, shade, glow, hair, glint]) {
  const b = new Parts(),
    long = id === 3;
  if (id !== 0 && !long && id !== 2) return;
  b.bar([0, 0, 0.018], [0, 0.061, -0.105], 0.064, 0.067, id === 0 ? red : gold, 1);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.043,
      z = (i % 2) * 0.04;
    b.lock(
      [
        [0, 0.036, -0.066, 0.044],
        [x * 0.74, 0.151 + z, -0.191, 0.07],
        [x, 0.088, -0.368 + z, 0.072],
        long ? [x, -0.25, -0.487 + z, 0.062] : [x * 1.47, -0.14 + z, -0.539 + z, 0.008],
        long ? [x * 1.5, -0.674 + z, -0.593 - z, 0.038] : [x * 1.6, -0.173 + z, -0.572, 0.001],
        long ? [x, -0.897 + z, -0.662, 0.001] : [x * 1.62, -0.175 + z, -0.574, 0.001],
      ],
      hair,
      glint,
      i * 0.9,
    );
  }
  if (long)
    for (const s of [-1, 1]) {
      b.oval(s * 0.119, 0.035, -0.064, 0.12, 0.069, 0.045, shade, 0.3, angle(0, s * 0.24, s * 0.52));
      b.ribbon(
        [
          [s * 0.123, 0.021, -0.1, 0.026],
          [s * 0.161, -0.14, -0.279, 0.045],
          [s * 0.146, -0.484, -0.49, 0.023],
          [s * 0.225, -0.637, -0.56, 0],
        ],
        shade,
        0x6085db,
      );
    }
  return b;
}
function armor(id, p, side) {
  const [coat, shade, glow, , , skin] = p;
  const b = new Parts();
  // Curved ribcage over a narrower abdomen, neck and high raised collar.
  b.form(
    [
      [-0.079, 0.159, 0.115],
      [0.029, 0.193, 0.139],
      [0.155, 0.144, 0.111],
      [0.254, 0.169, 0.134],
      [0.389, 0.235, 0.149],
      [0.46, 0.243, 0.13],
      [0.507, 0.19, 0.122],
      [0.552, 0.096, 0.076],
    ],
    id === 2 ? skin : ink,
    14,
  );
  b.form(
    [
      [0.053, 0.168, 0.147],
      [0.17, 0.152, 0.121],
      [0.303, 0.207, 0.145],
      [0.385, 0.239, 0.169],
      [0.45, 0.236, 0.144],
      [0.519, 0.161, 0.12],
    ],
    black,
    12,
    0.32,
  );
  for (let i = 0; i < 3; i++) {
    const h = 0.146 + i * 0.054,
      w = 0.173 + i * 0.019;
    b.face(ink, [
      [-w, h + 0.036, 0.041],
      [0, h, 0.135 + i * 0.009],
      [0, h + 0.046, 0.14 + i * 0.009],
      [-w, h + 0.082, 0.047],
    ]);
    b.face(seam, [
      [w, h + 0.036, 0.041],
      [0, h, 0.135 + i * 0.009],
      [0, h + 0.046, 0.14 + i * 0.009],
      [w, h + 0.082, 0.047],
    ]);
  }
  b.form(
    [
      [0.447, 0.196, 0.149],
      [0.504, 0.154, 0.128],
      [0.603, 0.092, 0.09],
    ],
    skin,
  );
  b.form(
    [
      [0.45, 0.165, 0.128],
      [0.54, 0.127, 0.123],
      [0.584, 0.145, 0.127],
    ],
    id === 4 ? gold : shade,
    12,
  );
  band(b, 0.577, 0.146, 0.13, 0.012, id === 4 ? light : gold, 0.7);
  if (id === 4) {
    b.oval(0, 0.485, -0.13, 0.316, 0.164, 0.176, coat);
    b.oval(0, 0.543, -0.124, 0.222, 0.109, 0.135, gold);
    b.oval(0, 0.558, -0.124, 0.186, 0.089, 0.107, shade);
  }
  for (let s of [-1, 1]) {
    // Half-open jackets and the articulated chest harness.
    const cloth = id === 1 || id === 2 || id === 5 ? ink : coat;
    b.form(
      [
        [0.056, 0.051, 0.118, 0, s * 0.142],
        [0.221, 0.049, 0.112, 0, s * 0.15],
        [0.355, 0.085, 0.145, 0, s * 0.17],
        [0.457, 0.101, 0.149, 0, s * 0.157],
        [0.538, 0.07, 0.108, 0, s * 0.136],
      ],
      cloth,
      10,
    );
    b.bar(
      [s * 0.125, 0.089, 0.124],
      [s * 0.089, 0.502, 0.14],
      0.011,
      0.024,
      id === 1 ? glow : gold,
      id === 1 ? 2 : 0.7,
    );
    b.bar([s * 0.216, 0.452, 0.096], [s * 0.117, 0.484, 0.121], 0.04, 0.033, ink, 0.7);
    b.bar([0, 0.277, 0.16], [s * 0.191, 0.313, 0.104], 0.009, 0.006, glow, 2);
    b.bar([s * 0.113, 0.099, 0.089], [s * 0.182, 0.354, -0.121], 0.027, 0.036, black, 0.4);
    b.bar([s * 0.202, 0.436, -0.103], [s * 0.083, 0.266, -0.15], 0.011, 0.011, gold, 0.5);
    b.face(id === 2 ? ink : cloth, [
      [s * 0.237, 0.405, -0.065],
      [s * 0.209, 0.295, -0.078],
      [0, 0.253, -0.156],
      [0, 0.473, -0.157],
      [s * 0.161, 0.511, -0.129],
    ]);
    b.face(cloth, [
      [0, 0.254, -0.156],
      [s * 0.222, 0.315, -0.072],
      [s * 0.186, 0.103, -0.07],
      [0, 0.08, -0.146],
    ]);
    b.bar([s * 0.068, 0.248, -0.158], [s * 0.158, 0.197, -0.121], 0.006, 0.007, glow, 2);
  }
  b.form(
    [
      [0.297, 0.066, 0.153],
      [0.387, 0.115, 0.174],
      [0.476, 0.111, 0.143],
    ],
    id === 5 ? coat : ink,
    10,
    0.6,
  );
  for (const s of [-1, 1]) {
    disc(b, 0, 0.37, s * 0.174, 0.082, ink, 0.81);
    disc(b, 0, 0.37, s > 0 ? 0.19 : -0.181, 0.064, gold, 1);
    disc(b, 0, 0.37, s > 0 ? 0.198 : -0.188, 0.053, black, 0.31);
    disc(b, 0, 0.37, s > 0 ? 0.205 : -0.193, 0.04, glow, 2);
    disc(b, 0, 0.37, s > 0 ? 0.211 : -0.2, 0.017, snow, 2);
  }
  b.form(
    [
      [-0.064, 0.213, 0.139],
      [0.007, 0.224, 0.164],
      [0.089, 0.201, 0.147],
      [0.114, 0.184, 0.14],
    ],
    shade,
  );
  band(b, 0.071, 0.224, 0.164, 0.056, ink, 0.5);
  band(b, 0.079, 0.228, 0.17, 0.038, side === 0 ? red : 0x275bc0, 0.37);
  for (let i = -1; i <= 1; i++)
    b.oval(0.036 * i, 0.079, 0.175, 0.034, 0.035, 0.025, i === 0 ? gold : red, 0.35);
  // The compressed waist, wider sternum and corset hem are baked into every
  // overlaid panel to avoid hovering fasteners.
  for (let k = 0; k < b.pos.length; k += 3) {
    const y = b.pos[k + 1],
      lady = id % 2;
    const es = Math.exp(-(((y - 0.176) / 0.119) ** 2)),
      chest = Math.exp(-(((y - 0.369) / 0.126) ** 2));
    b.pos[k] *= 1 - (lady ? 0.236 : 0.154) * es + chest * (id === 2 ? 0.16 : 0.072);
    b.pos[k + 2] *= 1 - 0.128 * es + chest * (lady ? 0.149 : 0.103);
    if (y > 0.288 && y < 0.477 && Math.abs(b.pos[k]) > 0.077)
      b.pos[k + 1] += 0.037 * (Math.abs(b.pos[k]) - 0.089) * 6 * chest;
  }
  const sash = (u, t, d = 0) => {
    const a = u * tau;
    const dy = 0.07 + t * 0.031 + sin(a * 14) * 0.006;
    return [(0.224 + d) * sin(a), dy + 0.03 * sin(a - 0.26), (0.173 + d) * cos(a)];
  };
  b.fabric(sash, 58, 3, red);
  b.fabric((u, t) => sash(u, 0.207 + 0.208 * t, 0.004), 58, 2, 0xff5856, 0.411);
  for (const s of [-1, 1]) {
    b.bar([s * 0.057, 0.065, 0.181], [s * 0.161, 0.049, 0.14], 0.017, 0.011, red);
    b.bar([s * 0.161, 0.049, 0.14], [s * 0.19, -0.036, 0.14], 0.011, 0.014, gold, 0.68);
    b.bar([s * 0.19, -0.036, 0.14], [s * 0.209, -0.164, 0.131], 0.016, 0.029, red);
  }
  // Small matching shrine bells are visible even from three-quarter view.
  const bellStart = b.pos.length;
  b.bar([0.036, 0.071, 0.187], [0.067, 0.006, 0.201], 0.016, 0.011, red);
  b.oval(0.067, -0.014, 0.201, 0.06, 0.061, 0.057, gold, 1);
  b.bar([0.067, -0.023, 0.201], [0.067, -0.015, 0.201], 0.063, 0.063, light, 1, 10);
  b.bar([0.066, -0.008, 0.261], [0.067, -0.057, 0.244], 0.005, 0.004, black);
  b.oval(0.066, -0.007, 0.257, 0.009, 0.009, 0.009, black);
  for (let k = bellStart; k < b.pos.length; k += 3) {
    b.pos[k] = -0.069 - 0.917 * b.pos[k];
    b.pos[k + 1] += 0.036;
  }
  return b;
}
// Lobed ginkgo and feather designs are built on the garment, so the
// embroidery moves with the drape. No screen-aligned emblems are needed.
function brocade(b, at, id, u, v, size, tilt = 0) {
  const paint = id === 3 ? 0x86b6ff : id === 1 ? red : gold;
  const p = (x, y) =>
    at(u + size * (x * cos(tilt) - y * sin(tilt)), v + size * (x * sin(tilt) + y * cos(tilt)), 0.006);
  if (id === 5) {
    for (let j = 0; j < 9; j++) {
      const leaf = (a) => p(sin(a) * 0.764, -cos(a) * 0.613);
      b.face(paint, [p(0, 0), leaf(-1.24 + 0.276 * j), leaf(-1.24 + 0.276 * (j + 0.91))], 0.73);
    }
    b.face(light, [p(0, 0.031), p(-0.074, 0.398), p(0.025, 0.23)], 0.87);
  } else if (id === 3) {
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3,
        c = cos(a),
        s = sin(a);
      b.face(paint, [p(-s * 0.074, c * 0.074), p(0.68 * c, 0.68 * s), p(s * 0.074, -c * 0.074)], 0.66);
      for (const k of [-1, 1])
        b.face(paint, [
          p(0.29 * c, 0.29 * s),
          p(0.4 * c - s * k * 0.19, 0.4 * s + c * k * 0.19),
          p(0.39 * c, 0.39 * s),
        ]);
    }
  } else if (id === 1) {
    b.face(paint, [p(-0.96, -0.34), p(-0.23, -0.041), p(0, 0.425)]);
    b.face(paint, [p(0.96, -0.34), p(0.23, -0.041), p(0, 0.425)]);
    b.face(paint, [p(-0.483, 0.239), p(0.044, -0.58), p(0.236, 0.19)]);
  } else {
    b.face(paint, [
      p(-0.438, 0.469),
      p(-0.512, 0.219),
      p(-0.118, -0.112),
      p(-0.163, -0.536),
      p(0.041, -0.323),
      p(0.062, -0.083),
    ]);
    b.face(paint, [p(-0.419, 0.405), p(0.106, 0.16), p(0.426, -0.238), p(0.394, 0.198), p(0.106, 0.424)]);
  }
}
function flags(id, p, s) {
  const [coat, shade, glow] = p,
    b = new Parts();
  // Each skirt panel starts at its belt loop and flares as it falls.
  const length = [0.381, 0.698, 0.652, 0.849, 0.286, 0.791][id];
  const hemming = id === 1 ? red : id === 3 ? 0x719dda : gold;
  const base = id === 2 ? 0xca812e : coat;
  const at = (u, t, d = 0) => {
    if (id === 1) {
      const w = sin(t * PI * 2 + s * 0.94) * 0.109;
      const dx = 0.153 + 0.036 * t + w,
        twist = t * 3.596 + s * 0.934;
      return [
        s * (dx + 0.089 * (u - 0.5) * 2 * cos(twist) + d),
        0.071 - length * t - 0.064 * t * t * (u - 0.5),
        -0.015 - 0.447 * t - 0.147 * t * t - 0.114 * sin(t * PI) + 0.087 * (u - 0.5) * sin(twist) * 2 - d,
      ];
    }
    const a = 0.98 + (PI - 0.98) * u;
    const wave = 0.027 * sin(u * 16 + t * 3 + s) + 0.011 * cos(23 * u);
    const z = (0.172 + 0.239 * t) * cos(a) - (0.081 + 0.241 * t * t) * t;
    const x = (0.231 + 0.079 * t + 0.116 * t * t) * sin(a) + wave * t;
    const y =
      0.085 -
      length * t * (0.968 + 0.057 * sin(2.63 * u + s) + 0.048 * u - 0.131 * (1 - u) ** 4) +
      0.052 * t * t * sin(u * 6.69);
    return [s * (x + sin(a) * d), y, z + cos(a) * d];
  };
  b.fabric(at, 22, 14, (u, v) => (id === 1 && v > 0.953 ? red : id === 3 && u > 0.758 ? 0xdadff8 : base));
  b.fabric((u, t) => at(u, 0.932 + t * 0.036, 0.002), 22, 2, hemming, 0.72);
  b.fabric((u, t) => at(u, 0.984 + t * 0.016, 0.002), 22, 1, shade);
  if (id === 1) {
    brocade(b, at, 1, 0.476, 0.794, 0.176, 0.438);
    b.fabric((u, t) => at(u * 0.074, t, 0.003), 2, 14, red);
  } else {
    b.fabric((u, t) => at(u * 0.036, t, 0.004), 2, 16, hemming, 0.66);
    b.fabric((u, t) => at(0.952 + u * 0.038, t, 0.004), 2, 16, shade, 0.33);
    const n = id === 5 || id === 3 ? 5 : 2;
    for (let i = 0; i < n; i++)
      brocade(
        b,
        at,
        id,
        0.151 + 0.143 * i,
        0.679 + 0.109 * sin(i * 3.79 + s),
        i % 2 ? 0.145 : 0.182,
        i * 0.556 + s * 0.711,
      );
  }
  // Separately wrapped overskirt and armor lames visible in profile.
  if (id === 0 || id === 2 || id === 3 || id === 5) {
    for (let i = 0; i < (id === 5 ? 1 : 3); i++) {
      const lame = (u, t, d = 0) => {
        const a = 0.604 + 1.573 * u;
        const r = 0.239 + 0.027 * i + t * 0.087 + d;
        return [
          s * r * sin(a),
          0.106 - i * 0.075 - 0.116 * t + 0.052 * cos(a) - 0.087 * u,
          r * 0.821 * cos(a) - 0.044,
        ];
      };
      b.fabric(lame, 14, 4, id === 3 ? shade : id === 5 ? coat : ink, 0.396);
      b.fabric((u, t) => lame(u, 0.851 + 0.147 * t, 0.004), 14, 1, gold, 0.74);
      b.fabric((u, t) => lame(0.009 + u * 0.035, t, 0.004), 2, 5, shade, 0.483);
      b.oval(...lame(0.204, 0.332, 0.008), 0.012, 0.012, 0.012, glow, 1.68, null, 6);
    }
  }
  return b;
}
function scarf(id, p) {
  const [coat, shade] = p,
    b = new Parts();
  for (const s of [-1, 1]) {
    const at = (u, t, d = 0) => {
      const span = 0.165 + 0.144 * t,
        mantle = 0.031 * sin(u * 13.46 - t * 3.7);
      return [
        s * (0.018 + span * u + 0.099 * sin(PI * t) + d),
        0.087 - 0.258 * t - 0.053 * cos(5 * t + s) + (0.064 - 0.392 * t) * u + mantle,
        -0.031 - t * (0.729 + s * 0.148) - u * 0.069 + 0.065 * cos(6 * u) * t - d,
      ];
    };
    b.fabric(at, 23, 15, (u, t) => (t > 0.768 ? coat : 0xce1e31));
    b.fabric((u, t) => at(0.854 + 0.024 * u, t, 0.004), 3, 13, 0xfa9060, 0.5);
    b.fabric((u, t) => at(0.942 + 0.058 * u, t, 0.003), 2, 16, shade);
    brocade(b, at, 0, 0.666, 0.567, 0.186);
  }
  return b;
}

function lowerBody(id, p, s) {
  const [coat, shade, glow] = p;
  const thigh = new Parts(),
    shin = new Parts(),
    boot = new Parts();
  const loose = [0.77, 0.14, 0.9, 0.32, 1, 0.93][id],
    dark = [0x352331, 0x1f1d39, 0x35293a, 0x192860, 0x211835, 0x29213d][id];
  // Pleated hakama and tapering leggings. Profile and seam curves continue
  // past the knee joint so there is no break in the silhouette in a crouch.
  const x = (y) => 0.004 * s * sin(y * 9);
  function cut(y) {
    const u = clamp(-y / 0.454);
    return (
      0.136 - 0.059 * u + 0.006 * sin(u * PI * 1.8) + loose * (0.004 + 0.051 * Math.abs(sin(PI * u)) ** 1.8)
    );
  }
  function pants(u, v, d = 0.0) {
    const a = u * tau;
    const y = -0.449 * v + 0.012 * cos(3 * a) * v;
    const fold = (0.0036 + 0.006 * loose) * sin(PI * v) * cos(a * 8 + v);
    const drape = (0.004 + 0.004 * loose) * sin(PI * v) * cos(v * PI * 8 + cos(a) * 2.4);
    const r = cut(y) + fold + drape + d;
    return [x(y) + sin(a) * r, y, cos(a) * (r + 0.009) + 0.019 * sin(PI * v)];
  }
  thigh.fabric(pants, 24, 20, (u, v) => (v > 0.912 ? ink : dark));
  thigh.oval(0, -0.048, 0, 0.139, 0.081, 0.134, dark);
  thigh.oval(0, -0.427, 0.005, 0.084, 0.078, 0.09, dark);
  function seamline(u, v, width, h, c, offset = 0.005) {
    thigh.fabric((i, j) => pants(u + width * i, v + j * h, offset), 5, 6, c, 0.52);
  }
  const side = s > 0 ? 0.15 : 0.73;
  seamline(side, 0.061, 0.093, 0.663, id === 0 ? 0x61332d : id === 4 ? shade : ink);
  seamline(side + 0.021, 0.063, 0.01, 0.47, id === 4 ? glow : gold, 0.008);
  for (let i = 0; i < 3; i++)
    seamline(side + 0.024, 0.367 + 0.046 * i, 0.048, 0.022, i === 2 ? glow : gold, 0.009);
  if (id === 1 || id === 4 || id === 0) {
    const pos = id === 4 ? 0.564 : 0.319;
    for (const k of [0, 0.128]) {
      thigh.fabric((u, v) => pants(u, pos + k + v * 0.057 + 0.024 * sin(tau * u), 0.007), 24, 2, black);
      thigh.fabric(
        (u, v) => pants(u, pos + k + 0.048 + v * 0.011 + 0.024 * sin(tau * u), 0.008),
        24,
        2,
        id === 1 ? red : seam,
      );
    }
    thigh.bar(
      [s * (cut(-0.145) + 0.011), -0.14, 0.022],
      [s * (cut(-0.255) + 0.011), -0.255, 0.026],
      0.032,
      0.025,
      ink,
      0.58,
    );
  }
  // Tapered calf and separated knee shell, leaving the Achilles and ankle narrow.
  const guard = [0x891e29, 0x34334c, 0x403443, 0x233f80, 0x362253, 0x212639][id];
  shin.oval(0, 0.004, 0, 0.085, 0.085, 0.092, dark);
  shin.form(
    [
      [-0.469, 0.048, 0.062, -0.008],
      [-0.402, 0.058, 0.064, -0.011],
      [-0.359, 0.059, 0.07, -0.012],
      [-0.301, 0.065, 0.078, -0.019],
      [-0.218, 0.08, 0.095, -0.021],
      [-0.167, 0.088, 0.1, -0.019],
      [-0.119, 0.088, 0.094, -0.012],
      [-0.073, 0.078, 0.083, -0.007],
      [0, 0.078, 0.084],
    ],
    id === 3 ? 0xf3faff : dark,
    16,
  );
  const knee = (u, v, d = 0) => {
    const a = (u - 0.5) * 2.98;
    const y = 0.055 - 0.411 * v - 0.047 * Math.abs(sin(a)) * (1 - 0.45 * v);
    const r = 0.067 + 0.029 * (1 - v) + 0.012 * sin(v * PI * 1.69) + d;
    return [sin(a) * r, y, cos(a) * (r + 0.019) + 0.011 * (1 - v) - 0.01 * v];
  };
  shin.fabric(knee, 12, 10, guard, 0.34);
  shin.fabric((u, v) => knee(0.107 + u * 0.786, v * 0.18, 0.006), 14, 6, id === 4 ? 0x71339c : guard, 0.81);
  shin.fabric((u, v) => knee(u, 0.021 + v * 0.047, 0.006), 16, 2, gold, 0.89);
  for (const a of [0.196, 0.775]) {
    shin.fabric((u, v) => knee(a + 0.028 * u, 0.217 + v * 0.621, 0.008), 3, 9, glow, 2);
    shin.fabric((u, v) => knee(a + 0.043 * u, 0.769 + v * 0.158, 0.006), 3, 4, gold, 0.87);
  }
  shin.fabric(
    (u, v) => knee(0.352 + 0.306 * u, 0.146 + v * 0.606, 0.005),
    5,
    8,
    id === 0 ? coat : black,
    0.55,
  );
  shin.face(
    gold,
    [
      knee(0.5, 0.354, 0.019),
      knee(0.612, 0.269, 0.016),
      knee(0.5, 0.166, 0.018),
      knee(0.388, 0.269, 0.016),
    ],
    1,
  );
  shin.face(
    glow,
    [
      knee(0.5, 0.319, 0.022),
      knee(0.565, 0.262, 0.024),
      knee(0.5, 0.202, 0.021),
      knee(0.431, 0.262, 0.023),
    ],
    2,
  );
  band(shin, -0.374, 0.069, 0.077, 0.024, [gold, red, gold, shade, gold, coat][id], 0.79, -0.012);
  band(shin, -0.413, 0.064, 0.072, 0.018, ink, 0.64, -0.007);
  if (id === 1 || id === 4)
    for (let k = 0; k < 3; k++)
      band(
        shin,
        -0.184 - k * 0.043,
        0.092 - k * 0.004,
        0.111 - k * 0.005,
        0.014,
        k % 2 ? shade : black,
        0.24,
        -0.018,
      );
  // The sole is longer at the toe and narrower at the arch. Ayame wears
  // low heeled boots, Raito high tops, the others armoured split-toe shoes.
  const top = id === 4 ? 0.111 : 0.068;
  const isHeel = id === 5;
  const sole = (u, v, d = 0) => {
    const a = tau * u,
      front = cos(a);
    const toe = 0.167 * front + 0.071;
    const r = 0.074 + 0.015 * front - 0.008 * cos(front * PI * 1.269) + d;
    const h = v * v;
    return [
      sin(a) * mix(r, 0.061, h),
      mix(-0.099 + (isHeel && front < 0.2 ? 0.033 : 0), top, h) - 0.046 * Math.max(0, front) * h,
      mix(toe, -0.017 + 0.069 * front, h),
    ];
  };
  boot.fabric(sole, 22, 10, id === 4 ? 0x343047 : id === 0 ? 0x542431 : black, 0.364);
  boot.fabric((u, v) => sole(u, v * 0.31, 0.005), 22, 4, id === 4 ? 0xddd9ed : ink, 0.3);
  boot.fabric(
    (u, v) => sole(u, 0.282 + v * 0.063, 0.007),
    22,
    2,
    id === 3 ? gold : id === 4 ? glow : shade,
    id === 4 ? 2 : 0.736,
  );
  boot.form(
    [
      [-0.099, 0.069, 0.145, 0.079],
      [-0.07, 0.07, 0.157, 0.077],
      [-0.021, 0.068, 0.13, 0.069],
      [0.059, 0.068, 0.072, -0.008],
      [0.139, 0.053, 0.063, -0.008],
    ],
    black,
    16,
    0.39,
  );
  boot.oval(0, -0.054, 0.158, 0.073, 0.039, 0.084, id === 4 ? seam : guard, 0.75, null, 14);
  boot.bar([-0.065, -0.009, 0.13], [0.065, -0.009, 0.13], 0.009, 0.009, id === 1 ? red : gold, 0.8);
  boot.bar([-0.063, 0.013, 0.095], [0.063, 0.013, 0.095], 0.013, 0.014, shade, 0.6);
  boot.bar([-0.057, 0.045, 0.044], [0.058, 0.045, 0.044], 0.012, 0.012, id === 4 ? glow : gold, 1);
  if (isHeel)
    boot.form(
      [
        [-0.099, 0.039, 0.041, -0.056],
        [-0.054, 0.049, 0.051, -0.061],
        [0.019, 0.06, 0.054, -0.044],
      ],
      gold,
      10,
      0.76,
    );
  return [thigh, shin, boot];
}
function upperBody(id, p, s) {
  const [coat, shade, glow, , , skin] = p,
    arm = new Parts(),
    fore = new Parts(),
    hand = new Parts();
  arm.oval(0, -0.023, 0, 0.111, 0.117, 0.114, id === 4 || id === 0 || id === 3 ? coat : skin);
  arm.form(
    [
      [-0.339, 0.068, 0.063],
      [-0.257, 0.083, 0.089],
      [-0.166, 0.095, 0.099],
      [-0.093, 0.094, 0.099],
      [-0.024, 0.089, 0.09],
    ],
    id === 2 || id === 1 ? skin : black,
    10,
  );
  if (id === 5 || id === 3 || id === 4) {
    const silk = id === 5 ? coat : id === 3 ? snow : 0x6d23a8;
    const cuff = (u, v, d = 0) => {
      const a = u * tau,
        area = id === 4 ? 0.183 : id === 5 ? 0.191 : 0.168;
      const r = 0.097 + v * (area - 0.097) + 0.014 * sin(PI * v) + v * 0.014 * cos(5 * a + 1) + d;
      return [
        sin(a) * r,
        0.03 - v * (id === 4 ? 0.376 : 0.248) + v * 0.034 * sin(a),
        cos(a) * r - 0.059 * v * v,
      ];
    };
    fore.fabric(cuff, 28, 12, silk);
    fore.fabric((u, v) => cuff(u, 0.919 + 0.079 * v, 0.003), 28, 2, id === 4 ? shade : gold, 0.81);
    fore.fabric(
      (u, v) => cuff(u, 0.828 + 0.024 * v, 0.002),
      28,
      1,
      id === 4 ? glow : shade,
      id === 4 ? 2 : 0.38,
    );
    for (let i = 0; i < 6; i++)
      brocade(fore, cuff, id, 0.093 + 0.159 * i, 0.536 + sin(i) * 0.065, 0.124, 0.2 * cos(i));
    if (id === 5) {
      arm.form(
        [
          [-0.343, 0.106, 0.107],
          [-0.298, 0.118, 0.114],
          [-0.166, 0.102, 0.096],
          [-0.071, 0.092, 0.093],
        ],
        coat,
        16,
      );
      band(arm, -0.137, 0.104, 0.106, 0.019, gold, 0.646);
      band(arm, -0.171, 0.111, 0.105, 0.011, shade, 0.36);
    }
  }
  if (id === 2) {
    arm.form(
      [
        [-0.306, 0.089, 0.094],
        [-0.209, 0.117, 0.119],
        [-0.094, 0.113, 0.119],
        [0, 0.137, 0.135],
        [0.061, 0.097, 0.094],
      ],
      skin,
    );
    arm.oval(0.008 * s, -0.031, 0, 0.148, 0.149, 0.137, skin, -1, angle(0.14, 0.01, -0.18 * s), 14);
    arm.oval(0.017 * s, -0.193, 0.027, 0.115, 0.134, 0.114, skin, -1);
    band(arm, -0.25, 0.122, 0.124, 0.03, black);
    band(arm, -0.262, 0.126, 0.123, 0.009, gold, 0.76);
  } else if (id === 1) {
    // Layered folded-paper pauldrons, each fold made of a pale ridge, a
    // lavender recessed valley and a hot pink seam along the lower edge.
    arm.form(
      [
        [-0.306, 0.098, 0.103],
        [-0.23, 0.126, 0.131],
        [-0.134, 0.12, 0.094],
        [-0.052, 0.102, 0.089],
      ],
      0xd6bcd5,
      9,
    );
    for (let layer = 0; layer < 3; layer++) {
      const y = -0.074 - layer * 0.077,
        offset = s * (layer % 2) * 0.209;
      const u = (a, r, h) => [s * cos(a + offset) * r, h, sin(a + offset) * r];
      for (let k = -2; k < 3; k++) {
        const a = k * 0.596;
        const peak = u(a, 0.218 - 0.017 * layer, y + 0.059);
        const fold = u(a + 0.104, 0.185, y - 0.092);
        const left = u(a - 0.34, 0.135, y - 0.019),
          right = u(a + 0.34, 0.135, y - 0.019);
        const top = u(a, 0.101, y + 0.074);
        arm.face(0xfffbff, [top, peak, left]);
        arm.face(snow, [top, right, peak]);
        arm.face(0xfaf6ff, [peak, fold, left]);
        arm.face(0xd0bddc, [peak, right, fold]);
        arm.face(0xb5719f, [left, fold, right]);
        arm.bar(fold, layer % 2 ? right : left, 0.005, 0.003, glow, 2, 5);
      }
    }
  } else if (id === 0 || id === 4 || id === 3) {
    arm.form(
      [
        [-0.259, 0.135, 0.132],
        [-0.167, 0.157, 0.139],
        [-0.078, 0.134, 0.129],
        [-0.033, 0.114, 0.116],
      ],
      coat,
      10,
    );
    band(arm, -0.237, 0.145, 0.141, 0.016, id === 4 ? glow : gold, 1);
    if (id === 0 || id === 4) {
      const outer = (u, v, d = 0) => {
        const a = u * tau;
        const r = 0.127 + 0.042 * sin(v * PI * 0.916) + 0.022 * v + 0.011 * cos(7 * a + v * 1.31) * v + d;
        return [sin(a) * r, 0.041 - 0.342 * v + 0.039 * sin(a * 2) * v, cos(a) * r - 0.021 * v];
      };
      arm.fabric(outer, 24, 9, coat);
      arm.fabric((u, v) => outer(u, v * 0.041 + 0.938, 0.004), 24, 2, id === 0 ? gold : glow, 1);
      arm.fabric((u, v) => outer(u, v * 0.052 + 0.948, -0.008), 24, 2, shade, 0.711);
      for (let j = 0; j < 4; j++) brocade(arm, outer, id, 0.129 + 0.25 * j, 0.59, 0.153, 0.38);
    } else {
      for (let j = 0; j < 2; j++) {
        const y = -0.11 - j * 0.082;
        arm.form(
          [
            [y - 0.048, 0.167, 0.161],
            [y, 0.157, 0.141],
            [y + 0.049, 0.141, 0.133],
          ],
          shade,
          11,
          0.44,
        );
        band(arm, y - 0.039, 0.168, 0.164, 0.012, gold, 0.82);
        for (let i = 0; i < 8; i++)
          arm.oval(
            0.161 * cos((i * PI) / 4),
            y,
            0.149 * sin((i * PI) / 4),
            0.013,
            0.017,
            0.013,
            light,
            1,
            null,
            5,
          );
      }
    }
    arm.form(
      [
        [-0.126, 0.132, 0.123],
        [-0.082, 0.146, 0.144],
        [0.014, 0.138, 0.129],
        [0.066, 0.108, 0.102],
        [0.096, 0.047, 0.049],
      ],
      id === 3 ? shade : id === 4 ? coat : ink,
      8,
      0.43,
    );
    band(arm, -0.082, 0.149, 0.147, 0.017, gold, 1);
    arm.oval(0.135 * s, -0.041, 0.013, 0.02, 0.043, 0.045, gold, 1);
    arm.oval(0.152 * s, -0.041, 0.013, 0.012, 0.033, 0.032, glow, 2);
  }
  fore.oval(0, 0, 0, 0.068, 0.073, 0.07, black);
  fore.form(
    [
      [-0.31, 0.06, 0.059],
      [-0.233, 0.074, 0.075],
      [-0.079, 0.087, 0.088],
      [0, 0.065, 0.069],
    ],
    black,
    9,
    0.4,
  );
  if (id === 2) {
    // Broad bronze temple-bell bracers and concentric luminous rims.
    fore.form(
      [
        [-0.35, 0.194, 0.194],
        [-0.312, 0.182, 0.182],
        [-0.246, 0.161, 0.161],
        [-0.144, 0.15, 0.15],
        [-0.069, 0.142, 0.142],
        [0.008, 0.111, 0.111],
      ],
      0x98552f,
      14,
      0.88,
    );
    for (const [y, r, h, c] of [
      [-0.346, 0.201, 0.038, gold],
      [-0.37, 0.171, 0.017, black],
      [-0.381, 0.148, 0.013, glow],
      [-0.315, 0.188, 0.026, glow],
      [-0.245, 0.171, 0.057, black],
      [-0.108, 0.155, 0.042, gold],
      [-0.022, 0.143, 0.032, ink],
    ])
      band(fore, y, r, r, h, c, c === glow ? 2 : 0.94);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8,
        x = cos(a),
        z = sin(a);
      fore.oval(x * 0.173, -0.245, z * 0.173, 0.024, 0.024, 0.024, gold, 1, null, 6);
      fore.bar([x * 0.14, -0.064, z * 0.14], [x * 0.17, -0.225, z * 0.17], 0.019, 0.017, ink, 0.8, 5);
    }
  } else {
    if (id === 5 || id === 3) {
      fore.form(
        [
          [-0.178, 0.163, 0.153],
          [-0.119, 0.147, 0.144],
          [-0.02, 0.091, 0.099],
          [0.058, 0.089, 0.087],
        ],
        coat,
        10,
      );
      band(fore, -0.166, 0.164, 0.158, 0.021, gold, 1);
      band(fore, -0.14, 0.156, 0.157, 0.009, shade);
    }
    const y = id === 5 || id === 3 ? -0.16 : -0.02;
    fore.form(
      [
        [-0.289, 0.065, 0.069],
        [-0.177, 0.084, 0.088],
        [y, 0.092, 0.089],
      ],
      id === 0 ? shade : ink,
      8,
      0.72,
    );
    band(fore, -0.264, 0.077, 0.074, 0.025, id === 1 ? red : gold, 0.78);
    band(fore, y, 0.093, 0.096, 0.022, id === 1 ? red : gold, 0.78);
    fore.bar([s * 0.069, -0.232, 0.031], [s * 0.089, -0.082, 0.038], 0.011, 0.014, glow, 2);
  }
  // Flexible joint wraps bridge the elbow and the gauntlet in deep bends.
  fore.oval(0, 0, 0, 0.077, 0.091, 0.084, id === 5 || id === 3 ? coat : ink);
  fore.form(
    [
      [-0.327, 0.054, 0.052],
      [-0.311, 0.06, 0.061],
      [-0.278, 0.065, 0.065],
    ],
    ink,
    12,
  );
  band(fore, -0.291, 0.073, 0.074, 0.018, shade, 0.46);
  hand.oval(0, 0, 0, 0.069, 0.079, 0.082, ink);
  for (let i = 0; i < 4; i++) {
    const y = 0.048 - i * 0.032;
    hand.oval(-0.013 * s, y, 0.048, 0.058, 0.021, 0.041, i % 2 ? ink : seam, 0.44, null, 6);
  }
  hand.oval(-s * 0.053, 0.029, 0.03, 0.028, 0.037, 0.038, id === 2 ? gold : skin, 0.15);
  if (id === 2) {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.048,
        y = -0.083 + 0.009 * Math.abs(i - 1.45);
      hand.oval(x, y, 0.004, 0.024, 0.041, 0.055, 0x694530, 0.607, null, 8);
      hand.oval(x, y - 0.024, 0.01, 0.021, 0.027, 0.042, gold, 0.829, null, 8);
      hand.bar([x - 0.017, y - 0.048, -0.004], [x + 0.017, y - 0.048, -0.004], 0.004, 0.004, glow, 2, 5);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      fore.bar(
        [0.163 * cos(a), -0.153, 0.163 * sin(a)],
        [0.145 * cos(a), -0.089, 0.145 * sin(a)],
        0.008,
        0.006,
        light,
        0.749,
        4,
      );
    }
  }
  return [arm, fore, hand];
}

// The grip is the origin, local +Y follows the blade. Raised fuller and
// distinct glowing cutting edge remain visible from both sides of a duel.
function blade(b, rows, steel, edge) {
  for (let i = 1; i < rows.length; i++) {
    const [a, z, w] = rows[i - 1],
      [y, d, r] = rows[i];
    for (const s of [-1, 1]) {
      const l = [0, a, z - w],
        m = [s * 0.026, a, z],
        h = [0, a, z + w];
      const end = i === rows.length - 1 ? 0 : 0.026;
      const u = [0, y, d - r],
        v = [s * end, y, d],
        t = [0, y, d + r];
      b.face(steel, [l, m, v, u], 1);
      b.face(edge, [m, h, t, v], 2);
      b.bar(h, t, 0.009, i === rows.length - 1 ? 0.003 : 0.009, snow, 2, 5);
    }
  }
}
function weapon(id, s, p) {
  const b = new Parts(),
    [coat, shade, glow] = p;
  if (id === 2 || (s === 1 && id !== 1 && id !== 5)) return;
  if (id !== 5) {
    const start = id === 3 ? -0.927 : -0.188,
      stop = id === 3 ? 0.86 : id === 4 ? 0.402 : 0.141;
    b.bar([0, start, 0], [0, stop, 0], 0.025, 0.025, ink, 0.42, 10);
    for (let k = 0; k < 6; k++)
      band(
        b,
        start + 0.012 + (k * (stop - start - 0.02)) / 5,
        0.033,
        0.033,
        0.019,
        k % 2 === 0 ? gold : glow,
        k % 2 === 0 ? 1 : 2,
      );
  }
  if (id === 0 || id === 1) {
    const radius = id === 0 ? 0.103 : 0.067;
    band(b, 0.126, radius, radius, 0.024, gold, 1);
    band(b, 0.143, 0.036, 0.044, 0.02, ink, 1);
    band(b, -0.192, 0.031, 0.031, 0.02, gold, 1);
    if (id === 0)
      blade(
        b,
        [
          [0.154, 0, 0.041],
          [0.44, 0, 0.041],
          [0.839, -0.047, 0.035],
          [1.048, -0.093, 0.032],
          [1.146, -0.159, 0.001],
        ],
        iron,
        glow,
      );
    else
      blade(
        b,
        [
          [0.151, 0, 0.019],
          [0.208, 0, 0.085],
          [0.484, 0, 0.001],
        ],
        seam,
        glow,
      );
  }
  if (id === 3) {
    b.bar([0, 0.78, 0], [0, 0.95, 0], 0.036, 0.073, shade, 0.8);
    b.bar([0, 0.87, 0.011], [0, 1.03, 0.086], 0.053, 0.023, gold, 1);
    b.bar([0, 0.87, -0.011], [0, 1.03, -0.086], 0.053, 0.023, gold, 1);
    b.oval(0, 0.935, 0, 0.074, 0.067, 0.065, glow, 2);
    b.bar([0, -0.946, 0], [0, -1.026, 0], 0.04, 0.003, gold, 1);
    blade(
      b,
      [
        [0.982, 0, 0.053],
        [1.113, 0.004, 0.103],
        [1.355, -0.034, 0.113],
        [1.526, -0.133, 0.075],
        [1.677, -0.28, 0.001],
      ],
      0xa4efff,
      glow,
    );
    for (let k = 0; k < 3; k++)
      b.bar([0.014, 0.747, 0.013], [0.025, -0.01 + 0.06 * k, -0.132], 0.016, 0.006, shade);
  }
  if (id === 4) {
    // Reinforced shaft and two-sided reactor surrounding the sickle socket.
    b.bar([0, 0.28, 0], [0, 0.542, 0], 0.027, 0.037, ink, 0.7, 10);
    for (const y of [0.298, 0.373, 0.476, 0.512])
      band(b, y, 0.041, 0.041, 0.021, y < 0.402 ? glow : gold, 1.7);
    for (const s of [-1, 1]) {
      b.bar([s * 0.013, 0.577, 0.031], [s * 0.104, 0.577, 0.031], 0.128, 0.112, black, 0.843, 12);
      b.bar([s * 0.099, 0.577, 0.031], [s * 0.11, 0.577, 0.031], 0.097, 0.095, glow, 1.87, 12);
      b.bar([s * 0.109, 0.577, 0.031], [s * 0.123, 0.577, 0.031], 0.074, 0.064, shade, 0.83, 12);
      b.bar([s * 0.124, 0.577, 0.031], [s * 0.136, 0.577, 0.031], 0.051, 0.043, glow, 2, 10);
    }
    const bladeStart = b.pos.length;
    b.oval(0, 0.394, 0.021, 0.089, 0.091, 0.089, ink, 1);
    b.oval(0, 0.394, 0.021, 0.099, 0.056, 0.057, glow, 2);
    const path = [
      [0.392, 0.038, 0.041],
      [0.451, 0.134, 0.078],
      [0.439, 0.27, 0.078],
      [0.391, 0.399, 0.065],
      [0.303, 0.474, 0.04],
      [0.172, 0.52, 0.001],
    ];
    for (let i = 1; i < path.length; i++) {
      const [h, z, w] = path[i - 1],
        [y, d, r] = path[i];
      for (const s of [-1, 1]) {
        const a = [0, h + w, z],
          k = [0.031 * s, h, z],
          e = [0, h - w, z],
          l = [0, y + r, d],
          m = [i === path.length - 1 ? 0 : 0.031 * s, y, d],
          n = [0, y - r, d];
        b.face(iron, [a, l, m, k], 1);
        b.face(glow, [k, m, n, e], 2);
        b.bar(e, n, 0.009, 0.007, snow, 2, 5);
      }
    }
    for (let k = bladeStart; k < b.pos.length; k += 3) {
      const z = b.pos[k + 2];
      b.pos[k + 1] = 0.568 + (b.pos[k + 1] - 0.394) * 1.48 - 0.115 * Math.max(0, z - 0.401) * 8;
      b.pos[k + 2] = z * 1.169;
    }
  }
  if (id === 5) {
    // Pleated fans with a scalloped glowing rim, gold ribs and black hinge.
    const ray = (i, r) => [
      r * sin(-1.14 + (2.28 * i) / 12),
      r * cos(-1.14 + (2.28 * i) / 12),
      (i % 2) * 0.023,
    ];
    const fold = (i, r) => [
      r * sin(-1.14 + (2.28 * i) / 12),
      r * cos(-1.14 + (2.28 * i) / 12),
      (0.5 - 0.5 * cos(i * PI)) * 0.023,
    ];
    for (let i = 0; i < 12; i++) {
      const a = ray(i, 0.489),
        b1 = ray(i + 1, 0.489),
        v = ray(i + 0.5, 0.519);
      b.face(i % 2 ? coat : shade, [[0, 0, 0.01], a, b1]);
      b.face(gold, [a, b1, v], 1);
      b.bar(a, b1, 0.014, 0.014, glow, 2, 5);
      b.bar([0, 0, 0.018], a, 0.007, 0.006, i % 2 ? gold : black, 0.55, 5);
      if (i % 2 === 0) {
        const tuft = (u, v, d = 0) => {
          const pt = fold(i + u * 2, 0.152 + 0.321 * v);
          pt[2] += d;
          return pt;
        };
        brocade(b, tuft, 5, 0.5, 0.533, 0.379, 3.14);
        brocade(b, (u, v, d) => tuft(u, v, -0.013 - d), 5, 0.5, 0.533, 0.379, 3.14);
      }
      b.bar(fold(i, 0.285), fold(i + 1, 0.285), 0.004, 0.004, gold, 0.7, 4);
    }
    b.bar([0, 0, 0], ray(12, 0.508), 0.016, 0.015, gold, 1);
    b.oval(0, 0, 0, 0.061, 0.062, 0.066, gold, 1);
    b.oval(0, 0, 0, 0.04, 0.041, 0.073, glow, 2);
  }
  return b;
}

function chainWeapon(parent, mat) {
  const weight = new Parts();
  weight.form(
    [
      [-0.133, 0.005],
      [-0.066, 0.112],
      [0.021, 0.13],
      [0.108, 0.082],
      [0.136, 0.003],
    ],
    seam,
    6,
    0.9,
  );
  band(weight, 0.012, 0.125, 0.125, 0.022, 0xc47cff, 2);
  for (let i = 0; i < 6; i++) {
    const x = sin((i * PI) / 3),
      z = cos((i * PI) / 3);
    weight.bar([x * 0.102, 0, z * 0.102], [x * 0.123, 0, z * 0.123], 0.048, 0.041, black, 0.72, 6);
    weight.bar([x * 0.119, 0, z * 0.119], [x * 0.127, 0, z * 0.127], 0.035, 0.031, 0xdb78ff, 2, 6);
  }
  const ball = weight.finish(parent, mat);
  const count = 23,
    core = new Parts();
  // A single animated batch for the alternating chain links.
  for (let i = 0; i < count; i++) {
    const point = (j) => [0.026 * cos((tau * j) / 8), 0.05 * sin((tau * j) / 8), 0];
    for (let j = 0; j < 8; j++)
      core.bar(point(j), point(j + 1), 0.01, 0.01, i % 3 === 0 ? 0xb058ff : iron, i % 3 === 0 ? 2 : 1, 4);
  }
  const chain = core.finish(parent, mat);
  chain.frustumCulled = false;
  const pos = chain.geometry.attributes.position,
    nor = chain.geometry.attributes.normal;
  const xyz = pos.array.slice(),
    ns = nor.array.slice();
  pos.setUsage(T.DynamicDrawUsage);
  nor.setUsage(T.DynamicDrawUsage);
  const a = V(),
    b = V(),
    v = V(),
    normal = V(),
    axis = V(),
    rot = new T.Quaternion(),
    tilt = new T.Quaternion().setFromAxisAngle(axesY, 1.57);
  return function swing(start, end, far, bend, phase) {
    ball.position.copy(far);
    ball.rotation.set(phase, 0, phase * 0.46);
    const along = (q, k) => {
      if (k <= 0.756) {
        const u = k / 0.756,
          arc = sin(PI * u);
        q.copy(start).lerp(end, u);
        q.z += arc * 0.279;
        q.y -= arc * (0.372 + bend);
        q.x += arc * cos(phase) * 0.136;
      } else q.copy(end).lerp(far, (k - 0.756) / 0.244);
    };
    for (let i = 0; i < count; i++) {
      along(a, i / count);
      along(b, (i + 1) / count);
      axis.copy(b).sub(a);
      const length = axis.length();
      if (length > 0.00001) rot.setFromUnitVectors(axesY, axis.divideScalar(length));
      else rot.identity();
      if (i % 2) rot.multiply(tilt);
      a.lerp(b, 0.5);
      for (let j = i * 64, k = j * 3; j < (i + 1) * 64; j++, k += 3) {
        v.set(xyz[k], xyz[k + 1] * (length * 10 + 0.28), xyz[k + 2])
          .applyQuaternion(rot)
          .add(a);
        normal.fromArray(ns, k).applyQuaternion(rot);
        pos.setXYZ(j, v.x, v.y, v.z);
        nor.setXYZ(j, normal.x, normal.y, normal.z);
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  };
}

const clamp = (x) => Math.max(0, Math.min(x, 1));
const mix = (a, b, u) => a + (b - a) * u;
function ramp(lo, hi, x) {
  const u = clamp((x - lo) / (hi - lo));
  return u * u * (3 - 2 * u);
}
function pulse(u, a, b, c, d) {
  return ramp(a, b, u) * (1 - ramp(c, d, u));
}

// Recoverable startup and contact windows follow the actual move, including
// when the render clock is interpolating one tick behind the simulation.
// Preview actors (such as the paper decoy) supply only normalized progress.
function attackBeat(beat, f, p) {
  const a = f.action,
    heavy = a === 'heavy',
    kick = a === 'kick';
  beat.attack = a === 'light' || heavy || kick || a === 'star' || a === 'super';
  beat.heavy = heavy;
  if (!beat.attack) {
    beat.wind = beat.contact = beat.follow = beat.drive = 0;
    beat.swing = false;
    return;
  }
  const superMove = a === 'super';
  const duration = f.duration || (heavy ? 0.8 : kick ? 0.48 : superMove ? 1.5 : 0.38);
  const startup = f.move?.[0] || duration * (heavy ? 0.44 : kick ? 0.37 : superMove ? 0.467 : 0.32);
  const time = Math.max(f.clock ?? p * duration, f.resolved ? startup : 0);
  const launch = startup * (heavy ? 0.65 : superMove ? 0.76 : 0.43);
  const impact = startup - Math.min(0.012, startup * 0.1);
  const hold = startup + (heavy ? 0.104 : kick ? 0.084 : superMove ? 0.145 : 0.062);
  const pass = hold + (duration - hold) * 0.43;
  const arc = ramp(launch, impact, time);
  const recoil = ramp(hold, pass, time);
  const recover = 1 - ramp(pass, duration * 0.99, time);
  beat.wind = ramp(0, launch * (superMove ? 0.72 : 0.82), time) * (1 - arc);
  beat.contact = arc * (1 - recoil);
  beat.follow = recoil * recover;
  beat.drive = ramp(launch * 0.78, impact, time) * (1 - ramp(hold, duration * 0.976, time));
  beat.swing = time >= launch * 0.92 && time <= pass;
}

// Contact geometry lives in each grip's local frame. The same sockets feed
// both players, including a mirrored rig, extended blades and a thrown weight.
const bladeSockets = [
  [
    [0, 0.19, 0],
    [0, 1.146, -0.159],
  ],
  [
    [0, 0.12, 0],
    [0, 0.484, 0],
  ],
  [
    [0, 0.118, 0],
    [0, -0.129, 0.01],
  ],
  [
    [0, 0.74, 0],
    [0, 1.677, -0.28],
  ],
  [
    [0, 0.61, 0.043],
    [0, 0.13, 0.608],
  ],
  [
    [0, 0.027, 0],
    [0, 0.502, 0],
  ],
];
function trailTracker(id, rig, limbs, ball) {
  const trails = [0, 1].map(() => ({ base: V(), tip: V(), active: false }));
  let kick = false,
    weight = false,
    star = false;
  function select(a, p, beat, counter) {
    kick = a === 'kick';
    star = a === 'star';
    weight = id === 4 && (a === 'heavy' || a === 'skill');
    const skill =
      a === 'skill' && id !== 2 && (id === 5 ? counter : p >= 0.047 && p <= (id === 1 ? 0.47 : 0.71));
    trails[0].active = beat.swing || skill;
    trails[1].active =
      trails[0].active && !kick && !star && (id === 1 || ((id === 2 || id === 5) && a !== 'light'));
  }
  function sampleTrails() {
    if (!trails[0].active) return trails;
    rig.updateWorldMatrix(true, false);
    for (let i = 0; i < trails.length; i++) {
      const { base, tip, active } = trails[i];
      if (!active) continue;
      const { arm, leg, blade } = limbs[star || weight ? 1 : i];
      if (weight) {
        base.copy(arm.end.position).lerp(ball, 0.749).applyMatrix4(rig.matrixWorld);
        tip.copy(ball).applyMatrix4(rig.matrixWorld);
      } else if (kick || star) {
        const limb = kick ? leg : arm;
        base.copy(limb.lower.position);
        if (kick && id === 4) {
          base.lerp(limb.upper.position, 0.74);
          tip.copy(limb.lower.position);
        } else {
          base.lerp(limb.end.position, 0.19);
          tip.set(0, kick ? -0.062 : 0, kick ? 0.218 : 0);
          tip.applyQuaternion(limb.end.quaternion).add(limb.end.position);
        }
        base.applyMatrix4(rig.matrixWorld);
        tip.applyMatrix4(rig.matrixWorld);
      } else {
        const tool = blade || arm.end;
        arm.end.updateWorldMatrix(false, false);
        if (blade) blade.updateWorldMatrix(false, false);
        base.fromArray(bladeSockets[id][0]).applyMatrix4(tool.matrixWorld);
        tip.fromArray(bladeSockets[id][1]).applyMatrix4(tool.matrixWorld);
      }
    }
    return trails;
  }
  return { trails, select, sampleTrails };
}

const down = V(0, -1, 0);
function limb(parent, mat, parts, len1, len2, wide, stretch = 1) {
  const [upper, lower, end] = parts.map((p) => p.finish(parent, mat));
  const delta = V(),
    bend = V(),
    tip = V(),
    mid = V();
  const lowerArm = V(),
    smoothGoal = V(),
    smoothPole = V();
  let initialized = false;
  const object = { upper, lower, end, place };
  len1 *= stretch;
  len2 *= stretch;
  // Interpolate end effectors rather than the rendered bones. The solve then
  // keeps shoulders and knees attached even when an attack is interrupted.
  function place(base, goal, pole, blend = 1) {
    if (!initialized) {
      blend = 1;
      initialized = true;
    }
    smoothGoal.lerp(goal, blend);
    smoothPole.lerp(pole, blend);
    goal = smoothGoal;
    pole = smoothPole;
    delta.subVectors(goal, base);
    const distance = Math.max(delta.length(), 1e-5);
    delta.multiplyScalar(1 / distance);
    if (distance === 1e-5) delta.set(0, -1, 0);
    const reach = Math.min(len1 + len2 - 0.0002, Math.max(Math.abs(len1 - len2) + 0.001, distance));
    const run = (reach * reach + len1 * len1 - len2 * len2) / (2 * reach);
    const rise = sqrt(Math.max(0, len1 * len1 - run * run));
    tip.copy(base).addScaledVector(delta, reach);
    bend.copy(pole).addScaledVector(delta, -delta.dot(pole));
    if (bend.lengthSq() < 1e-6) bend.crossVectors(delta, Math.abs(delta.z) < 0.91 ? axesZ : axesY);
    mid.copy(base).addScaledVector(delta, run).addScaledVector(bend.normalize(), rise);
    upper.position.copy(base);
    lower.position.copy(mid);
    end.position.copy(tip);
    upper.quaternion.setFromUnitVectors(down, delta.subVectors(mid, base).normalize());
    lowerArm.subVectors(tip, mid).normalize();
    lower.quaternion.setFromUnitVectors(down, lowerArm);
  }
  upper.scale.set(wide, stretch, wide);
  lower.scale.set(wide, stretch, wide);
  return object;
}

// Rest hand positions and grip rotations. Arm lengths stay fixed through
// every stance and the elbow stays on the outside of the guard.
const gripTable = [
  [
    [-0.414, -0.039, 0.019, 2.124, -0.17, 0.035],
    [0.178, 0.204, 0.619, 0.163, -0.395, -0.316],
  ],
  [
    [-0.452, 0.111, -0.28, -2.206, -0.06, -0.23],
    [0.24, 0.252, 0.539, 2.091, 0.13, -0.554],
  ],
  [
    [-0.307, 0.326, 0.506, 0.46, 0.03, 0.197],
    [0.317, 0.433, 0.34, 0.37, 0, -0.24],
  ],
  [
    [-0.441, 0.146, 0.346, 0.532, -0.153, 0.692],
    [0.286, 0.145, 0.357, 0.024, 0.238, -0.46],
  ],
  [
    [-0.517, 0.448, -0.376, 0.088, 0.241, 0.275],
    [0.149, 0.126, 0.647, 0.28, 0.47, -0.08],
  ],
  [
    [-0.501, -0.049, 0.125, 1.028, -0.986, -0.277],
    [0.329, 0.421, 0.392, 0.356, -1.287, -0.168],
  ],
];
// Casting is tied to the warning clock, including the shorter follow-through
// after a successful hit. Each row is the wind, strike, and recovery target
// for the weapon hand and (where independent) the off hand. XYZ is relative
// to the pelvis, rotations are the weapon grip in radians.
const castHands = [
  // Sunbreak draws from behind the hip and carries the blade past the far shoulder.
  [
    [
      [-0.32, 0.15, -0.14, 1.88, -2.37, 0.16],
      [-0.11, 0.37, 0.83, 1.45, 0.04, -0.02],
      [0.57, 0.75, 0.23, 0.81, 1.86, -0.18],
    ],
  ],
  // Thousand Folds crosses both knives close to the mask before a split cut.
  [
    [
      [-0.01, 0.6, 0.46, 0.42, 0.21, -0.94],
      [0.36, 0.2, 0.79, 1.93, 0.43, 0.29],
      [0.73, 0.13, 0.02, 2.12, 1.47, 0.25],
    ],
    [
      [0.02, 0.55, 0.37, 0.42, -0.16, 0.94],
      [-0.34, 0.6, 0.67, 1.21, -0.59, -0.29],
      [-0.68, 0.81, 0.09, 0.49, -1.48, -0.37],
    ],
  ],
  // Mountain Bell gathers both gauntlets overhead, striking the stone together.
  [
    [
      [-0.36, 1.1, -0.12],
      [-0.29, -0.272, 0.81],
      [-0.57, -0.14, 0.48],
    ],
    [
      [0.36, 1.1, -0.12],
      [0.29, -0.272, 0.81],
      [0.57, -0.14, 0.48],
    ],
  ],
  // Winter Crown twists the naginata upright and plants the butt on the floor.
  [
    [
      [-0.49, 0.68, 0.19, 0.65, -0.62, 0.54],
      [-0.21, 0.062, 0.51, 0.04, 0.07, -0.042],
      [-0.34, 0.059, 0.54, 0.11, 0.07, -0.13],
    ],
  ],
  // Sky Circuit flings the weight skyward while the sickle traces the triangle.
  [
    [
      [-0.63, 0.78, -0.27, -0.48, -0.68, 0.16],
      [-0.11, 0.22, 0.87, 0.82, -0.09, 0.19],
      [0.51, 0.04, 0.48, 1.61, 0.98, 0.32],
    ],
    [
      [0.45, 0.69, 0.16, 0.35, 0.14, -0.12],
      [0.24, 1.11, 0.28, 0.11, -0.13, -0.41],
      [0.62, 0.49, 0.25, 1.28, 0.41, 0.43],
    ],
  ],
  // Heavenly Gale sweeps opposite fan arcs before throwing the wind forward.
  [
    [
      [-0.64, 0.95, -0.14, -0.31, -0.82, 0.25],
      [-0.27, 0.11, 0.88, 2.0, -0.34, 0.16],
      [0.48, 0.02, 0.52, 2.45, 0.84, 0.39],
    ],
    [
      [0.59, -0.07, -0.32, 2.74, 0.69, -0.47],
      [0.17, 0.62, 0.84, 1.04, 0.41, -0.27],
      [-0.31, 0.87, 0.55, 0.65, -0.76, -0.32],
    ],
  ],
];
// Pelvis height, forward lean, yaw, advance and bank, from load to release.
// The feet use the same advance, so the leading foot lands with the strike.
const castMotion = [
  [
    [-0.21, 0.14, -0.81, -0.18, 0.12],
    [-0.14, 0.28, 1.23, 0.29, -0.24],
  ],
  [
    [-0.23, 0.22, -0.26, -0.09, -0.17],
    [-0.055, 0.04, 0.71, 0.2, 0.24],
  ],
  [
    [0.063, -0.42, 0.34, -0.08, 0.0],
    [-0.48, 0.95, 0.55, 0.1, -0.02],
  ],
  [
    [0.042, -0.23, -0.19, -0.12, 0.14],
    [-0.225, 0.48, 0.74, 0.23, -0.12],
  ],
  [
    [-0.19, 0.18, 0.69, -0.14, 0.22],
    [-0.11, 0.19, 1.02, 0.17, -0.32],
  ],
  [
    [-0.05, -0.23, -0.48, -0.09, 0.2],
    [-0.14, 0.39, 1.18, 0.29, -0.16],
  ],
];
function handTarget(
  id,
  side,
  a,
  p,
  moving,
  breath,
  stride,
  hit,
  guard,
  dash,
  ko,
  victory,
  follow,
  beat,
) {
  const right = side < 0;
  const [rx, ry, rz, rPitch, rYaw, rRoll] = gripTable[id][right ? 0 : 1];
  let x = rx,
    y = ry + breath * 0.02,
    z = rz + stride * side * 0.035,
    pitch = rPitch,
    yaw = rYaw,
    roll = rRoll;
  const pose = (u, px, py, pz, ax = pitch, ay = yaw, az = roll) => {
    x = mix(x, px, u);
    y = mix(y, py, u);
    z = mix(z, pz, u);
    pitch = mix(pitch, ax, u);
    yaw = mix(yaw, ay, u);
    roll = mix(roll, az, u);
  };
  // Release locomotion and guard offsets before the impact plateau.
  const rest = 1 - clamp(beat.wind + beat.contact + beat.follow);
  guard *= rest;
  if (moving) pose(0.375 * moving * rest, rx, 0.207 + side * stride * 0.097, rz + side * stride * 0.307);
  if (guard) {
    // Compact silhouettes. Sword and polearm brace diagonally, knives cross,
    // the gauntlets meet and fans open into a high/low shield.
    if (id === 0 || id === 3)
      pose(guard, right ? -0.323 : 0.115, right ? 0.213 : 0.538, 0.493, 0.272, 0.15, -0.783);
    if (id === 1)
      pose(guard, side * 0.194, right ? 0.342 : 0.274, right ? 0.538 : 0.48, 0.082, 0.008, side * 0.926);
    if (id === 2) pose(guard, side * 0.174, right ? 0.562 : 0.504, right ? 0.519 : 0.49, 0, 0, 0);
    if (id === 4)
      pose(
        guard,
        side * 0.196,
        right ? 0.27 : 0.542,
        0.555,
        right ? -0.018 : 0.407,
        right ? 0.805 : -0.116,
        side * 0.416,
      );
    if (id === 5)
      pose(
        guard,
        side * 0.245,
        right ? 0.119 : 0.35,
        right ? 0.561 : 0.473,
        0.113,
        -side * 0.28,
        side * 0.673,
      );
  }
  // Additive offsets let two adjacent keys interpolate directly, without
  // revisiting the idle pose in the middle of a cut.
  const key = (u, px, py, pz, ax = rPitch, ay = rYaw, az = rRoll) => {
    x += u * (px - rx);
    y += u * (py - ry);
    z += u * (pz - rz);
    pitch += u * (ax - rPitch);
    yaw += u * (ay - rYaw);
    roll += u * (az - rRoll);
  };
  const { wind, contact, follow: pass, drive, heavy } = beat;
  if (a === 'light' || a === 'heavy') {
    if (id === 0) {
      if (right) {
        if (heavy) {
          // Roof Splitter. Hands over the crown, cut through to the floor.
          key(wind, -0.168, 0.972, -0.172, -1.075, -0.074, 0.132);
          key(contact, -0.104, 0.244, 0.748, 2.006, 0.08, 0.025);
          key(pass, -0.126, -0.121, 0.65, 2.225, -0.136, 0.043);
        } else {
          // Twin Sparks draws a second diagonal in the opposite direction.
          const sign = follow ? -1 : 1;
          key(
            wind,
            -0.392 * sign,
            follow ? 0.68 : 0.187,
            -0.244,
            follow ? 0.91 : 1.948,
            -1.824 * sign,
            -0.06 * sign,
          );
          key(contact, -0.086, follow ? 0.487 : 0.182, 0.672, follow ? 1.784 : 1.253, 0.053, -0.023);
          key(pass, 0.547 * sign, follow ? 0.091 : 0.726, 0.22, follow ? 2.11 : 0.727, 1.547 * sign, -0.13);
        }
      } else if (!heavy) {
        key(wind, 0.247, 0.502, 0.576);
        key(contact, 0.619, 0.222, -0.299);
        key(pass, 0.389, 0.263, -0.398);
      }
    } else if (id === 1) {
      if (heavy) {
        key(wind, side * 0.556, 0.897, -0.236, -0.981, side * 0.482, -0.396 * side);
        key(contact, side * 0.139, 0.191, 0.917, 2.117, -0.175 * side, -0.071 * side);
        key(pass, side * 0.532, -0.042, 0.534, 2.387, side * 0.715, -0.091 * side);
      } else {
        // The two knife edges travel in opposing directions.
        key(
          wind,
          side * 0.734,
          right ? 0.558 : 0.154,
          -0.152,
          right ? -2.447 : 1.841,
          right ? 1.589 : 1.743,
          0,
        );
        key(contact, side * 0.054, right ? 0.267 : 0.443, 0.828, 1.581, -0.296 * side, 0.018);
        key(pass, -side * 0.37, right ? 0.046 : 0.651, 0.392, right ? 1.941 : 1.233, -side * 1.745, 0);
      }
    } else if (id === 2) {
      if (heavy) {
        key(wind, side * 0.184, 1.138, -0.156);
        key(contact, side * 0.193, 0.068, 0.921);
        key(pass, side * 0.21, -0.218, 0.648);
      } else if (right) {
        key(wind, -0.336, 0.383, -0.189);
        key(contact, -0.11, 0.383, 1.082);
        key(pass, 0.087, 0.369, 0.768);
      } else {
        key(wind, 0.212, 0.504, 0.629);
        key(contact, 0.336, 0.395, 0.135);
      }
    } else if (id === 3 && right) {
      if (heavy) {
        key(wind, -0.542, 0.624, -0.415, 1.04, -1.947, -0.08);
        key(contact, -0.146, 0.093, 0.633, 1.876, 0.082, -0.069);
        key(pass, 0.493, 0.053, 0.214, 1.876, 1.699, 0.121);
      } else {
        key(wind, -0.339, 0.302, -0.295, 1.192, -0.352, -0.043);
        key(contact, -0.143, 0.423, 0.576, 1.651, 0.093, 0.002);
        key(pass, -0.152, 0.222, 0.559, 1.826, 0.101, 0.024);
      }
    } else if (id === 4) {
      if (right !== heavy) {
        key(wind, side * 0.615, heavy ? 0.514 : 0.857, -0.412, -0.944, -0.333, 0.313);
        key(contact, side * 0.139, 0.514, 0.893, 0.683, 0.106, 0.016);
        key(pass, -side * 0.421, 0.028, 0.372, 1.623, 0.863, 0.381);
      } else {
        key(wind, side * 0.384, 0.293, 0.484);
        key(contact, side * 0.657, 0.227, -0.276);
      }
    } else if (id === 5) {
      if (heavy) {
        key(
          wind,
          side * 0.703,
          right ? 0.858 : 0.013,
          -0.233,
          right ? -0.641 : 2.521,
          -side * 0.456,
          -0.636 * side,
        );
        key(
          contact,
          side * 0.153,
          right ? 0.562 : 0.147,
          0.97,
          right ? 1.153 : 2.085,
          -0.706 * side,
          -0.617 * side,
        );
        key(
          pass,
          -side * 0.378,
          right ? -0.041 : 0.828,
          0.377,
          right ? 2.469 : 0.612,
          -side * 1.315,
          -0.317 * side,
        );
      } else if (right) {
        key(wind, -0.415, -0.069, -0.144, 2.356, -0.936, -0.128);
        key(contact, -0.076, 0.341, 0.951, 1.321, 0.019, 0);
        key(pass, 0.433, 0.675, 0.341, 0.648, 0.487, 0.218);
      } else key(drive, 0.638, 0.393, -0.194);
    }
  }
  if (a === 'kick') {
    key(
      wind,
      side * 0.278,
      right ? 0.412 : 0.467,
      0.455,
      right ? 0.294 : 0.781,
      side * 0.327,
      -side * 0.601,
    );
    // Counterbalance the striking leg, keeping long blades behind the kick.
    key(
      contact + pass,
      side * 0.538,
      right ? 0.306 : 0.523,
      right ? -0.325 : 0.345,
      right ? -0.731 : 1.152,
      0.841 * side,
      -0.422 * side,
    );
  }
  if (a === 'star') {
    if (!right) {
      key(wind, 0.336, 0.692, -0.292, 1.053, -0.717, -0.487);
      key(contact, -0.053, 0.31, 0.943, 1.68, 0.116, 0.113);
      key(pass, -0.357, 0.033, 0.653, 2.216, -0.57, 0.092);
    } else key(drive, -0.524, 0.086, -0.28, -0.247, -0.39, 0.368);
  }
  if (a === 'held' || a === 'thrown') {
    const drop = a === 'thrown' ? ramp(0.38, 0.93, p) : 0;
    pose(
      1,
      side * (0.339 + 0.178 * drop),
      0.616 - 0.392 * drop,
      0.34 - 0.436 * drop,
      0.08,
      side * 0.291,
      -side * 0.71,
    );
  }
  if (a === 'skill') {
    const v = pulse(p, 0, 0.134, 0.611, 0.973);
    if (id === 0) {
      pose(v, side * 0.401, right ? 0.152 : 0.435, right ? -0.261 : 0.647, 1.982, side * 2.176, 0.05);
      if (right) pose(pulse(p, 0.157, 0.441, 0.576, 0.88), -0.133, 0.154, 0.767, 1.707, 0.047, 0.05);
    }
    if (id === 1) {
      pose(v, side * 0.039, 0.487, 0.327, 0.875, -side * 0.596, 0);
      pose(pulse(p, 0.21, 0.457, 0.602, 0.966), side * 0.661, 0.184, 0.61, 1.815, side * 0.714, 0);
    }
    if (id === 3) pose(v, side * 0.132, right ? 0.276 : 0.27, right ? 0.557 : -0.287, 1.692, 0.08, 0.015);
    if (id === 4)
      pose(v, side * 0.278, right ? 0.444 : 0.405, right ? -0.287 : 0.83, 0.168, side * 0.51, 0.24);
    if (id === 5) {
      pose(v, side * 0.124, right ? 0.188 : 0.477, 0.476, 0.042, -0.375, side * 0.658);
      if (beat.counter)
        pose(
          v,
          side * 0.171,
          right ? 0.466 : 0.282,
          0.917,
          right ? 1.378 : 1.872,
          -0.465 * side,
          -0.39 * side,
        );
    }
  }
  if (dash)
    pose(
      dash,
      side * 0.406,
      right ? 0.106 : 0.351,
      right ? -0.319 : 0.471,
      right ? -1.114 : 1.344,
      side * 0.33,
      0.025,
    );
  if (hit)
    pose(
      hit,
      side * 0.632,
      right ? 0.038 : 0.311,
      right ? -0.43 : 0.218,
      right ? -0.938 : 1.43,
      side * 0.37,
      0.062,
    );
  if (a === 'super') {
    const poses = castHands[id][right ? 0 : 1];
    if (poses) {
      key(beat.wind, ...poses[0]);
      key(contact, ...poses[1]);
      key(pass, ...poses[2]);
    }
  }
  if (victory)
    pose(
      victory,
      side * 0.409,
      right ? 0.754 : 0.009,
      right ? 0.315 : 0.229,
      right ? 0.37 : 1.21,
      side * 0.34,
      0.151,
    );
  if (ko) pose(ko, side * 0.59, 0.095, 0.039, 1.41, side * 0.1, 0);
  return [x, y, z, pitch, yaw, roll];
}

// Proportions are calibrated in arena units. Limb lengths include the root
// scale, while the IK solve itself operates in unscaled character space.
export const fighterHeight = [2.65, 2.37, 2.91, 2.69, 2.55, 2.56];
const sizes = [1.217, 1.178, 1.374, 1.201, 1.195, 1.182];
const widths = [0.938, 0.793, 1.183, 0.81, 0.898, 0.817];
const stanceHeight = [1.077, 1.035, 1.065, 1.116, 1.055, 1.106];
export function makeFighter(id, side = 0) {
  const palette = palettes[id],
    mat = cel(palette[2]),
    root = new T.Group(),
    rig = joint(root);
  const size = sizes[id],
    wide = widths[id],
    torsoScale = id === 2 ? 1.146 : 1.164;
  const mirror = side === 1 ? -1 : 1;
  rig.scale.set(size * mirror, size, size);
  const body = joint(rig),
    armorMesh = armor(id, palette, side).finish(body, mat);
  armorMesh.scale.set(wide, torsoScale, Math.sqrt(wide) * 0.9);
  const head = joint(body, 0, 0.616 * torsoScale, 0.028);
  head.scale.set(id === 2 ? 0.882 : 0.799, 0.818, 0.816);
  portrait(id, palette).finish(head, mat);
  const pony = tiedHair(id, palette)?.finish(head, mat);
  if (pony) {
    pony.position.set(0, 0.268, -0.123);
    if (id === 2) pony.scale.setScalar(0.743);
  }
  const cape = id === 0 ? scarf(id, palette).finish(body, mat) : null;
  if (cape) cape.position.set(0, 0.478 * torsoScale, -0.125);
  const limbs = [-1, 1].map((s) => {
    const leg = limb(
      rig,
      mat,
      lowerBody(id, palette, s),
      0.452,
      0.449,
      wide * 0.979,
      id === 3 || id === 5 ? 1.276 : 1.236,
    );
    const arm = limb(
      rig,
      mat,
      upperBody(id, palette, s),
      0.341,
      0.341,
      id === 2 ? 1.122 : Math.sqrt(wide) * 1.052,
      1.109,
    );
    const blade = weapon(id, s, palette)?.finish(arm.end, mat);
    const tail = flags(id, palette, s).finish(rig, mat);
    if (id === 2) arm.end.scale.setScalar(1.62);
    leg.end.scale.set(Math.sqrt(wide) * 0.927, 1, 0.942);
    if (id !== 2) arm.end.scale.setScalar(Math.sqrt(wide));
    return { s, leg, arm, blade, tail };
  });
  const chain = id === 4 ? chainWeapon(rig, mat) : null;
  const orientation = new T.Quaternion();
  const scratch = V(),
    goal = V(),
    pole = V(),
    ball = V(),
    lead = V();
  const beat = {},
    tracker = trailTracker(id, rig, limbs, ball);
  let gait = 0,
    pace = 0,
    prevX,
    prevZ,
    along = 1,
    across = 0,
    stance = 0,
    endTime = 0,
    ready = false,
    height = fighterHeight[id],
    elevation = 0;
  const bodyPoint = V(),
    tiltTarget = new T.Euler(0, 0, 0, 'YXZ');
  function turn(part, x, y, z, factor) {
    orientation.setFromEuler(tiltTarget.set(x, y, z));
    part.quaternion.slerp(orientation, factor);
  }
  function pose(f, t = 0, dt = 1 / 60) {
    const a = f.action || 'idle',
      p = f.progress || 0;
    attackBeat(beat, f, p);
    beat.counter = a === 'skill' && id === 5 && !!f.resolved;
    tracker.select(a, p, beat, beat.counter);
    const phase = t * 3.48 + side * 2.26 + id * 0.51,
      breath = sin(phase);
    const dx = (f.x ?? 0) - (prevX ?? f.x ?? 0),
      dz = (f.z ?? 0) - (prevZ ?? f.z ?? 0);
    prevX = f.x;
    prevZ = f.z;
    const len = Math.hypot(dx, dz),
      step = Math.min(Math.max(dt, 0), 0.1);
    if (f.moving && len > 0.0001) {
      along = mix(along, (dx * (f.fx || 0) + dz * (f.fz || 0)) / len, 1 - Math.exp(-step * 15));
      across = mix(
        across,
        ((dx * (f.fz || 0) - dz * (f.fx || 0)) * mirror) / len,
        1 - Math.exp(-step * 15),
      );
    }
    pace = mix(pace, f.moving ? 1 : 0, 1 - Math.exp(-step * 17));
    gait += Math.min(17, 7 + Math.min(4.6, len / Math.max(0.001, step)) * 1.85) * pace * step;
    const stride = sin(gait) * pace;
    const blocking = a === 'guard';
    // The contact is delivered immediately, even if auto-guard has only
    // just raised the arms. Recover through a bent leg while holding guard.
    const resist = blocking ? clamp((f.blockTime || 0) / 0.26) : 0;
    stance = mix(stance, blocking ? 1 : 0, 1 - Math.exp(-step * (blocking ? 38 : 26)));
    if (resist) stance = Math.max(stance, ramp(0.24, 0.87, resist));
    mat.uniforms.block.value = resist * resist;
    endTime = a === 'ko' || a === 'win' ? endTime + step : 0;
    const ko = a === 'ko' ? ramp(0, 0.52, endTime) : 0,
      victory = a === 'win' ? ramp(0.06, 0.64, endTime) : 0;
    const hit = a === 'hit' ? (1 - ramp(0.272, 0.98, p)) * (f.duration > 0.22 ? 1 : 0.843) : 0;
    const blend = (speed) => (ready ? 1 - Math.exp(-step * speed) : 1);
    const fast = beat.attack || resist || hit || (a === 'skill' && id !== 2);
    // A strike is locked at contact, including frames paused for hit stop.
    const lock = beat.contact >= 0.999 || (id === 3 && a === 'skill' && p > 0.127 && p < 0.17);
    const bodyBlend = lock ? 1 : blend(fast ? 67 : 30),
      handBlend = lock ? 1 : blend(fast ? 93 : 41),
      legBlend = lock ? 1 : blend(fast ? 82 : 32);
    const casting = a === 'grab' || (id === 2 && a === 'skill'),
      back = a === 'skill' && id === 2;
    const held = a === 'held',
      thrown = a === 'thrown';
    const catchAt = back ? 0.24 : 0.18,
      releaseAt = back ? 0.52 : 0.46;
    const time = f.clock ?? p * (f.duration || 0.86);
    const reach = casting ? pulse(time, 0, catchAt * 0.93, releaseAt + 0.012, releaseAt + 0.294) : 0;
    const hoist =
      casting && f.connected ? pulse(time, catchAt, releaseAt, releaseAt + 0.067, releaseAt + 0.296) : 0;
    const arc = thrown ? clamp(p / 0.79) : 0,
      fall = thrown ? pulse(p, 0.039, 0.45, 0.71, 0.94) : 0;
    const landing = thrown ? pulse(p, 0.58, 0.8, 0.825, 0.991) : 0;
    const rise = held ? ramp(0, 1, p) : 0;
    const weight = f.backThrow ? 0.405 : 0.245;
    const airborne = held
      ? rise * weight
      : thrown
        ? (1 - arc) * weight + 4 * arc * (1 - arc) * (f.backThrow ? 0.641 : 0.387)
        : 0;
    rig.position.y = mix(rig.position.y, airborne, blend(58));
    const dash = a === 'dodge' ? pulse(p, 0, 0.182, 0.599, 0.99) : 0;
    // Resolve the actual dodge direction into the actor's local frame so
    // sidesteps lead with the outside shoulder, retreats with the hips.
    const slide = dash * mirror * ((f.dx || 0) * (f.fz || 0) - (f.dz || 0) * (f.fx || 0));
    const surge = dash * ((f.dx || 0) * (f.fx || 0) + (f.dz || 0) * (f.fz || 0));
    const slip = a === 'dodge' ? pulse(p, 0.05, 0.33, 0.432, 0.725) : 0;
    const brace =
      stance * Math.max(clamp(Math.hypot(f.vx || 0, f.vz || 0) * 0.42), ramp(0, 0.85, resist));
    const stagger = a === 'hit' && f.duration > 0.22;
    const blasted = stagger && f.duration > 0.46;
    // An upper-body snap leads the launch. Tuck, then catch the ground
    // with the back leg before pushing back into the ordinary stance.
    const flight = blasted ? clamp((p - 0.035) / 0.686) : 0;
    const launch = 4 * flight * (1 - flight);
    const catchStep = stagger ? pulse(p, 0.57, 0.765, 0.79, 0.986) : 0;
    const light = a === 'light' ? beat.drive : 0;
    const heavy = a === 'heavy' ? beat.drive : 0;
    const wind = a === 'heavy' || a === 'light' ? beat.wind : 0;
    const pass = a === 'heavy' || a === 'light' ? beat.follow : 0;
    const kick = a === 'kick' ? beat.drive : 0;
    const chamber = a === 'kick' ? beat.wind : 0;
    const grab = reach;
    const star = a === 'star' ? beat.drive : 0;
    const skill = a === 'skill' ? pulse(p, 0, 0.164, 0.687, 0.953) : 0;
    const drive = id === 0 || id === 3 ? skill : 0;
    const charge = a === 'super' ? beat.wind : 0;
    const finish = a === 'super' ? beat.contact + beat.follow * 0.67 : 0;
    const [load, strike] = castMotion[id];
    const cast = (i) => load[i] * charge + strike[i] * finish;
    const split = a === 'super' && id === 1 ? pulse(time, 0.405, 0.684, 0.834, 1.057) : 0;
    const settle = id === 1 && a === 'super' ? pulse(time, 0.866, 1.019, 1.04, 1.143) : 0;
    const drop = id === 1 ? 0.331 : id === 2 ? 0.117 : 0.224;
    const leap =
      0.34 * launch +
      0.395 * split +
      (id === 1 && a === 'heavy' ? 0.39 * wind + 0.245 * beat.contact : 0) +
      (id === 3 ? 0.212 : id === 4 ? 0.179 : 0) * kick +
      (id === 1 || id === 4 ? 0.092 : 0) * slip;
    const lift =
      stanceHeight[id] +
      0.014 * breath -
      0.045 * pace +
      0.042 * Math.abs(stride) +
      leap -
      0.127 * stance -
      0.082 * brace -
      0.218 * catchStep -
      0.191 * settle -
      drop * dash -
      0.087 * light -
      [0.173, 0.088, 0.242, 0.253, 0.105, 0.052][id] * heavy -
      (beat.heavy ? 0.158 : 0.052) * wind -
      0.082 * pass -
      0.046 * chamber -
      [0.078, 0.405, 0.193, 0.058, 0.072, 0.031][id] * kick -
      0.081 * grab -
      0.105 * hit -
      0.122 * drive +
      cast(0) -
      0.052 * star +
      0.028 * victory +
      0.091 * hoist -
      0.187 * landing -
      0.079 * fall;
    const dip = mix(lift, 0.174, ko);
    const tilt =
      [0.18, 0.369, 0.099, -0.024, 0.301, 0.085][id] +
      0.081 * pace +
      0.255 * dash +
      0.302 * surge +
      0.228 * light +
      [0.477, 0.438, 0.543, 0.629, 0.333, 0.256][id] * heavy +
      0.183 * pass -
      (beat.heavy ? 0.373 : 0.204) * wind +
      0.144 * chamber -
      [0.495, 0.32, 0.055, 0.411, 0.301, 0.558][id] * kick +
      0.174 * grab +
      0.227 * drive -
      0.726 * hit +
      0.21 * stance -
      0.282 * brace -
      0.299 * launch +
      0.404 * catchStep +
      cast(1) +
      0.225 * star -
      0.241 * hoist +
      0.196 * rise -
      0.624 * fall +
      0.32 * landing -
      0.118 * victory;
    const twist =
      [-0.712, -0.476, -0.547, -0.961, -0.611, -0.752][id] +
      0.034 * breath +
      0.18 * stride -
      (id === 4 && beat.heavy ? -1.002 : beat.heavy ? 0.696 : 0.51) * wind +
      [1.219, 0.561, 1.163, 1.293, 1.211, 1.292][id] * light +
      [0.753, 0.49, 0.65, 1.258, -0.411, 0.806][id] * heavy +
      [f.follow ? -0.84 : 0.596, 0.25, 0.097, 0.735, beat.heavy ? -0.52 : 0.481, 0.718][id] * pass -
      0.372 * star +
      0.376 * stance -
      0.26 * chamber +
      0.908 * kick -
      0.311 * dash +
      0.28 * grab +
      0.291 * drive -
      0.433 * hit +
      cast(2) +
      0.187 * hoist -
      0.17 * fall;
    const stepIn =
      (id === 0 || id === 2 ? 0.085 : 0.179) * light +
      (id === 5 ? 0.354 : id === 0 ? 0.164 : 0.226) * heavy +
      0.114 * star +
      cast(3);
    const hipZ =
      stride * 0.027 +
      stepIn +
      0.101 * grab +
      0.1 * drive +
      0.169 * surge -
      0.158 * hit -
      0.082 * launch -
      (beat.heavy ? 0.191 : 0.121) * wind -
      0.087 * stance -
      0.165 * brace +
      [0.193, 0.242, 0.313, 0.167, 0.735, 0.184][id] * kick;
    body.position.lerp(bodyPoint.set(0.076 * kick + 0.163 * slide, dip, hipZ), bodyBlend);
    const roll =
      0.026 * breath -
      0.132 * light -
      0.147 * heavy +
      0.271 * hit +
      0.178 * kick -
      0.309 * slide +
      0.095 * wind +
      cast(4) +
      0.114 * brace;
    turn(body, mix(tilt, -1.57, ko), mix(twist, 0, ko), mix(roll, 0.013, ko), bodyBlend);
    turn(
      head,
      0.006 - 0.844 * tilt - 0.417 * hit - 0.107 * victory + 0.013 * breath + 0.107 * stance,
      -twist * 0.817 - 0.206 + 0.363 * hit,
      0.034 * breath - 0.168 * hit - 0.21 * roll,
      blend(42),
    );
    if (ko) head.rotation.x = mix(head.rotation.x, 0.31, ko);
    elevation = rig.position.y + leap * size;
    height = Math.max(
      0.56,
      fighterHeight[id] + (body.position.y - stanceHeight[id]) * size + rig.position.y - 0.665 * ko,
    );
    const air =
      pace * 0.42 +
      dash * 0.69 +
      0.481 * drive +
      0.352 * heavy +
      0.25 * kick +
      0.594 * finish +
      0.388 * launch;
    if (pony)
      turn(
        pony,
        -0.124 + 0.128 * sin(phase + 0.57) + 0.65 * air,
        0.094 * cos(phase) + 0.4 * twist,
        0.114 * breath,
        blend(13),
      );
    if (cape) turn(cape, -0.089 + 0.124 * breath + 0.228 * air, -0.521 * twist, 0.112 * breath, blend(11));
    for (const { s, leg, arm, blade, tail } of limbs) {
      const front = s === 1,
        forward = stride * s,
        up = Math.max(0, s * cos(gait)) * pace,
        raise = front ? 0 : kick;
      const footX =
        s * [0.197, 0.252, 0.277, 0.186, 0.185, 0.163][id] +
        forward * across * 0.218 +
        0.089 * s * stance +
        slide * (front ? 0.355 : -0.054);
      const footZ =
        s * ([0.299, 0.353, 0.251, 0.235, 0.37, 0.192][id] + dash * 0.126 - 0.17 * pace) +
        forward * along * 0.347 +
        drive * (front ? 0.102 : -0.107) +
        stepIn * (front ? 1.37 : 0.086) +
        0.084 * surge -
        0.142 * hit -
        (front ? 0.142 : 0.054) * wind -
        (front ? 0.016 : 0.212) * brace -
        (front ? 0.032 : 0.291) * catchStep +
        (front ? 0.068 * kick : 0);
      const footY = 0.099 + up * 0.224 + leap + (front ? 0.177 * slip : 0.198 * hit + 0.052 * wind);
      scratch.copy(body.position);
      scratch.x += 0.109 * wide * s;
      scratch.y -= 0.002;
      goal.set(footX, footY, footZ);
      if (!front && a === 'kick') {
        // Chamber first, then travel through the contact, then fold the knee.
        // Sumi sweeps across the shins, Daigo stamps down and Raito drives
        // the knee itself forward, keeping the foot folded under him.
        const knee = id === 4,
          stamp = id === 2,
          sweep = id === 1;
        const peak = [0.823, 0.231, 0.124, 1.043, 0.493, 1.416][id];
        const pass = beat.follow,
          press = beat.contact;
        const tuck = chamber + pass;
        goal.x += tuck * ((sweep ? -0.559 : -0.19) - footX) + press * (-0.065 - footX);
        goal.y +=
          tuck * ((stamp ? 0.882 : sweep ? 0.32 : 0.61) + leap - footY) + press * (peak + leap - footY);
        goal.z += tuck * ((stamp ? 0.341 : 0.147) - footZ) + press * ((knee ? 0.998 : 1.366) - footZ);
        if (sweep) {
          goal.x += pass * 0.815;
          goal.z += pass * 0.238;
        }
        if (stamp) {
          goal.z += pass * 0.517;
          goal.y -= pass * 0.744;
        }
      }
      goal.lerp(pole.set(s * 0.269, 0.123, 0.84), ko);
      pole.set(s * [0.563, 0.517, 0.618, 0.327, 0.432, 0.289][id], 0.129, 1);
      if (!front && a === 'kick')
        pole.lerp(
          lead.set(-0.155, 0.972, id === 4 ? 1.108 : 0.274),
          clamp(chamber + kick + beat.follow),
        );
      if (launch || split)
        goal.lerp(lead.set(s * 0.237, front ? 0.421 : 0.195, front ? 0.562 : -0.211), launch + split);
      const tuck = rise + fall;
      if (held || thrown) goal.lerp(lead.set(s * 0.193, 0.278 + s * 0.119, 0.281 + s * 0.27), tuck);
      leg.place(scratch, goal, pole, legBlend);
      turn(
        leg.end,
        0.147 * up + (0.136 * (id === 4) - 0.111) * raise - 0.788 * ko,
        front ? 0.135 + 0.335 * kick : -0.43 + raise * 0.45,
        s * ko * 0.276,
        legBlend,
      );
      tail.position.copy(body.position);
      tail.position.y += 0.006;
      tail.position.z -= 0.038;
      turn(
        tail,
        0.105 + 0.396 * air + 0.058 * sin(phase + s) + ko * 1.208,
        twist * 0.3,
        s * (0.059 + 0.04 * breath),
        blend(16),
      );
      let [x, y, z, pitch, yaw, roll] = handTarget(
        id,
        s,
        a,
        p,
        pace,
        breath,
        stride,
        hit,
        stance,
        dash,
        ko,
        victory,
        f.follow,
        beat,
      );
      scratch
        .set(s * 0.231 * wide, 0.441 * torsoScale, 0.012)
        .applyQuaternion(body.quaternion)
        .add(body.position);
      goal.set(x, body.position.y + y * torsoScale, body.position.z + z);
      // The second hand rides the shaft, even through a wide swing.
      if (front && (id === 0 || id === 3)) {
        const brace =
          id === 3
            ? clamp(light + heavy + wind + pass + stance + drive + charge + finish)
            : beat.heavy
              ? clamp(wind + heavy + pass)
              : clamp(charge + finish + stance);
        if (brace) {
          const grip = limbs[0].arm.end;
          const braceUp = clamp(stance + charge + finish);
          const offset = id === 3 ? mix(-0.367, 0.445, braceUp) : mix(-0.137, 0.314, stance);
          lead.set(0, offset, 0).applyQuaternion(grip.quaternion).add(grip.position);
          goal.lerp(lead, brace);
        }
      }
      if (reach) {
        const victim = f.heldId ?? 0;
        // Hands meet the ribs at the actual hold distance. Stow long blades to
        // the outside of the grip for the catch, lift, and release.
        const pull = f.connected ? pulse(time, catchAt, catchAt + 0.121, releaseAt - 0.109, releaseAt) : 0;
        const gripRadius = 0.168 * widths[victim] * sizes[victim];
        const level = (stanceHeight[victim] + 0.285) * sizes[victim] + hoist * (back ? 0.341 : 0.202);
        const depth = 0.97 - 0.104 - 0.052 * pull - (id === 2 ? 0.141 : 0);
        goal.lerp(
          lead.set((s * gripRadius) / size, Math.min(level / size, body.position.y + 0.609), depth / size),
          reach,
        );
        pitch = mix(pitch, 0.16, reach);
        yaw = mix(yaw, s * 0.488, reach);
        roll = mix(roll, -s * 0.898, reach);
      }
      if (ko) goal.lerp(lead.set(s * 0.663, 0.098, -0.506), ko);
      pole.set(s * 0.78, -1, -0.668);
      arm.place(scratch, goal, pole, handBlend);
      turn(arm.end, pitch, yaw, roll, handBlend);
      if (id === 2) {
        arm.end.position.addScaledVector(
          scratch.copy(arm.end.position).sub(arm.lower.position).normalize(),
          0.084,
        );
        arm.end.quaternion.copy(arm.lower.quaternion);
      }
      if (blade) {
        if (id === 0) blade.scale.y = 1 + (f.extended ? 0.744 * heavy : 0);
        if (id === 5) blade.scale.x = 1 - (s < 0 ? 0.81 * light : 0);
      }
    }
    if (chain) {
      const hand = limbs[1].arm.end;
      lead.set(0, -0.17, 0).applyQuaternion(limbs[0].arm.end.quaternion).add(limbs[0].arm.end.position);
      ball.copy(hand.position);
      ball.y -= 0.324 + 0.061 * cos(phase);
      ball.z += 0.095;
      ball.x += 0.067 * breath;
      if (a === 'heavy') {
        // Raito winds the weight around his flank, releases it on the
        // same tick as Thunder Weight, then lets the far end overtake him.
        const sweep = 1.972 * (beat.wind - beat.follow);
        ball.lerp(
          goal.set(2.249 * sin(sweep), dip + 0.338 + 0.79 * beat.wind, 2.537 * cos(sweep)),
          clamp(beat.wind + beat.contact + beat.follow),
        );
      }
      if (a === 'skill')
        ball.lerp(goal.set(0, dip + 0.286, 4.963), pulse(p, 0.071, 0.311, 0.46, 0.749));
      if (a === 'super') {
        // Use absolute cast seconds. The charge arc cannot change phase
        // when a confirmed hit shortens the recovery.
        const orbit = time * tau * 2.4;
        ball.lerp(goal.set(0.96 * cos(orbit), dip + 1.218, 1.27 * sin(orbit)), charge);
        ball.lerp(goal.set(0.27, dip + 1.912, 0.624), beat.contact);
        ball.lerp(goal.set(0.81, dip + 0.291, 1.55), beat.follow);
      }
      chain(lead, hand.position, ball, 0.074 * breath, phase);
    }
    const eyelid = (t + id * 0.413 + side * 1.102) % 3.69;
    mat.uniforms.blink.value = Math.max(ko, hit * 0.852, 0.983 * pulse(eyelid, 2.8, 2.88, 2.914, 3.01));
    mat.uniforms.power.value =
      (f.energy >= 50 ? 0.17 + 0.112 * breath : 0) +
      charge * (1.05 + 0.115 * sin(time * 27)) +
      1.51 * finish +
      0.27 * skill +
      (f.charged ? 0.31 : 0);
    ready = true;
    mat.uniforms.flash.value = hit * (1 - ramp(0.068, 0.542, p)) * 0.89;
  }
  function dispose() {
    root.traverse((n) => {
      if (n.geometry) n.geometry.dispose();
    });
    mat.dispose();
  }
  pose({ action: 'idle' }, 0, 0);
  return {
    root,
    pose,
    dispose,
    trails: tracker.trails,
    sampleTrails: tracker.sampleTrails,
    get height() {
      return height;
    },
    get elevation() {
      return elevation;
    },
  };
}
