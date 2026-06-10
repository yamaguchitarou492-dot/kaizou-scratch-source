# Kaizou-Scratch

A modified ("kaizou") version of **Scratch 3.0** that adds:

- **HTML extension** — drag visual blocks to build a web page. When the
  extension is loaded, a new **HTML tab** appears next to Code / Costumes
  / Sounds, with a live preview and a one-click `Download HTML` button.
- **CSS extension** — drag blocks to style your page. Adds a **CSS tab**
  with preview and `Download CSS`.
- **Multi-language block names** — the HTML/CSS block labels switch
  automatically with the editor's UI language. Supported: **English /
  日本語 / 中文**.

> Trademark / license note: "Scratch" is a trademark of the Scratch
> Foundation; this fork is **not** affiliated with, endorsed by, or
> sponsored by them. See `LICENSE` (AGPL-3.0) and
> `THIRD_PARTY_LICENSES.md` for details.

## Directory layout

```
kaizou-scratch/
├── scratch-gui/                 # fork of scratchfoundation/scratch-gui (AGPL-3.0)
│   ├── src/                     # our modifications live here
│   │   ├── reducers/
│   │   │   ├── editor-tab.js          # +HTML_TAB_INDEX, +CSS_TAB_INDEX
│   │   │   ├── kaizou-extensions.js   # new reducer
│   │   │   └── gui.js                 # wires reducer in
│   │   ├── components/
│   │   │   ├── kaizou-html-tab/       # HTML tab component (preview + download)
│   │   │   ├── kaizou-css-tab/        # CSS tab component (preview + download)
│   │   │   └── gui/gui.{jsx,css}      # adds two extra <Tab>/<TabPanel>
│   │   ├── containers/gui.jsx         # listens to VM EXTENSION_ADDED & kaizou events
│   │   └── lib/libraries/extensions/
│   │       ├── index.jsx              # +HTML, +CSS entries
│   │       ├── html/{html,html-small}.svg
│   │       └── css/{css,css-small}.svg
│   ├── node_modules/scratch-vm/src/
│   │   ├── extensions/
│   │   │   ├── scratch3_html/index.js # new extension (HTML blocks)
│   │   │   └── scratch3_css/index.js  # new extension (CSS blocks)
│   │   └── extension-support/extension-manager.js  # registers html, css
│   └── build/                   # output of `npm run build` (served by server.js)
├── server.js                    # tiny zero-deps Node static server
├── LICENSE                      # AGPL-3.0
├── THIRD_PARTY_LICENSES.md
└── README.md
```

## Quick start

You need **Node.js 18+** and a one-time `npm install` inside `scratch-gui/`.

```powershell
# from kaizou-scratch/scratch-gui
npm install --legacy-peer-deps
cd ..
node scripts/install-kaizou-extensions.js   # injects HTML/CSS extensions into node_modules/scratch-vm
cd scratch-gui
npm run build                                # ~10s incremental, ~60s cold; emits scratch-gui/build/

# back to kaizou-scratch
cd ..
node server.js                               # serves at http://localhost:8601
```

> The HTML/CSS extensions live at `kaizou-extensions/`. `npm install`
> wipes our changes inside `node_modules/`, so run
> `node scripts/install-kaizou-extensions.js` after every fresh install.
> The script is idempotent.

Open <http://localhost:8601/> in a browser. The first load takes a few
seconds (the bundle is ~26 MB).

### Trying the new extensions

1. In the editor, click the blue **Add Extension** button (bottom-left).
2. Pick **HTML** — an `HTML` tab appears in the top tab row.
3. Drag a few blocks like *add heading*, *add paragraph*, then click the
   green flag to run.
4. Switch to the **HTML** tab to see the live preview and download `.html`.
5. Repeat with the **CSS** extension if you want to style your page.

Block labels change automatically when you change the editor language
via the language menu (globe icon).

## Exposing the server publicly via Cloudflare Tunnel

The user-requested deployment uses **Cloudflare Quick Tunnel** — no
account, no login, gives you a random `*.trycloudflare.com` URL that
forwards to your local port.

1. Install `cloudflared` once (see https://github.com/cloudflare/cloudflared/releases).
   On Windows, the easiest path:
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```
2. Start the local server:
   ```powershell
   node server.js
   ```
3. In a second terminal, start the tunnel:
   ```powershell
   cloudflared tunnel --url http://localhost:8601
   ```
4. Cloudflared prints a `https://<random>.trycloudflare.com` URL.
   Share that URL with anyone — they hit your `node server.js` through
   Cloudflare's network. No port-forwarding, no public IP needed.

Stop the tunnel with `Ctrl+C`. The random URL is single-use; it changes
each time you start the tunnel.

> **AGPL reminder:** because you're running modified software over a
> network and letting people interact with it, you must make the
> corresponding source available. The whole `kaizou-scratch/` repo is
> that source — point users to it, e.g. via a footer link.

## License

AGPL-3.0-only. See `LICENSE` and `THIRD_PARTY_LICENSES.md`.
