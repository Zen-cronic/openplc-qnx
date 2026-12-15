[Version française](fr/run.md)

# Run Latcho yourself

This guide walks you through building and running Latcho on a QNX 8.0 virtual machine from scratch (for the short version, see [Try it](../README.md#try-it) in the README). At the end, you will have the simulated sorting conveyor running locally, the operator screen live in your browser and the commands to repeat every measurement in FACTS.md.

You need a Linux `x86_64` computer with KVM (Linux virtualisation), QEMU (the virtual machine emulator) and libvirt (for the `virbr0` network bridge the virtual machine joins). The test host runs Ubuntu 24.04. Plan about an hour for your initial setup.

1. **Install QNX SDP 8.0.** Get a free QNX Everywhere licence at https://www.qnx.com/products/everywhere/, install QNX Software Center, and install SDP (Software Development Platform) 8.0 (8.0.5 or later; built with 8.0.6) into `~/qnx800`. If you install it elsewhere, set `QNX_SDP`.
2. **Build and boot a QEMU target.** In an empty folder outside this repository, run:
   ```bash
   source ~/qnx800/qnxsdp-env.sh
   mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --build
   mkqnximage --run          # then find its address with: ip neigh show dev virbr0
   ```
   The image creates a `/data` partition, where Latcho installs to `/data/plc`.
3. **Point the scripts at your virtual machine.** Copy `qnx/local.env.example` to `qnx/local.env` and set `QNX_TARGET_IP`. Because rebuilding the image changes the VM's SSH host key, you can keep that key in its own file by setting `QNX_KNOWN_HOSTS`. Every setting and default is listed in `qnx/env.sh`.
4. **Build Latcho.** You need `git`, `make`, `ssh`, `curl` and `jq` on the host. Run:
   ```bash
   source ~/qnx800/qnxsdp-env.sh
   scripts/fetch-upstream.sh     # clones OpenPLC at the pinned commit into build/src and applies patches/
   make -C qnx                   # x86_64 and aarch64le; writes nothing into the SDP
   ```
5. **Run the four-step demo.**
   ```bash
   KEEP=1 qnx/demo-sim.sh        # copies the build to the target, runs the four beats, leaves the line running
   ```
   The script checks every step and finishes with `ALL BEATS PASS`. Open the operator screen at `http://<target-ip>:8080/`.
6. **Optional: compile and swap a ladder rung.** Download the OpenPLC Editor v4.4.0 AppImage (https://github.com/Autonomy-Logic/openplc-editor/releases), extract it, and put `open-plc-editor` on `PATH` or set `OPENPLC_EDITOR`. Running `qnx/load-program.sh gate_position` compiles the Editor project and loads it into the running line. Without the Editor, pass `NO_BUILD=1` to use the precompiled programs in `programs/`.
7. **Optional: repeat the measurements.**
   - `qnx/upstream-tests.sh run` builds and runs OpenPLC's host tests on the QNX target.
   - `qnx/close-path-set.sh` reruns the termination timing evidence (about 3 minutes).
   - `qnx/close-path-ab.sh` terminates the runtime once with the close path on and once with it off, printing both times in two lines.
   - `qnx/scan-under-load.sh` measures scan timing with every CPU busy and with no load (20 minutes).
   - `qnx/box-spacing.sh` sends boxes closer and closer together and prints which were diverted and at what spacing (about 3 minutes).
   - `scripts/check-facts.sh` verifies that every `file:line` reference in FACTS.md and the README still points to the code it describes.
