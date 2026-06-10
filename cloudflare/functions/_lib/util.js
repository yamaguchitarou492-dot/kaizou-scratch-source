// Shared helpers for Kaizou Pages Functions.

export const json = (obj, status = 200, headers = {}) =>
    new Response(JSON.stringify(obj), {
        status,
        headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers}
    });

export const text = (body, status = 200, headers = {}) =>
    new Response(body, {status, headers});

// username: 2-24 chars of [a-zA-Z0-9_-]
export const sanitizeUsername = name => /^[a-zA-Z0-9_-]{2,24}$/.test(name || '');

export const sanitizeTitle = t =>
    (typeof t === 'string' ? t.slice(0, 80).trim() : '') || 'Untitled';

// 16 hex chars, like the old crypto.randomBytes(8).toString('hex')
export const newId = () => {
    const b = crypto.getRandomValues(new Uint8Array(8));
    return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
};

// sha256 hex of an ArrayBuffer/Uint8Array
export const sha256Hex = async bytes => {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
};
