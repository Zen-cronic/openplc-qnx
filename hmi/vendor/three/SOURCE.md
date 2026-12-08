# three.js, vendored

Used by the 3D plant view (`hmi/plant3d.html`). Plain ES modules, loaded through the page's import map; no bundler and no build step.

| | |
|---|---|
| Package | `three` 0.187.0 (npm `latest` on 2026-12-04) |
| Source | https://registry.npmjs.org/three/-/three-0.187.0.tgz, taken with `npm pack three@0.187.0` into a scratch folder |
| Tarball sha256 | `ff540832ded0cfe919764d24a3d88f3e2a05f23303f876423e4f893841e90728` |
| Tarball integrity (registry) | `sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==`, matched |
| Licence | MIT, `LICENSE` (copied from the package) |
| Upstream | https://github.com/mrdoob/three.js |

Files copied unchanged from the package:

| File here | From the package | sha256 |
|---|---|---|
| `three.module.js` | `build/three.module.js` | `104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341` |
| `three.core.js` | `build/three.core.js` (imported by `three.module.js`) | `613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578` |
| `addons/environments/RoomEnvironment.js` | `examples/jsm/environments/RoomEnvironment.js` | `55f466192cc84298755a424c5e040345006b2ee1455589b3b54126c2ea4123f4` |
| `addons/geometries/RoundedBoxGeometry.js` | `examples/jsm/geometries/RoundedBoxGeometry.js` | `c5feab96123858ed8823c889b238dc8734adab7e760e3cfd21e7f3f2f3e348e3` |
| `addons/utils/BufferGeometryUtils.js` | `examples/jsm/utils/BufferGeometryUtils.js` | `7bda2a8ba836b2bcf67cb938d4b9e1bb5d1b1bc616817103ed858c0b58296ce7` |
| `LICENSE` | `LICENSE` | `8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc` |

To add another addon, copy it from the same tarball into `addons/` (it imports `three`, which the import map resolves) and add its row here. To update, take a new tarball the same way and replace every file and hash.
