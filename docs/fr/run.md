[English version](../run.md)

# Exécuter Latcho soi-même

Ce guide explique comment compiler et exécuter Latcho sur une machine virtuelle QNX 8.0, à partir de zéro (pour la version courte, voir [Essayer](../../README.fr.md#essayer) dans le README). Latcho est un portage vers QNX du runtime OpenPLC, le logiciel qui exécute le programme de l'automate. À la fin, le convoyeur de tri simulé fonctionne sur votre ordinateur, l'écran opérateur est en direct dans votre navigateur et vous avez les commandes pour refaire chaque mesure de FACTS.fr.md.

Il faut un ordinateur Linux `x86_64` avec KVM (la virtualisation de Linux), QEMU (l'émulateur de machine virtuelle) et libvirt (pour le pont réseau `virbr0` auquel la machine virtuelle se joint). L'hôte d'essai utilise Ubuntu 24.04. Prévoyez environ une heure pour l'installation initiale.

1. **Installer QNX SDP 8.0.** Obtenez une licence QNX Everywhere gratuite à https://www.qnx.com/products/everywhere/, installez QNX Software Center, puis installez SDP (Software Development Platform) 8.0 (8.0.5 ou plus récent, Latcho ayant été compilé avec 8.0.6) dans `~/qnx800`. Si vous l'installez ailleurs, définissez `QNX_SDP`.
2. **Créer et démarrer une cible QEMU.** Dans un dossier vide, hors de ce dépôt, exécutez :
   ```bash
   source ~/qnx800/qnxsdp-env.sh
   mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --build
   mkqnximage --run          # then find its address with: ip neigh show dev virbr0
   ```
   L'image crée une partition `/data`, où Latcho s'installe dans `/data/plc`.
3. **Diriger les scripts vers votre machine virtuelle.** Copiez `qnx/local.env.example` vers `qnx/local.env` et définissez `QNX_TARGET_IP`. Comme recréer l'image change la clé d'hôte SSH de la machine virtuelle, vous pouvez garder cette clé dans son propre fichier en définissant `QNX_KNOWN_HOSTS`. Tous les réglages et leurs valeurs par défaut sont énumérés dans `qnx/env.sh`.
4. **Compiler Latcho.** Il faut `git`, `make`, `ssh`, `curl` et `jq` sur l'hôte. Exécutez :
   ```bash
   source ~/qnx800/qnxsdp-env.sh
   scripts/fetch-upstream.sh     # clones OpenPLC at the pinned commit into build/src and applies patches/
   make -C qnx                   # x86_64 and aarch64le; writes nothing into the SDP
   ```
5. **Lancer la démo en quatre étapes.**
   ```bash
   KEEP=1 qnx/demo-sim.sh        # copies the build to the target, runs the four beats, leaves the line running
   ```
   Le script vérifie chaque étape et se termine par `ALL BEATS PASS`. Ouvrez l'écran opérateur à `http://<target-ip>:8080/`.
6. **Facultatif : compiler et remplacer un échelon ladder.** Téléchargez l'AppImage de l'OpenPLC Editor v4.4.0 (https://github.com/Autonomy-Logic/openplc-editor/releases), extrayez-la, puis placez `open-plc-editor` dans `PATH` ou définissez `OPENPLC_EDITOR`. La commande `qnx/load-program.sh gate_position` compile le projet de l'Editor et le charge dans la ligne en marche. Sans l'Editor, passez `NO_BUILD=1` pour utiliser les programmes précompilés dans `programs/`.
7. **Facultatif : refaire les mesures.**
   - `qnx/upstream-tests.sh run` compile et exécute les tests du projet OpenPLC (host tests) sur la cible QNX.
   - `qnx/close-path-set.sh` refait les mesures du temps des arrêts forcés (environ 3 minutes).
   - `qnx/close-path-ab.sh` force l'arrêt du runtime une fois avec le chemin de fermeture activé et une fois avec ce chemin désactivé, et affiche les deux temps sur deux lignes.
   - `qnx/scan-under-load.sh` mesure la régularité du cycle avec tous les processeurs occupés et sans charge (20 minutes).
   - `qnx/box-spacing.sh` envoie des boîtes de plus en plus rapprochées et affiche lesquelles ont été déviées et à quel espacement (environ 3 minutes).
   - `scripts/check-facts.sh` vérifie que chaque référence `file:line` dans FACTS.md et le README pointe encore vers le code qu'elle décrit.
