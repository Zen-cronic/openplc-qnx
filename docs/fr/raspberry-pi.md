[English version](../raspberry-pi.md)

# Latcho sur le Raspberry Pi 5

Cette page porte sur le banc d'essai Raspberry Pi 5 de Latcho (retour au [README](../../README.fr.md)). On y trouve ce qui est réel et ce qui est simulé sur le Pi, le tableau de câblage complet, la mise en service pas à pas et la façon de mesurer le temps de coupure des broches avec un analyseur logique.

La prochaine étape matérielle est un **banc d'essai** : la même version de Latcho, exécutée sur un Raspberry Pi 5 sous QNX 8.0 avec `plant = bench` dans `config/line.conf`. Le convoyeur reste simulé sur le Pi, mais les broches GPIO (entrées et sorties à usage général) sont réelles : le Pi pilote un voyant du moteur (une DEL qui remplace le moteur du convoyeur) et un servomoteur MG90S pour le volet de tri, et il lit deux cellules photoélectriques infrarouges (IR), dont on coupe le faisceau avec la main. Rien d'autre ne change : le runtime OpenPLC (le logiciel qui exécute le programme de l'automate programmable industriel, ou API, l'ordinateur qui commande une machine), son plugiciel, le superviseur et l'écran opérateur communiquent toujours avec `/dev/plc`. Ce module matériel n'est inclus que dans la version `aarch64le` (ARM, l'architecture du Pi 5); la version `x86_64` refuse `plant = bench` au démarrage. **Rien de tout cela n'a encore tourné sur un Pi**.

| | Réel ou simulé | Comment lineplant s'y prend |
|---|---|---|
| Convoyeur, son moteur, le codeur, les boîtes | Simulés sur le Pi | Exécute le même pas de 1 ms que sur la machine virtuelle pour déplacer le convoyeur et les boîtes et calculer le compte du codeur. L'automate voit les cellules simulées, donc ses échelons agissent sur la boîte simulée |
| Voyant moteur | Réel (GPIO 19) | Reproduit la sortie du moteur (allumé quand le moteur est en marche). Piloté en simple tout ou rien plutôt qu'en PWM (modulation de largeur d'impulsion), pour produire un front descendant net à l'extinction |
| Servomoteur du volet | Réel (GPIO 18) | Piloté en PWM à 50 Hz par le gestionnaire de ressources `rpi_gpio` de QNX (la puce RP1 du Pi 5 fournit un PWM matériel sur les GPIO 18 et 19). Si `rpi_gpio` refuse le PWM, `servo_drive = pulse` confie à un fil de lineplant le minutage des impulsions, sur une impulsion de temporisateur QNX |
| Cellule d'arrivée | Réelle (GPIO 22) | Passer la main dans le faisceau lance une boîte simulée à la cellule d'arrivée. Les coupures supplémentaires à l'intérieur de `beam_holdoff_ms` (300 ms) sont ignorées, pour qu'un passage de la main crée une boîte. `echo box > /dev/plc` fonctionne toujours comme solution de rechange (`plant/lineplant.c:209-251`) |
| Cellule du volet | Réelle (GPIO 23) | Consigne un événement (« Real gate beam broken (logged only) ») sans déplacer la boîte simulée |
| Arrêt forcé du runtime | Broches réelles | Quand la connexion du runtime à `/dev/plc` se ferme, le gestionnaire de fermeture de lineplant maintient les sorties à l'état sûr, éteint le voyant du moteur et écrit la largeur d'impulsion de fermeture du servomoteur avant de se terminer (`plant/lineplant.c:415-422`, `plant/pi_io.c:331-341`). SIGTERM fait de même, et `linekill` affiche le moment où les broches ont été écrites |

La commande `cat /dev/plc` indique quel module de ligne est actif et donne les cellules réelles sur leur propre ligne; `/api/state` les expose sous `real_beams` ([hmi/CONTRACT.md](../../hmi/CONTRACT.md)).

