document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const HyprGen = window.HyprGen;
    const STORAGE_KEY = 'hyprconf_lua_v1';

    let hyprConfig = loadInitialState();
    let previewMode = 'single'; // 'single' | 'modular' | 'lsp'
    let activeModularFile = 'hyprland.lua';
    let lastModularFiles = {};

    // ────────────────────── State Persistence & Normalization ──────────────────────

    function deepEnsure(target, template) {
        if (!template || typeof template !== 'object' || Array.isArray(template)) return target;
        if (!target || typeof target !== 'object' || Array.isArray(target)) {
            return HyprGen.cloneState(template);
        }
        for (const k of Object.keys(template)) {
            if (target[k] === undefined || target[k] === null) {
                target[k] = HyprGen.cloneState(template[k]);
            } else if (typeof template[k] === 'object' && !Array.isArray(template[k])) {
                target[k] = deepEnsure(target[k], template[k]);
            }
        }
        return target;
    }

    function loadInitialState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                return deepEnsure(parsed, HyprGen.DEFAULT_CONFIG);
            }
        } catch (_) {
            // Fall back to defaults cleanly
        }
        return HyprGen.cloneState(HyprGen.DEFAULT_CONFIG);
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(hyprConfig));
        } catch (_) {
            // Storage quota / private mode ignored
        }
    }

    // ────────────────────── DOM References ──────────────────────

    const sidebarLinks = document.querySelectorAll('#sidebar li[data-category]');
    const settingsFormsContainer = document.getElementById('settings-forms');
    const allForms = settingsFormsContainer.querySelectorAll('.settings-form');

    const outputCodeEl = document.getElementById('generated-config');
    const lineCountEl = document.getElementById('line-count');
    const byteCountEl = document.getElementById('byte-count');
    const modularSubtabsEl = document.getElementById('modular-subtabs');
    const lspBannerEl = document.getElementById('lsp-banner');
    const outputPathHintEl = document.getElementById('output-path-hint');
    const copyButton = document.getElementById('copy-button');
    const downloadButton = document.getElementById('download-button');
    const toastEl = document.getElementById('toast');

    const presetSelectEl = document.getElementById('starter-preset-select');

    const importModalEl = document.getElementById('import-modal');
    const importTextareaEl = document.getElementById('import-textarea');
    const importFileInputEl = document.getElementById('import-file-input');
    const importDetectedBadgeEl = document.getElementById('import-detected-badge');

    // ────────────────────── Utilities ──────────────────────

    let toastTimer;
    function showToast(msg, type = 'default') {
        clearTimeout(toastTimer);
        toastEl.textContent = msg;
        toastEl.className = 'toast ' + type;
        requestAnimationFrame(() => toastEl.classList.add('show'));
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
    }

    function escAttr(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function formatColorToRgba(hexColor) {
        const clean = String(hexColor || '').replace('#', '').toLowerCase();
        if (/^[0-9a-f]{6}$/.test(clean)) return 'rgba(' + clean + 'ff)';
        if (/^[0-9a-f]{8}$/.test(clean)) return 'rgba(' + clean + ')';
        return 'rgba(edededff)';
    }

    function formatRgbaToHex(colorStr) {
        const s = String(colorStr || '').trim().toLowerCase();
        const hexMatch = s.match(/#([0-9a-f]{6})/);
        if (hexMatch) return '#' + hexMatch[1];
        const rgbaMatch = s.match(/rgba?\(\s*([0-9a-f]{6})/i);
        if (rgbaMatch) return '#' + rgbaMatch[1];
        return '#ffffff';
    }

    function createSelectOptions(opts, selected, emptyLabel) {
        let html = emptyLabel !== undefined ? `<option value="">${escAttr(emptyLabel)}</option>` : '';
        opts.forEach(o => {
            const val = typeof o === 'object' ? o.value : o;
            const label = typeof o === 'object' ? o.label : o;
            const sel = String(selected) === String(val) ? 'selected' : '';
            html += `<option value="${escAttr(val)}" ${sel}>${escAttr(label)}</option>`;
        });
        return html;
    }

    // ────────────────────── Output Rendering & Counts ──────────────────────

    function getCurrentOutputText() {
        if (previewMode === 'modular') {
            lastModularFiles = HyprGen.generateModularLua(hyprConfig);
            if (!lastModularFiles[activeModularFile]) activeModularFile = 'hyprland.lua';
            return lastModularFiles[activeModularFile];
        }
        if (previewMode === 'lsp') {
            return HyprGen.generateLuarcJson();
        }
        return HyprGen.generateSingleLua(hyprConfig);
    }

    function updatePreview() {
        const text = getCurrentOutputText();
        if (previewMode === 'lsp') {
            outputCodeEl.innerHTML = HyprGen.highlightJson(text);
            outputPathHintEl.textContent = '~/.config/hypr/.luarc.json';
            downloadButton.textContent = 'Download .luarc.json';
        } else if (previewMode === 'modular') {
            renderModularSubtabs();
            outputCodeEl.innerHTML = HyprGen.highlightLua(text);
            outputPathHintEl.textContent = '~/.config/hypr/' + activeModularFile;
            downloadButton.textContent = 'Download ' + activeModularFile.split('/').pop();
        } else {
            outputCodeEl.innerHTML = HyprGen.highlightLua(text);
            outputPathHintEl.textContent = '~/.config/hypr/hyprland.lua';
            downloadButton.textContent = 'Download hyprland.lua';
        }

        const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
        const bytes = new Blob([text]).size;
        lineCountEl.textContent = lines + ' lines';
        byteCountEl.textContent = bytes >= 1024 ? (bytes / 1024).toFixed(1) + ' KB' : bytes + ' B';

        saveState();
    }

    function renderModularSubtabs() {
        const keys = Object.keys(lastModularFiles);
        modularSubtabsEl.innerHTML = keys.map(k =>
            `<button type="button" class="subfile-tab ${k === activeModularFile ? 'active' : ''}" data-subfile="${escAttr(k)}">${escAttr(k)}</button>`
        ).join('');
    }

    // ────────────────────── Navigation ──────────────────────

    function showCategory(category) {
        allForms.forEach(f => f.classList.remove('active-form'));
        const form = document.getElementById('form-' + category);
        if (form) form.classList.add('active-form');
        sidebarLinks.forEach(l => l.classList.toggle('active', l.getAttribute('data-category') === category));
    }

    sidebarLinks.forEach(link => {
        link.addEventListener('click', () => {
            showCategory(link.getAttribute('data-category'));
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !importModalEl.hidden) {
            importModalEl.hidden = true;
        }
    });

    // ────────────────────── Static Field & Gradient Binding ──────────────────────

    function setByPath(obj, path, value) {
        const parts = path.split('.');
        let cur = obj;
        for (let i = 0; i < parts.length - 1; i++) {
            if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
            cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = value;
    }

    function getByPath(obj, path) {
        return path.split('.').reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
    }

    function initStaticFields() {
        document.querySelectorAll('[data-config-key]').forEach(el => {
            const path = el.getAttribute('data-config-key');
            const val = getByPath(hyprConfig, path);
            if (val === undefined || val === null) return;

            if (el.type === 'checkbox') {
                el.checked = Boolean(val);
            } else if (el.type === 'color') {
                el.value = formatRgbaToHex(val);
                const disp = el.parentElement?.querySelector('.color-text-display');
                if (disp) disp.value = String(val);
            } else if (!el.matches('.color-text-display')) {
                el.value = String(val);
            }
        });

        const off = hyprConfig.decoration?.shadow?.offset || [0, 0];
        const offX = document.getElementById('shadow-offset-x');
        const offY = document.getElementById('shadow-offset-y');
        if (offX) offX.value = off[0] ?? 0;
        if (offY) offY.value = off[1] ?? 0;

        renderAllGradientEditors();
    }

    settingsFormsContainer.addEventListener('input', (e) => {
        const target = e.target;
        if (!target) return;

        if (target.id === 'shadow-offset-x' || target.id === 'shadow-offset-y') {
            const x = parseFloat(document.getElementById('shadow-offset-x')?.value) || 0;
            const y = parseFloat(document.getElementById('shadow-offset-y')?.value) || 0;
            hyprConfig.decoration.shadow.offset = [x, y];
            updatePreview();
            return;
        }

        const key = target.getAttribute('data-config-key');
        if (key && !target.getAttribute('data-list')) {
            if (target.matches('.color-text-display')) {
                setByPath(hyprConfig, key, target.value);
                const picker = target.parentElement?.querySelector('input[type="color"]');
                if (picker) picker.value = formatRgbaToHex(target.value);
            } else if (target.type === 'color') {
                const rgba = formatColorToRgba(target.value);
                setByPath(hyprConfig, key, rgba);
                const disp = target.parentElement?.querySelector('.color-text-display');
                if (disp) disp.value = rgba;
            } else if (target.type === 'checkbox') {
                setByPath(hyprConfig, key, target.checked);
            } else if (target.type === 'number') {
                const n = parseFloat(target.value);
                setByPath(hyprConfig, key, isNaN(n) ? 0 : n);
            } else if (target.tagName === 'SELECT' && /^-?\d+$/.test(target.value)) {
                setByPath(hyprConfig, key, parseInt(target.value, 10));
            } else {
                setByPath(hyprConfig, key, target.value);
            }
            updatePreview();
        }
    });

    // ────────────────────── Border Gradient Editors ──────────────────────

    function renderGradientEditor(colKey, containerId) {
        const el = document.getElementById(containerId);
        if (!el) return;
        const data = hyprConfig.general.col[colKey] || { mode: 'solid', colors: ['rgba(595959aa)'], angle: 0 };
        const colors = Array.isArray(data.colors) && data.colors.length ? data.colors : ['rgba(595959aa)'];
        const isGrad = data.mode === 'gradient' && colors.length > 1;
        const cssColors = colors.map(formatRgbaToHex);
        const barStyle = isGrad
            ? `background: linear-gradient(${data.angle || 0}deg, ${cssColors.join(', ')});`
            : `background: ${cssColors[0]};`;

        const stopsHtml = colors.map((c, idx) => `
            <div class="gradient-stop">
                <input type="color" value="${escAttr(formatRgbaToHex(c))}" data-grad-key="${colKey}" data-stop-idx="${idx}" class="grad-color-pick">
                <input type="text" value="${escAttr(c)}" data-grad-key="${colKey}" data-stop-idx="${idx}" class="grad-color-text">
                ${colors.length > 1 ? `<button type="button" class="icon-btn grad-remove-stop" data-grad-key="${colKey}" data-stop-idx="${idx}" title="Remove stop">✕</button>` : ''}
            </div>
        `).join('');

        el.innerHTML = `
            <div class="gradient-editor">
                <div class="gradient-top">
                    <div class="gradient-preview-bar" style="${barStyle}"></div>
                    <select class="grad-mode-select" data-grad-key="${colKey}" style="width:auto;height:28px;">
                        <option value="solid" ${!isGrad ? 'selected' : ''}>Solid color</option>
                        <option value="gradient" ${isGrad ? 'selected' : ''}>Gradient</option>
                    </select>
                    <div class="gradient-angle" ${!isGrad ? 'hidden' : ''}>
                        <span>Angle</span>
                        <input type="number" class="grad-angle-input" data-grad-key="${colKey}" value="${data.angle ?? 45}" min="0" max="360">
                        <span>deg</span>
                    </div>
                </div>
                <div class="gradient-stops">
                    ${stopsHtml}
                    <button type="button" class="chip-btn grad-add-stop" data-grad-key="${colKey}">+ Stop</button>
                </div>
            </div>
        `;
    }

    function renderAllGradientEditors() {
        renderGradientEditor('active_border', 'gradient-active_border');
        renderGradientEditor('inactive_border', 'gradient-inactive_border');
        renderGradientEditor('nogroup_border', 'gradient-nogroup_border');
        renderGradientEditor('nogroup_border_active', 'gradient-nogroup_border_active');
    }

    settingsFormsContainer.addEventListener('input', (e) => {
        const t = e.target;
        const gKey = t.getAttribute('data-grad-key');
        if (!gKey) return;
        const obj = hyprConfig.general.col[gKey] || (hyprConfig.general.col[gKey] = { mode: 'solid', colors: ['rgba(58d1ebff)'], angle: 45 });

        if (t.matches('.grad-mode-select')) {
            obj.mode = t.value;
            if (obj.mode === 'gradient' && obj.colors.length < 2) obj.colors.push('rgba(00ff99ee)');
            if (obj.mode === 'solid' && obj.colors.length > 1) obj.colors = [obj.colors[0]];
            renderGradientEditor(gKey, 'gradient-' + gKey);
            updatePreview();
        } else if (t.matches('.grad-angle-input')) {
            obj.angle = parseFloat(t.value) || 0;
            renderGradientEditor(gKey, 'gradient-' + gKey);
            updatePreview();
        } else if (t.matches('.grad-color-pick')) {
            const idx = Number(t.getAttribute('data-stop-idx'));
            const rgba = formatColorToRgba(t.value);
            obj.colors[idx] = rgba;
            const txt = t.parentElement?.querySelector('.grad-color-text');
            if (txt) txt.value = rgba;
            const bar = t.closest('.gradient-editor')?.querySelector('.gradient-preview-bar');
            if (bar) {
                const cssColors = obj.colors.map(formatRgbaToHex);
                bar.style.background = obj.mode === 'gradient' && cssColors.length > 1
                    ? `linear-gradient(${obj.angle || 0}deg, ${cssColors.join(', ')})`
                    : cssColors[0];
            }
            updatePreview();
        } else if (t.matches('.grad-color-text')) {
            const idx = Number(t.getAttribute('data-stop-idx'));
            obj.colors[idx] = t.value;
            const pick = t.parentElement?.querySelector('.grad-color-pick');
            if (pick) pick.value = formatRgbaToHex(t.value);
            updatePreview();
        }
    });

    settingsFormsContainer.addEventListener('click', (e) => {
        const addBtn = e.target.closest('.grad-add-stop');
        if (addBtn) {
            const gKey = addBtn.getAttribute('data-grad-key');
            const obj = hyprConfig.general.col[gKey];
            obj.mode = 'gradient';
            obj.colors.push('rgba(58d1ebee)');
            renderGradientEditor(gKey, 'gradient-' + gKey);
            updatePreview();
            return;
        }
        const remBtn = e.target.closest('.grad-remove-stop');
        if (remBtn) {
            const gKey = remBtn.getAttribute('data-grad-key');
            const idx = Number(remBtn.getAttribute('data-stop-idx'));
            const obj = hyprConfig.general.col[gKey];
            if (obj.colors.length > 1) obj.colors.splice(idx, 1);
            if (obj.colors.length === 1) obj.mode = 'solid';
            renderGradientEditor(gKey, 'gradient-' + gKey);
            updatePreview();
        }
    });

    // ────────────────────── Dynamic Renderers ──────────────────────

    function renderMonitorList() {
        const el = document.getElementById('monitor-list');
        el.innerHTML = '';
        (hyprConfig.monitors || []).forEach((m, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.monitor #${i + 1}${m.output ? ' — ' + escAttr(m.output) : ' (fallback)'}</span>
                    <button type="button" class="remove-btn" data-remove="monitors" data-index="${i}">Remove</button>
                </div>
                <div class="form-row"><label>output</label><div class="field"><input type="text" value="${escAttr(m.output)}" data-m="monitors" data-i="${i}" data-p="output" placeholder="eDP-1, DP-1, or blank for any"></div></div>
                <div class="form-row"><label>disabled</label><div class="field checkbox-row"><input type="checkbox" ${m.disabled ? 'checked' : ''} data-m="monitors" data-i="${i}" data-p="disabled"><label>Disable this output.</label></div></div>
                <div class="form-row"><label>mode</label><div class="field"><input type="text" value="${escAttr(m.mode)}" data-m="monitors" data-i="${i}" data-p="mode" placeholder="preferred | 2560x1440@144"></div></div>
                <div class="form-row"><label>position</label><div class="field"><input type="text" value="${escAttr(m.position)}" data-m="monitors" data-i="${i}" data-p="position" placeholder="auto | 0x0 | auto-right"></div></div>
                <div class="form-row"><label>scale</label><div class="field"><input type="text" value="${escAttr(m.scale)}" data-m="monitors" data-i="${i}" data-p="scale" placeholder="auto | 1 | 1.5"></div></div>
                <div class="form-row"><label>transform</label><div class="field"><select data-m="monitors" data-i="${i}" data-p="transform">${createSelectOptions(HyprGen.MONITOR_TRANSFORMS, m.transform)}</select></div></div>
                <div class="form-row"><label>color management</label><div class="field"><select data-m="monitors" data-i="${i}" data-p="cm">${createSelectOptions(HyprGen.MONITOR_CM_OPTIONS, m.cm || 'srgb')}</select></div></div>
                <div class="grid-2">
                    <div class="mini-field"><label>vrr (-1=global, 0..3)</label><input type="number" value="${m.vrr ?? -1}" min="-1" max="3" data-m="monitors" data-i="${i}" data-p="vrr"></div>
                    <div class="mini-field"><label>bitdepth (8 or 10)</label><input type="number" value="${m.bitdepth ?? 8}" min="8" max="10" step="2" data-m="monitors" data-i="${i}" data-p="bitdepth"></div>
                </div>
            `;
            el.appendChild(box);
        });
    }

    function renderDeviceList() {
        const el = document.getElementById('device-list');
        el.innerHTML = '';
        (hyprConfig.devices || []).forEach((d, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.device — ${escAttr(d.name || 'unnamed')}</span>
                    <button type="button" class="remove-btn" data-remove="devices" data-index="${i}">Remove</button>
                </div>
                <div class="form-row"><label>name</label><div class="field"><input type="text" value="${escAttr(d.name)}" data-m="devices" data-i="${i}" data-p="name" placeholder="epic-mouse-v1 (from hyprctl devices)"></div></div>
                <div class="form-row"><label>sensitivity</label><div class="field"><input type="number" value="${d.sensitivity ?? 0}" min="-1" max="1" step="0.05" data-m="devices" data-i="${i}" data-p="sensitivity"></div></div>
                <div class="form-row"><label>accel_profile</label><div class="field"><input type="text" value="${escAttr(d.accel_profile || '')}" data-m="devices" data-i="${i}" data-p="accel_profile" placeholder="flat | adaptive (optional)"></div></div>
            `;
            el.appendChild(box);
        });
    }

    function renderCurveList() {
        const el = document.getElementById('curve-list');
        el.innerHTML = '';
        (hyprConfig.curves || []).forEach((c, i) => {
            const isSpring = c.type === 'spring';
            const box = document.createElement('div');
            box.className = 'item-block';
            const p1 = (c.points && c.points[0]) || [0.25, 0.1];
            const p2 = (c.points && c.points[1]) || [0.25, 1.0];

            const bezierPresetOpts = Object.keys(HyprGen.BEZIER_PRESETS).map(k => `<option value="bezier:${k}">${k}</option>`).join('');
            const springPresetOpts = Object.keys(HyprGen.SPRING_PRESETS).map(k => `<option value="spring:${k}">${k} (spring)</option>`).join('');

            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.curve("${escAttr(c.name || 'unnamed')}")</span>
                    <button type="button" class="remove-btn" data-remove="curves" data-index="${i}">Remove</button>
                </div>
                <div class="curve-grid">
                    <canvas class="curve-canvas" width="112" height="112" data-curve-canvas="${i}"></canvas>
                    <div class="curve-fields">
                        <div class="form-row"><label>Name</label><div class="field"><input type="text" value="${escAttr(c.name)}" data-m="curves" data-i="${i}" data-p="name" placeholder="easeOutQuint"></div></div>
                        <div class="form-row"><label>Type</label><div class="field">
                            <select data-m="curves" data-i="${i}" data-p="type">
                                <option value="bezier" ${!isSpring ? 'selected' : ''}>bezier (cubic points)</option>
                                <option value="spring" ${isSpring ? 'selected' : ''}>spring (physics simulation)</option>
                            </select>
                        </div></div>
                        ${isSpring ? `
                        <div class="grid-2">
                            <div class="mini-field"><label>mass</label><input type="number" step="0.1" min="0.1" value="${c.mass ?? 1}" data-m="curves" data-i="${i}" data-p="mass"></div>
                            <div class="mini-field"><label>stiffness</label><input type="number" step="1" min="1" value="${c.stiffness ?? 80}" data-m="curves" data-i="${i}" data-p="stiffness"></div>
                            <div class="mini-field"><label>dampening</label><input type="number" step="0.5" min="0.5" value="${c.dampening ?? 16}" data-m="curves" data-i="${i}" data-p="dampening"></div>
                            <div class="mini-field"><label>preset</label><select class="curve-preset-select" data-curve-idx="${i}"><option value="">Apply...</option>${springPresetOpts}</select></div>
                        </div>` : `
                        <div class="grid-2">
                            <div class="mini-field"><label>p1 (x1, y1)</label><input type="text" value="${p1[0]}, ${p1[1]}" data-curve-pt="${i}:0"></div>
                            <div class="mini-field"><label>p2 (x2, y2)</label><input type="text" value="${p2[0]}, ${p2[1]}" data-curve-pt="${i}:1"></div>
                        </div>
                        <div class="form-row"><label>Preset</label><div class="field"><select class="curve-preset-select" data-curve-idx="${i}"><option value="">Apply preset...</option>${bezierPresetOpts}${springPresetOpts}</select></div></div>
                        `}
                    </div>
                </div>
            `;
            el.appendChild(box);
            const canvas = box.querySelector('canvas');
            HyprGen.drawCurveCanvas(canvas, c);
        });
    }

    function renderAssignmentList() {
        const el = document.getElementById('assignment-list');
        el.innerHTML = '';
        const curveNames = ['default', ...(hyprConfig.curves || []).map(c => c.name).filter(Boolean)];
        (hyprConfig.assignments || []).forEach((a, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.animation — ${escAttr(a.leaf || 'leaf')}</span>
                    <button type="button" class="remove-btn" data-remove="assignments" data-index="${i}">Remove</button>
                </div>
                <div class="grid-2">
                    <div class="mini-field"><label>leaf</label><select data-m="assignments" data-i="${i}" data-p="leaf">${createSelectOptions(HyprGen.ANIMATION_LEAVES, a.leaf)}</select></div>
                    <div class="mini-field"><label>curve (bezier/spring)</label><select data-m="assignments" data-i="${i}" data-p="curve">${createSelectOptions(curveNames, a.curve)}</select></div>
                    <div class="mini-field"><label>speed (1ds = 100ms)</label><input type="number" step="0.1" min="0.1" value="${a.speed ?? 5}" data-m="assignments" data-i="${i}" data-p="speed"></div>
                    <div class="mini-field"><label>style (optional)</label><input type="text" value="${escAttr(a.style)}" data-m="assignments" data-i="${i}" data-p="style" placeholder="slide | popin 87% | fade"></div>
                </div>
                <div class="checkbox-row" style="margin-top:8px;">
                    <input type="checkbox" ${a.enabled !== false ? 'checked' : ''} data-m="assignments" data-i="${i}" data-p="enabled">
                    <label>enabled</label>
                </div>
            `;
            el.appendChild(box);
        });
    }

    function buildKeybindHtml(b, i, submapIndex) {
        const prefix = submapIndex !== undefined ? `submaps.${submapIndex}.binds` : 'keybinds';
        const mods = Array.isArray(b.mods) ? b.mods : [];
        const flags = b.flags || {};
        const isMouse = Boolean(flags.mouse);
        const def = HyprGen.DISPATCHER_DEFS.find(d => d.id === b.dispatcher) || HyprGen.DISPATCHER_DEFS[0];

        const varMods = (hyprConfig.variables || []).map(v => v.name).filter(Boolean);
        const modPool = Array.from(new Set([...varMods, ...HyprGen.MODIFIER_OPTIONS]));

        const modChips = modPool.map(m =>
            `<label class="chip-check"><input type="checkbox" value="${escAttr(m)}" data-kb-mod="${prefix}:${i}" ${mods.includes(m) ? 'checked' : ''}><span>${escAttr(m)}</span></label>`
        ).join('');

        const flagChips = HyprGen.BIND_FLAGS.map(fl => {
            const disabled = (isMouse && fl.excludesMouse) || (!isMouse && fl.excludesOthers && (flags.locked || flags.repeating || flags.release));
            return `<label class="chip-check" title="${escAttr(fl.hint)}"><input type="checkbox" data-kb-flag="${prefix}:${i}:${fl.key}" ${flags[fl.key] ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span>${escAttr(fl.label)}</span></label>`;
        }).join('');

        const dspOptions = HyprGen.DISPATCHER_DEFS.map(d =>
            `<option value="${escAttr(d.id)}" ${d.id === b.dispatcher ? 'selected' : ''}>${escAttr(d.label)}</option>`
        ).join('');

        const comboLabel = (mods.length ? mods.join(' + ') + ' + ' : '') + (b.key || '?');

        return `
            <div class="item-block">
                <div class="item-head">
                    <span class="item-title">${escAttr(comboLabel)}</span>
                    <button type="button" class="remove-btn" data-remove="${prefix}" data-index="${i}">Remove</button>
                </div>
                <div class="form-row"><label>Modifiers</label><div class="field"><div class="chip-group">${modChips}</div></div></div>
                <div class="grid-2" style="margin: 6px 0;">
                    <div class="mini-field"><label>key</label><input type="text" value="${escAttr(b.key)}" data-m="${prefix}" data-i="${i}" data-p="key" placeholder="Q, Return, left, mouse:272"></div>
                    <div class="mini-field"><label>dispatcher (hl.dsp)</label><select data-m="${prefix}" data-i="${i}" data-p="dispatcher">${dspOptions}</select></div>
                </div>
                ${def.hasArg ? `<div class="form-row"><label>${escAttr(def.argLabel || 'Argument')}</label><div class="field"><input type="text" value="${escAttr(b.arg)}" data-m="${prefix}" data-i="${i}" data-p="arg" placeholder="${escAttr(def.argPlaceholder || '')}"></div></div>` : ''}
                ${def.isCustomFn ? `<div class="form-row"><label>Lua body</label><div class="field"><textarea class="mono" rows="3" data-m="${prefix}" data-i="${i}" data-p="customCode" placeholder="hl.dispatch(hl.dsp.window.float({ action = 'toggle' }))">${escAttr(b.customCode)}</textarea></div></div>` : ''}
                <div class="form-row"><label>Flags</label><div class="field"><div class="chip-group">${flagChips}</div></div></div>
                <div class="form-row"><label>description</label><div class="field"><input type="text" value="${escAttr(flags.description || '')}" data-kb-desc="${prefix}:${i}" placeholder="Optional description shown in hyprctl binds"></div></div>
            </div>
        `;
    }

    function renderKeybindList() {
        const el = document.getElementById('keybind-list');
        el.innerHTML = (hyprConfig.keybinds || []).map((b, i) => buildKeybindHtml(b, i)).join('');
    }

    function renderSubmapList() {
        const el = document.getElementById('submap-list');
        el.innerHTML = '';
        (hyprConfig.submaps || []).forEach((s, si) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            const innerBinds = (s.binds || []).map((b, bi) => buildKeybindHtml(b, bi, si)).join('');
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.define_submap("${escAttr(s.name || 'submap')}")</span>
                    <button type="button" class="remove-btn" data-remove="submaps" data-index="${si}">Remove</button>
                </div>
                <div class="grid-2" style="margin-bottom:10px;">
                    <div class="mini-field"><label>submap name</label><input type="text" value="${escAttr(s.name)}" data-m="submaps" data-i="${si}" data-p="name" placeholder="resize"></div>
                    <div class="mini-field"><label>escape reset key</label><input type="text" value="${escAttr(s.escapeKey || 'Escape')}" data-m="submaps" data-i="${si}" data-p="escapeKey" placeholder="Escape"></div>
                    <div class="mini-field"><label>enter trigger key</label><input type="text" value="${escAttr(s.triggerKey || '')}" data-m="submaps" data-i="${si}" data-p="triggerKey" placeholder="R"></div>
                    <div class="mini-field"><label>trigger mods (comma)</label><input type="text" value="${escAttr((s.triggerMods || []).join(', '))}" data-submap-mods="${si}" placeholder="ALT or mainMod, SHIFT"></div>
                </div>
                <div class="dynamic-stack">${innerBinds}</div>
                <button type="button" class="btn-secondary add-submap-bind-btn" data-submap-idx="${si}">Add submap keybind</button>
            `;
            el.appendChild(box);
        });
    }

    function renderGestureList() {
        const el = document.getElementById('gesture-list');
        el.innerHTML = '';
        (hyprConfig.gestures || []).forEach((g, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.gesture — ${g.fingers || 3}f ${escAttr(g.direction || 'horizontal')}</span>
                    <button type="button" class="remove-btn" data-remove="gestures" data-index="${i}">Remove</button>
                </div>
                <div class="grid-2">
                    <div class="mini-field"><label>fingers (2..9)</label><input type="number" min="2" max="9" value="${g.fingers ?? 3}" data-m="gestures" data-i="${i}" data-p="fingers"></div>
                    <div class="mini-field"><label>direction</label><select data-m="gestures" data-i="${i}" data-p="direction">${createSelectOptions(HyprGen.GESTURE_DIRECTIONS, g.direction)}</select></div>
                    <div class="mini-field"><label>action</label><select data-m="gestures" data-i="${i}" data-p="action">${createSelectOptions(HyprGen.GESTURE_ACTIONS, g.action)}</select></div>
                    <div class="mini-field"><label>mods (optional)</label><input type="text" value="${escAttr(g.mods)}" data-m="gestures" data-i="${i}" data-p="mods" placeholder="SUPER or ALT SHIFT"></div>
                    <div class="mini-field"><label>scale (0.1..10)</label><input type="number" step="0.1" min="0.1" max="10" value="${g.scale ?? 1.0}" data-m="gestures" data-i="${i}" data-p="scale"></div>
                    <div class="mini-field checkbox-row" style="padding-top:18px;">
                        <input type="checkbox" ${g.disable_inhibit ? 'checked' : ''} data-m="gestures" data-i="${i}" data-p="disable_inhibit">
                        <label>disable_inhibit</label>
                    </div>
                </div>
                ${g.action === 'custom' ? `<div class="form-row"><label>Lua callback</label><div class="field"><textarea class="mono" rows="2" data-m="gestures" data-i="${i}" data-p="customCode" placeholder="hl.dispatch(hl.dsp.window.fullscreen({ action = 'toggle' }))">${escAttr(g.customCode)}</textarea></div></div>` : ''}
                ${g.action === 'dispatcher' ? `<div class="form-row"><label>Dispatcher expr</label><div class="field"><input type="text" class="mono" value="${escAttr(g.dispatcherCode)}" data-m="gestures" data-i="${i}" data-p="dispatcherCode" placeholder="hl.dsp.workspace.toggle_special('magic')"></div></div>` : ''}
            `;
            el.appendChild(box);
        });
    }

    function renderWindowRuleList() {
        const el = document.getElementById('windowrule-list');
        el.innerHTML = '';
        (hyprConfig.windowrules || []).forEach((r, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            const match = r.match || {};
            const eff = r.effects || {};

            const matchFields = HyprGen.WINDOW_MATCH_PROPS.map(mp => {
                if (mp.type === 'tribool') {
                    const cur = match[mp.key] === true ? 'true' : match[mp.key] === false ? 'false' : '';
                    return `<div class="mini-field"><label>match.${mp.label}</label><select data-wr-match="${i}:${mp.key}"><option value="" ${cur === '' ? 'selected' : ''}>Any</option><option value="true" ${cur === 'true' ? 'selected' : ''}>true</option><option value="false" ${cur === 'false' ? 'selected' : ''}>false</option></select></div>`;
                }
                return `<div class="mini-field"><label>match.${mp.label}</label><input type="text" value="${escAttr(match[mp.key] || '')}" data-wr-match="${i}:${mp.key}" placeholder="${escAttr(mp.placeholder || '')}"></div>`;
            }).join('');

            const boolEffects = HyprGen.WINDOW_EFFECT_DEFS.filter(d => d.type === 'bool').map(ed =>
                `<label class="chip-check"><input type="checkbox" data-wr-eff="${i}:${ed.key}" ${eff[ed.key] ? 'checked' : ''}><span>${escAttr(ed.label)}</span></label>`
            ).join('');

            const valEffects = HyprGen.WINDOW_EFFECT_DEFS.filter(d => d.type !== 'bool').map(ed => {
                let curVal = eff[ed.key] ?? '';
                if (ed.type === 'vec2' && Array.isArray(curVal)) curVal = curVal.join(', ');
                return `<div class="mini-field"><label>${escAttr(ed.label)}</label><input type="${ed.type === 'number' ? 'number' : 'text'}" value="${escAttr(curVal)}" data-wr-eff-val="${i}:${ed.key}:${ed.type}" placeholder="${escAttr(ed.placeholder || '')}"></div>`;
            }).join('');

            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.window_rule${r.name ? ' — ' + escAttr(r.name) : ' #' + (i + 1)}</span>
                    <button type="button" class="remove-btn" data-remove="windowrules" data-index="${i}">Remove</button>
                </div>
                <div class="form-row"><label>Rule name</label><div class="field"><input type="text" value="${escAttr(r.name)}" data-m="windowrules" data-i="${i}" data-p="name" placeholder="optional identifier"></div></div>
                <div class="form-row"><label>Match criteria</label><div class="field"><div class="grid-2">${matchFields}</div></div></div>
                <div class="form-row"><label>Toggle effects</label><div class="field"><div class="chip-group">${boolEffects}</div></div></div>
                <div class="form-row"><label>Value effects</label><div class="field"><div class="grid-2">${valEffects}</div></div></div>
            `;
            el.appendChild(box);
        });
    }

    function renderWorkspaceRuleList() {
        const el = document.getElementById('workspacerule-list');
        el.innerHTML = '';
        (hyprConfig.workspacerules || []).forEach((w, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.workspace_rule — ${escAttr(w.workspace || '#' + (i + 1))}</span>
                    <button type="button" class="remove-btn" data-remove="workspacerules" data-index="${i}">Remove</button>
                </div>
                <div class="grid-2">
                    <div class="mini-field"><label>workspace</label><input type="text" value="${escAttr(w.workspace)}" data-m="workspacerules" data-i="${i}" data-p="workspace" placeholder="1, name:code, w[tv1]"></div>
                    <div class="mini-field"><label>monitor</label><input type="text" value="${escAttr(w.monitor)}" data-m="workspacerules" data-i="${i}" data-p="monitor" placeholder="DP-1 (optional)"></div>
                    <div class="mini-field"><label>gaps_in</label><input type="number" value="${w.gaps_in ?? ''}" data-m="workspacerules" data-i="${i}" data-p="gaps_in" placeholder="inherit"></div>
                    <div class="mini-field"><label>gaps_out</label><input type="number" value="${w.gaps_out ?? ''}" data-m="workspacerules" data-i="${i}" data-p="gaps_out" placeholder="inherit"></div>
                    <div class="mini-field"><label>border_size</label><input type="number" value="${w.border_size ?? ''}" data-m="workspacerules" data-i="${i}" data-p="border_size" placeholder="inherit"></div>
                    <div class="mini-field"><label>layout override</label><select data-m="workspacerules" data-i="${i}" data-p="layout">${createSelectOptions(['dwindle', 'master', 'scrolling', 'monocle'], w.layout || '', 'inherit')}</select></div>
                </div>
                <div class="form-row"><label>on_created_empty</label><div class="field"><input type="text" value="${escAttr(w.on_created_empty)}" data-m="workspacerules" data-i="${i}" data-p="on_created_empty" placeholder="kitty (optional command)"></div></div>
                <div class="chip-group" style="margin-top:6px;">
                    <label class="chip-check"><input type="checkbox" ${w.default ? 'checked' : ''} data-m="workspacerules" data-i="${i}" data-p="default"><span>default</span></label>
                    <label class="chip-check"><input type="checkbox" ${w.persistent ? 'checked' : ''} data-m="workspacerules" data-i="${i}" data-p="persistent"><span>persistent</span></label>
                    <label class="chip-check"><input type="checkbox" ${w.no_border ? 'checked' : ''} data-m="workspacerules" data-i="${i}" data-p="no_border"><span>no_border</span></label>
                    <label class="chip-check"><input type="checkbox" ${w.no_rounding ? 'checked' : ''} data-m="workspacerules" data-i="${i}" data-p="no_rounding"><span>no_rounding</span></label>
                </div>
            `;
            el.appendChild(box);
        });
    }

    function renderLayerRuleList() {
        const el = document.getElementById('layerrule-list');
        el.innerHTML = '';
        (hyprConfig.layerrules || []).forEach((l, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.layer_rule — ${escAttr(l.match?.namespace || '#' + (i + 1))}</span>
                    <button type="button" class="remove-btn" data-remove="layerrules" data-index="${i}">Remove</button>
                </div>
                <div class="grid-2">
                    <div class="mini-field"><label>match.namespace</label><input type="text" value="${escAttr(l.match?.namespace)}" data-lr-ns="${i}" placeholder="waybar | rofi | swaync"></div>
                    <div class="mini-field"><label>name (optional)</label><input type="text" value="${escAttr(l.name)}" data-m="layerrules" data-i="${i}" data-p="name" placeholder="waybar-blur"></div>
                    <div class="mini-field"><label>ignore_alpha (0..1)</label><input type="number" step="0.05" min="0" max="1" value="${l.ignore_alpha ?? 0}" data-m="layerrules" data-i="${i}" data-p="ignore_alpha"></div>
                    <div class="mini-field"><label>animation (optional)</label><input type="text" value="${escAttr(l.animation)}" data-m="layerrules" data-i="${i}" data-p="animation" placeholder="slide | fade"></div>
                </div>
                <div class="chip-group" style="margin-top:8px;">
                    <label class="chip-check"><input type="checkbox" ${l.blur ? 'checked' : ''} data-m="layerrules" data-i="${i}" data-p="blur"><span>blur</span></label>
                    <label class="chip-check"><input type="checkbox" ${l.no_anim ? 'checked' : ''} data-m="layerrules" data-i="${i}" data-p="no_anim"><span>no_anim</span></label>
                    <label class="chip-check"><input type="checkbox" ${l.dim_around ? 'checked' : ''} data-m="layerrules" data-i="${i}" data-p="dim_around"><span>dim_around</span></label>
                </div>
            `;
            el.appendChild(box);
        });
    }

    function renderAutostartList() {
        const el = document.getElementById('autostart-list');
        el.innerHTML = '';
        (hyprConfig.autostart || []).forEach((a, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.exec_cmd #${i + 1}</span>
                    <button type="button" class="remove-btn" data-remove="autostart" data-index="${i}">Remove</button>
                </div>
                <div class="form-row"><label>Command</label><div class="field"><input type="text" value="${escAttr(a.command)}" data-m="autostart" data-i="${i}" data-p="command" placeholder="waybar | hyprpaper | mako"></div></div>
            `;
            el.appendChild(box);
        });
    }

    function renderEventAndTimerLists() {
        const evEl = document.getElementById('event-list');
        evEl.innerHTML = '';
        (hyprConfig.events || []).forEach((ev, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.on("${escAttr(ev.event || 'event')}")</span>
                    <button type="button" class="remove-btn" data-remove="events" data-index="${i}">Remove</button>
                </div>
                <div class="grid-2" style="margin-bottom:6px;">
                    <div class="mini-field"><label>event</label><select data-m="events" data-i="${i}" data-p="event">${createSelectOptions(HyprGen.HYPRLAND_EVENTS.filter(e => e !== 'hyprland.start'), ev.event)}</select></div>
                    <div class="mini-field"><label>callback param (optional)</label><input type="text" value="${escAttr(ev.argName)}" data-m="events" data-i="${i}" data-p="argName" placeholder="win | mon | name"></div>
                </div>
                <div class="form-row"><label>Lua body</label><div class="field"><textarea class="mono" rows="3" data-m="events" data-i="${i}" data-p="body">${escAttr(ev.body)}</textarea></div></div>
            `;
            evEl.appendChild(box);
        });

        const tmEl = document.getElementById('timer-list');
        tmEl.innerHTML = '';
        (hyprConfig.timers || []).forEach((t, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.timer #${i + 1} (${t.timeout || 5000} ms)</span>
                    <button type="button" class="remove-btn" data-remove="timers" data-index="${i}">Remove</button>
                </div>
                <div class="grid-2" style="margin-bottom:6px;">
                    <div class="mini-field"><label>timeout (ms)</label><input type="number" min="50" step="100" value="${t.timeout ?? 5000}" data-m="timers" data-i="${i}" data-p="timeout"></div>
                    <div class="mini-field"><label>type</label><select data-m="timers" data-i="${i}" data-p="type"><option value="repeat" ${t.type !== 'oneshot' ? 'selected' : ''}>repeat</option><option value="oneshot" ${t.type === 'oneshot' ? 'selected' : ''}>oneshot</option></select></div>
                </div>
                <div class="form-row"><label>Lua body</label><div class="field"><textarea class="mono" rows="2" data-m="timers" data-i="${i}" data-p="body">${escAttr(t.body)}</textarea></div></div>
            `;
            tmEl.appendChild(box);
        });
    }

    function renderVariableList() {
        const el = document.getElementById('variable-list');
        el.innerHTML = '';
        (hyprConfig.variables || []).forEach((v, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">local ${escAttr(v.name || 'var')}</span>
                    <button type="button" class="remove-btn" data-remove="variables" data-index="${i}">Remove</button>
                </div>
                <div class="grid-2">
                    <div class="mini-field"><label>variable name</label><input type="text" value="${escAttr(v.name)}" data-m="variables" data-i="${i}" data-p="name" placeholder="mainMod"></div>
                    <div class="mini-field"><label>string value</label><input type="text" value="${escAttr(v.value)}" data-m="variables" data-i="${i}" data-p="value" placeholder="SUPER"></div>
                </div>
            `;
            el.appendChild(box);
        });
    }

    function renderEnvList() {
        const el = document.getElementById('env-list');
        el.innerHTML = '';
        (hyprConfig.env || []).forEach((e, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.env("${escAttr(e.name || 'VAR')}")</span>
                    <button type="button" class="remove-btn" data-remove="env" data-index="${i}">Remove</button>
                </div>
                <div class="grid-2">
                    <div class="mini-field"><label>name</label><input type="text" value="${escAttr(e.name)}" data-m="env" data-i="${i}" data-p="name" placeholder="XCURSOR_SIZE"></div>
                    <div class="mini-field"><label>value</label><input type="text" class="mono" value="${escAttr(e.value)}" data-m="env" data-i="${i}" data-p="value" placeholder="24"></div>
                </div>
                <div class="checkbox-row" style="margin-top:8px;">
                    <input type="checkbox" ${e.raw ? 'checked' : ''} data-m="env" data-i="${i}" data-p="raw">
                    <label>Raw Lua expression (e.g. <code>os.getenv(...)</code> instead of quoted string).</label>
                </div>
            `;
            el.appendChild(box);
        });
    }

    function renderPermissionList() {
        const el = document.getElementById('permission-list');
        el.innerHTML = '';
        (hyprConfig.permissions || []).forEach((p, i) => {
            const box = document.createElement('div');
            box.className = 'item-block';
            box.innerHTML = `
                <div class="item-head">
                    <span class="item-title">hl.permission — ${escAttr(p.binary || '#' + (i + 1))}</span>
                    <button type="button" class="remove-btn" data-remove="permissions" data-index="${i}">Remove</button>
                </div>
                <div class="form-row"><label>binary path / regex</label><div class="field"><input type="text" value="${escAttr(p.binary)}" data-m="permissions" data-i="${i}" data-p="binary" placeholder="/usr/bin/grim"></div></div>
                <div class="grid-2">
                    <div class="mini-field"><label>type</label><select data-m="permissions" data-i="${i}" data-p="type">${createSelectOptions(['screencopy', 'plugin', 'keyboard'], p.type)}</select></div>
                    <div class="mini-field"><label>mode</label><select data-m="permissions" data-i="${i}" data-p="mode">${createSelectOptions(['allow', 'ask', 'deny'], p.mode)}</select></div>
                </div>
            `;
            el.appendChild(box);
        });
    }

    function renderPresetStrips() {
        const envStrip = document.getElementById('env-presets-strip');
        if (envStrip) {
            envStrip.innerHTML = '<span class="preset-strip-label">Quick add:</span>' +
                HyprGen.ENV_PRESETS.map((p, idx) => `<button type="button" class="chip-btn" data-add-env-preset="${idx}">${escAttr(p.label)}</button>`).join('');
        }
        const layerStrip = document.getElementById('layer-presets-strip');
        if (layerStrip) {
            layerStrip.innerHTML = '<span class="preset-strip-label">Quick add:</span>' +
                HyprGen.LAYER_PRESETS.map((p, idx) => `<button type="button" class="chip-btn" data-add-layer-preset="${idx}">${escAttr(p.name)}</button>`).join('');
        }
        const permStrip = document.getElementById('permission-presets-strip');
        if (permStrip) {
            permStrip.innerHTML = '<span class="preset-strip-label">Quick add:</span>' +
                HyprGen.PERMISSION_PRESETS.map((p, idx) => `<button type="button" class="chip-btn" data-add-perm-preset="${idx}">${escAttr(p.label)}</button>`).join('');
        }
        const evStrip = document.getElementById('event-recipes-strip');
        if (evStrip) {
            evStrip.innerHTML = '<span class="preset-strip-label">Lua hook recipes:</span>' +
                HyprGen.EVENT_RECIPES.map((p, idx) => `<button type="button" class="chip-btn" data-add-event-recipe="${idx}">${escAttr(p.label)}</button>`).join('');
        }
    }

    function renderAllLists() {
        renderMonitorList();
        renderDeviceList();
        renderCurveList();
        renderAssignmentList();
        renderKeybindList();
        renderSubmapList();
        renderGestureList();
        renderWindowRuleList();
        renderWorkspaceRuleList();
        renderLayerRuleList();
        renderAutostartList();
        renderEventAndTimerLists();
        renderVariableList();
        renderEnvList();
        renderPermissionList();
    }

    // ────────────────────── Dynamic Event Delegation ──────────────────────

    settingsFormsContainer.addEventListener('input', (e) => {
        const t = e.target;

        // Generic list prop handler (supports nested paths like submaps.0.binds)
        const listPath = t.getAttribute('data-m');
        if (listPath !== null) {
            const idx = Number(t.getAttribute('data-i'));
            const prop = t.getAttribute('data-p');
            const arr = getByPath(hyprConfig, listPath);
            if (!Array.isArray(arr) || !arr[idx]) return;

            let val = t.type === 'checkbox' ? t.checked : t.value;
            if (t.type === 'number') {
                if (val === '') val = '';
                else {
                    const num = parseFloat(val);
                    val = isNaN(num) ? 0 : num;
                }
            } else if (t.tagName === 'SELECT' && /^-?\d+$/.test(val)) {
                val = parseInt(val, 10);
            }
            arr[idx][prop] = val;

            if (listPath === 'curves' && prop === 'type') {
                renderCurveList();
            } else if (listPath === 'curves' && (prop === 'mass' || prop === 'stiffness' || prop === 'dampening')) {
                const canvas = document.querySelector(`[data-curve-canvas="${idx}"]`);
                if (canvas) HyprGen.drawCurveCanvas(canvas, arr[idx]);
            } else if (listPath === 'curves' && prop === 'name') {
                renderAssignmentList();
            } else if (prop === 'dispatcher' || prop === 'action') {
                if (listPath === 'keybinds') renderKeybindList();
                else if (listPath.startsWith('submaps.')) renderSubmapList();
                else if (listPath === 'gestures') renderGestureList();
            } else if (listPath === 'variables') {
                renderKeybindList();
            }
            updatePreview();
            return;
        }

        // Bezier control points
        const curvePt = t.getAttribute('data-curve-pt');
        if (curvePt) {
            const [ci, pi] = curvePt.split(':').map(Number);
            const curve = hyprConfig.curves[ci];
            if (!curve) return;
            const parts = t.value.split(',').map(s => parseFloat(s.trim()));
            if (parts.length >= 2 && parts.every(n => !isNaN(n))) {
                if (!Array.isArray(curve.points)) curve.points = [[0.25, 0.1], [0.25, 1.0]];
                curve.points[pi] = [parts[0], parts[1]];
                const canvas = document.querySelector(`[data-curve-canvas="${ci}"]`);
                if (canvas) HyprGen.drawCurveCanvas(canvas, curve);
                updatePreview();
            }
            return;
        }

        // Curve preset selector
        if (t.matches('.curve-preset-select') && t.value) {
            const ci = Number(t.getAttribute('data-curve-idx'));
            const curve = hyprConfig.curves[ci];
            if (!curve) return;
            const [kind, presetKey] = t.value.split(':');
            if (kind === 'bezier' && HyprGen.BEZIER_PRESETS[presetKey]) {
                curve.type = 'bezier';
                curve.points = HyprGen.BEZIER_PRESETS[presetKey].map(p => [...p]);
                if (!curve.name) curve.name = presetKey;
            } else if (kind === 'spring' && HyprGen.SPRING_PRESETS[presetKey]) {
                const sp = HyprGen.SPRING_PRESETS[presetKey];
                curve.type = 'spring';
                curve.mass = sp.mass;
                curve.stiffness = sp.stiffness;
                curve.dampening = sp.dampening;
                if (!curve.name) curve.name = presetKey;
            }
            renderCurveList();
            renderAssignmentList();
            updatePreview();
            return;
        }

        // Keybind modifier checkboxes
        const kbMod = t.getAttribute('data-kb-mod');
        if (kbMod) {
            const [arrPath, idxStr] = kbMod.split(':');
            const bind = getByPath(hyprConfig, arrPath)?.[Number(idxStr)];
            if (!bind) return;
            if (!Array.isArray(bind.mods)) bind.mods = [];
            if (t.checked && !bind.mods.includes(t.value)) bind.mods.push(t.value);
            if (!t.checked) bind.mods = bind.mods.filter(m => m !== t.value);
            updatePreview();
            return;
        }

        // Keybind flags
        const kbFlag = t.getAttribute('data-kb-flag');
        if (kbFlag) {
            const [arrPath, idxStr, flagKey] = kbFlag.split(':');
            const bind = getByPath(hyprConfig, arrPath)?.[Number(idxStr)];
            if (!bind) return;
            if (!bind.flags) bind.flags = {};
            bind.flags[flagKey] = t.checked;
            if (flagKey === 'mouse' && t.checked) {
                delete bind.flags.locked;
                delete bind.flags.repeating;
                delete bind.flags.release;
            }
            if (arrPath === 'keybinds') renderKeybindList();
            else renderSubmapList();
            updatePreview();
            return;
        }

        const kbDesc = t.getAttribute('data-kb-desc');
        if (kbDesc) {
            const [arrPath, idxStr] = kbDesc.split(':');
            const bind = getByPath(hyprConfig, arrPath)?.[Number(idxStr)];
            if (!bind) return;
            if (!bind.flags) bind.flags = {};
            bind.flags.description = t.value;
            updatePreview();
            return;
        }

        // Submap trigger mods
        const smMods = t.getAttribute('data-submap-mods');
        if (smMods !== null) {
            const sm = hyprConfig.submaps[Number(smMods)];
            if (sm) {
                sm.triggerMods = t.value.split(',').map(s => s.trim().replace(/^\$/, '')).filter(Boolean);
                updatePreview();
            }
            return;
        }

        // Window rule matchers & effects
        const wrMatch = t.getAttribute('data-wr-match');
        if (wrMatch) {
            const [idxStr, prop] = wrMatch.split(':');
            const rule = hyprConfig.windowrules[Number(idxStr)];
            if (!rule) return;
            if (!rule.match) rule.match = {};
            if (t.tagName === 'SELECT') {
                if (t.value === '') delete rule.match[prop];
                else rule.match[prop] = t.value === 'true';
            } else {
                if (!t.value.trim()) delete rule.match[prop];
                else rule.match[prop] = t.value;
            }
            updatePreview();
            return;
        }

        const wrEff = t.getAttribute('data-wr-eff');
        if (wrEff) {
            const [idxStr, prop] = wrEff.split(':');
            const rule = hyprConfig.windowrules[Number(idxStr)];
            if (!rule) return;
            if (!rule.effects) rule.effects = {};
            if (t.checked) rule.effects[prop] = true;
            else delete rule.effects[prop];
            updatePreview();
            return;
        }

        const wrEffVal = t.getAttribute('data-wr-eff-val');
        if (wrEffVal) {
            const [idxStr, prop, type] = wrEffVal.split(':');
            const rule = hyprConfig.windowrules[Number(idxStr)];
            if (!rule) return;
            if (!rule.effects) rule.effects = {};
            if (!t.value.trim()) {
                delete rule.effects[prop];
            } else if (type === 'number') {
                rule.effects[prop] = parseFloat(t.value) || 0;
            } else if (type === 'vec2') {
                const nums = t.value.split(/[,\s]+/).map(Number).filter(n => !isNaN(n));
                rule.effects[prop] = nums.length >= 2 ? [nums[0], nums[1]] : t.value;
            } else {
                rule.effects[prop] = t.value;
            }
            updatePreview();
            return;
        }

        // Layer rule namespace
        const lrNs = t.getAttribute('data-lr-ns');
        if (lrNs !== null) {
            const lr = hyprConfig.layerrules[Number(lrNs)];
            if (lr) {
                if (!lr.match) lr.match = {};
                lr.match.namespace = t.value;
                updatePreview();
            }
        }
    });

    // Add / Remove / Quick-recipe clicks
    settingsFormsContainer.addEventListener('click', (e) => {
        const remBtn = e.target.closest('[data-remove]');
        if (remBtn) {
            const path = remBtn.getAttribute('data-remove');
            const idx = Number(remBtn.getAttribute('data-index'));
            const arr = getByPath(hyprConfig, path);
            if (Array.isArray(arr) && idx >= 0 && idx < arr.length) {
                arr.splice(idx, 1);
                renderAllLists();
                updatePreview();
            }
            return;
        }

        const subBindBtn = e.target.closest('.add-submap-bind-btn');
        if (subBindBtn) {
            const si = Number(subBindBtn.getAttribute('data-submap-idx'));
            const sm = hyprConfig.submaps[si];
            if (sm) {
                if (!Array.isArray(sm.binds)) sm.binds = [];
                sm.binds.push({ mods: [], key: '', dispatcher: 'window.resize_delta', arg: '20, 0', flags: { repeating: true }, customCode: '' });
                renderSubmapList();
                updatePreview();
            }
            return;
        }

        const envP = e.target.closest('[data-add-env-preset]');
        if (envP) {
            const p = HyprGen.ENV_PRESETS[Number(envP.getAttribute('data-add-env-preset'))];
            if (!p) return;
            if (hyprConfig.env.some(x => x.name === p.name)) {
                showToast(p.name + ' is already set', 'error');
                return;
            }
            hyprConfig.env.push({ name: p.name, value: p.value, raw: Boolean(p.raw) });
            renderEnvList();
            updatePreview();
            showToast('Added ' + p.name, 'success');
            return;
        }

        const layerP = e.target.closest('[data-add-layer-preset]');
        if (layerP) {
            const p = HyprGen.LAYER_PRESETS[Number(layerP.getAttribute('data-add-layer-preset'))];
            if (!p) return;
            hyprConfig.layerrules.push(HyprGen.cloneState(p));
            renderLayerRuleList();
            updatePreview();
            showToast('Added layer rule: ' + p.name, 'success');
            return;
        }

        const permP = e.target.closest('[data-add-perm-preset]');
        if (permP) {
            const p = HyprGen.PERMISSION_PRESETS[Number(permP.getAttribute('data-add-perm-preset'))];
            if (!p) return;
            hyprConfig.permissions.push({ binary: p.binary, type: p.type, mode: p.mode });
            hyprConfig.ecosystem.enforce_permissions = true;
            initStaticFields();
            renderPermissionList();
            updatePreview();
            showToast('Added permission for ' + p.binary, 'success');
            return;
        }

        const evP = e.target.closest('[data-add-event-recipe]');
        if (evP) {
            const r = HyprGen.EVENT_RECIPES[Number(evP.getAttribute('data-add-event-recipe'))];
            if (!r) return;
            hyprConfig.events.push({ event: r.event, argName: r.argName, body: r.body });
            renderEventAndTimerLists();
            updatePreview();
            showToast('Added hook: ' + r.event, 'success');
            return;
        }
    });

    // Add button handlers
    const addHandlers = {
        'add-monitor-btn': () => {
            hyprConfig.monitors.push({ output: '', mode: 'preferred', position: 'auto', scale: 'auto', transform: 0, vrr: -1, cm: 'srgb', bitdepth: 8, disabled: false });
            renderMonitorList();
        },
        'add-device-btn': () => {
            hyprConfig.devices.push({ name: '', sensitivity: 0, accel_profile: '' });
            renderDeviceList();
        },
        'add-curve-btn': () => {
            hyprConfig.curves.push({ name: 'customCurve', type: 'bezier', points: [[0.25, 0.1], [0.25, 1.0]], mass: 1, stiffness: 80, dampening: 16 });
            renderCurveList();
            renderAssignmentList();
        },
        'add-assignment-btn': () => {
            hyprConfig.assignments.push({ leaf: 'windows', enabled: true, speed: 5, curve: 'default', style: '' });
            renderAssignmentList();
        },
        'add-keybind-btn': () => {
            hyprConfig.keybinds.push({ mods: ['mainMod'], key: '', dispatcher: 'exec_cmd', arg: '', flags: {}, customCode: '' });
            renderKeybindList();
        },
        'add-submap-btn': () => {
            hyprConfig.submaps.push({ name: 'custom', triggerMods: ['ALT'], triggerKey: 'M', escapeKey: 'Escape', binds: [] });
            renderSubmapList();
        },
        'add-gesture-btn': () => {
            hyprConfig.gestures.push({ fingers: 3, direction: 'horizontal', action: 'workspace', mods: '', scale: 1.0, disable_inhibit: false });
            renderGestureList();
        },
        'add-windowrule-btn': () => {
            hyprConfig.windowrules.push({ name: '', match: { class: '' }, effects: { float: true } });
            renderWindowRuleList();
        },
        'add-workspacerule-btn': () => {
            hyprConfig.workspacerules.push({ workspace: '', monitor: '', default: false, persistent: false, gaps_in: '', gaps_out: '', border_size: '', no_border: false, no_rounding: false, decorate: true, layout: '', on_created_empty: '' });
            renderWorkspaceRuleList();
        },
        'add-smart-gaps-btn': () => {
            hyprConfig.workspacerules.push(
                { workspace: 'w[tv1]', monitor: '', default: false, persistent: false, gaps_in: 0, gaps_out: 0, border_size: 0, no_border: true, no_rounding: true, decorate: true, layout: '', on_created_empty: '' },
                { workspace: 'f[1]', monitor: '', default: false, persistent: false, gaps_in: 0, gaps_out: 0, border_size: 0, no_border: true, no_rounding: true, decorate: true, layout: '', on_created_empty: '' }
            );
            renderWorkspaceRuleList();
            showToast('Added Smart Gaps rules', 'success');
        },
        'add-layerrule-btn': () => {
            hyprConfig.layerrules.push({ name: '', match: { namespace: '' }, blur: true, ignore_alpha: 0.2, no_anim: false, dim_around: false, animation: '' });
            renderLayerRuleList();
        },
        'add-autostart-btn': () => {
            hyprConfig.autostart.push({ command: '' });
            renderAutostartList();
        },
        'add-event-btn': () => {
            hyprConfig.events.push({ event: 'window.active', argName: 'win', body: '-- Lua callback' });
            renderEventAndTimerLists();
        },
        'add-timer-btn': () => {
            hyprConfig.timers.push({ timeout: 5000, type: 'repeat', body: '-- Periodic task' });
            renderEventAndTimerLists();
        },
        'add-variable-btn': () => {
            hyprConfig.variables.push({ name: '', value: '' });
            renderVariableList();
        },
        'add-env-btn': () => {
            hyprConfig.env.push({ name: '', value: '', raw: false });
            renderEnvList();
        },
        'add-permission-btn': () => {
            hyprConfig.permissions.push({ binary: '', type: 'screencopy', mode: 'ask' });
            renderPermissionList();
        }
    };

    Object.entries(addHandlers).forEach(([id, fn]) => {
        document.getElementById(id)?.addEventListener('click', () => {
            fn();
            updatePreview();
        });
    });

    // ────────────────────── Preview Tabs, Copy, Download ──────────────────────

    document.querySelectorAll('.preview-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            previewMode = tab.getAttribute('data-mode');
            document.querySelectorAll('.preview-tab').forEach(t => {
                const active = t === tab;
                t.classList.toggle('active', active);
                t.setAttribute('aria-selected', String(active));
            });
            modularSubtabsEl.hidden = previewMode !== 'modular';
            lspBannerEl.hidden = previewMode !== 'lsp';
            updatePreview();
        });
    });

    modularSubtabsEl?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-subfile]');
        if (!btn) return;
        activeModularFile = btn.getAttribute('data-subfile');
        updatePreview();
    });

    copyButton?.addEventListener('click', () => {
        const text = getCurrentOutputText();
        navigator.clipboard.writeText(text).then(() => {
            copyButton.textContent = 'Copied';
            copyButton.classList.add('copied');
            showToast('Copied to clipboard', 'success');
            setTimeout(() => {
                copyButton.textContent = 'Copy';
                copyButton.classList.remove('copied');
            }, 1600);
        }).catch(() => {
            showToast('Clipboard write failed — copy manually', 'error');
        });
    });

    downloadButton?.addEventListener('click', () => {
        const text = getCurrentOutputText();
        const filename = previewMode === 'lsp'
            ? 'luarc.json'
            : (previewMode === 'modular' ? activeModularFile.split('/').pop() : 'hyprland.lua');
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Downloaded ' + filename, 'success');
    });

    // ────────────────────── Starter Presets & Reset ──────────────────────

    presetSelectEl?.addEventListener('change', () => {
        const key = presetSelectEl.value;
        if (!key || !HyprGen.STARTER_PRESETS[key]) return;
        const preset = HyprGen.STARTER_PRESETS[key];
        hyprConfig = preset.apply();
        initStaticFields();
        renderAllLists();
        updatePreview();
        presetSelectEl.value = '';
        showToast('Loaded preset: ' + preset.label, 'success');
    });

    document.getElementById('reset-btn')?.addEventListener('click', () => {
        if (!confirm('Reset all settings to Hyprland Lua defaults?')) return;
        hyprConfig = HyprGen.cloneState(HyprGen.DEFAULT_CONFIG);
        initStaticFields();
        renderAllLists();
        updatePreview();
        showToast('Reset to Lua defaults', 'success');
    });

    // ────────────────────── Import & .conf Migration Modal ──────────────────────

    function updateDetectedFormatBadge() {
        const val = importTextareaEl.value;
        if (!val.trim()) {
            importDetectedBadgeEl.textContent = 'Auto-detect';
            return;
        }
        const fmt = HyprGen.detectFormat(val);
        importDetectedBadgeEl.textContent = fmt === 'lua' ? 'Detected: hyprland.lua' : 'Detected: legacy .conf (will migrate to Lua)';
    }

    document.getElementById('open-import-btn')?.addEventListener('click', () => {
        importModalEl.hidden = false;
        importTextareaEl.focus();
    });

    document.getElementById('close-import-btn')?.addEventListener('click', () => { importModalEl.hidden = true; });
    document.getElementById('cancel-import-btn')?.addEventListener('click', () => { importModalEl.hidden = true; });
    importModalEl?.addEventListener('click', (e) => {
        if (e.target === importModalEl) importModalEl.hidden = true;
    });

    importTextareaEl?.addEventListener('input', updateDetectedFormatBadge);

    importFileInputEl?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            importTextareaEl.value = ev.target.result || '';
            updateDetectedFormatBadge();
        };
        reader.readAsText(file);
        e.target.value = '';
    });

    document.getElementById('apply-import-btn')?.addEventListener('click', () => {
        const raw = importTextareaEl.value;
        if (!raw.trim()) {
            showToast('Paste or select a config file first', 'error');
            return;
        }
        try {
            const res = HyprGen.importConfigAuto(raw, HyprGen.DEFAULT_CONFIG);
            hyprConfig = deepEnsure(res.config, HyprGen.DEFAULT_CONFIG);
            initStaticFields();
            renderAllLists();
            updatePreview();
            importModalEl.hidden = true;

            const s = res.stats;
            const summary = `${s.keybinds} binds, ${s.windowrules} rules, ${s.monitors} monitors`;
            if (res.format === 'conf') {
                showToast(`Migrated .conf → Lua (${summary})`, 'success');
            } else {
                showToast(`Imported hyprland.lua (${summary})`, 'success');
            }
        } catch (err) {
            showToast('Import failed: ' + err.message, 'error');
        }
    });

    // ────────────────────── Initialize ──────────────────────

    renderPresetStrips();
    initStaticFields();
    renderAllLists();
    showCategory('general');
    updatePreview();
});
