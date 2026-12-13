import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeKit } from '../../floor/shopfloor-kit.js';
import { makeMaterials } from '../../floor/plant3d-palette.js';
import { textTexture } from '../../floor/plant3d-machine.js';
import { createLight } from '../../floor/plant3d-light.js';

function tokens() {
  const css = getComputedStyle(document.documentElement);
  const names = ['sheet', 'sheet-2', 'bg', 'ink', 'muted', 'rule', 'rule-strong', 'power', 'red', 'yellow', 'f-d', 'f-t'];
  return Object.fromEntries(names.map(key => [key, css.getPropertyValue('--' + key).trim()]));
}

// Build this once for the shared renderer. Keep the floor's finish and reflection settings.
export function environment(renderer) {
  const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.05).texture;
  pmrem.dispose();
  room.dispose();
  return env;
}

// The floor adds 0.04 in linear light to compensate for the matte surface. The neutral
// curve also compresses highlights, including paper white. Restore that white point in
// the light's display pass, before sRGB encoding. Leave midtones and dark parts alone.
function paperRenderer(renderer, paper) {
  return {
    shadowMap: renderer.shadowMap,
    set toneMapping(value) { renderer.toneMapping = value; },
    set autoClear(value) { renderer.autoClear = value; },
    setRenderTarget: target => renderer.setRenderTarget(target),
    render(scene, camera) {
      if (renderer.toneMapping === THREE.NeutralToneMapping) {
        const show = scene.children[0].material;
        if (!show.uniforms.paper) {
          show.uniforms.paper = { value: paper };
          show.fragmentShader = 'uniform vec3 paper;\n' + show.fragmentShader.replace(
            '#include <tonemapping_fragment>',
            `#include <tonemapping_fragment>
             vec3 white = toneMapping(paper + vec3(0.04));
             gl_FragColor.rgb += (paper - white) * smoothstep(0.50 * white, white, gl_FragColor.rgb);`
          );
        }
      }
      renderer.render(scene, camera);
    },
  };
}

// Keep the camera, shadow maps and accumulation pass across layout changes.
export function createView(renderer, env, layer, { half, reach, maps, normalBias }) {
  const scene = new THREE.Scene(), model = new THREE.Group();
  scene.add(model);
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 40000);
  const paper = new THREE.Color(), target = new THREE.Vector3();
  const offset = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const placements = [];
  // Film frames always start from the component's original camera offset.
  function pose({ yaw = 0, push = 0, tags = true } = {}) {
    camera.position.copy(offset).applyAxisAngle(up, THREE.MathUtils.degToRad(yaw));
    camera.position.multiplyScalar(1 - push).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    layer.hidden = !tags;
    for (const place of placements) place();
  }
  function onView(place) {
    placements.push(place);
    place();
  }
  const light = createLight(paperRenderer(renderer, paper), scene, {
    target, half: [half, half], reach, maps, normalBias, samples: 2,
  });
  const materials = new Set();
  function clear() {
    model.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      materials.add(o.material);
    });
    for (const m of materials) {
      m.map?.dispose();
      m.dispose();
    }
    materials.clear();
    model.clear();
    placements.length = 0;
    layer.replaceChildren();
  }
  function build(w, h) {
    clear();
    const T = tokens();
    paper.set(T.sheet);
    scene.background = paper.clone().addScalar(0.04);
    const shadow = new THREE.ShadowMaterial({ opacity: 0.38 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000), shadow);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    model.add(floor);

    const std = (color, roughness, metalness, reflect = 0.35, extra = {}) => {
      const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: reflect, ...extra });
      materials.add(material);
      return material;
    };
    // The floor's kit also reads these finishes. They are the floor's own values (the #plant3d tokens in shopfloor.css).
    const kit = makeKit(std, { white: '#FFFFFF', lensOff: '#3A4042', beam: '#F4F6F5', beltLight: 'rgb(255 255 255 / 0.028)', beltDark: 'rgb(0 0 0 / 0.05)', warn: T.yellow, ...T, lamp: T.power });
    const M = makeMaterials(std);
    const signal = color => std(color, 0.3, 0, 0.35, { emissive: color, emissiveIntensity: 0.24 });

    // Width at the target, in model units. Crop the vertical field for wide sheets.
    function aim(width, center, elevation, azimuth = 0, horizontalFov) {
      target.set(...center);
      const el = THREE.MathUtils.degToRad(elevation), az = THREE.MathUtils.degToRad(azimuth);
      camera.aspect = w / h;
      const tan = horizontalFov
        ? Math.tan(THREE.MathUtils.degToRad(horizontalFov / 2)) / camera.aspect
        : Math.tan(Math.PI / 18) * Math.min(1, 1.7 / camera.aspect);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tan));
      const d = width / (2 * tan * camera.aspect);
      // Keep enough depth precision for the printed ticks with a long lens.
      camera.near = horizontalFov ? d / 10 : 1;
      offset.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(d);
      camera.clearViewOffset();
      pose();
    }

    function project(point) {
      const p = new THREE.Vector3(...point).project(camera);
      return { x: (1 + p.x) * w / 2, y: (1 - p.y) * h / 2 };
    }

    // Clamp the plate within its column in CSS. Its leader stays pinned to the part
    // even when the words wrap or a live reading changes width.
    function tag(point, { text = '', below = false, lead = 14, left = 3, right = w - 3, bounds } = {}) {
      const el = document.createElement('span');
      el.className = 'tag-3d';
      el.textContent = text;
      el.toggleAttribute('data-below', below);
      el.style.setProperty('--lead', lead + 'px');
      onView(() => {
        const { x, y } = project(point);
        const [min, max] = bounds ? bounds() : [left, right];
        el.style.left = x + 'px';
        el.style.top = (below ? y + lead : y - lead) + 'px';
        el.style.maxWidth = (max - min) + 'px';
        el.style.setProperty('--before-pin', (x - min) + 'px');
        el.style.setProperty('--after-pin', (max - x) + 'px');
      });
      layer.append(el);
      return el;
    }

    // Printed ink on a face looking along +z. Centre the actual glyphs, including
    // descenders, so changing either page font leaves the nameplate in register.
    function print(parent, text, width, height, x, y, z, { ink = T.ink, textFace = false } = {}) {
      function draw(g, cw, ch) {
        g.clearRect(0, 0, cw, ch);
        if (!text) return;
        g.save();
        g.font = textFace ? `700 ${ch}px ${T['f-t']}` : `400 ${ch}px ${T['f-d']}`;
        g.fillStyle = ink;
        g.textAlign = 'center';
        const m = g.measureText(text);
        const scale = Math.min(cw / m.width, ch / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)) * 0.94;
        g.translate(cw / 2, ch / 2);
        g.scale(scale, scale);
        g.fillText(text, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
        g.restore();
      }
      const map = textTexture(Math.ceil(width * 4), Math.ceil(height * 4), draw);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      face.position.set(x, y, z);
      face.visible = Boolean(text);
      parent.add(face);
      // Live readings reuse the face and its texture across scans.
      function setText(value) {
        text = value;
        face.visible = Boolean(text);
        draw(map.image.getContext('2d'), map.image.width, map.image.height);
        map.needsUpdate = true;
      }
      return { face, setText };
    }
    return { model, floor, layer, w, h, T, kit, M, std, signal, aim, project, onView, tag, print };
  }
  function release() {
    // resize disposes the three large render targets. Reallocate at the next draw.
    light.resize(1, 1);
    for (const o of scene.children) if (o.isLight) {
      o.shadow.map?.dispose();
      o.shadow.map = null;
    }
  }
  return { light, camera, build, pose, release, clear };
}
