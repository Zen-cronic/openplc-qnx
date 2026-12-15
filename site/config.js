// Settings for the landing page. Nothing else in site/ needs editing to publish it.
import { L } from './js/lang.js';

export const SITE = {
  // The demo video. Leave it empty and the page has no video section at all.
  // Set it to the YouTube video id (the part after watch?v=) and the section appears under the first screen.
  DEMO_VIDEO_YOUTUBE_ID: '',

  // The state names, with the line under each. They appear on Conveyor 1's rung, under the first buttons and beside the line.
  STATES: {
    running: [L('Running', 'En marche'), L('The belt carries each box to the gate.', 'Le convoyeur amène chaque boîte au volet de tri.')],
    safe: [L('Outputs off', 'Sorties coupées'), L('Runtime terminated. Motor off and gate closed', 'Runtime arrêté de force. Moteur arrêté et volet fermé')],
    waiting: [L('Waiting for Start', 'En attente de Marche'), L('Runtime restarted. Belt held stopped until you press Start.', 'Runtime redémarré. Le convoyeur reste arrêté jusqu’à ce que vous appuyiez sur Marche.')],
  },
};
