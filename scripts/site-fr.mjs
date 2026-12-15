// Write the French landing page, site/fr/index.html, from site/index.html.
//   node scripts/site-fr.mjs
// Each pair below is [English, French]. Every English text must still be on the page, so a changed English line stops the
// script until its French is updated too. Words the scripts show are in site/js/lang.js's L(english, french) calls, and the
// four stations are written into both pages by scripts/site-stations.mjs, which this runs at the end.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// French typography: a curved apostrophe, and a no-break space in numbers, before units, and before a colon
export const typo = s => s.replace(/(\p{L})'(?=\p{L})/gu, '$1’')
  .replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/(\d) (?=(?:ms|s|µs|h|min|mm)(?![\p{L}]))/gu, '$1\u00a0').replace(/(\d\u00a0h) (?=\d)/g, '$1\u00a0')
  .replace(/ :/g, '\u00a0:').replace(/(QNX|Convoyeur) (?=\d)/g, '$1\u00a0');

const REPO = 'https://github.com/Zen-cronic/openplc-qnx';
// Addresses: the page sits one folder down
const PATHS = [
  ['<html lang="en"', '<html lang="fr-CA"'],
  ['href="favicon', 'href="../favicon'], ['href="apple-touch-icon.png"', 'href="../apple-touch-icon.png"'],
  ['href="fonts/', 'href="../fonts/'], ['href="styles.css"', 'href="../styles.css"'], ['href="css/', 'href="../css/'], ['href="palette-b2.css"', 'href="../palette-b2.css"'],
  ['href="img/', 'href="../img/'], ['src="img/', 'src="../img/'], ['srcset="img/', 'srcset="../img/'], ['w, img/', 'w, ../img/'], ['src="js/', 'src="../js/'],
  ['"./vendor/', '"../vendor/'],
  ['content="https://latcho.vercel.app/img/preview.png"', 'content="https://latcho.vercel.app/img/fr/preview.png"'],
  // The hreflang links and the preview image are full addresses, the same on both pages
  ['property="og:url" content="https://latcho.vercel.app/"', 'property="og:url" content="https://latcho.vercel.app/fr/"'],
  ['<a href="./" lang="en" hreflang="en" aria-current="page">', '<a href="../" lang="en" hreflang="en">'], ['<a href="fr/" lang="fr-CA" hreflang="fr-CA">', '<a href="./" lang="fr-CA" hreflang="fr-CA" aria-current="page">'],
  [`${REPO}#try-it`, `${REPO}/blob/main/README.fr.md#essayer`], [`${REPO}/blob/main/FACTS.md`, `${REPO}/blob/main/FACTS.fr.md`],
];
const TEXT = [
  // Head
  ['<title>Latcho, the OpenPLC runtime on QNX 8.0</title>', '<title>Latcho, le runtime OpenPLC sous QNX 8.0</title>'],
  ['property="og:title" content="Latcho, the OpenPLC runtime on QNX 8.0"', 'property="og:title" content="Latcho, le runtime OpenPLC sous QNX 8.0"'],
  ['Crashed factory software shouldn\'t keep a belt running. Latcho is a port of the open-source OpenPLC runtime to QNX 8.0 on a simulated conveyor. Terminate the runtime, and a QNX resource manager turns the motor and gate off within one 10 ms scan.',
    'Un logiciel d\'usine qui plante ne doit pas laisser un convoyeur en marche. Sous QNX 8.0, le runtime libre OpenPLC respecte son temps de cycle sous charge et, s\'il plante, un gestionnaire de ressources QNX arrête le convoyeur.'],
  ['desc: \'the OpenPLC runtime on QNX 8.0\'', 'desc: \'le runtime OpenPLC sous QNX 8.0\''],
  // Header
  ['>Skip to the page<', '>Aller au contenu<'], ['aria-label="Sections"', 'aria-label="Sections de la page"'], ['aria-label="Language"', 'aria-label="Langue"'],
  ['>The line</a>', '>La ligne</a>'], ['>Program</a>', '>Programme</a>'], ['>How it stops</a>', '>L\'arrêt</a>'], ['>Timing</a>', '>Temps mesurés</a>'], ['>Under load</a>', '>Sous charge</a>'],
  ['>Source code</a>', '>Code source</a>'],
  // First screen
  ['<span>Terminate the</span> <span>PLC runtime.</span> <span>The belt stops.</span>', '<span>Forcez l\'arrêt</span> <span>du runtime.</span> <span>Le convoyeur</span> <span>s\'arrête.</span>'],
  ['Latcho is a port of OpenPLC, the open-source runtime for a PLC (the computer that runs a machine), to QNX&nbsp;8.0. Terminate Conveyor&nbsp;1’s runtime and a separate QNX process turns its motor and gate off within one 10&nbsp;ms scan. Replayed from a simulated line on a QNX&nbsp;8.0 virtual machine.',
    'Latcho porte vers QNX 8.0 le runtime libre OpenPLC, le logiciel qui exécute le programme d\'un automate (l\'ordinateur qui commande une machine). Forcez l\'arrêt du runtime du Convoyeur 1, et un processus QNX distinct coupe le moteur et le volet en moins d\'un cycle de 10 ms. Essai enregistré sur une ligne simulée, dans une machine virtuelle QNX 8.0.'],
  ['Latcho is a port of OpenPLC, the open-source runtime for a PLC (the computer that runs a machine), to QNX&nbsp;8.0. Terminate Conveyor&nbsp;1’s runtime and a separate QNX process turns its motor and gate off, then holds the belt until Start. Replayed from a simulated line on a QNX&nbsp;8.0 virtual machine.',
    'Latcho porte vers QNX 8.0 le runtime libre OpenPLC, le logiciel qui exécute le programme d\'un automate (l\'ordinateur qui commande une machine). Forcez l\'arrêt du runtime du Convoyeur 1, et un processus QNX distinct coupe le moteur et le volet jusqu\'à ce qu\'on appuie sur Marche. Essai enregistré sur une ligne simulée, dans une machine virtuelle QNX 8.0.'],
  ['>Terminate the runtime</button>', '>Forcer l\'arrêt du runtime</button>'], ['>Start</button>', '>Marche</button>'],
  ['>Replay a termination</a>', '>Revoir un arrêt forcé</a>'],
  ['>Running</b>', '>En marche</b>'], ['>Running</p>', '>En marche</p>'], ['>Running</span>', '>En marche</span>'],
  ['>The belt carries each box to the gate.<', '>Le convoyeur amène chaque boîte au volet de tri.<'],
  ['A 3D factory floor, drawn in the browser. Conveyor 1, in the middle, has stopped with its outputs off, and its controller cabinet stands behind it. In front are four stations: Modbus reads, permissions, kernel trace and stop test. Other conveyor lines, cabinets and storage racks fill the rest of the hall.',
    'Une usine en 3D, dessinée dans le navigateur. Au milieu, le Convoyeur 1 est arrêté, ses sorties coupées, et l\'armoire de son automate se trouve derrière lui. Devant, quatre postes : lectures Modbus, permissions, trace du noyau et test d\'arrêt. D\'autres convoyeurs, des armoires et des rayonnages occupent le reste du bâtiment.'],
  ['>Play the 3D floor<', '>Animer l\'usine en 3D<'],
  ['This browser can’t draw the 3D floor, so this is a still picture of it.', 'Ce navigateur ne peut pas dessiner l\'usine en 3D. En voici une image fixe.'],
  ['aria-label="Conveyor 1 on the floor"', 'aria-label="Le Convoyeur 1 dans l\'usine"'],
  ['Conveyor&nbsp;1<small>This project’s own program</small>', 'Convoyeur 1<small>Le programme de ce projet</small>'],
  // Stations and machines
  ['>The four stations at the front<', '>Les quatre postes à l\'avant<'],
  ['>The other ten machines, and who wrote their programs<', '>Les dix autres machines et les auteurs de leurs programmes<'],
  ['aria-label="Eleven machines and the people who wrote their programs"', 'aria-label="Onze machines et les auteurs de leurs programmes"'],
  ['Box packaging<small>nishitojha, MIT licence', 'Emballage de boîtes<small>nishitojha, licence MIT'], ['Sorting conveyor<small>Dhruv Patel, MIT licence', 'Convoyeur de tri<small>Dhruv Patel, licence MIT'],
  ['Roll-up door<small>Jeanne McClure, MIT licence', 'Porte à enroulement<small>Jeanne McClure, licence MIT'], ['Crossing light<small>JW Control, MIT licence', 'Feu de traverse<small>JW Control, licence MIT'],
  ['Tank<small>MH.Lu, MIT licence', 'Réservoir<small>MH.Lu, licence MIT'], ['Inspection station<small>Victor Emma-Wele, MIT licence', 'Poste d\'inspection<small>Victor Emma-Wele, licence MIT'],
  ['Centrifuge<small>Chu Trung Anh, Apache-2.0 licence', 'Centrifugeuse<small>Chu Trung Anh, licence Apache-2.0'], ['Belt with start warning<small>Gattex11, MIT licence', 'Convoyeur avec avertisseur<small>Gattex11, licence MIT'],
  ['Pump pair<small>Basil Saad Alqahtani, MIT licence', 'Paire de pompes<small>Basil Saad Alqahtani, licence MIT'], ['Goods lift<small>lfoliveira08, MIT licence', 'Monte-charge<small>lfoliveira08, licence MIT'],
  ...Object.entries({ Motor: 'Moteur', Gate: 'Volet', Belt: 'Convoyeur', Belts: 'Convoyeurs', Pusher: 'Poussoir', Filling: 'Remplissage', Lamp: 'Voyant', Reject: 'Rejet', 'Fault lamp': 'Voyant de défaut',
    Up: 'Montée', Down: 'Descente', 'Open lamp': 'Voyant ouvert', 'Shut lamp': 'Voyant fermé', Red: 'Rouge', Yellow: 'Jaune', Green: 'Vert', Walk: 'Piétons', Pump: 'Pompe', 'Pass lamp': 'Voyant conforme', 'Fail lamp': 'Voyant non conforme',
    'Status lamp': 'Voyant d\'état', Horn: 'Avertisseur', 'Run lamp': 'Voyant de marche', 'Pump 1': 'Pompe 1', 'Pump 2': 'Pompe 2', 'Call 1': 'Appel 1', 'Call 2': 'Appel 2', 'Call 3': 'Appel 3' }).map(([e, f]) => [`<i></i>${e}</span>`, `<i></i>${f}</span>`]),
  ['>Level <b>', '>Niveau <b>'], ['>Floor <b>', '>Étage <b>'],
  ['Open-source programs from GitHub by the people named, replayed in a loop from recordings on a QNX&nbsp;8.0 virtual machine. A filled circle is an output that is on.',
    'Programmes libres publiés sur GitHub par les personnes nommées, rejoués en boucle à partir d\'enregistrements faits sur une machine virtuelle QNX 8.0. Un cercle plein indique une sortie activée.'],
  // The line
  ['When the runtime dies, the belt stops and waits for Start', 'Sans runtime, le convoyeur s\'arrête et attend qu\'on appuie sur Marche'],
  ['A dead runtime can’t turn a motor off. When you terminate it, the QNX kernel closes its connection so the resource manager shuts the motor and gate off inside 10&nbsp;ms. Both stay off until a person presses Start, in case someone is clearing a jam.',
    'Un runtime arrêté ne peut plus couper un moteur. Quand on force son arrêt, le noyau QNX ferme sa connexion, et le gestionnaire de ressources coupe le moteur et le volet en moins de 10 ms. Les deux restent coupés jusqu\'à ce qu\'une personne appuie sur Marche, au cas où quelqu\'un dégagerait un bourrage.'],
  ['One scan takes 10&nbsp;ms. Terminate the runtime to time the stop.', 'Un cycle dure 10 ms. Forcez l\'arrêt du runtime pour chronométrer l\'arrêt.'],
  ['Each press shows one of the 205 measured times.', 'Chaque arrêt forcé montre un des 205 temps mesurés.'],
  ['The moving line and the charts need JavaScript. The words and the measured figures are all here without it.', 'La ligne animée et les graphiques ont besoin de JavaScript. Le texte et les chiffres mesurés sont tous ici sans lui.'],
  // Program
  ['Swap OpenPLC rungs live to sort boxes on a slowed belt', 'Changez le programme à chaud pour trier des boîtes sur un convoyeur ralenti'],
  ['The OpenPLC Editor compiles ladder logic (a drawing language of rules called rungs) to run on QNX&nbsp;8.0, scanning every 10&nbsp;ms. A timer rung misses boxes when the belt slows, while a belt-distance rung swaps into the same running process and catches them. Switch to Timer and slow the belt below to see the miss.',
    'L\'OpenPLC Editor compile un programme en langage à contacts (ladder), un dessin fait de règles appelées échelons, pour l\'exécuter sous QNX 8.0 à chaque cycle de 10 ms. L\'échelon à temporisation manque des boîtes quand le convoyeur ralentit. L\'échelon par distance prend sa place dans le même processus, sans l\'arrêter, et les attrape. Choisissez Temporisation et ralentissez le convoyeur ci-dessous pour voir une boîte manquée.'],
  ['>Open the gate by<', '>Ouvrir le volet selon<'], ['>Belt distance<', '>Distance parcourue<'], ['>Timer<', '>Temporisation<'], ['>Slow the belt halfway<', '>Ralentir le convoyeur à mi-parcours<'],
  ['>Move the box along the belt<', '>Déplacer la boîte sur le convoyeur<'],
  ['In recorded runs on the slowed belt, the timer rung opened 74 to 75&nbsp;mm early and missed the box. The belt-distance rung opened within 2&nbsp;mm and diverted all 10 boxes across 5 runs. Swapping programs pauses the scan for about 0.6&nbsp;s while the outputs hold and the belt keeps moving.',
    'Dans les essais enregistrés sur le convoyeur ralenti, l\'échelon à temporisation a ouvert le volet 74 à 75 mm trop tôt et a manqué la boîte. L\'échelon par distance l\'a ouvert à 2 mm près et a dévié les 10 boîtes en 5 essais. Le changement de programme suspend le cycle pendant environ 0,6 s. Les sorties gardent leur état et le convoyeur continue d\'avancer.'],
  ['>The program’s rungs<', '>Les échelons du programme<'], ['Blue means on. Worked out by this page, not recorded.', 'Le bleu indique ce qui est activé. Calculé par cette page, pas enregistré.'],
  // How it stops
  ['A separate QNX resource manager shuts the outputs off', 'Un gestionnaire de ressources QNX distinct coupe les sorties'],
  ['Latcho splits the runtime, supervisor and output controller into separate QNX processes, and puts the motor and gate behind a resource manager (a user-space process at <code>/dev/plc</code>). Because the runtime never maps the line’s memory, it can reach the outputs through that file alone. When the runtime terminates, the QNX kernel closes its connection and the resource manager shuts the motor and gate off.',
    'Latcho sépare le runtime, le superviseur et la commande des sorties en processus QNX distincts. Le moteur et le volet sont derrière un gestionnaire de ressources, un processus en espace utilisateur accessible par <code>/dev/plc</code>. Le runtime n\'accède jamais à la mémoire de la ligne : il doit passer par ce fichier pour atteindre les sorties. Quand le runtime s\'arrête, le noyau QNX ferme sa connexion et le gestionnaire de ressources coupe le moteur et le volet.'],
  ['>Supervisor<', '>Superviseur<'], ['>Watching the runtime<', '>Surveille le runtime<'], ['>PLC runtime<', '>Runtime de l\'automate<'], ['>Running the ladder program<', '>Exécute le programme ladder<'],
  ['<em>Inputs</em>', '<em>Entrées</em>'], ['<em>Outputs</em>', '<em>Sorties</em>'], ['>Connection closed<', '>Connexion fermée<'], ['>Resource manager<', '>Gestionnaire de ressources<'], ['>Controls the motor and gate<', '>Commande le moteur et le volet<'],
  ['>Simulated conveyor<', '>Convoyeur simulé<'], ['<dt>Motor</dt>', '<dt>Moteur</dt>'], ['<dt>Gate</dt>', '<dt>Volet</dt>'], ['data-say="motor">On<', 'data-say="motor">En marche<'], ['data-say="gate">Closed<', 'data-say="gate">Fermé<'],
  ['Every 10&nbsp;ms scan, the runtime exchanges inputs and outputs with the resource manager.', 'À chaque cycle de 10 ms, le runtime échange les entrées et les sorties avec le gestionnaire de ressources.'],
  ['The runtime is terminated, with no chance to clean up.', 'Le runtime est arrêté de force, sans pouvoir rien remettre en ordre.'],
  ['0.151&nbsp;ms, median', '0,151 ms, médiane'], ['The QNX kernel closes its connection, and the resource manager turns the motor and gate off.', 'Le noyau QNX ferme sa connexion, et le gestionnaire de ressources coupe le moteur et le volet.'],
  ['About 1.7&nbsp;s', 'Environ 1,7 s'], ['The supervisor restarts the runtime, while the outputs stay latched off.', 'Le superviseur redémarre le runtime, et les sorties restent maintenues à l\'arrêt.'],
  ['When you’re ready', 'Quand tout est prêt'], ['A person presses Start, and the belt runs again.', 'Une personne appuie sur Marche, et le convoyeur repart.'],
  ['This stop is a software latch. It isn’t a safety function and nothing here is certified. On a real machine the emergency stop stays in hardware.',
    'Le logiciel assure ce maintien à l\'arrêt. Ce n\'est pas une fonction de sécurité, et rien ici n\'est certifié. Sur une vraie machine, l\'arrêt d\'urgence reste matériel.'],
  // Timing
  ['All 205 terminations latched the outputs off inside one scan', 'À chacun des 205 arrêts forcés, les sorties ont été coupées et maintenues à l\'arrêt en moins d\'un cycle'],
  ['Each block is one recorded termination, placed by how long it took to latch the motor off and the gate closed. Every recorded run is shown here, including the slow outliers when the host laptop was busy.',
    'Chaque bloc est un arrêt forcé enregistré, placé selon le temps qu\'il a fallu pour couper le moteur et fermer le volet. Tous les essais enregistrés sont ici, y compris les plus lents, quand le portable hôte était occupé.'],
  ['<dt>Median</dt><dd>0.151', '<dt>Médiane</dt><dd>0,151'], ['<dt>Slowest</dt><dd>4.09', '<dt>Le plus lent</dt><dd>4,09'], ['<dt>One scan</dt>', '<dt>Un cycle</dt>'],
  ['aria-label="Time shown"', 'aria-label="Durée affichée"'], ['>The whole 10 ms scan<', '>Le cycle complet de 10 ms<'], ['>The first 0.5 ms<', '>De 0 à 0,5 ms<'],
  ['Chart of 205 terminations by time to outputs off. 150 took 0.2 ms or less, 201 took under 0.5 ms, and four took between 2.1 and 4.1 ms. One scan is 10 ms.',
    'Graphique de 205 arrêts forcés selon le temps jusqu\'aux sorties coupées. 150 ont pris 0,2 ms ou moins, 201 moins de 0,5 ms, et quatre entre 2,1 et 4,1 ms. Un cycle dure 10 ms.'],
  ['Measured on a simulated conveyor in a QNX&nbsp;8.0 virtual machine (QEMU) on the host laptop, where host load shifts the slowest runs. Timing runs from terminating the runtime until the resource manager latches the motor off and the gate closed. The simulated belt stops on the next 1&nbsp;ms tick.',
    'Mesuré sur un convoyeur simulé dans une machine virtuelle QNX 8.0 (QEMU) sur le portable hôte, dont la charge influence les essais les plus lents. Le temps va de l\'arrêt forcé du runtime jusqu\'au moment où le gestionnaire de ressources coupe le moteur et ferme le volet. Le convoyeur simulé s\'arrête au pas suivant de 1 ms.'],
  // Load
  ['No late scans in 10&nbsp;minutes with every CPU busy', 'Aucun cycle en retard en 10&nbsp;minutes, avec tous les processeurs occupés'],
  ['Both CPUs of the virtual machine were kept busy with work at priority 9, below OpenPLC’s scan at priority 48. Each mark below is one scan from that run. Any scan starting more than 15&nbsp;ms after the one before would show in red.',
    'Les deux processeurs de la machine virtuelle étaient occupés par du travail de priorité 9, inférieure à celle du cycle d\'OpenPLC (48). Chaque trait ci-dessous est un cycle de cet essai. Un cycle commencé plus de 15 ms après le précédent serait en rouge.'],
  ['<dt>Scans</dt><dd>60,347', '<dt>Cycles</dt><dd>60 347'], ['<dt>Late</dt>', '<dt>En retard</dt>'], ['<dt>Between scan starts</dt><dd>9.66 to 10.38', '<dt>Entre deux débuts de cycle</dt><dd>9,66 à 10,38'],
  ['60,347 marks, one for each scan in the 10 minute run. None is marked late.', '60 347 traits, un pour chaque cycle de l\'essai de 10 minutes. Aucun n\'est marqué en retard.'],
  // Contributions
  ['Four pull requests and two issues are open upstream', 'Quatre demandes de tirage et deux tickets sont ouverts dans les projets d\'origine'],
  ['Every patch needed to build and run OpenPLC on QNX is open upstream for review, along with a QNX ports build recipe. OpenPLC maintainers replied to both issues and invited pull requests.',
    'Chaque correctif requis pour compiler et exécuter OpenPLC sous QNX est ouvert à la révision dans le projet OpenPLC, avec une recette de compilation pour QNX ports. Les responsables d\'OpenPLC ont répondu aux deux tickets et ont invité à envoyer des demandes de tirage (pull requests).'],
  ['>No.</th>', '>N<sup>o</sup></th>'], ['>Change</th>', '>Changement</th>'], ['>Project</th>', '>Projet</th>'], ['>Status</th>', '>État</th>'],
  ['Use a thread priority that QNX accepts', 'Utiliser une priorité de fil d\'exécution que QNX accepte'], ['Fixes thread creation on QNX so the thread that starts and stops programs can launch.', 'Corrige la création de fils d\'exécution sous QNX pour que celui qui démarre et arrête les programmes puisse se lancer.'],
  ['Build and start the core and HMI plugin on QNX', 'Compiler et démarrer le noyau d\'OpenPLC et son plugiciel IHM sous QNX'], ['Guards a Linux-specific call, makes the run folder configurable, and fixes two bugs caught by OpenPLC’s host tests.', 'Isole un appel propre à Linux, rend le dossier d\'exécution configurable et corrige deux bogues trouvés par les tests d\'OpenPLC.'],
  ['Correct the native plugin guide and example', 'Corriger le guide et l\'exemple des plugiciels natifs'], ['Fixes the wrong return type on the plugin start function in both the guide and the sample code.', 'Corrige le mauvais type de retour de la fonction de démarrage du plugiciel, dans le guide et dans l\'exemple de code.'],
  ['Add a build recipe for the OpenPLC runtime', 'Ajouter une recette de compilation pour le runtime OpenPLC'], ['So others can build the OpenPLC runtime core for QNX&nbsp;8.0.', 'Pour que d\'autres puissent compiler le noyau du runtime OpenPLC pour QNX 8.0.'],
  ['Native plugin docs and example', 'Documentation et exemple des plugiciels natifs'], ['Reports the wrong return type in the plugin guide and example. Pull request 290 proposes the fix.', 'Signale le mauvais type de retour dans le guide et l\'exemple des plugiciels. La demande de tirage 290 propose le correctif.'],
  ['A fixed folder path and a Linux-only system call', 'Un chemin de dossier fixe et un appel système propre à Linux'], ['Reports a hard-coded run folder on a read-only path and a Linux-only call QNX doesn’t provide. Pull request 293 proposes the fix.', 'Signale un dossier d\'exécution fixé dans le code, sur un chemin en lecture seule, et un appel Linux que QNX n\'offre pas. La demande de tirage 293 propose le correctif.'],
  ['<td>OpenPLC runtime<span>Pull request', '<td>Runtime OpenPLC<span>Demande de tirage'], ['<td>OpenPLC runtime<span>Issue', '<td>Runtime OpenPLC<span>Ticket'], ['QNX ports, build files<span>Pull request', 'QNX ports, fichiers de compilation<span>Demande de tirage'], ['>Open</b>', '>Ouvert</b>'],
  ['25 of OpenPLC’s 25 host tests pass on QNX&nbsp;8.0</b>, with five small patches to the runtime.', 'Les 25 tests du projet OpenPLC réussissent tous sous QNX 8.0</b>, avec cinq petits correctifs au runtime.'],
  // Try it
  ['Run the demo and check every measurement', 'Lancez la démo et vérifiez chaque mesure'],
  ['Latcho is built for controls integrators who put together small sorting lines, and for teaching labs for ladder logic. You can run the virtual machine demo on a Linux computer with a free QNX licence in about an hour, and inspect every measurement log in the repository. A Raspberry Pi bench build is included in the code, though it has not run on a Pi yet.',
    'Latcho s\'adresse aux intégrateurs en automatisation qui montent de petites lignes de tri et aux laboratoires qui enseignent le langage à contacts. La démo en machine virtuelle se lance en une heure environ, sur un ordinateur Linux avec une licence QNX gratuite. Chaque journal de mesure se trouve dans le dépôt. Le code comprend aussi une version pour banc d\'essai Raspberry Pi, qui n\'a pas encore tourné sur un Pi.'],
  ['>Read the setup steps<', '>Lire les étapes d\'installation<'], ['>See how it was measured<', '>Voir comment c\'est mesuré<'],
  // Footer
  ['Latcho is an open-source port of the OpenPLC runtime to QNX&nbsp;8.0, tested on a simulated sorting conveyor.', 'Latcho est un portage libre du runtime OpenPLC vers QNX 8.0, testé sur un convoyeur de tri simulé.'],
  ['>Pause all motion<', '>Mettre les animations en pause<'], ['>This page<', '>Cette page<'], ['>The floor</a>', '>L\'usine</a>'], ['>Project<', '>Projet<'], ['>Setup steps<', '>Étapes d\'installation<'], ['>Measurements<', '>Mesures<'], ['>Licence, GPL-3.0<', '>Licence GPL-3.0<'],
  ['>Contributed to<', '>Contributions à<'], ['>OpenPLC runtime</a>', '>Runtime OpenPLC</a>'], ['>QNX ports, build files</a>', '>QNX ports, fichiers de compilation</a>'], ['<h3>Language</h3>', '<h3>Langue</h3>'],
  ['QNX is a trademark or registered trademark of BlackBerry Limited. This is an independent project. It is not affiliated with or endorsed by BlackBerry, QNX or the OpenPLC project.',
    'QNX est une marque de commerce ou une marque déposée de BlackBerry Limited. Ce projet est indépendant. Il n\'est ni affilié à BlackBerry, à QNX ou au projet OpenPLC, ni approuvé par eux.'],
];

let page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8')
  .replace(/(<!-- stations:start -->)[^]*(<!-- stations:end -->)/, '$1\n        $2');
const gone = [];
// Longest first, so a short label never changes part of a longer sentence
for (const [en, fr] of [...PATHS, ...TEXT.map(([e, f]) => [e, typo(f)]).sort((a, b) => b[0].length - a[0].length)]) {
  if (!page.includes(en)) gone.push(en); else page = page.replaceAll(en, () => fr);
}
// The still pictures with words in them have French copies in img/fr/
page = page.replace(/\.\.\/img\/((?:floor-plant|3d\/(?:line|bench|stops))-)/g, '../img/fr/$1');
if (gone.length) throw new Error(`Not on the English page any more:\n${gone.join('\n')}`);
page = page.replace('<head>\n', '<head>\n<!-- Written by scripts/site-fr.mjs from site/index.html. Change the French there. -->\n');
mkdirSync(new URL('../site/fr/', import.meta.url), { recursive: true });
writeFileSync(new URL('../site/fr/index.html', import.meta.url), page);
await import('./site-stations.mjs');
