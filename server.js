// Kaizou-Scratch — web app server
// AGPL-3.0-only (derived from scratch-gui / scratch-vm)

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const bcrypt = require('bcryptjs');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const THUMBS_DIR = path.join(DATA_DIR, 'thumbnails');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PROJECTS_INDEX = path.join(DATA_DIR, 'projects.json');
const FONTS_DIR = path.join(DATA_DIR, 'fonts');
const FONTS_INDEX = path.join(DATA_DIR, 'fonts.json');
const WEB_DIR = path.join(ROOT, 'web', 'public');
const EDITOR_DIR = path.join(ROOT, 'scratch-gui', 'build');

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8601;
const HOST = process.env.HOST || '0.0.0.0';

// --- tiny JSON store ---------------------------------------------------------

const ensure = (file, defaultValue) => {
    if (!fs.existsSync(file)) {
        fs.mkdirSync(path.dirname(file), {recursive: true});
        fs.writeFileSync(file, JSON.stringify(defaultValue, null, 2));
    }
};
ensure(USERS_FILE, {});
ensure(PROJECTS_INDEX, {});
ensure(FONTS_INDEX, {});
fs.mkdirSync(PROJECTS_DIR, {recursive: true});
fs.mkdirSync(THUMBS_DIR, {recursive: true});
fs.mkdirSync(FONTS_DIR, {recursive: true});

const readJSON = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJSON = (file, obj) => {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
    fs.renameSync(tmp, file);
};

const loadUsers = () => readJSON(USERS_FILE);
const saveUsers = u => writeJSON(USERS_FILE, u);
const loadIndex = () => readJSON(PROJECTS_INDEX);
const saveIndex = i => writeJSON(PROJECTS_INDEX, i);
const loadFonts = () => readJSON(FONTS_INDEX);
const saveFonts = f => writeJSON(FONTS_INDEX, f);

const newId = () => crypto.randomBytes(8).toString('hex');

// --- fonts config ------------------------------------------------------------
// Uploaded fonts are shared by everyone and stored on disk (data/fonts), keyed
// by the sha256 of their bytes so an identical re-upload is de-duplicated.
const FONT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB — anything bigger trips the "cat crashed" error
const FONT_TYPES = {
    ttf: {mime: 'font/ttf', format: 'truetype'},
    otf: {mime: 'font/otf', format: 'opentype'},
    woff: {mime: 'font/woff', format: 'woff'},
    woff2: {mime: 'font/woff2', format: 'woff2'}
};
const sanitizeFamily = name => {
    let base = String(name || '').replace(/\.[a-zA-Z0-9]+$/, ''); // strip extension
    base = base.replace(/[^a-zA-Z0-9 _-]/g, '').trim().replace(/\s+/g, '-')
        .slice(0, 40);
    return base || 'MyFont';
};

// --- app ---------------------------------------------------------------------

const app = express();

// gzip/brotli compression — the editor bundle is ~26 MB raw, ~5–6 MB compressed.
// The default filter skips already-compressed types (png, mp3, etc).
app.use(compression({
    level: 6,
    threshold: 1024
}));

app.use(cookieParser());

// Persist the session secret so restarting the server does NOT log everyone out.
// (A fresh random secret on every boot invalidates all existing login cookies.)
const SESSION_SECRET_FILE = path.join(DATA_DIR, '.session-secret');
const sessionSecret = (() => {
    if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
    try {
        const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
        if (existing) return existing;
    } catch (_) { /* not created yet */ }
    const generated = crypto.randomBytes(32).toString('hex');
    try { fs.writeFileSync(SESSION_SECRET_FILE, generated, {mode: 0o600}); } catch (_) { /* ignore */ }
    return generated;
})();

app.use(session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 * 30}
}));

// JSON parsing for normal API; raw for sb3 upload + thumbnail upload
const isBinaryUpload = req => {
    if (req.method !== 'PUT' && req.method !== 'POST') return false;
    // POST /api/projects                         (new project sb3)
    // PUT  /api/projects/<id>/sb3                (overwrite sb3)
    // PUT  /api/projects/<id>/thumbnail          (png thumbnail)
    if (req.path === '/api/projects' && req.method === 'POST') return true;
    if (req.path === '/api/fonts' && req.method === 'POST') return true;
    if (/^\/api\/projects\/[^/]+\/(sb3|thumbnail)$/.test(req.path) && req.method === 'PUT') return true;
    return false;
};

app.use((req, res, next) => {
    if (isBinaryUpload(req)) return next();
    express.json({limit: '1mb'})(req, res, next);
});

