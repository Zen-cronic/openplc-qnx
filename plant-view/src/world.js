// One plant per page. Shared clock and state, read by every part inside useFrame. Nothing here causes a React render.
export const world = {
  t: 0,            // plant clock, seconds. It stops while the plant is still.
  dt: 0,           // seconds since the last frame, 0 while still
  playing: true,
  c1: null,        // Conveyor 1's view of the recording at t (replay.at)
  c1Offset: 28000, // the recording starts 28 s in, so the termination comes about 6 s after the plant appears
  programs: {},    // id: programReplay
  selected: null,
  hover: null,
  anchors: new Map(), // id: THREE.Vector3, where the tag and the leader line attach
};
// The value of a recorded output now
export function out(program, name) {
  const r = world.programs[program];
  if (!r) return 0;
  return r.get(name, r.scanAt(world.t * 1000));
}
// A recorded 16-bit word the program declares as INT. The recording stores the word unsigned, so -5 arrives as 65531.
export const int16 = v => (v >= 32768 ? v - 65536 : v);
