// Font config + helpers (mirrors the old server.js fonts logic).

export const FONT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB

export const FONT_TYPES = {
    ttf: {mime: 'font/ttf', format: 'truetype'},
    otf: {mime: 'font/otf', format: 'opentype'},
    woff: {mime: 'font/woff', format: 'woff'},
    woff2: {mime: 'font/woff2', format: 'woff2'}
};

export const sanitizeFamily = name => {
    let base = String(name || '').replace(/\.[a-zA-Z0-9]+$/, ''); // strip extension
    base = base.replace(/[^a-zA-Z0-9 _-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40);
    return base || 'MyFont';
};
