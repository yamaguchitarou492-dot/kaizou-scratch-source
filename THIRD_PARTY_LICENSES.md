# Third-party licenses

Kaizou-Scratch is built on top of several open-source projects. Their
licenses are reproduced (or pointed to) below.

| Component | Version | License | Upstream |
|-----------|---------|---------|----------|
| scratch-gui | 5.3.0 | AGPL-3.0-only | https://github.com/scratchfoundation/scratch-gui |
| **scratch-vm (TurboWarp fork)** | **2.1.46** | **MPL-2.0** | **https://github.com/TurboWarp/scratch-vm** |
| @turbowarp/json | 0.1.x | MIT | https://github.com/TurboWarp/json |
| @turbowarp/jszip | 3.11.x | MIT | https://github.com/TurboWarp/jszip |
| @turbowarp/nanolog | 0.2.x | MIT | https://github.com/TurboWarp/nanolog |
| @turbowarp/scratch-svg-renderer | 1.0.x | BSD-3-Clause | https://github.com/TurboWarp/scratch-svg-renderer |
| worker-loader | 1.1.x | MIT | https://github.com/webpack-contrib/worker-loader |
| scratch-blocks | 1.3.0 | Apache-2.0 | https://github.com/scratchfoundation/scratch-blocks |
| scratch-render | 2.2.84 | BSD-3-Clause | https://github.com/scratchfoundation/scratch-render |
| scratch-storage | 4.1.27 | BSD-3-Clause | https://github.com/scratchfoundation/scratch-storage |
| scratch-paint | 3.0.339 | BSD-3-Clause | https://github.com/scratchfoundation/scratch-paint |
| scratch-audio | 2.0.268 | BSD-3-Clause | https://github.com/scratchfoundation/scratch-audio |
| scratch-svg-renderer | 3.1.19 | BSD-3-Clause | https://github.com/scratchfoundation/scratch-svg-renderer |
| scratch-l10n | 5.0.309 | BSD-3-Clause | https://github.com/scratchfoundation/scratch-l10n |
| React | 16.14.0 | MIT | https://github.com/facebook/react |
| Redux | 3.7.2 | MIT | https://github.com/reduxjs/redux |
| react-tabs | 2.x | MIT | https://github.com/reactjs/react-tabs |
| (and many transitive dependencies) | | | see `scratch-gui/node_modules/*/LICENSE` |

## Notable license obligations

- **AGPL-3.0** (scratch-gui): if you run a modified version of this
  program over a network and let users interact with it, you must offer
  them the corresponding source code. This Kaizou-Scratch repository
  contains all sources needed to satisfy that obligation.
- **MPL-2.0** (TurboWarp's scratch-vm fork): per-file copyleft. You can
  combine MPL files with AGPL code (as we do), but any changes to the
  individual MPL-licensed files must remain MPL-2.0. The TurboWarp VM
  source sits at `scratch-gui/node_modules/scratch-vm/` (and a working
  copy at `tw-scratch-vm/`) — both have their original MPL headers
  intact. Our HTML and CSS extensions inside that tree (`extensions/scratch3_html/`,
  `extensions/scratch3_css/`) were added by Kaizou-Scratch and are
  licensed AGPL-3.0 to match the rest of this project; they don't reuse
  any MPL code.
- **Apache-2.0** (scratch-blocks): keep the NOTICE file from the upstream
  package intact in any redistribution.
- **BSD-3-Clause** (Scratch sub-packages, etc.): keep the copyright
  notice and license text in any redistribution.

## Trademarks

"Scratch" is a trademark of the Scratch Foundation. This project is
**not** affiliated with, endorsed by, or sponsored by the Scratch
Foundation or MIT. The Scratch trademark and the Scratch logo are not
used in this fork; the product name has been changed to "Kaizou-Scratch"
to avoid confusion.

## Where to find each license text

- `scratch-gui/LICENSE`  — full AGPL-3.0 text used by scratch-gui
- `scratch-gui/node_modules/scratch-vm/LICENSE` — full AGPL-3.0 text used by scratch-vm
- `scratch-gui/node_modules/<package>/LICENSE` — license text for every other dep

When in doubt, refer to the upstream project linked above for the
canonical license.
