// Run with node plant-view/scripts/check-packing.mjs. Sample two pallet loads, including every wrap.
import assert from 'node:assert/strict';
import { CASE, BELT, HEAD, PRESS_Z, PITCH, CYCLE, LOAD, PICK, UPPER, FORE, WRIST, TAPE,
  packingAt, caseAt, robotAt, joints, onBelt } from '../src/packing.js';

const eps = 1e-8, samples = 1000;
const near = (a, b) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
let previous = packingAt(0), contacts = 0;
for (let i = 0; i < 2 * LOAD; i++) {
  let touching = 0;
  for (let j = 0; j <= samples; j++) {
    const t = (i + j / samples) * CYCLE;
    const state = packingAt(t), { headY, travel } = state;
    const gap = headY - HEAD / 2 - (BELT + CASE[1]);
    assert.ok(gap >= -eps, `head penetrates case at ${t}s`);
    assert.ok(travel >= previous.travel - eps && travel - previous.travel < 4 * PITCH / samples);
    if (gap < eps) {
      let centred = 0;
      onBelt(state, (x, z, y) => { if (Math.hypot(x, z - PRESS_Z, y - BELT) < eps) centred++; });
      assert.equal(centred, 1, `missing or overlapping cases at ${t}s`);
      near(travel, previous.travel);
      near(travel, packingAt(t + CYCLE / samples).travel);
      touching++;
    }
    if (travel > previous.travel + eps) near(headY, packingAt(0).headY);
    const arm = robotAt(state), { shoulder, elbow } = joints(arm);
    near(0.1 + UPPER * Math.cos(shoulder) + FORE * Math.cos(shoulder + elbow), arm.reach);
    near(1 + UPPER * Math.sin(shoulder) + FORE * Math.sin(shoulder + elbow) - WRIST, arm.y + CASE[1] + TAPE);
    previous = state;
  }
  assert.ok(touching > 1, `no contact dwell in cycle ${i}`);
  contacts += touching;
  near(previous.travel, (i + 1) * PITCH);
}
for (let slot = -2; slot < PICK; slot++) {
  const end = caseAt(slot, 1), next = caseAt(slot + 1, 0);
  near(end.x, next.x);
  near(end.z, next.z);
}
console.log(`packing: ${2 * LOAD} cycles, ${contacts} centred stationary contact samples, clearance, loop and arm reach OK`);
