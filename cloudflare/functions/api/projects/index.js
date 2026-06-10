import {json, sanitizeTitle, newId} from '../../_lib/util.js';
import {readSession} from '../../_lib/session.js';
import {serializeMeta, MAX_SB3} from '../../_lib/projects.js';

// GET /api/projects?scope=mine|shared
export async function onRequestGet({request, env}) {
    const scope = new URL(request.url).searchParams.get('scope') === 'mine' ? 'mine' : 'shared';
    let rows;
    if (scope === 'mine') {
        const s = await readSession(request, env);
        if (!s) return json({error: 'auth required'}, 401);
        rows = (await env.DB.prepare(
            'SELECT * FROM projects WHERE owner_key=? ORDER BY updated_at DESC'
        ).bind(s.usernameKey).all()).results;
    } else {
        rows = (await env.DB.prepare(
            'SELECT * FROM projects WHERE shared=1 ORDER BY updated_at DESC'
        ).all()).results;
    }
    return json({projects: rows.map(serializeMeta)});
}

// POST /api/projects  (raw sb3 body, ?title=...)  → create
export async function onRequestPost({request, env}) {
    const s = await readSession(request, env);
    if (!s) return json({error: 'auth required'}, 401);
    const buf = await request.arrayBuffer();
    if (!buf || buf.byteLength === 0) return json({error: 'empty body'}, 400);
    if (buf.byteLength > MAX_SB3) return json({error: 'project too large (max 25MB)'}, 413);

    const id = newId();
    const now = Date.now();
    const title = sanitizeTitle(new URL(request.url).searchParams.get('title'));
    await env.KV.put(`sb3:${id}`, buf);
    await env.DB.prepare(
        'INSERT INTO projects (id,title,owner,owner_key,shared,has_thumbnail,created_at,updated_at) VALUES (?,?,?,?,0,0,?,?)'
    ).bind(id, title, s.username, s.usernameKey, now, now).run();
    return json({id, ok: true});
}
