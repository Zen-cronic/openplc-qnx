import { L, num } from './lang.js';

// What each card says. Project and recorded items come from floor-cards.json (every number copied from an evidence
// file). The verdict is the data's own one-line verdict, with a fallback taken from the same rows. Scenery has no rows.
export const SCENERY_VERDICT = L('Scenery. It moves on a loop in your browser, and no PLC drives it.', 'Décor. Il bouge en boucle dans votre navigateur, sans automate pour le commander.');
const VERDICT = {
  line: L('Terminated 423 times in the 36-hour stop test, and the outputs went safe every time.', '423 arrêts forcés au test d’arrêts répétés sur 36 heures, et les sorties sont passées à l’état sûr chaque fois.'),
  controller: L('Runs the OpenPLC runtime on QNX 8.0 as its own user, not root.', 'Exécute le runtime OpenPLC sous QNX 8.0 avec son propre utilisateur, pas root.'),
  modbus: L('All 541 Modbus reads got an answer while the line ran.', 'Les 541 lectures Modbus ont toutes reçu une réponse pendant que la ligne tournait.'),
  access: L('All 13 privilege checks came out as expected.', 'Les 13 vérifications de privilèges sont conformes.'),
  trace: L('Outputs went safe 0.179 ms after the runtime was terminated, in this kernel trace.', 'Dans cette trace du noyau, les sorties sont à l’état sûr 0,179 ms après l’arrêt forcé du runtime.'),
  soak: L('423 of 423 terminations passed in 36 hours, with one open finding on late scans.', '423 arrêts forcés réussis sur 423 en 36 heures, avec un constat ouvert sur les cycles en retard.'),
};
// Hover line under the name: status in words
export function hoverLine(id, group) {
  if (id === 'line') return L('Replays a recorded QNX 8.0 run', 'Rejoue un essai enregistré sous QNX 8.0');
  if (group === 'project') return L('Record of this project', 'Relevé de ce projet');
  if (group === 'recorded') return L('Replays another person’s program', 'Rejoue le programme d’une autre personne');
  return L('Scenery, no PLC', 'Décor, sans automate');
}

// French names of the machines, the same as on the landing page's list
const NAMES = {
  junction: 'Jonction avec déviateur', packing: 'Encaisseuse et scelleuse', palletizer: 'Robot de palettisation', bottling: 'Ligne de remplissage et de bouchage',
  cabinets: 'Rangée d’armoires d’automates', desk: 'Pupitre de commande', racks: 'Rayonnage d’entrepôt', agv: 'Transporteur de palettes',
  packaging: 'Emballage de boîtes', inspection: 'Poste d’inspection', sorting: 'Convoyeur de tri', conveyor: 'Convoyeur avec avertisseur', startup: 'Paire de pompes',
  tank: 'Réservoir', centrifuge: 'Centrifugeuse', garage: 'Porte à enroulement', semaforo: 'Feu de traverse', elevator: 'Monte-charge',
};
const KINDS = {
  'Carton line': 'Ligne de cartons', 'Assembly line': 'Ligne d’assemblage', 'Robot cell behind a fence': 'Cellule robotisée derrière une clôture',
  'Control cabinets': 'Armoires de commande', 'Desk with three screens': 'Pupitre à trois écrans', 'Racks with stacked cases': 'Rayonnages avec caisses empilées',
  'Automated guided vehicle': 'Véhicule à guidage automatique',
};

export function buildItems(data, machines, programs) {
  const items = new Map();
  for (const m of machines) {
    if (m.group === 'scenery') {
      items.set(m.id, { id: m.id, group: 'scenery', name: L(m.name, NAMES[m.id]), kind: L(m.kind, KINDS[m.kind]), verdict: SCENERY_VERDICT, rows: [], records: [] });
      continue;
    }
    const src = data.items[m.id];
    if (!src) continue;
    if (m.group === 'recorded') {
      const doc = programs[m.id]?.doc, shared = data.machine_rows;
      const loop = doc ? doc.scans * doc.scan_ms / 1000 : 0;
      items.set(m.id, {
        id: m.id, group: 'recorded', name: src.name || L(m.name, NAMES[m.id]) || m.id, kind: src.kind,
        author: doc?.author, licence: doc?.licence,
        verdict: /^[\d, ]+ (values, 0 wrong|valeurs, 0 erreur)$/.test(src.check ?? '') ? `${L('Recorded on QNX 8.0:', 'Enregistré sous QNX 8.0 :')} ${src.check.split(' ')[0]} ${L('output values, every one as the program expects.', 'valeurs de sortie, toutes conformes à ce que le programme attend.')}` : shared.verdict,
        rows: [
          ...(doc ? [{ category: L('Program', 'Programme'), result: L(`“${doc.program}” by ${doc.author}, ${doc.licence} licence`, `“${doc.program}” de ${doc.author}, licence ${doc.licence}`) }] : []),
          { category: shared.check_category, result: src.check, status: shared.check_status, date: shared.check_date },
          ...(doc ? [{ category: L('On this floor', 'Dans cette usine'), result: `${L('Outputs recorded on QNX in a separate run from Conveyor 1. Plays in a loop of', 'Sorties enregistrées sous QNX dans un autre essai que celui du Convoyeur 1. Relecture en boucle de')} ${num(loop < 10 ? loop.toFixed(1) : Math.round(loop))}\u00a0s.` }] : []),
        ],
        records: shared.records, action: shared.action,
      });
      continue;
    }
    items.set(m.id, { id: m.id, group: 'project', ...src, verdict: src.verdict ?? VERDICT[m.id] ?? '' });
  }
  return items;
}
