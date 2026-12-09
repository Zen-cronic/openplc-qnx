// 3D plant view: the light.
//
// Every picture is the average of several renders. Each render moves the main lamp a little inside a soft box, takes one
// direction of a white ceiling, and shifts the camera by part of a pixel. The average gives soft contact shadows, darker
// corners and smooth edges together, with three.js core only. While nothing moves, renders keep adding up until the
// picture is clean.
import * as THREE from 'three';

const MAIN_LIGHT = 1.35, CEILING_LIGHT = 1.4, LAMP_SIZE = 0.26;
const LAMP_DIR = new THREE.Vector3(-0.42, 1, 0.5).normalize();
const LAMP_U = new THREE.Vector3(1, 0, 0).cross(LAMP_DIR).normalize(), LAMP_V = LAMP_DIR.clone().cross(LAMP_U);
const REST_SAMPLES = 256, STILL_STEP = 4, FLOOR_SAMPLES = 512;
const SHEEN = 0.04;   // what a matte surface adds in white on top of its own colour

const halton = (i, base) => { let f = 1, r = 0; while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); } return r; };

// n lamp positions, ceiling directions and pixel shifts, spread evenly
function sampleSet(n) {
  const lowest = n < 64 ? 0.3 : 0.12;   // with few samples, long low shadows would show as separate layers
  const set = Array.from({ length: n }, (_, i) => {
    const a = halton(i + 1, 2) * Math.PI * 2, r = Math.sqrt((i + 0.5) / n) * LAMP_SIZE;
    const up = lowest + (1 - lowest) * ((0.5 + (i + 1) * 0.7548776662) % 1), turn = ((0.5 + (i + 1) * 0.569840291) % 1) * Math.PI * 2, out = Math.sqrt(1 - up * up);
    return {
      lamp: LAMP_DIR.clone().addScaledVector(LAMP_U, Math.cos(a) * r).addScaledVector(LAMP_V, Math.sin(a) * r).normalize(),
      sky: new THREE.Vector3(Math.cos(turn) * out, up, Math.sin(turn) * out),
      dx: halton(i + 1, 2) - 0.5, dy: halton(i + 1, 3) - 0.5,
    };
  });
  // Scale so an unshadowed floor gets the same light whatever the number of samples
  const mean = k => set.reduce((t, s) => t + s[k].y, 0) / n, lampUp = mean('lamp'), skyUp = mean('sky');
  for (const s of set) { s.lampPower = MAIN_LIGHT / lampUp; s.skyPower = CEILING_LIGHT / skyUp; }
  return set;
}

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const fullScreen = (fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms: { map: { value: null }, scale: { value: 1 } }, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, ...extra });

