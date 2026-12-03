(function (root) {
    'use strict';

    const HyprGen = (root.HyprGen = root.HyprGen || {});

    const LUA_IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
    const LUA_KEYWORDS = new Set([
        'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for',
        'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or',
        'repeat', 'return', 'then', 'true', 'until', 'while'
    ]);

    /**
     * Quote and escape a JS string into a valid double-quoted Lua string literal.
     */
    function luaStr(val) {
        const s = String(val ?? '');
        return '"' + s
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"')
            .replace(/\n/g, '\\n')
            .replace(/\r/g, '\\r')
            .replace(/\t/g, '\\t') + '"';
    }

    /**
     * Format a Lua table key; uses bare identifier when valid, otherwise ["key"].
     */
    function luaKey(k) {
        const key = String(k);
        if (LUA_IDENT_RE.test(key) && !LUA_KEYWORDS.has(key)) {
            return key;
        }
        return '[' + luaStr(key) + ']';
    }

    function indentStr(depth) {
        return '    '.repeat(depth);
    }

    /**
     * Format a number cleanly for Lua (preserving decimals only where needed).
     */
    function luaNum(n) {
        const num = Number(n);
        if (!Number.isFinite(num)) return '0';
        return String(num);
    }

    /**
     * Convert a border/color config structure into a Lua literal string or gradient table.
     * Returns null if completely empty.
     */
    function formatColorOrGradient(val) {
        if (!val) return null;
        if (typeof val === 'string') {
            const trimmed = val.trim();
            return trimmed ? luaStr(trimmed) : null;
        }
        if (typeof val === 'object') {
            const colors = Array.isArray(val.colors) ? val.colors.map(c => String(c || '').trim()).filter(Boolean) : [];
            if (!colors.length) return null;
            if (val.mode === 'solid' || colors.length === 1) {
                return luaStr(colors[0]);
            }
            const angle = Number(val.angle);
            const parts = ['colors = { ' + colors.map(luaStr).join(', ') + ' }'];
            if (Number.isFinite(angle) && angle !== 0) {
                parts.push('angle = ' + luaNum(angle));
            }
            return '{ ' + parts.join(', ') + ' }';
        }
        return null;
    }

    /**
     * Sanitize identifier name for Lua local variables.
     */
    function sanitizeVarName(name) {
        let clean = String(name || '').trim().replace(/^\$/, '');
        clean = clean.replace(/[^A-Za-z0-9_]/g, '_');
        if (!clean || /^[0-9]/.test(clean) || LUA_KEYWORDS.has(clean)) {
            return null;
        }
        return clean;
    }

    /**
     * Build a map of defined local variables -> true, and emit `local x = "..."` lines.
     */
    function collectDefinedVars(cfg) {
        const set = new Set();
        (cfg.variables || []).forEach(v => {
            const clean = sanitizeVarName(v && v.name);
            if (clean) set.add(clean);
        });
        return set;
    }

    /**
     * Format a string argument that may reference a defined `$variable`.
     * Example: `$terminal` -> `terminal` (or `vars.terminal` in modular mode),
     * `$terminal --hold` -> `terminal .. " --hold"`.
     */
    function formatArgExpr(rawArg, definedVars, varPrefix) {
        const s = String(rawArg ?? '').trim();
        if (!s) return '""';
        const prefix = varPrefix || '';

        // Direct $var match
        if (s.startsWith('$')) {
            const restMatch = s.match(/^\$([A-Za-z_][A-Za-z0-9_]*)([\s\S]*)$/);
            if (restMatch && definedVars.has(restMatch[1])) {
                const ref = prefix + restMatch[1];
                const tail = restMatch[2];
                if (!tail) return ref;
                return ref + ' .. ' + luaStr(tail);
            }
        }
        return luaStr(s);
    }

    /**
     * Format key combination for hl.bind(keyExpr, ...).
     * Combines modifiers (resolving $mainMod / mainMod local variable) and key with " + ".
     */
    function formatKeyCombo(mods, key, definedVars, varPrefix) {
        const modList = Array.isArray(mods) ? mods.map(m => String(m || '').trim()).filter(Boolean) : [];
        const cleanKey = String(key || '').trim();
        const prefix = varPrefix || '';

        if (!modList.length) {
            return luaStr(cleanKey);
        }

        const firstClean = modList[0].replace(/^\$/, '');
        if (definedVars.has(firstClean)) {
            const rest = modList.slice(1).concat(cleanKey ? [cleanKey] : []);
            const varRef = prefix + firstClean;
            if (!rest.length) return varRef;
            return varRef + ' .. ' + luaStr(' + ' + rest.join(' + '));
        }

        const allParts = modList.map(m => m.replace(/^\$/, '')).concat(cleanKey ? [cleanKey] : []);
        return luaStr(allParts.join(' + '));
    }

    /**
     * Format a single dispatcher call or inline Lua function for hl.bind / hl.define_submap.
     */
    function formatDispatcher(bind, definedVars, varPrefix, baseIndent) {
        const d = bind.dispatcher || 'exec_cmd';
        const arg = String(bind.arg ?? '').trim();
        const pad = indentStr(baseIndent || 0);

        if (d === 'custom_fn') {
            const bodyLines = String(bind.customCode || '-- custom action')
                .split('\n')
                .map(l => (l.trim() ? pad + '    ' + l : ''));
            return 'function()\n' + bodyLines.join('\n') + '\n' + pad + 'end';
        }

        switch (d) {
            case 'exec_cmd':
                return 'hl.dsp.exec_cmd(' + formatArgExpr(arg || 'kitty', definedVars, varPrefix) + ')';
            case 'exec_raw':
                return 'hl.dsp.exec_raw(' + formatArgExpr(arg || '', definedVars, varPrefix) + ')';
            case 'exit':
                return 'hl.dsp.exit()';
            case 'force_renderer_reload':
                return 'hl.dsp.force_renderer_reload()';
            case 'dpms':
                return 'hl.dsp.dpms({ action = ' + luaStr(arg || 'toggle') + ' })';
            case 'pass':
                return 'hl.dsp.pass({ window = ' + luaStr(arg || '.*') + ' })';
            case 'submap':
                return 'hl.dsp.submap(' + luaStr(arg || 'reset') + ')';
            case 'focus.direction':
                return 'hl.dsp.focus({ direction = ' + luaStr(arg || 'left') + ' })';
            case 'focus.workspace': {
                const wsVal = /^\d+$/.test(arg) ? arg : luaStr(arg || '1');
                return 'hl.dsp.focus({ workspace = ' + wsVal + ' })';
            }
            case 'focus.monitor':
                return 'hl.dsp.focus({ monitor = ' + luaStr(arg || '+1') + ' })';
            case 'window.close':
                return 'hl.dsp.window.close()';
            case 'window.kill':
                return 'hl.dsp.window.kill()';
            case 'window.float':
                return 'hl.dsp.window.float({ action = ' + luaStr(arg || 'toggle') + ' })';
            case 'window.fullscreen': {
                const mode = arg === 'maximized' ? 'maximized' : 'fullscreen';
                return 'hl.dsp.window.fullscreen({ mode = ' + luaStr(mode) + ', action = "toggle" })';
            }
            case 'window.pseudo':
                return 'hl.dsp.window.pseudo()';
            case 'window.pin':
                return 'hl.dsp.window.pin()';
            case 'window.center':
                return 'hl.dsp.window.center()';
            case 'window.drag':
                return 'hl.dsp.window.drag()';
            case 'window.resize':
                return 'hl.dsp.window.resize()';
            case 'window.resize_delta': {
                const parts = arg.split(',').map(p => parseFloat(p.trim()));
                const x = Number.isFinite(parts[0]) ? parts[0] : 20;
                const y = Number.isFinite(parts[1]) ? parts[1] : 0;
                return 'hl.dsp.window.resize({ x = ' + luaNum(x) + ', y = ' + luaNum(y) + ', relative = true })';
            }
            case 'window.move_workspace': {
                const wsVal = /^\d+$/.test(arg) ? arg : luaStr(arg || '1');
                return 'hl.dsp.window.move({ workspace = ' + wsVal + ' })';
            }
            case 'window.move_workspace_silent': {
                const wsVal = /^\d+$/.test(arg) ? arg : luaStr(arg || '1');
                return 'hl.dsp.window.move({ workspace = ' + wsVal + ', follow = false })';
            }
            case 'window.swap':
                return 'hl.dsp.window.swap({ direction = ' + luaStr(arg || 'l') + ' })';
            case 'window.cycle_next':
                return 'hl.dsp.window.cycle_next()';
            case 'window.cycle_prev':
                return 'hl.dsp.window.cycle_prev()';
            case 'window.tag':
                return 'hl.dsp.window.tag({ tag = ' + luaStr(arg || 'tag') + ' })';
            case 'workspace.toggle_special': {
                const cleanSpecial = (arg || 'magic').replace(/^special:/, '');
                return 'hl.dsp.workspace.toggle_special(' + luaStr(cleanSpecial) + ')';
            }
            case 'workspace.move':
                return 'hl.dsp.workspace.move({ monitor = ' + luaStr(arg || '+1') + ' })';
            case 'layout':
                return 'hl.dsp.layout(' + luaStr(arg || 'togglesplit') + ')';
            case 'group.toggle':
                return 'hl.dsp.group.toggle()';
            case 'group.next':
                return 'hl.dsp.group.next()';
            case 'group.prev':
                return 'hl.dsp.group.prev()';
            case 'group.lock':
                return 'hl.dsp.group.lock()';
            default:
                return 'hl.dsp.exec_cmd(' + luaStr(arg || '') + ')';
        }
    }

    /**
     * Format optional 3rd argument flags table for hl.bind.
     * Enforces Hyprland's rule that mouse=true cannot coexist with locked/repeating/release.
     */
    function formatBindFlags(bind) {
        const f = bind.flags || {};
        const entries = [];
        if (f.mouse) {
            entries.push('mouse = true');
        } else {
            if (f.locked) entries.push('locked = true');
            if (f.repeating) entries.push('repeating = true');
            if (f.release) entries.push('release = true');
        }
        if (f.non_consuming) entries.push('non_consuming = true');
        if (f.bypass) entries.push('bypass = true');
        if (f.transparent) entries.push('transparent = true');
        if (f.ignore_mods) entries.push('ignore_mods = true');
        if (f.description && String(f.description).trim()) {
            entries.push('description = ' + luaStr(String(f.description).trim()));
        }
        if (!entries.length) return '';
        return ', { ' + entries.join(', ') + ' }';
    }

    /**
     * Render a plain JS key-value object into indented Lua table entries.
     */
    function renderPlainFields(obj, depth, customHandlers) {
        const lines = [];
        const pad = indentStr(depth);
        if (!obj || typeof obj !== 'object') return lines;

        for (const k of Object.keys(obj)) {
            const v = obj[k];
            if (v === undefined || v === null || v === '') continue;

            if (customHandlers && customHandlers[k]) {
                const rendered = customHandlers[k](v, depth);
                if (rendered !== null && rendered !== undefined) {
                    lines.push(pad + luaKey(k) + ' = ' + rendered + ',');
                }
                continue;
            }

            if (Array.isArray(v)) {
                lines.push(pad + luaKey(k) + ' = { ' + v.map(x => typeof x === 'number' ? luaNum(x) : luaStr(x)).join(', ') + ' },');
            } else if (typeof v === 'object') {
                const inner = renderPlainFields(v, depth + 1, customHandlers && customHandlers[k + '.*']);
                if (inner.length) {
                    lines.push(pad + luaKey(k) + ' = {\n' + inner.join('\n') + '\n' + pad + '},');
                }
            } else if (typeof v === 'boolean') {
                lines.push(pad + luaKey(k) + ' = ' + (v ? 'true' : 'false') + ',');
            } else if (typeof v === 'number') {
                lines.push(pad + luaKey(k) + ' = ' + luaNum(v) + ',');
            } else {
                lines.push(pad + luaKey(k) + ' = ' + luaStr(v) + ',');
            }
        }
        return lines;
    }

    /**
     * Format a `hl.config({ ... })` block for a list of top-level category specs.
     */
    function buildConfigCall(categories) {
        const blocks = [];
        for (const cat of categories) {
            if (!cat || !cat.data) continue;
            const inner = renderPlainFields(cat.data, 2, cat.customHandlers);
            if (inner.length) {
                blocks.push('    ' + luaKey(cat.name) + ' = {\n' + inner.join('\n') + '\n    },');
            }
        }
        if (!blocks.length) return '';
        return 'hl.config({\n' + blocks.join('\n') + '\n})';
    }

    function generateMonitorsCode(cfg) {
        const monitors = (cfg.monitors || []).filter(m => m && (m.mode || m.output !== undefined));
        if (!monitors.length) return '';
        const lines = [];
        monitors.forEach(m => {
            if (m.disabled) {
                lines.push(
                    'hl.monitor({\n' +
                    '    output = ' + luaStr(m.output || '') + ',\n' +
                    '    disabled = true,\n' +
                    '})'
                );
                return;
            }
            const fields = [
                '    output = ' + luaStr(m.output || '') + ',',
                '    mode = ' + luaStr(m.mode || 'preferred') + ',',
                '    position = ' + luaStr(m.position || 'auto') + ',',
                '    scale = ' + (m.scale === 'auto' || m.scale === '' || m.scale === undefined
                    ? '"auto"'
                    : (!isNaN(Number(m.scale)) ? luaNum(m.scale) : luaStr(m.scale))) + ','
            ];
            const transform = Number(m.transform);
            if (Number.isFinite(transform) && transform !== 0) {
                fields.push('    transform = ' + luaNum(transform) + ',');
            }
            const vrr = Number(m.vrr);
            if (Number.isFinite(vrr) && vrr !== -1) {
                fields.push('    vrr = ' + luaNum(vrr) + ',');
            }
            if (m.cm && m.cm !== 'srgb') {
                fields.push('    cm = ' + luaStr(m.cm) + ',');
            }
            const bitdepth = Number(m.bitdepth);
            if (Number.isFinite(bitdepth) && bitdepth !== 8) {
                fields.push('    bitdepth = ' + luaNum(bitdepth) + ',');
            }
            lines.push('hl.monitor({\n' + fields.join('\n') + '\n})');
        });
        return lines.join('\n\n');
    }

    function generateEnvCode(cfg) {
        const envVars = (cfg.env || []).filter(e => e && e.name && e.name.trim());
        if (!envVars.length) return '';
        return envVars.map(e => {
            const valExpr = e.raw ? String(e.value || '""') : luaStr(e.value ?? '');
            return 'hl.env(' + luaStr(e.name.trim()) + ', ' + valExpr + ')';
        }).join('\n');
    }

    function generateAutostartAndEventsCode(cfg) {
        const chunks = [];
        const autostart = (cfg.autostart || []).filter(a => a && a.command && a.command.trim());
        if (autostart.length) {
            const body = autostart.map(a => '    hl.exec_cmd(' + luaStr(a.command.trim()) + ')').join('\n');
            chunks.push('hl.on("hyprland.start", function()\n' + body + '\nend)');
        }

        const events = (cfg.events || []).filter(ev => ev && ev.event && ev.body && ev.body.trim());
        events.forEach(ev => {
            const arg = sanitizeVarName(ev.argName) || '';
            const bodyLines = String(ev.body).split('\n').map(l => (l.trim() ? '    ' + l : '')).join('\n');
            chunks.push('hl.on(' + luaStr(ev.event.trim()) + ', function(' + arg + ')\n' + bodyLines + '\nend)');
        });

        const timers = (cfg.timers || []).filter(t => t && t.body && t.body.trim());
        timers.forEach(t => {
            const bodyLines = String(t.body).split('\n').map(l => (l.trim() ? '    ' + l : '')).join('\n');
            const timeout = Number.isFinite(Number(t.timeout)) ? Number(t.timeout) : 5000;
            const type = t.type === 'oneshot' ? 'oneshot' : 'repeat';
            chunks.push(
                'hl.timer(function()\n' +
                bodyLines + '\n' +
                'end, { timeout = ' + luaNum(timeout) + ', type = ' + luaStr(type) + ' })'
            );
        });

        return chunks.join('\n\n');
    }

    function generateAppearanceConfigCode(cfg) {
        const activeLayout = cfg.general && cfg.general.layout ? cfg.general.layout : 'dwindle';

        const colHandlers = {
            active_border: (v) => formatColorOrGradient(v),
            inactive_border: (v) => formatColorOrGradient(v),
            nogroup_border: (v) => formatColorOrGradient(v),
            nogroup_border_active: (v) => formatColorOrGradient(v)
        };

        const generalClean = Object.assign({}, cfg.general);
        const colObj = generalClean.col;
        delete generalClean.col;

        // Build general fields preserving col cleanly
        const categories = [
            {
                name: 'general',
                data: Object.assign({}, generalClean, colObj ? { col: colObj } : {}),
                customHandlers: {
                    'col.*': colHandlers
                }
            },
            {
                name: 'decoration',
                data: cfg.decoration,
                customHandlers: {
                    'shadow.*': {
                        offset: (v) => {
                            if (Array.isArray(v) && v.length >= 2) {
                                return '{ ' + luaNum(v[0]) + ', ' + luaNum(v[1]) + ' }';
                            }
                            return '{ 0, 0 }';
                        }
                    }
                }
            },
            {
                name: 'animations',
                data: cfg.animations
            }
        ];

        // Include active layout config and any other configured layouts
        const layoutNames = ['dwindle', 'master', 'scrolling'];
        layoutNames.forEach(ln => {
            if (cfg[ln] && (ln === activeLayout || ln === 'dwindle' || ln === 'master' || ln === 'scrolling')) {
                categories.push({ name: ln, data: cfg[ln] });
            }
        });

        // Custom-handle nested general.col manually inside renderPlainFields
        // Note: renderPlainFields uses customHandlers[k + '.*'] for child objects.
        // Adjust category 0 customHandlers to pass colHandlers under 'col.*'
        const blocks = [];
        // General
        if (cfg.general) {
            const genData = cfg.general;
            const genLines = [];
            for (const k of Object.keys(genData)) {
                if (k === 'col' || k === 'snap') continue;
                const v = genData[k];
                if (v === undefined || v === null || v === '') continue;
                genLines.push('        ' + luaKey(k) + ' = ' + (typeof v === 'boolean' ? (v ? 'true' : 'false') : typeof v === 'number' ? luaNum(v) : luaStr(v)) + ',');
            }
            if (genData.col) {
                const colLines = [];
                for (const ck of Object.keys(genData.col)) {
                    const formatted = formatColorOrGradient(genData.col[ck]);
                    if (formatted) colLines.push('            ' + luaKey(ck) + ' = ' + formatted + ',');
                }
                if (colLines.length) {
                    genLines.push('        col = {\n' + colLines.join('\n') + '\n        },');
                }
            }
            if (genData.snap) {
                const snapInner = renderPlainFields(genData.snap, 3);
                if (snapInner.length) {
                    genLines.push('        snap = {\n' + snapInner.join('\n') + '\n        },');
                }
            }
            if (genLines.length) {
                blocks.push('    general = {\n' + genLines.join('\n') + '\n    },');
            }
        }

        // Decoration
        if (cfg.decoration) {
            const decInner = renderPlainFields(cfg.decoration, 2, {
                'shadow.*': {
                    offset: (v) => Array.isArray(v) && v.length >= 2
                        ? '{ ' + luaNum(v[0]) + ', ' + luaNum(v[1]) + ' }'
                        : '{ 0, 0 }'
                }
            });
            if (decInner.length) {
                blocks.push('    decoration = {\n' + decInner.join('\n') + '\n    },');
            }
        }

        // Animations master options
        if (cfg.animations) {
            const animInner = renderPlainFields(cfg.animations, 2);
            if (animInner.length) {
                blocks.push('    animations = {\n' + animInner.join('\n') + '\n    },');
            }
        }

        // Layouts
        layoutNames.forEach(ln => {
            if (!cfg[ln]) return;
            const inner = renderPlainFields(cfg[ln], 2);
            if (inner.length) {
                blocks.push('    ' + ln + ' = {\n' + inner.join('\n') + '\n    },');
            }
        });

        if (!blocks.length) return '';
        return 'hl.config({\n' + blocks.join('\n') + '\n})';
    }

    function generateCurvesAndAnimationsCode(cfg) {
        const chunks = [];
        const curveTypeByName = new Map();

        const curves = (cfg.curves || []).filter(c => c && c.name && c.name.trim());
        if (curves.length) {
            const curveLines = [];
            curves.forEach(c => {
                const name = c.name.trim();
                const type = c.type === 'spring' ? 'spring' : 'bezier';
                curveTypeByName.set(name, type);
                if (type === 'spring') {
                    curveLines.push(
                        'hl.curve(' + luaStr(name) + ', {\n' +
                        '    type = "spring",\n' +
                        '    mass = ' + luaNum(c.mass ?? 1) + ',\n' +
                        '    stiffness = ' + luaNum(c.stiffness ?? 80) + ',\n' +
                        '    dampening = ' + luaNum(c.dampening ?? 16) + ',\n' +
                        '})'
                    );
                } else {
                    const p1 = (c.points && c.points[0]) || [0.25, 0.1];
                    const p2 = (c.points && c.points[1]) || [0.25, 1.0];
                    curveLines.push(
                        'hl.curve(' + luaStr(name) + ', {\n' +
                        '    type = "bezier",\n' +
                        '    points = { { ' + luaNum(p1[0]) + ', ' + luaNum(p1[1]) + ' }, { ' + luaNum(p2[0]) + ', ' + luaNum(p2[1]) + ' } },\n' +
                        '})'
                    );
                }
            });
            chunks.push(curveLines.join('\n\n'));
        }

        const assigns = (cfg.assignments || []).filter(a => a && a.leaf);
        if (assigns.length) {
            const animLines = [];
            assigns.forEach(a => {
                if (!a.enabled) {
                    animLines.push(
                        'hl.animation({ leaf = ' + luaStr(a.leaf) + ', enabled = false })'
                    );
                    return;
                }
                const fields = [
                    'leaf = ' + luaStr(a.leaf),
                    'enabled = true',
                    'speed = ' + luaNum(a.speed ?? 5)
                ];
                const curveName = a.curve && a.curve !== 'default' ? String(a.curve).trim() : '';
                if (curveName) {
                    const cType = curveTypeByName.get(curveName) === 'spring' ? 'spring' : 'bezier';
                    fields.push(cType + ' = ' + luaStr(curveName));
                }
                if (a.style && String(a.style).trim()) {
                    fields.push('style = ' + luaStr(String(a.style).trim()));
                }
                animLines.push('hl.animation({ ' + fields.join(', ') + ' })');
            });
            chunks.push(animLines.join('\n'));
        }

        return chunks.join('\n\n');
    }

    function generateInputAndDevicesCode(cfg) {
        const chunks = [];
        const configCall = buildConfigCall([
            { name: 'input', data: cfg.input },
            { name: 'gestures', data: cfg.gesturesConfig }
        ]);
        if (configCall) chunks.push(configCall);

        const devices = (cfg.devices || []).filter(d => d && d.name && d.name.trim());
        if (devices.length) {
            const devLines = devices.map(d => {
                const inner = renderPlainFields(d, 1);
                return 'hl.device({\n' + inner.join('\n') + '\n})';
            });
            chunks.push(devLines.join('\n\n'));
        }

        return chunks.join('\n\n');
    }

    function generateSystemConfigCode(cfg) {
        const chunks = [];
        const configCall = buildConfigCall([
            { name: 'cursor', data: cfg.cursor },
            { name: 'xwayland', data: cfg.xwayland },
            { name: 'render', data: cfg.render },
            { name: 'ecosystem', data: cfg.ecosystem },
            { name: 'misc', data: cfg.misc }
        ]);
        if (configCall) chunks.push(configCall);

        const perms = (cfg.permissions || []).filter(p => p && p.binary && p.binary.trim());
        if (perms.length) {
            const permLines = perms.map(p =>
                'hl.permission({\n' +
                '    binary = ' + luaStr(p.binary.trim()) + ',\n' +
                '    type = ' + luaStr(p.type || 'screencopy') + ',\n' +
                '    mode = ' + luaStr(p.mode || 'ask') + ',\n' +
                '})'
            );
            chunks.push(permLines.join('\n\n'));
        }

        return chunks.join('\n\n');
    }

    function generateGesturesCode(cfg) {
        const gestures = (cfg.gestures || []).filter(g => g && g.direction && g.action);
        if (!gestures.length) return '';
        return gestures.map(g => {
            const fields = [
                '    fingers = ' + luaNum(g.fingers ?? 3) + ',',
                '    direction = ' + luaStr(g.direction) + ','
            ];
            if (g.mods && String(g.mods).trim()) {
                fields.push('    mods = ' + luaStr(String(g.mods).trim()) + ',');
            }
            if (Number.isFinite(Number(g.scale)) && Number(g.scale) !== 1.0) {
                fields.push('    scale = ' + luaNum(g.scale) + ',');
            }
            if (g.disable_inhibit) {
                fields.push('    disable_inhibit = true,');
            }
            if (g.action === 'custom' && g.customCode) {
                const body = String(g.customCode).split('\n').map(l => (l.trim() ? '        ' + l : '')).join('\n');
                fields.push('    action = function()\n' + body + '\n    end,');
            } else if (g.action === 'dispatcher' && g.dispatcherCode) {
                fields.push('    action = function()\n        hl.dispatch(' + g.dispatcherCode.trim() + ')\n    end,');
            } else {
                fields.push('    action = ' + luaStr(g.action) + ',');
            }
            return 'hl.gesture({\n' + fields.join('\n') + '\n})';
        }).join('\n\n');
    }

    function generateKeybindsCode(cfg, definedVars, varPrefix) {
        const chunks = [];

        // Workspace 1..10 loop
        const loop = cfg.workspaceLoop;
        if (loop && loop.enabled) {
            const focusKey = formatKeyCombo(loop.modsFocus || ['mainMod'], '', definedVars, varPrefix)
                .replace(/ \+ "$/, ' + "')
                .replace(/"$/, '');
            const focusExpr = buildLoopKeyExpr(loop.modsFocus || ['mainMod'], definedVars, varPrefix);
            const moveExpr = buildLoopKeyExpr(loop.modsMove || ['mainMod', 'SHIFT'], definedVars, varPrefix);
            const loopLines = [
                'for i = 1, 10 do',
                '    local key = i % 10',
                '    hl.bind(' + focusExpr + ', hl.dsp.focus({ workspace = i }))',
                '    hl.bind(' + moveExpr + ', hl.dsp.window.move({ workspace = i }))'
            ];
            if (loop.includeSilent) {
                const silentExpr = buildLoopKeyExpr(loop.modsSilentMove || ['mainMod', 'CTRL'], definedVars, varPrefix);
                loopLines.push('    hl.bind(' + silentExpr + ', hl.dsp.window.move({ workspace = i, follow = false }))');
            }
            loopLines.push('end');
            void focusKey;
            chunks.push(loopLines.join('\n'));
        }

        // Individual keybinds
        const binds = (cfg.keybinds || []).filter(b => b && b.key && b.key.trim());
        if (binds.length) {
            const bindLines = binds.map(b => {
                const keyExpr = formatKeyCombo(b.mods, b.key, definedVars, varPrefix);
                const dspExpr = formatDispatcher(b, definedVars, varPrefix, 0);
                const flagsExpr = formatBindFlags(b);
                return 'hl.bind(' + keyExpr + ', ' + dspExpr + flagsExpr + ')';
            });
            chunks.push(bindLines.join('\n'));
        }

        // Submaps
        const submaps = (cfg.submaps || []).filter(s => s && s.name && s.name.trim());
        submaps.forEach(s => {
            const smLines = [];
            if (s.triggerKey && s.triggerKey.trim()) {
                const trigExpr = formatKeyCombo(s.triggerMods || [], s.triggerKey, definedVars, varPrefix);
                smLines.push('hl.bind(' + trigExpr + ', hl.dsp.submap(' + luaStr(s.name.trim()) + '))');
            }
            const innerLines = [];
            (s.binds || []).filter(b => b && b.key && b.key.trim()).forEach(b => {
                const keyExpr = formatKeyCombo(b.mods, b.key, definedVars, varPrefix);
                const dspExpr = formatDispatcher(b, definedVars, varPrefix, 1);
                const flagsExpr = formatBindFlags(b);
                innerLines.push('    hl.bind(' + keyExpr + ', ' + dspExpr + flagsExpr + ')');
            });
            if (s.escapeKey && s.escapeKey.trim()) {
                innerLines.push('    hl.bind(' + luaStr(s.escapeKey.trim()) + ', hl.dsp.submap("reset"))');
            }
            smLines.push('hl.define_submap(' + luaStr(s.name.trim()) + ', function()\n' + innerLines.join('\n') + '\nend)');
            chunks.push(smLines.join('\n'));
        });

        return chunks.join('\n\n');
    }

    function buildLoopKeyExpr(mods, definedVars, varPrefix) {
        const modList = Array.isArray(mods) ? mods.map(m => String(m || '').trim()).filter(Boolean) : [];
        const prefix = varPrefix || '';
        if (!modList.length) return 'tostring(key)';
        const firstClean = modList[0].replace(/^\$/, '');
        if (definedVars.has(firstClean)) {
            const rest = modList.slice(1);
            const modStr = rest.length ? ' + ' + rest.join(' + ') + ' + ' : ' + ';
            return prefix + firstClean + ' .. ' + luaStr(modStr) + ' .. key';
        }
        return luaStr(modList.map(m => m.replace(/^\$/, '')).join(' + ') + ' + ') + ' .. key';
    }

    function generateWindowRulesCode(cfg) {
        const rules = (cfg.windowrules || []).filter(r => r && r.match && hasAnyEntry(r.match) && r.effects && hasAnyEntry(r.effects));
        if (!rules.length) return '';
        return rules.map(r => {
            const lines = [];
            if (r.name && String(r.name).trim()) {
                lines.push('    name = ' + luaStr(String(r.name).trim()) + ',');
            }
            const matchLines = renderPlainFields(r.match, 2);
            lines.push('    match = {\n' + matchLines.join('\n') + '\n    },');

            const effLines = renderPlainFields(r.effects, 1, {
                size: (v) => {
                    if (Array.isArray(v) && v.length >= 2) {
                        return '{ ' + luaNum(v[0]) + ', ' + luaNum(v[1]) + ' }';
                    }
                    if (typeof v === 'string' && v.trim()) {
                        const parts = v.split(/[,\s]+/).map(Number).filter(n => !isNaN(n));
                        if (parts.length >= 2) return '{ ' + luaNum(parts[0]) + ', ' + luaNum(parts[1]) + ' }';
                        return luaStr(v.trim());
                    }
                    return null;
                },
                border_color: (v) => formatColorOrGradient(v)
            });
            lines.push(...effLines);
            return 'hl.window_rule({\n' + lines.join('\n') + '\n})';
        }).join('\n\n');
    }

    function generateWorkspaceRulesCode(cfg) {
        const rules = (cfg.workspacerules || []).filter(w => w && w.workspace && String(w.workspace).trim());
        if (!rules.length) return '';
        return rules.map(w => {
            const fields = ['    workspace = ' + luaStr(String(w.workspace).trim()) + ','];
            if (w.monitor && w.monitor.trim()) fields.push('    monitor = ' + luaStr(w.monitor.trim()) + ',');
            if (w.default) fields.push('    default = true,');
            if (w.persistent) fields.push('    persistent = true,');
            if (w.gaps_in !== '' && w.gaps_in !== undefined && w.gaps_in !== null) fields.push('    gaps_in = ' + luaNum(w.gaps_in) + ',');
            if (w.gaps_out !== '' && w.gaps_out !== undefined && w.gaps_out !== null) fields.push('    gaps_out = ' + luaNum(w.gaps_out) + ',');
            if (w.border_size !== '' && w.border_size !== undefined && w.border_size !== null) fields.push('    border_size = ' + luaNum(w.border_size) + ',');
            if (w.no_border) fields.push('    no_border = true,');
            if (w.no_rounding) fields.push('    no_rounding = true,');
            if (w.decorate === false) fields.push('    decorate = false,');
            if (w.shadow === false) fields.push('    shadow = false,');
            if (w.layout && w.layout.trim()) fields.push('    layout = ' + luaStr(w.layout.trim()) + ',');
            if (w.on_created_empty && w.on_created_empty.trim()) fields.push('    on_created_empty = ' + luaStr(w.on_created_empty.trim()) + ',');
            return 'hl.workspace_rule({\n' + fields.join('\n') + '\n})';
        }).join('\n\n');
    }

    function generateLayerRulesCode(cfg) {
        const rules = (cfg.layerrules || []).filter(l => l && l.match && l.match.namespace && l.match.namespace.trim());
        if (!rules.length) return '';
        return rules.map(l => {
            const fields = [];
            if (l.name && l.name.trim()) fields.push('    name = ' + luaStr(l.name.trim()) + ',');
            fields.push('    match = { namespace = ' + luaStr(l.match.namespace.trim()) + ' },');
            if (l.blur) fields.push('    blur = true,');
            if (l.ignore_alpha !== '' && l.ignore_alpha !== undefined && l.ignore_alpha !== null && Number(l.ignore_alpha) > 0) {
                fields.push('    ignore_alpha = ' + luaNum(l.ignore_alpha) + ',');
            }
            if (l.no_anim) fields.push('    no_anim = true,');
            if (l.dim_around) fields.push('    dim_around = true,');
            if (l.animation && l.animation.trim()) fields.push('    animation = ' + luaStr(l.animation.trim()) + ',');
            return 'hl.layer_rule({\n' + fields.join('\n') + '\n})';
        }).join('\n\n');
    }

    function hasAnyEntry(obj) {
        if (!obj || typeof obj !== 'object') return false;
        return Object.keys(obj).some(k => {
            const v = obj[k];
            return v !== undefined && v !== null && v !== '';
        });
    }

    /**
     * Generate a single self-contained ~/.config/hypr/hyprland.lua string.
     */
    function generateSingleLua(cfg) {
        const definedVars = collectDefinedVars(cfg);
        const sections = [];

        const pushSec = (title, body) => {
            if (!body || !body.trim()) return;
            sections.push('-- ── ' + title + ' ' + '─'.repeat(Math.max(4, 52 - title.length)) + '\n\n' + body.trim());
        };

        // Variables
        const vars = (cfg.variables || []).filter(v => sanitizeVarName(v && v.name));
        if (vars.length) {
            const varLines = vars.map(v => 'local ' + sanitizeVarName(v.name) + ' = ' + luaStr(v.value ?? ''));
            pushSec('Variables', varLines.join('\n'));
        }

        pushSec('Monitors', generateMonitorsCode(cfg));
        pushSec('Environment Variables', generateEnvCode(cfg));
        pushSec('Autostart, Events & Timers', generateAutostartAndEventsCode(cfg));

        // Merge general/appearance/input/system into tidy hl.config blocks
        pushSec('Appearance & Layouts', generateAppearanceConfigCode(cfg));
        pushSec('Curves & Animations', generateCurvesAndAnimationsCode(cfg));
        pushSec('Input & Devices', generateInputAndDevicesCode(cfg));
        pushSec('Gestures', generateGesturesCode(cfg));
        pushSec('Keybinds & Submaps', generateKeybindsCode(cfg, definedVars, ''));
        pushSec('Window Rules', generateWindowRulesCode(cfg));
        pushSec('Workspace Rules', generateWorkspaceRulesCode(cfg));
        pushSec('Layer Rules', generateLayerRulesCode(cfg));
        pushSec('System, Cursor, XWayland, Render & Permissions', generateSystemConfigCode(cfg));

        const header = '-- Hyprland Lua Configuration (v0.55+)\n-- Save to ~/.config/hypr/hyprland.lua\n';
        return header + '\n' + sections.join('\n\n') + '\n';
    }

    /**
     * Generate modular ~/.config/hypr/ structure using require().
     */
    function generateModularLua(cfg) {
        const definedVars = collectDefinedVars(cfg);
        const files = {};

        const vars = (cfg.variables || []).filter(v => sanitizeVarName(v && v.name));
        const varsLines = ['local M = {}', ''];
        vars.forEach(v => {
            varsLines.push('M.' + sanitizeVarName(v.name) + ' = ' + luaStr(v.value ?? ''));
        });
        varsLines.push('', 'return M');
        files['config/vars.lua'] = '-- Shared local variables\n' + varsLines.join('\n') + '\n';

        const monitorsBody = generateMonitorsCode(cfg);
        files['config/monitors.lua'] = '-- Monitors\n' + (monitorsBody || '-- No monitors configured') + '\n';

        const appParts = [generateAppearanceConfigCode(cfg), generateCurvesAndAnimationsCode(cfg)].filter(Boolean);
        files['config/appearance.lua'] = '-- General, Decoration, Layouts & Animations\n' + (appParts.join('\n\n') || '-- Defaults active') + '\n';

        const inputParts = [generateInputAndDevicesCode(cfg), generateGesturesCode(cfg)].filter(Boolean);
        files['config/input.lua'] = '-- Input, Devices & Gestures\n' + (inputParts.join('\n\n') || '-- Defaults active') + '\n';

        const keybindsBody = generateKeybindsCode(cfg, definedVars, 'vars.');
        const needVars = vars.length > 0 && keybindsBody.includes('vars.');
        files['config/keybinds.lua'] = '-- Keybinds & Submaps\n' +
            (needVars ? 'local vars = require("config.vars")\n\n' : '') +
            (keybindsBody || '-- No keybinds configured') + '\n';

        const ruleParts = [generateWindowRulesCode(cfg), generateWorkspaceRulesCode(cfg), generateLayerRulesCode(cfg)].filter(Boolean);
        files['config/rules.lua'] = '-- Window, Workspace & Layer Rules\n' + (ruleParts.join('\n\n') || '-- No rules configured') + '\n';

        const sysParts = [generateEnvCode(cfg), generateAutostartAndEventsCode(cfg), generateSystemConfigCode(cfg)].filter(Boolean);
        files['config/system.lua'] = '-- Environment, Autostart, Events & System Options\n' + (sysParts.join('\n\n') || '-- Defaults active') + '\n';

        files['hyprland.lua'] = [
            '-- Hyprland Modular Lua Entrypoint',
            '-- Place files inside ~/.config/hypr/ and reload with `hyprctl reload`',
            '',
            'require("config.vars")',
            'require("config.monitors")',
            'require("config.system")',
            'require("config.appearance")',
            'require("config.input")',
            'require("config.keybinds")',
            'require("config.rules")',
            ''
        ].join('\n');

        return files;
    }

    /**
     * Generate Lua Language Server (.luarc.json) pointing to Hyprland Lua stubs.
     */
    function generateLuarcJson() {
        const obj = {
            '$schema': 'https://raw.githubusercontent.com/LuaLS/vscode-lua/master/setting/schema.json',
            'runtime.version': 'LuaJIT',
            'workspace.library': [
                '/usr/share/hypr/stubs'
            ],
            'diagnostics.globals': ['hl']
        };
        return JSON.stringify(obj, null, 2) + '\n';
    }

    HyprGen.generateSingleLua = generateSingleLua;
    HyprGen.generateModularLua = generateModularLua;
    HyprGen.generateLuarcJson = generateLuarcJson;
    HyprGen.formatColorOrGradient = formatColorOrGradient;
})(typeof globalThis !== 'undefined' ? globalThis : window);
