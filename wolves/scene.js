// The 3D campsite: models, light, camera and the little films between rounds.
import * as T from './three.js';
const { Vector3: V3, MathUtils: M } = T;
const TAU = Math.PI * 2, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const wait = s => new Promise(r => setTimeout(r, s * 1000));
export const CHARS = ['wanderer', 'mage', 'knight', 'barbarian', 'scout'];
const calmMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* sky, fog and light for each time of day */
const MOOD = {
  night: { top: '#0a1226', mid: '#1d2142', low: '#5a2a3a', fog: '#1a1a30', hemi: ['#5870b0', '#2a1a1c', 1.15], sun: ['#a9c0ff', 1.5], fire: 24, star: 1, moon: 1 },
  dawn: { top: '#3c4f8a', mid: '#d9776a', low: '#ffc489', fog: '#b9727a', hemi: ['#ffc9b0', '#5a3a30', 1.5], sun: ['#ffb27a', 2.6], fire: 16, star: .15, moon: .35 },
  day: { top: '#5f8fc0', mid: '#a9c6cf', low: '#ffe0b0', fog: '#b9c2b4', hemi: ['#e6f0ff', '#6a5a40', 2], sun: ['#fff0d0', 3.1], fire: 8, star: 0, moon: 0 },
  dusk: { top: '#2b2450', mid: '#a13f4a', low: '#ff8a4a', fog: '#6d3a48', hemi: ['#ff9f8a', '#3a2228', 1.3], sun: ['#ff8a55', 2.4], fire: 18, star: .4, moon: .7 }
};

