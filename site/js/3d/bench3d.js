import { connectBelt } from './belt.js';
import { TOP } from '../../floor/plant3d-machine.js';

function frameBench({ aim, model, M, project, w }, m) {
  // At belt height the window ends between the chute bracket and the next leg.
  aim(618, [155, TOP, w < 435 ? 60 : 44], 65, 0, 12);

  // The drive overhangs the far rail opposite the chute. Crop that side
  // separately so the near lip of the chute can stay in the picture.
  // The case and fan share a finish. The cable and bolts are merged into
  // the frame by finish, so omit just their triangles behind the rail.
  const behind = m.anchors.arrival.z - 8, past = m.anchors.gate.x + 100;
  for (const part of model.children) {
    if (!part.isMesh || part.geometry.index) continue;
    const { color } = part.material;
    if (color.equals(M.motor.color)) part.visible = false;
    if (!color.equals(M.powerCable.color) && !color.equals(M.fastener.color)) continue;
    const p = part.geometry.attributes.position, keep = [];
    for (let i = 0; i < p.count; i += 3) {
      if (p.getX(i) > past && p.getZ(i) < behind) continue;
      keep.push(i, i + 1, i + 2);
    }
    part.geometry.setIndex(keep);
  }

  // A box leaving the decision area should disappear as a whole, including
  // its shadow. Check the upper corner nearest the camera.
  return boxes => {
    for (const { lane, group, body } of boxes.values()) {
      if (lane !== 'belt') continue;
      const geo = body.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const { x, y, z } = geo.boundingBox.max;
      group.visible = project([group.position.x + x, group.position.y + y, z]).x < w - 1;
    }
  };
}

export function connect(stage) {
  return connectBelt(stage, document.querySelector('#draw-program'), { frameBench });
}
