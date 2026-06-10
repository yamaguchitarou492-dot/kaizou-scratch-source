import {json, sanitizeTitle} from '../../../_lib/util.js';
import {readSession} from '../../../_lib/session.js';
import {serializeMeta, getProject} from '../../../_lib/projects.js';

// GET /api/projects/:id  → metadata (+ isOwner)
export async function onRequestGet({request, env, params}) {
    const p = await getProject(env, params.id);
    if (!p) return json({error: 'not found'}, 404);
    const s = await readSession(request, env);
    const isOwner = !!(s && s.usernameKey === p.owner_key);
    if (!p.shared && !isOwner) return json({error: 'not shared'}, 403);
    return json({...serializeMeta(p), isOwner});
}

// PATCH /api/projects/:id  {title?, shared?}  → rename / share toggle
export async function onRequestPatch({request, env, params}) {
    const s = await readSession(request, env);
    if (!s) return json({error: 'auth required'}, 401);
    const p = await getProject(env, params.id);
    if (!p) return json({error: 'not found'}, 404);
    if (p.owner_key !== s.usernameKey) return json({error: 'not your project'}, 403);

    let body;
    try { body = await request.json(); } catch (_) { body = {}; }
    const title = typeof body.title === 'string' ? sanitizeTitle(body.title) : p.title;
    const shared = typeof body.shared === 'boolean' ? (body.shared ? 1 : 0) : p.shared;
    await env.DB.prepare('UPDATE projects SET title=?, shared=?, updated_at=? WHERE id=?')
        .bind(title, shared, Date.now(), params.id).run();
    return json(serializeMeta(await getProject(env, params.id)));
}

// DELETE /api/projects/:id
export async function onRequestDelete({request, env, params}) {
    const s = await readSession(request, env);
    if (!s) return json({error: 'auth required'}, 401);
    const p = await getProject(env, params.id);
    if (!p) return json({error: 'not found'}, 404);
    if (p.owner_key !== s.usernameKey) return json({error: 'not your project'}, 403);
    await env.DB.prepare('DELETE FROM projects WHERE id=?').bind(params.id).run();
    await env.KV.delete(`sb3:${params.id}`);
    await env.KV.delete(`thumb:${params.id}`);
    return json({ok: true});
}