// --- helpers -----------------------------------------------------------------

const requireAuth = (req, res, next) => {
    if (!req.session || !req.session.username) {
        return res.status(401).json({error: 'auth required'});
    }
    next();
};

const sanitizeUsername = name => /^[a-zA-Z0-9_-]{2,24}$/.test(name || '');
const sanitizeTitle = t => (typeof t === 'string' ? t.slice(0, 80).trim() : '') || 'Untitled';

const collectStreamToBuffer = req => new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    const MAX = 30 * 1024 * 1024; // 30 MB cap per project
    req.on('data', c => {
        total += c.length;
        if (total > MAX) {
            req.destroy();
            reject(new Error('payload too large'));
            return;
        }
        chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
});

// --- auth API ----------------------------------------------------------------

app.post('/api/auth/register', async (req, res) => {
    const {username, password} = req.body || {};
    if (!sanitizeUsername(username)) {
        return res.status(400).json({error: 'username must be 2-24 chars, [a-zA-Z0-9_-]'});
    }
    if (!password || password.length < 4) {
        return res.status(400).json({error: 'password must be at least 4 chars'});
    }
    const users = loadUsers();
    const key = username.toLowerCase();
    if (users[key]) return res.status(409).json({error: 'username taken'});
    const hash = await bcrypt.hash(password, 10);
    users[key] = {
        username,
        passwordHash: hash,
        createdAt: Date.now()
    };
    saveUsers(users);
    req.session.username = username;
    req.session.usernameKey = key;
    res.json({ok: true, username});
});

app.post('/api/auth/login', async (req, res) => {
    const {username, password} = req.body || {};
    if (!sanitizeUsername(username || '')) return res.status(400).json({error: 'invalid username'});
    const users = loadUsers();
    const key = username.toLowerCase();
    const u = users[key];
    if (!u) return res.status(401).json({error: 'wrong username or password'});
    const ok = await bcrypt.compare(password || '', u.passwordHash);
    if (!ok) return res.status(401).json({error: 'wrong username or password'});
    req.session.username = u.username;
    req.session.usernameKey = key;
    res.json({ok: true, username: u.username});
});

app.post('/api/auth/logout', (req, res) => {
    req.session.destroy(() => res.json({ok: true}));
});

app.get('/api/auth/me', (req, res) => {
    if (req.session && req.session.username) {
        return res.json({loggedIn: true, username: req.session.username});
    }
    res.json({loggedIn: false});
});

// --- projects API ------------------------------------------------------------

// list projects (own or shared)
app.get('/api/projects', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const scope = req.query.scope === 'mine' ? 'mine' : 'shared';
    const index = loadIndex();
    let entries = Object.values(index);
    if (scope === 'mine') {
        if (!req.session.usernameKey) return res.status(401).json({error: 'auth required'});
        entries = entries.filter(p => p.ownerKey === req.session.usernameKey);
    } else {
        entries = entries.filter(p => p.shared);
    }
    entries.sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({projects: entries.map(serializeMeta)});
});

const serializeMeta = p => ({
    id: p.id,
    title: p.title,
    owner: p.owner,
    shared: !!p.shared,
    hasThumbnail: !!p.hasThumbnail,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt
});

// get project metadata
app.get('/api/projects/:id', (req, res) => {
    const index = loadIndex();
    const p = index[req.params.id];
    if (!p) return res.status(404).json({error: 'not found'});
    const isOwner = req.session.usernameKey === p.ownerKey;
    if (!p.shared && !isOwner) return res.status(403).json({error: 'not shared'});
    res.json(Object.assign(serializeMeta(p), {isOwner}));
});

// download project SB3
app.get('/api/projects/:id/sb3', (req, res) => {
    const index = loadIndex();
    const p = index[req.params.id];
    if (!p) return res.status(404).send('not found');
    const isOwner = req.session.usernameKey === p.ownerKey;
    if (!p.shared && !isOwner) return res.status(403).send('not shared');
    const file = path.join(PROJECTS_DIR, `${p.id}.sb3`);
    if (!fs.existsSync(file)) return res.status(404).send('file missing');
    res.setHeader('Content-Type', 'application/x.scratch.sb3');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(file).pipe(res);
});

