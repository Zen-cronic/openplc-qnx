# Run Latcho yourself

The full steps, on a QNX 8.0 virtual machine. The short version is under [Try it](../README.md#try-it) in the README.

You need a Linux x86_64 host with KVM, QEMU and libvirt (for the `virbr0` network bridge the VM joins). I use Ubuntu 24.04. Allow about an hour the first time.

1. **QNX SDP 8.0.** Get a free QNX Everywhere licence at https://www.qnx.com/products/everywhere/, install QNX Software Center, and install SDP 8.0 (8.0.5 or later; I used 8.0.6) into `~/qnx800`. Elsewhere is fine; set `QNX_SDP`.
2. **A QEMU target.** In an empty folder outside this repo:
   ```bash
   source ~/qnx800/qnxsdp-env.sh
   mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --build
   mkqnximage --run          # then find its address with: ip neigh show dev virbr0
   ```
   The image has a `/data` partition, which is where the line lives (`/data/plc`).
3. **Tell the scripts where things are.** Copy `qnx/local.env.example` to `qnx/local.env` and set `QNX_TARGET_IP`. If you keep the VM's host key in its own file (it changes when you rebuild the image), set `QNX_KNOWN_HOSTS` too. Every setting and its default is listed in `qnx/env.sh`.
4. **Build.** Host tools needed: `git`, `make`, `ssh`, `curl`, `jq`.
   ```bash
   source ~/qnx800/qnxsdp-env.sh
   scripts/fetch-upstream.sh     # clones OpenPLC at the pinned commit into build/src and applies patches/
   make -C qnx                   # x86_64 and aarch64le; writes nothing into the SDP
   ```
5. **Run the demo.**
   ```bash
   KEEP=1 qnx/demo-sim.sh        # copies the build to the target, runs the four beats, leaves the line running
   ```
   It ends with `ALL BEATS PASS`. The operator screen is then at `http://<target-ip>:8080/`.
6. **Optional, to change a rung.** Install the OpenPLC Editor v4.4.0 AppImage (https://github.com/Autonomy-Logic/openplc-editor/releases), extract it, and put its `open-plc-editor` on `PATH` or set `OPENPLC_EDITOR`. Then `qnx/load-program.sh gate_position` compiles the Editor project and loads it into the running line. Without the Editor, the compiled programs in `programs/` are used (`NO_BUILD=1`).
7. **Optional, the measurements.** `qnx/upstream-tests.sh run` builds and runs OpenPLC's host tests on the target. `qnx/close-path-set.sh` reruns the termination evidence (about 3 minutes); `qnx/close-path-ab.sh` terminates the runtime once with the close path on and once with it off, and prints the two times in two lines. `qnx/scan-under-load.sh` measures the scan with every CPU busy and without (20 minutes). `qnx/box-spacing.sh` places boxes ever closer together and prints which were diverted and how far apart they were (about 3 minutes). `scripts/check-facts.sh` checks that every file:line in FACTS.md and this README still points at the code it describes.