`plant/pi_io.c` envoie les messages définis dans l'en-tête `sys/rpi_gpio.h` de QNX, tiré de [qnx/Raspberry-Pi-Hardware-Component-Samples](https://github.com/qnx/Raspberry-Pi-Hardware-Component-Samples) (`common/system/gpio/`), de la même façon que la bibliothèque cliente et les exemples de QNX. `scripts/fetch-upstream.sh` récupère ce dossier à un commit épinglé au lieu de le conserver dans ce dépôt. Tout détail que l'en-tête ne documente pas est marqué `[unverified]` dans `plant/pi_io.c`, et `qnx/pi-check.sh` vérifie chacun au démarrage.

Un mode distinct, `plant = pi`, pour un convoyeur physique avec un codeur et un pilote de moteur DRV8871, reste dans le code et dans `config/line.conf`, mais il n'est pas en construction et n'a pas été exécuté.

## Câblage du banc

Les numéros ci-dessous suivent la numérotation GPIO BCM (comme `config/line.conf`), à côté de la broche physique du connecteur à 40 broches. Les GPIO du Pi acceptent 3,3 V uniquement : rien qui soit à 5 V ne doit toucher une broche GPIO. La masse doit être commune au Pi, à l'alimentation du servomoteur et à l'analyseur logique.

| Pièce | Fil | Broche du connecteur du Pi 5 | GPIO | `line.conf` |
|---|---|---|---|---|
| Voyant moteur | GPIO 19 vers une résistance de 220 Ω (330 Ω convient aussi), puis vers la patte longue de la DEL; la patte courte à la masse | 35, masse 39 | 19 | `pin_motor_pwm` |
| Servomoteur MG90S du volet | signal (orange) | 12 | 18 | `pin_servo` |
| | alimentation (rouge), masse (brun) | sa propre alimentation murale de 5 V 2 A (fiche de 5,5 × 2,1 mm), par un adaptateur jack à bornes à vis : + au rouge, − au brun, et − aussi à la masse du Pi (broche 34). **Jamais les broches 5 V du Pi (2 et 4)** | | |
| Cellule d'arrivée | signal du récepteur | 15 | 22 | `pin_arrival` |
| Cellule du volet | signal du récepteur | 16 | 23 | `pin_gate_beam` |
| Les deux cellules (ECSiNG QT30CM, 5 V, sortie NPN à collecteur ouvert) | alimentation de l'émetteur et du récepteur (rouge), masse (noir); le signal du récepteur (jaune ou blanc) va directement à sa GPIO, **sans résistance de rappel externe** : lineplant active la résistance de rappel interne du Pi vers 3,3 V. Avant de brancher un fil de signal, alimenter le récepteur et vérifier au multimètre que le signal n'affiche jamais 5 V | 2 (5 V : les deux paires consomment environ 60 mA; le servomoteur, lui, ne l'utilise jamais), 20 et 25 | | `beam_blocked_level` (pi-check l'affiche) |
| Repère pour l'analyseur logique (facultatif) | `linekill -m` le met à l'état haut juste avant de forcer l'arrêt du runtime | 18 | 24 | `pin_marker` |
| Masse de l'analyseur logique | | 30 | | |

Le banc d'essai n'utilise ni codeur physique ni pilote de moteur, donc `pin_encoder_a` et `pin_motor_dir` ne servent pas.

## Mise en service