export async function createScene(canvas, labels, progress = () => { }) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  let dpr = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(dpr);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(48, 1, .1, 140);
  scene.fog = new T.Fog('#1a1a30', 12, 46);
  const U = { t: { value: 0 } };

  /* ---------- load ---------- */
  const files = [...CHARS, 'werewolf', 'anims', 'props', 'gear'], L = new T.GLTFLoader(), G = {};
  let done = 0;
  await Promise.all(files.map(async f => { G[f] = await L.loadAsync(`m/${f}.glb`); progress(++done / files.length); }));
  const CLIP = Object.fromEntries(G.anims.animations.map(a => [a.name, a]));

  /* ---------- sky ---------- */
  const sky = new T.Mesh(new T.SphereGeometry(90, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() }, c: { value: new T.Color() } },
    vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 a,b,c;varying float h;void main(){vec3 k=mix(c,b,smoothstep(-.02,.22,h));gl_FragColor=vec4(mix(k,a,smoothstep(.15,.7,h)),1.);\n#include <colorspace_fragment>\n}'
  })); sky.renderOrder = -10; scene.add(sky);
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const glow = (color, size, op = 1) => { const s = new T.Sprite(new T.SpriteMaterial({ map: dot, color, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, fog: false })); s.scale.setScalar(size); return s; };
  const points = (n, f, size, color, op = 1) => { const p = new Float32Array(n * 3); for (let i = 0; i < n; i++)p.set(f(i), i * 3); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.Points(g, new T.PointsMaterial({ size, map: dot, color, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending, fog: false })); m.frustumCulled = false; return m; };
  const stars = points(420, () => { const y = rnd(.08, .95), a = rnd(TAU), r = Math.sqrt(1 - y * y); return [r * Math.cos(a) * 80, y * 80, r * Math.sin(a) * 80]; }, .7, '#dfe6ff'); scene.add(stars);
  const MOON = new V3(-14, 25, -66), moon = new T.Group();
  const moonBall = new T.Mesh(new T.SphereGeometry(7.5, 32, 24), new T.ShaderMaterial({
    fog: false, transparent: true, uniforms: { o: { value: 1 } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float o;varying vec3 p;float h(vec3 q){return fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5);}float n(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    void main(){float k=n(p*3.)*.65+n(p*8.)*.35;gl_FragColor=vec4(mix(vec3(.93,.62,.36),vec3(1.,.93,.78),smoothstep(.32,.62,k)),o);\n#include <colorspace_fragment>\n}` }));
  const halo = glow('#ffb070', 46, .5); moon.add(moonBall, halo); moon.position.copy(MOON); scene.add(moon);

  /* ---------- light ---------- */
  const hemi = new T.HemisphereLight('#fff', '#000', 1), sun = new T.DirectionalLight('#fff', 1), fire = new T.PointLight('#ff9a55', 30, 22, 1.7);
  sun.position.set(-7, 13, -9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 }); sun.shadow.bias = -.0015; sun.shadow.normalBias = .03;
  const front = new T.DirectionalLight('#ffd9b8', .5); scene.add(front, front.target);
  fire.position.set(0, 1.5, 0); scene.add(hemi, sun, fire);

  /* ---------- hand-painted look: soft brush strokes over plain colors ---------- */
  const NOISE = 'float pH(vec3 q){return fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5);}float pN(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(mix(pH(i),pH(i+vec3(1,0,0)),f.x),mix(pH(i+vec3(0,1,0)),pH(i+vec3(1,1,0)),f.x),f.y),mix(mix(pH(i+vec3(0,0,1)),pH(i+vec3(1,0,1)),f.x),mix(pH(i+vec3(0,1,1)),pH(i+vec3(1,1,1)),f.x),f.y),f.z);}';
  const painted = (m, code, key) => { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPt=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPt;' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n' + code); }; m.customProgramCacheKey = () => key; return m; };
  const STROKES = 'float pa=pN(vPt*vec3(5.,1.6,5.)),pb=pN(vPt*vec3(17.,5.,17.)+9.);diffuseColor.rgb*=.68+.42*pa+.26*pb;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.16,1.02,.82),smoothstep(.5,.8,pa));';
  const GROUND = `float ga=pN(vPt*.55),gb=pN(vPt*2.1+5.),gc=pN(vPt*vec3(9.,1.,4.)+2.),gd=pN(vPt*22.);diffuseColor.rgb*=.62+.4*ga+.3*gb+.18*gc;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.7,1.1,.75)+vec3(0.,.012,0.),smoothstep(.52,.68,gb)*smoothstep(4.,7.,length(vPt.xz)));float leaf=smoothstep(.83,.88,gd)*smoothstep(.45,.6,ga);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.3,.1,.03),vec3(.34,.2,.05),gc),leaf*.75);
    float pr=length(vPt.xz);diffuseColor.rgb*=mix(.32,1.,smoothstep(.7,1.9,pr));`;

  /* ---------- ground ---------- */
  const bump = (x, z) => { const r = Math.hypot(x, z); return r < 8 ? 0 : (Math.sin(x * .31) * Math.cos(z * .27) * .55 + Math.sin(x * .11 + z * .17) * .8) * M.smoothstep(r, 8, 20) + M.smoothstep(r, 24, 44) * 3.2; };
  { const g = new T.CircleGeometry(56, 72, 0, TAU), rings = new T.RingGeometry(0, 56, 80, 40); g.dispose(); rings.rotateX(-Math.PI / 2); const p = rings.attributes.position, c = new Float32Array(p.count * 3), k = new T.Color(), grass = new T.Color('#3f5a34'), dirt = new T.Color('#7a5a3e'), dark = new T.Color('#2d4430');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z) + Math.sin(Math.atan2(z, x) * 5) * .5; p.setY(i, bump(x, z)); k.copy(dirt).lerp(grass, M.smoothstep(r, 4.6, 7)).lerp(dark, M.smoothstep(r, 9, 24)); const n = .9 + Math.random() * .2; c.set([k.r * n, k.g * n, k.b * n], i * 3); }
    rings.setAttribute('color', new T.BufferAttribute(c, 3)); rings.computeVertexNormals(); const m = new T.Mesh(rings, painted(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), GROUND, 'ground')); m.receiveShadow = true; scene.add(m); }
  const std = (color, o = {}) => painted(new T.MeshStandardMaterial({ color, roughness: .9, flatShading: true, ...o }), STROKES, 'strokes');
  const inst = (geo, mat, list, shadow) => { const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D(); list.forEach((e, i) => { o.position.set(e.x, e.y ?? bump(e.x, e.z), e.z); o.rotation.set(e.rx || 0, e.r || 0, e.rz || 0); o.scale.setScalar(e.s || 1); if (e.sy) o.scale.y = e.sy; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = !!shadow; m.receiveShadow = !!shadow; m.frustumCulled = false; scene.add(m); return m; };
  const prop = n => { let m; G.props.scene.traverse(o => { if (o.name === n) m = o; }); return m; };
  const geoOf = n => { const o = prop(n), g = []; o.updateWorldMatrix(true, true); o.traverse(x => { if (x.isMesh) g.push(x.geometry.clone().applyMatrix4(x.matrixWorld)); }); const r = g.length > 1 ? T.mergeGeometries(g) : g[0]; let mat; o.traverse(x => { if (x.isMesh) mat = x.material; }); return [r, mat]; };
  { // pines: the pack's trees are autumn orange, so shift them to deep green
    const sizes = ['large', 'medium', 'small'].map(s => geoOf('tree_pine_orange_' + s)), mat = sizes[0][1].clone();
    mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif(diffuseColor.r>diffuseColor.b*2.2&&diffuseColor.r>.04){float l=dot(diffuseColor.rgb,vec3(.4,.5,.1));diffuseColor.rgb=mix(vec3(.025,.1,.085),vec3(.12,.33,.2),l*1.5);}'); };
    const spots = [[], [], []]; for (let i = 0; i < 900 && spots.flat().length < 190; i++) { const a = rnd(TAU), r = 15.5 + Math.pow(Math.random(), .8) * 24, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(M.euclideanModulo(Math.atan2(z, x) - Math.atan2(MOON.z, MOON.x) + Math.PI, TAU) - Math.PI) < .2 && r < 30) continue; if (spots.flat().some(s => Math.hypot(s.x - x, s.z - z) < 1.7)) continue; spots[rnd(3) | 0].push({ x, z, r: rnd(TAU), s: rnd(1.25, 2.1) }); }
    spots.forEach((l, i) => inst(sizes[i][0], mat, l, true));
    const [dg, dm] = geoOf('tree_dead_medium'); inst(dg, dm, [[14.5, 4, 1.6], [-14.6, -6, 1.8], [9, -13.5, 1.5]].map(([x, z, s]) => ({ x, z, s, r: rnd(TAU) })), true);
  }
  { const g = new T.ConeGeometry(.05, .34, 3); g.translate(0, .15, 0); const l = []; for (let i = 0; i < 700; i++) { const a = rnd(TAU), r = 5.8 + Math.random() * 13; l.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: rnd(TAU), rz: rnd(-.3, .3), s: rnd(.7, 1.7) }); } inst(g, std('#4c6b3a'), l); }
  { const g = new T.DodecahedronGeometry(.24, 0), l = []; for (let i = 0; i < 13; i++) { const a = i / 13 * TAU; l.push({ x: Math.cos(a) * 1.05, z: Math.sin(a) * 1.05, y: .08, r: rnd(TAU), s: rnd(.8, 1.2) }); } for (let i = 0; i < 26; i++) { const a = rnd(TAU), r = rnd(7.5, 18); l.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: rnd(TAU), s: rnd(1, 4) }); } inst(g, std('#77716f'), l, true); }
  const wood = std('#6b432a');
  { const g = new T.CylinderGeometry(.11, .13, 1.5, 7), l = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; l.push({ x: Math.cos(a) * .3, z: Math.sin(a) * .3, y: .38, r: -a, rz: .95 }); } inst(g, std('#3d241a'), l, true); }
  const tents = [];
  { // tents
    const tent = c => { const g = new T.Group(), w = 1.5, h = 1.9, d = 1.7, tri = (pts, col, dbl) => { const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); b.computeVertexNormals(); const m = new T.Mesh(b, std(col, { side: T.DoubleSide })); m.castShadow = true; g.add(m); };
      tri([[-w, 0, d], [-w, 0, -d], [0, h, -d], [-w, 0, d], [0, h, -d], [0, h, d]], c); tri([[w, 0, -d], [w, 0, d], [0, h, d], [w, 0, -d], [0, h, d], [0, h, -d]], c); tri([[-w, 0, -d], [w, 0, -d], [0, h, -d]], c); tri([[-w, 0, d], [-.5, 0, d], [0, h, d]], '#f0dcb8'); tri([[w, 0, d], [0, h, d], [.5, 0, d]], '#f0dcb8'); tri([[-.5, 0, d - .05], [.5, 0, d - .05], [0, h, d - .05]], '#1b1116');
      const pole = new T.Mesh(new T.CylinderGeometry(.05, .05, 2.2, 6), wood); pole.position.set(0, 1.1, d + .05); g.add(pole); return g; };
    [['#d9542f', .5], ['#2f7f79', 2.35], ['#e0a03c', 4.1]].forEach(([c, a]) => { const t = tent(c), r = 9.2; t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); t.lookAt(0, 0, 0); t.scale.setScalar(1.35); scene.add(t); tents.push(t); const l = prop('lantern_standing').clone(); l.scale.setScalar(1.1); l.position.set(Math.cos(a + .22) * 8, 0, Math.sin(a + .22) * 8); scene.add(l); const s = glow('#ffb45a', 1.7, .8); s.position.copy(l.position).y = .6; scene.add(s); }); }

  /* ---------- fire ---------- */
  const flames = new T.Mesh(new T.PlaneGeometry(2.3, 3), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: U.t, k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float t,k;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 p=vec2(u.x-.5,u.y);float a=n(vec2(p.x*5.,p.y*3.5-t*2.6))*.6+n(vec2(p.x*11.,p.y*7.-t*4.2))*.4;p.x+=(a-.5)*.3*p.y;float w=.3*(1.-pow(p.y,.8))*smoothstep(-.02,.16,p.y);float f=smoothstep(w,w*.15,abs(p.x))*smoothstep(1.,.3,p.y+a*.42);
    vec3 c=mix(vec3(1.,.16,.03),vec3(1.,.62,.12),smoothstep(.2,.75,f));c=mix(c,vec3(1.,.93,.6),smoothstep(.72,1.,f*(1.-p.y*.6)));gl_FragColor=vec4(c*1.5,f*k);\n#include <colorspace_fragment>\n}` }));
  flames.position.y = 1.55; scene.add(flames);
  const fireGlow = glow('#ff7a2c', 6.5, .5); fireGlow.position.y = 1; fireGlow.material.depthTest = false; scene.add(fireGlow);
  const drift = (n, color, size, fn) => { const s = new Float32Array(n).map(() => Math.random()), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('s', new T.BufferAttribute(s, 1)); const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: U.t, c: { value: new T.Color(color) }, k: { value: 1 }, z: { value: size } }, vertexShader: `attribute float s;uniform float t,z;varying float o;void main(){vec3 p;${fn}vec4 v=modelViewMatrix*vec4(p,1.);gl_PointSize=z*(300./-v.z);gl_Position=projectionMatrix*v;}`, fragmentShader: 'uniform vec3 c;uniform float k;varying float o;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c,smoothstep(.5,.05,d)*o*k);}' })); m.frustumCulled = false; scene.add(m); return m; };
  drift(46, '#ff9a3d', .11, 'float l=fract(t*(.16+s*.2)+s*17.);p=vec3(sin(s*50.+t*1.3)*(.25+l*1.1),.5+l*6.,cos(s*91.+t)*(.25+l*1.1));o=(1.-l)*.95;');
  const flies = drift(60, '#d6ff8a', .13, 'float a=s*63.+sin(t*.13+s*20.)*.4,r=6.5+fract(s*31.)*9.;p=vec3(cos(a)*r,.5+fract(s*77.)*2.2+sin(t*.7+s*40.)*.35,sin(a)*r);o=pow(max(0.,sin(t*1.5+s*90.)),3.);');
  const mist = []; for (let i = 0; i < 9; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: dot, color: '#8ea2d8', transparent: true, opacity: .1, depthWrite: false })); s.scale.set(13, 3, 1); s.userData = { a: i / 9 * TAU, r: rnd(9, 15) }; scene.add(s); mist.push(s); }

  /* ---------- people ---------- */
  // each hero has one main cloth color, and only that color changes to the player's own; uW darkens the Shadow wolf
  const HUE = [8, 35, 78, 137, 180, 226, 271, 324], CLOTH = { wanderer: [180, 40, .3, 1.3], mage: [278, 52, .3, 2.6], knight: [222, 45, .3, 1.5], barbarian: [14, 9, .8, 1.1], scout: [92, 62, .3, 2.1] };
  const skinShader = u => s => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT,uW;uniform vec4 uK;').replace('#include <map_fragment>', `#include <map_fragment>
    {vec3 c=diffuseColor.rgb;float x=max(c.r,max(c.g,c.b)),n=min(c.r,min(c.g,c.b)),d=x-n+1e-5,h=x==c.r?mod((c.g-c.b)/d,6.):x==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.;
    float o=abs(mod(h*60.-uK.x+540.,360.)-180.),k=uT<0.?0.:(1.-smoothstep(uK.y*.7,uK.y,o))*smoothstep(uK.z-.08,uK.z+.08,d/(x+1e-4));
    float a=radians(uT-uK.x),e=cos(a),q=sin(a),l=dot(c,vec3(.25,.65,.1));vec3 w=vec3(.57735),z=max(c*e+cross(w,c)*q+w*dot(w,c)*(1.-e),0.);z*=mix(1.,l/(dot(z,vec3(.25,.65,.1))+1e-4),.6);c=mix(c,z*uK.w,k);
    c=mix(c,vec3(.13,.1,.2)*(.3+l*2.4),uW);diffuseColor.rgb=c;}`).replace('#include <opaque_fragment>', `outgoingLight+=(diffuseColor.rgb*.5+.02)*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6);\n#include <opaque_fragment>`); };
  const BASE = Object.fromEntries([...CHARS, 'werewolf'].map(n => [n, G[n].scene])), HELD = {};
  const SLOT = { Mage_Hat: ['head', .43, .27], Barbarian_Hat: ['head', .43, -.01], Spellbook_open: ['handslotl', .62], Round_Shield: ['handslotl', .8], '2H_Crossbow': ['handslotr', .72], '1H_Wand': ['handslotr', .8], Mug: ['handslotr', .55] };
  G.gear.scene.traverse(o => { const k = SLOT[o.name]; if (k) HELD[o.name] = { o: (() => { const c = o.clone(); c.position.multiplyScalar(k[1]); if (k[2] !== undefined) c.position.y = k[2]; c.scale.multiplyScalar(k[1]); return c; })(), slot: k[0] }; });
  // the clips were made for a much smaller body: keep the turns of every joint, and rescale only how the hips travel
  const CL = {}, OLD = .4057, RELAX = /^(Idle|Sit_|Walking|Unarmed_Idle|Lie)/;
  const clipFor = (who, n) => CL[who + n] ||= (() => { const c = CLIP[n].clone(), b = {}; BASE[who].traverse(o => b[o.name] = o); const r = b.hips.position, k = r.y / OLD, Q = new T.Quaternion(), A = new T.Quaternion(), sit = n.startsWith('Sit_'), lie = n.startsWith('Lie');
    c.tracks = c.tracks.filter(t => { const i = t.name.lastIndexOf('.'), o = t.name.slice(0, i), p = t.name.slice(i + 1); if (!b[o]) return false; if (p === 'quaternion') { if (/^upperarm/.test(o) && RELAX.test(n)) { A.setFromAxisAngle(new V3(0, 0, 1), o.endsWith('l') ? -.32 : .32); t.values = t.values.slice(); for (let j = 0; j < t.values.length; j += 4) Q.fromArray(t.values, j).premultiply(A).toArray(t.values, j); } return true; }
      if (p !== 'position' || o !== 'hips') return false; const v = t.values = t.values.slice(); for (let j = 0; j < v.length; j += 3) { v[j] = r.x + v[j] * k; v[j + 1] = sit ? .74 + (v[j + 1] - .48) * k : lie ? .24 : n === 'Death_A' ? .22 + Math.max(0, v[j + 1] - .14) * k * 1.12 : v[j + 1] * k; v[j + 2] = sit ? -.12 : r.z + v[j + 2] * k * (lie ? .3 : .8); } return true; }); return c; })();
  const jest = (() => { const g = new T.Group(); ['#b5304a', '#2f7f79', '#e0a03c'].forEach((c, i) => { const a = (i - 1) * 1.05, m = new T.Mesh(new T.ConeGeometry(.3, .9, 7), std(c)); m.position.set(Math.sin(a) * .42, .82 + Math.cos(a) * .22, 0); m.rotation.z = -a * 1.15; const b = new T.Mesh(new T.IcosahedronGeometry(.1, 1), std('#ffd36a', { metalness: .4, roughness: .3 })); b.position.set(Math.sin(a) * .95, .85 + Math.cos(a) * .55, 0); g.add(m, b); }); return g; })();
  const OUTFIT = { seer: ['Mage_Hat', 'Spellbook_open'], witch: ['Mage_Hat', '1H_Wand'], healer: ['Round_Shield'], hunter: ['2H_Crossbow'], elder: ['Barbarian_Hat', 'Mug'], jester: [], villager: ['Mug'] };
  const POSE = { seer: 'Spellcasting', witch: 'Spellcast_Raise', healer: 'Block', hunter: '2H_Ranged_Aiming', elder: 'Idle', jester: 'Cheer', villager: 'Idle', wolf: 'Unarmed_Idle', shadow: 'Unarmed_Idle' };

  const people = new Map(), hit = [];
  class Person {
    constructor(d) {
      this.id = d.id; this.g = new T.Group(); this.yaw = 0; this.pos = this.g.position; this.dead = false; this.hue = { value: 0 }; this.wolfK = { value: 0 }; this.pose = '';
      scene.add(this.g); this.build(d);
      this.ring = new T.Mesh(new T.RingGeometry(.62, .8, 40), new T.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = .04; this.g.add(this.ring);
      this.el = document.createElement('div'); this.el.className = 'tag'; this.el.innerHTML = '<q hidden></q><b dir="auto"></b><i></i>'; labels.append(this.el);
      this.log = new T.Mesh(new T.CylinderGeometry(.3, .32, 1.7, 9), [wood, std('#c99a62'), std('#c99a62')]); this.log.rotation.z = Math.PI / 2; this.logG = new T.Group(); this.logG.add(this.log); this.log.castShadow = this.log.receiveShadow = true; this.log.position.y = .3; scene.add(this.logG);
      this.stone = prop('gravestone').clone(); this.stone.visible = false; this.stone.scale.setScalar(1.2); scene.add(this.stone);
    }
    build(d) {
      this.key = d.ch + '/' + d.col; this.who = CHARS[d.ch]; this.hue.value = HUE[d.col]; this.worn = []; this.role = null; this.wolf = false; this.body(this.who);
      if (!this.box) { this.box = new T.Mesh(new T.CylinderGeometry(.75, .75, 2.4, 6), new T.MeshBasicMaterial({ visible: false })); this.box.position.y = 1.2; this.box.userData.id = this.id; this.g.add(this.box); hit.push(this.box); }
    }
    body(who) { // put on a whole body: the hero, or the werewolf
      if (this.m) { this.mix.stopAllAction(); this.g.remove(this.m); this.mats.forEach(k => k.dispose()); } const m = this.m = T.cloneRig(BASE[who]), wolf = who === 'werewolf'; this.shape = who; this.mats = [];
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; const k = o.material.clone(); k.roughness = .8; k.metalness = 0; k.onBeforeCompile = skinShader({ uT: wolf ? { value: -1 } : this.hue, uK: { value: new T.Vector4(...(CLOTH[who] || [0, 1, 1, 1])) }, uW: this.wolfK }); k.customProgramCacheKey = () => 'hero'; o.material = k; this.mats.push(k); } if (o.name === 'head') this.bone = o; });
      this.slot = n => m.getObjectByName(n); this.mix = new T.AnimationMixer(m); this.cur = null; this.g.add(m); const p = this.pose; this.pose = ''; if (p) this.play(p);
    }
    play(n, once = false, fade = .3, speed = 1) { if (!once && this.pose === n) return; this.pose = once ? '' : n; const c = clipFor(this.shape, n), a = this.mix.clipAction(c); a.reset(); a.setLoop(once ? T.LoopOnce : T.LoopRepeat); a.clampWhenFinished = true; a.timeScale = speed; if (!once) a.time = Math.random() * c.duration; if (this.cur) a.fadeIn(fade); a.play(); if (this.cur && this.cur !== a) this.cur.fadeOut(fade); this.cur = a; return c.duration / speed; }
    dress(role) { if (this.role === role || this.isGhost) return; this.role = role; this.worn.forEach(o => o.removeFromParent()); this.worn = []; const w = role === 'wolf' || role === 'shadow', shape = w ? 'werewolf' : this.who; this.wolf = w; this.wolfK.value = role === 'shadow' ? .8 : 0; if (this.shape !== shape) this.body(shape);
      const names = w ? [] : (OUTFIT[role] || []);
      const put = (o, slot) => { const s = this.slot(slot); if (s) { s.add(o); this.worn.push(o); } };
      if (role === 'jester') { const j = jest.clone(); j.scale.setScalar(.42); j.position.y = .03; put(j, 'head'); }
      for (const n of names) { const h = HELD[n]; if (h) { const o = h.o.clone(); o.visible = true; o.traverse(x => x.castShadow = true); put(o, h.slot); } } }
    ghost(on) { this.mats.forEach(m => { m.transparent = on; m.opacity = on ? .3 : 1; m.depthWrite = !on; m.emissive.set(on ? '#5a86c8' : '#000'); m.needsUpdate = true; }); this.m.traverse(o => { if (o.isMesh && o !== this.box) o.castShadow = !on; }); this.isGhost = on; }
    face(p) { this.yawT = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
    say(t, big) { const q = this.el.firstChild; q.textContent = t; q.hidden = !t; q.className = big ? 'big' : ''; clearTimeout(this.sayT); if (t) this.sayT = setTimeout(() => q.hidden = true, 3600); }
    kill() { this.g.removeFromParent(); this.logG.removeFromParent(); this.stone.removeFromParent(); this.el.remove(); hit.splice(hit.indexOf(this.box), 1); }
  }
  let ringR = 3.6;
  const seat = (i, n) => { const a = Math.PI / 2 + i / n * TAU; return { a, p: new V3(Math.cos(a) * ringR, 0, Math.sin(a) * ringR) }; };
  const SIT = 'Sit_Chair_Idle';
  function setPlayers(list, now) {
    const ids = new Set(list.map(p => p.id)); for (const [id, p] of people) if (!ids.has(id)) { burst(p.pos, '#c9b8a8'); p.kill(); people.delete(id); }
    ringR = Math.max(2.75, list.length * .36 + .75);
    list.forEach((d, i) => { let p = people.get(d.id); const s = seat(i, Math.max(list.length, 3)), fresh = !p, moved = p && p.seat.distanceTo(s.p) > .05; if (fresh) { p = new Person(d); people.set(d.id, p); } else if (p.key !== d.ch + '/' + d.col) { p.build(d); burst(p.pos, '#ffd08a'); }
      p.el.children[1].textContent = d.n; p.seat = s.p; p.a = s.a; p.logG.position.copy(s.p).multiplyScalar(1.03); p.logG.rotation.y = -s.a + Math.PI / 2; p.stone.position.copy(s.p).multiplyScalar(1.36); p.stone.rotation.y = Math.atan2(-s.p.x, -s.p.z);
      if (fresh && now) { settle(p); p.g.rotation.y = p.yawT; X.stand(p); } else if (fresh) { p.pos.copy(s.p).multiplyScalar(2.4); p.g.rotation.y = p.yawT = Math.atan2(-s.p.x, -s.p.z); p.go = s.p.clone(); p.then = SIT; p.play('Walking_A'); }
      else if (moved && !p.dead) { p.go = s.p.clone(); p.then = SIT; p.play('Walking_A'); } });
  }
  const settle = p => { p.go = null; p.pos.copy(p.seat); p.yawT = Math.atan2(-p.pos.x, -p.pos.z); };
  function setDead(p, on, now) { if (p.dead === on) return; p.dead = on; p.stone.visible = on; p.logG.visible = !on; p.el.classList.toggle('dead', on); settle(p); if (on) p.dress(null); p.ghost(on); if (on) { p.pos.copy(p.seat).multiplyScalar(1.02); p.play('Idle'); } }

  /* ---------- wolves in the woods ---------- */
  const wolves = [0, 1, 2].map(i => { const g = new T.Group(), m = T.cloneRig(BASE.werewolf), wk = { value: i ? .55 : 0 }; m.scale.setScalar(1.08); let head; m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = o.material.clone(); o.material.onBeforeCompile = skinShader({ uT: { value: -1 }, uK: { value: new T.Vector4(0, 1, 1, 1) }, uW: wk }); o.material.customProgramCacheKey = () => 'hero'; } if (o.name === 'head') head = o; }); g.add(m); scene.add(g); for (const s of [-1, 1]) { const e = glow('#ffb02e', .2, 1); g.add(e); g['e' + s] = e; } const mix = new T.AnimationMixer(m), act = { Walk: mix.clipAction(clipFor('werewolf', 'Walking_A')), Run: mix.clipAction(clipFor('werewolf', 'Running_A')) }; const w = { g, m, head, mix, act, a: i * 2.1, r: 8.7 + i * .9, mode: 'prowl' }; w.play = n => { if (w.n === n) return; w.n = n; for (const k in act) k === n ? act[k].reset().fadeIn(.2).play() : act[k].fadeOut(.2); }; w.play('Walk'); return w; });
  function wolfTo(w, to, speed) { w.mode = 'run'; w.to = to.clone(); w.sp = speed; w.play(speed > 3 ? 'Run' : 'Walk'); return new Promise(r => w.done = r); }

  /* ---------- effects ---------- */
  const bursts = [];
  function burst(pos, color, n = 46, h = 1, sp = 3) { const p = new Float32Array(n * 3), v = []; for (let i = 0; i < n; i++) { p.set([pos.x, pos.y + h, pos.z], i * 3); const a = rnd(TAU); v.push([Math.cos(a) * rnd(sp), rnd(-1, sp), Math.sin(a) * rnd(sp)]); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.Points(g, new T.PointsMaterial({ size: .42, map: dot, color, transparent: true, depthWrite: false })); scene.add(m); bursts.push({ m, v, t: 0 }); }
  const dome = new T.Mesh(new T.SphereGeometry(1.7, 24, 14), new T.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); dome.visible = false; scene.add(dome);
  const bolt = new T.Mesh(new T.CylinderGeometry(.03, .03, .9, 5), new T.MeshBasicMaterial({ color: '#ffe9c0' })); bolt.visible = false; scene.add(bolt);

  /* ---------- camera ---------- */
  const C = { yaw: 1.2, pitch: .3, dist: 11, t: new V3(0, 1.2, 0) }, W = { yaw: 1.2, pitch: .3, dist: 11, t: new V3(0, 1.2, 0), spin: .06, sp: 2.2 }; let userYaw = 0, userPitch = 0, shake = 0, inset = 0, insetNow = 0, meId = null, narrow = 1;
  const V = {
    title() { Object.assign(W, { yaw: Math.atan2(-MOON.x, -MOON.z) + .1, pitch: .06, dist: 10.5, spin: 0, sway: .14 }); W.t.set(0, 2.5, 0); },
    orbit(d = 1) { const r = Math.max(9.4, ringR * 2.65) * d; Object.assign(W, { pitch: .42, dist: r, spin: .07, sway: 0 }); W.t.set(0, .8, 0); },
    home() { const p = people.get(meId); if (!p) return V.orbit(); Object.assign(W, { yaw: Math.atan2(p.seat.x, p.seat.z) + .06, pitch: .56, dist: ringR * 1.35 + (people.size < 9 ? 7.4 : 6.2), spin: 0, sway: .05 }); W.t.set(0, .9, 0); },
    focus(id, d = 4.6, off = .55, up = 1.25) { const p = people.get(id); if (!p) return; Object.assign(W, { yaw: Math.atan2(-p.pos.x, -p.pos.z) + off, pitch: .13, dist: d, spin: 0, sway: .03 }); W.t.copy(p.pos).y = up; },
    moon() { Object.assign(W, { yaw: Math.atan2(-MOON.x, -MOON.z), pitch: -.12, dist: 12, spin: 0, sway: 0 }); W.t.set(0, 3.4, 0); }
  };
  const view = (n, ...a) => { userYaw = userPitch = 0; V[n](...a); const d = M.euclideanModulo(W.yaw - C.yaw + Math.PI, TAU) - Math.PI; W.yaw = C.yaw + d; };
  let drag = null, tapCb = () => { };
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }; });
  addEventListener('pointermove', e => { if (!drag) return; userYaw -= (e.clientX - drag.x) * .007; userPitch = M.clamp(userPitch + (e.clientY - drag.y) * .004, -.25, .7); drag.x = e.clientX; drag.y = e.clientY; });
  const ray = new T.Raycaster();
  addEventListener('pointerup', e => { if (!drag) return; const d = drag; drag = null; if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 9 || performance.now() - d.t > 600) return; const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const h = ray.intersectObjects(hit)[0]; if (h) tapCb(h.object.userData.id); });
  addEventListener('pointercancel', () => drag = null);

  /* ---------- mood ---------- */
  const mk = m => ({ top: new T.Color(m.top), mid: new T.Color(m.mid), low: new T.Color(m.low), fog: new T.Color(m.fog), h1: new T.Color(m.hemi[0]), h2: new T.Color(m.hemi[1]), hi: m.hemi[2], sc: new T.Color(m.sun[0]), si: m.sun[1], fire: m.fire, star: m.star, moon: m.moon });
  const now = mk(MOOD.night); let goal = mk(MOOD.night), moodName = 'night', moodSpeed = 1.2;
  const mood = (n, speed = 1.2) => { moodName = n; goal = mk(MOOD[n]); moodSpeed = speed; };

  /* ---------- the loop ---------- */
  let last = performance.now(), slow = 0, frames = 0, w = 0, h = 0, paused = false; const tmp = new V3(), q = new V3();
  function size() { const r = canvas.parentElement.getBoundingClientRect(); if (r.width === w && r.height === h) return; w = r.width; h = r.height; R.setSize(w, h, false); cam.aspect = w / h; narrow = M.clamp(.72 / cam.aspect, .8, 1.35); cam.fov = cam.aspect < .8 ? 56 : 44; }
  function frame(ts) {
    requestAnimationFrame(frame); if (paused || document.hidden) { last = ts; return; }
    let dt = Math.min(.05, (ts - last) / 1000); const real = ts - last; last = ts; if (dt <= 0) return; U.t.value += dt; const t = U.t.value; size();
    if (++frames > 60) { slow = slow * .95 + real * .05; if (slow > 30 && dpr > 1 && frames % 90 === 0) { dpr = Math.max(1, dpr - .35); R.setPixelRatio(dpr); w = 0; } }
    const k = 1 - Math.exp(-dt * moodSpeed); for (const c of ['top', 'mid', 'low', 'fog', 'h1', 'h2', 'sc']) now[c].lerp(goal[c], k); for (const c of ['hi', 'si', 'fire', 'star', 'moon']) now[c] += (goal[c] - now[c]) * k;
    sky.material.uniforms.a.value.copy(now.top); sky.material.uniforms.b.value.copy(now.mid); sky.material.uniforms.c.value.copy(now.low); scene.fog.color.copy(now.fog); hemi.color.copy(now.h1); hemi.groundColor.copy(now.h2); hemi.intensity = now.hi; sun.color.copy(now.sc); sun.intensity = now.si; stars.material.opacity = now.star; moonBall.material.uniforms.o.value = now.moon; halo.material.opacity = now.moon * .5; flies.material.uniforms.k.value = now.star; flames.material.uniforms.k.value = .55 + Math.min(1, now.fire / 24) * .45;
    fire.intensity = now.fire * (1 + Math.sin(t * 11) * .07 + Math.sin(t * 17.3) * .06 + Math.sin(t * 4.1) * .06); fireGlow.material.opacity = .14 + now.fire / 24 * (.3 + Math.sin(t * 9) * .03);
    mist.forEach((s, i) => { const u = s.userData, a = u.a + t * .012 * (i % 2 ? 1 : -1); s.position.set(Math.cos(a) * u.r, .8, Math.sin(a) * u.r); s.material.opacity = .05 + now.star * .09; });
    // people
    for (const p of people.values()) {
      if (p.go) { tmp.copy(p.go).sub(p.pos); const d = tmp.length(), s = (p.speed || 2.1) * dt; if (d <= s) { p.pos.copy(p.go); const th = p.then; p.go = null; p.speed = 0; if (typeof th === 'function') th(); else { settle(p); p.play(th); } } else { p.pos.addScaledVector(tmp, s / d); p.yawT = Math.atan2(tmp.x, tmp.z); } }
      const dy = M.euclideanModulo((p.yawT || 0) - p.g.rotation.y + Math.PI, TAU) - Math.PI; p.g.rotation.y += dy * (1 - Math.exp(-dt * 7)); p.mix.update(dt); p.pos.y = p.isGhost ? .55 + Math.sin(t * 1.6 + p.a * 3) * .14 : 0;
      p.ring.material.opacity += ((p.sel ? .95 : p.hint ? .35 : 0) - p.ring.material.opacity) * k * 4; p.ring.scale.setScalar(1 + Math.sin(t * 5) * .05); if (p.sel) p.ring.material.color.set(p.sel === true ? '#ffb02e' : p.sel); else p.ring.material.color.set('#f8e3c4');
    }
    // wolves
    for (const v of wolves) { const dark = now.star > .25; if (v.mode === 'prowl') { v.a += dt * .11; const r = v.r + Math.sin(v.a * 3) * .7; tmp.set(Math.cos(v.a) * r, 0, Math.sin(v.a) * r); q.set(Math.cos(v.a + .05) * r, 0, Math.sin(v.a + .05) * r); v.g.position.copy(tmp); v.g.lookAt(q); v.g.visible = dark && v.on !== false; } else if (v.to) { v.g.visible = true; tmp.copy(v.to).sub(v.g.position); tmp.y = 0; const d = tmp.length(), s = v.sp * dt; if (d <= s) { v.to = null; const r = v.done; v.done = null; r?.(); } else { v.g.position.addScaledVector(tmp, s / d); q.copy(v.g.position).add(tmp); q.y = v.g.position.y; v.g.lookAt(q); } } if (v.g.position.distanceToSquared(cam.position) < 20) v.g.visible = false; if (!v.g.visible) continue; v.g.position.y = bump(v.g.position.x, v.g.position.z); v.mix.update(dt * (v.n === 'Run' ? 1.25 : 1)); v.head.getWorldPosition(tmp); v.g.worldToLocal(tmp); for (const s of [-1, 1]) { const e = v.g['e' + s]; e.position.set(tmp.x + s * .075, tmp.y + .2, tmp.z + .26); e.visible = dark; } }
    for (let i = bursts.length; i--;) { const b = bursts[i], a = b.m.geometry.attributes.position; b.t += dt; b.v.forEach((v, j) => { a.array[j * 3] += v[0] * dt; a.array[j * 3 + 1] += v[1] * dt; a.array[j * 3 + 2] += v[2] * dt; v[1] -= 1.6 * dt; v[0] *= 1 - dt * 1.6; v[2] *= 1 - dt * 1.6; }); a.needsUpdate = true; b.m.material.opacity = Math.max(0, 1 - b.t / 1.5); if (b.t > 1.5) { scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); bursts.splice(i, 1); } }
    if (dome.visible) { dome.material.opacity = Math.max(0, dome.material.opacity - dt * .14); if (dome.material.opacity < .01) dome.visible = false; }
    // camera
    if (!calmMotion) W.yaw += W.spin * dt; const cs = 1 - Math.exp(-dt * W.sp), sway = calmMotion ? 0 : Math.sin(t * .25) * (W.sway || 0);
    C.yaw += (W.yaw + userYaw + sway - C.yaw) * cs; C.pitch += (M.clamp(W.pitch + userPitch, -.2, 1.35) - C.pitch) * cs; C.dist += (W.dist * (W.dist > 6 ? narrow : 1) - C.dist) * cs; C.t.lerp(W.t, cs);
    const lift = Math.min(1, Math.abs(W.yaw - C.yaw)) * 1.5;
    cam.position.set(C.t.x + Math.sin(C.yaw) * Math.cos(C.pitch) * C.dist, Math.max(.35, C.t.y + Math.sin(C.pitch) * C.dist + lift), C.t.z + Math.cos(C.yaw) * Math.cos(C.pitch) * C.dist); if (shake > 0) { shake -= dt; cam.position.x += rnd(-.06, .06); cam.position.y += rnd(-.06, .06); } cam.lookAt(C.t);
    insetNow += (inset - insetNow) * (1 - Math.exp(-dt * 6)); cam.setViewOffset(w, h, 0, insetNow / 2, w, h); cam.updateProjectionMatrix(); flames.quaternion.copy(cam.quaternion); flames.rotation.x = 0; flames.rotation.z = 0; flames.rotation.y = Math.atan2(cam.position.x, cam.position.z); front.position.copy(cam.position); front.target.position.copy(C.t);
    for (const p of people.values()) p.g.visible = !(W.dist < 7 && W.t.distanceToSquared(p.pos) > 4 && Math.hypot(p.pos.x - cam.position.x, p.pos.z - cam.position.z) < 2.5);
    for (const n of tents) n.visible = n.position.distanceTo(cam.position) > 6.4 && !(cam.position.length() > 8.5 && n.position.angleTo(tmp.copy(cam.position).setY(0)) < .5);
    R.render(scene, cam);
    for (const p of people.values()) { if (p.bone) p.bone.getWorldPosition(tmp); else tmp.copy(p.pos); tmp.y += p.pose === 'Lie_Idle' ? .5 : p.wolf ? .82 : .62; const dz = tmp.distanceTo(cam.position); tmp.project(cam); const off = tmp.z > 1 || Math.abs(tmp.x) > 1.15 || dz < 1.6; p.el.style.display = off ? 'none' : ''; if (!off) p.el.style.transform = `translate(-50%,-100%) translate(${((tmp.x + 1) / 2 * w).toFixed(1)}px,${((1 - tmp.y) / 2 * h).toFixed(1)}px) scale(${M.clamp(9.5 / dz, .72, 1.15).toFixed(2)})`; p.el.style.zIndex = 100 - dz | 0; }
  }
  mood('night'); Object.assign(now, mk(MOOD.night)); V.title(); C.yaw = W.yaw; C.pitch = W.pitch; C.dist = W.dist; C.t.copy(W.t); size(); requestAnimationFrame(frame);

  /* ---------- films ---------- */
  let film = 0; const run = fn => { const id = ++film, ok = () => id === film; return fn(ok, async s => { await wait(s); return ok(); }); };
  const X = {
    people, view, mood, burst, setPlayers, run, wait, scene, wolves, get moodName() { return moodName; }, shake: s => { if (!calmMotion) shake = s; }, onTap: f => tapCb = f, setMe: id => meId = id, setInset: v => inset = v, pause: v => paused = v, stop: () => { film++; },
    pose: POSE, setDead, sitAll() { for (const p of people.values()) if (!p.dead) { if (!p.go) { settle(p); p.play(SIT); } } },
    sleepAll(awake = []) { for (const p of people.values()) if (!p.dead) { p.go = null; p.pos.copy(p.seat).multiplyScalar(awake.includes(p.id) ? 1 : 1.32); if (awake.includes(p.id)) { settle(p); p.play(SIT); } else { p.yawT = Math.atan2(-p.pos.x, -p.pos.z) + Math.PI / 2; p.play('Lie_Idle', false, .8); } } },
    stand(p, role) { p.go = null; p.pos.copy(p.seat).multiplyScalar(.8); p.yawT = Math.atan2(p.pos.x, p.pos.z) + Math.PI; if (role) p.dress(role); p.play(role ? POSE[role] : 'Idle'); },
    prowl() { wolves.forEach(v => { v.mode = 'prowl'; v.play('Walk'); }); },
    async reveal(id, role) { const p = people.get(id); if (!p) return; X.stand(p); view('focus', id, 3.9, .32, 1.35); await wait(.7); burst(p.pos, role === 'wolf' || role === 'shadow' ? '#ff4a2a' : '#ffd08a', 80, 1, 4); shake = .3; X.stand(p, role); },
    attack(e, sfx) { return run(async (ok, w8) => { // a wolf comes for someone; e.dead, e.saved
      const alive = [...people.values()].filter(p => !p.dead), eaten = e.dead.find(d => d.by === 'wolf'), v = wolves[0]; mood('night', 3); X.sleepAll(); view('orbit', .95);
      const goal = eaten ? people.get(eaten.id) : e.saved ? null : null; if (!await w8(.9)) return;
      if (eaten || e.saved) { sfx('howl'); const aim = goal ? goal.pos.clone() : new V3(0, 0, 0), out = goal ? goal.pos.clone().normalize() : new V3(.6, 0, -.8); v.g.position.copy(out).multiplyScalar(17).applyAxisAngle(new V3(0, 1, 0), .5); if (goal) view('focus', goal.id, 6.2, .7, .9); if (!await w8(.8)) return; sfx('run'); await wolfTo(v, goal ? aim.clone().addScaledVector(out, 1.1) : out.clone().multiplyScalar(ringR + 1.2), 8.5); if (!ok()) return;
        if (goal) { sfx('bite'); shake = .5; burst(goal.pos, '#8a1420', 90, .6, 4); goal.play('Hit_A', true, .1); if (!await w8(1)) return; } else { dome.position.set(v.g.position.x * .75, 0, v.g.position.z * .75); dome.visible = true; dome.material.opacity = .6; sfx('ward'); shake = .3; if (!await w8(.7)) return; }
        wolfTo(v, out.clone().multiplyScalar(20).applyAxisAngle(new V3(0, 1, 0), -.6), 9).then(X.prowl); if (!await w8(.9)) return; }
      for (const d of e.dead.filter(d => d.by !== 'wolf')) { const p = people.get(d.id); if (!p) continue; view('focus', d.id, 5, .6, .9); if (!await w8(.8)) return; burst(p.pos, '#8fd13a', 90, .6, 3); sfx('poison'); if (!await w8(1)) return; }
      mood('dawn', 1.1); sfx('dawn'); e.dead.forEach(d => { const p = people.get(d.id); if (p) { if (d.r) p.dress(d.r); setDead(p, true); } }); alive.forEach(p => { if (!p.dead) { settle(p); p.play(SIT, false, .8); } }); view('orbit'); if (e.dead[0]) { await wait(1.1); if (ok()) view('focus', e.dead[0].id, 5.4, .5, 1.5); } }); },
    verdict(e, sfx) { return run(async (ok, w8) => { mood('dusk', .8); view('orbit', .85); for (const [a, b] of Object.entries(e.votes)) { const p = people.get(a), t2 = people.get(b); if (p && t2 && !p.dead) { X.stand(p); p.face(t2.pos); p.play('Interact', true); } } if (!await w8(2)) return; const p = people.get(e.out); if (!p) { X.sitAll(); return; }
      X.stand(p); view('focus', e.out, 4.8, .35, 1.3); sfx('drum'); if (!await w8(2.2)) return; const wf = e.r === 'wolf' || e.r === 'shadow';
      if (e.r) { burst(p.pos, wf ? '#ff4a2a' : '#ffd08a', 90, 1, 4); shake = .4; p.dress(e.r); p.play(wf ? 'Cheer' : POSE[e.r]); sfx(wf ? 'howl' : 'sad'); if (!await w8(2.4)) return; }
      if (wf) { p.play('Death_A', true, .2); if (!await w8(1.8)) return; burst(p.pos, '#4a4048', 80, .4, 3); } else { p.go = p.seat.clone().multiplyScalar(2.6); p.then = () => { }; p.speed = 2.6; p.play('Walking_A'); if (!await w8(2.4)) return; }
      setDead(p, true); [...people.values()].forEach(q => { if (!q.dead) { settle(q); q.play(SIT); } }); view('orbit'); }); },
    shot(e, sfx) { return run(async (ok, w8) => { const h = people.get(e.by), p = people.get(e.id); if (!h) return; h.ghost(false); h.dress('hunter'); h.pos.copy(h.seat).multiplyScalar(.85); h.play('2H_Ranged_Aiming'); if (!p) { view('focus', e.by, 4.8, .5, 1.3); if (!await w8(2.4)) return; h.dead = false; setDead(h, true); return; }
      h.face(p.pos); X.stand(p); view('focus', e.by, 5, .6, 1.3); if (!await w8(1.8)) return; h.play('2H_Ranged_Shoot', true, .1); sfx('shot'); bolt.visible = true; const a = h.pos.clone().setY(1.4), b = p.pos.clone().setY(1.3); bolt.lookAt(b); view('focus', e.id, 5, .5, 1.2); for (let i = 0; i <= 14; i++) { bolt.position.lerpVectors(a, b, i / 14); bolt.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); await wait(.016); } bolt.visible = false; p.play('Death_A', true, .1); burst(p.pos, '#8a1420', 70, 1.2, 3); shake = .3; if (!await w8(1.6)) return; if (e.r) p.dress(e.r); setDead(p, true); h.dead = false; setDead(h, true); if (!await w8(.6)) return; view('orbit'); }); },
    finale(e, sfx) { return run(async (ok, w8) => { const wv = e.win === 'wolves'; mood(wv ? 'night' : 'day', 1.4); view('orbit', .9); for (const p of people.values()) { const r = e.roles[p.id]; if (p.dead) { p.dead = false; p.stone.visible = false; p.logG.visible = true; p.el.classList.remove('dead'); p.ghost(false); } p.dress(r); const isW = r === 'wolf' || r === 'shadow', won = e.win === 'jester' ? r === 'jester' : wv ? isW : e.win === 'camp' && !isW; X.stand(p, r); p.play(won ? 'Cheer' : isW ? 'Hit_A' : 'Idle'); if (won) burst(p.pos, wv ? '#ff4a2a' : '#ffd36a', 60, 1.6, 4); } sfx(wv ? 'howl' : 'win'); }); }
  };
  return X;
}
