# Other people's OpenPLC programs on the QNX port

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
