import {json, sanitizeTitle} from '../../../_lib/util.js';
import {readSession} from '../../../_lib/session.js';
import {getProject, MAX_SB3} from '../../../_lib/projects.js';

// GET /api/projects/:id/sb3  → download the sb3 bytes
export async function onRequestGet({request, env, params}) {
    const p = await getProject(env, params.id);
    if (!p) return new Response('not found', {status: 404});
    const s = await readSession(request, env);
    const isOwner = !!(s && s.usernameKey === p.owner_key);
    if (!p.shared && !isOwner) return new Response('not shared', {status: 403});
    const data = await env.KV.get(`sb3:${params.id}`, 'arrayBuffer');
    if (!data) return new Response('file missing', {status: 404});
    return new Response(data, {
        headers: {'Content-Type': 'application/x.scratch.sb3', 'Cache-Control': 'no-store'}
    });
}

// PUT /api/projects/:id/sb3  (raw sb3 body, ?title=...)  → overwrite
export async function onRequestPut({request, env, params}) {
    const s = await readSession(request, env);
    if (!s) return json({error: 'auth required'}, 401);
    const p = await getProject(env, params.id);
    if (!p) return json({error: 'not found'}, 404);
    if (p.owner_key !== s.usernameKey) return json({error: 'not your project'}, 403);

    const buf = await request.arrayBuffer();
    if (!buf || buf.byteLength === 0) return json({error: 'empty body'}, 400);
    if (buf.byteLength > MAX_SB3) return json({error: 'project too large (max 25MB)'}, 413);

    await env.KV.put(`sb3:${params.id}`, buf);
    const titleQ = new URL(request.url).searchParams.get('title');
    const title = titleQ ? sanitizeTitle(titleQ) : p.title;
    await env.DB.prepare('UPDATE projects SET title=?, updated_at=? WHERE id=?')
        .bind(title, Date.now(), params.id).run();
    return json({id: params.id, ok: true});
}
