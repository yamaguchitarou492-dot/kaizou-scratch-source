// Kaizou-Scratch editor bridge — runs inside the scratch-gui build.
// - Reads ?kaizou_project=<id> and loads that SB3 from the server.
// - Adds a floating "Kaizou に保存" button that uploads the current project back.
// - In /editor/player.html?#<sb3-url> mode, just loads the SB3 and stays in player mode.

(function () {
    'use strict';

    const SB3_MIME = 'application/x.scratch.sb3';
    const params = new URLSearchParams(location.search);
    const projectId = params.get('kaizou_project');
    const isPlayerHtml = /(^|\/)player(\.html)?$/.test(location.pathname);
    const isEmbed = params.get('embed') === '1';

    // Capture the project hash NOW, at script-parse time. The player's HashParserHOC
    // clears location.hash (via history.pushState) the moment it starts loading its
    // default project — which happens BEFORE our deferred loadFromHashURL would read
    // it. So if we wait, the hash is already gone. This bridge script runs before
    // player.js, so reading it here gets the real value.
    let initialHashUrl = '';
    try { initialHashUrl = decodeURIComponent((location.hash || '').slice(1)); } catch (_) { initialHashUrl = ''; }

    // ------------ color mode (2D / 3D / Dark) -------------------------------
    // Persisted in localStorage and applied as a class on <html> so one injected
    // stylesheet can scope every 3D / dark rule. 2D = no class = baseline default.
    const MODE_KEY = 'kz-color-mode';
    // Apply the saved mode as early as possible. The bridge is loaded with `defer`,
    // so <html> already exists here — adding the class now avoids a flash of the
    // un-themed editor before DOMContentLoaded.
    try {
        const _m = localStorage.getItem(MODE_KEY);
        if (_m === '3d' || _m === 'dark') document.documentElement.classList.add('kz-mode-' + _m);
    } catch (_) { /* ignore */ }

    // Shared state for the account widget + save button, both injected into the
    // editor menu bar's account group (see ensureSaveInjected / ensureAccountChip).
    let saveBtn = null;
    let modeSelect = null;
    let accountState = {loggedIn: false};
    // Resolves once uploaded fonts are registered. Project loads wait on this
    // (whenFontsReady) so costumes that use a custom font rasterize correctly.
    let fontsReadyPromise = Promise.resolve();

    // ------------ utilities -------------------------------------------------

    // Inject a global stylesheet that suppresses the "Coming Soon" tooltips
    // (the orange chat-bubbles) and re-enables the disabled-looking buttons.
    function installStyles () {
        const css = `
            /* Hide all react-tooltip popups (the orange "Coming Soon" bubble) */
            .__react_component_tooltip {
                display: none !important;
                visibility: hidden !important;
            }
            /* Re-enable the share button: full color + clickable */
            [class*="share-button_share-button_"] {
                background: #FCBD3D !important;
                color: white !important;
                opacity: 1 !important;
                cursor: pointer !important;
                pointer-events: auto !important;
            }
            [class*="share-button_share-button_"]:hover {
                background: #F2A23C !important;
            }
            /* Re-enable the see-project-page button */
            [class*="community-button_community-button_"] {
                opacity: 1 !important;
                cursor: pointer !important;
                pointer-events: auto !important;
            }
            /* Re-enable the file folder (mystuff) icon */
            [class*="menu-bar_mystuff-button_"],
            [class*="menu-bar_mystuff_"] {
                opacity: 1 !important;
                cursor: pointer !important;
                pointer-events: auto !important;
            }
            /* Re-enable the account chip (was the dummy "scratch-cat" control) and
               drop its placeholder cat avatar — we replace its label/behavior in JS. */
            [class*="menu-bar_account-nav-menu_"] {
                opacity: 1 !important;
                cursor: pointer !important;
                pointer-events: auto !important;
            }
            [class*="menu-bar_account-nav-menu_"] img[class*="menu-bar_profile-icon_"] {
                display: none !important;
            }
        `;
        const s = document.createElement('style');
        s.textContent = css;
        document.head.appendChild(s);
    }

    function fetchMe () {
        return fetch('/api/auth/me', {credentials: 'same-origin'})
            .then(r => r.json())
            .catch(() => ({loggedIn: false}));
    }

    function waitForVM () {
        return new Promise(resolve => {
            if (window.kaizouVM) return resolve(window.kaizouVM);
            window.onKaizouVMReady = vm => resolve(vm);
        });
    }

    function showToast (msg, kind) {
        let t = document.getElementById('kz-toast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'kz-toast';
            Object.assign(t.style, {
                position: 'fixed', bottom: '20px', left: '50%', transform: 'translateX(-50%)',
                background: '#333', color: '#fff', padding: '10px 18px', borderRadius: '6px',
                fontSize: '14px', fontFamily: 'Helvetica Neue, sans-serif', zIndex: 99999,
                boxShadow: '0 4px 14px rgba(0,0,0,0.2)', opacity: 0, transition: 'opacity .2s'
            });
            document.body.appendChild(t);
        }
        t.textContent = msg;
        t.style.background = kind === 'err' ? '#c0392b' : (kind === 'ok' ? '#2d8a4f' : '#333');
        t.style.opacity = '1';
        clearTimeout(t._timer);
        t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2400);
    }

    function showOverlay (text) {
        let o = document.getElementById('kz-overlay');
        if (!o) {
            o = document.createElement('div');
            o.id = 'kz-overlay';
            Object.assign(o.style, {
                position: 'fixed', inset: '0', background: 'rgba(255,255,255,0.85)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                gap: '14px', zIndex: 99998, fontFamily: 'Helvetica Neue, sans-serif',
                color: '#6D45B8', fontWeight: 600
            });
            o.innerHTML = `
                <div style="width:48px;height:48px;border:5px solid #F3EBFF;border-top-color:#855CD6;border-radius:50%;animation:kz-bridge-spin 0.8s linear infinite"></div>
                <div id="kz-overlay-text">${text || ''}</div>
                <style>@keyframes kz-bridge-spin{to{transform:rotate(360deg)}}</style>
            `;
            document.body.appendChild(o);
        } else {
            o.querySelector('#kz-overlay-text').textContent = text || '';
            o.style.display = 'flex';
        }
    }
    function hideOverlay () {
        const o = document.getElementById('kz-overlay');
        if (o) o.style.display = 'none';
    }

    // ------------ project loading from server -------------------------------

    function captureThumbnailPNG (vm) {
        try {
            const stage = vm.renderer && vm.renderer.canvas;
            if (!stage) return null;
            return new Promise(resolve => {
                stage.toBlob(b => resolve(b), 'image/png');
            });
        } catch (_) {
            return null;
        }
    }

    function uploadProjectAsNew (vm) {
        return vm.saveProjectSb3().then(blob => {
            const titleEl = document.querySelector('input[class*="title-field"]') ||
                document.querySelector('input[class*="ProjectTitle"]');
            const title = (titleEl && titleEl.value) || 'Untitled';
            return fetch('/api/projects?title=' + encodeURIComponent(title), {
                method: 'POST',
                credentials: 'same-origin',
                headers: {'Content-Type': SB3_MIME},
                body: blob
            }).then(async r => {
                const j = await r.json().catch(() => ({}));
                if (!r.ok) throw new Error(j.error || r.statusText);
                return j;
            });
        });
    }

    function overwriteProject (vm, id) {
        return vm.saveProjectSb3().then(blob => {
            const titleEl = document.querySelector('input[class*="title-field"]') ||
                document.querySelector('input[class*="ProjectTitle"]');
            const titleParam = titleEl ? '?title=' + encodeURIComponent(titleEl.value) : '';
            return fetch(`/api/projects/${id}/sb3${titleParam}`, {
                method: 'PUT',
                credentials: 'same-origin',
                headers: {'Content-Type': SB3_MIME},
                body: blob
            }).then(async r => {
                const j = await r.json().catch(() => ({}));
                if (!r.ok) throw new Error(j.error || r.statusText);
                return j;
            });
        });
    }

    function uploadThumbnail (vm, id) {
        const result = captureThumbnailPNG(vm);
        if (!result) return Promise.resolve();
        return Promise.resolve(result).then(blob => {
            if (!blob) return;
            return fetch(`/api/projects/${id}/thumbnail`, {
                method: 'PUT',
                credentials: 'same-origin',
                headers: {'Content-Type': 'image/png'},
                body: blob
            });
        });
    }

    // Wait (capped) for uploaded fonts to be registered before loading a project,
    // so costumes that use a custom font rasterize with the right font.
    function whenFontsReady () {
        return Promise.race([
            Promise.resolve(fontsReadyPromise).catch(() => {}),
            new Promise(resolve => setTimeout(resolve, 4000))
        ]);
    }

    function loadServerProject (vm, id) {
        showOverlay('プロジェクトを読み込み中…');
        return Promise.all([
            fetch(`/api/projects/${id}/sb3`, {credentials: 'same-origin'}).then(r => {
                if (!r.ok) throw new Error('読み込み失敗 (' + r.status + ')');
                return r.arrayBuffer();
            }),
            whenFontsReady()
        ])
            .then(([buf]) => vm.loadProject(buf))
            .then(() => {
                hideOverlay();
                showToast('プロジェクトを読み込みました', 'ok');
            })
            .catch(err => {
                hideOverlay();
                showToast('読み込み失敗: ' + err.message, 'err');
            });
    }

    function loadFromHashURL (vm) {
        const url = initialHashUrl;
        if (!url) return;
        // The player's HashParserHOC only understands a numeric #<id>, so for our
        // non-numeric hash it loads the DEFAULT project (the cat). We therefore load
        // OUR sb3 over it — and re-load it whenever the player loads a project we did
        // NOT trigger (i.e. its default), so ours reliably wins. PROJECT_LOADED is
        // emitted by vm.RUNTIME, not the vm. We also wait for uploaded fonts so
        // custom-font costumes rasterize correctly.
        const rt = vm.runtime;
        let expectingOurLoad = false;
        let overrides = 0;
        const MAX_OVERRIDES = 8;
        const loadOurs = why => {
            console.log('[kaizou-load] loadOurs(' + why + ') attempt#' + overrides + ' url=' + url);
            showOverlay('プロジェクトを読み込み中…');
            whenFontsReady()
                .then(() => fetch(url, {credentials: 'same-origin'}))
                .then(r => {
                    console.log('[kaizou-load] fetch sb3 -> HTTP ' + r.status);
                    if (!r.ok) throw new Error('読み込み失敗 (' + r.status + ')');
                    return r.arrayBuffer();
                })
                .then(buf => {
                    console.log('[kaizou-load] got sb3 bytes=' + buf.byteLength + ' -> vm.loadProject');
                    expectingOurLoad = true;
                    return vm.loadProject(buf);
                })
                .then(() => { console.log('[kaizou-load] vm.loadProject OK'); hideOverlay(); })
                .catch(err => {
                    console.error('[kaizou-load] FAILED:', err);
                    expectingOurLoad = false;
                    hideOverlay();
                    showToast('読み込み失敗: ' + err.message, 'err');
                });
        };
        if (rt && rt.on) {
            rt.on('PROJECT_LOADED', () => {
                if (expectingOurLoad) {
                    expectingOurLoad = false;
                    console.log('[kaizou-load] our project is now showing ✓');
                    hideOverlay();
                    return;
                }
                console.log('[kaizou-load] a non-ours project loaded (player default) -> override');
                if (overrides++ < MAX_OVERRIDES) loadOurs('override');
            });
        } else {
            console.warn('[kaizou-load] vm.runtime.on missing');
        }
        // Don't only wait for the default — load ours right away too.
        overrides++;
        loadOurs('initial');
    }

    // ------------ save button -----------------------------------------------

    function createSaveButton (state) {
        const btn = document.createElement('button');
        btn.id = 'kz-save-btn';
        btn.textContent = state.projectId ? 'Kaizou に上書き保存' : 'Kaizou に保存';
        // Inline pill that lives inside the menu bar's account group (injected via
        // ensureSaveInjected). It used to be a fixed overlay, but that overlapped the
        // top-right account chip we now make functional.
        Object.assign(btn.style, {
            background: '#FCBD3D', color: '#fff', border: '2px solid #E89A2F',
            padding: '5px 14px', borderRadius: '9999px', fontWeight: '700',
            fontFamily: 'Helvetica Neue, sans-serif', fontSize: '13px',
            cursor: 'pointer', margin: '0 8px', whiteSpace: 'nowrap',
            alignSelf: 'center', lineHeight: '1.4'
        });
        btn.title = 'プロジェクトを Kaizou-Scratch のサーバーに保存';
        btn.addEventListener('mouseover', () => { btn.style.filter = 'brightness(1.05)'; });
        btn.addEventListener('mouseout', () => { btn.style.filter = ''; });
        return btn;
    }

    async function attachSave (vm) {
        const me = await fetchMe();
        accountState = me;
        const state = {projectId: projectId || null, loggedIn: !!me.loggedIn};
        const btn = createSaveButton(state);
        saveBtn = btn;
        ensureSaveInjected();

        if (!state.loggedIn) {
            btn.textContent = 'ログインして保存';
            btn.style.background = '#9e9e9e';
            btn.style.borderColor = '#7a7a7a';
            btn.title = 'Kaizou-Scratch にプロジェクトを保存するにはログインが必要です。\nローカル保存は ファイル → コンピューターに保存する から可能。';
            btn.addEventListener('click', () => {
                location.href = '/login' + nextParam();
            });
            return;
        }

        btn.addEventListener('click', async () => {
            btn.disabled = true;
            const oldText = btn.textContent;
            btn.textContent = '保存中…';
            try {
                let id;
                if (state.projectId) {
                    const result = await overwriteProject(vm, state.projectId);
                    id = result.id;
                } else {
                    const result = await uploadProjectAsNew(vm);
                    id = result.id;
                    state.projectId = id;
                    btn.textContent = 'Kaizou に上書き保存';
                    // Update URL so reload keeps the same project.
                    const newURL = new URL(location.href);
                    newURL.searchParams.set('kaizou_project', id);
                    history.replaceState(null, '', newURL.toString());
                }
                // try to update thumbnail (non-fatal)
                uploadThumbnail(vm, id).catch(() => {});
                showToast('保存しました ✓', 'ok');
            } catch (err) {
                showToast('保存失敗: ' + err.message, 'err');
            } finally {
                btn.disabled = false;
                if (btn.textContent === '保存中…') btn.textContent = oldText;
            }
        });
    }

    // ------------ override built-in "Coming Soon" buttons --------------------

    function hijackButton (el, handler) {
        if (!el || el.dataset.kaizouHijacked) return;
        el.dataset.kaizouHijacked = '1';
        // Strip any disabled / coming-soon styling
        el.classList.remove('disabled');
        el.style.pointerEvents = 'auto';
        el.style.opacity = '1';
        el.style.cursor = 'pointer';
        // Capture-phase listener wins over React's tooltip
        el.addEventListener('click', e => {
            e.preventDefault();
            e.stopImmediatePropagation();
            handler(e);
        }, true);
    }

    // The tooltip ancestor swallows the real button. We bypass it by hijacking
    // both the wrapper and the inner button.
    function killToolTipWrapping (innerEl) {
        let n = innerEl;
        for (let i = 0; i < 6 && n; i++) {
            // Tooltip components add a hover/title behavior; we just disable pointer-events
            // on tooltip popups but keep clicks on the button itself working.
            if (n.getAttribute && /tooltip/i.test(n.className || '')) {
                n.style.pointerEvents = 'auto';
                n.title = '';
                // Also disable any sibling absolutely-positioned tooltip popup.
                Array.from(n.children).forEach(c => {
                    if (c !== innerEl && c.getElementsByTagName && c.getElementsByTagName('div').length === 0) {
                        // skip
                    }
                    if (c !== innerEl && /tooltip/i.test(c.className || '')) {
                        c.style.display = 'none';
                    }
                });
            }
            n = n.parentElement;
        }
    }

    function findShareButton () {
        // Production CSS Modules use kebab-case: `share-button_share-button_<hash>`.
        return document.querySelector('[class*="share-button_share-button_"]');
    }
    function findCommunityButton () {
        return document.querySelector('[class*="community-button_community-button_"]');
    }
    function findMyStuffLink () {
        // Look for the rendered <div> wrapping the mystuff icon.
        const wrap = document.querySelector('[class*="menu-bar_mystuff-button_"]');
        if (wrap) {
            // Climb to the nearest <a> if any, else return the div itself.
            let n = wrap;
            for (let i = 0; i < 4 && n; i++) {
                if (n.tagName === 'A') return n;
                n = n.parentElement;
            }
            return wrap;
        }
        // Fallback: SVG/PNG icon match.
        const img = document.querySelector('img[src*="mystuff"]');
        return img ? img.parentElement : null;
    }

    // ------------ account widget + save button (in the menu bar) ------------

    function nextParam () {
        return '?next=' + encodeURIComponent(location.pathname + location.search);
    }

    function doLogout () {
        fetch('/api/auth/logout', {method: 'POST', credentials: 'same-origin'})
            .catch(() => {})
            .then(() => location.reload());
    }

    function findAccountGroup () {
        return document.querySelector('[class*="menu-bar_account-info-group_"]');
    }

    // Keep the save pill mounted at the left of the menu bar's account group.
    // React may re-render and detach it, so this runs on every poll tick.
    function ensureSaveInjected () {
        if (!saveBtn) return;
        const group = findAccountGroup();
        if (group && !group.contains(saveBtn)) {
            group.insertBefore(saveBtn, group.firstChild);
        }
    }

    // ------------ color-mode selector (2D / 3D / ダーク) ---------------------

    function getMode () {
        try { return localStorage.getItem(MODE_KEY) || '2d'; } catch (_) { return '2d'; }
    }
    function setMode (m) {
        try { localStorage.setItem(MODE_KEY, m); } catch (_) { /* ignore */ }
    }
    // Toggle the scope classes on <html>; the injected stylesheet does the rest.
    function applyMode (m) {
        setMode(m);
        const el = document.documentElement;
        el.classList.toggle('kz-mode-3d', m === '3d');
        el.classList.toggle('kz-mode-dark', m === 'dark');
        if (modeSelect) modeSelect.value = m;
    }

    function createModeSelect () {
        const sel = document.createElement('select');
        sel.id = 'kz-mode-select';
        sel.title = 'ブロックの見た目（カラーモード）';
        [['2d', '2D'], ['3d', '3D'], ['dark', 'ダーク']].forEach(pair => {
            const opt = document.createElement('option');
            opt.value = pair[0];
            opt.textContent = pair[1];
            sel.appendChild(opt);
        });
        Object.assign(sel.style, {
            margin: '0 8px', alignSelf: 'center',
            fontFamily: 'Helvetica Neue, sans-serif', fontSize: '13px', fontWeight: '700',
            padding: '4px 10px', borderRadius: '9999px',
            border: '2px solid #E89A2F', background: '#fff', color: '#575E75', cursor: 'pointer'
        });
        sel.value = getMode();
        sel.addEventListener('change', e => applyMode(e.target.value));
        return sel;
    }

    // Keep the selector mounted in the menu bar's account group (React re-renders
    // detach injected nodes, so the 1s poll re-inserts it). Mirrors ensureSaveInjected.
    function ensureModeInjected () {
        if (!modeSelect) return;
        const group = findAccountGroup();
        if (group && !group.contains(modeSelect)) {
            group.insertBefore(modeSelect, group.firstChild);
        }
        modeSelect.value = getMode();
    }

    // One stylesheet holding all 3D + Dark rules, scoped by the <html> class.
    // Switching modes only toggles the class — no rule churn / re-injection.
    function installModeStyles () {
        const css = `
            /* ---- 3D: clear, legible depth (top-level block stacks only) ----
               Filter on the GROUP, not the path: Blockly mutates the path's
               filter attribute for the run/replace glow, and owns the group's
               transform — so a CSS filter on the group never conflicts. Scoping
               to direct children of the canvas avoids muddy nested shadows and
               keeps the run-glow working. */
            html.kz-mode-3d .blocklyBlockCanvas > .blocklyDraggable {
                filter:
                    drop-shadow(0 1px 0 rgba(0, 0, 0, 0.22))
                    drop-shadow(0 2px 0 rgba(0, 0, 0, 0.16))
                    drop-shadow(0 4px 6px rgba(0, 0, 0, 0.30));
            }

            /* ---- Dark: recolor the Blockly workspace + the GUI chrome ----
               Block fills keep their bright category colors (readable on dark),
               so block text is left untouched for legibility. */
            html.kz-mode-dark .blocklySvg { background-color: #1e1e24 !important; }
            html.kz-mode-dark .blocklyMainBackground {
                fill: #1e1e24 !important;
                stroke: #3a3a44 !important;
            }
            html.kz-mode-dark .blocklyFlyoutBackground { fill: #121212 !important; }
            html.kz-mode-dark .blocklyToolboxDiv,
            html.kz-mode-dark .scratchCategoryMenu { background-color: #121212 !important; }
            /* GUI chrome — CSS-module classes (substring match survives the hash) */
            html.kz-mode-dark [class*="menu-bar_menu-bar_"] { background-color: #2a2a33 !important; }
            html.kz-mode-dark [class*="gui_blocks-wrapper_"] { background-color: #1e1e24 !important; }
            html.kz-mode-dark [class*="sprite-selector_sprite-selector_"],
            html.kz-mode-dark [class*="target-pane_target-pane_"] {
                background-color: #252530 !important;
                color: rgba(255, 255, 255, 0.85) !important;
            }
            html.kz-mode-dark [class*="gui_tabs_"] [class*="gui_tab_"] {
                background-color: #2a2a33 !important;
                color: rgba(255, 255, 255, 0.8) !important;
            }
        `;
        const s = document.createElement('style');
        s.id = 'kz-mode-styles';
        s.textContent = css;
        document.head.appendChild(s);
    }

    // Turn the dummy "scratch-cat" coming-soon chip into a real account control.
    // We reuse the existing React node (no injected node to be reconciled away),
    // re-applying its label/handler each tick.
    function ensureAccountChip () {
        const chip = document.querySelector('[class*="menu-bar_account-nav-menu_"]');
        if (!chip) return;
        const loggedIn = accountState && accountState.loggedIn;
        const label = loggedIn ? accountState.username : 'ログイン';
        let span = chip.querySelector('span');
        if (!span) {
            span = document.createElement('span');
            chip.insertBefore(span, chip.firstChild);
        }
        if (span.textContent !== label) span.textContent = label;
        if (!chip.dataset.kzAccount) {
            chip.dataset.kzAccount = '1';
            chip.style.cursor = 'pointer';
            // Capture phase so we win over the coming-soon tooltip wrapper.
            chip.addEventListener('click', e => {
                e.preventDefault();
                e.stopImmediatePropagation();
                toggleAccountMenu(chip);
            }, true);
        }
    }

    function toggleAccountMenu (chip) {
        const existing = document.getElementById('kz-account-menu');
        if (existing) { existing.remove(); return; }

        const rect = chip.getBoundingClientRect();
        const menu = document.createElement('div');
        menu.id = 'kz-account-menu';
        Object.assign(menu.style, {
            position: 'fixed', top: (rect.bottom + 2) + 'px',
            right: Math.max(4, window.innerWidth - rect.right) + 'px',
            minWidth: '170px', background: '#fff', color: '#575E75',
            borderRadius: '0 0 8px 8px', boxShadow: '0 3px 12px rgba(0,0,0,0.25)',
            overflow: 'hidden', zIndex: 99999,
            fontFamily: 'Helvetica Neue, sans-serif', fontSize: '14px', fontWeight: '400'
        });

        const items = (accountState && accountState.loggedIn) ? [
            ['マイ作品', () => { autoSaveThenGo('/mystuff'); }],
            ['ログアウト', doLogout]
        ] : [
            ['ログイン', () => { location.href = '/login' + nextParam(); }],
            ['新規登録', () => { location.href = '/register' + nextParam(); }]
        ];
        items.forEach(pair => {
            const it = document.createElement('div');
            it.textContent = pair[0];
            Object.assign(it.style, {padding: '10px 16px', cursor: 'pointer', whiteSpace: 'nowrap'});
            it.addEventListener('mouseover', () => { it.style.background = '#E9F1FC'; });
            it.addEventListener('mouseout', () => { it.style.background = ''; });
            it.addEventListener('click', ev => { ev.stopPropagation(); menu.remove(); pair[1](); });
            menu.appendChild(it);
        });
        document.body.appendChild(menu);

        // Close when clicking anywhere outside the menu/chip.
        setTimeout(() => {
            const onDoc = ev => {
                if (!menu.contains(ev.target) && ev.target !== chip && !chip.contains(ev.target)) {
                    menu.remove();
                    document.removeEventListener('click', onDoc, true);
                }
            };
            document.addEventListener('click', onDoc, true);
        }, 0);
    }

    // ------------ custom fonts (uploaded from the paint editor) -------------
    // The "新規フォント" upload UI lives in the paint editor's font dropdown
    // (scratch-paint, compiled into the editor bundle). This bridge owns the
    // shared pieces that dropdown calls: registering uploaded fonts into
    // document.fonts so paper.js renders them, and the Scratch-styled
    // "cat crashed" error popup. Both are exposed on window.kaizouFonts.

    const FONT_MAX_BYTES = 2 * 1024 * 1024; // keep in sync with server.js
    const FONT_CRASH_DETAIL = 'フォントの容量が越えています。圧縮をするか別のフォントで試してください。';

    // A Scratch-styled modal card (white, rounded, colored header bar, white ✕).
    function kzModalShell (opts) {
        const overlay = document.createElement('div');
        Object.assign(overlay.style, {
            position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100000,
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif'
        });
        const card = document.createElement('div');
        Object.assign(card.style, {
            background: '#fff', borderRadius: '8px', width: opts.width || '480px',
            maxWidth: '92vw', maxHeight: '86vh', overflow: 'hidden',
            boxShadow: '0 0 0 4px rgba(0,0,0,0.15), 0 8px 30px rgba(0,0,0,0.3)',
            display: 'flex', flexDirection: 'column'
        });
        const header = document.createElement('div');
        Object.assign(header.style, {
            background: opts.headerColor || '#855CD6', color: '#fff',
            padding: '12px 16px', display: 'flex', alignItems: 'center',
            justifyContent: 'space-between', fontWeight: '700', fontSize: '15px'
        });
        const h = document.createElement('div');
        h.textContent = opts.title || '';
        const x = document.createElement('div');
        x.textContent = '✕';
        Object.assign(x.style, {
            cursor: 'pointer', fontSize: '16px', lineHeight: '1',
            padding: '2px 7px', borderRadius: '4px'
        });
        x.addEventListener('mouseover', () => { x.style.background = 'rgba(255,255,255,0.25)'; });
        x.addEventListener('mouseout', () => { x.style.background = ''; });
        x.addEventListener('click', () => overlay.remove());
        header.appendChild(h);
        header.appendChild(x);
        const bodyEl = document.createElement('div');
        Object.assign(bodyEl.style, {padding: '16px', overflow: 'auto'});
        card.appendChild(header);
        card.appendChild(bodyEl);
        overlay.appendChild(card);
        overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
        return {overlay, card, header, bodyEl};
    }

    // The "cat crashed" error popup, with an expandable technical detail.
    function showCatCrash (detail) {
        const {overlay, bodyEl} = kzModalShell({title: 'エラー', headerColor: '#E2562A', width: '440px'});
        bodyEl.style.textAlign = 'center';
        bodyEl.innerHTML =
            '<div style="font-size:54px;line-height:1;margin:6px 0 10px;">🙀</div>' +
            '<div style="font-weight:700;color:#575E75;font-size:18px;margin-bottom:6px;">あらまぁ。</div>' +
            '<div style="color:#575E75;font-size:15px;line-height:1.6;margin-bottom:16px;">キャットの容量がクラッシュしたようだ</div>' +
            '<button id="kz-crash-detail-btn" style="background:#fff;border:1px solid #E2562A;color:#E2562A;border-radius:9999px;padding:7px 16px;font-weight:700;font-size:13px;cursor:pointer;">詳細を表示する</button>' +
            '<div id="kz-crash-detail" style="display:none;margin-top:14px;background:#FDECE7;border:1px solid #F5C4B4;border-radius:8px;padding:12px 14px;color:#A5371A;font-size:13px;line-height:1.7;text-align:left;"></div>';
        document.body.appendChild(overlay);
        const btn = bodyEl.querySelector('#kz-crash-detail-btn');
        const det = bodyEl.querySelector('#kz-crash-detail');
        det.textContent = detail || FONT_CRASH_DETAIL;
        btn.addEventListener('click', () => {
            const isOpen = det.style.display !== 'none';
            det.style.display = isOpen ? 'none' : 'block';
            btn.textContent = isOpen ? '詳細を表示する' : '詳細をかくす';
        });
    }

    const registeredFonts = new Set();
    const FONT_FORMAT_MIME = {truetype: 'font/ttf', opentype: 'font/otf', woff: 'font/woff', woff2: 'font/woff2'};

    // chunked base64 — fonts can be up to ~2 MB, too big for a single fromCharCode(...)
    function abToBase64 (buffer) {
        const bytes = new Uint8Array(buffer);
        let bin = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(bin);
    }

    // Register an uploaded font (idempotent) in BOTH places it's needed:
    //  (1) document.fonts — paper.js and the paint editor's text overlay render it live;
    //  (2) window.KAIZOU_FONT_FACES — a base64 @font-face that the patched
    //      scratch-svg-renderer inlines into rasterized SVGs, so the same font also
    //      renders on the STAGE (green flag) and in costume thumbnails.
    function registerFont (family, hash, format) {
        if (!family || !hash) return Promise.resolve();
        if (registeredFonts.has(family)) return Promise.resolve();
        registeredFonts.add(family);
        return fetch(`/api/fonts/${hash}`, {credentials: 'same-origin'})
            .then(r => r.arrayBuffer())
            .then(buf => {
                const mime = FONT_FORMAT_MIME[format] || 'font/ttf';
                const dataUri = `data:${mime};charset=utf-8;base64,${abToBase64(buf)}`;
                window.KAIZOU_FONT_FACES = window.KAIZOU_FONT_FACES || {};
                window.KAIZOU_FONT_FACES[family] =
                    `@font-face {font-family: "${family}";src: url("${dataUri}");}`;
                try {
                    const ff = new FontFace(family, `url(${dataUri})`);
                    ff.load().then(loaded => { document.fonts.add(loaded); }).catch(() => {});
                } catch (_) { /* ignore */ }
            })
            .catch(() => { registeredFonts.delete(family); });
    }

    // Fetch the shared font list and register every font, so previously-uploaded
    // fonts render even before the paint font dropdown is opened.
    function registerAllFonts () {
        return fetch('/api/fonts', {credentials: 'same-origin'})
            .then(r => r.json())
            .then(j => Promise.all(((j && j.fonts) || []).map(f => registerFont(f.family, f.hash, f.format))))
            .catch(() => { /* fonts are optional */ });
    }

    // Exposed for the paint editor's font dropdown (scratch-paint, rebuilt).
    window.kaizouFonts = {
        register: registerFont,
        registerAll: registerAllFonts,
        showCatCrash: showCatCrash,
        toast: showToast,
        MAX_BYTES: FONT_MAX_BYTES,
        CRASH_DETAIL: FONT_CRASH_DETAIL
    };

    function hijackComingSoonButtons () {
        // React may unmount/remount the menu bar (e.g. on rerender), which strips our
        // dataset.kaizouHijacked marker. Keep polling forever instead of stopping.
        const tick = () => {
            const share = findShareButton();
            const community = findCommunityButton();
            const mystuff = findMyStuffLink();
            if (share) hijackButton(share, doShare);
            if (community) hijackButton(community, doViewProjectPage);
            if (mystuff) hijackButton(mystuff, () => { autoSaveThenGo('/mystuff'); });
            ensureSaveInjected();
            ensureModeInjected();
            ensureAccountChip();
        };
        tick();
        setInterval(tick, 1000);
    }

    // Save the CURRENT project state: overwrite if it already has an id, otherwise
    // create a new project. Returns the id (or null if not logged in). This is what
    // makes "leave the editor → auto-save" work, so projects always show up after.
    async function autoSaveCurrent (label) {
        const me = (accountState && accountState.loggedIn) ? accountState : await fetchMe();
        accountState = me;
        if (!me.loggedIn) return null;
        const vm = await waitForVM();
        let id = currentProjectIdFromURL();
        showOverlay((label || '保存') + '中…');
        try {
            if (id) {
                await overwriteProject(vm, id);
            } else {
                const result = await uploadProjectAsNew(vm);
                id = result.id;
                const newURL = new URL(location.href);
                newURL.searchParams.set('kaizou_project', id);
                history.replaceState(null, '', newURL.toString());
            }
            uploadThumbnail(vm, id).catch(() => {});
            return id;
        } catch (err) {
            showToast('自動保存に失敗: ' + err.message, 'err');
            return id || null;
        } finally {
            hideOverlay();
        }
    }

    // Auto-save the current project, then navigate away (used when leaving the
    // editor for マイ作品 / other pages). If logged out, just navigates and lets the
    // target page handle its own auth.
    async function autoSaveThenGo (url) {
        try { await autoSaveCurrent('保存'); } catch (_) { /* navigate anyway */ }
        location.href = url;
    }

    // Like autoSaveCurrent, but prompts login when logged out — used by the
    // share / view-project actions that need an owned, saved project.
    async function ensureProjectSaved (label) {
        const id = await autoSaveCurrent(label);
        if (!id) {
            const me = (accountState && accountState.loggedIn) ? accountState : await fetchMe();
            if (!me.loggedIn) {
                showToast('ログインが必要です', 'err');
                setTimeout(() => { location.href = '/login' + nextParam(); }, 600);
            }
        }
        return id;
    }

    function currentProjectIdFromURL () {
        return new URLSearchParams(location.search).get('kaizou_project');
    }

    async function doShare () {
        const id = await ensureProjectSaved('保存して共有');
        if (!id) return;
        showOverlay('共有中…');
        try {
            await fetch(`/api/projects/${id}`, {
                method: 'PATCH',
                credentials: 'same-origin',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({shared: true})
            }).then(async r => {
                const j = await r.json().catch(() => ({}));
                if (!r.ok) throw new Error(j.error || r.statusText);
            });
            showToast('共有しました ✓ — 見るタブに表示されます', 'ok');
        } catch (err) {
            showToast('共有失敗: ' + err.message, 'err');
        } finally {
            hideOverlay();
        }
    }

    async function doViewProjectPage () {
        const id = await ensureProjectSaved('保存');
        if (!id) return;
        location.href = '/projects/' + id;
    }

    // ------------ boot ------------------------------------------------------

    // Runtime defaults — JIT compiler stays ON (that's the whole point of using TW VM),
    // but Turbo Mode is OFF (user request) so scripts respect the 30fps redraw cadence.
    // Override via URL: ?turbo=1 enables turbo mode, ?nojit=1 disables the compiler.
    function applySpeedups (vm) {
        const q = new URLSearchParams(location.search);
        const turbo = q.get('turbo') === '1';
        const noJit = q.get('nojit') === '1';
        try {
            if (typeof vm.setCompilerOptions === 'function') {
                vm.setCompilerOptions({enabled: !noJit, warpTimer: false});
            }
            if (typeof vm.setTurboMode === 'function') vm.setTurboMode(turbo);
            // 60fps stage updates (Scratch defaults to 30).
            if (typeof vm.setFramerate === 'function') vm.setFramerate(60);
            // Lift per-runtime limits (clone cap, sound length, etc.).
            if (typeof vm.setRuntimeOptions === 'function') {
                vm.setRuntimeOptions({
                    maxClones: Infinity,
                    miscLimits: false,
                    fencing: true
                });
            } else if (vm.runtime) {
                try { vm.runtime.runtimeOptions = Object.assign({}, vm.runtime.runtimeOptions, {
                    maxClones: Infinity,
                    miscLimits: false,
                    fencing: true
                }); } catch (_) { /* ignore */ }
            }
            console.log(`[kaizou] runtime ready (JIT ${noJit ? 'OFF' : 'on'}, turbo ${turbo ? 'on' : 'OFF'}, 60fps, no clone limit)`);
        } catch (err) {
            console.warn('[kaizou] speedup setup failed:', err);
        }
    }

    // Fix for blockly/scratch-blocks layout bug: after an extension is added, the
    // variables/lists category flyout sometimes renders all its blocks stacked at
    // y=0 (overlapping). Forcing a resize event makes scratch-blocks recompute
    // its bounds and re-lay-out the flyout correctly.
    function fixToolboxAfterExtension (vm) {
        // The REAL fix lives in scratch-gui's Blocks container: updateToolbox() now forces
        // an svgResize + flyout reflow after mutating the toolbox, and the extensions defer
        // their load event to a microtask. This is a belt-and-suspenders safety net that
        // calls the refresh hook the Blocks component exposes on window.
        // (window.Blockly is never set in scratch-gui, so the old path here was dead code.)
        const repaint = () => {
            try {
                if (typeof window.kaizouRefreshToolbox === 'function') {
                    window.kaizouRefreshToolbox();
                } else {
                    window.dispatchEvent(new Event('resize'));
                }
            } catch (_) { /* ignore */ }
        };

        const onExt = () => {
            requestAnimationFrame(repaint);
            setTimeout(repaint, 100);
            setTimeout(repaint, 400);
        };

        if (vm.on) vm.on('EXTENSION_ADDED', onExt);
        if (vm.runtime && vm.runtime.on) {
            vm.runtime.on('KAIZOU_HTML_LOADED', onExt);
            vm.runtime.on('KAIZOU_CSS_LOADED', onExt);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        installStyles();
        installModeStyles();
        // Register all uploaded fonts up front so paper.js can render them and so
        // custom-font costumes rasterize; project loads wait on this (whenFontsReady).
        fontsReadyPromise = registerAllFonts();
        // Clean embed (/projects/<id>/embed -> player.html?embed=1): just the player,
        // hide the "See inside" button so it's a tidy shareable stage.
        if (isPlayerHtml && isEmbed) {
            document.documentElement.classList.add('kz-embed');
            const hideSeeInside = () => {
                const btns = document.querySelectorAll('button');
                for (let i = 0; i < btns.length; i++) {
                    if ((btns[i].textContent || '').trim() === 'See inside') {
                        btns[i].style.display = 'none';
                    }
                }
            };
            hideSeeInside();
            setInterval(hideSeeInside, 1000);
        }
        waitForVM().then(vm => {
            applySpeedups(vm);
            fixToolboxAfterExtension(vm);
            // Load project from server if requested.
            if (projectId) {
                loadServerProject(vm, projectId);
            } else if (isPlayerHtml && initialHashUrl) {
                loadFromHashURL(vm);
            }
            // Don't show the save button or hijack buttons on the player page.
            if (!isPlayerHtml) {
                attachSave(vm);
                hijackComingSoonButtons();
                modeSelect = createModeSelect();
                ensureModeInjected();
                applyMode(getMode());
            }
        });
    });
})();