// create a new project (returns id; body is raw sb3)
app.post('/api/projects', requireAuth, async (req, res) => {
    try {
        const buf = await collectStreamToBuffer(req);
        if (buf.length === 0) return res.status(400).json({error: 'empty body'});
        const id = newId();
        fs.writeFileSync(path.join(PROJECTS_DIR, `${id}.sb3`), buf);
        const index = loadIndex();
        const title = sanitizeTitle(req.query.title);
        index[id] = {
            id,
            title,
            owner: req.session.username,
            ownerKey: req.session.usernameKey,
            shared: false,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            hasThumbnail: false
        };
        saveIndex(index);
        res.json({id, ok: true});
    } catch (err) {
        res.status(400).json({error: err.message || 'upload failed'});
    }
});

// overwrite an existing project's sb3 (body is raw sb3)
app.put('/api/projects/:id/sb3', requireAuth, async (req, res) => {
    const index = loadIndex();
    const p = index[req.params.id];
    if (!p) return res.status(404).json({error: 'not found'});
    if (p.ownerKey !== req.session.usernameKey) {
        return res.status(403).json({error: 'not your project'});
    }
    try {
        const buf = await collectStreamToBuffer(req);
        if (buf.length === 0) return res.status(400).json({error: 'empty body'});
        fs.writeFileSync(path.join(PROJECTS_DIR, `${p.id}.sb3`), buf);
        if (req.query.title) p.title = sanitizeTitle(req.query.title);
        p.updatedAt = Date.now();
        saveIndex(index);
        res.json({id: p.id, ok: true});
    } catch (err) {
        res.status(400).json({error: err.message || 'upload failed'});
    }
});

// rename a project
app.patch('/api/projects/:id', requireAuth, (req, res) => {
    const index = loadIndex();
    const p = index[req.params.id];
    if (!p) return res.status(404).json({error: 'not found'});
    if (p.ownerKey !== req.session.usernameKey) {
        return res.status(403).json({error: 'not your project'});
    }
    if (typeof req.body.title === 'string') p.title = sanitizeTitle(req.body.title);
    if (typeof req.body.shared === 'boolean') p.shared = req.body.shared;
    p.updatedAt = Date.now();
    saveIndex(index);
    res.json(serializeMeta(p));
});

// delete a project
app.delete('/api/projects/:id', requireAuth, (req, res) => {
    const index = loadIndex();
    const p = index[req.params.id];
    if (!p) return res.status(404).json({error: 'not found'});
    if (p.ownerKey !== req.session.usernameKey) {
        return res.status(403).json({error: 'not your project'});
    }
    delete index[req.params.id];
    saveIndex(index);
    const file = path.join(PROJECTS_DIR, `${p.id}.sb3`);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    const thumb = path.join(THUMBS_DIR, `${p.id}.png`);
    if (fs.existsSync(thumb)) fs.unlinkSync(thumb);
    res.json({ok: true});
});

// thumbnail upload (PNG body)
app.put('/api/projects/:id/thumbnail', requireAuth, async (req, res) => {
    const index = loadIndex();
    const p = index[req.params.id];
    if (!p) return res.status(404).json({error: 'not found'});
    if (p.ownerKey !== req.session.usernameKey) {
        return res.status(403).json({error: 'not your project'});
    }
    try {
        const buf = await collectStreamToBuffer(req);
        fs.writeFileSync(path.join(THUMBS_DIR, `${p.id}.png`), buf);
        p.hasThumbnail = true;
        p.updatedAt = Date.now();
        saveIndex(index);
        res.json({ok: true});
    } catch (err) {
        res.status(400).json({error: err.message});
    }
});

app.get('/api/projects/:id/thumbnail', (req, res) => {
    const file = path.join(THUMBS_DIR, `${req.params.id}.png`);
    if (!fs.existsSync(file)) {
        return res.redirect('/img/default-thumbnail.svg');
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=60');
    fs.createReadStream(file).pipe(res);
});

// --- fonts API ---------------------------------------------------------------

// Reads the raw upload, aborting early (with a flagged error) once it crosses the
// font size cap so we can return the precise "too large" response.
const collectFontBuffer = req => new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', c => {
        total += c.length;
        if (total > FONT_MAX_BYTES) {
            req.destroy();
            const e = new Error('font too large');
            e.tooLarge = true;
            reject(e);
            return;
        }
        chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
});