1. **Écrire l'image de démarrage rapide de QNX pour le Pi 5.** Installer `com.qnx.qnx800.quickstart.rpi5` depuis le QNX Software Center, l'écrire sur la carte et démarrer. Le Pi répond sous le nom `qnxpi.local`, avec l'utilisateur par défaut `qnxuser`.
2. **Activer SSH pour root.** Les scripts de déploiement et de ligne ont besoin de root, parce que lineplant enregistre le chemin `/dev/plc` et que `qnx/deploy.sh` crée l'utilisateur `plc` qui exécute le runtime. Se connecter en tant que `qnxuser`, passer à root (`su`) et ajouter sa clé publique au fichier `.ssh/authorized_keys` de root (mode 700 pour le dossier, mode 600 pour le fichier). Définir ensuite `QNX_PI_USER=root` dans `qnx/local.env` (les autres réglages du Pi et les valeurs par défaut sont dans `qnx/local.env.example`). Deux détails de l'image ne sont pas encore vérifiés : le mot de passe root et si le serveur SSH permet la connexion de root. Les scripts conservent la clé d'hôte du Pi dans `~/.ssh/known_hosts_qnxpi`.
3. **Câbler le banc et vérifier chaque broche.** Suivre le tableau de câblage ci-dessus, puis exécuter `PLANT=bench qnx/pi-check.sh`. Le script demande confirmation avant de faire bouger quoi que ce soit et affiche PASS, FAIL ou SKIP pour : `rpi_gpio` en marche, le clignotement du voyant du moteur, la lecture des deux cellules, faisceau libre et faisceau coupé, le balayage du servomoteur et, avec la ligne en marche, une coupure du faisceau du volet consignée, une coupure du faisceau d'arrivée qui lance une boîte, et l'arrêt forcé du runtime pendant que le volet est ouvert, pour que le voyant du moteur s'éteigne et que le servomoteur revienne en position fermée. Il saute l'étape du codeur et affiche à la fin les modifications suggérées pour `line.conf`.
4. **Déployer la version.** Exécuter `QNX_BOARD=pi PLANT=bench qnx/deploy.sh`. Le script compile pour `aarch64le` et écrit `plant = bench` dans la copie de `line.conf` qui se trouve sur le Pi, en laissant celle du dépôt à `sim`. Les fichiers sont déployés dans `/data/plc` (`QNX_PI_DIR`; chemin pas encore vérifié sur l'image).
5. **Étalonner les positions extrêmes du servomoteur.** Exécuter `PLANT=bench qnx/calibrate.sh`. Le script n'exécute que l'étape du servomoteur : essayer des largeurs d'impulsion jusqu'à ce que les positions fermée (`servo_home_us`) et de déviation du bras soient bonnes. Comme le convoyeur est simulé, rien d'autre n'a besoin d'étalonnage.
6. **Démarrer la ligne.** Exécuter `QNX_BOARD=pi qnx/line-up.sh start gate_time`, couper le faisceau de la cellule d'arrivée avec la main pour chaque boîte et regarder l'écran opérateur à `http://qnxpi.local:8080/`. La commande `qnx/line-up.sh stop` laisse les broches à l'état sûr.
7. **Exécuter la démo en quatre étapes.** Exécuter `QNX_BOARD=pi PLANT=bench qnx/demo-pi.sh`. Le script passe par les quatre mêmes étapes et les mêmes vérifications que `qnx/demo-sim.sh`. Pour chaque boîte, il attend le passage d'une main dans la cellule d'arrivée (la touche Entrée envoie plutôt `box`; `BOX=cmd` utilise toujours la commande). L'étape de l'arrêt forcé affiche à la fois le délai avant le maintien des sorties à l'état sûr et le moment où les broches ont été écrites. Avec `GATE_KILL=1`, le script force l'arrêt du runtime pendant que le volet est ouvert pour une boîte, de sorte que le servomoteur doit revenir en position fermée. Chaque étape affiche PASS ou FAIL avec ses chiffres.

Il est possible d'essayer à blanc le code du banc, sans Pi. La commande `DRY=1 PLANT=bench qnx/demo-pi.sh` compile `lineplant` et `linekill` avec le module du Pi pour `x86_64` et les exécute dans la machine virtuelle avec `fake_rpi_gpio` (`qnx/tools/fake_rpi_gpio.c`), un substitut du `rpi_gpio` de QNX qui répond aux mêmes messages et consigne chaque écriture de broche, pendant que le script coupe lui-même les cellules du substitut. Ce n'est ni le `rpi_gpio` de QNX ni du vrai matériel : cela vérifie le format des messages et la logique du banc, et les temps mesurés sont ceux de QEMU. Deux essais à blanc ont réussi chaque étape, dont une qui a forcé l'arrêt du runtime pendant que le volet était ouvert : [docs/evidence/bench-rehearsal-stand-in-2026-12-04.txt](../evidence/bench-rehearsal-stand-in-2026-12-04.txt).

Si un composant ne répond pas et qu'il faut distinguer le câblage du logiciel, `build/bin/gpiotool` (`aarch64le` uniquement) écrit, lit, compte et balaie des broches individuelles directement par `rpi_gpio`, sans exécuter `lineplant`.

## Analyseur logique

Un analyseur logique USB à 8 canaux (un outil qui enregistre les tensions numériques des broches dans le temps) vérifie le temps de coupure des broches indépendamment de l'horloge logicielle de `linekill`. L'analyseur est disponible, avec PulseView et `sigrok-cli` installés (sous Ubuntu 24.04 : `sudo apt install pulseview sigrok-cli sigrok-firmware-fx2lafw`). **Aucune capture de fronts de broche n'a encore été faite**, parce que rien n'a encore tourné sur le Pi. La plupart de ces analyseurs utilisent le pilote `fx2lafw` de sigrok; brancher l'appareil et vérifier avec `lsusb` qu'il apparaît.

| Canal | Broche | Ce qu'il montre |
|---|---|---|
| D0 | connecteur 18, GPIO 24 | le repère : `linekill -m` le met à l'état haut juste avant de forcer l'arrêt du runtime |
| D1 | connecteur 35, GPIO 19 | le voyant du moteur : descend quand le gestionnaire de fermeture l'éteint |
| D2 | connecteur 12, GPIO 18 | les impulsions à 50 Hz du servomoteur : 2,0 ms de large en déviation, 1,0 ms en position fermée (valeurs par défaut) |
| D3 (facultatif) | connecteur 15, GPIO 22 | la cellule d'arrivée |
| GND | connecteur 30 | |

1. Démarrer la ligne sur le Pi et appuyer sur Marche à l'écran opérateur pour que le voyant du moteur soit allumé.
2. Armer la capture dans PulseView : choisir le pilote `fx2lafw`, une fréquence d'échantillonnage de 4 MHz (pas de 0,25 µs), une durée de 2 s et un déclenchement sur le front montant de D0, puis lancer la capture pour qu'elle attende le déclenchement. Ou bien depuis un terminal : `sigrok-cli -d fx2lafw --config samplerate=4m --channels D0=marker,D1=light,D2=servo --triggers D0=r --wait-trigger --time 2s -o build/trace.sr` (pas encore exécuté).
3. Forcer l'arrêt du runtime pendant que le volet est ouvert : exécuter `ssh root@qnxpi.local 'cd /data/plc && bin/linekill -m -g 20000'` et passer la main dans la cellule d'arrivée. `linekill` attend que le volet s'ouvre et reste ouvert 120 ms (`-G <ms>` change ce délai; le servomoteur se met à jour une fois par trame de 20 ms), met la broche de repère à l'état haut, force l'arrêt du runtime avec `kill -9` et affiche les horodatages.
4. Mesurer l'écart dans PulseView en plaçant des curseurs sur le front montant de D0 et sur le front descendant de D1. Cet écart est le temps entre le repère et le voyant du moteur. `linekill` affiche `marker GPIO 24 raised X ms before the kill` et `pins written safe Y ms after the kill`; l'écart mesuré devrait donc se situer juste sous X + Y (parce que `linekill` horodate les broches après l'écriture du servomoteur, et que la broche du voyant du moteur est mise à jour avant celle du servomoteur). Sur D2, la largeur d'impulsion du servomoteur passe de 2,0 ms à 1,0 ms à la trame de 20 ms suivante, après quoi le bras a besoin de son temps de déplacement mécanique.
5. Enregistrer la capture (`File > Save`) dans `docs/evidence/`, avec la sortie de `linekill`.
