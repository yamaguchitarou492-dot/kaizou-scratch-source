import {json} from '../../../_lib/util.js';
import {readSession} from '../../../_lib/session.js';
import {getProject} from '../../../_lib/projects.js';

// GET /api/projects/:id/thumbnail  → png (or redirect to a default)
export async function onRequestGet({request, env, params}) {
    const data = await env.KV.get(`thumb:${params.id}`, 'arrayBuffer');
    if (!data) {
        return Response.redirect(new URL('/img/default-thumbnail.svg', request.url).toString(), 302);
    }
    return new Response(data, {
        headers: {'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=60'}
    });
}

// PUT /api/projects/:id/thumbnail  (raw png body)
export async function onRequestPut({request, env, params}) {
    const s = await readSession(request, env);
    if (!s) return json({error: 'auth required'}, 401);
    const p = await getProject(env, params.id);
    if (!p) return json({error: 'not found'}, 404);
    if (p.owner_key !== s.usernameKey) return json({error: 'not your project'}, 403);

    const buf = await request.arrayBuffer();
    if (!buf || buf.byteLength === 0) return json({error: 'empty body'}, 400);
    await env.KV.put(`thumb:${params.id}`, buf);
    await env.DB.prepare('UPDATE projects SET has_thumbnail=1, updated_at=? WHERE id=?')
        .bind(Date.now(), params.id).run();
    return json({ok: true});
}
