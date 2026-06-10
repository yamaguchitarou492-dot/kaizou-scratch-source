import {json, sanitizeUsername} from '../../_lib/util.js';
import {verifyPassword} from '../../_lib/password.js';
import {createSessionCookie} from '../../_lib/session.js';

export async function onRequestPost({request, env}) {
    let body;
    try { body = await request.json(); } catch (_) { return json({error: 'bad json'}, 400); }
    const {username, password} = body || {};
    if (!sanitizeUsername(username || '')) return json({error: 'invalid username'}, 400);

    const key = username.toLowerCase();
    const u = await env.DB.prepare('SELECT username, password_hash FROM users WHERE username_key=?')
        .bind(key).first();
    if (!u) return json({error: 'wrong username or password'}, 401);

    const ok = await verifyPassword(password || '', u.password_hash);
    if (!ok) return json({error: 'wrong username or password'}, 401);

    const cookie = await createSessionCookie(env, {username: u.username, usernameKey: key}, request);
    return json({ok: true, username: u.username}, 200, {'Set-Cookie': cookie});
}
