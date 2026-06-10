#!/usr/bin/env node
// Copies Kaizou-Scratch's custom extensions into scratch-vm inside node_modules,
// and patches scratch-vm/src/extension-support/extension-manager.js to register
// them. Run this after `npm install` inside scratch-gui/.
//
// Usage:
//   node scripts/install-kaizou-extensions.js
//
// Idempotent — safe to re-run.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'kaizou-extensions');
const VM = path.join(ROOT, 'scratch-gui', 'node_modules', 'scratch-vm');
const EXT_DIR = path.join(VM, 'src', 'extensions');
const MANAGER = path.join(VM, 'src', 'extension-support', 'extension-manager.js');

const EXTENSIONS = ['scratch3_html', 'scratch3_css'];

// Kaizou paint-editor overrides: the font dropdown with the "新規フォント" upload
// button + uploaded-font list. These live under node_modules/scratch-paint/src,
// which `npm install` wipes, so we keep the source of truth in kaizou-paint/ and
// re-copy it here.
const PAINT_SRC = path.join(ROOT, 'kaizou-paint');
const PAINT_DEST = path.join(ROOT, 'scratch-gui', 'node_modules', 'scratch-paint', 'src');
const PAINT_FILES = [
    path.join('containers', 'font-dropdown.jsx'),
    path.join('components', 'font-dropdown', 'font-dropdown.jsx'),
    path.join('components', 'font-dropdown', 'font-dropdown.css')
];

// scratch-svg-renderer ships a prebuilt bundle (browser field -> dist/web). Both
// the stage (via scratch-render) and costume thumbnails inline fonts through this
// bundle's inlineSvgFonts, which only knows the 7 built-in fonts. We patch it to
// also merge window.KAIZOU_FONT_FACES (base64 @font-face for uploaded fonts) so
// custom-font text rasterizes correctly on the stage and in thumbnails.
const SVG_ANCHOR = 'const FONTS = getFonts();';
const SVG_PATCH = "const FONTS = Object.assign({}, getFonts(), " +
    "(typeof window !== 'undefined' && window.KAIZOU_FONT_FACES) || {});";
// scratch-svg-renderer ships in several copies (a top-level one and a nested one
// under scratch-vm). The webpack build bundles their SOURCE inliner (font-inliner.js),
// so we patch every copy that still has the anchor. Whichever ends up in the stage /
// thumbnail render path then merges window.KAIZOU_FONT_FACES.
const SVG_INLINER_FILES = [
    path.join('scratch-svg-renderer', 'src', 'font-inliner.js'),
    path.join('scratch-svg-renderer', 'dist', 'web', 'scratch-svg-renderer.js'),
    path.join('scratch-vm', 'node_modules', 'scratch-svg-renderer', 'src', 'font-inliner.js')
].map(rel => path.join(ROOT, 'scratch-gui', 'node_modules', rel));

const ensureDir = p => fs.mkdirSync(p, {recursive: true});

const copyExt = name => {
    const from = path.join(SRC, name, 'index.js');
    const to = path.join(EXT_DIR, name, 'index.js');
    if (!fs.existsSync(from)) {
        throw new Error(`Source extension missing: ${from}`);
    }
    ensureDir(path.dirname(to));
    fs.copyFileSync(from, to);
    console.log(`  copied ${name}/index.js`);
};

const copyPaintFile = rel => {
    const from = path.join(PAINT_SRC, rel);
    const to = path.join(PAINT_DEST, rel);
    if (!fs.existsSync(from)) {
        throw new Error(`Source paint file missing: ${from}`);
    }
    ensureDir(path.dirname(to));
    fs.copyFileSync(from, to);
    console.log(`  copied paint ${rel.replace(/\\/g, '/')}`);
};

const patchSvgRenderer = () => {
    let present = 0;
    let patched = 0;
    SVG_INLINER_FILES.forEach(file => {
        if (!fs.existsSync(file)) return;
        present++;
        const short = file.split(`node_modules${path.sep}`).slice(1).join(`node_modules${path.sep}`) || file;
        let body = fs.readFileSync(file, 'utf8');
        if (body.includes('KAIZOU_FONT_FACES')) {
            console.log(`  ${short} already patched`);
            patched++;
            return;
        }
        if (!body.includes(SVG_ANCHOR)) {
            console.log(`  ${short} — anchor not found, skipped`);
            return;
        }
        body = body.replace(SVG_ANCHOR, SVG_PATCH);
        fs.writeFileSync(file, body, 'utf8');
        console.log(`  patched ${short} (custom-font inlining)`);
        patched++;
    });
    if (present === 0) {
        throw new Error('No scratch-svg-renderer copies found. Run npm install first.');
    }
    if (patched === 0) {
        throw new Error('scratch-svg-renderer inliner shape is unexpected; please patch by hand.');
    }
};

const patchManager = () => {
    if (!fs.existsSync(MANAGER)) {
        throw new Error(`Missing extension-manager.js at ${MANAGER}. Run npm install first.`);
    }
    let body = fs.readFileSync(MANAGER, 'utf8');
    if (body.includes("html: () => require('../extensions/scratch3_html')")) {
        console.log('  extension-manager.js already patched');
        return;
    }
    const marker = "gdxfor: () => require('../extensions/scratch3_gdx_for')";
    if (!body.includes(marker)) {
        throw new Error('extension-manager.js shape is unexpected; please patch by hand.');
    }
    body = body.replace(
        marker,
        `${marker},\n    // Kaizou-Scratch custom extensions\n    html: () => require('../extensions/scratch3_html'),\n    css: () => require('../extensions/scratch3_css')`
    );
    fs.writeFileSync(MANAGER, body, 'utf8');
    console.log('  patched extension-manager.js');
};

console.log('Installing Kaizou-Scratch extensions into scratch-vm...');
EXTENSIONS.forEach(copyExt);
patchManager();
console.log('Installing Kaizou-Scratch paint overrides into scratch-paint...');
PAINT_FILES.forEach(copyPaintFile);
console.log('Patching scratch-svg-renderer for custom fonts...');
patchSvgRenderer();
console.log('Done. You can now run `npm run build` inside scratch-gui/.');
