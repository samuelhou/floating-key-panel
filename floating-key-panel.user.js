// ==UserScript==
// @name         街机悬浮按钮面板（特定路由显示）
// @namespace    arcade-float-buttons
// @version      1.9.1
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
    const MIN_BTN_SIZE = 24;
    const MAX_BTN_SIZE = 400;
    const FALLBACK_TEXT_COLOR = '#000000';

    /* ======================================================== */

    const STORE_KEY = 'arcade_panel_config_v1';

    const LAYOUT_META = {
        [LAYOUT_V2]:   { label: '双键',   description: '上下两个大按钮' },
        [LAYOUT_BUMP]: { label: '凸字形', description: '上方一个，下方三个' },
        [LAYOUT_GRID]: { label: '两行三列', description: '两行三列共六个按钮' }
    };

    const TAB_ORDER = ['button', 'appearance', 'layout'];

    // 浏览器按字体族名匹配系统字体。Word 等程序常展示带字重、字形、简繁覆盖
    // 或字符集后缀的全名，例如「方正金陵 Bold」「方正新楷体_GBK」；这些后缀会
    // 在解析时逐级去掉，作为候选族名。
    const FONT_SUFFIX_TOKENS = new Set([
        'thin', 'hairline', 'extralight', 'ultralight', 'light', 'semilight',
        'regular', 'normal', 'roman', 'book', 'medium', 'demibold', 'semibold',
        'bold', 'extrabold', 'ultrabold', 'black', 'heavy',
        'italic', 'oblique', 'condensed', 'narrow', 'wide', 'expanded',
        'extra', 'semi', 'demi', 'ultra', 'b', 'r', 'l', 'm', 'u',
        '常规', '中等', '粗体', '细体', '中粗', '中细', '特粗', '特细', '标准',
        '简繁', '简体', '繁体', '简', '繁', '简体中文', '繁体中文',
        'gbk', 'gb2312', 'gb18030', 'gb', 'big5', 'big5hkscs', 'hkscs', 'unicode', 'ucs'
    ]);

    /* ===================== 配置模型 ===================== */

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

    function cloneConfig(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function isPlainObject(value) {
        return !!value && typeof value === 'object' && !Array.isArray(value);
    }

    function isKnownLayout(layout) {
        return LAYOUT_ORDER.indexOf(layout) !== -1;
    }

    function normalizeFontSize(value) {
        if (typeof value !== 'string' && typeof value !== 'number') return '';
        const raw = String(value).trim();
        if (!raw) return '';
        if (!/^(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|%)?$/i.test(raw)) return '';
        return parseFloat(raw) > 0 ? raw : '';
    }

    function normalizeKeys(value) {
        const raw = typeof value === 'string' ? [value] : (Array.isArray(value) ? value : []);
        const result = [];
        const seen = new Set();
        raw.forEach(item => {
            if (typeof item !== 'string') return;
            let key = item === ' ' ? ' ' : item.trim();
            if (!key) return;
            key = canonicalKeyName(key);
            if (!key || seen.has(key)) return;
            seen.add(key);
            result.push(key);
        });
        return result;
    }

    function normalizeButtonList(rawList, presetList) {
        const source = Array.isArray(rawList) ? rawList : [];
        const usedIds = new Set();
        return presetList.map((preset, index) => {
            const rawButton = isPlainObject(source[index]) ? source[index] : {};
            let id = typeof rawButton.id === 'string' && rawButton.id.trim()
                ? rawButton.id.trim()
                : preset.id;
            if (!id || usedIds.has(id)) id = preset.id;
            if (usedIds.has(id)) id = preset.id + '-' + index;
            usedIds.add(id);

            return {
                id: id,
                label: typeof rawButton.label === 'string' ? rawButton.label : preset.label,
                keys: (Array.isArray(rawButton.keys) || typeof rawButton.keys === 'string')
                    ? normalizeKeys(rawButton.keys)
                    : preset.keys.slice()
            };
        });
    }

    // 统一整理本地存储与导入文件中的配置：旧字段只在这里迁移/丢弃。
    function normalizeConfig(raw) {
        const source = isPlainObject(raw) ? raw : {};
        const sourceButtons = isPlainObject(source.buttons) ? source.buttons : {};
        const migratedButtons = Object.assign({}, sourceButtons, {
            bump: Array.isArray(sourceButtons.bump) ? sourceButtons.bump : sourceButtons.abxy
        });
        const presets = presetButtons();
        const buttons = {};
        LAYOUT_ORDER.forEach(layout => {
            buttons[layout] = normalizeButtonList(migratedButtons[layout], presets[layout]);
        });

        const sourceLayout = source.layout === 'abxy' ? LAYOUT_BUMP : source.layout;
        const layout = isKnownLayout(sourceLayout) ? sourceLayout : LAYOUT_V2;

        let btnSize = Number(source.btnSize);
        if (btnSize === 160) btnSize = DEFAULT_BTN_SIZE; // v1.5 的旧默认值
        if (Number.isFinite(btnSize)) btnSize = Math.round(btnSize);
        if (!Number.isFinite(btnSize) || btnSize < MIN_BTN_SIZE || btnSize > MAX_BTN_SIZE) {
            btnSize = DEFAULT_BTN_SIZE;
        }

        let pos = null;
        if (isPlainObject(source.pos)) {
            const left = Number(source.pos.left);
            const top = Number(source.pos.top);
            if (Number.isFinite(left) && Number.isFinite(top)) pos = { left: left, top: top };
        }

        let textColor = typeof source.textColor === 'string' ? source.textColor.trim() : '';
        if (!isValidColor(textColor)) textColor = '';

        return {
            layout: layout,
            btnSize: btnSize,
            pos: pos,
            font: cleanFontName(source.font),
            fontSize: normalizeFontSize(source.fontSize),
            textColor: textColor,
            buttons: buttons
        };
    }

    function isLikelyConfig(obj) {
        if (!isPlainObject(obj)) return false;
        return ['layout', 'buttons', 'btnSize', 'font', 'fontSize', 'textColor', 'pos', 'colorMode']
            .some(key => Object.prototype.hasOwnProperty.call(obj, key));
    }

    function loadConfig() {
        try {
            const raw = GM_getValue(STORE_KEY, null);
            if (!raw) return defaultConfig();
            const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return normalizeConfig(data);
        } catch (e) {
            console.warn('[街机面板] 配置读取失败，用默认', e);
            return defaultConfig();
        }
    }

    function saveConfig() {
        try {
            GM_setValue(STORE_KEY, JSON.stringify(config));
        } catch (e) {
            console.warn('[街机面板] 配置保存失败', e);
        }
    }

    /* ===================== 按键映射 ===================== */

    const KEY_ALIASES = {
        'Control': 'Ctrl',
        'Cmd': 'Meta',
        'Command': 'Meta',
        'Esc': 'Escape',
        ' ': 'Space'
    };

    const MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift', 'Meta'];
    const MODIFIER_KEYS = new Set(MODIFIER_ORDER);

    const KEY_MAP = {
        'Ctrl':   { key: 'Control', code: 'ControlLeft',  keyCode: 17 },
        'Shift':  { key: 'Shift',   code: 'ShiftLeft',    keyCode: 16 },
        'Alt':    { key: 'Alt',     code: 'AltLeft',      keyCode: 18 },
        'Meta':   { key: 'Meta',    code: 'MetaLeft',     keyCode: 91 },
        'Enter':  { key: 'Enter',   code: 'Enter',        keyCode: 13 },
        'Space':  { key: ' ',       code: 'Space',        keyCode: 32 },
        'Tab':    { key: 'Tab',     code: 'Tab',          keyCode: 9 },
        'Escape': { key: 'Escape',  code: 'Escape',       keyCode: 27 },
        'Backspace': { key: 'Backspace', code: 'Backspace', keyCode: 8 },
        'PageUp':   { key: 'PageUp',   code: 'PageUp',   keyCode: 33 },
        'PageDown': { key: 'PageDown', code: 'PageDown', keyCode: 34 },
        'ArrowUp':  { key: 'ArrowUp',  code: 'ArrowUp',  keyCode: 38 },
        'ArrowDown':{ key: 'ArrowDown',code: 'ArrowDown',keyCode: 40 },
        'ArrowLeft':{ key: 'ArrowLeft',code: 'ArrowLeft',keyCode: 37 },
        'ArrowRight':{key: 'ArrowRight',code:'ArrowRight',keyCode:39 },
        'Home':   { key: 'Home',   code: 'Home',   keyCode: 36 },
        'End':    { key: 'End',    code: 'End',    keyCode: 35 },
        'Delete': { key: 'Delete', code: 'Delete', keyCode: 46 }
    };

    function canonicalKeyName(name) {
        if (typeof name !== 'string' || !name) return '';
        return Object.prototype.hasOwnProperty.call(KEY_ALIASES, name) ? KEY_ALIASES[name] : name;
    }

    function isModifierKey(name) {
        return MODIFIER_KEYS.has(canonicalKeyName(name));
    }

    function keyInfo(name) {
        const key = canonicalKeyName(name);
        if (Object.prototype.hasOwnProperty.call(KEY_MAP, key)) return KEY_MAP[key];
        if (key.length === 1) {
            const upper = key.toUpperCase();
            const isLetter = /^[a-z]$/i.test(key);
            return {
                key: key,
                code: isLetter ? 'Key' + upper : '',
                keyCode: isLetter ? upper.charCodeAt(0) : key.charCodeAt(0)
            };
        }
        return { key: key, code: key, keyCode: 0 };
    }

    function modifiersFromEvent(e) {
        const modifiers = [];
        if (e.ctrlKey) modifiers.push('Ctrl');
        if (e.altKey) modifiers.push('Alt');
        if (e.shiftKey) modifiers.push('Shift');
        if (e.metaKey) modifiers.push('Meta');
        return modifiers;
    }

    function eventKeyName(e) {
        if (e.key === ' ') return 'Space';
        return canonicalKeyName(e.key);
    }

    function modifierFlagsFor(keys, index, type, currentKey) {
        const active = {};
        for (let i = 0; i <= index; i++) {
            const key = canonicalKeyName(keys[i]);
            if (MODIFIER_ORDER.indexOf(key) !== -1) active[key] = true;
        }
        // 与浏览器一致：修饰键自己的 keyup 事件里，该修饰键已不再算按下。
        if (type === 'keyup') delete active[currentKey];
        return {
            ctrlKey: !!active.Ctrl,
            altKey: !!active.Alt,
            shiftKey: !!active.Shift,
            metaKey: !!active.Meta
        };
    }

    function dispatchKey(type, name, flags) {
        const info = keyInfo(name);
        const options = Object.assign({
            key: info.key,
            code: info.code,
            keyCode: info.keyCode,
            which: info.keyCode,
            bubbles: true,
            cancelable: true,
            composed: true
        }, flags || {});
        const ev = new KeyboardEvent(type, options);
        try {
            Object.defineProperty(ev, 'keyCode', { get: () => info.keyCode });
            Object.defineProperty(ev, 'which',   { get: () => info.keyCode });
        } catch (_) {}
        const target = document.activeElement || document.body || document.documentElement;
        target.dispatchEvent(ev);
    }

    function pressKeys(keys) {
        const source = Array.isArray(keys) ? keys : [keys];
        const list = source.map(canonicalKeyName).filter(Boolean);
        list.forEach((key, index) => {
            dispatchKey('keydown', key, modifierFlagsFor(list, index, 'keydown', key));
        });
        return list;
    }

    function releaseKeys(list) {
        if (!Array.isArray(list)) return;
        const keys = list.map(canonicalKeyName).filter(Boolean);
        for (let i = keys.length - 1; i >= 0; i--) {
            dispatchKey('keyup', keys[i], modifierFlagsFor(keys, i, 'keyup', keys[i]));
        }
    }

    // 配置读取会用到按键别名，所以等按键常量都初始化后再读。
    let config = loadConfig();

    /* ===================== 正文取色 ===================== */

    const CONTENT_SELECTORS = [
        'article', 'main', '[role="main"]',
        '.content', '#content', '.article', '#article',
        '.reader', '#reader', '.chapter', '#chapter',
        '.read-content', '.chapter-content', '.novel-content',
        '.post-content', '.entry-content'
    ];

    function isValidColor(c) {
        if (!c || c === 'rgba(0, 0, 0, 0)' || c === 'transparent') return false;
        if (typeof CSS !== 'undefined' && CSS.supports) {
            try { return CSS.supports('color', c); } catch (_) { return false; }
        }
        return true;
    }

    function deepestTextElement(rootElement) {
        if (!rootElement) return null;
        let best = null;
        const walker = document.createTreeWalker(rootElement, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const text = (node.nodeValue || '').trim();
                if (!text) return NodeFilter.FILTER_REJECT;
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;
                const tag = parent.tagName;
                if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return NodeFilter.FILTER_REJECT;
                const style = getComputedStyle(parent);
                if (style.display === 'none' || style.visibility === 'hidden') return NodeFilter.FILTER_REJECT;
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
            // 只接受页面正文选区；设置窗口自身的选区不算。
            if (settingHost) {
                const rootNode = node.getRootNode ? node.getRootNode() : null;
                if (rootNode === settingHost.shadowRoot || rootNode === settingHost) return null;
            }
            while (node && node.nodeType !== 1) node = node.parentElement;
            if (!node) return null;
            const c = getComputedStyle(node).color;
            return isValidColor(c) ? c : null;
        } catch (_) { return null; }
    }

    function getTextColor(fixedColor) {
        if (fixedColor && isValidColor(fixedColor)) return fixedColor;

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

        const bodyColor = getComputedStyle(document.body).color;
        if (isValidColor(bodyColor)) return bodyColor;
        return FALLBACK_TEXT_COLOR;
    }

    /* ===================== 字体族解析 ===================== */

    function cleanFontName(value) {
        if (typeof value !== 'string') return '';
        let name = value.trim();
        while (name.length >= 2) {
            const first = name[0];
            const last = name[name.length - 1];
            const quoted = (first === '"' && last === '"')
                || (first === "'" && last === "'")
                || (first === '“' && last === '”');
            if (!quoted) break;
            name = name.slice(1, -1).trim();
        }
        return name.replace(/\s+/g, ' ');
    }

    function fontFamilyCandidates(value) {
        const original = cleanFontName(value);
        const candidates = [];
        const seen = new Set();
        const add = name => {
            const cleaned = cleanFontName(name);
            const key = cleaned.toLowerCase();
            if (cleaned && !seen.has(key)) {
                seen.add(key);
                candidates.push(cleaned);
            }
        };

        add(original);
        let current = original;
        for (let i = 0; i < 10; i++) {
            const parenthetical = current.match(/^(.*?)(?:[\s]*[\(（][^()（）]*[\)）])+$/);
            if (parenthetical && parenthetical[1].trim()) {
                current = parenthetical[1].trim();
                add(current);
                continue;
            }

            const match = current.match(/^(.*?)(?:[\s_-]+)([A-Za-z0-9\u3400-\u9fff]+)$/);
            let base = '';
            if (match) {
                const token = match[2].toLowerCase();
                if (FONT_SUFFIX_TOKENS.has(token) || /^gb18030l\d+$/.test(token)) {
                    base = match[1].trim();
                }
            }
            if (!base) {
                const attached = current.match(/^(.*?)(简体中文|繁体中文|简繁|简体|繁体)$/);
                if (attached && attached[1].trim()) base = attached[1].trim();
            }
            if (!base) break;
            current = base;
            add(base);
        }
        return candidates;
    }

    function quotedFontName(name) {
        return '"' + name.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    }

    function fontFamilyStack(font) {
        const candidates = fontFamilyCandidates(font);
        const preferred = candidates.map(quotedFontName).join(', ');
        const fallback = '-apple-system, "Segoe UI", "Microsoft YaHei", sans-serif';
        return preferred ? preferred + ', ' + fallback : fallback;
    }

    // Canvas 宽度对比只是提示性检测，不阻止保存，也不参与最终 CSS 选择。
    function fontAppearsAvailable(font) {
        const candidates = fontFamilyCandidates(font);
        if (!candidates.length) return true;
        let context;
        try {
            const canvas = document.createElement('canvas');
            context = canvas.getContext && canvas.getContext('2d');
        } catch (_) {}
        if (!context) return true;

        const sample = 'mmmmmmmmmmlli1WQ 方正金陵测试 ABC abc 123';
        const fallbacks = ['monospace', 'serif', 'sans-serif'];
        try {
            for (const fallback of fallbacks) {
                context.font = '40px ' + fallback;
                const baseline = context.measureText(sample).width;
                for (const name of candidates) {
                    context.font = '40px ' + quotedFontName(name) + ', ' + fallback;
                    if (Math.abs(context.measureText(sample).width - baseline) > 0.01) return true;
                }
            }
        } catch (_) {
            return true;
        }
        return false;
    }

    /* ===================== 悬浮面板 ===================== */

    let root, panel, handle, btnWrap;
    let pressedKeys = [];
    let lastPanelSignature = '';
    let renderTimer = null;
    let observer = null;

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
        const originalPushState = history.pushState;
        history.pushState = function () {
            originalPushState.apply(this, arguments);
            onRouteChange();
        };
        const originalReplaceState = history.replaceState;
        history.replaceState = function () {
            originalReplaceState.apply(this, arguments);
            onRouteChange();
        };
        window.addEventListener('resize', scheduleRender);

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
    function scheduleRender() {
        if (renderTimer) return;
        renderTimer = setTimeout(() => {
            renderTimer = null;
            if (root && root.style.display !== 'none') renderPanel();
        }, 200);
    }

    function startObserver() {
        if (observer) return;
        observer = new MutationObserver(() => scheduleRender());
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true
        });
    }

    function updateVisibility() {
        if (!root) return;
        const show = !TARGET_HASH_KEYWORD || location.hash.indexOf(TARGET_HASH_KEYWORD) !== -1;
        root.style.display = show ? 'block' : 'none';
        if (show) renderPanel();
    }

    function panelSignature(layout, size, textColor, list) {
        return JSON.stringify({
            layout: layout,
            size: size,
            font: config.font,
            fontSize: config.fontSize,
            textColor: textColor,
            buttons: list
        });
    }

    function renderPanel() {
        if (!root || !btnWrap) return;
        const size = config.btnSize || DEFAULT_BTN_SIZE;
        const list = config.buttons[config.layout] || [];
        const textColor = getTextColor(config.textColor);
        const signature = panelSignature(config.layout, size, textColor, list);

        // 签名不变就不重建按钮；位置变化只重算位置。
        // v1.8 的短路判断写在清空容器之后，这里把它移到了清空之前。
        if (signature !== lastPanelSignature) {
            btnWrap.replaceChildren();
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
                slots.forEach(slot => {
                    const b = list[slot.idx];
                    if (!b) return;
                    const el = createButton(b, size, textColor);
                    el.style.gridRow = String(slot.r);
                    el.style.gridColumn = String(slot.c);
                    btnWrap.appendChild(el);
                });
            } else {
                btnWrap.style.gridTemplateColumns = `repeat(3, ${size}px)`;
                btnWrap.style.gridTemplateRows = `repeat(2, ${size}px)`;
                list.forEach(b => btnWrap.appendChild(createButton(b, size, textColor)));
            }
            lastPanelSignature = signature;
        }

        applyPosition();
    }

    function createButton(b, size, textColor) {
        const el = document.createElement('div');
        el.dataset.id = b.id;
        el.textContent = b.label || '';
        el.style.cssText = `
            pointer-events: auto !important;
            box-sizing: border-box;
            display: flex;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 4px;
            background: transparent;
            font-weight: 600;
            cursor: pointer;
            border-width: 2px;
            border-style: solid;
            box-shadow: none;
            transition: none;
            overflow: hidden;
            word-break: break-all;
            line-height: 1.15;
        `;
        el.style.width = size + 'px';
        el.style.height = size + 'px';
        el.style.borderRadius = Math.round(size / 9) + 'px';
        el.style.color = textColor;
        el.style.borderColor = textColor;
        el.style.fontFamily = config.font ? fontFamilyStack(config.font) : 'inherit';
        el.style.fontSize = config.fontSize
            ? (/^\d+(?:\.\d+)?$/.test(config.fontSize) ? config.fontSize + 'px' : config.fontSize)
            : Math.max(12, Math.floor(size / 5)) + 'px';

        el.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            const keys = (config.buttons[config.layout].find(x => x.id === b.id) || {}).keys || [];
            pressedKeys = pressKeys(keys);
        });

        const release = (e) => {
            if (e && e.button !== undefined && e.button !== 0) return;
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }
            releaseKeys(pressedKeys);
            pressedKeys = [];
        };
        el.addEventListener('mouseup', release);
        el.addEventListener('mouseleave', () => {
            if (pressedKeys.length) {
                releaseKeys(pressedKeys);
                pressedKeys = [];
            }
        });
        el.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const keys = (config.buttons[config.layout].find(x => x.id === b.id) || {}).keys || [];
            pressedKeys = pressKeys(keys);
        }, { passive: false });
        el.addEventListener('touchend', release, { passive: false });
        el.addEventListener('touchcancel', release, { passive: false });

        el.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openSetting(b);
        });

        return el;
    }

    function bindDrag() {
        let dragging = false;
        let startX = 0;
        let startY = 0;
        let startLeft = 0;
        let startTop = 0;

        handle.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            const r = root.getBoundingClientRect();
            dragging = true;
            startX = e.clientX;
            startY = e.clientY;
            startLeft = r.left;
            startTop = r.top;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });

        function onMove(e) {
            if (!dragging) return;
            const rect = root.getBoundingClientRect();
            const left = startLeft + (e.clientX - startX);
            const top = startTop + (e.clientY - startY);
            const L = Math.max(0, Math.min(left, window.innerWidth - rect.width));
            const T = Math.max(0, Math.min(top, window.innerHeight - rect.height));
            root.style.left = L + 'px';
            root.style.top = T + 'px';
            root.style.right = 'auto';
            root.style.bottom = 'auto';
        }

        function onUp() {
            dragging = false;
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            const rect = root.getBoundingClientRect();
            config.pos = { left: rect.left, top: rect.top };
            saveConfig();
        }
    }

    function clampPanelPosition(left, top) {
        const rect = root.getBoundingClientRect();
        return {
            left: Math.max(0, Math.min(left, Math.max(0, window.innerWidth - rect.width))),
            top: Math.max(0, Math.min(top, Math.max(0, window.innerHeight - rect.height)))
        };
    }

    function applyPosition() {
        if (config.pos) {
            const pos = clampPanelPosition(Number(config.pos.left) || 0, Number(config.pos.top) || 0);
            root.style.left = pos.left + 'px';
            root.style.top = pos.top + 'px';
            root.style.right = 'auto';
            root.style.bottom = 'auto';
        } else {
            root.style.left = 'auto';
            root.style.top = 'auto';
            root.style.right = '20px';
            root.style.bottom = '20px';
        }
    }

    /* ===================== 设置窗口 ===================== */

    const SETTINGS_CSS = `
        :host {
            all: initial;
            --surface: #1b2027;
            --surface-raised: #222933;
            --field: #13171d;
            --line: rgba(255, 255, 255, 0.075);
            --line-strong: #343d4b;
            --text: #edf2f8;
            --muted: #96a1b2;
            --faint: #6e7989;
            --accent: #69a5ff;
            --accent-strong: #4f8ff5;
            --danger: #ff8a8a;
            --warning: #e5bb82;
            --success: #82d8ab;
            color-scheme: dark;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
            display: block !important;
            position: fixed !important;
            inset: 0 !important;
            z-index: 2147483647 !important;
            pointer-events: none !important;
        }
        *, *::before, *::after { box-sizing: border-box; }
        [hidden] { display: none !important; }
        button, input { font: inherit; }

        .layer {
            position: fixed;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 14px;
            pointer-events: none;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
            color: var(--text);
            font-size: 13px;
            line-height: 1.5;
            -webkit-font-smoothing: antialiased;
        }
        .scrim {
            position: absolute;
            inset: 0;
            background: rgba(5, 8, 13, 0.38);
            pointer-events: none;
            animation: arcade-scrim-in 140ms ease-out both;
        }
        .dialog {
            position: relative;
            display: flex;
            flex-direction: column;
            width: 100%;
            max-width: 472px;
            max-height: min(790px, calc(100vh - 28px));
            overflow: hidden;
            color: var(--text);
            background: var(--surface);
            border: 1px solid rgba(255, 255, 255, 0.10);
            border-radius: 18px;
            box-shadow: 0 28px 80px rgba(0, 0, 0, 0.56), 0 2px 8px rgba(0, 0, 0, 0.28);
            outline: none;
            pointer-events: auto;
            animation: arcade-dialog-in 170ms cubic-bezier(0.2, 0.75, 0.3, 1) both;
        }
        @supports (height: 100dvh) {
            .dialog { max-height: min(790px, calc(100dvh - 28px)); }
        }
        @keyframes arcade-dialog-in {
            from { opacity: 0; transform: translateY(10px) scale(0.985); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes arcade-scrim-in {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
            .dialog, .scrim { animation: none; }
            .control, .btn, .layout-face, .icon-btn { transition: none !important; }
        }

        .header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 16px;
            padding: 22px 24px 11px;
            flex: 0 0 auto;
        }
        .eyebrow {
            margin-bottom: 4px;
            color: var(--accent);
            font-size: 10px;
            font-weight: 700;
            line-height: 1.4;
            letter-spacing: 0.13em;
        }
        .title {
            margin: 0;
            color: #f5f8fc;
            font-size: 20px;
            font-weight: 700;
            line-height: 1.3;
            letter-spacing: 0.01em;
        }
        .icon-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 32px;
            height: 32px;
            margin-top: 4px;
            padding: 0;
            -webkit-appearance: none;
            appearance: none;
            border: 0;
            border-radius: 8px;
            color: #8995a7;
            background: transparent;
            font-size: 22px;
            line-height: 1;
            cursor: pointer;
            transition: color 120ms ease, background 120ms ease;
        }
        .icon-btn:hover { color: #f0f4fa; background: rgba(255, 255, 255, 0.07); }
        .icon-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

        .tabs {
            display: flex;
            gap: 4px;
            flex: 0 0 auto;
            padding: 0 24px 14px;
            border-bottom: 1px solid var(--line);
        }
        .tab {
            flex: 1;
            height: 34px;
            padding: 0 10px;
            -webkit-appearance: none;
            appearance: none;
            border: 0;
            border-radius: 9px;
            color: var(--muted);
            background: transparent;
            font-size: 12.5px;
            font-weight: 600;
            line-height: 34px;
            white-space: nowrap;
            cursor: pointer;
            transition: color 120ms ease, background 120ms ease;
        }
        .tab:hover { color: #dbe5f4; background: rgba(255, 255, 255, 0.045); }
        .tab[aria-selected="true"] {
            color: #dbebff;
            background: rgba(105, 165, 255, 0.15);
            box-shadow: inset 0 0 0 1px rgba(105, 165, 255, 0.17);
        }
        .tab:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

        .content {
            flex: 1 1 auto;
            min-height: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
            scrollbar-gutter: stable;
            scrollbar-width: thin;
            scrollbar-color: #343d4b transparent;
        }
        .content::-webkit-scrollbar { width: 8px; }
        .content::-webkit-scrollbar-thumb {
            background: #343d4b;
            border: 2px solid var(--surface);
            border-radius: 99px;
        }
        .content::-webkit-scrollbar-track { background: transparent; }
        .panel { padding: 19px 24px 24px; outline: none; }

        .section + .section {
            margin-top: 22px;
            padding-top: 20px;
            border-top: 1px solid var(--line);
        }
        .section-title {
            display: flex;
            align-items: center;
            gap: 8px;
            margin: 0 0 11px;
            color: #dce5f1;
            font-size: 12.5px;
            font-weight: 700;
            line-height: 1.4;
        }
        .section-title::before {
            content: "";
            width: 3px;
            height: 12px;
            flex: 0 0 auto;
            border-radius: 2px;
            background: var(--accent);
            opacity: 0.85;
        }
        .section-help {
            margin: -3px 0 13px;
            color: var(--muted);
            font-size: 11.5px;
            line-height: 1.6;
        }
        .editing-note {
            display: flex;
            align-items: center;
            gap: 8px;
            min-height: 34px;
            margin-bottom: 16px;
            padding: 7px 11px;
            color: #b4c8e3;
            background: rgba(105, 165, 255, 0.075);
            border: 1px solid rgba(105, 165, 255, 0.14);
            border-radius: 9px;
            font-size: 11.5px;
            line-height: 1.5;
        }
        .editing-note::before {
            content: "";
            width: 5px;
            height: 5px;
            flex: 0 0 auto;
            border-radius: 50%;
            background: var(--accent);
        }

        .field { min-width: 0; }
        .field + .field { margin-top: 16px; }
        .field-grid {
            display: grid;
            grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
            gap: 14px;
            margin-top: 17px;
        }
        .field-grid .field + .field { margin-top: 0; }
        .field-label {
            display: block;
            margin-bottom: 7px;
            color: #b7c2d1;
            font-size: 11.5px;
            font-weight: 600;
            line-height: 1.4;
            letter-spacing: 0.015em;
        }
        .control {
            display: block;
            width: 100%;
            height: 38px;
            margin: 0;
            padding: 0 11px;
            -webkit-appearance: none;
            appearance: none;
            color: var(--text);
            background: var(--field);
            border: 1px solid var(--line-strong);
            border-radius: 9px;
            outline: none;
            font-size: 13px;
            line-height: 36px;
            transition: border-color 120ms ease, box-shadow 120ms ease, background 120ms ease;
        }
        .control::placeholder { color: #5f6a7c; opacity: 1; }
        .control:hover { border-color: #465164; }
        .control:focus {
            border-color: var(--accent);
            background: #11161d;
            box-shadow: 0 0 0 3px rgba(105, 165, 255, 0.16);
        }
        .control[aria-invalid="true"] {
            border-color: #d76565;
            box-shadow: 0 0 0 3px rgba(240, 105, 105, 0.10);
        }
        .input-wrap { position: relative; min-width: 0; }
        .input-wrap .control { padding-right: 38px; }
        .input-unit {
            position: absolute;
            top: 50%;
            right: 12px;
            color: var(--faint);
            font-size: 11px;
            line-height: 1;
            transform: translateY(-50%);
            pointer-events: none;
        }
        .size-row { display: flex; align-items: center; gap: 13px; }
        .size-number { flex: 0 0 108px; }
        .size-range { flex: 1 1 auto; min-width: 0; margin: 0; accent-color: var(--accent); cursor: pointer; }
        .size-range:focus-visible { outline: 2px solid rgba(105, 165, 255, 0.75); outline-offset: 4px; border-radius: 99px; }

        .field-help {
            margin: 6px 0 0;
            color: var(--faint);
            font-size: 11px;
            line-height: 1.55;
        }
        .field-error {
            margin: 6px 0 0;
            color: var(--danger);
            font-size: 11px;
            line-height: 1.55;
        }
        .field-warning {
            margin: 6px 0 0;
            color: var(--warning);
            font-size: 11px;
            line-height: 1.55;
        }
        .field-status {
            min-height: 18px;
            margin: 9px 0 0;
            color: var(--muted);
            font-size: 11px;
            line-height: 1.55;
        }
        .field-status[data-tone="good"] { color: var(--success); }
        .field-status[data-tone="error"] { color: var(--danger); }

        .keys-view {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;
            min-height: 49px;
            padding: 10px 11px;
            background: var(--field);
            border: 1px solid var(--line-strong);
            border-radius: 10px;
        }
        .kbd {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 27px;
            height: 27px;
            padding: 0 8px;
            color: #f1f5fb;
            background: #29313d;
            border: 1px solid #465267;
            border-bottom-width: 2px;
            border-radius: 6px;
            font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace;
            font-size: 11.5px;
            font-weight: 600;
            line-height: 1;
        }
        .key-plus { color: #687486; font-size: 11px; line-height: 1; }
        .keys-empty { color: #667184; font-size: 11.5px; line-height: 1.4; }
        .keys-waiting { margin-left: 2px; color: #8cb9ff; font-size: 11px; line-height: 1.4; }
        .keys-actions { display: flex; gap: 8px; margin-top: 10px; }
        .keys-actions #arcade-record { flex: 1 1 auto; }
        .keys-actions #arcade-clear { flex: 0 0 84px; }

        .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            height: 38px;
            margin: 0;
            padding: 0 14px;
            -webkit-appearance: none;
            appearance: none;
            color: #e8eef7;
            background: #29313d;
            border: 1px solid #3c4758;
            border-radius: 9px;
            outline: none;
            font-size: 12.5px;
            font-weight: 600;
            line-height: 1;
            white-space: nowrap;
            cursor: pointer;
            transition: background 120ms ease, border-color 120ms ease, color 120ms ease, opacity 120ms ease;
        }
        .btn:hover { background: #333d4c; border-color: #4c5a70; }
        .btn:active { transform: translateY(1px); }
        .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .btn:disabled { opacity: 0.42; cursor: not-allowed; transform: none; }
        .btn-primary {
            color: #07172f;
            background: var(--accent);
            border-color: var(--accent);
            font-weight: 700;
        }
        .btn-primary:hover { background: #7bb0ff; border-color: #7bb0ff; }
        .btn-quiet { color: #aeb9c8; background: transparent; border-color: #374151; }
        .btn-quiet:hover { color: #e8eef7; background: rgba(255, 255, 255, 0.055); border-color: #485468; }
        .btn-warn { color: var(--warning); background: rgba(229, 187, 130, 0.045); border-color: #5b4a34; }
        .btn-warn:hover { color: #f0cc9c; background: rgba(229, 187, 130, 0.10); border-color: #78603f; }
        .btn-accent { color: #d8e9ff; background: rgba(105, 165, 255, 0.13); border-color: rgba(105, 165, 255, 0.38); }
        .btn-accent:hover { color: #f0f7ff; background: rgba(105, 165, 255, 0.20); border-color: rgba(105, 165, 255, 0.55); }
        .btn-accent.is-recording {
            color: #ffc1c1;
            background: rgba(239, 68, 68, 0.15);
            border-color: rgba(239, 68, 68, 0.48);
        }
        .btn-accent.is-recording:hover { background: rgba(239, 68, 68, 0.22); }
        .button-row { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }

        .color-card {
            display: flex;
            align-items: center;
            gap: 12px;
            min-height: 56px;
            margin-bottom: 11px;
            padding: 10px 12px;
            background: var(--field);
            border: 1px solid var(--line);
            border-radius: 10px;
        }
        .swatch {
            width: 31px;
            height: 31px;
            flex: 0 0 auto;
            border: 2px solid rgba(255, 255, 255, 0.16);
            border-radius: 9px;
            background: #000;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
        }
        .color-info { min-width: 0; }
        .color-name { color: #e2eaf5; font-size: 12.5px; font-weight: 600; line-height: 1.35; }
        .color-value {
            margin-top: 2px;
            overflow: hidden;
            color: var(--muted);
            font-size: 11px;
            line-height: 1.4;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .color-actions { margin-bottom: 1px; }

        .layout-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 9px;
            margin-bottom: 12px;
        }
        .layout-option { position: relative; display: block; min-width: 0; cursor: pointer; }
        .layout-option input {
            position: absolute;
            inset: 0;
            z-index: 1;
            width: 100%;
            height: 100%;
            margin: 0;
            opacity: 0;
            cursor: pointer;
        }
        .layout-face {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 9px;
            min-height: 91px;
            padding: 12px 6px 10px;
            color: var(--muted);
            background: #151a20;
            border: 1px solid var(--line-strong);
            border-radius: 11px;
            transition: border-color 120ms ease, background 120ms ease, box-shadow 120ms ease;
        }
        .layout-option:hover .layout-face { background: #1a2028; border-color: #4b586c; }
        .layout-option input:checked + .layout-face {
            background: rgba(105, 165, 255, 0.105);
            border-color: rgba(105, 165, 255, 0.75);
            box-shadow: inset 0 0 0 1px rgba(105, 165, 255, 0.16);
        }
        .layout-option input:focus-visible + .layout-face { outline: 2px solid var(--accent); outline-offset: 2px; }
        .layout-name { color: #dce5f0; font-size: 11.5px; font-weight: 600; line-height: 1.2; }
        .layout-option input:checked + .layout-face .layout-name { color: #d9eaff; }
        .mini {
            display: grid;
            gap: 2px;
            width: 52px;
            height: 34px;
            justify-content: center;
            align-content: center;
        }
        .mini i {
            display: block;
            width: 16px;
            height: 16px;
            border: 1px solid #7b899e;
            border-radius: 4px;
            background: #566174;
            opacity: 0.72;
        }
        .mini i.blank { visibility: hidden; }
        .mini-v2 { grid-template-columns: 16px; grid-template-rows: repeat(2, 16px); }
        .mini-bump, .mini-grid6 {
            grid-template-columns: repeat(3, 16px);
            grid-template-rows: repeat(2, 16px);
        }
        .layout-option input:checked + .layout-face .mini i {
            background: var(--accent);
            border-color: #8dbaff;
            opacity: 0.92;
        }
        .layout-reset { width: 100%; }

        .footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex: 0 0 auto;
            padding: 13px 24px;
            background: #171c22;
            border-top: 1px solid var(--line);
        }
        .footer-status {
            display: flex;
            align-items: center;
            gap: 7px;
            min-width: 0;
            color: var(--muted);
            font-size: 11.5px;
            line-height: 1.4;
        }
        .footer-status[data-tone="error"] { color: var(--danger); }
        .dirty-dot {
            width: 6px;
            height: 6px;
            flex: 0 0 auto;
            border-radius: 50%;
            background: var(--accent);
            box-shadow: 0 0 0 3px rgba(105, 165, 255, 0.12);
        }
        .footer-status[data-tone="error"] .dirty-dot {
            background: var(--danger);
            box-shadow: 0 0 0 3px rgba(255, 138, 138, 0.11);
        }
        .footer-actions { display: flex; flex: 0 0 auto; gap: 8px; }
        .footer .btn { min-width: 72px; height: 36px; }
        .footer .btn:disabled:hover { background: var(--accent); border-color: var(--accent); }

        @media (max-width: 480px) {
            .layer { align-items: flex-end; padding: 8px; }
            .dialog { max-width: 100%; max-height: calc(100vh - 16px); border-radius: 17px 17px 12px 12px; }
            @supports (height: 100dvh) { .dialog { max-height: calc(100dvh - 16px); } }
            .header { padding: 18px 18px 9px; }
            .tabs { padding: 0 18px 11px; }
            .panel { padding: 17px 18px 21px; }
            .footer { padding: 12px 18px; }
        }
        @media (max-width: 360px) {
            .field-grid { grid-template-columns: 1fr; }
            .field-grid .field + .field { margin-top: 14px; }
            .footer-status { font-size: 11px; }
            .footer .btn { min-width: 64px; padding: 0 11px; }
        }
    `;

    const SETTINGS_TEMPLATE = `
        <div class="layer">
            <div class="scrim"></div>
            <section class="dialog" id="arcade-settings" role="dialog" aria-modal="true"
                aria-labelledby="arcade-settings-title" tabindex="-1">
                <header class="header">
                    <div>
                        <div class="eyebrow">街机悬浮按钮面板</div>
                        <h2 class="title" id="arcade-settings-title">面板设置</h2>
                    </div>
                    <button type="button" class="icon-btn" id="arcade-close" aria-label="关闭设置" title="关闭">×</button>
                </header>

                <nav class="tabs" role="tablist" aria-label="设置分类">
                    <button type="button" class="tab" id="arcade-tab-button" role="tab"
                        aria-selected="true" aria-controls="arcade-panel-button" data-tab="button">按钮</button>
                    <button type="button" class="tab" id="arcade-tab-appearance" role="tab"
                        aria-selected="false" aria-controls="arcade-panel-appearance" data-tab="appearance" tabindex="-1">外观</button>
                    <button type="button" class="tab" id="arcade-tab-layout" role="tab"
                        aria-selected="false" aria-controls="arcade-panel-layout" data-tab="layout" tabindex="-1">布局与配置</button>
                </nav>

                <div class="content">
                    <section class="panel" id="arcade-panel-button" role="tabpanel"
                        aria-labelledby="arcade-tab-button" tabindex="0">
                        <div class="editing-note" id="arcade-editing-note"></div>

                        <div class="field">
                            <label class="field-label" for="arcade-label">显示文字</label>
                            <input class="control" id="arcade-label" type="text" autocomplete="off"
                                spellcheck="false" placeholder="可留空" aria-describedby="arcade-label-help">
                            <p class="field-help" id="arcade-label-help">显示在面板按钮上的文字，留空时按钮只显示边框。</p>
                        </div>

                        <div class="field" style="margin-top:17px;">
                            <div class="field-label" id="arcade-keys-label">按键映射</div>
                            <div class="keys-view" id="arcade-keys-view" aria-labelledby="arcade-keys-label"></div>
                            <div class="keys-actions">
                                <button type="button" class="btn btn-accent" id="arcade-record">录制按键</button>
                                <button type="button" class="btn btn-quiet" id="arcade-clear">清空</button>
                            </div>
                            <p class="field-status" id="arcade-key-status" aria-live="polite"></p>
                            <p class="field-help">按下按钮时按顺序派发 keydown，松开时逆序派发 keyup。可录制单键或组合键。</p>
                        </div>
                    </section>

                    <section class="panel" id="arcade-panel-appearance" role="tabpanel"
                        aria-labelledby="arcade-tab-appearance" tabindex="0" hidden>
                        <div class="section">
                            <h3 class="section-title">尺寸与字体</h3>

                            <div class="field">
                                <label class="field-label" for="arcade-size">按钮尺寸</label>
                                <div class="size-row">
                                    <div class="input-wrap size-number">
                                        <input class="control" id="arcade-size" type="number" inputmode="numeric"
                                            min="24" max="400" step="1" placeholder="80"
                                            aria-describedby="arcade-size-help arcade-size-error">
                                        <span class="input-unit">px</span>
                                    </div>
                                    <input class="size-range" id="arcade-size-range" type="range"
                                        min="24" max="400" step="1" aria-label="拖动调整按钮尺寸">
                                </div>
                                <p class="field-error" id="arcade-size-error" role="alert" hidden></p>
                                <p class="field-help" id="arcade-size-help">24–400 px，默认 80 px；也可以拖动右侧滑块调整。</p>
                            </div>

                            <div class="field-grid">
                                <div class="field">
                                    <label class="field-label" for="arcade-font">字体名</label>
                                    <input class="control" id="arcade-font" type="text" autocomplete="off"
                                        spellcheck="false" placeholder="页面默认字体"
                                        aria-describedby="arcade-font-help arcade-font-warning">
                                    <p class="field-warning" id="arcade-font-warning" role="status" hidden></p>
                                    <p class="field-help" id="arcade-font-help">留空用页面默认字体；会自动尝试去掉 Bold / Regular、简繁、_GBK 等后缀后的字体族名。</p>
                                </div>
                                <div class="field">
                                    <label class="field-label" for="arcade-fontsize">字号</label>
                                    <input class="control" id="arcade-fontsize" type="text" autocomplete="off"
                                        spellcheck="false" placeholder="自动" aria-describedby="arcade-fontsize-help arcade-fontsize-error">
                                    <p class="field-error" id="arcade-fontsize-error" role="alert" hidden></p>
                                    <p class="field-help" id="arcade-fontsize-help">留空自适应；可填 12 或 12px。</p>
                                </div>
                            </div>
                        </div>

                        <div class="section">
                            <h3 class="section-title">颜色</h3>
                            <div class="color-card">
                                <span class="swatch" id="arcade-color-swatch" aria-hidden="true"></span>
                                <div class="color-info">
                                    <div class="color-name" id="arcade-color-label">跟随正文</div>
                                    <div class="color-value" id="arcade-color-value"></div>
                                </div>
                            </div>
                            <div class="button-row color-actions">
                                <button type="button" class="btn" id="arcade-use-selection">用选区颜色</button>
                                <button type="button" class="btn btn-quiet" id="arcade-clear-fixed">恢复自动取色</button>
                            </div>
                            <p class="field-status" id="arcade-color-status" aria-live="polite"></p>
                            <p class="field-help">先在页面上选中一段正文，再点「用选区颜色」设为固定色；保存后生效。</p>
                        </div>
                    </section>

                    <section class="panel" id="arcade-panel-layout" role="tabpanel"
                        aria-labelledby="arcade-tab-layout" tabindex="0" hidden>
                        <div class="section">
                            <h3 class="section-title">布局</h3>
                            <p class="section-help">选择面板的按键排列。三种布局各自保存按钮文字和按键，修改在保存后应用到面板。</p>
                            <div class="layout-grid" role="radiogroup" aria-label="选择布局">
                                <label class="layout-option">
                                    <input type="radio" name="arcade-layout" value="v2">
                                    <span class="layout-face">
                                        <span class="mini mini-v2" aria-hidden="true"><i></i><i></i></span>
                                        <span class="layout-name">双键</span>
                                    </span>
                                </label>
                                <label class="layout-option">
                                    <input type="radio" name="arcade-layout" value="bump">
                                    <span class="layout-face">
                                        <span class="mini mini-bump" aria-hidden="true"><i class="blank"></i><i></i><i class="blank"></i><i></i><i></i><i></i></span>
                                        <span class="layout-name">凸字形</span>
                                    </span>
                                </label>
                                <label class="layout-option">
                                    <input type="radio" name="arcade-layout" value="grid6">
                                    <span class="layout-face">
                                        <span class="mini mini-grid6" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
                                        <span class="layout-name">两行三列</span>
                                    </span>
                                </label>
                            </div>
                            <button type="button" class="btn btn-warn layout-reset" id="arcade-reset-preset">恢复当前布局预设</button>
                            <p class="field-status" id="arcade-layout-status" aria-live="polite"></p>
                            <p class="field-help">恢复预设只重置所选布局的文字与按键，不影响尺寸、字体、颜色和位置。</p>
                        </div>

                        <div class="section">
                            <h3 class="section-title">配置备份</h3>
                            <div class="button-row">
                                <button type="button" class="btn" id="arcade-export">导出 JSON</button>
                                <button type="button" class="btn" id="arcade-import">导入 JSON</button>
                            </div>
                            <input id="arcade-import-file" type="file" accept=".json,application/json" hidden>
                            <p class="field-status" id="arcade-io-status" aria-live="polite"></p>
                            <p class="field-help">导出当前表单内容；导入会替换编辑区内容，点击「保存」后才写入面板。</p>
                        </div>
                    </section>
                </div>

                <footer class="footer">
                    <div class="footer-status" id="arcade-footer-status">
                        <span class="dirty-dot" id="arcade-dirty-dot" hidden></span>
                        <span id="arcade-dirty-text"></span>
                    </div>
                    <div class="footer-actions">
                        <button type="button" class="btn btn-quiet" id="arcade-cancel">取消</button>
                        <button type="button" class="btn btn-primary" id="arcade-save">保存</button>
                    </div>
                </footer>
            </section>
        </div>
    `;

    let settingHost = null;
    let settingShadow = null;
    let settingState = null;
    let releaseGuardAttached = false;

    function findEditedButton() {
        if (!settingState) return null;
        const list = settingState.draft.buttons[settingState.editing.layout] || [];
        return list.find(button => button.id === settingState.editing.id) || null;
    }

    function ensureEditingTarget() {
        if (!settingState) return null;
        let target = findEditedButton();
        if (target) return target;
        const fallbackLayout = settingState.draft.layout;
        const fallback = (settingState.draft.buttons[fallbackLayout] || [])[0];
        if (fallback) {
            settingState.editing = { layout: fallbackLayout, id: fallback.id };
            return fallback;
        }
        return null;
    }

    function openSetting(button) {
        if (settingState) {
            if (isDirty() && !window.confirm('有尚未保存的修改，确定放弃吗？')) return;
            closeSetting({ restoreFocus: false });
        }

        const draft = cloneConfig(config);
        let target = (draft.buttons[draft.layout] || []).find(item => item.id === button.id)
            || (draft.buttons[draft.layout] || [])[0];
        if (!target) return;

        const previousFocus = document.activeElement;
        const selectionColor = colorFromSelection();

        const host = document.createElement('div');
        host.id = 'arcade-settings-host';

        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = '<style>' + SETTINGS_CSS + '</style>' + SETTINGS_TEMPLATE;

        settingHost = host;
        settingShadow = shadow;
        document.documentElement.appendChild(host);

        const state = {
            draft: draft,
            editing: { layout: draft.layout, id: target.id },
            activeTab: 'button',
            previousFocus: previousFocus,
            selectionColor: selectionColor,
            initialFingerprint: '',
            recording: false,
            liveKeys: null,
            recordSnapshot: null,
            fontCheckTimer: null,
            errors: { size: '', fontSize: '' },
            els: {}
        };
        settingState = state;

        const els = state.els;
        els.dialog = shadow.querySelector('#arcade-settings');
        els.close = shadow.querySelector('#arcade-close');
        els.tabs = Array.from(shadow.querySelectorAll('[role="tab"]'));
        els.panels = Array.from(shadow.querySelectorAll('[role="tabpanel"]'));
        els.label = shadow.querySelector('#arcade-label');
        els.keysView = shadow.querySelector('#arcade-keys-view');
        els.record = shadow.querySelector('#arcade-record');
        els.clear = shadow.querySelector('#arcade-clear');
        els.keyStatus = shadow.querySelector('#arcade-key-status');
        els.editingNote = shadow.querySelector('#arcade-editing-note');
        els.size = shadow.querySelector('#arcade-size');
        els.sizeRange = shadow.querySelector('#arcade-size-range');
        els.sizeError = shadow.querySelector('#arcade-size-error');
        els.font = shadow.querySelector('#arcade-font');
        els.fontWarning = shadow.querySelector('#arcade-font-warning');
        els.fontSize = shadow.querySelector('#arcade-fontsize');
        els.fontSizeError = shadow.querySelector('#arcade-fontsize-error');
        els.colorSwatch = shadow.querySelector('#arcade-color-swatch');
        els.colorLabel = shadow.querySelector('#arcade-color-label');
        els.colorValue = shadow.querySelector('#arcade-color-value');
        els.colorStatus = shadow.querySelector('#arcade-color-status');
        els.useSelection = shadow.querySelector('#arcade-use-selection');
        els.clearFixed = shadow.querySelector('#arcade-clear-fixed');
        els.layoutRadios = Array.from(shadow.querySelectorAll('input[name="arcade-layout"]'));
        els.resetPreset = shadow.querySelector('#arcade-reset-preset');
        els.layoutStatus = shadow.querySelector('#arcade-layout-status');
        els.export = shadow.querySelector('#arcade-export');
        els.importBtn = shadow.querySelector('#arcade-import');
        els.importFile = shadow.querySelector('#arcade-import-file');
        els.ioStatus = shadow.querySelector('#arcade-io-status');
        els.footerStatus = shadow.querySelector('#arcade-footer-status');
        els.dirtyDot = shadow.querySelector('#arcade-dirty-dot');
        els.dirtyText = shadow.querySelector('#arcade-dirty-text');
        els.cancel = shadow.querySelector('#arcade-cancel');
        els.save = shadow.querySelector('#arcade-save');

        els.close.addEventListener('click', requestClose);
        els.cancel.addEventListener('click', () => closeSetting());
        els.save.addEventListener('click', saveSettings);
        els.label.addEventListener('input', () => {
            const current = findEditedButton();
            if (!current) return;
            current.label = els.label.value;
            updateFooterState();
        });
        els.record.addEventListener('click', () => {
            if (state.recording) stopRecording({ cancel: true, message: '已取消录制，按键映射未修改。' });
            else startRecording();
        });
        els.clear.addEventListener('click', clearRecordedKeys);
        els.size.addEventListener('input', () => {
            const result = validateSize();
            if (result.valid) {
                state.draft.btnSize = result.value;
                els.sizeRange.value = String(result.value);
            }
            updateFooterState();
        });
        els.size.addEventListener('blur', () => {
            if (!els.size.value.trim()) {
                els.size.value = String(DEFAULT_BTN_SIZE);
                state.draft.btnSize = DEFAULT_BTN_SIZE;
                els.sizeRange.value = String(DEFAULT_BTN_SIZE);
                validateSize();
                updateFooterState();
            }
        });
        els.sizeRange.addEventListener('input', () => {
            const value = Number(els.sizeRange.value);
            els.size.value = String(value);
            state.draft.btnSize = value;
            validateSize();
            updateFooterState();
        });
        els.font.addEventListener('input', () => {
            state.draft.font = els.font.value;
            scheduleFontWarningCheck();
            updateFooterState();
        });
        els.font.addEventListener('blur', () => {
            if (!settingState || settingState !== state) return;
            if (state.fontCheckTimer) {
                clearTimeout(state.fontCheckTimer);
                state.fontCheckTimer = null;
            }
            updateFontWarning();
        });
        els.fontSize.addEventListener('input', () => {
            state.draft.fontSize = els.fontSize.value;
            validateFontSize();
            updateFooterState();
        });

        els.useSelection.addEventListener('click', useSelectionColor);
        els.clearFixed.addEventListener('click', restoreAutoColor);

        els.layoutRadios.forEach(radio => {
            radio.addEventListener('change', () => {
                if (!radio.checked) return;
                state.draft.layout = radio.value;
                setSettingStatus('layout', '');
                updateResetPresetLabel();
                updateFooterState();
            });
        });
        els.resetPreset.addEventListener('click', resetSelectedLayoutPreset);
        els.export.addEventListener('click', exportSettings);
        els.importBtn.addEventListener('click', () => els.importFile.click());
        els.importFile.addEventListener('change', importSettingsFromFile);

        els.tabs.forEach(tab => {
            tab.addEventListener('click', () => switchTab(tab.dataset.tab));
        });
        shadow.querySelector('.tabs').addEventListener('keydown', onTabListKeyDown);

        window.addEventListener('keydown', onModalKeyDown, true);
        document.addEventListener('selectionchange', rememberSelection);

        syncFormFromDraft();
        switchTab('button', { focus: false });
        state.initialFingerprint = formFingerprint();
        updateFooterState();

        requestAnimationFrame(() => {
            if (settingState === state) els.label.focus({ preventScroll: true });
        });
    }

    function switchTab(tabName, options) {
        if (!settingState || TAB_ORDER.indexOf(tabName) === -1) return;
        const state = settingState;
        if (state.recording) stopRecording({ cancel: true, message: '已取消录制，按键映射未修改。' });
        state.activeTab = tabName;
        state.els.tabs.forEach(tab => {
            const selected = tab.dataset.tab === tabName;
            tab.setAttribute('aria-selected', selected ? 'true' : 'false');
            tab.tabIndex = selected ? 0 : -1;
        });
        state.els.panels.forEach(panel => {
            panel.hidden = panel.id !== 'arcade-panel-' + tabName;
        });
        if (options && options.focus) {
            const activeTab = state.els.tabs.find(tab => tab.dataset.tab === tabName);
            if (activeTab) activeTab.focus({ preventScroll: true });
        }
    }

    function onTabListKeyDown(e) {
        if (!settingState || settingState.recording) return;
        const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
        if (keys.indexOf(e.key) === -1) return;
        e.preventDefault();
        const current = settingState.activeTab;
        let index = TAB_ORDER.indexOf(current);
        if (e.key === 'ArrowLeft') index = (index - 1 + TAB_ORDER.length) % TAB_ORDER.length;
        else if (e.key === 'ArrowRight') index = (index + 1) % TAB_ORDER.length;
        else if (e.key === 'Home') index = 0;
        else index = TAB_ORDER.length - 1;
        switchTab(TAB_ORDER[index], { focus: true });
    }

    function getFocusableElements() {
        if (!settingShadow) return [];
        const selector = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])';
        return Array.from(settingShadow.querySelectorAll(selector)).filter(el => {
            if (el.disabled || el.hidden || el.tabIndex < 0) return false;
            if (el.type === 'file') return false;
            return el.getClientRects().length > 0;
        });
    }

    function onModalKeyDown(e) {
        if (!settingState || settingState.recording) return;
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            requestClose();
            return;
        }
        if (e.key !== 'Tab') return;
        const focusable = getFocusableElements();
        if (!focusable.length) {
            e.preventDefault();
            settingState.els.dialog.focus({ preventScroll: true });
            return;
        }
        const active = settingShadow.activeElement;
        const index = focusable.indexOf(active);
        if (e.shiftKey) {
            if (index <= 0) {
                e.preventDefault();
                focusable[focusable.length - 1].focus({ preventScroll: true });
            }
        } else if (index === -1 || index === focusable.length - 1) {
            e.preventDefault();
            focusable[0].focus({ preventScroll: true });
        }
    }

    function requestClose() {
        if (!settingState) return;
        if (isDirty() && !window.confirm('有尚未保存的修改，确定放弃吗？')) return;
        closeSetting();
    }

    function closeSetting(options) {
        if (!settingState) return;
        const state = settingState;
        if (state.recording) stopRecording({ cancel: true, message: '' });
        if (state.fontCheckTimer) {
            clearTimeout(state.fontCheckTimer);
            state.fontCheckTimer = null;
        }
        removeReleaseGuard();
        window.removeEventListener('keydown', onModalKeyDown, true);
        document.removeEventListener('selectionchange', rememberSelection);
        const host = settingHost;
        settingState = null;
        settingHost = null;
        settingShadow = null;
        if (host && host.parentNode) host.parentNode.removeChild(host);
        const restoreFocus = !options || options.restoreFocus !== false;
        const previousFocus = state.previousFocus;
        if (restoreFocus && previousFocus && typeof previousFocus.focus === 'function' && document.contains(previousFocus)) {
            try { previousFocus.focus({ preventScroll: true }); } catch (_) {}
        }
    }

    function setSettingStatus(name, message, tone) {
        if (!settingState) return;
        const input = tone || '';
        const prop = name + 'Status';
        const el = settingState.els[prop];
        if (!el) return;
        el.textContent = message;
        if (input) el.dataset.tone = input;
        else delete el.dataset.tone;
    }

    function isDirty() {
        if (!settingState || !settingState.initialFingerprint) return false;
        return formFingerprint() !== settingState.initialFingerprint;
    }

    function formFingerprint() {
        const state = settingState;
        return JSON.stringify({
            layout: state.draft.layout,
            size: state.els.size.value.trim(),
            font: state.els.font.value,
            fontSize: state.els.fontSize.value.trim(),
            textColor: state.draft.textColor,
            buttons: state.draft.buttons
        });
    }

    function updateFooterState() {
        if (!settingState) return;
        const state = settingState;
        const invalid = !!(state.errors.size || state.errors.fontSize);
        const dirty = isDirty();
        state.els.save.disabled = invalid;
        state.els.save.title = invalid ? '请先修正「外观」中的错误' : '';
        state.els.footerStatus.dataset.tone = invalid ? 'error' : '';
        state.els.dirtyDot.hidden = !(invalid || dirty);
        state.els.dirtyText.textContent = invalid
            ? '请先修正「外观」中的错误'
            : (dirty ? '有未保存的更改' : '');
    }

    function scheduleFontWarningCheck() {
        if (!settingState) return;
        const state = settingState;
        if (state.fontCheckTimer) clearTimeout(state.fontCheckTimer);
        state.fontCheckTimer = setTimeout(() => {
            state.fontCheckTimer = null;
            if (settingState === state) updateFontWarning();
        }, 250);
    }

    function updateFontWarning() {
        if (!settingState) return;
        const state = settingState;
        const font = cleanFontName(state.els.font.value);
        const warning = !!font && !fontAppearsAvailable(font);
        state.els.fontWarning.hidden = !warning;
        state.els.fontWarning.textContent = warning
            ? '浏览器可能未识别这个字体，将回退为系统字体。请确认已安装，或只填字体族名。'
            : '';
    }

    function setFieldError(field, message) {
        if (!settingState) return;
        const els = settingState.els;
        settingState.errors[field] = message || '';
        if (field === 'size') {
            els.sizeError.textContent = message || '';
            els.sizeError.hidden = !message;
            if (message) els.size.setAttribute('aria-invalid', 'true');
            else els.size.removeAttribute('aria-invalid');
        } else if (field === 'fontSize') {
            els.fontSizeError.textContent = message || '';
            els.fontSizeError.hidden = !message;
            if (message) els.fontSize.setAttribute('aria-invalid', 'true');
            else els.fontSize.removeAttribute('aria-invalid');
        }
    }

    function validateSize() {
        if (!settingState) return { valid: true, value: DEFAULT_BTN_SIZE };
        const raw = settingState.els.size.value.trim();
        if (!raw) {
            setFieldError('size', '');
            return { valid: true, value: DEFAULT_BTN_SIZE };
        }
        const value = Number(raw);
        if (!Number.isInteger(value) || value < MIN_BTN_SIZE || value > MAX_BTN_SIZE) {
            setFieldError('size', '请输入 24–400 之间的整数');
            return { valid: false };
        }
        setFieldError('size', '');
        return { valid: true, value: value };
    }

    function validateFontSize() {
        if (!settingState) return { valid: true, value: '' };
        const raw = settingState.els.fontSize.value.trim();
        if (!raw) {
            setFieldError('fontSize', '');
            return { valid: true, value: '' };
        }
        const value = normalizeFontSize(raw);
        if (!value) {
            setFieldError('fontSize', '请输入正数，或带 px、em、rem、% 单位的长度');
            return { valid: false };
        }
        setFieldError('fontSize', '');
        return { valid: true, value: value };
    }

    function syncFormFromDraft() {
        if (!settingState) return;
        const state = settingState;
        const els = state.els;
        if (state.recording) stopRecording({ cancel: true, message: '' });

        ensureEditingTarget();
        els.size.value = String(state.draft.btnSize);
        els.sizeRange.value = String(state.draft.btnSize);
        els.font.value = state.draft.font;
        els.fontSize.value = state.draft.fontSize;
        if (state.fontCheckTimer) {
            clearTimeout(state.fontCheckTimer);
            state.fontCheckTimer = null;
        }
        els.layoutRadios.forEach(radio => { radio.checked = radio.value === state.draft.layout; });
        setFieldError('size', '');
        setFieldError('fontSize', '');
        refreshEditedButtonView();
        updateFontWarning();
        updateResetPresetLabel();
        refreshColorUI();
        updateKeyControls();
        updateFooterState();
    }

    function refreshEditedButtonView() {
        if (!settingState) return;
        const target = ensureEditingTarget();
        const els = settingState.els;
        if (!target) return;
        els.label.value = target.label;
        renderKeyPreview();
        updateEditingNote();
        updateKeyControls();
    }

    function updateEditingNote() {
        if (!settingState) return;
        const list = settingState.draft.buttons[settingState.editing.layout] || [];
        const index = list.findIndex(button => button.id === settingState.editing.id);
        const meta = LAYOUT_META[settingState.editing.layout];
        if (meta && index !== -1) {
            settingState.els.editingNote.textContent =
                '正在编辑「' + meta.label + '」布局的第 ' + (index + 1) + ' 个按钮';
        }
    }

    function renderKeyPreview() {
        if (!settingState) return;
        const state = settingState;
        const container = state.els.keysView;
        container.replaceChildren();

        if (state.recording) {
            const live = state.liveKeys || [];
            if (!live.length) {
                const waiting = document.createElement('span');
                waiting.className = 'keys-waiting';
                waiting.textContent = '等待按键…';
                container.appendChild(waiting);
                return;
            }
            appendKeyChips(container, live);
            const more = document.createElement('span');
            more.className = 'keys-waiting';
            more.textContent = '再按一个键…';
            container.appendChild(more);
            return;
        }

        const target = findEditedButton();
        const keys = target ? target.keys : [];
        if (!keys.length) {
            const empty = document.createElement('span');
            empty.className = 'keys-empty';
            empty.textContent = '未设置按键';
            container.appendChild(empty);
            return;
        }
        appendKeyChips(container, keys);
    }

    function appendKeyChips(container, keys) {
        keys.forEach((key, index) => {
            if (index > 0) {
                const plus = document.createElement('span');
                plus.className = 'key-plus';
                plus.textContent = '+';
                container.appendChild(plus);
            }
            const chip = document.createElement('kbd');
            chip.className = 'kbd';
            chip.textContent = key;
            container.appendChild(chip);
        });
    }

    function updateKeyControls() {
        if (!settingState) return;
        const state = settingState;
        const target = findEditedButton();
        const count = target ? target.keys.length : 0;
        state.els.record.classList.toggle('is-recording', state.recording);
        state.els.record.textContent = state.recording ? '取消录制' : '录制按键';
        state.els.clear.disabled = state.recording || count === 0;
    }

    function clearRecordedKeys() {
        if (!settingState || settingState.recording) return;
        const target = findEditedButton();
        if (!target || !target.keys.length) return;
        target.keys = [];
        renderKeyPreview();
        updateKeyControls();
        setSettingStatus('key', '已清空按键，保存后生效。');
        updateFooterState();
    }

    function startRecording() {
        if (!settingState || settingState.recording) return;
        const target = findEditedButton();
        if (!target) return;
        settingState.recordSnapshot = target.keys.slice();
        settingState.recording = true;
        settingState.liveKeys = [];
        window.addEventListener('keydown', onRecordKeyDown, true);
        window.addEventListener('keyup', onRecordKeyUp, true);
        document.addEventListener('pointerdown', onRecordingPointerDown, true);
        setSettingStatus('key', '录制中：按下新的按键或组合键，Esc 取消。');
        renderKeyPreview();
        updateKeyControls();
        settingState.els.record.focus({ preventScroll: true });
    }

    function onRecordingPointerDown(e) {
        if (!settingState || !settingState.recording) return;
        const path = e.composedPath ? e.composedPath() : [];
        if (path.indexOf(settingState.els.record) !== -1) return;
        stopRecording({ cancel: true, message: '已取消录制，按键映射未修改。' });
    }

    function onRecordKeyDown(e) {
        if (!settingState || !settingState.recording) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        if (e.isComposing || e.keyCode === 229) return;

        if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
            stopRecording({ cancel: true, message: '已取消录制，按键映射未修改。' });
            return;
        }

        const modifiers = modifiersFromEvent(e);
        if (isModifierKey(e.key)) {
            settingState.liveKeys = modifiers;
            renderKeyPreview();
            if (modifiers.length) {
                setSettingStatus('key', '已按下 ' + modifiers.join(' + ') + '，再按一个键；Esc 取消。');
            } else {
                setSettingStatus('key', '录制中：按下新的按键或组合键，Esc 取消。');
            }
            return;
        }

        const keyName = eventKeyName(e);
        if (!keyName || keyName === 'Unidentified') return;
        const chord = modifiers.slice();
        if (chord.indexOf(keyName) === -1) chord.push(keyName);

        const target = findEditedButton();
        if (!target) {
            stopRecording({ cancel: true, message: '' });
            return;
        }
        target.keys = chord;
        stopRecording({ cancel: false });
        setSettingStatus('key', '已录制：' + chord.join(' + ') + '。保存后生效。', 'good');
        updateFooterState();
        attachReleaseGuard();
    }

    function onRecordKeyUp(e) {
        if (!settingState || !settingState.recording) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (isModifierKey(e.key)) {
            settingState.liveKeys = modifiersFromEvent(e);
            renderKeyPreview();
            if (settingState.liveKeys.length) {
                setSettingStatus('key', '已按下 ' + settingState.liveKeys.join(' + ') + '，再按一个键；Esc 取消。');
            } else {
                setSettingStatus('key', '录制中：按下新的按键或组合键，Esc 取消。');
            }
        }
    }

    function stopRecording(options) {
        if (!settingState || !settingState.recording) return;
        const state = settingState;
        window.removeEventListener('keydown', onRecordKeyDown, true);
        window.removeEventListener('keyup', onRecordKeyUp, true);
        document.removeEventListener('pointerdown', onRecordingPointerDown, true);
        state.recording = false;
        state.liveKeys = null;
        if (options && options.cancel) {
            const target = findEditedButton();
            if (target && Array.isArray(state.recordSnapshot)) {
                target.keys = state.recordSnapshot.slice();
            }
        }
        state.recordSnapshot = null;
        renderKeyPreview();
        updateKeyControls();
        if (options && options.message) setSettingStatus('key', options.message);
        updateFooterState();
    }

    // 录制完成后的 keyup 不再交给页面，避免空格等按键触发页面行为。
    function attachReleaseGuard() {
        if (!releaseGuardAttached) {
            window.addEventListener('keyup', onReleaseGuardKeyUp, true);
            releaseGuardAttached = true;
        }
    }

    function onReleaseGuardKeyUp(e) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) removeReleaseGuard();
    }

    function removeReleaseGuard() {
        if (!releaseGuardAttached) return;
        window.removeEventListener('keyup', onReleaseGuardKeyUp, true);
        releaseGuardAttached = false;
    }

    function refreshColorUI() {
        if (!settingState) return;
        const state = settingState;
        const fixed = state.draft.textColor;
        const resolved = fixed || getTextColor('');
        state.els.colorLabel.textContent = fixed ? '固定颜色' : '跟随正文';
        state.els.colorValue.textContent = fixed ? fixed : '自动取色 · ' + resolved;
        state.els.colorValue.title = resolved;
        state.els.colorSwatch.style.background = resolved || FALLBACK_TEXT_COLOR;
        state.els.clearFixed.disabled = !fixed;
    }

    function rememberSelection() {
        if (!settingState) return;
        const color = colorFromSelection();
        if (color) settingState.selectionColor = color;
    }

    function useSelectionColor() {
        if (!settingState) return;
        const color = colorFromSelection() || settingState.selectionColor;
        if (!color) {
            setSettingStatus('color', '未检测到文字选区：请先在页面上选中一段正文，再点此按钮。', 'error');
            return;
        }
        settingState.draft.textColor = color;
        settingState.selectionColor = color;
        refreshColorUI();
        setSettingStatus('color', '已取样 ' + color + '，保存后生效。', 'good');
        updateFooterState();
    }

    function restoreAutoColor() {
        if (!settingState || !settingState.draft.textColor) return;
        settingState.draft.textColor = '';
        refreshColorUI();
        setSettingStatus('color', '已恢复自动取色，保存后生效。', 'good');
        updateFooterState();
    }

    function updateResetPresetLabel() {
        if (!settingState) return;
        const meta = LAYOUT_META[settingState.draft.layout];
        settingState.els.resetPreset.textContent = '恢复「' + meta.label + '」布局预设';
    }

    function resetSelectedLayoutPreset() {
        if (!settingState) return;
        const state = settingState;
        const layout = state.draft.layout;
        const meta = LAYOUT_META[layout];
        if (!window.confirm('将「' + meta.label + '」布局的所有按钮恢复为预设？\n这只会重置该布局的文字和按键，保存后生效。')) return;

        state.draft.buttons[layout] = presetButtons()[layout].map(button => ({
            id: button.id,
            label: button.label,
            keys: button.keys.slice()
        }));

        if (state.editing.layout === layout) {
            const current = state.draft.buttons[layout].find(button => button.id === state.editing.id);
            if (!current) {
                state.editing = { layout: layout, id: state.draft.buttons[layout][0].id };
            }
            refreshEditedButtonView();
        }
        setSettingStatus('layout', '已恢复「' + meta.label + '」布局预设，保存后生效。', 'good');
        updateFooterState();
    }

    function buildValidatedConfig() {
        if (!settingState) return null;
        const sizeResult = validateSize();
        const fontSizeResult = validateFontSize();
        updateFooterState();
        if (!sizeResult.valid || !fontSizeResult.valid) {
            switchTab('appearance');
            const target = sizeResult.valid ? settingState.els.fontSize : settingState.els.size;
            target.focus({ preventScroll: false });
            updateFooterState();
            return null;
        }
        const next = cloneConfig(settingState.draft);
        next.btnSize = sizeResult.value;
        next.font = cleanFontName(settingState.els.font.value);
        next.fontSize = fontSizeResult.value;
        return next;
    }

    function saveSettings() {
        if (!settingState) return;
        const next = buildValidatedConfig();
        if (!next) return;
        config = next;
        saveConfig();
        lastPanelSignature = '';
        renderPanel();
        closeSetting();
    }

    function exportSettings() {
        if (!settingState) return;
        const next = buildValidatedConfig();
        if (!next) return;
        const blob = new Blob([JSON.stringify(next, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'arcade-panel-config.json';
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setSettingStatus('io', '已导出 arcade-panel-config.json（当前表单内容）。', 'good');
    }

    function importSettingsFromFile() {
        if (!settingState) return;
        const input = settingState.els.importFile;
        const file = input.files && input.files[0];
        if (!file) return;
        const state = settingState;
        file.text().then(text => {
            if (settingState !== state) return;
            let parsed;
            try {
                parsed = JSON.parse(text);
            } catch (_) {
                setSettingStatus('io', '导入失败：JSON 格式错误。', 'error');
                return;
            }
            if (!isLikelyConfig(parsed)) {
                setSettingStatus('io', '导入失败：文件中没有可识别的面板配置。', 'error');
                return;
            }
            state.draft = normalizeConfig(parsed);
            state.editing = {
                layout: state.draft.layout,
                id: state.draft.buttons[state.draft.layout][0].id
            };
            setSettingStatus('key', '');
            setSettingStatus('color', '');
            setSettingStatus('layout', '');
            setSettingStatus('io', '');
            syncFormFromDraft();
            setSettingStatus('io', '已导入配置，点击「保存」后生效。', 'good');
        }).catch(() => {
            if (settingState !== state) return;
            setSettingStatus('io', '导入失败：无法读取文件。', 'error');
        }).finally(() => {
            input.value = '';
        });
    }

    function init() {
        createUI();
        updateVisibility();
        window.addEventListener('load', () => {
            setTimeout(scheduleRender, 300);
            setTimeout(scheduleRender, 1000);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
