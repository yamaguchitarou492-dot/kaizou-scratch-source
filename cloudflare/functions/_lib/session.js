// Stateless signed-cookie sessions (HMAC-SHA256), replacing express-session.

const COOKIE_NAME = 'kaizou_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days (seconds)
const enc = new TextEncoder();

const b64url = bytes =>
    btoa(String.fromCharCode(...new Uint8Array(bytes)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromB64url = str => {
    let s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return Uint8Array.from(atob(s), c => c.charCodeAt(0));
};

const getKey = secret =>
    crypto.subtle.importKey(
        'raw', enc.encode(secret || 'dev-insecure-secret'),
        {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']
    );

const isHttps = request => {
    try { return new URL(request.url).protocol === 'https:'; } catch (_) { return true; }
};

export const createSessionCookie = async (env, payload, request) => {
    const body = {...payload, exp: Date.now() + MAX_AGE * 1000};
    const data = b64url(enc.encode(JSON.stringify(body)));
    const key = await getKey(env.SESSION_SECRET);
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
    const token = `${data}.${b64url(sig)}`;
    const secure = isHttps(request) ? ' Secure;' : '';
    return `${COOKIE_NAME}=${token}; HttpOnly;${secure} SameSite=Lax; Path=/; Max-Age=${MAX_AGE}`;
};

export const clearSessionCookie = (request = null) => {
    const secure = (request && isHttps(request)) || !request ? ' Secure;' : '';
    return `${COOKIE_NAME}=; HttpOnly;${secure} SameSite=Lax; Path=/; Max-Age=0`;
};

export const readSession = async (request, env) => {
    const cookie = request.headers.get('Cookie') || '';
    const m = cookie.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
    if (!m) return null;
    const token = m[1];
    const dot = token.lastIndexOf('.');
    if (dot < 0) return null;
    const data = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const key = await getKey(env.SESSION_SECRET);
    let ok = false;
    try {
        ok = await crypto.subtle.verify('HMAC', key, fromB64url(sig), enc.encode(data));
    } catch (_) { return null; }
    if (!ok) return null;
    let body;
    try { body = JSON.parse(new TextDecoder().decode(fromB64url(data))); } catch (_) { return null; }
    if (!body.exp || body.exp < Date.now()) return null;
    return body; // {username, usernameKey, exp}
};
