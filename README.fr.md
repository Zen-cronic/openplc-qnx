[English version](README.md)

# Latcho, le runtime OpenPLC sous QNX 8.0

Un logiciel d'usine qui plante ne doit pas laisser un convoyeur en marche. Sous QNX 8.0, le runtime libre OpenPLC respecte son temps de cycle sous charge et, s'il plante, un gestionnaire de ressources QNX arrête le convoyeur.

**Site en ligne :** [latcho.vercel.app](https://latcho.vercel.app) (English) et [latcho.vercel.app/fr/](https://latcho.vercel.app/fr/) (Français).

Latcho est un portage d'OpenPLC Runtime v4.4.0 vers QNX 8.0. OpenPLC est un logiciel libre pour un automate programmable industriel (API), l'ordinateur qui commande une machine. Le runtime OpenPLC est le logiciel qui exécute le programme de l'automate. Latcho commande un convoyeur de tri, et un processus distinct a la maîtrise du moteur et du volet de tri.

![La page d'accueil : une usine simulée, la nuit, avec le Convoyeur 1 éclairé au centre et son étiquette qui indique Sorties coupées. Son runtime d'automate s'exécute sous QNX 8.0 : si on force son arrêt, le convoyeur s'arrête](docs/img/floor-hero.webp)

Latcho s'adresse aux intégrateurs en automatisation qui montent de petites lignes de tri et d'emballage, et aux laboratoires d'enseignement du langage à contacts (ladder), le langage graphique dans lequel la plupart des programmes d'automate sont écrits. Aujourd'hui, il fonctionne sur un convoyeur simulé dans une machine virtuelle QNX 8.0. La prochaine étape est un banc d'essai sur Raspberry Pi 5 avec un vrai servomoteur de volet ([docs/fr/raspberry-pi.md](docs/fr/raspberry-pi.md)). Les intégrateurs peuvent lire la [fiche technique d'une page](docs/fr/integrator-datasheet.md).

Un programme d'automate s'exécute en **cycle** répété (lire les capteurs, exécuter chaque règle, écrire les sorties), ici toutes les 10 ms. Chaque règle d'un programme ladder est un **échelon**. Toutes les mesures ci-dessous proviennent du convoyeur simulé dans une machine virtuelle QNX 8.0 :

- **S'arrête quand on force l'arrêt du runtime :** Quand on force l'arrêt du runtime, même avec `kill -9`, le noyau QNX ferme sa connexion et lineplant coupe le moteur et le volet après un délai médian de **0,151 ms**, sur **205** arrêts forcés ([F3](FACTS.fr.md#la-ligne), [F22](FACTS.fr.md#fonctions-qnx-utilisées)). Le convoyeur reste arrêté jusqu'à ce qu'une personne appuie sur Marche.
- **Pourquoi Latcho s'arrête à partir du gestionnaire de fermeture :** Quand le runtime se termine, QNX ferme sa connexion, et cette fermeture déclenche le gestionnaire de fermeture de lineplant. Ce gestionnaire de Latcho coupe les sorties après un délai médian de 0,151 ms suivant l'arrêt forcé. Quand ce gestionnaire est désactivé, le superviseur de Latcho doit d'abord s'apercevoir de l'arrêt, et le délai médian est de **0,68 ms**, sur 12 arrêts forcés dans la même machine virtuelle ([F3a](FACTS.fr.md#la-ligne)).
- **Des arrêts forcés pendant 36 heures d'affilée :** Un test d'arrêts répétés sur 36 heures a forcé l'arrêt du runtime toutes les 5 minutes, avec les deux processeurs de la machine virtuelle occupés. **423 arrêts forcés réussis sur 423** ([F30](FACTS.fr.md#temps-réel)).
- **S'arrête en cas de plantage :** Dans un test de plantage (abandon, erreur de segmentation et erreur de bus, 5 essais chacun), les sorties ont été coupées et maintenues à l'arrêt en **0,11 à 0,16 ms**, **15 fois sur 15** ([F32](FACTS.fr.md#la-ligne)).
- **Respecte son temps de cycle sous charge :** Avec tous les processeurs occupés pendant 10 minutes, **0 cycle sur 60 347** a démarré en retard ([F10](FACTS.fr.md#temps-réel)).
- **Remplace des échelons en marche :** Sur un convoyeur ralenti, l'échelon à temporisation ouvre le volet **74 à 75 mm** trop tôt et manque la boîte ([F1](FACTS.fr.md#la-ligne)). Un échelon au codeur (qui compte le déplacement de la bande plutôt que le temps), chargé dans le même processus en cours d'exécution, ouvre le volet à **2 mm** près et dévie la boîte ([F2, F5](FACTS.fr.md#la-ligne)).
- **Exécute les programmes d'autres personnes et Modbus :** **10 projets OpenPLC sur 10** publiés sur GitHub ont fonctionné sous QNX, et chaque sortie vérifiée était juste à chaque cycle ([F23](FACTS.fr.md#le-portage)). Le serveur Modbus TCP d'OpenPLC (un protocole réseau courant en usine) réussit **69 tests sur 73** du projet OpenPLC en amont sous QNX ([F27](FACTS.fr.md#le-portage)).
- **Fonctionne sans root :** Le runtime s'exécute sous l'utilisateur `plc`, et non root. Sous une politique de sécurité QNX appliquée, il se voit refuser la priorité FIFO 100, `setuid(0)` et les privilèges d'E/S ([F25, F29](FACTS.fr.md#fonctions-qnx-utilisées)).

**Vidéo de démonstration (2 min 55 s) :** [à voir sur YouTube](https://youtu.be/2iH5s6TG5Sg) ([version anglaise, 2 min 44 s](https://youtu.be/LxntxIsYqHk))

Pour vérifier ces affirmations, il suffit de lancer la démo en quatre étapes décrite sous [Essayer](#essayer) (installation complète dans [docs/fr/run.md](docs/fr/run.md)), ou de consulter les commandes de mesure et les journaux derrière chaque numéro F dans [FACTS.fr.md](FACTS.fr.md).

## Fonctionnement

![Le fonctionnement de Latcho sous QNX 8.0, dessiné comme un atelier la nuit. Trois armoires reposent sur le micronoyau QNX 8.0 : linesup, le superviseur, plc_main, le runtime OpenPLC, et lineplant, le gestionnaire de ressources sur /dev/plc qui a la maîtrise du moteur et du volet du convoyeur. L'OpenPLC Editor compile le programme ladder. À chaque cycle de 10 ms, plc_main échange les entrées et les sorties avec lineplant. Quand on force l'arrêt de plc_main, le noyau ferme sa connexion et lineplant coupe les sorties, après un délai médian de 0,15 ms sur la ligne simulée. linesup redémarre le runtime, et le convoyeur attend qu'une personne appuie sur Marche à l'écran opérateur](docs/architecture.png)

![La zone de programme de l'OpenPLC Editor. Un tableau donne le type et l'adresse des variables Arrival, GateBeam, Run, Encoder et Motor. Trois échelons ladder se trouvent dessous. À l'échelon 1, le contact Run commande la bobine Motor. À l'échelon 2, quand une boîte coupe la cellule d'arrivée, la position où le volet doit s'ouvrir pour elle, soit le compte du codeur plus 3000 (300 mm), est mise en file. L'échelon 3 avance d'une place la fin de la file](docs/img/openplc-editor.webp)

Le programme de tri, ouvert dans l'OpenPLC Editor. Un script écrit le projet ladder, et l'Editor en tire le code C++ compilé ensuite pour QNX.

Pour en savoir plus sur les processus, les programmes ladder et les termes employés : [docs/fr/how-it-works.md](docs/fr/how-it-works.md).

## L'idée QNX et l'usage de l'IA

Le runtime n'a pas la maîtrise des sorties. Le moteur et le volet appartiennent à lineplant, un gestionnaire de ressources QNX distinct, et le runtime les atteint par une connexion ouverte à `/dev/plc`. Quand le runtime se termine, quelle qu'en soit la raison, même `kill -9`, le noyau QNX ferme cette connexion. Cette fermeture est le signal d'arrêt : lineplant coupe lui-même les sorties, sans attendre qu'un autre processus s'en aperçoive ([F22](FACTS.fr.md#fonctions-qnx-utilisées)).

Un agent de programmation par IA, Claude Code, a construit et testé le portage : les fichiers de compilation et les correctifs, la ligne simulée, le superviseur et les scripts de mesure. Les échelons ladder n'ont pas été dessinés à la main dans la fenêtre de l'Editor. Un script, `editor-projects/ldgen.py`, les écrit dans le format de projet de l'OpenPLC Editor, et l'outil en ligne de commande de l'Editor les compile ([F16](FACTS.fr.md#le-portage)). Chaque affirmation a été vérifiée par un essai sur la cible QNX et consignée dans [FACTS.fr.md](FACTS.fr.md), avec la commande et le journal qui permettent de la reproduire ([comment le projet a été construit](docs/fr/how-it-works.md#comment-le-projet-a-été-construit)).

## Fonctions QNX utilisées

Au-delà de l'automobile, QNX dit viser la robotique et l'automatisation industrielle ([QNX, 2026-10-20](https://qnx.software/en/press-release/2026/blackberry-qnx-royalty-backlog-exceeds-1-2-billion)). Un automate d'usine doit respecter son temps de cycle quand le contrôleur est occupé, et s'arrêter de façon prévisible quand son propre logiciel tombe en panne. Tous les chiffres ci-dessous proviennent d'une ligne simulée dans une machine virtuelle QEMU. Chaque numéro F renvoie à une ligne de [FACTS.fr.md](FACTS.fr.md) qui indique comment la mesure a été prise et comment la refaire.

| Fonction QNX | Son rôle ici | Preuve |
|---|---|---|
| Gestionnaire de ressources | Garde la commande du moteur et du volet hors du runtime. lineplant se présente comme un fichier de périphérique à `/dev/plc` (un gestionnaire de ressources, soit un processus en espace utilisateur derrière un chemin de fichier), et `cat /dev/plc` affiche les entrées et les sorties de la ligne en mots clairs | `plant/lineplant.c:695-720`, [F17](FACTS.fr.md#fonctions-qnx-utilisées) |
| Le noyau ferme les fichiers d'un processus mort (`io_close_ocb`) | Coupe les sorties après un délai médian de 0,15 ms (de 0,096 à 4,09 ms sur 205 arrêts forcés), même après `kill -9`. Quand le runtime meurt, le noyau QNX appelle la fonction de rappel de fermeture de lineplant (`io_close_ocb`), et lineplant coupe lui-même le moteur et le volet | `plant/lineplant.c:427-455`, [F3](FACTS.fr.md#la-ligne), [F22](FACTS.fr.md#fonctions-qnx-utilisées) |
| Passage de messages (`devctl()`) | Garde le runtime hors de la mémoire de la ligne. Le runtime échange les entrées et les sorties par deux messages de commande de périphérique `devctl()` par cycle et ne projette jamais en mémoire la mémoire partagée de la ligne | `qnx/plugins/conveyor_plugin.c:159-215`, [F21](FACTS.fr.md#fonctions-qnx-utilisées) |
| Priorités SCHED_FIFO et héritage de priorité | Avec tous les processeurs occupés pendant 10 minutes, 0 cycle sur 60 347 a démarré en retard. Des priorités temps réel fixes (`SCHED_FIFO`, où les numéros élevés préemptent les plus bas) placent le cycle d'OpenPLC à 48, son répartiteur d'E/S à 98 et son chien de garde à 99. L'héritage de priorité fait répondre lineplant à la priorité 98 de l'expéditeur | `supervisor/linesup.c:246-260`, [F9](FACTS.fr.md#temps-réel), [F10](FACTS.fr.md#temps-réel), [F28](FACTS.fr.md#fonctions-qnx-utilisées) |
| Impulsions de temporisateur QNX (timer pulses) | Cadencent la ligne simulée et le chien de garde à intervalles réguliers, sans interrogation en boucle. De courtes notifications non bloquantes du noyau (pulses) font avancer la ligne toutes les 1 ms à la priorité FIFO 60 et exécutent le chien de garde du superviseur toutes les 5 ms à la priorité FIFO 50 | `plant/lineplant.c:372-383`, `supervisor/linesup.c:73-83`, [F18, F19](FACTS.fr.md#fonctions-qnx-utilisées) |
| Capacités de processus (abilities) et secpol | Retirent root au runtime et limitent chaque processus à ce dont il a besoin. Les capacités propres à chaque processus permettent à l'utilisateur `plc` de fonctionner sans root. Sous une politique de sécurité appliquée (`secpol`, qui donne à chaque processus un type restreint), `plc_main_t` se voit refuser la priorité FIFO 100, `setuid(0)` (root) et les privilèges d'E/S | `include/runas.h:42-63`, `qnx/secpol/line.policy`, [F25, F29](FACTS.fr.md#fonctions-qnx-utilisées) |
| io-sock | Transmet l'état de la ligne en direct par Modbus TCP et réussit 69 tests Modbus sur 73 du projet en amont. Le serveur Modbus intégré d'OpenPLC s'exécute dans le runtime, sur `io-sock`, la pile réseau de QNX | `qnx/modbus.sh`, [F27](FACTS.fr.md#le-portage) |
| Trace des événements du noyau (`tracelogger`) | Prouve que lineplant reçoit la fermeture avant le réveil du superviseur. Sur deux arrêts forcés enregistrés par `tracelogger` (l'enregistreur d'événements du noyau QNX), lineplant reçoit la fermeture de 165 à 175 µs après `SignalKill()` (l'appel qui force l'arrêt), et le superviseur se réveille après 2,0 à 2,3 ms | `qnx/trace/capture.sh`, [F28](FACTS.fr.md#fonctions-qnx-utilisées) |

Les appels système qui limitent les permissions :

| Appel | Son rôle ici | Où |
|---|---|---|
| Types secpol | Confinent chaque processus à son propre type de politique de sécurité (`plc_main_t`, `lineplant_t`, `linesup_t`, `hmi_server_t`), appliqué sur une deuxième image QEMU | `qnx/secpol/line.policy`, [essai](docs/evidence/secpol-2026-12-12.txt), [F29](FACTS.fr.md#fonctions-qnx-utilisées) |
| `secpol_resmgr_attach()` | Sur l'image avec politique, laisse la politique fixer le propriétaire, le groupe et le mode de `/dev/plc` quand lineplant enregistre ce chemin. La politique décide aussi quels types peuvent l'ouvrir, et le type du superviseur est refusé | `include/secpol_attach.h:51`, `plant/lineplant.c:719`, [essai](docs/evidence/secpol-resmgr-2026-12-14.txt), [F31](FACTS.fr.md#fonctions-qnx-utilisées) |
| `secpol_posix_spawnattr_settypeid()` | Verrouille le runtime dans son type de politique au lancement : linesup attribue `plc_main_t` avant le démarrage du processus créé | `include/runas.h:70-79` |
| `posix_spawnattr_setcred()` | Abandonne root au lancement : règle l'identité d'utilisateur du runtime créé à `plc` | `include/runas.h:62`, [F25](FACTS.fr.md#fonctions-qnx-utilisées) |
| `procmgr_ability()` | Accorde au runtime non root les priorités 1 à 99 et le verrouillage de la mémoire (qui garde la mémoire du processus en mémoire vive), tandis qu'un processus de test qui demande les privilèges d'E/S est refusé | `include/runas.h:47`, `qnx/tools/privcheck.c:101`, [F26](FACTS.fr.md#fonctions-qnx-utilisées) |
| `resmgr_attach()` | Réserve `/dev/plc` à root et au groupe `plc` (lecture et écriture) quand lineplant enregistre le chemin du périphérique, sur l'image standard | `plant/lineplant.c:720` |

Latcho exécute aussi les programmes d'autres personnes : 10 projets OpenPLC sur 10 publiés sur GitHub ont fonctionné sous QNX, et chaque sortie vérifiée était juste à chaque cycle ([F23](FACTS.fr.md#le-portage)). Le tableau complet, avec l'étendue de chaque mesure, est dans [docs/fr/how-it-works.md](docs/fr/how-it-works.md#fonctions-qnx-utilisées-en-entier).

## Les tests d'OpenPLC sous QNX

- **Tests du projet OpenPLC (host tests) : 25 réussis sur 25** sur la cible QNX, compilés comme le font les scripts du projet en amont, après deux petits correctifs dont ces tests ont révélé le besoin ([F12](FACTS.fr.md#le-portage)).
- **Tests Modbus : 69 réussis sur 73.** Les 4 échecs sont les 2 mêmes tests dans deux copies de la suite de tests du plugiciel, et ils échouent de la même façon sur la branche de développement d'OpenPLC ([demande de tirage 227](https://github.com/Autonomy-Logic/openplc-runtime/pull/227), [F27, F27a](FACTS.fr.md#le-portage)).
- **Non exécutés :** les tests Unity/CMock exigent Ceedling, qui n'est ni dans l'arborescence du projet en amont ni sur la machine de compilation. Les autres suites Python ne s'appliquent pas, parce que le portage laisse de côté la pile Web d'OpenPLC. Les vérifications des scripts de compilation de l'hôte et la compilation avec sanitizers n'ont pas été exécutées non plus ([F12](FACTS.fr.md#le-portage), [journal](docs/evidence/upstream-tests.txt)).

## Ce que l'on voit

![Le Convoyeur 1 dans l'usine en 3D, qui rejoue un essai enregistré sous QNX 8.0 : l'arrêt du runtime est forcé, la ligne indique Contrôleur arrêté et Sorties coupées, puis elle attend qu'on appuie sur Marche et le convoyeur repart](docs/floor-stop.gif)

Le film sous-titré de 39 s de l'usine en 3D, avec les autres machines et le contrôleur : [docs/floor-captioned.mp4](docs/floor-captioned.mp4).

### Arrêter la ligne et chronométrer l'arrêt

![Le Convoyeur 1 en 3D, arrêté. Un panneau rouge indique Sorties coupées : moteur arrêté et volet fermé 0,151 ms après l'arrêt forcé, l'un des 205 essais mesurés](docs/img/line-stopped.webp)

Un appui sur Forcer l'arrêt du runtime coupe le moteur et le volet. Chaque appui affiche l'un des 205 temps mesurés. La page rejoue dans le navigateur des enregistrements de la machine virtuelle QNX.

### L'écran opérateur

![L'écran opérateur de la ligne, en direct de la cible QNX. L'échelon au codeur vient de dévier la boîte 5 au bon endroit, après que l'échelon à temporisation a manqué la boîte 4 de 75 mm](docs/img/hmi-live.webp)

Quand le convoyeur ralentit, l'échelon à temporisation ouvre le volet 74 à 75 mm trop tôt et manque la boîte ([F1](FACTS.fr.md#la-ligne)). L'échelon au codeur, chargé dans le même processus en cours d'exécution, ouvre le volet à 2 mm près et dévie la boîte dans le bac ([F2, F5](FACTS.fr.md#la-ligne)).

### Chaque arrêt forcé, chronométré

![205 arrêts forcés mesurés, empilés sur une règle de 10 ms. Médiane de 0,151 ms, le plus lent à 4,09 ms, tous à l'intérieur d'un cycle de 10 ms](docs/img/termination-times.webp)

Chaque arrêt forcé enregistré compte. Les plus lents se sont produits quand le portable qui héberge la machine virtuelle était occupé ([Mesure du temps sous QEMU](FACTS.fr.md#mesure-du-temps-sous-qemu)).

`qnx/demo-sim.sh` exécute et vérifie la démo en quatre étapes ([étape par étape](docs/fr/how-it-works.md#la-démo-étape-par-étape)) :

1. L'échelon à temporisation manque une boîte quand le convoyeur ralentit.
2. Une commande charge l'échelon au codeur dans le même processus, et la boîte suivante est déviée.
3. L'arrêt du runtime est forcé, donc lineplant coupe les sorties et arrête le convoyeur.
4. Le superviseur redémarre le runtime, et le convoyeur attend qu'une personne appuie sur Marche.

## Essayer

Il faut un ordinateur Linux x86_64 avec KVM (la virtualisation de Linux) et une licence QNX Everywhere gratuite. L'installation prend environ une heure. Les étapes complètes, y compris l'image QEMU, sont dans [docs/fr/run.md](docs/fr/run.md).

```bash
source ~/qnx800/qnxsdp-env.sh
scripts/fetch-upstream.sh     # OpenPLC at the pinned commit, with patches/
make -C qnx                   # x86_64 and aarch64le
KEEP=1 qnx/demo-sim.sh        # the four steps, ends with ALL BEATS PASS
```

L'écran opérateur se trouve ensuite à `http://<target-ip>:8080/`. Pour le banc d'essai sur Raspberry Pi 5, voir [docs/fr/raspberry-pi.md](docs/fr/raspberry-pi.md).

## Limites connues

Voici les principales limites à connaître d'emblée. Tous les temps mesurés dans ce README proviennent d'une ligne simulée, sur le montage d'essai.

- **Le convoyeur est simulé**, dans une machine virtuelle QNX 8.0 sur un portable.
- **La version pour le banc d'essai Raspberry Pi 5 n'a pas encore fonctionné sur un Pi.** Elle n'a fonctionné que sur la machine virtuelle.
- **Le serveur Web et la page de téléversement d'OpenPLC ne sont pas portés.** Les programmes sont compilés sur l'hôte et chargés avec `qnx/load-program.sh`.
- **Les temps mesurés varient avec la charge du portable** ([Mesure du temps sous QEMU](FACTS.fr.md#mesure-du-temps-sous-qemu)).
- **"Sûr" désigne un maintien à l'arrêt logiciel, pas une fonction de sécurité certifiée.** Sur une vraie machine, l'arrêt d'urgence reste matériel.

<details>
<summary>Toutes les limites connues</summary>

- Sur le banc d'essai Pi 5, le voyant du moteur, le servomoteur du volet et deux cellules photoélectriques sont réels. La bande, le codeur et les boîtes restent simulés. Le module d'E/S du banc n'a fonctionné qu'avec un substitut du `rpi_gpio` de QNX (`qnx/tools/fake_rpi_gpio.c`), et les suppositions sur `rpi_gpio` sont marquées `[unverified]` dans `plant/pi_io.c`.
- Sur le banc, "volet fermé" signifie que l'impulsion de fermeture a été envoyée. Le servomoteur ne renvoie pas sa position.
- La médiane de 0,15 ms est le temps écoulé jusqu'à ce que lineplant active un indicateur qui garde le moteur et le volet coupés. Le convoyeur simulé s'arrête au prochain pas de 1 ms. Aucune homologation ne couvre ce mécanisme ([ce que "sûr" veut dire ici](FACTS.fr.md#définition-de-létat-sûr)).
- Avec le portable au repos : de 0,099 à 0,155 ms sur 15 arrêts forcés. Avec tous les cœurs du portable occupés et la machine virtuelle inactive : jusqu'à 3,61 ms. Chaque arrêt forcé enregistré est compris dans l'étendue, et les chiffres du Pi remplaceront ceux-ci ([Mesure du temps sous QEMU](FACTS.fr.md#mesure-du-temps-sous-qemu)).
- lineplant et le superviseur s'exécutent encore sous root, pour s'attacher à `/dev/plc` et pour démarrer le runtime sous un autre utilisateur. Le runtime et le serveur de l'écran s'exécutent sous leurs propres utilisateurs ([F25, F26](FACTS.fr.md#fonctions-qnx-utilisées)).
- La fermeture d'un runtime mort est traitée à la priorité de l'expéditeur mourant, 10, et non à la priorité FIFO 49 du fil `/dev/plc` de lineplant. Les tests de charge s'exécutaient à 9, et une charge au-dessus de 10 n'a pas été testée ([F28](FACTS.fr.md#fonctions-qnx-utilisées)).
- `QNX_IO_DEVCTL=0` (retour à la mémoire partagée) et `QNX_SAFE_ON_CLOSE=0` (le superviseur met alors les sorties à l'état sûr par ses propres moyens, après un délai médian de 0,68 ms, [F3a](FACTS.fr.md#la-ligne)) désactivent les nouveaux chemins. `qnx/demo-sim.sh` réussit dans les deux cas.
- Jusqu'au 2026-12-09, l'échelon au codeur suivait une boîte à la fois. Maintenant, chaque boîte à 45 mm ou plus derrière la précédente est déviée. L'échelon à temporisation, dans sa forme actuelle, ne suit encore qu'une boîte à la fois ([F24](FACTS.fr.md#la-ligne)).
- Un changement de programme suspend le cycle pendant environ 0,6 s. Les sorties gardent leur état et le convoyeur continue d'avancer, donc une boîte qui atteint la cellule d'arrivée à ce moment est manquée. Le changement s'exécute à la priorité 10 et n'a pas été testé contre une charge à 10 ou plus ([F6](FACTS.fr.md#la-ligne), [F11](FACTS.fr.md#temps-réel)).
- Un essai de la démo, dans une série antérieure sur le chemin de fermeture, a échoué à une vérification : le convoyeur était maintenu à l'arrêt, mais l'état du superviseur affichait `RESTARTING`. Les deux causes ont été corrigées et la série a réussi 7 fois sur 7 ([essais qui ont échoué](FACTS.fr.md#essais-qui-ont-échoué)).
- Sans son serveur Web, le runtime inscrit chaque seconde au journal un message sans conséquence, `Log socket connection failed`. Les plugiciels Python d'OpenPLC fonctionnent. Modbus a été testé en lecture, pas en écriture. Il n'y a pas d'EtherCAT.
- Tous les temps présentés ici sont ceux de ce projet, sur le montage d'essai. Aucun n'est une comparaison avec un autre système d'exploitation.

</details>

## Contributions en amont

Envoyés en amont : 3 demandes de tirage (pull requests) à OpenPLC ([288](https://github.com/Autonomy-Logic/openplc-runtime/pull/288), [290](https://github.com/Autonomy-Logic/openplc-runtime/pull/290), [293](https://github.com/Autonomy-Logic/openplc-runtime/pull/293)), 2 tickets à OpenPLC ([286](https://github.com/Autonomy-Logic/openplc-runtime/issues/286), [287](https://github.com/Autonomy-Logic/openplc-runtime/issues/287)) et 1 demande de tirage pour une recette de compilation de QNX ports ([build-files 357](https://github.com/qnx-ports/build-files/pull/357)). Deux des demandes de tirage, 290 et 293, répondent aux tickets 286 et 287, où le projet OpenPLC a invité à proposer des correctifs. Tous sont ouverts en date du 15 déc. 2026. Les cinq correctifs que ce portage applique à OpenPLC sont tous dans ces demandes de tirage ([UPSTREAM.md](UPSTREAM.md), [F14](FACTS.fr.md#le-portage)).

## Licence

GPL-3.0-only, comme OpenPLC Runtime. Les en-têtes du runtime STruC++ utilisés par les modules de programme portent leur exception de runtime. La vue 3D utilise three.js 0.187.0, inclus sans modification dans `hmi/vendor/three/` sous sa licence MIT. L'atelier 3D du site inclut aussi React et les bibliothèques react-three, présentés avec leurs licences MIT dans [site/plant/THIRD-PARTY-LICENSES.txt](site/plant/THIRD-PARTY-LICENSES.txt).
