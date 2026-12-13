import { connectBelt } from './belt.js';

const flat = document.querySelector('#draw');
// main.js draws the SVG in an idle task. A deep link can load this module sooner.
if (!flat.querySelector('svg')) {
  await new Promise(resolve => {
    const observer = new MutationObserver(() => {
      observer.disconnect();
      resolve();
    });
    observer.observe(flat, { childList: true });
  });
}

export function connect(stage) {
  return connectBelt(stage, flat, { label: flat.querySelector('svg').getAttribute('aria-label') });
}
