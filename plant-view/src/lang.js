// The page's language. French (fr-CA) when <html lang> starts with "fr", English otherwise.
// L(english, french) picks the text to show. The side cards' own text is in floor-cards.json and floor-cards.fr.json.
export const FR = typeof document !== 'undefined' && document.documentElement.lang.startsWith('fr');
export const L = (en, fr) => (FR ? fr : en);
// Numbers as French writes them: 6,125 becomes 6 125 (no-break space) and 3.2 becomes 3,2
export const num = s => (FR ? String(s).replace(/(\d),(?=\d{3})/g, '$1 ').replace(/(\d)\.(?=\d)/g, '$1,') : String(s));

// Conveyor 1's recorded words (conveyor1.json), shown in French. An unknown line stays as recorded.
const WORDS = {
  'Running': 'En marche', 'Controller stopped': 'Automate arrêté', 'Waiting for Start': 'En attente de Marche',
  'The belt is moving.': 'Le convoyeur avance.', 'Outputs safe. Motor off, gate closed.': 'Sorties à l’état sûr. Moteur arrêté, volet fermé.',
};
export const said = s => (FR ? WORDS[s] ?? s.replace(/^Box (\d+) diverted\. Gate on target\.$/, 'Boîte $1 déviée. Volet ouvert au bon point.') : s);
