// Password hashing using PBKDF2 (Web Crypto) — Workers-friendly, unlike bcrypt
// which blows the free-tier 10ms CPU budget.

const ITERATIONS = 100000;
const KEYLEN = 32;
const enc = new TextEncoder();

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));

const deriveBits = async (password, salt, iterations) => {
    const key = await crypto.subtle.importKey(
        'raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']
    );
    return crypto.subtle.deriveBits(
        {name: 'PBKDF2', salt, iterations, hash: 'SHA-256'}, key, KEYLEN * 8
    );
};

export const hashPassword = async password => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const bits = await deriveBits(password, salt, ITERATIONS);
    return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(bits)}`;
};

export const verifyPassword = async (password, stored) => {
    const parts = String(stored || '').split('$');
    if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
    const iterations = parseInt(parts[1], 10);
    const salt = unb64(parts[2]);
    const expected = parts[3];
    const bits = await deriveBits(password, salt, iterations);
    const got = b64(bits);
    // constant-time-ish compare
    if (got.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
};
