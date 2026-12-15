import * as THREE from 'three';
import { line } from '../main.js';
import { L } from '../lang.js';
import { createLine } from '../../floor/plant3d-line.js';
import { BELT_W, TOP } from '../../floor/plant3d-machine.js';

const cfg = line.rec.config, G = cfg.sensor_to_gate_mm;
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => root.classList.contains('still');
const miss = () => line.last?.result === 'missed' ? G + line.last.offset : null;
const INTERVAL = 50;

// Both lazy imports share this promise. The machine prints onto textures during construction.
await Promise.all(['SemiBold', 'Bold'].map((name, i) => {
  const url = new URL(`../../fonts/BarlowSemiCondensed-${name}.ttf`, import.meta.url);
  const face = new FontFace('Barlow Semi Condensed', `url(${url})`, { weight: i ? '700' : '600' });
  document.fonts.add(face);
  return face.load();
}));

function frame() {
  const doc = {
    belt: { pos_mm: line.pos, running: line.motor },
    gate: { cmd: line.gate ? 'divert' : 'pass' },
    sensors: { arrival: line.beam(0), gate: line.beam(G) },
    boxes: line.boxes.map(b => ({
      id: b.id, pos_mm: b.pos, lane: b.lane === 'off_end' ? 'tray' : b.lane, result: b.result,
    })),
  };
  return { doc, to: doc, f: 0 };
}

function key() {
  return [Math.round(line.pos), line.motor, line.gate, line.beam(0), line.beam(G),
    root.dataset.phase, still(), miss(), line.last?.id, line.slowNow,
    ...line.boxes.map(b => [b.id, Math.round(b.pos), b.lane, b.result])].join();
}

export function connectBelt({ mount, dirty, watch }, flat, { label, frameBench }) {
  let drawn, timer, next = 0, easing = false;
  function schedule(delay) {
    timer = setTimeout(() => { timer = null; check(); }, Math.ceil(delay));
  }
  // Re-arm from the stage's visible draw. An offscreen change leaves one pending
  // invalidation until the stage sees the mount again. poseAt emits program even
  // when the slider moves without changing the selected program.
  function check() {
    if (!mount.isConnected) {
      line.removeEventListener('program', check);
      return;
    }
    if (timer) return;
    const delay = next - performance.now();
    if (delay > 0) schedule(delay);
    else if (document.hidden || easing || key() !== drawn) dirty();
    else if (line.motor && !still()) schedule(INTERVAL);
  }
  watch(root, { attributeFilter: ['class', 'data-phase'] }, check);
  line.addEventListener('program', check);
  reduced.addEventListener('change', dirty, { once: true });
  return {
    flat: [flat], label,
    light: { half: frameBench ? 425 : 480, reach: 850, maps: [1536, 1024], normalBias: 0.9 },
    // The stage may offer another frame or an idle light sample before the next tick.
    ready: () => !timer || reduced.matches,
    build(view) {
      const sync = !reduced.matches && conveyor(view, frameBench);
      return (now, jump) => {
        if (!sync || reduced.matches) throw new Error('Reduced motion');
        drawn = key();
        easing = sync(now, jump || !line.motor);
        next = performance.now() + INTERVAL;
        if (easing || (line.motor && !still())) schedule(INTERVAL);
        return easing;
      };
    },
  };
}

