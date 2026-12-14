// Where everything stands. Metres, origin at the floor centre, +z toward the viewer, rotY in degrees.
// Layout proposed by the design partner (review folder, codex round 1) and adjusted here.
// group: 'project' (Conveyor 1 and its records), 'recorded' (programs by other people, replayed), 'scenery'.
export const PLANT = { w: 60, d: 38 };
const deg = d => d * Math.PI / 180;

export const MACHINES = [
  // Conveyor 1 and its records
  { id: 'line', group: 'project', x: 0, z: 3.5, rotY: 0, hit: [7.6, 1.8, 3.4], tagY: 2.2 },
  { id: 'controller', group: 'project', x: -2.6, z: 0.4, rotY: 0, hit: [1.2, 2.2, 0.8], tagY: 2.6 },
  { id: 'modbus', group: 'project', station: true, x: -3.6, z: 7.2, rotY: 0, hit: [1.1, 1.7, 0.7], tagY: 2.0, tag: 'Modbus reads' },
  { id: 'access', group: 'project', station: true, x: -1.2, z: 7.2, rotY: 0, hit: [1.1, 1.7, 0.7], tagY: 2.0, tag: 'Permissions' },
  { id: 'trace', group: 'project', station: true, x: 1.2, z: 7.2, rotY: 0, hit: [1.1, 1.7, 0.7], tagY: 2.0, tag: 'Kernel trace' },
  { id: 'soak', group: 'project', station: true, x: 3.6, z: 7.2, rotY: 0, hit: [1.1, 1.7, 0.7], tagY: 2.0, tag: 'Stop test' },
  // Scenery lines
  { id: 'junction', group: 'scenery', x: -5.6, z: 3.2, rotY: 0, hit: [5.4, 1.4, 9.4], tagY: 2.0, name: 'Junction with a diverter', kind: 'Carton line' },
  { id: 'packing', group: 'scenery', x: 5.2, z: 3.0, rotY: 0, hit: [2.6, 2.4, 10.4], tagY: 2.8, name: 'Case packer and tape sealer', kind: 'Assembly line' },
  { id: 'palletizer', group: 'scenery', x: 9.6, z: 1.6, rotY: 0, hit: [5.0, 3.2, 6.0], tagY: 3.6, name: 'Palletizing robot', kind: 'Robot cell behind a fence' },
  { id: 'bottling', group: 'scenery', x: 18.0, z: 5.2, rotY: 0, hit: [11.6, 2.4, 2.6], tagY: 2.8, name: 'Filling and capping line', kind: 'Assembly line' },
  { id: 'cabinets', group: 'scenery', x: 1.4, z: -6.0, rotY: 0, hit: [11.2, 2.6, 1.2], tagY: 3.0, name: 'Row of PLC cabinets', kind: 'Control cabinets' },
  { id: 'desk', group: 'scenery', x: -7.6, z: -3.4, rotY: 0, hit: [4.2, 1.6, 2.4], tagY: 2.0, name: 'Control desk', kind: 'Desk with three screens' },
  { id: 'racks', group: 'scenery', x: 3.5, z: -15.0, rotY: 0, hit: [31, 5, 4.8], tagY: 5.6, name: 'Warehouse racking', kind: 'Racks with stacked cases' },
  { id: 'agv', group: 'scenery', x: 0, z: 12.6, rotY: 0, hit: [1.9, 1.4, 1.3], tagY: 2.0, moving: true, name: 'Pallet carrier', kind: 'Automated guided vehicle' },
  // Programs by other people, replayed
  { id: 'packaging', name: 'Box packaging', group: 'recorded', x: -21.5, z: 5.0, rotY: 0, hit: [5.6, 2.2, 3.4], tagY: 2.6 },
  { id: 'inspection', name: 'Inspection station', group: 'recorded', x: -15.4, z: 5.0, rotY: 0, hit: [3.0, 2.0, 2.0], tagY: 2.4 },
  { id: 'sorting', name: 'Sorting conveyor', group: 'recorded', x: -19.4, z: -3.6, rotY: 0, hit: [7.0, 1.6, 3.0], tagY: 2.0 },
  { id: 'conveyor', name: 'Belt with start warning', group: 'recorded', x: -22.6, z: 1.4, rotY: 0, hit: [4.6, 2.2, 2.0], tagY: 2.6 },
  { id: 'startup', name: 'Pump pair', group: 'recorded', x: 14.0, z: -3.6, rotY: 0, hit: [3.6, 1.6, 2.6], tagY: 2.0 },
  { id: 'tank', name: 'Tank', group: 'recorded', x: 18.8, z: -0.8, rotY: 0, hit: [3.0, 4.2, 3.0], tagY: 4.6 },
  { id: 'centrifuge', name: 'Centrifuge', group: 'recorded', x: 22.8, z: -0.8, rotY: 0, hit: [2.6, 2.0, 2.6], tagY: 2.4 },
  { id: 'garage', name: 'Roll-up door', group: 'recorded', x: -17.0, z: -18.6, rotY: 0, hit: [6.0, 5.0, 1.0], tagY: 5.4 },
  { id: 'semaforo', name: 'Crossing light', group: 'recorded', x: -11.2, z: -9.4, rotY: 0, hit: [1.0, 3.2, 1.0], tagY: 3.6 },
  { id: 'elevator', name: 'Goods lift', group: 'recorded', x: 22.4, z: -15.6, rotY: 0, hit: [4.0, 6.0, 3.0], tagY: 6.4 },
].map(m => ({ ...m, ry: deg(m.rotY) }));
export const byId = new Map(MACHINES.map(m => [m.id, m]));

// The pallet carrier's loop: a rounded rectangle around the production floor
export const AGV_LOOP = { x: 26.5, z: 12.6, zBack: -10.6, r: 3 };
// Aisles painted on the floor: [x, z, w, d]
export const AISLES = [[-11, 0, 1.8, 20], [11, 0, 1.8, 20], [0, -10.6, 49, 1.6], [0, 9.8, 49, 1.6]];
export const COLUMNS = [-28.8, -14.4, 14.4, 28.8].flatMap(x => [-10.6, 0, 10.6].map(z => [x, z]));
