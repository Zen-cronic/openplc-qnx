[Version française](fr/third-party-programs.md)

# Other people's OpenPLC programs on the QNX port

This page documents how Latcho was tested against ten public OpenPLC programs written by other people, in a QNX 8.0 virtual machine. All ten ran with their program logic unchanged, and every checked output was right at every scan (one pass of the program). Below are the full results, how they were checked, how the ten projects were picked and the limits of the test.

Three projects compiled exactly as published, and the other seven needed a change to their project settings (not their program source). The full log is in [docs/evidence/third-party-programs-2026-12-08.txt](evidence/third-party-programs-2026-12-08.txt). You can rerun the suite with `third-party/run.sh` (about 15 minutes; requires the QNX SDP, a target and the OpenPLC Editor, as in the README).

## Results

| Program | By, licence | Language | What it controls | Project | Every output, every scan |
|---|---|---|---|---|---|
| [startup](https://github.com/Basil-Saad/openplc-ladder-logic-exercises/tree/e8527a2bdbf6eb8b9adfcf8ea5c76cf3000bdef5/openplc/exercise-09-sequential-motor-startup) | Basil Saad Alqahtani, MIT | ladder, 4 rungs | Two motors, the second 10 s after the first | I/O declared | right, 2 x 650 |
| [sorting](https://github.com/Dhruv-patel-17/Automatic-Sorting/tree/bbd119e74080bddbda14ca8d83f841cb3ae97e2a) | Dhruv Patel, MIT | ladder, 5 rungs | Sorting conveyor with a timed reject pusher | repeated globals removed | right, 5 x 1,225 |
| [garage](https://github.com/gigimcc4/PLC-yolo-garagedoor/tree/2c08ab176bb514fda83af6ca029d6fb3585cfdb3) | Jeanne McClure, MIT | ladder, 7 rungs | Garage door with limits and interlocks | I/O declared | right, 5 x 250 |
| [semaforo](https://github.com/JW-Control/jwplc-sim/tree/aaa8b12689b316507c479fec3e180fa8338122be/JWPLC_Aprende/extras/Curso_IEC_61131/3.Secuencias/09.Etapas_un_semaforo/LD) | JW Control, MIT | ladder, 18 rungs | Traffic light with a pedestrian button | I/O declared | right, 4 x 5,000 |
| [elevator](https://github.com/lfoliveira08/CyberCity/tree/69d011643f99adeeb6b909a646e7bc5bd9de0388/PLC_Logic/BSH-Elevator/BSH-Elevator-ESP32) | lfoliveira08, MIT | ladder, 9 rungs | Elevator calls and status between a SCADA screen and a controller | I/O declared | right, 9 x 260 |
| [packaging](https://github.com/nishitojha/Box-Packaging-Plant-PLC-Automation/tree/3afbf8db7b9069c1a8ccd0bd6e0b9915a394ece0) | nishitojha, MIT | ladder, 5 rungs | Box packaging: belts, filling, pusher, with a 10-minute timer | I/O declared | right, 5 x 31,250 |
| [inspection](https://github.com/Vic-Wele/label-inspection-station/tree/f1ca63df9298efa8e76d2db057e592b6f08ab94d/plc/station_plc) | Victor Emma-Wele, MIT | ladder, 2 rungs | Pass and fail lamps of a label inspection station | I/O declared | right, 2 x 65 |
| [centrifuge](https://github.com/chutrunganh/Security-on-Siemens-S7-protocol/tree/f6a77e953aa8cf53b769dd2e649f46802372d7a7/src/attacks/stuxnet_mitm_sim/plc_server_code) | Chu Trung Anh, Apache-2.0 | structured text, 26 lines | Centrifuge speed simulation with a status output | as published | right, 1 x 2,000 |
| [conveyor](https://github.com/Gattex11/IndustrialFactorySimulator/tree/93bf4581c3a0ee13c663aaa059ab499d9ad122c1/plc/programs/02_start_warning/editor_project) | Gattex11, MIT | structured text, 36 lines | Conveyor with a 3 s start warning | as published | right, 5 x 500 |
| [tank](https://github.com/mhlucyber/ot-ics-modbus-lab/tree/d6bdd5084fff1cd7d0c22c3d170a92dcf85b7d52/openPLC_DEMO1) | MH.Lu, MIT | structured text, 18 lines | Tank pump, on at 150 and off at 100 | as published | right, 2 x 110 |

Structured text is a text-based PLC programming language alongside ladder logic. The last column reports outputs x scans compared: 40 outputs and 192,115 values in total. Most values repeat the previous scan because outputs change infrequently; the evidence file lists how many scans had changes.

The **Project** column shows what it took to compile each project with OpenPLC Editor v4.4.0 for the "OpenPLC Runtime v4" target. No program source inside `pous/` (the folder holding the PLC program units) was modified, and `run.sh` verifies those files against the published copies after the build:

- **As published** (3): the project folder compiled without changes.
- **I/O declared** (6): the Editor rejects any I/O address that has no device backing it. These projects targeted another board or the Editor's simulator, or declared only part of their I/O. `third-party/adapt.py` adds one settings file defining a placeholder Modbus device with those addresses, matching how this repository's own ladder projects declare I/O.
- **Repeated globals removed** (1): the sorting project declares its addresses twice (as global variables and again inside the program), which Editor v4.4.0 rejects as "Duplicate address". `adapt.py` removes the ten unused global copies.

All seven rejections come from the OpenPLC Editor before any QNX tool runs; none is caused by QNX.

## How the check works

1. **Expected outputs committed before running.** Every expected output was worked out by reading each program's source, committed (`67ca4d6`) before running a single program, and left unedited since. For ladder programs, the drawing's contacts, coils and wires were traced directly rather than reading compiler output. All expectation files and explanations live in `third-party/cases/`.
2. **Exact per-scan recording.** A dedicated test plugin (`third-party/trace_plugin.c`, separate from the conveyor plugin) injects inputs before specific scans and records every output after every scan.
3. **Zero-tolerance verification.** `third-party/check.py` compares every output at every scan with no tolerance. OpenPLC gives scan n the timestamp n x 20 ms, so a 10 s timer must expire on one exact scan. The checker also rejects any expectation file that omits an output address the program writes.
4. **Sequential loads in one process.** All ten programs load one after another into the same `plc_main` process.
5. **Cross-check on Linux.** The same programs and input sequences also ran on the host laptop's Linux build of the same runtime as a second check on logic behavior. No timing is compared.

**Can the check fail?** To verify the checker catches real bugs, two modified copies were run with one injected fault each: making the conveyor's 3 s warning one scan longer, and removing the negation on one contact in the garage door's "up" rung. The checker failed both, catching the conveyor fault on the exact scan where it differed (4 wrong values of 2,500).

## How the programs were chosen

These selection rules were written on 2026-12-08 after listing repository and file names, and before reading, compiling or running any program.

1. **Search scope.** Public GitHub repositories found on 2026-12-08 using the repository and code searches saved in `third-party/searches.txt`. GitHub caps returned search results, so this is a broad sample rather than every repository on GitHub.
2. **Format.** The repository contains at least one OpenPLC Editor v4 project (a folder with `project.json` and `pous/`), which the Editor CLI opens directly with no manual conversion.
3. **Licence.** GitHub recognises an open-source licence for the repository and the licence file is in the repository tree.
4. **Who wrote it.** Not written by Latcho's author, not by the OpenPLC project (or a fork of its editor or runtime). Benchmark sets, generated datasets and test fixtures are excluded because they test tools rather than control a machine.
5. **What it is.** A project qualifies when:
   - its program has at least one located input (`%I`, a hardware-mapped input address) and one located output (`%Q`), so the test can drive and read it;
   - it contains no C, C++ or Python blocks (those would run native code rather than a PLC program);
   - its names, comments or README describe a real machine or process (single-instruction exercises and syntax tests are excluded);
   - it is small enough to trace every output by hand: at most 150 lines of structured text, or at most 20 rungs.
6. **One per author.** If an author has multiple qualifying projects, the one with the largest program source is selected.
7. **Mix and ordering.** Five graphical (ladder or FBD, function block diagram) and five textual, ordered alphabetically by `owner/repository`. If one group has fewer than five, the other fills the remaining slots.
8. **No swaps.** Once selected, a project stays in the table regardless of outcome.

**One change to the rule.** That same afternoon, after counting each project's `%I`, `%Q` and `%M` (internal memory) addresses and before reading any program logic or compiling anything, point 5 was updated so an input may also be a `%M` address that the program reads and never writes. Programs driven by a Modbus screen take commands through `%M` addresses, and without that rule change few textual projects would qualify. Every other rule stayed unchanged.

**What came out.** 36 licensed repositories contained an Editor v4 project. Seven fell under point 4 (OpenPLC itself, forks, benchmark sets or fixtures), 19 failed point 5, and ten passed, matching the ten-program cap in point 7 (seven ladder and three structured text). Every qualifying project was tested. [third-party/screened.tsv](../third-party/screened.tsv) lists all 36 with the reason for each decision.

## Limits

- **Small programs.** Because every expected output was traced by hand, tested programs range from 2 to 18 rungs or 18 to 36 lines. Larger programs found in the search (134 rungs, and 153 and 172 lines) were not tried.
- **Simulated inputs.** The test plugin writes OpenPLC's input image directly. Several projects talk Modbus to a machine or screen, and those external plugins are not part of this port. No field device, camera or screen was connected.
- **One input sequence per program.** Each test sequence toggles every output and exercises interlocks and timers, but does not exhaust every possible input path. The motor startup program has no stop input, so its two motors are only observed turning on.
- **Centrifuge input addresses.** The centrifuge program stores its simulated speed at an input address that OpenPLC does not copy back out, so only its status output is checked. Its setpoint initial value (1200) also sits at an input address; because OpenPLC reads inputs from the field from the initial scan, the test supplies 1200 itself.
- **Traffic light unused switch.** The traffic light declares a night switch that no rung reads; the test confirms toggling it changes nothing.
- **Virtual machine only.** All runs used `x86_64` in a QEMU virtual machine; none of these programs has run on the Raspberry Pi yet.

## Attribution

All ten programs belong to their respective authors. The test script fetches them from GitHub at the pinned commits in [third-party/programs.tsv](../third-party/programs.tsv) along with their licence files into a folder outside this repository, and none is redistributed here. The `jwplc-sim` repository is GPL-3.0, and its `REUSE.toml` licences the course folder containing this program under MIT.