// The defaults fit conveyor 1 alone. A larger scene passes the half size of the area that casts shadows (half),
// how far away the lights sit (reach), the shadow map sizes and the shadow blur in map pixels.
export function createLight(renderer, scene, { target, samples, half = [560, 480], reach = 1500, maps = [1536, 1024], blur = [3.2, 2.5], normalBias = 0.9 }) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const lamp = new THREE.DirectionalLight('#FFFFFF', 1), sky = new THREE.DirectionalLight('#FFFFFF', 1);
  for (const [l, size, radius] of [[lamp, maps[0], blur[0]], [sky, maps[1], blur[1]]]) {
    l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.bias = -0.0004; l.shadow.normalBias = normalBias; l.shadow.radius = radius;
    Object.assign(l.shadow.camera, { left: -half[0], right: half[0], top: half[1], bottom: -half[1], near: reach / 15, far: reach * 2 });
    l.target.position.copy(target); scene.add(l, l.target);
  }
  const aim = s => {
    lamp.position.copy(target).addScaledVector(s.lamp, reach); lamp.intensity = s.lampPower;
    sky.position.copy(target).addScaledVector(s.sky, reach); sky.intensity = s.skyPower;
  };

  // One render goes into `one`, all of them add up in `sum`, and the average goes to the screen
  const add = fullScreen('uniform sampler2D map; varying vec2 v; void main(){ gl_FragColor = vec4(min(texture2D(map, v).rgb, vec3(4.0)), 1.0); }', { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false });
  const show = fullScreen('uniform sampler2D map; uniform float scale; varying vec2 v; void main(){ gl_FragColor = vec4(texture2D(map, v).rgb * scale, 1.0); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }');
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), quadScene = new THREE.Scene().add(quad), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  const copy = (material, from, to) => { material.uniforms.map.value = from.texture; quad.material = material; renderer.setRenderTarget(to); renderer.render(quadScene, quadCam); };
  const accumulate = (one, sum, first) => { renderer.autoClear = first; copy(add, one, sum); renderer.autoClear = true; };

  // sumLive is half precision, which is faster and enough for a few renders. sumRest adds up hundreds.
  let one, sumLive, sumRest, live = sampleSet(samples), done = 0, whole = false;
  const rest = sampleSet(Math.max(REST_SAMPLES, samples));
  const run = (set, sum, from, to, camera, shift) => {
    renderer.toneMapping = THREE.NoToneMapping;
    for (let i = from; i < to; i++) {
      aim(set[i]); shift(set[i].dx, set[i].dy);
      renderer.setRenderTarget(one); renderer.render(scene, camera);
      accumulate(one, sum, i === 0);
    }
    show.uniforms.scale.value = 1 / to;
    renderer.toneMapping = THREE.NeutralToneMapping; copy(show, sum, null);
  };

  return {
    resize(w, h) {
      one?.dispose(); sumLive?.dispose(); sumRest?.dispose(); done = 0; whole = false;
      one = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); sumLive = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); sumRest = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false });
    },
    get samples() { return live.length; },
    set samples(n) { live = sampleSet(n); whole = false; },
    get clean() { return done >= rest.length; },
    // area: the part of the picture that holds the machine. The floor around it is the same in every frame, so only a
    // frame where the camera or the floor outline changed (area null) draws the whole picture.
    moving(camera, shift, area) {
      const part = whole && area; whole = true; done = 0;
      for (const t of [one, sumLive]) { t.scissorTest = !!part; if (part) t.scissor.set(...area); }
      run(live, sumLive, 0, live.length, camera, shift); one.scissorTest = false;
    },
    still(camera, shift) { if (done >= rest.length) return; const to = Math.min(rest.length, done + STILL_STEP); run(rest, sumRest, done, to, camera, shift); done = to; },

    // The machine's frame never moves, so its shadow on the floor is worked out once with many samples and kept as a
    // texture. Returns the texture and a way to find the colour that lands on a given token.
    // map: an optional picture painted on the floor (markings), multiplied by the colour. maps: larger shadow maps for
    // the bake alone, so a wide floor still gets sharp contact shadows; the live maps come back afterwards.
    bakeFloor(floor, color, { width, depth, x, z, map = null, size = 2048, samples = FLOOR_SAMPLES, maps = null }) {
      const sizes = maps && [lamp, sky].map(l => l.shadow.mapSize.x);
      const remap = list => [lamp, sky].forEach((l, i) => { l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.mapSize.set(list[i], list[i]); });
      if (maps) remap(maps);
      const w = size, h = Math.round(w * depth / width), from = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), total = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false }), out = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
      const c = new THREE.Color(color), k = Math.PI / (MAIN_LIGHT + CEILING_LIGHT);
      floor.material = new THREE.MeshLambertMaterial({ map, color: new THREE.Color().setRGB((c.r + SHEEN) * k, (c.g + SHEEN) * k, (c.b + SHEEN) * k, THREE.LinearSRGBColorSpace) });
      const above = new THREE.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 1, reach * 4);
      above.position.set(x, reach * 4 / 3, z); above.up.set(0, 0, -1); above.lookAt(x, 0, z);
      const others = new Set(); scene.traverse(o => { if (o.isMesh && o !== floor) others.add(o.material); });
      for (const m of others) m.colorWrite = m.depthWrite = false;
      renderer.toneMapping = THREE.NoToneMapping;
      sampleSet(samples).forEach((s, i) => { aim(s); renderer.setRenderTarget(from); renderer.render(scene, above); accumulate(from, total, i === 0); });
      show.uniforms.scale.value = 1 / samples; copy(show, total, out); renderer.setRenderTarget(null);
      for (const m of others) m.colorWrite = m.depthWrite = true;
      if (maps) remap(sizes);
      from.dispose(); total.dispose(); floor.material.dispose();
      const base = [c.r + SHEEN, c.g + SHEEN, c.b + SHEEN];
      return {
        map: out.texture,
        background: new THREE.Color().setRGB(...base, THREE.LinearSRGBColorSpace),
        paint: (material, hex) => { const p = new THREE.Color(hex); material.color.setRGB((p.r + SHEEN) / base[0], (p.g + SHEEN) / base[1], (p.b + SHEEN) / base[2], THREE.LinearSRGBColorSpace); },
      };
    },
  };
}
