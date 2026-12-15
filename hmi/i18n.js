// The page's words in Canadian French (fr-CA). The code keeps its English strings, and tr() is called where a text
// reaches the screen, after every comparison. English in, English out: tr() changes nothing on an English page.
//
// French is on when <html lang> starts with "fr" (the site's /fr/floor/), or with ?lang=fr on a page that has a language
// switch ([data-lang-switch]). Classic script and module alike: app.js reads window.HMI_I18N, modules import this file first.
//   tr(text, where)   the French for a whole text. `where` picks the entry "text|where" for a word with two meanings.
//   An unknown text stays in English, so a new event line from the controller still shows.
// The page fonts have no U+202F and no oe ligature, so numbers take U+00A0 and the words avoid the ligature.
(function () {
  if (globalThis.HMI_I18N) return;

  const DICT = {
    // Shared words
    'Conveyor 1': 'Convoyeur 1', 'Controller': 'Automate', 'Start': 'Marche', 'Stop': 'Arrêt', 'Run': 'Marche', 'Gate': 'Volet', 'Motor': 'Moteur',
    'Arrival beam': "Cellule d'arrivée", 'Gate beam': 'Cellule du volet', 'Program': 'Programme', 'Language': 'Langue',
    'Simulated line': 'Ligne simulée', 'Simulated belt, real outputs': 'Convoyeur simulé, sorties réelles',
    'Gate on timer': 'Volet à temporisation', 'gate on timer': 'volet à temporisation', 'Gate on encoder': 'Volet au codeur', 'gate on encoder': 'volet au codeur',
    'Running': 'En marche', 'Stopped': 'Arrêté', 'Waiting for Start': 'En attente de Marche', 'Open': 'Ouvert', 'Closed': 'Fermé', 'Clear': 'Libre', 'Blocked': 'Bloquée',
    'On': 'En marche', 'Off': 'Arrêté', 'None': 'Aucun', 'Connecting': 'Connexion', 'Status': 'État', 'Next': 'Puis',
    'Outputs safe': "Sorties à l'état sûr", 'Outputs live': 'Sorties actives', 'The belt is stopped.': 'Le convoyeur est arrêté.',

    // Operator screen: the page
    'Conveyor 1 sort station': 'Convoyeur 1, poste de tri', 'Sort station': 'Poste de tri', 'OpenPLC runtime on QNX 8.0': 'Runtime OpenPLC sous QNX 8.0',
    'Controller uptime': 'Automate allumé depuis', 'Data': 'Données', 'Simulated': 'Simulées', 'Live': 'En direct', 'No update': 'Aucune mise à jour',
    'Conveyor': 'Convoyeur', 'Belt': 'Convoyeur', 'Speed': 'Vitesse', 'Encoder': 'Codeur', 'counts': 'impulsions', 'Gate sensor': 'Cellule du volet', 'Box present': 'Boîte présente',
    'Conveyor drawn to scale, with the arrival beam, the gate and each box': "Convoyeur dessiné à l'échelle, avec la cellule d'arrivée, le volet de tri et chaque boîte",
    'Belt runs left to right': 'Défile de gauche à droite', 'Belt end': 'Fin de ligne', 'Diverted boxes': 'Boîtes déviées', 'MOTOR OFF, GATE CLOSED': 'MOTEUR ARRÊTÉ, VOLET FERMÉ',
    'Gate timing': 'Ouverture du volet', 'The gate should open when the box reaches it at': "Le volet de tri doit s'ouvrir quand la boîte l'atteint, à",
    'No box has reached the gate yet': "Aucune boîte n'a encore atteint le volet", 'Where the gate opened, by box (mm along the belt)': "Point d'ouverture du volet, par boîte (mm le long du convoyeur)",
    'Where the gate opened for each recent box, compared with the gate': "Point d'ouverture du volet pour chaque boîte récente, par rapport au volet",
    'Last boxes at the gate': 'Dernières boîtes au volet', 'Box': 'Boîte', 'Gate opened at': 'Volet ouvert à', 'Offset from gate': 'Écart au volet', 'Result': 'Résultat', 'Window': 'Fenêtre',
    'No boxes yet': 'Aucune boîte pour le moment', 'No boxes at the gate yet': 'Aucune boîte au volet pour le moment', 'Gate opened': 'Volet ouvert',
    'Diverted': 'Déviée', 'Missed': 'Manquée', 'Passed': 'Passée', 'On belt': 'En route', 'diverted': 'déviée', 'missed': 'manquée', 'passed': 'passée', 'at the gate': 'au volet',
    'PLC': 'Automate (API)', 'Opens a set time after the box reaches the arrival beam': "S'ouvre après un délai fixe, compté depuis la cellule d'arrivée",
    'Opens when the encoder shows the box has reached the gate': "S'ouvre quand le codeur indique que la boîte a atteint le volet",
    'Switching': 'Changement', 'Starting': 'Démarrage', 'Running the ladder program': 'Exécute le programme ladder', 'Not running the program': "N'exécute pas le programme",
    'Loading the new program between scans': 'Charge le nouveau programme entre deux cycles', 'The runtime stopped responding': 'Le runtime ne répond plus', 'The supervisor is starting the runtime': 'Le superviseur démarre le runtime',
    'Scan timing': 'Temps de cycle', 'Scans every': 'Un cycle toutes les', 'Last scan took': 'Dernier cycle', 'Late scans': 'Cycles en retard', 'over 1.5× the period': 'plus de 1,5× la période',
    'Scans that started more than half a period late, since the runtime started': "Cycles commencés avec plus d'une demi-période de retard, depuis le démarrage du runtime",
    'Scan time over the last 30 seconds': 'Temps de cycle des 30 dernières secondes', 'Scan time': 'Temps de cycle',
    'No late scans in the last 10 s. A scan is late when it starts over 1.5× the period after the one before.': 'Aucun cycle en retard depuis 10 s. Un cycle est en retard quand il commence plus de 1,5× la période après le précédent.',
    'A scan started over 1.5× the period after the one before.': 'Un cycle a commencé plus de 1,5× la période après le précédent.',
    'The runtime is not running a program.': "Le runtime n'exécute aucun programme.", 'Not scanning': 'Aucun cycle', 'Late': 'En retard', 'On time': 'À temps',
    'Supervisor': 'Superviseur', 'Keeps the outputs safe and restarts the runtime': "Garde les sorties à l'état sûr et redémarre le runtime", 'Runtime restarts': 'Redémarrages du runtime',
    'Watching': 'Surveille', 'Outputs safe|state': 'État sûr', 'Restarting': 'Redémarrage', 'Restarted': 'Redémarré',
    'Event log': 'Journal des événements', 'Belt and last boxes': 'Convoyeur et dernières boîtes', 'Tally': 'Total',
    'Controller connected': 'Automate connecté', 'Controller not answering': "L'automate ne répond pas",

    // Operator screen: the alarm line. The "|short" texts are for the half-width layout.
    'No data': 'Aucune donnée', 'No update from the controller': "Aucune mise à jour de l'automate", 'Connecting to the controller': "Connexion à l'automate", 'No active alarms': 'Aucune alarme active',
    'Press Start': 'Appuyer sur Marche', 'The runtime is back. The belt stays stopped until an operator presses Start.': "Le runtime est de retour. Le convoyeur reste arrêté jusqu'à ce qu'un opérateur appuie sur Marche.",
    'Runtime back. Belt waits for Start.': 'Runtime revenu. Convoyeur en attente.',
    'The PLC runtime stopped. The plant turned the motor off and closed the gate at once.': "Le runtime de l'automate s'est arrêté. La ligne a aussitôt arrêté le moteur et fermé le volet.",
    'The PLC runtime stopped. The supervisor turned the motor off and closed the gate.': "Le runtime de l'automate s'est arrêté. Le superviseur a arrêté le moteur et fermé le volet.",
    'Controller software stopped. Motor off, gate closed.': "Logiciel de l'automate arrêté. Moteur arrêté, volet fermé.", 'Controller software stopped. Motor off, gate closed.|short': 'Logiciel arrêté. Moteur arrêté, volet fermé.',
    'Runtime stopped. Motor off, gate closed.': 'Runtime arrêté. Moteur arrêté, volet fermé.',
    'PLC fault': "Défaut de l'automate", 'The PLC runtime stopped responding.': "Le runtime de l'automate ne répond plus.", 'Runtime not responding': 'Le runtime ne répond plus',
    'The supervisor is starting the runtime again. Outputs stay safe until it runs.': "Le superviseur relance le runtime. Les sorties restent à l'état sûr jusqu'à ce qu'il tourne.", 'Restarting the runtime': 'Redémarrage du runtime',
    'Switching program': 'Changement de programme', 'Loading the new program. The outputs keep their last values, so the belt keeps moving.': "Chargement du nouveau programme. Les sorties gardent leurs dernières valeurs, donc le convoyeur continue d'avancer.",
    'Loading program. Belt keeps moving.': 'Chargement. Le convoyeur avance.', 'Loading the new program. The belt is stopped until it runs.': "Chargement du nouveau programme. Le convoyeur est arrêté jusqu'à ce qu'il tourne.", 'Loading program. Belt stopped.': 'Chargement. Convoyeur arrêté.',
    'PLC paused': 'Automate en pause', 'The PLC paused its program. The outputs keep their last values, so the belt keeps moving.': "L'automate a mis son programme en pause. Les sorties gardent leurs dernières valeurs, donc le convoyeur continue d'avancer.", 'PLC paused. Belt keeps moving.': 'Le convoyeur avance toujours.',
    'PLC stopped': 'Automate arrêté', 'The PLC stopped its program. The belt is stopped.': "L'automate a arrêté son programme. Le convoyeur est arrêté.", 'PLC stopped. Belt stopped.': 'Automate arrêté. Convoyeur arrêté.',
    'Program changed': 'Programme changé', 'Program changed. Belt kept moving.': 'Programme changé. Convoyeur resté en marche.', 'Program changed. Belt kept moving.|short': 'Convoyeur resté en marche.', 'Program changed. Belt stopped.': 'Programme changé. Convoyeur arrêté.',
    'Box missed': 'Boîte manquée', 'Start not taken. Press Start again.': 'Marche non reçue. Appuyer de nouveau.',
    'The controller did not take the Start request. Check the connection, then press Start again.': "L'automate n'a pas pris la demande de Marche. Vérifier la connexion, puis appuyer de nouveau sur Marche.",
    'The outputs kept their last values, so the belt kept moving.': "Les sorties ont gardé leurs dernières valeurs, donc le convoyeur a continué d'avancer.",

    // Event lines from the controller, as app.js words them
    'Supervisor restarting the runtime': 'Le superviseur redémarre le runtime', 'Runtime starting again. Belt stays stopped.': 'Le runtime redémarre. Le convoyeur reste arrêté.',
    'Runtime back. Belt stays stopped until an operator presses Start.': "Runtime revenu. Le convoyeur reste arrêté jusqu'à ce qu'un opérateur appuie sur Marche.",
    'Outputs stay safe until an operator presses Start.': "Les sorties restent à l'état sûr jusqu'à ce qu'un opérateur appuie sur Marche.",
    'Runtime terminated. Motor off, gate closed.': 'Arrêt forcé du runtime. Moteur arrêté, volet fermé.', 'Operator pressed Start. Belt running.': "L'opérateur a appuyé sur Marche. Convoyeur en marche.",
    'Controller software stopped. Outputs left as they were.': "Logiciel de l'automate arrêté. Sorties laissées telles quelles.",
    'Runtime started': 'Runtime démarré', 'Runtime running': 'Runtime en marche', 'Runtime closed its I/O link. Outputs safe': "Le runtime a fermé sa connexion d'E/S. Sorties à l'état sûr", 'Runtime stopped. Outputs safe': "Runtime arrêté. Sorties à l'état sûr",
    'Outputs released': 'Sorties libérées', 'Outputs released by Start': 'Sorties libérées par Marche', 'Outputs released. Line running.': 'Sorties libérées. Ligne en marche.', 'Start pressed': 'Appui sur Marche',
    'PLC running': 'Automate en marche', 'PLC loading a program': "L'automate charge un programme", 'PLC not responding': "L'automate ne répond pas",
    'Program change interrupted. Outputs safe.': "Changement de programme interrompu. Sorties à l'état sûr.", 'Program change took too long. Outputs safe.': "Changement de programme trop long. Sorties à l'état sûr.",
    'Gate beam blocked with no box tracked': 'Cellule du volet bloquée sans boîte suivie', 'Real gate beam broken (logged only)': 'Cellule réelle du volet coupée (notée seulement)', 'Gate fired with no box in reach': 'Volet ouvert sans boîte à portée',
    'Runtime keeps failing (6 starts in 10 s). Line left safe.': "Le runtime échoue sans cesse (6 démarrages en 10 s). Ligne laissée à l'état sûr.", 'Start ignored. No program is running. Press Start once it runs.': "Marche ignorée. Aucun programme ne tourne. Appuyer sur Marche une fois qu'il tourne.",

    // Floor: the page
    'Floor view': "Vue de l'usine", '3D view of a simulated factory floor with conveyor 1 and ten other machines': "Vue 3D d'une usine simulée avec le Convoyeur 1 et dix autres machines",
    'Click a machine.': 'Cliquer sur une machine.', 'Tap a machine.': 'Toucher une machine.',
    "Ten machines replay other people's PLC programs. The four stations at the front show the checks this project ran on QNX.": "Dix machines rejouent les programmes d'automate programmable industriel (API) d'autres personnes. Les quatre postes à l'avant montrent les vérifications faites par ce projet sous QNX.",
    'Press Esc to go back to the whole floor.': "Appuyer sur Échap pour revenir à toute l'usine.", 'Open Conveyor 1': 'Ouvrir le Convoyeur 1', 'Replay of recorded runs': "Relecture d'essais enregistrés", 'Camera': 'Caméra',
    'Whole floor': "Toute l'usine", 'Tour': 'Visite', 'All machines': 'Toutes les machines', 'Zoom in': 'Zoom avant', 'A recorded run of the controller': "Un essai enregistré de l'automate",
    'Tracking': 'Suivi', 'At gate': 'Au volet', '1.5 s': '1,5 s',
    "This browser can't draw the 3D view": 'Ce navigateur ne peut pas afficher la vue 3D', 'It needs WebGL, which is turned off or missing here. The operator screen shows conveyor 1 without it.': "Elle a besoin de WebGL, désactivé ou absent ici. L'écran opérateur montre le Convoyeur 1 sans WebGL.",
    'It needs WebGL, which is turned off or missing here. The rest of the page works without it.': 'Elle a besoin de WebGL, désactivé ou absent ici. Le reste de la page fonctionne sans WebGL.', 'Open the operator screen': "Ouvrir l'écran opérateur",
    'Nothing to show': 'Rien à afficher', 'Our sorting line': 'La ligne de tri de ce projet', 'Conveyor 1 now:': 'Convoyeur 1 en ce moment :',
    'Recorded one after another on the QNX virtual machine and played back in loops. Motion is animated.': "Enregistrés l'un après l'autre sur la machine virtuelle QNX et relus en boucle. Les mouvements sont animés.",
    'Conveyor 1 replays a separate recorded run of the controller.': "Le Convoyeur 1 rejoue un autre essai enregistré de l'automate.", 'The controller runs Conveyor 1 live.': "L'automate commande le Convoyeur 1 en direct.",

    // Floor: Conveyor 1's words (plant3d-words.js)
    'Controller stopped': 'Automate arrêté', 'Controller stopped. Outputs safe.': "Automate arrêté. Sorties à l'état sûr.", 'Controller back. Belt stays stopped.': 'Automate revenu. Le convoyeur reste arrêté.',
    'Belt stays stopped until Start.': "Le convoyeur reste arrêté jusqu'à Marche.", 'Press Start on the operator screen.': "Appuyer sur Marche à l'écran opérateur.", 'Start pressed. Belt running.': 'Appui sur Marche. Convoyeur en marche.',
    'The belt is moving.': 'Le convoyeur avance.', 'The belt keeps moving.': "Le convoyeur continue d'avancer.", 'Program changed.': 'Programme changé.', 'Loading a program': "Chargement d'un programme", 'Loading a program|state': 'Chargement', 'Program paused': 'Programme en pause',
    'Opens the gate 1.5 s after a box arrives': "Ouvre le volet 1,5 s après l'arrivée d'une boîte", 'Program runs. Motor and gate wait for Start.': 'Le programme tourne. Moteur et volet attendent Marche.', 'No program running': 'Aucun programme en cours',

    // Floor: the machines
    'Box packaging': 'Emballage de boîtes', 'Sorting conveyor': 'Convoyeur de tri', 'Roll-up door': 'Porte à enroulement', 'Crossing light': 'Feu de traverse', 'Tank': 'Réservoir', 'Inspection station': "Poste d'inspection",
    'Centrifuge': 'Centrifugeuse', 'Belt with start warning': 'Convoyeur avec avertisseur', 'Pump pair': 'Paire de pompes', 'Goods lift': 'Monte-charge',
    'Belt and pusher motion is animated. The program only switches them on and off.': 'Le mouvement des convoyeurs et du poussoir est animé. Le programme ne fait que les activer et les arrêter.',
    'Door travel is animated. The program switches the motor, and its recorded test sets the limit switches.': 'Le mouvement de la porte est animé. Le programme commande le moteur, et son test enregistré règle les fins de course.',
    'Coupling speed is animated. The program only switches each motor on and off.': "La vitesse des accouplements est animée. Le programme ne fait qu'activer et arrêter chaque moteur.",
    'Belt speed is animated. The program only switches the motor on and off.': "La vitesse du convoyeur est animée. Le programme ne fait qu'activer et arrêter le moteur.",
    'Belts': 'Convoyeurs', 'Belt 1': 'Bande 1', 'Belt 2': 'Bande 2', 'Filling': 'Remplissage', 'Pusher': 'Poussoir', 'Reject pusher': 'Poussoir de rejet', 'Extended': 'Sorti', 'Retracted': 'Rentré', 'Fault lamp': 'Voyant de défaut',
    'Motor 1': 'Moteur 1', 'Motor 2': 'Moteur 2', 'Belt motor': 'Moteur du convoyeur', 'Warning horn': 'Avertisseur sonore', 'Warning time': "Durée d'avertissement", 'Run permit': 'Autorisation de marche',
    'Opening': 'Ouverture', 'Closing': 'Fermeture', 'Lit lamp': 'Voyant allumé', 'Door open': 'Porte ouverte', 'Door shut': 'Porte fermée', 'Door ajar': 'Porte entrouverte',
    'Aisle light': "Feu de l'allée", 'Red': 'Rouge', 'Yellow': 'Jaune', 'Green': 'Vert', 'Dark': 'Éteint', 'Walk lamp': 'Voyant piétons', 'Pump': 'Pompe', 'Level, raw value': 'Niveau, valeur brute',
    'Pass lamp': 'Voyant conforme', 'Fail lamp': 'Voyant non conforme', 'Status lamp': "Voyant d'état", 'Setpoint (test)': 'Consigne (test)', 'Speed setpoint from the test': 'Consigne de vitesse du test',
    'Disabled': 'Hors service', 'Moving': 'En mouvement', 'Moving|panel': 'Mouvement', 'Fault': 'Défaut', 'Floor shown': 'Étage affiché', 'Calls lit': 'Appels allumés',
    // Words printed on the machines
    'Rejects': 'Rejets', 'Open|door lamp': 'Ouverte', 'Shut|door lamp': 'Fermée', 'Ajar|door lamp': 'À demi', 'Open|door button': 'Ouvrir', 'Close': 'Fermer', 'Pass': 'Conforme', 'Fail': 'Rejet', 'Call': 'Appel', 'Floor': 'Étage',
    'OpenPLC runtime': 'Runtime OpenPLC', 'Runtime starting': 'Démarrage du runtime', 'Runtime stopped': 'Runtime arrêté', 'No program': 'Aucun programme', 'Outputs held safe': "Sorties à l'état sûr",

    // Floor: the four stations (recordings/stations.json)
    'Operator screen over Modbus': 'Écran opérateur par Modbus', 'Reads Conveyor 1 over Modbus, a common factory network protocol': "Lit le Convoyeur 1 par Modbus, un protocole de réseau d'usine courant", 'Conveyor 1 over Modbus TCP': 'Convoyeur 1 par Modbus TCP',
    'Process permissions': 'Permissions des processus', 'The runtime runs as its own user, not root': "Le runtime s'exécute sous son propre utilisateur, pas root",
    'I/O server': "serveur d'E/S", 'supervisor': 'superviseur', 'OpenPLC runtime|role': 'runtime OpenPLC', 'operator screen': 'écran opérateur', 'Refused': 'Refusé',
    'registering a path': 'enregistrer un chemin', 'I/O privileges': "privilèges d'E/S", 'signalling procnto': 'signal à procnto',
    'Kernel trace of one termination': "Trace du noyau d'un arrêt forcé",
    'Runtime terminated': 'Arrêt forcé du runtime', 'Scan and watchdog threads gone': 'Fils de cycle et de surveillance finis', 'I/O server gets the close': "Serveur d'E/S avisé", 'Simulated belt stops': "Le convoyeur simulé s'arrête", 'Supervisor wakes': 'Le superviseur se réveille',
    'Stop test board': "Tableau du test d'arrêt", 'Ended Mon 14 Dec, 9:30 am EST': 'Terminé lun. 14 déc., 9 h 30 HNE', 'Terminations passed': 'Arrêts forcés réussis', 'Outputs safe in': 'État sûr en', 'Scans, one every 10 ms': 'Cycles, un toutes les 10 ms',

    // Floor: cards, overview and records
    'The machine stands still. Its lamps show the outputs.': 'La machine ne bouge pas. Ses voyants montrent les sorties.', 'On this floor': 'Dans cette usine',
    'Outputs recorded on QNX in a separate run from Conveyor 1.': "Sorties enregistrées sous QNX lors d'un essai distinct de celui du Convoyeur 1.",
    'All machines and stations': 'Toutes les machines et tous les postes', 'Open on GitHub': 'Ouvrir sur GitHub', 'Open the record on GitHub': 'Ouvrir le relevé sur GitHub', 'Open the termination demo': "Ouvrir la démo d'arrêt forcé",
    'Findings': 'Constats', 'Source: ': 'Source : ', '0 s': '0 s',
  };
  // A motor or a belt runs or stands still. Every other recorded output is on or off.
  for (const [label, off] of [['Belts', 'Arrêtés'], ['Belt 1', 'Arrêtée'], ['Belt 2', 'Arrêtée'], ['Pump', 'Arrêtée']]) DICT[`Off|${label}`] = off;
  for (const label of ['Filling', 'Fault lamp', 'Walk lamp', 'Pass lamp', 'Fail lamp', 'Status lamp', 'Warning horn', 'Run permit', 'Moving', 'Fault']) { DICT[`On|${label}`] = 'Activé'; DICT[`Off|${label}`] = 'Désactivé'; }

  // Numbers as French writes them: 12,799,006 becomes 12 799 006 and 0.6 becomes 0,6
  const num = s => String(s).replace(/(\d),(?=\d{3})/g, '$1 ').replace(/(\d)\.(?=\d)/g, '$1,');
  const many = (n, word) => `${num(n)} ${word}${+n > 1 ? 's' : ''}`;
  // "75 mm early" and its kind
  const off = s => fr(s);
  const opened = s => s === 'at the gate' ? "Le volet s'est ouvert au bon endroit." : `Le volet s'est ouvert ${off(s)}.`;

  // Texts with numbers or names in them. The first pattern that fits the whole text is used.
  const PATTERNS = [
    [/^([+-]?\d[\d,.]*) (mm|ms|s|µs|mm\/s)$/, (n, unit) => `${num(n)} ${unit}`],
    [/^\d+(?: and \d+)+$/, null],
    [/^(\d+) mm (early|late)$/, (n, w) => `${n} mm trop ${w === 'early' ? 'tôt' : 'tard'}`],
    [/^Conveyor 1: (.+)$/, w => `Convoyeur 1 : ${fr(w)}`],

    // Operator screen
    [/^Time \((.+)\)$/, z => `Heure (${z})`],
    [/^No update from the controller since (.+)\. Values shown are out of date\.$/, t => `Aucune mise à jour de l'automate depuis ${num(t)}. Les valeurs affichées sont périmées.`],
    [/^Now running (.+)\. The outputs kept their last values during the change, so the belt kept moving\.$/, p => `Programme actif : ${fr(p)}. Les sorties ont gardé leurs dernières valeurs pendant le changement, donc le convoyeur a continué d'avancer.`],
    [/^Now running (.+)\. The belt stopped during the change\.$/, p => `Programme actif : ${fr(p)}. Le convoyeur s'est arrêté pendant le changement.`],
    [/^Box (\d+) missed the gate\. The gate opened (.+)\.$/, (n, how) => `La boîte ${n} a manqué le volet. ${opened(how)}`],
    [/^Box (\d+) missed\. Gate opened (.+)\.$/, (n, how) => `Boîte ${n} manquée. Volet ouvert ${how === 'at the gate' ? 'au bon endroit' : off(how)}.`],
    [/^Box (\d+), (.+)$/, (n, p) => `Boîte ${n}, ${fr(p)}`],
    [/^Box (\d+) (diverted|missed|passed)$/, (n, r) => `Boîte ${n} ${fr(r)}`],
    [/^Running, (\d+) mm\/s$/, n => `En marche, ${n} mm/s`],
    [/^(\d+) total$/, n => `${n} au total`],
    [/^Gate opened at (\d+) mm, (\S+) mm from the gate$/, (at, d) => `Volet ouvert à ${at} mm, écart de ${d} mm`],
    [/^Gate opened at (\d+) mm, (.+)$/, (at, how) => `Volet ouvert à ${at} mm, ${off(how)}`],
    [/^The gate opened at (\d+) mm, before the box reached it at (\d+) mm\. The gate had closed again when the box arrived, so the box went past\.$/, (a, b) => `Le volet s'est ouvert à ${a} mm, avant que la boîte l'atteigne à ${b} mm. Il s'était refermé à l'arrivée de la boîte, qui a donc passé tout droit.`],
    [/^The gate opened at (\d+) mm, (\S+) mm from the gate and inside the divert window of (\d+) to (\d+) mm\. The box went into the chute\.$/, (a, d, lo, hi) => `Le volet s'est ouvert à ${a} mm, avec un écart de ${d} mm, dans la fenêtre de déviation de ${lo} à ${hi} mm. La boîte est tombée dans le bac.`],
    [/^The gate opened at (\d+) mm, (\S+) mm from the gate\. Box (\d+) is still on its way to the gate\.$/, (a, d, n) => `Le volet s'est ouvert à ${a} mm, avec un écart de ${d} mm. La boîte ${n} est encore en route vers le volet.`],
    [/^Switched to (.+) at (\S+)\.$/, (p, t) => `Passage au programme ${fr(p)} à ${num(t)}.`],
    [/^The belt stopped for (\S+) s and restarted with it\.$/, s => `Le convoyeur s'est arrêté ${num(s)} s et est reparti avec lui.`],
    [/^The scan paused (\S+) s\. The outputs kept their last values, so the belt kept moving\.$/, s => `Le cycle s'est interrompu ${num(s)} s. Les sorties ont gardé leurs dernières valeurs, donc le convoyeur a continué d'avancer.`],
    [/^Scan time, last (\d+) s$/, n => `Temps de cycle sur ${n} s`],
    [/^highest (\d+) µs$/, n => `maximum ${num(n)} µs`],
    [/^Last: (.+)$/, e => `Dernier : ${fr(e)}`],
    [/^(\d+) diverted, (\d+) missed, (\d+) passed$/, (d, m, p) => `${many(d, 'déviée')}, ${many(m, 'manquée')}, ${many(p, 'passée')}`],

    // Event lines
    [/^PLC running the (.+) program$/, p => `L'automate exécute le programme ${fr(p)}`],
    [/^PLC running program (.+)$/, p => `L'automate exécute le programme ${fr(p)}`],
    [/^Operator loading the (.+) program$/, p => `L'opérateur charge le programme ${fr(p)}`],
    [/^Program changed\. Scan paused (\d+) ms, outputs kept their last values, belt kept moving\.$/, n => `Programme changé. Cycle interrompu ${num(n)} ms, dernières valeurs des sorties gardées, convoyeur resté en marche.`],
    [/^Belt slowed to (\d+) mm\/s$/, n => `Convoyeur ralenti à ${n} mm/s`],
    [/^Box (\d+) (?:reached|at) the arrival beam$/, n => `La boîte ${n} a atteint la cellule d'arrivée`],
    [/^Box (\d+) started by the real arrival beam$/, n => `Boîte ${n} lancée par la cellule d'arrivée réelle`],
    [/^Box (\d+) placed on the belt$/, n => `Boîte ${n} placée sur le convoyeur`],
    [/^Box (\d+) passed the gate$/, n => `La boîte ${n} a passé le volet`],
    [/^Box (\d+) diverted\.$/, n => `Boîte ${n} déviée.`],
    [/^Box (\d+) diverted\. Gate on target(?: \((\S+) mm\))?\.$/, (n, d) => `Boîte ${n} déviée. Volet bien placé${d ? ` (${d} mm)` : ''}.`],
    [/^Gate opened with box (\d+) at (\d+) mm$/, (n, at) => `Volet ouvert avec la boîte ${n} à ${at} mm`],
    [/^Gate opened for box (\d+)$/, n => `Volet ouvert pour la boîte ${n}`],
    [/^Gate swing\. (\d+) ms from the command to the gate beam$/, n => `Course du volet. ${n} ms de la commande à la cellule du volet`],
    [/^Scan stalled (\d+) ms\. Runtime stopped\. Motor off, gate closed\.$/, n => `Cycle bloqué ${num(n)} ms. Runtime arrêté. Moteur arrêté, volet fermé.`],
    [/^Runtime (?:stopped|exited \(status (\d+)\))\. Motor off, gate closed\.$/, n => `Runtime ${n ? `terminé (code ${n})` : 'arrêté'}. Moteur arrêté, volet fermé.`],
    [/^Line up\. Gate at (\d+) mm, belt (\d+) mm\/s, (\S+) mm\/count$/, (g, v, c) => `Ligne prête. Volet à ${g} mm, convoyeur à ${v} mm/s, ${num(c)} mm par impulsion`],
    [/^Watching the runtime \(watchdog (\d+) ms, after a restart[.:] (.+)\)$/, (n, then) => `Surveillance du runtime (chien de garde ${n} ms, après un redémarrage : ${/wait for start/i.test(then) ? 'attendre Marche' : 'reprise automatique'})`],

    // Floor
    [/^There is no recording called (.+)\.$/, n => `Aucun enregistrement ne s'appelle ${n}.`],
    [/^Outputs safe\. Motor (on|off), gate (open|closed)\.$/, (m, g) => `Sorties à l'état sûr. Moteur ${m === 'on' ? 'en marche' : 'arrêté'}, volet ${g === 'open' ? 'ouvert' : 'fermé'}.`],
    [/^The gate opened (\d+) mm too (early|late)\.$/, (n, w) => `Le volet s'est ouvert ${n} mm trop ${w === 'early' ? 'tôt' : 'tard'}.`],
    [/^Opens the gate after (\d+) mm of belt travel$/, n => `Ouvre le volet après ${n} mm de parcours du convoyeur`],
    [/^(.+) stopped with the controller$/, p => `${fr(p)}, arrêté avec l'automate`],
    [/^The (ten|\d+) machines' programs are open source, from GitHub\. Each card names its author and licence\.$/, n => `Les programmes des ${n === 'ten' ? 'dix' : n} machines sont libres et viennent de GitHub. Chaque fiche nomme l'auteur et la licence.`],
    [/^(-?\d+), from a test value out of range$/, n => `${num(n)}, d'une valeur de test hors plage`],
    [/^Call floor (\d)$/, n => `Appel étage ${n}`],
    [/^priority (\d+)$/, n => `priorité ${n}`],
    [/^(\d+) reads in (\d+) s, (\d+) unanswered$/, (n, s, u) => `${num(n)} lectures en ${s} s, ${u} sans réponse`],
    [/^(\d+) of (\d+) privilege checks as expected$/, (a, b) => `${a} vérifications sur ${b} conformes`],
    [/^Final numbers after (\S+) hours$/, h => `Résultats finaux après ${num(h)} heures`],
    [/^(\d+) of (\d+)$/, (a, b) => `${a} sur ${b}`],
    [/^(\S+) to (\S+) (ms|s|µs)$/, (a, b, unit) => `${num(a)} à ${num(b)} ${unit}`],
    [/^"(.+)" by (.+), (.+) licence$/, (p, who, licence) => `"${p}" par ${who}, licence ${licence}`],
    [/^Plays in a loop of (\S+) s\.$/, s => `Lecture en boucle de ${num(s)} s.`],
    [/^Plays at (.+) real speed, in a loop of (\S+) s\.$/, (rate, s) => `Lecture ${{ half: 'à la moitié', 'a quarter of': 'au quart', 'a fifth of': 'au cinquième' }[rate] ?? `à ${num(rate.replace(' times', ''))} fois`} de la vitesse réelle, en boucle de ${num(s)} s.`],
    [/^(\S+) s recorded$/, s => `${num(s)} s d'enregistrement`],
    [/^Outputs over the (\S+) s recording: (.+)$/, (s, rows) => `Sorties sur l'enregistrement de ${num(s)} s : ${rows}`],
    [/^(.+) record$/, t => `Relevé : ${t}`],
    [/^Text file, (.+)$/, d => `Fichier texte, ${d.replace(/^Du /, '').replace(/^./, c => c.toLowerCase())}`],
    [/^\d[\d,]*(?:\.\d+)?$/, null],
  ];

  // No break between a number and its unit, or before a colon, and the apostrophe the site and the cards use
  const bind = s => s.replace(/'/g, '\u2019').replace(/(\d) (?=(?:mm|ms|µs|s|h|fois|HNE)(?![\wÀ-ÿ]))/g, '$1 ').replace(/ :/g, ' :');
  function fr(text, where) {
    const s = String(text), known = (where && DICT[`${s}|${where}`]) ?? (Object.hasOwn(DICT, s) ? DICT[s] : null);
    if (known != null) return bind(known);
    for (const [re, make] of PATTERNS) {
      const m = re.exec(s);
      if (m) return bind(make ? make(...m.slice(1)) : num(s).replace(/ and /g, ' et '));
    }
    return s;
  }

  const doc = globalThis.document, root = doc?.documentElement;
  const options = () => new URLSearchParams(`${location.search.slice(1)}&${location.hash.slice(1)}`);
  const asked = !!doc && options().get('lang') === 'fr' && !!doc.querySelector('[data-lang-switch]');
  const on = !!root && (/^fr/i.test(root.lang) || asked);
  if (on) root.lang = 'fr-CA';

  // The page's own words, in place: text, title and labels. A page already written in French has nothing to change.
  function translatePage() {
    const walk = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode, s = n.data.trim();
      if (s && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) { const t = fr(s); if (t !== s) n.data = n.data.replace(s, () => t); }
    }
    for (const name of ['aria-label', 'title']) for (const n of doc.querySelectorAll(`[${name}]`)) n.setAttribute(name, fr(n.getAttribute(name)));
  }
  // The language switch keeps the page's other options, in the query and in the hash
  function linkLanguages() {
    const without = s => { const p = new URLSearchParams(s); p.delete('lang'); return p; };
    for (const a of doc.querySelectorAll('[data-lang-switch] a')) {
      const url = new URL(a.getAttribute('href'), location.href);
      for (const [k, v] of without(location.search)) url.searchParams.append(k, v);
      url.hash = location.hash.includes('=') ? without(location.hash.slice(1)).toString() : location.hash;
      a.href = url;
      if ((a.lang === 'en') === !on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    }
  }

  globalThis.HMI_I18N = {
    on, french: fr,
    tr: (text, where) => (on ? fr(text, where) : text),
    num: text => (on ? num(text) : text),
    // An address on this site, keeping ?lang=fr where the query chose the language
    href: path => (asked ? `${path}${path.includes('?') ? '&' : '?'}lang=fr` : path),
    page() { if (on) translatePage(); linkLanguages(); },
  };
})();