// Low ceiling samples cast long shadows regardless of the shadow map's size.
// Fade just the ground shadow outside the frame, chute and tray footprints.
function contactShadows({ floor, model }, m) {
  // The stage creates the lights before aim(). Centre their smaller shadow
  // cameras on the machine so the infeed and bin feet both receive shade.
  for (const light of model.parent.children) {
    if (light.isDirectionalLight) light.target.position.copy(m.middle);
  }
  const [, chute, tray] = m.bounds;
  const rail = Math.abs(m.anchors.arrival.z);
  const footprints = [
    [[-cfg.infeed_mm, 0, -rail], [cfg.belt_len_mm, 0, rail]], chute, tray,
  ].map(([lo, hi]) => new THREE.Vector4(lo[0], lo[2], hi[0], hi[2]));
  floor.material.opacity = 0.24;
  floor.material.onBeforeCompile = shader => {
    shader.uniforms.footprints = { value: footprints };
    shader.vertexShader = 'varying vec2 ground;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nground = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = `
      varying vec2 ground;
      uniform vec4 footprints[3];
    ` + shader.fragmentShader.replace('#include <tonemapping_fragment>', `
      float gap = 24.0;
      for (int i = 0; i < 3; i++) {
        vec4 bounds = footprints[i];
        gap = min(gap, distance(ground, clamp(ground, bounds.xy, bounds.zw)));
      }
      gl_FragColor.a *= 1.0 - smoothstep(0.0, 24.0, gap);
      #include <tonemapping_fragment>
    `);
  };
}

function conveyor(view, frameBench) {
  const { model, T, M, std, signal, aim, w, h } = view;
  const tall = !frameBench && matchMedia('(max-width: 720px)').matches;
  // Words printed on the light steel (Bin, Belt end, the name plate) take whichever of the page's ink and ground is darker
  const lum = hex => { const n = parseInt(String(hex).replace('#', ''), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
  const label = lum(T.ink) < lum(T.bg) ? T.ink : T.bg;
  const machine = createLine(model, cfg, { ink: T.ink, box: T.sheet, warn: T.sheet, lamp: T.power, label }, std, { reduced: false });
  const { m, boxes } = machine;
  const crop = frameBench?.(view, m);
  // Allow room for both the side labels and the full run from infeed to tray.
  if (tall) aim(Math.max(540, 800 * w / h), [225, TOP, -20], 65, -90, 13);
  else if (!frameBench) aim(958, [265, TOP, 22], 62, -3.5, 16);
  contactShadows(view, m);
  // buildMachine makes a fresh set of finishes. Match the aluminium within the
  // moving group and leave the rubber pads, fasteners and shaft alone.
  const bars = m.paddle.children.find(({ material }) =>
    material.color.equals(M.paddle.color) && material.metalness === M.paddle.metalness);
  const aluminium = bars.material, power = signal(T.power);
  // buildMachine adds the two rays in sensor order with a shared material.
  const [arrival, gate] = model.children.filter(o => o.material?.isMeshBasicMaterial && o.geometry.type === 'CylinderGeometry');
  gate.material = gate.material.clone();
  const annotate = annotations(view, m, !!frameBench, tall);

  let previous = 0;
  return (now, jump) => {
    const v = frame(), look = { miss: miss() }, dt = now - previous;
    previous = now;
    const angle = m.paddle.rotation.y;
    // createLine normally starts a lane change at age zero. Recreate the resting
    // poses on a seek, including when the slider takes a box back out of the bin.
    if (jump && v.doc.boxes.some(b => {
      const old = boxes.get(b.id);
      return old && (old.lane !== b.lane || Number.isFinite(old.age));
    })) machine.clear();
    machine.update(v, look, jump ? 1e6 : dt);
    if (crop) crop(boxes);
    // The print lies flat, so its local Z is the box's vertical. Turn each
    // new print once, including boxes restored in the chute or tray on a seek.
    if (tall) {
      for (const { top } of boxes.values()) {
        if (top.rotation.z === 0) top.rotation.z = -Math.PI / 2;
      }
    }
    bars.material = line.gate ? power : aluminium;
    arrival.material.color.set(v.doc.sensors.arrival ? T.power : T.sheet);
    gate.material.color.set(v.doc.sensors.gate ? T.power : T.sheet);
    annotate(root.dataset.phase, look.miss);
    return !jump && (angle !== m.paddle.rotation.y || [...boxes.values()].some(b => Number.isFinite(b.age)));
  };
}

// The vertical rule runs beside its lettering. Horizontal rules break around it.
function dimensions({ model, project, T, tag, kit }, head, z, tall) {
  const [, y, sensorZ] = head;
  const dim = tag([G / 2, y, z], { text: `${G} mm`, lead: 0 });
  dim.toggleAttribute('data-dim', true);
  const a = project([0, y, z]), b = project([G, y, z]);
  const mm = G / Math.hypot(b.x - a.x, b.y - a.y);
  const gap = tall ? 0 : (dim.offsetWidth + 12) * mm, stroke = 1.3 * mm;
  const ink = new THREE.MeshBasicMaterial({ color: T.ink });
  const length = (G - gap) / 2;
  const rule = kit.group(model, 0, y, z, () => {
    for (const end of [0, G]) {
      const run = sensorZ - z;
      kit.put(new THREE.PlaneGeometry(length, stroke), ink, end ? G - length / 2 : length / 2, 0, 0, -Math.PI / 2);
      kit.put(new THREE.PlaneGeometry(stroke, run), ink, end, 0, run / 2, -Math.PI / 2);
      kit.put(new THREE.PlaneGeometry(2 * stroke, 16), ink, end, 0, 0, -Math.PI / 2);
    }
  });
  for (const part of rule.children) part.castShadow = part.receiveShadow = false;

  const white = new THREE.MeshBasicMaterial({ color: T.sheet });
  const span = new THREE.Group();
  model.add(span);
  const mark = (width, depth) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), white);
    mesh.rotation.x = -Math.PI / 2;
    span.add(mesh);
    return mesh;
  };
  const bar = mark(1, stroke), from = mark(stroke, 10), to = mark(stroke, 10);
  // From the infeed the gate bracket projects to z = -23 and the print to
  // z = -21. Run the rule through that gap with the ticks facing the guide.
  span.position.set(0, TOP + 1, tall ? -22 : -BELT_W * 0.31);
  if (tall) from.position.z = to.position.z = -4;
  to.position.x = G;
  // End the leader inside the near edge of the print, clear of the digits.
  const print = [0, TOP + 1, 16], middle = span.position.toArray();
  // The second miss tag names the dashed print at the gate: where the box needed to be.
  const reading = [G - cfg.box_len_mm / 2, TOP + 1, 16];
  function measure(at, id) {
    span.visible = at != null;
    if (!span.visible) return;
    print[0] = at - cfg.box_len_mm / 2;
    from.position.x = at;
    bar.scale.x = G - at;
    middle[0] = bar.position.x = (at + G) / 2;
  }
  return { dim, print, middle, reading, measure };
}

// Pin the leader to an edge or corner so changing the words never moves its tip.
function callout({ tag, onView, project }, point, text, edge, x, y, width) {
  const el = tag(point, { text, lead: 0, left: 0, right: width });
  el.dataset.edge = edge;
  function place(top = y) {
    y = top;
    const p = project(point);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.setProperty('--lead', Math.hypot(p.x - x, p.y - y) + 'px');
    el.style.setProperty('--angle', Math.atan2(p.y - y, p.x - x) + 'rad');
    el.style.setProperty('--tip-x', (p.x - x) + 'px');
    el.style.setProperty('--tip-y', (p.y - y) + 'px');
  }
  onView(place);
  return { el, place };
}

function annotations(view, m, bench, tall) {
  const { w, h, project, tag } = view;
  const arrival = m.anchors.arrival.toArray(), beam = [G, arrival[1], arrival[2]];
  const motor = m.anchors.motor.toArray(), gate = m.anchors.gate.toArray();
  const feed = [-cfg.infeed_mm, TOP, (tall ? -1 : 1) * BELT_W / 2];
  const slow = [G / 3, TOP + 1, BELT_W * 0.35];
  const { chute } = m, [frontLeft, centre, frontRight, backLeft] = chute.spots;
  // The centres of the tilted boxes sit downhill of their footprints.
  // Aim through the gap between rows and stop between adjacent columns.
  const depth = tall ? backLeft.d / 2 : (frontLeft.d + backLeft.d) / 2 - 6;
  const binX = (centre.x + frontRight.x) / 2;
  const bin = [binX, chute.height(depth, 0), chute.z(depth)];
  const z = bench ? -93 : -105;
  const { dim, print, middle, reading, measure } = dimensions(view, arrival, z, tall);
  const speed = L('Belt at half speed', 'Convoyeur à mi-vitesse');
  let gateTag, motorTag, slowTag, was, early, stack, placeGate;
  if (tall) {
    // Keep the drive, heads and infeed on the left. The space under the
    // chute on the right is shared by the readings, even at half speed.
    const left = (point, text, y, x = w * 0.265) =>
      callout(view, point, text, 'right', x, y, x - 5).el;
    const right = (point, text, y) => callout(view, point, text, 'top-left', w * 0.685, y, w * 0.315 - 4);
    motorTag = left(motor, '', project(motor).y - 20);
    // Reach the lower face of the sensor from just below the drive cable.
    const head = [G - 3, TOP + 13, arrival[2]], headY = project(head).y;
    callout(view, head, L('Gate beam', 'Cellule du volet'), 'bottom-right', w * 0.3, headY - 4, w * 0.3 - 5);
    const paddle = callout(view, gate, '', 'right', w * 0.331, headY, w * 0.331 - 5);
    gateTag = paddle.el;
    placeGate = () => {
      const height = gateTag.offsetHeight;
      paddle.place(headY + 4 + height / 2);
      const clear = headY + 4 + height + 6;
      dim.style.marginTop = Math.max(0, clear + dim.offsetHeight / 2 - parseFloat(dim.style.top)) + 'px';
    };
    left(arrival, L('Arrival beam', 'Cellule d’arrivée'), project(arrival).y + 12, w * 0.331);
    left(feed, L('Boxes come in here', 'Les boîtes entrent ici'), Math.min(h - 36, project(feed).y + 22), w * 0.36);
    callout(view, bin, L('Bin', 'Bac'), 'bottom', w * 0.755, h * 0.22, w * 0.28);
    const start = h / 2 + 12;
    early = right(reading, '', start);
    was = right(print, '', start);
    const half = right(slow, speed, project(slow).y);
    slowTag = half.el;
    stack = () => {
      const next = start + early.el.offsetHeight + 8;
      was.place(next);
      half.place(Math.max(project(slow).y + 10, next + was.el.offsetHeight + 8));
    };
  } else {
    const baseline = project([G / 2, arrival[1], z]).y - 18;
    function above(point, text, left, right, base = baseline) {
      return tag(point, { text, left: left * w, right: right * w, lead: project(point).y - base });
    }
    above(arrival, L('Arrival beam', 'Cellule d’arrivée'), 0.012, bench ? 0.26 : 0.23, Math.min(baseline, project([0, arrival[1], z - 8]).y - 6));
    gateTag = above(gate, '', bench ? 0.275 : 0.245, bench ? 0.665 : 0.5);
    above(beam, L('Gate beam', 'Cellule du volet'), bench ? 0.68 : 0.51, bench ? 0.982 : 0.69,
      Math.min(baseline, project([G, arrival[1], z - 8]).y - 6));
    const below = (point, text, x, y, span) => callout(view, point, text, 'top', x * w, y, span * w);
    if (bench) {
      // Put the sentence on its own row. Lead it through the gap between
      // the speed and distance readings without narrowing the text.
      const bottom = h - (w < 328 ? 54 : 38);
      slowTag = below(slow, speed, 0.15, project([-cfg.infeed_mm, 0, -arrival[2]]).y + 10, 0.275).el;
      was = below(print, '', 0.335, bottom, 0.96);
      was.el.style.setProperty('--edge-x', '33%');
      // Wrap to two lines between the print's leader and the bin.
      early = callout(view, reading, '', 'top-left', w * (w < 435 ? 0.47 : 0.43), bottom - 62, w * (w < 435 ? 0.33 : 0.17));
      // Run the leader up the gap between columns of diverted boxes.
      below(bin, L('Bin', 'Bac'), project(bin).x / w, w < 435 ? bottom - 36 : h - 40, 0.16);
    } else {
      motorTag = above(motor, '', 0.7, 0.985, Math.min(baseline, project(motor).y - 15));
      const bottom = project([-cfg.infeed_mm, 0, -arrival[2]]).y + 10;
      below(feed, L('Boxes come in here', 'Les boîtes entrent ici'), 0.09, bottom, 0.16);
      slowTag = below(slow, speed, 0.244, bottom, 0.136).el;
      was = below(print, '', 0.305, h - 54, 0.41);
      was.el.style.setProperty('--edge-x', '70%');
      early = below(reading, '', 0.444, bottom, 0.16);
      callout(view, bin, L('Bin', 'Bac'), 'left', w * 0.74, project(bin).y, w * 0.24);
    }
  }
  for (const tag of [was, early]) tag.el.toggleAttribute('data-miss', true);

  let lastPhase, lastMiss, lastId;
  return (phase, at) => {
    if (phase !== lastPhase) {
      const safe = phase === 'safe', waiting = phase === 'waiting';
      gateTag.textContent = safe ? L('Gate closed', 'Volet fermé') : waiting ? L('Gate closed until Start', 'Volet fermé jusqu’à Marche') : L('The gate pushes a box into the bin', 'Le volet pousse une boîte dans le bac');
      if (motorTag) motorTag.textContent = safe ? L('Motor off', 'Moteur arrêté') : waiting ? L('Motor off until Start', 'Moteur arrêté jusqu’à Marche') : L('Motor', 'Moteur');
      for (const el of [gateTag, motorTag]) {
        el?.toggleAttribute('data-stop', safe);
        el?.toggleAttribute('data-wait', waiting);
      }
      placeGate?.();
      lastPhase = phase;
    }
    slowTag.toggleAttribute('hidden', !line.slowNow);
    const id = at == null ? null : line.last.id;
    if (at !== lastMiss || id !== lastId) {
      measure(at, id);
      was.el.hidden = early.el.hidden = at == null;
      if (at != null) {
        was.el.textContent = L(`Box ${line.last.id} was here when the gate opened`, `La boîte ${line.last.id} était ici à l’ouverture du volet`);
        early.el.textContent = L(`${-line.last.offset} mm short of the gate`, `${-line.last.offset}\u00a0mm avant le volet`);
        was.place();
        early.place();
      }
      stack?.();
      lastMiss = at;
      lastId = id;
    }
  };
}
