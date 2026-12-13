# Python on the QNX target, for OpenPLC's Modbus server

OpenPLC Runtime v4.4.0 runs its Modbus TCP server as a Python plugin (`core/src/drivers/plugins/python/modbus_slave/simple_modbus.py`, built on pymodbus). `plc_main` already embeds the SDP's Python 3.13 (`libpython3.13.so.1.0`, `qnx/common.mk`). `qnx/modbus.sh stage` puts the rest beside it on the target. Nothing here is committed except this note, the pin list and the scripts: the wheels and the SDP's files are fetched or copied into `build/` and from there to the target's `/data/plc`. Nothing is installed on the host or written into the SDP.

## From the QNX SDP 8.0 (read only, copied to the target, never committed)

| On the target | From the SDP | Why |
|---|---|---|
| `lib/python313.zip` | `target/qnx/x86_64/usr/lib/python3.13/**/*.py`, 532 modules, zipped by `qnx/modbus.sh stage` (tests, IDLE, Tk, turtledemo, ensurepip, lib2to3, pydoc_data and site-packages left out) | the standard library; one zip, because the image's `/data` has about 3000 inodes |
| `lib/python3.13/lib-dynload/*.so` | `target/qnx/x86_64/usr/lib/python3.13/lib-dynload/` (75 modules) | compiled standard modules (`_asyncio`, `_socket`, `select`, `_ctypes`, ...) |
| `lib/libffi.so.6` | `target/qnx/x86_64/usr/lib/libffi.so.6` | `_ctypes` needs it; the stock QEMU image has none, and upstream's shared plugin code imports `ctypes` |
| `bin/python3.13` | `target/qnx/x86_64/usr/bin/python3.13` | only to run upstream's tests (`qnx/modbus.sh tests`); the runtime embeds the library |

The runtime finds them through `PYTHONHOME=/data/plc`, which `qnx/line-up.sh` and `qnx/demo-sim.sh` set.

## From PyPI (pinned, hash checked)

`requirements-target.txt` lists each wheel with the sha256 PyPI publishes for it. `qnx/modbus.sh stage` asks PyPI's JSON API for the file with exactly that hash, downloads it into `build/wheels/` and checks it with `sha256sum` before unpacking. All are pure Python (`py3-none-any`). Checked against `https://pypi.org/pypi/<name>/<version>/json` on 2026-12-12.

| Wheel | sha256 | Licence | Used for | Where on the target |
|---|---|---|---|---|
| `pymodbus-3.11.2-py3-none-any.whl` | `0b446173059a881dae46753cebaab3ad72b39f7e3417a60ead394d09d0f6c8fe` | BSD-3-Clause | the Modbus server, the version upstream's `modbus_slave/requirements.txt` pins; no required dependencies | `venvs/modbus_slave/lib/python3.13/site-packages` (upstream's venv path in `plugins_default.conf`) |
| `pytest-8.3.5-py3-none-any.whl` | `c69214aa47deac29fad6c2a4f590b9c4a9fdb16a403176fe154b79c0b4d4d820` | MIT | upstream's Modbus tests only | `venvs/test/...` |
| `pluggy-1.6.0-py3-none-any.whl` | `e920276dd6813095e9377c0bc5566d94c932c33b27a3e3945d8389c374dd4746` | MIT | pytest | `venvs/test/...` |
| `iniconfig-2.1.0-py3-none-any.whl` | `9deba5723312380e77435581c6bf4935c94cbfab9b1ed33ef8d238ea168eb760` | MIT | pytest | `venvs/test/...` |
| `packaging-25.0-py3-none-any.whl` | `29572ef2b1f17581046b3a2227d5c611fb25ec70ca1ba8554b24b0e69331a484` | Apache-2.0 or BSD-2-Clause | pytest | `venvs/test/...` |

pytest 8.3.5 rather than 8.4: on Python 3.13 it needs only the three above (8.4 adds Pygments). Upstream does not pin pytest (`requirements.txt`, `pytest.ini` asks for 7.0 or later). `asyncio-mqtt`, also in upstream's `modbus_slave/requirements.txt`, is not imported by the plugin and is not taken.

## From upstream OpenPLC (pinned with the runtime, `scripts/upstream.env`)

`core/src/drivers/plugins/python/shared/` and `modbus_slave/`, and for the tests `pytest.ini` and `tests/pytest/` (`modbus_slave/`, `test_modbus_exposure_fit.py`), copied unchanged from `build/src/openplc-runtime` at v4.4.0.

To update a wheel: take the new version's sha256 from PyPI's JSON, change its line in `requirements-target.txt`, run `qnx/modbus.sh deploy`, and rerun `qnx/modbus.sh tests`.
