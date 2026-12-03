# PLC programs for the QNX trial

Each folder is one PLC program in the layout the OpenPLC Editor uploads as
`core/generated/`: `generated.hpp`, one or more `.cpp` files, `generated_debug.cpp`
and `defines.h`. The STruC++ runtime headers are STruC++ v0.8.1 `src/runtime/include`, fetched by
`scripts/fetch-upstream.sh` into `build/src/strucpp/`.

`main.st` is the IEC 61131-3 source. The C++ beside it is **hand-written in the shape
STruC++ v0.8.1 emits** (class `Program_MAIN : ProgramBase`, `Configuration_CONFIG0`,
`locatedVars[]`, the debug and retain tables), because STruC++ could not be run on the
build host during the 2026-12-02 trial (see the research doc). Replace these files with
real `strucpp` output once it can run; the runtime build does not change.

- `rung_follow`:   one ladder rung, `--| %IX0.0 |--( %QX0.0 )--` (lamp follows button).
- `rung_inverted`: the same rung with a normally-closed contact, `--|/ %IX0.0 |--( %QX0.0 )--`.

## Editor-generated programs (2026-12-02, second pass)

- `editor_follow`, `editor_inverted`: the real output of OpenPLC Editor v4.4.0 (bundled
  STruC++ 0.8.1), copied from `editor-projects/<rung>/<rung>/build/OpenPLC Runtime v4/src/`.
  Their `strucpp_runtime/include` is byte-identical to STruC++ v0.8.1 `src/runtime/include`.
- Source projects: `editor-projects/rung_follow` and `editor-projects/rung_inverted`, made with
  `open-plc-editor --cli create ... --language ld`. The LD rung (left rail, contact `Button`,
  coil `Lamp`, right rail) was adapted from the Editor repo's `e2e/fixtures/project-search/motor_ladder.ld`
  (tag v4.4.0); the inverted one sets the contact variant to `negated`. The Editor's LD-to-ST step
  turns them into `Lamp := Button;` and `Lamp := NOT(Button);`.
- The Editor refuses located variables with no "producer". Device pins are not accepted for the
  Runtime v4 target, so each project declares a placeholder Modbus TCP remote device
  (`devices/remote/io_sim.json`, FC2 to %IX0.0, FC15 from %QX0.0). On QNX the Modbus master
  plugin stays off; the QNX I/O plugin drives %IX0.0 and %QX0.0.

Rebuild: `"$OPENPLC_EDITOR" --cli compile editor-projects/rung_follow/rung_follow --target "OpenPLC Runtime v4"` (the Editor v4.4.0's `open-plc-editor`; see `qnx/env.sh`),
copy `generated.hpp configuration.cpp pou_MAIN.cpp generated_debug.cpp defines.h c_blocks.h` into
`programs/editor_follow/`, then `make -C qnx/nto-x86_64-o programs` (every folder here becomes
`build/programs/libplc_<folder>.so`).
