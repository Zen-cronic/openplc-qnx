// 3D views: every colour and finish on the machines, in one place.
//
// Each finish is what that part of a real machine ships in, and its line says why. The status colours (red stop, blue
// waiting, green motor light, yellow miss) are not here: they come from the operator screen's tokens, so they keep one
// meaning each. Shading comes from the light and from wear only: an anodized sheen on aluminium, darker grime where a
// part meets the floor. No decoration.
//
// Use: const M = makeMaterials(std), where std(color, roughness, metalness, reflect, extra) makes a material.

export const FINISH = {
  // Frame
  extrusion: { color: '#C3C8CB', roughness: 0.34, metalness: 0.6, reflect: 1.0, grime: 0.18, why: 'Clear anodized aluminium profile, the usual frame of a small conveyor. Satin, so the light runs along it' },
  slot: { color: '#737B7F', roughness: 0.6, metalness: 0.35, why: 'The slot in the profile, the same aluminium in its own shadow' },
  bracket: { color: '#B3BABE', roughness: 0.32, metalness: 0.75, reflect: 0.9, why: 'Zinc-plated steel sheet: brackets, mounting plates, clamps that carry sensors and guides' },
  fastener: { color: '#A3ABAF', roughness: 0.3, metalness: 0.8, reflect: 0.9, why: 'Zinc-plated bolts, nuts and washers' },
  foot: { color: '#24292C', roughness: 0.85, metalness: 0, reflect: 0.15, grime: 0.1, why: 'Black rubber pad of a levelling foot' },

  // Belt and rollers
  belt: { color: '#2F3539', roughness: 0.8, metalness: 0, reflect: 0.2, why: 'Black PVC conveyor belt, matt top cover' },
  beltMark: { color: '#6F777B', why: 'A light line across the belt every 50 mm, so belt travel can be seen' },
  roller: { color: '#BCC3C6', roughness: 0.24, metalness: 0.85, reflect: 1.1, why: 'Zinc-plated steel roller tube and bright steel shafts' },
  slider: { color: '#A6ADB0', roughness: 0.5, metalness: 0.5, reflect: 0.6, why: 'Galvanized sheet bed the belt slides on' },
  bearing: { color: '#4C5357', roughness: 0.6, metalness: 0.1, reflect: 0.3, why: 'Cast-iron flange bearing housing, painted dark grey' },
  guide: { color: '#DFE2DE', roughness: 0.6, metalness: 0, reflect: 0.25, why: 'Natural UHMW-PE wear strip on the side guides, a plain milky white' },
  guard: { color: '#F1B000', roughness: 0.5, metalness: 0, reflect: 0.3, why: 'RAL 1003 signal yellow on the covers over the roller nip points, as ISO 3864 marks a hazard' },

  // Drive
  motor: { color: '#4F5960', roughness: 0.5, metalness: 0, reflect: 0.35, why: 'RAL 7031 blue grey, a common factory paint for small geared motors' },
  gearbox: { color: '#373D41', roughness: 0.55, metalness: 0, reflect: 0.3, why: 'Darker cast gearbox housing, painted' },
  fanCover: { color: '#4F5960', roughness: 0.45, metalness: 0, reflect: 0.35, why: 'Pressed steel fan cover in the motor paint' },

  // Controls, sensors and the gate
  enclosure: { color: '#CBD0CC', roughness: 0.55, metalness: 0, reflect: 0.3, why: 'RAL 7035 light grey, the standard colour of control boxes and actuator covers' },
  sensor: { color: '#2A2F32', roughness: 0.5, metalness: 0, reflect: 0.3, why: 'Black PBT plastic housing of a photoelectric sensor and the encoder' },
  lensOff: { color: '#8E9592', roughness: 0.25, metalness: 0, reflect: 0.7, why: 'Unlit signal lamp lens, clear plastic over grey' },
  paddle: { color: '#C3C8CB', roughness: 0.34, metalness: 0.6, reflect: 1.0, why: 'Anodized aluminium bars of the gate paddle' },
  rubber: { color: '#1F2326', roughness: 0.85, metalness: 0, reflect: 0.15, why: 'Black rubber: paddle faces, bumpers, the key on the shaft' },
  cable: { color: '#8A9498', roughness: 0.55, metalness: 0, reflect: 0.2, why: 'Grey PUR jacket of sensor and encoder cables' },
  powerCable: { color: '#24292C', roughness: 0.55, metalness: 0, reflect: 0.2, why: 'Black jacket of the motor power cable' },

  // Chute, tray and plates
  stainless: { color: '#C0C5C6', roughness: 0.32, metalness: 0.7, reflect: 1.0, why: 'Brushed stainless sheet for the chute and the tray, where boxes slide and land' },
  nameplate: { color: '#D3D7D8', roughness: 0.45, metalness: 0.4, reflect: 0.6, why: 'Anodized aluminium name plate' },

  // The floor view's other machines and the building around them
  cabinet: { color: '#CBD0CC', roughness: 0.5, metalness: 0, reflect: 0.3, why: 'Floor-standing control cabinet in RAL 7035 light grey, like the small control boxes' },
  base: { color: '#383E42', roughness: 0.5, metalness: 0.1, reflect: 0.4, why: 'RAL 7016 anthracite machine bases, skids and signal tower bodies' },
  sheet: { color: '#B7BDBF', roughness: 0.45, metalness: 0.45, reflect: 0.6, why: 'Galvanised sheet steel bins, covers and lift shaft panels' },
  rackUpright: { color: '#24508C', roughness: 0.5, metalness: 0.1, reflect: 0.4, why: 'RAL 5010 blue pallet-rack uprights, the common rack scheme' },
  rackBeam: { color: '#D9561C', roughness: 0.5, metalness: 0.1, reflect: 0.4, why: 'RAL 2004 orange rack beams, so a driver sees each load level' },
  pallet: { color: '#B38E5D', roughness: 0.9, metalness: 0, reflect: 0.15, why: 'Untreated pine pallet boards' },
  carton: { color: '#B99A70', roughness: 0.85, metalness: 0, reflect: 0.2, why: 'Brown corrugated cartons on the pallets' },
  rollUpDoor: { color: '#B9C0C3', roughness: 0.4, metalness: 0.6, reflect: 0.7, why: 'Galvanised steel roll-up door slats, left unpainted' },
  signalHousing: { color: '#F1B000', roughness: 0.5, metalness: 0, reflect: 0.3, why: 'Yellow housing on the aisle crossing light, so it stands out against grey' },
  protector: { color: '#F1B000', roughness: 0.55, metalness: 0.05, reflect: 0.3, grime: 0.15, why: 'Signal yellow bollards and column protectors, where a forklift could hit' },
  column: { color: '#5D6569', roughness: 0.55, metalness: 0.2, reflect: 0.4, why: 'Steel building columns in grey primer paint' },
  wall: { color: '#DCDFDC', roughness: 0.85, metalness: 0, reflect: 0.2, why: 'Grey-white profiled wall cladding' },
  plinth: { color: '#8E9390', roughness: 0.9, metalness: 0, reflect: 0.2, why: 'The concrete upstand under the cladding' },
  rooflight: { color: '#E6EAE8', roughness: 0.9, metalness: 0, reflect: 0.2, why: 'Translucent wall-light panels, matt from inside' },
  concrete: { color: '#A7ABA8', why: 'Sealed grey concrete floor, a colour for the floor texture' },
  aisleLine: { color: '#E8B710', why: 'Yellow floor paint for vehicle aisles and the crossing' },
  zoneLine: { color: '#F2F3F1', why: 'White floor paint around machine zones' },
};

