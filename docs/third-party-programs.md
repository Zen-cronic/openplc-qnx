# Other people's OpenPLC programs on the QNX port

Ten programs that other people wrote and published for OpenPLC, run on this port in a QNX 8.0 virtual machine. All ten ran with the program unchanged, and every checked output was right at every scan. Three projects compiled exactly as published; the other seven needed a change to their project settings.

Full output: [docs/evidence/third-party-programs-2026-12-08.txt](evidence/third-party-programs-2026-12-08.txt). Run it again with `third-party/run.sh` (about 15 minutes; needs the QNX SDP, a target and the OpenPLC Editor, as in the README).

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

The last column is outputs x scans compared: 40 outputs and 192,115 values in all. Most of those values repeat the scan before, because outputs change rarely; the evidence file says at how many scans they changed.

**Project** says what it took to compile the project with OpenPLC Editor v4.4.0 for the "OpenPLC Runtime v4" target. The program itself, everything in `pous/`, was never changed: `run.sh` compares it with the published files after the build.

- **As published** (3): the project folder compiled as it was.
- **I/O declared** (6): the Editor refuses an address with nothing behind it. These projects were made for another board or the Editor's simulator, or declare only part of their I/O. `third-party/adapt.py` adds one settings file, a placeholder Modbus device that lists the addresses. This repo's own ladder projects declare theirs the same way.
- **Repeated globals removed** (1): the sorting project declares its addresses twice, as global variables and again in the program, and Editor v4.4.0 refuses that ("Duplicate address"). `adapt.py` removes the ten global copies, which the program doesn't use.

None of the seven refusals has to do with QNX: they come from the Editor, before any QNX tool runs.

## How the check works

1. The expected outputs were worked out by reading the source and committed (`67ca4d6`) before any program was run. They have not been edited since. For the ladder programs that means from the drawing's own contacts, coils and wires, not from the code the Editor generates. They are in `third-party/cases/`, one file per program, with the reasons.
2. A small test plugin (`third-party/trace_plugin.c`, separate from the line's plugin) sets the inputs before a given scan and records the outputs after every scan.
3. `third-party/check.py` compares every output at every scan, with no tolerance. OpenPLC gives scan n the time n x 20 ms, so a 10 s timer has to end in one exact scan. It also refuses an expectation file that leaves out an address the program sets.
4. All ten are loaded one after another into the same `plc_main` process.
5. The same programs and inputs run on this laptop's Linux build of the same runtime, as a second look at behaviour. No timing is compared.

**Can the check fail?** Two copies with one fault each go through the same steps: the conveyor's 3 s warning made one scan longer, and one contact in the garage door's "up" rung no longer negated. The check failed both, the conveyor at exactly the one scan where it differs (4 wrong values of 2,500).

## How the programs were chosen

This rule was written on 2026-12-08, after listing repositories and file names and before reading, compiling or running any of the programs.

1. **Where I looked.** Public GitHub repositories found on 2026-12-08 with the repository and code searches listed in `third-party/searches.txt`. GitHub returns at most the first results of each search, so this is a wide sample, not every repository.
2. **Format.** The repository holds at least one project in the OpenPLC Editor v4 format: a folder with `project.json` and `pous/`. The Editor's command line opens these as they are, so nothing has to be converted by me.
3. **Licence.** GitHub recognises an open licence for the repository, and the licence file is in the tree.
4. **Who wrote it.** Not me, not the OpenPLC project (or a fork of its editor or runtime), and not another entry in this hackathon. Benchmark sets, generated datasets and another tool's test fixtures are left out: they were written to test a tool, not to run something.
5. **What it is.** A project passes the screen when
   - its program has at least one located input (`%I`) and one located output (`%Q`), so a test can drive it and read it;
   - it has no C, C++ or Python blocks: those would run someone else's native code on the target, not a PLC program;
   - its names, comments or README say what machine or process it controls (single-instruction exercises and syntax tests don't count);
   - it is small enough to work out every output by hand: at most 150 lines of structured text, or at most 20 rungs.
6. **One per author.** If several of an author's projects pass, the one with the largest program source.
7. **Which ones.** Five graphical (ladder or FBD) and five textual, each group in alphabetical order of `owner/repository`. If a group has fewer than five, the other fills up.
8. **No swaps.** Once chosen, a program stays in the table whatever happens to it.

**One change to the rule**, made the same afternoon after counting each project's `%I`, `%Q` and `%M` addresses, and before reading the programs' logic or compiling any of them. In point 5, an input may also be a memory address (`%M`) that the program reads and never writes: programs run from a Modbus screen take their commands there, and without this only a few textual projects would pass. Everything else stayed as written.

**What came out.** 36 licensed repositories had an Editor v4 project. Seven fall under point 4 (the OpenPLC project, forks, benchmark sets, fixtures), 19 fail point 5, and ten pass, which is also the limit of ten in point 7: seven ladder and three structured text. So every project that passed was tested. [third-party/screened.tsv](../third-party/screened.tsv) lists all 36 with the reason for each.

## Limits

- **Small programs.** The rule asks for programs whose every output can be worked out by hand: 2 to 18 rungs, or 18 to 36 lines. Larger ones (the search found 134 rungs, and 153 and 172 lines) were not tried.
- **Simulated inputs.** The test sets OpenPLC's input image directly. Several of these projects talk Modbus to their machine or screen, and those plugins are not part of this port. No field device, camera or screen was connected.
- **One input sequence per program.** Each sequence was written to change every output and to try the interlocks and timers, but it is not every possible sequence. The motor startup program has no stop, so its two motors are only seen turning on.
- **The centrifuge's simulated speed** is stored at an input address, which OpenPLC doesn't copy back out, so only its status output is checked. Its setpoint's initial value (1200) is at an input address too, and OpenPLC takes inputs from the field from the first scan, so the test sets 1200 itself.
- **The traffic light's night switch** is declared, but no rung reads it. The check confirms that it changes nothing.
- **x86_64 in a virtual machine.** Nothing here has run on the Raspberry Pi.

## Attribution

The programs belong to their authors. They are fetched from GitHub at the commits in [third-party/programs.tsv](../third-party/programs.tsv) with their licence files, into a folder outside this repo, and are not redistributed here. The `jwplc-sim` repository is GPL-3.0; its `REUSE.toml` puts the course folder this program comes from under MIT.
