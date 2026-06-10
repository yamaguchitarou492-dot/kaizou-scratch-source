import {FONT_TYPES} from '../../_lib/fonts.js';

// GET /api/fonts/:hash → serve the font bytes (used by @font-face in previews)
export async function onRequestGet({env, params}) {
    const f = await env.DB.prepare('SELECT ext FROM fonts WHERE hash=?').bind(params.hash).first();
    if (!f) return new Response('not found', {status: 404});
    const data = await env.KV.get(`font:${params.hash}`, 'arrayBuffer');
    if (!data) return new Response('file missing', {status: 404});
    const mime = (FONT_TYPES[f.ext] && FONT_TYPES[f.ext].mime) || 'application/octet-stream';
    return new Response(data, {
        headers: {
            'Content-Type': mime,
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=31536000, immutable'
        }
    });
}