// Finish options the operator is choosing between. Open with ?finish=b or ?finish=c. Removed once one is picked.
export const OPTIONS = {
  a: {},
  b: {
    belt: { ...FINISH.belt, color: '#2C5A43', why: 'Green PVC conveyor belt, the other common cover colour' }, beltMark: { ...FINISH.beltMark, color: '#6E8F7E' },
    concrete: { ...FINISH.concrete, color: '#B9BDBA', why: 'Pale grey resin floor, as in a food or packing hall' },
    rackUpright: { ...FINISH.rackUpright, color: '#B9C0C3', roughness: 0.4, metalness: 0.6, reflect: 0.7, why: 'Galvanised rack uprights, common where floors are washed' },
  },
  c: {
    extrusion: { ...FINISH.extrusion, color: '#CBD0CC', roughness: 0.55, metalness: 0, reflect: 0.3, why: 'Steel frame powder coated RAL 7035 light grey' },
    paddle: { ...FINISH.paddle, color: '#F1B000', roughness: 0.5, metalness: 0, reflect: 0.3, why: 'The swinging paddle in RAL 1003, because it is a pinch point' },
    motor: { ...FINISH.motor, color: '#7D858A', why: 'RAL 7030 stone grey motor paint' },
    column: { ...FINISH.column, color: '#383E42', why: 'Columns painted RAL 7016 anthracite' },
    concrete: { ...FINISH.concrete, color: '#989C99', why: 'Darker power-floated concrete, worn in the aisles' },
  },
};

const chosen = (() => { try { return new URLSearchParams(globalThis.location?.search).get('finish'); } catch { return null; } })();
export const finishes = (option = chosen) => ({ ...FINISH, ...(OPTIONS[option] || {}) });

// Grime: a part gets darker over its last 50 mm above the floor, as dust and floor dirt collect there
const GRIME_MM = 50;
function addGrime(material, amount) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFloorY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloorY = (modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFloorY;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - ${amount.toFixed(3)} * (1.0 - smoothstep(0.0, ${GRIME_MM.toFixed(1)}, vFloorY));`);
  };
  material.customProgramCacheKey = () => `grime${amount}`;
  return material;
}

export function makeMaterials(std, option) {
  const M = {};
  for (const [name, f] of Object.entries(finishes(option))) {
    if (f.roughness == null) continue;   // a colour only, used in a drawn texture
    M[name] = std(f.color, f.roughness, f.metalness, f.reflect ?? 0.35);
    if (f.grime) addGrime(M[name], f.grime);
  }
  return M;
}
