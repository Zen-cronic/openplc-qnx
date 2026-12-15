[English version](../third-party-programs.md)

# Les programmes OpenPLC d'autres personnes sur le portage QNX

Cette page décrit comment Latcho a été testé avec dix programmes OpenPLC publics écrits par d'autres personnes, dans une machine virtuelle QNX 8.0. Ce sont des programmes pour automate programmable industriel (API), l'ordinateur qui commande une machine. Les dix ont tourné sans changement à leur logique, et chaque sortie vérifiée était juste à chaque cycle (un passage du programme). On trouve ci-dessous les résultats complets, la façon dont ils ont été vérifiés, la façon dont les dix projets ont été choisis et les limites du test.

Trois projets se sont compilés exactement tels que publiés, et les sept autres ont demandé un changement aux réglages du projet (pas au code source du programme). Le journal complet se trouve dans [docs/evidence/third-party-programs-2026-12-08.txt](../evidence/third-party-programs-2026-12-08.txt). La suite peut être relancée avec `third-party/run.sh` (environ 15 minutes; il faut le SDP de QNX, une cible et l'OpenPLC Editor, comme dans le README).

## Résultats

| Programme | Auteur, licence | Langage | Ce qu'il commande | Projet | Chaque sortie, chaque cycle |
|---|---|---|---|---|---|
| [startup](https://github.com/Basil-Saad/openplc-ladder-logic-exercises/tree/e8527a2bdbf6eb8b9adfcf8ea5c76cf3000bdef5/openplc/exercise-09-sequential-motor-startup) | Basil Saad Alqahtani, MIT | ladder, 4 échelons | Deux moteurs, le second 10 s après l'autre | E/S déclarées | juste, 2 x 650 |
| [sorting](https://github.com/Dhruv-patel-17/Automatic-Sorting/tree/bbd119e74080bddbda14ca8d83f841cb3ae97e2a) | Dhruv Patel, MIT | ladder, 5 échelons | Convoyeur de tri avec un poussoir de rejet temporisé | variables globales répétées retirées | juste, 5 x 1 225 |
| [garage](https://github.com/gigimcc4/PLC-yolo-garagedoor/tree/2c08ab176bb514fda83af6ca029d6fb3585cfdb3) | Jeanne McClure, MIT | ladder, 7 échelons | Porte de garage avec fins de course et interverrouillages | E/S déclarées | juste, 5 x 250 |
| [semaforo](https://github.com/JW-Control/jwplc-sim/tree/aaa8b12689b316507c479fec3e180fa8338122be/JWPLC_Aprende/extras/Curso_IEC_61131/3.Secuencias/09.Etapas_un_semaforo/LD) | JW Control, MIT | ladder, 18 échelons | Feu de circulation avec bouton pour piétons | E/S déclarées | juste, 4 x 5 000 |
| [elevator](https://github.com/lfoliveira08/CyberCity/tree/69d011643f99adeeb6b909a646e7bc5bd9de0388/PLC_Logic/BSH-Elevator/BSH-Elevator-ESP32) | lfoliveira08, MIT | ladder, 9 échelons | Appels et état d'un ascenseur entre un écran SCADA et un contrôleur | E/S déclarées | juste, 9 x 260 |
| [packaging](https://github.com/nishitojha/Box-Packaging-Plant-PLC-Automation/tree/3afbf8db7b9069c1a8ccd0bd6e0b9915a394ece0) | nishitojha, MIT | ladder, 5 échelons | Emballage de boîtes : convoyeurs, remplissage, poussoir, avec une temporisation de 10 minutes | E/S déclarées | juste, 5 x 31 250 |
| [inspection](https://github.com/Vic-Wele/label-inspection-station/tree/f1ca63df9298efa8e76d2db057e592b6f08ab94d/plc/station_plc) | Victor Emma-Wele, MIT | ladder, 2 échelons | Voyants de réussite et d'échec d'un poste d'inspection d'étiquettes | E/S déclarées | juste, 2 x 65 |
| [centrifuge](https://github.com/chutrunganh/Security-on-Siemens-S7-protocol/tree/f6a77e953aa8cf53b769dd2e649f46802372d7a7/src/attacks/stuxnet_mitm_sim/plc_server_code) | Chu Trung Anh, Apache-2.0 | texte structuré, 26 lignes | Simulation de la vitesse d'une centrifugeuse avec une sortie d'état | tel que publié | juste, 1 x 2 000 |
| [conveyor](https://github.com/Gattex11/IndustrialFactorySimulator/tree/93bf4581c3a0ee13c663aaa059ab499d9ad122c1/plc/programs/02_start_warning/editor_project) | Gattex11, MIT | texte structuré, 36 lignes | Convoyeur avec un avertissement de démarrage de 3 s | tel que publié | juste, 5 x 500 |
| [tank](https://github.com/mhlucyber/ot-ics-modbus-lab/tree/d6bdd5084fff1cd7d0c22c3d170a92dcf85b7d52/openPLC_DEMO1) | MH.Lu, MIT | texte structuré, 18 lignes | Pompe de réservoir, en marche à 150 et à l'arrêt à 100 | tel que publié | juste, 2 x 110 |

Le texte structuré est un langage de programmation d'automate sous forme de texte, qui existe à côté du langage à contacts (ladder). La dernière colonne donne le nombre de sorties x cycles comparés : 40 sorties et 192 115 valeurs au total. La plupart des valeurs répètent celles du cycle précédent, car les sorties changent rarement; le fichier de preuve indique combien de cycles comportaient des changements.

La colonne **Projet** indique ce qu'il a fallu pour compiler chaque projet avec OpenPLC Editor v4.4.0 pour la cible « OpenPLC Runtime v4 », le runtime OpenPLC étant le logiciel qui exécute le programme de l'automate. Aucun code source de programme dans `pous/` (le dossier qui contient les unités de programme de l'automate) n'a été modifié, et `run.sh` compare ces fichiers aux copies publiées après la compilation :

- **Tel que publié** (3) : le dossier du projet s'est compilé sans changement.
- **E/S déclarées** (6) : l'éditeur rejette toute adresse d'E/S qui ne correspond à aucun appareil. Ces projets visaient une autre carte ou le simulateur de l'éditeur, ou ne déclaraient qu'une partie de leurs E/S. `third-party/adapt.py` ajoute un fichier de réglages qui définit un appareil Modbus fictif avec ces adresses, de la même façon que les projets ladder de ce dépôt déclarent leurs E/S.
- **Variables globales répétées retirées** (1) : le projet de tri déclare ses adresses deux fois (comme variables globales, puis de nouveau dans le programme), ce qu'Editor v4.4.0 rejette avec « Duplicate address ». `adapt.py` retire les dix copies globales inutilisées.

Les sept rejets viennent tous de l'OpenPLC Editor, avant qu'un outil QNX ne s'exécute; aucun n'est causé par QNX.

## Comment la vérification fonctionne

1. **Sorties attendues enregistrées avant l'exécution.** Chaque sortie attendue a été établie en lisant le code source de chaque programme, enregistrée par un commit (`67ca4d6`) avant l'exécution du moindre programme, et n'a pas été modifiée depuis. Pour les programmes ladder, les contacts, les bobines et les fils du dessin ont été suivis directement, au lieu de lire la sortie du compilateur. Tous les fichiers de valeurs attendues et les explications se trouvent dans `third-party/cases/`.
2. **Enregistrement exact à chaque cycle.** Un plugiciel de test dédié (`third-party/trace_plugin.c`, distinct du plugiciel du convoyeur) injecte des entrées avant des cycles précis et enregistre chaque sortie après chaque cycle.
3. **Vérification sans tolérance.** `third-party/check.py` compare chaque sortie à chaque cycle, sans aucune tolérance. OpenPLC donne au cycle n l'horodatage n x 20 ms, donc une temporisation de 10 s doit expirer à un cycle exact. Le vérificateur rejette aussi tout fichier de valeurs attendues qui omet une adresse de sortie écrite par le programme.
4. **Chargements successifs dans un même processus.** Les dix programmes se chargent l'un après l'autre dans le même processus `plc_main`.
5. **Contre-vérification sous Linux.** Les mêmes programmes et les mêmes séquences d'entrées ont aussi tourné sur la version Linux du même runtime, sur le portable hôte, comme deuxième vérification du comportement logique. Aucun temps n'est comparé.

**La vérification peut-elle échouer?** Pour confirmer que le vérificateur détecte de vrais bogues, deux copies modifiées ont été exécutées avec une faute injectée chacune : l'avertissement de 3 s du convoyeur allongé d'un cycle, et la négation retirée d'un contact dans l'échelon « up » (montée) de la porte de garage. Le vérificateur a rejeté les deux, et il a détecté la faute du convoyeur au cycle exact où elle différait (4 valeurs fausses sur 2 500).

## Comment les programmes ont été choisis

Ces règles de sélection ont été écrites le 2026-12-08, après avoir dressé la liste des noms de dépôts et de fichiers, et avant de lire, de compiler ou d'exécuter un programme.

1. **Portée de la recherche.** Les dépôts GitHub publics trouvés le 2026-12-08 avec les recherches de dépôts et de code conservées dans `third-party/searches.txt`. GitHub plafonne le nombre de résultats de recherche, donc il s'agit d'un large échantillon et non de tous les dépôts de GitHub.
2. **Format.** Le dépôt contient au moins un projet OpenPLC Editor v4 (un dossier avec `project.json` et `pous/`), que l'outil en ligne de commande de l'éditeur ouvre directement, sans conversion manuelle.
3. **Licence.** GitHub reconnaît une licence libre pour le dépôt, et le fichier de licence se trouve dans l'arborescence du dépôt.
4. **Qui l'a écrit.** Ni l'auteur de Latcho, ni le projet OpenPLC (ou un fork de son éditeur ou de son runtime). Les jeux d'essais comparatifs, les jeux de données générés et les données de test sont exclus, parce qu'ils testent des outils au lieu de commander une machine.
5. **Ce que c'est.** Un projet est admissible quand :
   - son programme a au moins une entrée localisée (`%I`, une adresse d'entrée associée au matériel) et une sortie localisée (`%Q`), pour que le test puisse le piloter et le lire;
   - il ne contient aucun bloc C, C++ ou Python (ceux-ci exécuteraient du code natif et non un programme d'automate);
   - ses noms, ses commentaires ou son README décrivent une machine ou un procédé réel (les exercices sur une instruction unique et les tests de syntaxe sont exclus);
   - il est assez petit pour que chaque sortie puisse être suivie à la main : au plus 150 lignes de texte structuré, ou au plus 20 échelons.
6. **Un par auteur.** Si un auteur a plusieurs projets admissibles, celui dont le code source de programme est le plus volumineux est retenu.
7. **Répartition et ordre.** Cinq programmes graphiques (ladder ou FBD, schéma à blocs fonctionnels) et cinq textuels, en ordre alphabétique de `owner/repository`. Si un groupe en compte moins de cinq, l'autre occupe les places restantes.
8. **Aucun remplacement.** Une fois retenu, un projet reste dans le tableau, quel que soit le résultat.

**Un changement à la règle.** Le même après-midi, après avoir compté les adresses `%I`, `%Q` et `%M` (mémoire interne) de chaque projet et avant de lire la logique d'un programme ou de compiler quoi que ce soit, le point 5 a été modifié pour qu'une entrée puisse aussi être une adresse `%M` que le programme lit et n'écrit jamais. Les programmes pilotés par un écran Modbus reçoivent leurs commandes par des adresses `%M`, et sans ce changement, peu de projets textuels seraient admissibles. Toutes les autres règles sont restées les mêmes.

**Ce qui en est ressorti.** 36 dépôts sous licence contenaient un projet Editor v4. Sept ont été exclus en vertu du point 4 (OpenPLC lui-même, des forks, des jeux d'essais comparatifs ou des données de test), 19 ne satisfaisaient pas au point 5, et dix ont été retenus, ce qui correspond au plafond de dix programmes du point 7 (sept en ladder et trois en texte structuré). Chaque projet admissible a été testé. [third-party/screened.tsv](../../third-party/screened.tsv) liste les 36 dépôts avec la raison de chaque décision.

## Limites

- **Petits programmes.** Comme chaque sortie attendue a été suivie à la main, les programmes testés vont de 2 à 18 échelons ou de 18 à 36 lignes. Les programmes plus longs trouvés pendant la recherche (134 échelons, et 153 et 172 lignes) n'ont pas été essayés.
- **Entrées simulées.** Le plugiciel de test écrit directement dans l'image des entrées d'OpenPLC. Plusieurs projets communiquent en Modbus avec une machine ou un écran, et ces plugiciels externes ne font pas partie de ce portage. Aucun appareil de terrain, aucune caméra ni aucun écran n'était branché.
- **Une séquence d'entrées par programme.** Chaque séquence de test fait basculer chaque sortie et sollicite les interverrouillages et les temporisations, mais n'épuise pas tous les chemins d'entrée possibles. Le programme de démarrage de moteurs n'a pas d'entrée d'arrêt, donc ses deux moteurs ne sont observés qu'à la mise en marche.
- **Adresses d'entrée de la centrifugeuse.** Le programme de la centrifugeuse range sa vitesse simulée à une adresse d'entrée qu'OpenPLC ne recopie pas vers l'extérieur, donc la vérification se limite à sa sortie d'état. La valeur initiale de sa consigne (1200) se trouve aussi à une adresse d'entrée; comme OpenPLC lit les entrées du terrain dès le cycle initial, le test fournit lui-même 1200.
- **Interrupteur inutilisé du feu de circulation.** Le feu de circulation déclare un interrupteur de nuit qu'aucun échelon ne lit; le test confirme que le basculer ne change rien.
- **Machine virtuelle uniquement.** Tous les essais ont utilisé `x86_64` dans une machine virtuelle QEMU; aucun de ces programmes n'a encore tourné sur le Raspberry Pi.

## Attribution

Les dix programmes appartiennent à leurs auteurs respectifs. Le script de test les récupère sur GitHub aux commits épinglés dans [third-party/programs.tsv](../../third-party/programs.tsv), avec leurs fichiers de licence, dans un dossier hors de ce dépôt, et aucun n'est redistribué ici. Le dépôt `jwplc-sim` est sous GPL-3.0, et son `REUSE.toml` place sous licence MIT le dossier de cours qui contient ce programme.
