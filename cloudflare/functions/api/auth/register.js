import {json, sanitizeUsername} from '../../_lib/util.js';
import {hashPassword} from '../../_lib/password.js';
import {createSessionCookie} from '../../_lib/session.js';

export async function onRequestPost({request, env}) {
    let body;
    try { body = await request.json(); } catch (_) { return json({error: 'bad json'}, 400); }
    const {username, password} = body || {};
    if (!sanitizeUsername(username)) {
        return json({error: 'username must be 2-24 chars, [a-zA-Z0-9_-]'}, 400);
    }
    if (!password || password.length < 4) {
        return json({error: 'password must be at least 4 chars'}, 400);
    }
    const key = username.toLowerCase();
    const existing = await env.DB.prepare('SELECT username_key FROM users WHERE username_key=?')
        .bind(key).first();
    if (existing) return json({error: 'username taken'}, 409);

    const hash = await hashPassword(password);
    await env.DB.prepare(
        'INSERT INTO users (username_key, username, password_hash, created_at) VALUES (?,?,?,?)'
    ).bind(key, username, hash, Date.now()).run();

    const cookie = await createSessionCookie(env, {username, usernameKey: key}, request);
    return json({ok: true, username}, 200, {'Set-Cookie': cookie});
}
