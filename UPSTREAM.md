# Vendored upstream sources

| Path | Upstream | Ref | Commit | Licence |
|---|---|---|---|---|
| `upstream/openplc-runtime/` | https://github.com/Autonomy-Logic/openplc-runtime | tag `v4.4.0` | `4bae93003c001e04c1116d1149bdfac87add184a` (2026-11-25) | GPL-3.0-only, dual-licensed with a commercial licence (see its LICENSING.md) |

The first commit is the unmodified upstream tree (without `.git`). QNX port changes are separate commits on top.
| `upstream/strucpp-runtime/include/` | https://github.com/Autonomy-Logic/strucpp (`src/runtime/include`) | `main` = release `v0.8.1` (the version OpenPLC Editor v4.4.0 pins in `binary-versions.json`) | `8221b679f78dc1f625203ecbbbeaa54a02c32a47` (2026-11-27) | GPL-3.0 with the STruC++ runtime exception (`COPYING.RUNTIME`) |

The STruC++ runtime headers are what the Editor ships inside every `program.zip` under `core/generated/strucpp_runtime/include/`.
