// The page's language: French (fr-CA) on site/fr/, English otherwise. L(english, french) picks the text to show.
// The pages' own text is in index.html and, for French, scripts/site-fr.mjs.
export const FR = document.documentElement.lang.startsWith('fr');
export const L = (en, fr) => (FR ? fr : en);
// A measured number with its decimals, with a decimal comma in French
export const fixed = (v, digits) => (FR ? v.toFixed(digits).replace('.', ',') : v.toFixed(digits));
