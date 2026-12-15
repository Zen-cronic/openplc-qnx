#!/bin/bash
# Copies the floor view (hmi/shopfloor.html and what it loads) into site/floor/, so the landing page can show it and
# the site folder still deploys on its own. Run it after changing any floor file in hmi/, then commit both.
# It also writes the French page, site/fr/floor/index.html: the same page with its words from hmi/i18n.js, loading the
# scripts, styles and recordings of site/floor/.
# The copy shares the site's three.js and fonts: the import map and the font paths point one folder up.
set -euo pipefail
cd "$(dirname "$0")/.."
out=site/floor
rm -rf "$out"; mkdir -p "$out/recordings/third-party" site/vendor/three/addons/{environments,geometries,utils}
for f in shopfloor.js shopfloor-cards.js shopfloor-cards.css shopfloor-kit.js shopfloor-machines.js shopfloor-replay.js shopfloor-scene.js shopfloor.css \
         plant3d-feed.js plant3d-words.js plant3d-light.js plant3d-line.js plant3d-machine.js plant3d-palette.js config.js i18n.js; do
  cp "hmi/$f" "$out/$f"
done
cp hmi/recordings/{floor-tour,stations,floor-cards,floor-cards.fr}.json "$out/recordings/"
cp hmi/recordings/third-party/*.json "$out/recordings/third-party/"
for a in environments/RoomEnvironment.js geometries/RoundedBoxGeometry.js utils/BufferGeometryUtils.js; do
  cp "hmi/vendor/three/addons/$a" "site/vendor/three/addons/$a"
done
sed 's#url("fonts/#url("../fonts/#' hmi/plant3d.css > "$out/plant3d.css"
# The page: no mock feed (the floor always replays a recording here), and three.js from the site's own copy
sed -e 's#"./vendor/three/three.module.js"#"../vendor/three/three.module.js"#' \
    -e 's#"three/addons/": "./vendor/three/addons/"#"three/addons/": "../vendor/three/addons/"#' \
    -e '/<script src="mock.js"><\/script>/d' \
    -e 's#<a class="button" href="./">Open the operator screen</a>##' \
    -e 's#The operator screen shows conveyor 1 without it.#The rest of the page works without it.#' \
    -e 's#<link rel="icon" href="data:,">#<link rel="icon" href="../favicon.svg" type="image/svg+xml"><link rel="icon" href="../favicon-32.png" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="../apple-touch-icon.png">#' \
    -e 's#<a href="shopfloor.html" lang="en"#<a href="./" lang="en"#' \
    -e 's#<a href="shopfloor.html?lang=fr"#<a href="../fr/floor/"#' \
    -e 's#^<title>.*#&\n<link rel="alternate" hreflang="en" href="https://latcho.vercel.app/floor/">\n<link rel="alternate" hreflang="fr-CA" href="https://latcho.vercel.app/fr/floor/">\n<link rel="alternate" hreflang="x-default" href="https://latcho.vercel.app/floor/">#' \
    hmi/shopfloor.html > "$out/index.html"
grep -q '../vendor/three/three.module.js' "$out/index.html" || { echo "import map not rewritten" >&2; exit 1; }
grep -q 'mock.js' "$out/index.html" && { echo "mock.js still loaded" >&2; exit 1; }
# The French page: every text, title and label of the English one, translated with the dictionary the scripts use
mkdir -p site/fr/floor
node - <<'JS'
const { readFileSync, writeFileSync } = require('node:fs');
require(process.cwd() + '/hmi/i18n.js');
const fr = text => globalThis.HMI_I18N.french(text.replaceAll('&amp;', '&')).replaceAll('&', '&amp;');
const [head, body] = readFileSync('site/floor/index.html', 'utf8').split('<body>');
const words = html => html
  .replace(/>([^<>]*[^<>\s][^<>]*)</g, (all, text) => `>${text.replace(text.trim(), () => fr(text.trim()))}<`)
  .replace(/ aria-label="([^"]*)"/g, (all, text) => ` aria-label="${fr(text)}"`);
const page = head.replace('<html lang="en"', '<html lang="fr-CA"')
    .replace(/<title>(.*)<\/title>/, (all, text) => `<title>${fr(text)}</title>`)
    .replace(/(href|src)="(plant3d|shopfloor)/g, '$1="../../floor/$2')
    .replace(/"\.\.\/(favicon|apple-touch-icon|vendor)/g, '"../../$1')
  + '<body>' + words(body)
    .replace('href="./" lang="en" hreflang="en" aria-current="true"', 'href="../../floor/" lang="en" hreflang="en"')
    .replace('href="../fr/floor/" lang="fr-CA" hreflang="fr-CA"', 'href="./" lang="fr-CA" hreflang="fr-CA" aria-current="true"')
    .replace(/src="(config|shopfloor)\.js"/g, 'src="../../floor/$1.js"');
writeFileSync('site/fr/floor/index.html', page);
JS
grep -q '"../../vendor/three/three.module.js"' site/fr/floor/index.html || { echo "French page: import map not rewritten" >&2; exit 1; }
node scripts/site-stations.mjs
echo "copied the floor view to $out"