// upload a font (raw binary body; ?ext=ttf|otf|woff|woff2 &name=<original filename>)
app.post('/api/fonts', requireAuth, async (req, res) => {
    const ext = String(req.query.ext || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!FONT_TYPES[ext]) {
        return res.status(400).json({error: 'unsupported font type', code: 'FONT_TYPE'});
    }
    let buf;
    try {
        buf = await collectFontBuffer(req);
    } catch (err) {
        if (err.tooLarge) {
            return res.status(413).json({
                error: 'font too large', code: 'FONT_TOO_LARGE', limit: FONT_MAX_BYTES
            });
        }
        return res.status(400).json({error: err.message || 'upload failed'});
    }
    if (!buf || buf.length === 0) return res.status(400).json({error: 'empty body'});

    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    const fonts = loadFonts();
    if (fonts[hash]) {
        // identical bytes already on disk → reuse it (de-dup)
        const ex = fonts[hash];
        return res.json({ok: true, deduped: true, hash, family: ex.family, format: ex.format, ext: ex.ext});
    }

    // pick a unique, CSS-safe family name
    let family = sanitizeFamily(req.query.name);
    const taken = new Set(Object.values(fonts).map(f => f.family.toLowerCase()));
    if (taken.has(family.toLowerCase())) {
        let n = 2;
        while (taken.has(`${family}-${n}`.toLowerCase())) n++;
        family = `${family}-${n}`;
    }

    fs.writeFileSync(path.join(FONTS_DIR, `${hash}.${ext}`), buf);
    fonts[hash] = {
        hash, family, ext, format: FONT_TYPES[ext].format,
        size: buf.length, uploader: req.session.username, createdAt: Date.now()
    };
    saveFonts(fonts);
    res.json({ok: true, deduped: false, hash, family, format: FONT_TYPES[ext].format, ext});
});

// list all (shared) fonts
app.get('/api/fonts', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fonts = loadFonts();
    res.json({fonts: Object.values(fonts)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(f => ({hash: f.hash, family: f.family, ext: f.ext, format: f.format, size: f.size}))});
});

// serve a font file (used by @font-face in previews)
app.get('/api/fonts/:hash', (req, res) => {
    const fonts = loadFonts();
    const f = fonts[req.params.hash];
    if (!f) return res.status(404).send('not found');
    const file = path.join(FONTS_DIR, `${f.hash}.${f.ext}`);
    if (!fs.existsSync(file)) return res.status(404).send('file missing');
    res.setHeader('Content-Type', (FONT_TYPES[f.ext] && FONT_TYPES[f.ext].mime) || 'application/octet-stream');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(file).pipe(res);
});

// --- editor (mounted as static under /editor) --------------------------------

const HASHED_CHUNK = /[.-][0-9a-f]{8,}\.(?:js|css|svg|png|woff2?|wav|mp3)$/i;

app.use('/editor', express.static(EDITOR_DIR, {
    setHeaders: (res, file) => {
        if (file.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
        } else if (HASHED_CHUNK.test(file)) {
            // chunks/*.<hash>.js, fingerprinted assets — safe to cache for a year.
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (file.endsWith('.js') || file.endsWith('.css')) {
            // Unhashed bundles (gui.js, player.js etc.) — use ETag.
            res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
        } else {
            // Static images, fonts, sb3 helpers — cache aggressively.
            res.setHeader('Cache-Control', 'public, max-age=86400');
        }
    }
}));

// --- site routes -------------------------------------------------------------

// Page routes — these all serve static HTML and let the client fetch data.
const pages = {
    '/': 'home.html',
    '/explore': 'explore.html',
    '/mystuff': 'mystuff.html',
    '/login': 'login.html',
    '/register': 'register.html',
    '/projects/:id': 'project.html',
    '/projects/:id/embed': 'embed.html',
    '/create': 'create.html'
};

for (const [route, file] of Object.entries(pages)) {
    app.get(route, (req, res) => res.sendFile(path.join(WEB_DIR, file)));
}

// static site assets
app.use(express.static(WEB_DIR, {
    setHeaders: (res, file) => {
        if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    }
}));

// SPA-ish fallback for unknown GETs → home
app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (req.path.startsWith('/api/')) return res.status(404).json({error: 'not found'});
    res.sendFile(path.join(WEB_DIR, 'home.html'));
});

// --- start -------------------------------------------------------------------

app.listen(PORT, HOST, () => {
    const lines = [
        '',
        '╔══════════════════════════════════════════════════════════════════╗',
        '║              Kaizou-Scratch web app is running                   ║',
        '╚══════════════════════════════════════════════════════════════════╝',
        '',
        `  Local:    http://localhost:${PORT}/`,
        `  Editor:   http://localhost:${PORT}/editor/`,
        '',
        '  Data:    ' + DATA_DIR,
        '',
        '  To publish:  cloudflared tunnel --url http://localhost:' + PORT,
        ''
    ];
    console.log(lines.join('\n'));
});
