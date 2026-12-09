// 3D views: every colour and finish on the machines, in one place.
//
// Each finish is what that part of a real machine ships in, and its line says why. The status colours (red stop, blue
// waiting, green motor light, yellow miss) are not here: they come from the operator screen's tokens, so they keep one
// meaning each, and no machine part is painted in a colour close to one of them. Shading comes from the light and from wear only: an anodized sheen on aluminium, darker grime where a
// part meets the floor. No decoration.
//
// Use: const M = makeMaterials(std), where std(color, roughness, metalness, reflect, extra) makes a material.

export const FINISH = {
  // Frame
  extrusion: { color: '#B2B8BC', roughness: 0.3, metalness: 0.72, reflect: 1.0, grime: 0.4, why: 'Clear anodized aluminium profile, the usual frame of a small conveyor. Satin, so the light runs along it' },
  slot: { color: '#737B7F', roughness: 0.6, metalness: 0.35, why: 'The slot in the profile, the same aluminium in its own shadow' },
  bracket: { color: '#A9B1B6', roughness: 0.32, metalness: 0.75, reflect: 0.9, grime: 0.4, why: 'Zinc-plated steel sheet: brackets, mounting plates, clamps that carry sensors and guides' },
  fastener: { color: '#A9B1B6', roughness: 0.32, metalness: 0.75, reflect: 0.9, grime: 0.4, why: 'Zinc-plated bolts, nuts and washers' },
  foot: { color: '#24292C', roughness: 0.8, metalness: 0, reflect: 0.15, why: 'Black rubber pad of a levelling foot' },

  // Belt and rollers
  belt: { color: '#2F3539', roughness: 0.8, metalness: 0, reflect: 0.2, why: 'Black PVC conveyor belt, matt top cover' },
  beltMark: { color: '#6F777B', why: 'A light line across the belt every 50 mm, so belt travel can be seen' },
  roller: { color: '#A9B1B6', roughness: 0.32, metalness: 0.75, reflect: 0.9, grime: 0.4, why: 'Zinc-plated steel roller tube and bright steel shafts' },
  slider: { color: '#B4B9BB', roughness: 0.32, metalness: 0.7, reflect: 1.0, why: 'Stainless sheet bed the belt slides on, the same sheet as the chute' },
  bearing: { color: '#3C4347', roughness: 0.55, metalness: 0, reflect: 0.3, why: 'Cast-iron flange bearing housing, painted dark grey' },
  guide: { color: '#CBD0CC', roughness: 0.55, metalness: 0, reflect: 0.3, why: 'UHMW-PE wear strip on the side guides, in the light grey it is sold in' },
  guard: { color: '#202427', roughness: 0.45, metalness: 0, reflect: 0.3, why: 'Black powder-coated steel covers over the roller nip points. Not signal yellow: next to the red stop frame it read as the yellow status colour' },

  // Drive
  motor: { color: '#64778A', roughness: 0.5, metalness: 0, reflect: 0.35, why: 'RAL 7031 blue grey, a common factory paint for small geared motors' },
  gearbox: { color: '#3C4347', roughness: 0.55, metalness: 0, reflect: 0.3, why: 'Darker cast gearbox housing, painted' },
  fanCover: { color: '#64778A', roughness: 0.5, metalness: 0, reflect: 0.35, why: 'Pressed steel fan cover in the motor paint' },

  // Controls, sensors and the gate
  enclosure: { color: '#CBD0CC', roughness: 0.55, metalness: 0, reflect: 0.3, why: 'RAL 7035 light grey, the standard colour of control boxes and actuator covers' },
  sensor: { color: '#24292C', roughness: 0.8, metalness: 0, reflect: 0.15, why: 'Black PBT plastic housing of a photoelectric sensor and the encoder' },
  lensOff: { color: '#A3ABAE', roughness: 0.55, metalness: 0, reflect: 0.2, why: 'Unlit lens, clear plastic over grey' },
  paddle: { color: '#B2B8BC', roughness: 0.3, metalness: 0.72, reflect: 1.0, grime: 0.4, why: 'Anodized aluminium bars of the gate paddle' },
  hub: { color: '#202427', roughness: 0.45, metalness: 0, reflect: 0.3, why: 'Black hub that clamps the paddle to its shaft, the same coat as the roller covers' },
  rubber: { color: '#24292C', roughness: 0.8, metalness: 0, reflect: 0.15, why: 'Black rubber: paddle faces, bumpers, the key on the shaft' },
  cable: { color: '#A3ABAE', roughness: 0.55, metalness: 0, reflect: 0.2, why: 'Grey PUR jacket of sensor and encoder cables' },
  powerCable: { color: '#24292C', roughness: 0.8, metalness: 0, reflect: 0.15, why: 'Black jacket of the motor power cable' },

  // Chute, tray and plates
  stainless: { color: '#B4B9BB', roughness: 0.32, metalness: 0.7, reflect: 1.0, why: 'Brushed stainless sheet for the chute and the tray, where boxes slide and land' },
  nameplate: { color: '#CBD0CC', roughness: 0.55, metalness: 0, reflect: 0.3, why: 'Name plate, printed on light grey like the control box' },

  // The floor view's other machines and the building around them
  cabinet: { color: '#CBD0CC', roughness: 0.5, metalness: 0, reflect: 0.3, why: 'Floor-standing control cabinet in RAL 7035 light grey, like the small control boxes' },
  base: { color: '#383E42', roughness: 0.5, metalness: 0.1, reflect: 0.4, why: 'RAL 7016 anthracite machine bases, skids and signal tower bodies' },
  sheet: { color: '#B7BDBF', roughness: 0.45, metalness: 0.45, reflect: 0.6, why: 'Galvanised sheet steel bins, covers and lift shaft panels' },
  rackUpright: { color: '#24508C', roughness: 0.5, metalness: 0.1, reflect: 0.4, why: 'RAL 5010 blue pallet-rack uprights, the common rack scheme' },
  rackBeam: { color: '#D9561C', roughness: 0.5, metalness: 0.1, reflect: 0.4, why: 'RAL 2004 orange rack beams, so a driver sees each load level' },
  pallet: { color: '#B38E5D', roughness: 0.9, metalness: 0, reflect: 0.15, why: 'Untreated pine pallet boards' },
  carton: { color: '#B99A70', roughness: 0.85, metalness: 0, reflect: 0.2, why: 'Brown corrugated cartons on the pallets' },
  rollUpDoor: { color: '#B9C0C3', roughness: 0.4, metalness: 0.6, reflect: 0.7, why: 'Galvanised steel roll-up door slats, left unpainted' },
  signalHousing: { color: '#202427', roughness: 0.45, metalness: 0, reflect: 0.3, why: 'Black powder-coated housing on the aisle crossing light, as on most signal heads. Not yellow: around the amber lamp it read as the yellow status colour' },
  protector: { color: '#F1B000', roughness: 0.55, metalness: 0.05, reflect: 0.3, grime: 0.15, why: 'Signal yellow bollards and column protectors, where a forklift could hit' },
  column: { color: '#5D6569', roughness: 0.55, metalness: 0.2, reflect: 0.4, why: 'Steel building columns in grey primer paint' },
  wall: { color: '#DCDFDC', roughness: 0.85, metalness: 0, reflect: 0.2, why: 'Grey-white profiled wall cladding' },
  plinth: { color: '#8E9390', roughness: 0.9, metalness: 0, reflect: 0.2, why: 'The concrete upstand under the cladding' },
  rooflight: { color: '#E6EAE8', roughness: 0.9, metalness: 0, reflect: 0.2, why: 'Translucent wall-light panels, matt from inside' },
  concrete: { color: '#A7ABA8', why: 'Sealed grey concrete floor, a colour for the floor texture' },
  aisleLine: { color: '#E8B710', why: 'Yellow floor paint for vehicle aisles and the crossing' },
  zoneLine: { color: '#F2F3F1', why: 'White floor paint around machine zones' },
};

// The finish of every part. One set: the operator's pick (anodized silver frame, black belt, blue grey motor).
export const finishes = () => FINISH;

// Grime: a part gets darker just above the floor, where dust and floor dirt collect. The model's legs are about
// 60 mm tall, so the band is the lowest 30 mm.
const GRIME_MM = 30;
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

export function makeMaterials(std) {
  // Parts with the same finish share one material, so they merge into one mesh and the frame stays cheap to light
  const M = {}, made = new Map();
  for (const [name, f] of Object.entries(FINISH)) {
    if (f.roughness == null) continue;   // a colour only, used in a drawn texture
    const key = [f.color, f.roughness, f.metalness, f.reflect ?? 0.35, f.grime ?? 0].join();
    if (!made.has(key)) {
      const m = std(f.color, f.roughness, f.metalness, f.reflect ?? 0.35);
      if (f.grime) addGrime(m, f.grime);
      made.set(key, m);
    }
    M[name] = made.get(key);
  }
  return M;
}
