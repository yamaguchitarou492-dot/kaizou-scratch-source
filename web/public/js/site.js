// Kaizou-Scratch shared client JS

(function () {
    'use strict';

    // -------- Loading overlay --------
    const overlay = document.createElement('div');
    overlay.className = 'kz-loading';
    overlay.innerHTML = '<div class="kz-spinner"></div><div class="kz-loading-text">読み込み中…</div>';
    document.documentElement.appendChild(overlay);

    const showLoading = (text) => {
        if (text) overlay.querySelector('.kz-loading-text').textContent = text;
        overlay.classList.add('show');
    };
    const hideLoading = () => overlay.classList.remove('show');
    window.kzLoading = {show: showLoading, hide: hideLoading};

    // Show loading on any internal link click (smooth transitions).
    document.addEventListener('click', (e) => {
        const a = e.target.closest('a');
        if (!a) return;
        if (a.target === '_blank' || a.hasAttribute('data-no-loading')) return;
        const href = a.getAttribute('href');
        if (!href) return;
        if (href.startsWith('#') || href.startsWith('javascript:')) return;
        try {
            const url = new URL(a.href, location.href);
            if (url.origin !== location.origin) return;
            // Same-page anchor or current path? skip.
            if (url.pathname === location.pathname && url.search === location.search) return;
        } catch (_) { /* ignore */ }
        showLoading();
    });

    // Hide loading on the BFCache return.
    window.addEventListener('pageshow', hideLoading);

    // -------- Header rendering --------

    window.kzRenderHeader = async function (activeKey) {
        const header = document.createElement('header');
        header.className = 'kz-header';
        header.innerHTML = `
            <a class="kz-logo" href="/" title="ホーム">
                <img src="/img/scratch-logo-red.svg" alt="Scratch">
                <span class="kz-logo-text">Kaizou</span>
            </a>
            <div class="kz-mb-divider"></div>
            <nav class="kz-mb-nav">
                <a class="kz-mb-item" href="/create" data-key="create"><img src="/img/icon--file.svg" alt=""><span>作る</span></a>
                <a class="kz-mb-item" href="/explore" data-key="explore"><img src="/img/icon--see-community.svg" alt=""><span>見る</span></a>
                <a class="kz-mb-item" href="/about" data-key="about" data-no-loading><img src="/img/icon--about.svg" alt=""><span>アイデア</span></a>
            </nav>
            <div class="kz-search"><input type="search" placeholder="さくひんをさがす"></div>
            <a class="kz-icon-btn" href="/mystuff" title="マイ作品" data-key="mystuff">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
            </a>
            <span class="kz-account-slot"></span>
        `;
        document.body.insertBefore(header, document.body.firstChild);

        if (activeKey) {
            const link = header.querySelector(`[data-key="${activeKey}"]`);
            if (link) link.classList.add('active');
        }

        const slot = header.querySelector('.kz-account-slot');
        try {
            const res = await fetch('/api/auth/me', {credentials: 'same-origin'});
            const data = await res.json();
            if (data.loggedIn) {
                const initial = (data.username[0] || '?').toUpperCase();
                slot.innerHTML = `
                    <a class="kz-account" href="/mystuff" title="${data.username}">
                        <span class="kz-avatar">${initial}</span>
                        <span>${data.username}</span>
                    </a>
                    <a class="kz-btn kz-btn-ghost" href="#" id="kz-logout-btn" style="margin-left:8px">ログアウト</a>
                `;
                slot.querySelector('#kz-logout-btn').addEventListener('click', async (e) => {
                    e.preventDefault();
                    showLoading('ログアウト中…');
                    await fetch('/api/auth/logout', {method: 'POST', credentials: 'same-origin'});
                    location.href = '/';
                });
            } else {
                slot.innerHTML = `
                    <a class="kz-btn kz-btn-ghost" href="/login">ログイン</a>
                    <a class="kz-btn" href="/register" style="margin-left:8px">登録</a>
                `;
            }
        } catch (err) {
            slot.innerHTML = `<a class="kz-btn kz-btn-ghost" href="/login">ログイン</a>`;
        }
    };

    // -------- API helpers --------

    window.kzApi = {
        async get(path) {
            const r = await fetch(path, {credentials: 'same-origin'});
            if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
            return r.json();
        },
        async json(method, path, body) {
            const r = await fetch(path, {
                method,
                credentials: 'same-origin',
                headers: {'Content-Type': 'application/json'},
                body: body ? JSON.stringify(body) : undefined
            });
            const data = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(data.error || r.statusText);
            return data;
        },
        async upload(method, path, blob) {
            const r = await fetch(path, {
                method,
                credentials: 'same-origin',
                headers: {'Content-Type': 'application/octet-stream'},
                body: blob
            });
            const data = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(data.error || r.statusText);
            return data;
        }
    };

    // -------- Format helpers --------

    window.kzFormatDate = function (ts) {
        const d = new Date(ts);
        const diff = Date.now() - ts;
        if (diff < 60_000) return '今';
        if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分前`;
        if (diff < 86400_000) return `${Math.floor(diff / 3600_000)} 時間前`;
        if (diff < 7 * 86400_000) return `${Math.floor(diff / 86400_000)} 日前`;
        return d.toLocaleDateString('ja-JP');
    };

    // Hide loading when DOM is ready (in case a page didn't trigger one).
    document.addEventListener('DOMContentLoaded', hideLoading);
})();
