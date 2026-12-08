# Expected outputs

One file per program, worked out by hand from the published source before the program was run.

- `in NAME ADDRESS` is something the test sets: an input (`%I`), a Modbus command (`%M`), or a `%Q` coil the program only reads.
- `out NAME ADDRESS` is something the program sets. Every `%Q` the program writes must be listed; the checker refuses a file that leaves one out.
- `at MS | changes | expected` sets inputs before the scan at that time and says what the outputs are from that scan on. An output not named keeps its last expected value. `20k` means 20 per scan since that line.
- `end MS` is where the recording stops.

The checker compares every output at every scan, with no tolerance. One scan is 20 ms in all ten programs. OpenPLC gives scan n the time n x 20 ms, so a timer that starts in one scan ends in an exact later scan.
Timers follow IEC 61131-3: `TON` turns on PT after its input rises, `TOF` turns off PT after its input falls, `TP` gives one pulse of PT and ignores its input meanwhile.
