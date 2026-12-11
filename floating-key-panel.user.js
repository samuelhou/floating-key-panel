// ==UserScript==
// @name         街机悬浮按钮面板（特定路由显示）
// @namespace    arcade-float-buttons
// @version      1.8
// @description  悬浮街机大按钮，可自定义单键/组合键映射，仅在指定路由显示，位置记忆，颜色跟随正文
// @match        http://192.168.1.100:1122/vue/index.html*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    /* ===================== 可自定义区域 ===================== */

    const TARGET_HASH_KEYWORD = 'chapter';

    const LAYOUT_V2   = 'v2';
    const LAYOUT_BUMP = 'bump';
    const LAYOUT_GRID = 'grid6';
    const LAYOUT_ORDER = [LAYOUT_V2, LAYOUT_BUMP, LAYOUT_GRID];

    const DEFAULT_BTN_SIZE = 80;
    const FALLBACK_TEXT_COLOR = '#000000';

    /* ======================================================== */

    const STORE_KEY = 'arcade_panel_config_v1';

    function presetButtons() {
        return {
            v2: [
                { id: 'v1', label: 'PageUp',   keys: ['PageUp'] },
                { id: 'v2', label: 'PageDown', keys: ['PageDown'] }
            ],
            bump: [
                { id: 'b1', label: '↑', keys: ['ArrowUp'] },
                { id: 'b2', label: '←', keys: ['ArrowLeft'] },
                { id: 'b3', label: '↓', keys: ['ArrowDown'] },
                { id: 'b4', label: '→', keys: ['ArrowRight'] }
            ],
            grid6: [
                { id: 'g1', label: '复制', keys: ['Ctrl', 'c'] },
                { id: 'g2', label: '↑',    keys: ['ArrowUp'] },
                { id: 'g3', label: '粘贴', keys: ['Ctrl', 'v'] },
                { id: 'g4', label: '←',    keys: ['ArrowLeft'] },
                { id: 'g5', label: '↓',    keys: ['ArrowDown'] },
                { id: 'g6', label: '→',    keys: ['ArrowRight'] }
            ]
        };
    }

    function defaultConfig() {
        return {
            layout: LAYOUT_V2,
            btnSize: DEFAULT_BTN_SIZE,
            pos: null,
            font: '',
            fontSize: '',
            textColor: '',
            buttons: presetButtons()
        };
    }

    let config = loadConfig();

    function loadConfig() {
        try {
            const raw = GM_getValue(STORE_KEY, null);
            if (!raw) return defaultConfig();
            const c = typeof raw === 'string' ? JSON.parse(raw) : raw;
            const d = defaultConfig();
            const merged = Object.assign(d, c, {
                buttons: Object.assign(d.buttons, c.buttons || {})
            });
            if (merged.layout === 'abxy') merged.layout = LAYOUT_BUMP;
            if (c.buttons && c.buttons.abxy && !c.buttons.bump) {
                merged.buttons.bump = c.buttons.abxy;
            }
            if (!merged.btnSize || merged.btnSize === 160) merged.btnSize = DEFAULT_BTN_SIZE;
            delete merged.colorMode;
            Object.keys(merged.buttons).forEach(k => {
                (merged.buttons[k] || []).forEach(b => { delete b.color; });
            });
            return merged;
        } catch (e) {
            console.warn('[街机面板] 配置读取失败，用默认', e);
            return defaultConfig();
        }
    }

    function saveConfig() {
        try { GM_setValue(STORE_KEY, JSON.stringify(config)); }
        catch (e) { console.warn('[街机面板] 配置保存失败', e); }
    }

    function resetCurrentLayoutToPreset() {
        const preset = presetButtons();
        const cur = preset[config.layout];
        if (!cur) return;
        config.buttons[config.layout] = cur.map(b => ({
            id: b.id,
            label: b.label,
            keys: b.keys.slice()
        }));
        saveConfig();
        renderPanel();
    }

    // ---------- 按键映射 ----------
    const KEY_MAP = {
        'Ctrl':  { key: 'Control', code: 'ControlLeft',  keyCode: 17 },
        'Shift': { key: 'Shift',   code: 'ShiftLeft',    keyCode: 16 },
        'Alt':   { key: 'Alt',     code: 'AltLeft',      keyCode: 18 },
        'Meta':  { key: 'Meta',    code: 'MetaLeft',     keyCode: 91 },
        'Enter': { key: 'Enter',   code: 'Enter',        keyCode: 13 },
        'Space': { key: ' ',       code: 'Space',        keyCode: 32 },
        ' ':     { key: ' ',       code: 'Space',        keyCode: 32 },
        'Tab':   { key: 'Tab',     code: 'Tab',          keyCode: 9 },
        'Escape':{ key: 'Escape',  code: 'Escape',       keyCode: 27 },
        'Backspace': { key: 'Backspace', code: 'Backspace', keyCode: 8 },
        'PageUp':   { key: 'PageUp',   code: 'PageUp',   keyCode: 33 },
        'PageDown': { key: 'PageDown', code: 'PageDown', keyCode: 34 },
        'ArrowUp':  { key: 'ArrowUp',  code: 'ArrowUp',  keyCode: 38 },
        'ArrowDown':{ key: 'ArrowDown',code: 'ArrowDown',keyCode: 40 },
        'ArrowLeft':{ key: 'ArrowLeft',code: 'ArrowLeft',keyCode: 37 },
        'ArrowRight':{key: 'ArrowRight',code:'ArrowRight',keyCode:39 },
        'Home': { key: 'Home', code: 'Home', keyCode: 36 },
        'End':  { key: 'End',  code: 'End',  keyCode: 35 },
        'Delete': { key: 'Delete', code: 'Delete', keyCode: 46 }
    };
    function keyInfo(name) {
        if (KEY_MAP[name]) return KEY_MAP[name];
        if (name.length === 1) {
            const ch = name;
            const upper = ch.toUpperCase();
            const isLetter = /^[a-z]$/i.test(ch);
            return {
                key: isLetter ? ch.toLowerCase() : ch,
                code: isLetter ? 'Key' + upper : '',
                keyCode: upper.charCodeAt(0)
            };
        }
        return { key: name, code: name, keyCode: 0 };
    }
    function eventToKeyName(e) {
        if (e.ctrlKey && e.key !== 'Control') return 'Ctrl';
        if (e.shiftKey && e.key !== 'Shift') return 'Shift';
        if (e.altKey && e.key !== 'Alt') return 'Alt';
        if (e.metaKey && e.key !== 'Meta') return 'Meta';
        if (e.key === 'Control' || e.key === 'Shift' || e.key === 'Alt' || e.key === 'Meta') return e.key;
        if (e.key === ' ') return 'Space';
        if (e.key.length === 1) return e.key;
        return e.key;
    }

    function dispatchKey(type, name) {
        const info = keyInfo(name);
        const ev = new KeyboardEvent(type, {
            key: info.key, code: info.code, keyCode: info.keyCode, which: info.keyCode,
            bubbles: true, cancelable: true, composed: true
        });
        try {
            Object.defineProperty(ev, 'keyCode', { get: () => info.keyCode });
            Object.defineProperty(ev, 'which',   { get: () => info.keyCode });
        } catch (_) {}
        const target = document.activeElement || document.body || document.documentElement;
        target.dispatchEvent(ev);
    }
    function pressKeys(keys) {
        const list = Array.isArray(keys) ? keys : [keys];
        list.forEach(k => dispatchKey('keydown', k));
        return list;
    }
    function releaseKeys(list) {
        if (!Array.isArray(list)) return;
        for (let i = list.length - 1; i >= 0; i--) dispatchKey('keyup', list[i]);
    }

    // ---------- 取正文文字颜色 ----------
    const CONTENT_SELECTORS = [
        'article', 'main', '[role="main"]',
        '.content', '#content', '.article', '#article',
        '.reader', '#reader', '.chapter', '#chapter',
        '.read-content', '.chapter-content', '.novel-content',
        '.post-content', '.entry-content'
    ];

    function isValidColor(c) {
        return c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent';
    }

    function deepestTextElement(root) {
        if (!root) return null;
        let best = null;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const t = (node.nodeValue || '').trim();
                if (!t) return NodeFilter.FILTER_REJECT;
                const p = node.parentElement;
                if (!p) return NodeFilter.FILTER_REJECT;
                const tag = p.tagName;
                if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return NodeFilter.FILTER_REJECT;
                const cs = getComputedStyle(p);
                if (cs.display === 'none' || cs.visibility === 'hidden') return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            }
        });
        let maxLen = 0;
        let node;
        while ((node = walker.nextNode())) {
            const len = (node.nodeValue || '').replace(/\s+/g, '').length;
            if (len > maxLen) {
                maxLen = len;
                best = node.parentElement;
            }
        }
        return maxLen >= 20 ? best : null;
    }

    function colorFromSelection() {
        try {
            const sel = window.getSelection();
            if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
            let node = sel.getRangeAt(0).startContainer;
            while (node && node.nodeType !== 1) node = node.parentElement;
            if (!node) return null;
            const c = getComputedStyle(node).color;
            return isValidColor(c) ? c : null;
        } catch (_) { return null; }
    }

    function getTextColor() {
        if (config.textColor && isValidColor(config.textColor)) return config.textColor;

        const selColor = colorFromSelection();
        if (selColor) return selColor;

        for (const sel of CONTENT_SELECTORS) {
            let nodes;
            try { nodes = document.querySelectorAll(sel); } catch (_) { continue; }
            for (const el of nodes) {
                const target = deepestTextElement(el);
                if (target) {
                    const c = getComputedStyle(target).color;
                    if (isValidColor(c)) return c;
                }
            }
        }

        const whole = deepestTextElement(document.body);
        if (whole) {
            const c = getComputedStyle(whole).color;
            if (isValidColor(c)) return c;
        }

        const bc = getComputedStyle(document.body).color;
        if (isValidColor(bc)) return bc;
        return FALLBACK_TEXT_COLOR;
    }

    // ---------- UI ----------
    let root, panel, handle, btnWrap;
    let pressedKeys = [];
    let lastAppliedColor = '';

    function createUI() {
        root = document.createElement('div');
        root.id = 'arcade-float-root';
        root.style.cssText = `
            position: fixed !important;
            z-index: 2147483647 !important;
            pointer-events: none !important;
            user-select: none !important;
            font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif !important;
            display: none;
        `;

        panel = document.createElement('div');
        panel.style.cssText = `
            position: relative;
            pointer-events: none !important;
            display: flex;
            flex-direction: column;
            gap: 6px;
            padding: 8px;
            border-radius: 14px;
            background: transparent;
        `;

        handle = document.createElement('div');
        handle.title = '拖动我移动面板';
        handle.style.cssText = `
            pointer-events: auto !important;
            height: 14px;
            border-radius: 7px;
            background: rgba(128,128,128,0.25);
            cursor: move;
            flex: 0 0 auto;
        `;

        btnWrap = document.createElement('div');
        btnWrap.style.cssText = `
            pointer-events: none !important;
            display: grid;
            gap: 8px;
            justify-items: center;
        `;

        panel.appendChild(handle);
        panel.appendChild(btnWrap);
        root.appendChild(panel);
        document.documentElement.appendChild(root);

        bindDrag();

        window.addEventListener('hashchange', onRouteChange);
        window.addEventListener('popstate', onRouteChange);
        const _push = history.pushState;
        history.pushState = function () {
            _push.apply(this, arguments);
            onRouteChange();
        };
        const _replace = history.replaceState;
        history.replaceState = function () {
            _replace.apply(this, arguments);
            onRouteChange();
        };
        window.addEventListener('resize', scheduleRender);

        // 监听正文 DOM 变化，节流重绘
        startObserver();
    }

    // 路由变化：立刻 + 延迟重绘（Vue 渲染可能滞后）
    function onRouteChange() {
        updateVisibility();
        scheduleRender();
        setTimeout(scheduleRender, 300);
        setTimeout(scheduleRender, 800);
    }

    // 节流重绘
    let renderTimer = null;
    function scheduleRender() {
        if (renderTimer) return;
        renderTimer = setTimeout(() => {
            renderTimer = null;
            if (root && root.style.display !== 'none') renderPanel();
        }, 200);
    }

    // MutationObserver 监听正文变化
    let observer = null;
    function startObserver() {
        if (observer) return;
        observer = new MutationObserver(() => {
            scheduleRender();
        });
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true
        });
    }

    function updateVisibility() {
        if (!root) return;
        if (!TARGET_HASH_KEYWORD) { root.style.display = 'block'; renderPanel(); return; }
        const show = location.hash.indexOf(TARGET_HASH_KEYWORD) !== -1;
        root.style.display = show ? 'block' : 'none';
        if (show) renderPanel();
    }

    function renderPanel() {
        const size = config.btnSize || DEFAULT_BTN_SIZE;
        btnWrap.innerHTML = '';

        const list = config.buttons[config.layout] || [];
        const textColor = getTextColor();

        // 颜色没变且按钮已存在时，避免无意义重建
        if (textColor === lastAppliedColor && btnWrap.children.length === list.length) {
            applyPosition();
            return;
        }
        lastAppliedColor = textColor;

        if (config.layout === LAYOUT_V2) {
            btnWrap.style.gridTemplateColumns = `${size}px`;
            btnWrap.style.gridTemplateRows = `${size}px ${size}px`;
            list.forEach(b => btnWrap.appendChild(createButton(b, size, textColor)));
        } else if (config.layout === LAYOUT_BUMP) {
            btnWrap.style.gridTemplateColumns = `repeat(3, ${size}px)`;
            btnWrap.style.gridTemplateRows = `${size}px ${size}px`;
            const slots = [
                { r: 1, c: 2, idx: 0 },
                { r: 2, c: 1, idx: 1 },
                { r: 2, c: 2, idx: 2 },
                { r: 2, c: 3, idx: 3 }
            ];
            slots.forEach(s => {
                const b = list[s.idx];
                if (!b) return;
                const el = createButton(b, size, textColor);
                el.style.gridRow = s.r;
                el.style.gridColumn = s.c;
                btnWrap.appendChild(el);
            });
        } else {
            btnWrap.style.gridTemplateColumns = `repeat(3, ${size}px)`;
            btnWrap.style.gridTemplateRows = `repeat(2, ${size}px)`;
            list.forEach(b => btnWrap.appendChild(createButton(b, size, textColor)));
        }

        applyPosition();
    }

    function createButton(b, size, textColor) {
        const el = document.createElement('div');
        el.dataset.id = b.id;
        el.textContent = b.label || '';

        let fontFamily = config.font ? `"${config.font}", -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif` : 'inherit';
        let fontSize = config.fontSize
            ? (isNaN(Number(config.fontSize)) ? config.fontSize : config.fontSize + 'px')
            : Math.max(12, Math.floor(size / 5)) + 'px';

        el.style.cssText = `
            pointer-events: auto !important;
            width: ${size}px;
            height: ${size}px;
            box-sizing: border-box;
            display: flex;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 4px;
            border-radius: ${Math.round(size / 9)}px;
            background: transparent;
            color: ${textColor};
            font-family: ${fontFamily};
            font-size: ${fontSize};
            font-weight: 600;
            cursor: pointer;
            border: 2px solid ${textColor};
            box-shadow: none;
            transition: none;
            overflow: hidden;
            word-break: break-all;
        `;

        el.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault(); e.stopPropagation();
            const keys = (config.buttons[config.layout].find(x => x.id === b.id) || {}).keys || [];
            pressedKeys = pressKeys(keys);
        });
        const upHandler = (e) => {
            if (e.button !== 0) return;
            e.preventDefault(); e.stopPropagation();
            releaseKeys(pressedKeys); pressedKeys = [];
        };
        el.addEventListener('mouseup', upHandler);
        el.addEventListener('mouseleave', () => {
            if (pressedKeys.length) { releaseKeys(pressedKeys); pressedKeys = []; }
        });
        el.addEventListener('touchstart', (e) => {
            e.preventDefault(); e.stopPropagation();
            const keys = (config.buttons[config.layout].find(x => x.id === b.id) || {}).keys || [];
            pressedKeys = pressKeys(keys);
        }, { passive: false });
        el.addEventListener('touchend', (e) => {
            e.preventDefault(); e.stopPropagation();
            releaseKeys(pressedKeys); pressedKeys = [];
        }, { passive: false });

        el.addEventListener('contextmenu', (e) => {
            e.preventDefault(); e.stopPropagation();
            openSetting(b);
        });

        return el;
    }

    function bindDrag() {
        let dragging = false, startX = 0, startY = 0, startLeft = 0, startTop = 0;
        handle.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            const r = root.getBoundingClientRect();
            dragging = true;
            startX = e.clientX; startY = e.clientY;
            startLeft = r.left; startTop = r.top;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
        function onMove(e) {
            if (!dragging) return;
            const left = startLeft + (e.clientX - startX);
            const top = startTop + (e.clientY - startY);
            const r = root.getBoundingClientRect();
            const L = Math.max(0, Math.min(left, window.innerWidth - r.width));
            const T = Math.max(0, Math.min(top, window.innerHeight - r.height));
            root.style.left = L + 'px'; root.style.top = T + 'px';
            root.style.right = 'auto'; root.style.bottom = 'auto';
        }
        function onUp() {
            dragging = false;
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            const r = root.getBoundingClientRect();
            config.pos = { left: r.left, top: r.top };
            saveConfig();
        }
    }

    function applyPosition() {
        if (config.pos) {
            root.style.left = config.pos.left + 'px';
            root.style.top = config.pos.top + 'px';
            root.style.right = 'auto';
            root.style.bottom = 'auto';
        } else {
            root.style.left = 'auto'; root.style.top = 'auto';
            root.style.right = '20px'; root.style.bottom = '20px';
        }
    }

    // ---------- 设置框 ----------
    let settingBox = null;
    function openSetting(b) {
        closeSetting();
        const current = (config.buttons[config.layout].find(x => x.id === b.id) || {});
        const keys = current.keys || [];

        const btnBase = 'height:34px;padding:0 12px;border-radius:8px;border:none;font-size:13px;font-weight:500;cursor:pointer;line-height:34px;';
        const btnPrimary = btnBase + 'background:#22c55e;color:#fff;flex:1;';
        const btnSecondary = btnBase + 'background:#3a3a3a;color:#ddd;flex:1;';
        const btnTool = btnBase + 'background:#2f3640;color:#cfe1f5;flex:1;';
        const btnWarn = btnBase + 'background:transparent;color:#f0b35a;border:1px solid #6b5330;flex:1;';
        const inputStyle = 'width:100%;box-sizing:border-box;height:32px;padding:0 10px;border-radius:8px;border:1px solid #4a4a4a;background:#2b2b2b;color:#eee;font-size:13px;outline:none;';
        const labelStyle = 'display:block;margin:0 0 6px;font-size:12px;color:#aaa;';

        settingBox = document.createElement('div');
        settingBox.style.cssText = `
            position: fixed; z-index: 2147483647; pointer-events: auto;
            left: 50%; top: 50%; transform: translate(-50%,-50%);
            width: 360px; max-height: 88vh; overflow-y: auto;
            background: #1f1f1f; color: #eee; border-radius: 12px; padding: 18px;
            font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; font-size: 13px;
            box-shadow: 0 12px 40px rgba(0,0,0,0.6);
            border: 1px solid #333;
        `;

        settingBox.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
                <div style="font-size:15px;font-weight:600;">按钮设置</div>
                <div id="arcade-close" style="cursor:pointer;color:#888;font-size:18px;line-height:1;padding:0 4px;">×</div>
            </div>

            <label style="${labelStyle}">显示文字（可留空）</label>
            <input id="arcade-label" type="text" value="${escapeHtml(b.label || '')}" style="${inputStyle}" />

            <label style="${labelStyle};margin-top:14px;">按键映射</label>
            <div id="arcade-keys-view"
                style="min-height:38px;padding:8px 10px;border:1px dashed #555;border-radius:8px;background:#262626;word-break:break-all;font-size:13px;line-height:22px;">
                ${keys.length ? keys.map(escapeHtml).join(' + ') : '<span style="color:#777;">未设置</span>'}
            </div>
            <div style="margin-top:10px;display:flex;gap:8px;">
                <button id="arcade-record" style="${btnBase}background:#3b82f6;color:#fff;flex:1;">录制按键</button>
                <button id="arcade-clear" style="${btnSecondary}">清空</button>
            </div>

            <div style="margin-top:18px;display:flex;gap:8px;">
                <button id="arcade-cancel" style="${btnSecondary}">取消</button>
                <button id="arcade-save" style="${btnPrimary}">保存</button>
            </div>

            <div style="margin-top:18px;padding-top:16px;border-top:1px solid #333;">
                <div style="font-size:13px;font-weight:600;margin-bottom:12px;color:#ccc;">全局</div>
                <label style="${labelStyle}">按钮尺寸 px（留空=80）</label>
                <input id="arcade-size" type="text" value="${escapeHtml(String(config.btnSize || ''))}" placeholder="80" style="${inputStyle}" />
                <label style="${labelStyle};margin-top:12px;">字体名（留空=默认）</label>
                <input id="arcade-font" type="text" value="${escapeHtml(config.font || '')}" placeholder="如 Microsoft YaHei" style="${inputStyle}" />
                <label style="${labelStyle};margin-top:12px;">字号（留空=自适应，可填 12 或 12px）</label>
                <input id="arcade-fontsize" type="text" value="${escapeHtml(config.fontSize || '')}" placeholder="如 12" style="${inputStyle}" />
            </div>

            <div style="margin-top:18px;padding-top:16px;border-top:1px solid #333;">
                <div style="font-size:13px;font-weight:600;margin-bottom:12px;color:#ccc;">颜色</div>
                <div style="display:flex;gap:8px;">
                    <button id="arcade-use-selection" style="${btnTool}">用选区颜色</button>
                    <button id="arcade-clear-fixed" style="${btnWarn}">清除固定色</button>
                </div>
                <div style="margin-top:8px;font-size:12px;color:#777;">当前：${config.textColor ? escapeHtml(config.textColor) : '自动'}</div>
            </div>

            <div style="margin-top:18px;padding-top:16px;border-top:1px solid #333;">
                <div style="font-size:13px;font-weight:600;margin-bottom:12px;color:#ccc;">布局与配置</div>
                <div style="display:flex;gap:8px;margin-bottom:8px;">
                    <button id="arcade-layout" style="${btnTool}">切换布局</button>
                    <button id="arcade-reset-preset" style="${btnWarn}">恢复当前布局预设</button>
                </div>
                <div style="display:flex;gap:8px;">
                    <button id="arcade-export" style="${btnTool}">导出 JSON</button>
                    <button id="arcade-import" style="${btnTool}">导入 JSON</button>
                </div>
                <input id="arcade-import-file" type="file" accept=".json,application/json" style="display:none" />
            </div>
        `;

        document.documentElement.appendChild(settingBox);

        let recordedKeys = keys.slice();
        let recording = false;
        const keysView = settingBox.querySelector('#arcade-keys-view');
        const labelInput = settingBox.querySelector('#arcade-label');
        const recordBtn = settingBox.querySelector('#arcade-record');

        function refreshKeysView() {
            keysView.innerHTML = recordedKeys.length
                ? recordedKeys.map(escapeHtml).join(' + ')
                : '<span style="color:#777;">未设置</span>';
        }
        function onRecordKey(e) {
            if (!recording) return;
            e.preventDefault(); e.stopPropagation();
            const name = eventToKeyName(e);
            if (e.type === 'keydown') {
                if (recordedKeys.indexOf(name) === -1) recordedKeys.push(name);
                refreshKeysView();
            }
            if (['Control','Shift','Alt','Meta'].indexOf(e.key) === -1) stopRecord();
        }
        function startRecord() {
            recording = true; recordedKeys = []; refreshKeysView();
            recordBtn.textContent = '录制中…（按 Esc 取消）';
            recordBtn.style.background = '#ef4444';
            window.addEventListener('keydown', onRecordKey, true);
            window.addEventListener('keyup', onRecordKey, true);
        }
        function stopRecord() {
            recording = false;
            recordBtn.textContent = '录制按键';
            recordBtn.style.background = '#3b82f6';
            window.removeEventListener('keydown', onRecordKey, true);
            window.removeEventListener('keyup', onRecordKey, true);
        }
        recordBtn.addEventListener('click', startRecord);
        settingBox.querySelector('#arcade-clear').addEventListener('click', () => {
            recordedKeys = []; refreshKeysView();
        });

        settingBox.querySelector('#arcade-close').addEventListener('click', closeSetting);
        settingBox.querySelector('#arcade-cancel').addEventListener('click', closeSetting);
        settingBox.querySelector('#arcade-save').addEventListener('click', () => {
            const target = config.buttons[config.layout].find(x => x.id === b.id);
            if (target) {
                target.label = labelInput.value;
                target.keys = recordedKeys.slice();
            }
            const sizeVal = parseInt(settingBox.querySelector('#arcade-size').value, 10);
            config.btnSize = (sizeVal && sizeVal >= 24 && sizeVal <= 400) ? sizeVal : DEFAULT_BTN_SIZE;
            config.font = settingBox.querySelector('#arcade-font').value.trim();
            config.fontSize = settingBox.querySelector('#arcade-fontsize').value.trim();
            saveConfig();
            renderPanel();
            closeSetting();
        });

        settingBox.querySelector('#arcade-layout').addEventListener('click', () => {
            const i = LAYOUT_ORDER.indexOf(config.layout);
            config.layout = LAYOUT_ORDER[(i + 1) % LAYOUT_ORDER.length];
            saveConfig();
            lastAppliedColor = '';
            renderPanel();
            closeSetting();
        });

        settingBox.querySelector('#arcade-reset-preset').addEventListener('click', () => {
            if (!confirm('将当前布局的所有按钮恢复为预设（文字和按键），确定？')) return;
            resetCurrentLayoutToPreset();
            closeSetting();
        });

        settingBox.querySelector('#arcade-use-selection').addEventListener('click', () => {
            const c = colorFromSelection();
            if (!c) {
                alert('请先在页面上用鼠标选中一段正文文字，再点此按钮');
                return;
            }
            config.textColor = c;
            saveConfig();
            lastAppliedColor = '';
            renderPanel();
            closeSetting();
        });

        settingBox.querySelector('#arcade-clear-fixed').addEventListener('click', () => {
            config.textColor = '';
            saveConfig();
            lastAppliedColor = '';
            renderPanel();
            closeSetting();
        });

        settingBox.querySelector('#arcade-export').addEventListener('click', () => {
            const data = JSON.stringify(config, null, 2);
            const blob = new Blob([data], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = 'arcade-panel-config.json'; a.click();
            URL.revokeObjectURL(url);
        });

        const fileInput = settingBox.querySelector('#arcade-import-file');
        settingBox.querySelector('#arcade-import').addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', () => {
            const f = fileInput.files && fileInput.files[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const obj = JSON.parse(reader.result);
                    const d = defaultConfig();
                    config = Object.assign(d, obj, {
                        buttons: Object.assign(d.buttons, obj.buttons || {})
                    });
                    if (config.layout === 'abxy') config.layout = LAYOUT_BUMP;
                    if (!config.btnSize) config.btnSize = DEFAULT_BTN_SIZE;
                    delete config.colorMode;
                    saveConfig();
                    lastAppliedColor = '';
                    renderPanel();
                    closeSetting();
                } catch (e) {
                    alert('导入失败：JSON 格式错误');
                }
            };
            reader.readAsText(f);
        });

        settingBox.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !recording) closeSetting();
        });
    }

    function closeSetting() {
        if (settingBox && settingBox.parentNode) settingBox.parentNode.removeChild(settingBox);
        settingBox = null;
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    function init() {
        createUI();
        renderPanel();
        updateVisibility();
        window.addEventListener('load', () => {
            setTimeout(renderPanel, 300);
            setTimeout(renderPanel, 1000);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
