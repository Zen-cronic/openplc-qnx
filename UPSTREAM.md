# Upstream

This repo holds the QNX port of OpenPLC Runtime v4, not a copy of it. Upstream is fetched at a pinned commit and patched at build time.

| Project | URL | Pinned | Used for | Licence |
|---|---|---|---|---|
| OpenPLC Runtime v4 | https://github.com/Autonomy-Logic/openplc-runtime | tag `v4.4.0`, commit `4bae93003c001e04c1116d1149bdfac87add184a` (2026-11-25) | `plc_main`, the runtime core, built for QNX 8.0 | GPL-3.0-only (dual-licensed with a commercial licence; see its `LICENSING.md`) |
| STruC++ | https://github.com/Autonomy-Logic/strucpp | tag `v0.8.1`, commit `8221b679f78dc1f625203ecbbbeaa54a02c32a47` | `src/runtime/include`, the headers every Editor-generated program compiles against (the same files the Editor v4.4.0 ships in its program bundle) | GPL-3.0 with the STruC++ runtime exception (`COPYING.RUNTIME`) |
| QNX Raspberry Pi hardware component samples | https://github.com/qnx/Raspberry-Pi-Hardware-Component-Samples | commit `fb1f9dfeeee15b5e1fbc0b986a141633ebe44775`, only `common/system/gpio/` | `sys/rpi_gpio.h`, the message interface of QNX's `rpi_gpio` resource manager, for lineplant's Pi 5 backend (`plant/pi_io.c`) and `gpiotool`. Not used by the x86_64 build | QNX's licence notice in the header; it is fetched, never committed |

The pins live in `scripts/upstream.env`. `scripts/fetch-upstream.sh` clones exactly those commits into `build/src/` (ignored by git), checks them and applies the patch series. Of the QNX samples it takes only the one folder (a sparse checkout).

## Patch series (`patches/openplc-runtime/`)

With all five, upstream's own host tests pass on QNX: 25 of 25 (`qnx/upstream-tests.sh run`, [docs/evidence/upstream-tests.txt](docs/evidence/upstream-tests.txt)). Without 0004 or without 0005, 9 of 25: the 16 HMI tests fail because the HMI plugin cannot start ([docs/evidence/upstream-tests-controls.txt](docs/evidence/upstream-tests-controls.txt)).

| Patch | Why | Upstream status |
|---|---|---|
| `0001-sched-other-priority` | The state-transition thread asks for `SCHED_OTHER` priority 0. QNX reserves 0 for the idle thread, so `pthread_create()` fails with `EINVAL` and every STOP/START runs on the caller's thread. Use 10 on QNX, the priority ordinary threads run at (its minimum, 1, would put the worker and the scan and plugin threads it starts below every other thread); Linux keeps `sched_get_priority_min(SCHED_OTHER)`, which is 0. | Opened as https://github.com/Autonomy-Logic/openplc-runtime/pull/288 |
| `0002-prctl-linux-only` | `<sys/prctl.h>` and `PR_SET_TIMERSLACK` are Linux-only; the only compile error in the core. | Reported in https://github.com/Autonomy-Logic/openplc-runtime/issues/287, fix in https://github.com/Autonomy-Logic/openplc-runtime/pull/293 |
| `0003-run-dir-build-option` | The control socket, log socket and watchdog marker are hard-coded under `/run/runtime`; the QNX root file system is read-only. Adds the `OPENPLC_RUN_DIR` build option; the default stays `/run/runtime`. | Reported in https://github.com/Autonomy-Logic/openplc-runtime/issues/287, fix in https://github.com/Autonomy-Logic/openplc-runtime/pull/293 |
| `0004-hmi-sched-other-min-priority` | The HMI plugin's threads ask for `SCHED_OTHER` priority 0, the same problem as 0001 in a place 0001 did not cover, so `start_loop()` fails on QNX. Found by upstream's own HMI tests on QNX (`qnx/upstream-tests.sh`). | In https://github.com/Autonomy-Logic/openplc-runtime/pull/293 |
| `0005-hmi-socket-dir-fchmod` | The HMI plugin opens its socket folder with `O_DIRECTORY` and then calls `fchmod()` on it. On QNX 8.0 that `fchmod()` fails with `ENOSYS`, so the plugin refuses to start. On QNX only, open it without `O_DIRECTORY`: the `S_ISDIR` check after `fstat()` still refuses anything that is not a folder, and `O_NOFOLLOW` still refuses a symlink. Other systems keep `O_DIRECTORY`, which also stops `open()` from blocking on a FIFO left at that path. Found the same way. | In https://github.com/Autonomy-Logic/openplc-runtime/pull/293 |

Patches 0001–0003 and a qnx-ports build recipe are proposed in https://github.com/qnx-ports/build-files/pull/357; 0004 and 0005 are not in that recipe, which does not build the native plugins.

One change sent upstream is not in the series, because the port does not need it: https://github.com/Autonomy-Logic/openplc-runtime/pull/290 fixes the native plugin docs and example, for https://github.com/Autonomy-Logic/openplc-runtime/issues/286.

## Updating the pin

1. Change the commit in `scripts/upstream.env`.
2. `scripts/fetch-upstream.sh --clean`. A patch that no longer applies stops the script; refresh it with `git format-patch` from a fixed clone.
3. Rebuild (`make -C qnx`), rerun `qnx/demo-sim.sh` and `qnx/upstream-tests.sh run`.
