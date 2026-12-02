# PLC programs for the QNX trial

Each folder is one PLC program in the layout the OpenPLC Editor uploads as
`core/generated/`: `generated.hpp`, one or more `.cpp` files, `generated_debug.cpp`
and `defines.h`. The STruC++ runtime headers come from `upstream/strucpp-runtime/include`.

`main.st` is the IEC 61131-3 source. The C++ beside it is **hand-written in the shape
STruC++ v0.8.1 emits** (class `Program_MAIN : ProgramBase`, `Configuration_CONFIG0`,
`locatedVars[]`, the debug and retain tables), because STruC++ could not be run on the
build host during the 2026-12-02 trial (see the research doc). Replace these files with
real `strucpp` output once it can run; the runtime build does not change.

- `rung_follow`:   one ladder rung, `--| %IX0.0 |--( %QX0.0 )--` (lamp follows button).
- `rung_inverted`: the same rung with a normally-closed contact, `--|/ %IX0.0 |--( %QX0.0 )--`.
