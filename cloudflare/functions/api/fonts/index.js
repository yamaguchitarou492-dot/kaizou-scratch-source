import {json, sha256Hex} from '../../_lib/util.js';
import {readSession} from '../../_lib/session.js';
import {FONT_MAX_BYTES, FONT_TYPES, sanitizeFamily} from '../../_lib/fonts.js';

// GET /api/fonts → list all (shared) fonts
export async function onRequestGet({env}) {
    const rows = (await env.DB.prepare(
        'SELECT hash, family, ext, format, size FROM fonts ORDER BY created_at DESC'
    ).all()).results;
    return json({fonts: rows});
}

// POST /api/fonts  (raw font body, ?ext=ttf|otf|woff|woff2 &name=<filename>)
export async function onRequestPost({request, env}) {
    const s = await readSession(request, env);
    if (!s) return json({error: 'auth required'}, 401);

    const url = new URL(request.url);
    const ext = String(url.searchParams.get('ext') || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!FONT_TYPES[ext]) {
        return json({error: 'unsupported font type', code: 'FONT_TYPE'}, 400);
    }

    const buf = await request.arrayBuffer();
    if (!buf || buf.byteLength === 0) return json({error: 'empty body'}, 400);
    if (buf.byteLength > FONT_MAX_BYTES) {
        return json({error: 'font too large', code: 'FONT_TOO_LARGE', limit: FONT_MAX_BYTES}, 413);
    }

    const hash = await sha256Hex(buf);
    const existing = await env.DB.prepare('SELECT * FROM fonts WHERE hash=?').bind(hash).first();
    if (existing) {
        // identical bytes already stored → reuse (de-dup)
        return json({ok: true, deduped: true, hash, family: existing.family, format: existing.format, ext: existing.ext});
    }

    // pick a unique, CSS-safe family name
    let family = sanitizeFamily(url.searchParams.get('name'));
    const taken = new Set((await env.DB.prepare('SELECT family FROM fonts').all())
        .results.map(f => f.family.toLowerCase()));
    if (taken.has(family.toLowerCase())) {
        let n = 2;
        while (taken.has(`${family}-${n}`.toLowerCase())) n++;
        family = `${family}-${n}`;
    }

    await env.KV.put(`font:${hash}`, buf);
    await env.DB.prepare(
        'INSERT INTO fonts (hash, family, ext, format, size, uploader, created_at) VALUES (?,?,?,?,?,?,?)'
    ).bind(hash, family, ext, FONT_TYPES[ext].format, buf.byteLength, s.username, Date.now()).run();

    return json({ok: true, deduped: false, hash, family, format: FONT_TYPES[ext].format, ext});
}
