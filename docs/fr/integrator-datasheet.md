[English version](../integrator-datasheet.md)

# Le runtime OpenPLC sous QNX 8.0 : une page pour les intégrateurs

Cette fiche d'une page s'adresse aux constructeurs de machines et aux intégrateurs en automatisation qui se demandent s'ils vont mettre Latcho à l'essai. Latcho est un portage vers QNX 8.0 du runtime libre OpenPLC, le logiciel qui exécute le programme de l'automate. La fiche présente ce qui fonctionne aujourd'hui, les mesures du cycle et de l'arrêt en cas de plantage, l'isolation des processus et leurs permissions et ce qui n'est pas encore construit. Chaque chiffre mesuré provient d'un convoyeur simulé dans une machine virtuelle QNX 8.0 sur le portable hôte et renvoie à [FACTS.fr.md](../../FACTS.fr.md).

## Ce que vous obtenez

- **OpenPLC Runtime v4.4.0 compilé pour QNX 8.0.** OpenPLC (un logiciel libre pour un automate programmable industriel, ou API, l'ordinateur qui commande une machine) à un commit figé du projet en amont, plus cinq petits correctifs ([F13](../../FACTS.fr.md#le-portage)). Les cinq correctifs sont tous dans des demandes de tirage (pull requests) ouvertes auprès d'OpenPLC ([F14](../../FACTS.fr.md#le-portage)).
- **Vos programmes OpenPLC Editor.** Vous dessinez ou écrivez le programme dans l'OpenPLC Editor, le compilateur C++ de QNX le compile et un script le charge dans la cible en marche ([F16](../../FACTS.fr.md#le-portage)). Dix programmes publiés par d'autres personnes ont fonctionné, et chaque sortie vérifiée correspondait aux valeurs établies à partir du code source avant l'essai. Sept ont demandé un ajustement des réglages du projet (déclarer des E/S ou retirer des variables globales en double), et aucun n'a demandé de changement au code source du programme ([F23](../../FACTS.fr.md#le-portage)).
- **Changement de programme en marche, sans redémarrage.** Un nouveau programme se charge dans le même processus du runtime ([F5](../../FACTS.fr.md#la-ligne)). Le cycle (la boucle répétée de lecture, d'exécution et d'écriture) s'interrompt environ 0,6 s pendant que les sorties gardent leurs dernières valeurs. Le convoyeur continue donc d'avancer, et une boîte qui atteint la cellule d'arrivée pendant ce temps est manquée ([F6, F7](../../FACTS.fr.md#la-ligne)). Changez de programme quand aucune boîte ne se trouve entre la cellule et le volet de tri.
- **Un pilote d'E/S distinct qui a la maîtrise des sorties.** `lineplant` s'exécute comme un processus à part et gère `/dev/plc` (un gestionnaire de ressources QNX, soit un processus en espace utilisateur derrière un chemin de périphérique). Le runtime n'a aucun autre chemin vers le moteur ou le volet ([F21, F25](../../FACTS.fr.md#fonctions-qnx-utilisées)).

## Plateformes

| Cible | État |
|---|---|
| QNX OS 8.0 sur x86_64, une machine virtuelle QEMU (SDP 8.0.5 ou plus récent, Latcho ayant été compilé avec 8.0.6) | Tout ce qui figure sur cette page a été mesuré ici |
| QNX OS 8.0 sur aarch64le, Raspberry Pi 5 | Se compile avec 0 avertissement ([F15](../../FACTS.fr.md#le-portage)). L'essai au banc n'a pas encore eu lieu |

## E/S et bus de terrain

- **E/S simulées aujourd'hui.** Sur la machine virtuelle, `lineplant` simule le convoyeur : une cellule d'arrivée, un codeur, un moteur et un volet de tri. Le runtime échange les entrées et les sorties avec `lineplant` par deux messages QNX par cycle ([F21](../../FACTS.fr.md#fonctions-qnx-utilisées)).
- **Prochaine étape, de vraies broches sur le Pi 5.** La version de `lineplant` pour le banc commande les GPIO du Pi (broches d'entrée et de sortie à usage général) par le pilote GPIO de QNX : un voyant qui remplace le moteur, un servomoteur de volet et deux cellules photoélectriques, tandis que la bande reste simulée. Ce module est écrit et se compile, mais il n'a pas encore fonctionné sur un Pi. Voir [Câblage du banc](raspberry-pi.md#câblage-du-banc). Pour prendre en charge d'autre matériel d'E/S, il faut écrire un autre module pour `lineplant`, sur le modèle de `plant/pi_io.c`.
- **Cycle de 10 ms sous charge.** Le programme ladder s'exécute toutes les 10 ms ([F8](../../FACTS.fr.md#temps-réel)). Avec tous les processeurs occupés pendant 10 minutes, 0 cycle sur 60 347 a démarré plus de 15 ms après le précédent, et les intervalles entre cycles sont restés entre 9,66 et 10,38 ms ([F10](../../FACTS.fr.md#temps-réel)).
- **Modbus TCP, testé en lecture uniquement jusqu'ici.** Le serveur Modbus TCP intégré d'OpenPLC (un protocole réseau courant en usine) s'exécute dans le runtime, sur la pile réseau de QNX. Un client sur l'hôte a interrogé le moteur, le volet et les deux cellules pendant 12 s : 541 lectures, toutes avec réponse ([F27](../../FACTS.fr.md#le-portage)). Les écritures ne sont pas encore testées. Sous QNX, 69 des 73 tests Modbus d'OpenPLC réussissent. Les 4 échecs sont les 2 mêmes tests conservés dans deux dossiers, et ces 2 tests échouent de la même façon sur la branche de développement d'OpenPLC ([F27a](../../FACTS.fr.md#le-portage)).
- **Non inclus.** Le serveur Web d'OpenPLC, sa page de téléversement et EtherCAT (un bus de terrain Ethernet industriel) ne sont pas portés. Vous compilez les programmes sur votre ordinateur et vous les copiez sur la cible.

## Quand le runtime s'arrête

| Ce qui se passe | Mesure |
|---|---|
| L'arrêt du runtime est forcé (`kill -9`). Le noyau QNX ferme sa connexion à `/dev/plc`, et `lineplant` coupe le moteur et le volet | médiane de 0,15 ms, de 0,096 à 4,09 ms, sur 205 arrêts forcés ([F3](../../FACTS.fr.md#la-ligne)) |
| Le chemin de secours : le superviseur, le processus qui redémarre le runtime, les coupe par ses propres moyens | médiane de 0,68 ms ([F3a](../../FACTS.fr.md#la-ligne)) |
| Le superviseur redémarre le runtime, et le convoyeur simulé reste arrêté jusqu'à ce qu'une personne appuie sur Marche | resté arrêté dans 7 essais sur 7 ([F4](../../FACTS.fr.md#la-ligne)), cycle repris environ 1,7 s plus tard ([F11](../../FACTS.fr.md#temps-réel)) |
| Le runtime se fige au lieu de s'arrêter | Lors des 5 essais de gel du runtime par `SIGSTOP`, les sorties ont gardé leurs dernières valeurs jusqu'à l'intervention du chien de garde du superviseur. De 994,97 à 1002,80 ms après le gel, celui-ci a forcé l'arrêt du runtime, coupé les sorties et les a maintenues à l'arrêt ([F32](../../FACTS.fr.md#la-ligne)). |
| Test d'arrêts répétés, arrêt forcé toutes les 5 minutes pendant 35,9 heures avec les deux processeurs de la machine virtuelle occupés | 423 arrêts forcés réussis sur 423 : sorties coupées après un délai médian de 0,138 ms (de 0,096 à 0,762 ms), convoyeur maintenu à l'arrêt jusqu'à l'appui sur Marche, de nouveau en marche après Marche. 233 cycles sur 12 799 006 sont arrivés en retard (plus de 15 ms après le précédent), dont 223 en moins de deux heures de travail intensif sur le portable hôte. Cause non confirmée ([F30](../../FACTS.fr.md#temps-réel)) |

Ici, "coupé" désigne un maintien à l'arrêt logiciel dans `lineplant` qui garde le moteur arrêté et le volet fermé jusqu'à ce qu'une personne appuie sur Marche. [FACTS.fr.md](../../FACTS.fr.md#définition-de-létat-sûr) explique exactement comment fonctionne ce maintien à l'arrêt.

## Permissions et politique de sécurité

- **Runtime non root.** Le runtime s'exécute sous l'utilisateur `plc`, et non root. Il garde deux capacités qu'un utilisateur ordinaire n'a pas : les priorités temps réel 1 à 99 et le verrouillage de la mémoire (qui garde la mémoire du processus en mémoire vive) ([F25](../../FACTS.fr.md#fonctions-qnx-utilisées)).
- **Limites des privilèges vérifiées.** Un processus de test lancé de la même façon obtient ce dont OpenPLC a besoin. Il se voit refuser la priorité 100, la mémoire partagée de la ligne, l'enregistrement d'un chemin de périphérique et le passage à root. Les 13 vérifications ont toutes donné le résultat attendu ([F26](../../FACTS.fr.md#fonctions-qnx-utilisées)).
- **Politique de sécurité appliquée sur une deuxième image.** Sur une deuxième image QEMU, la ligne fonctionne sous une politique de sécurité QNX appliquée (`secpol`, qui confine chaque processus à ce qu'on l'a vu utiliser), et la démo réussit chaque étape ([F29](../../FACTS.fr.md#fonctions-qnx-utilisées)).
- **Processus encore sous root.** `lineplant` et le superviseur s'exécutent encore sous root.

## Ce qui n'est pas fait

- **Ce n'est pas une fonction de sécurité.** Rien ici n'est certifié. Sur une vraie machine, l'arrêt d'urgence et les protecteurs restent matériels.
- **Aucun essai sur matériel pour l'instant.** L'essai au banc sur le Pi n'a pas encore eu lieu, donc rien n'a fonctionné sur un Pi. Il n'y a pas de convoyeur physique, et sur le banc Pi la bande reste simulée.
- **Aucun redémarrage de `lineplant` ni du superviseur.** Rien ne redémarre l'un ou l'autre de ces processus s'il se termine, et ce que font les broches du Pi quand `lineplant` se termine n'est pas encore testé ([P11](../../FACTS.fr.md#sur-le-raspberry-pi-5)).
- **Temps mesurés sur machine virtuelle.** La charge du portable hôte fait varier les temps mesurés dans la machine virtuelle ([Mesure du temps sous QEMU](../../FACTS.fr.md#mesure-du-temps-sous-qemu)). Des essais sur le Pi remplaceront ces chiffres.
- **Une personne responsable de la maintenance.** Les cinq correctifs restent dans ce dépôt tant que le projet OpenPLC en amont ne les a pas acceptés, et le portage se compile à partir d'un commit figé du projet en amont.

## Essayer en une heure environ

Il faut un ordinateur Linux avec KVM (la virtualisation de Linux) et une licence [QNX Everywhere](https://qnx.software/en/developers/get-started/qnx-everywhere) gratuite, qui couvre l'apprentissage, l'évaluation et le prototypage. Suivez [Exécuter Latcho soi-même](run.md). `qnx/demo-sim.sh` exécute les quatre étapes de la démo et se termine par `ALL BEATS PASS`.

La vente d'un produit commercial sous QNX exige une licence commerciale. QNX Launchpad offre le SDP 8.0 commercial (la QNX Software Development Platform) aux entreprises admissibles dont le chiffre d'affaires annuel ne dépasse pas 10 millions de dollars ([QNX, 2026-10-14](https://qnx.software/en/press-release/2026/qnx-launchpad-introduced-to-help-startups-build-and-scale-mission-critical-products)).

## Licence

GPL-3.0-only, comme OpenPLC Runtime. Voir [Licence](../../README.fr.md#licence) dans le README pour tous les détails.
