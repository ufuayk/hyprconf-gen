(function (root) {
    'use strict';

    const HyprGen = (root.HyprGen = root.HyprGen || {});

    function deepMerge(target, src) {
        if (!src || typeof src !== 'object' || Array.isArray(src)) return target;
        for (const k of Object.keys(src)) {
            if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k])) {
                if (!target[k] || typeof target[k] !== 'object' || Array.isArray(target[k])) {
                    target[k] = {};
                }
                deepMerge(target[k], src[k]);
            } else if (src[k] !== undefined) {
                target[k] = src[k];
            }
        }
        return target;
    }

    /**
     * Auto-detect whether uploaded/pasted configuration is Lua (`hyprland.lua`) or legacy `.conf`.
     */
    function detectFormat(text) {
        const src = String(text || '');
        if (/\bhl\.(config|monitor|bind|env|curve|animation|window_rule|workspace_rule|layer_rule|gesture|device|permission|on|timer|define_submap)\s*\(/.test(src)) {
            return 'lua';
        }
        if (/^\s*local\s+[A-Za-z_]\w*\s*=/m.test(src) || /^\s*require\s*\(/m.test(src)) {
            return 'lua';
        }
        return 'conf';
    }

    // ────────────────────────── Legacy .conf -> Lua State Migrator ──────────────────────────

    function parseLegacyColorOrGradient(val) {
        const str = String(val || '').trim();
        if (!str) return null;
        const angleMatch = str.match(/(\d+(?:\.\d+)?)\s*deg\b/i);
        const angle = angleMatch ? parseFloat(angleMatch[1]) : 0;
        const withoutAngle = str.replace(/\d+(?:\.\d+)?\s*deg\b/gi, '').trim();
        // Split color tokens like rgba(...) rgb(...) 0xff...
        const colorTokens = withoutAngle.match(/rgba?\([^)]+\)|0x[0-9a-fA-F]{6,8}|#[0-9a-fA-F]{6,8}/g) || [];
        if (colorTokens.length > 1) {
            return { mode: 'gradient', colors: colorTokens, angle };
        }
        return { mode: 'solid', colors: [colorTokens[0] || str], angle: 0 };
    }

    function parseLegacyScalar(raw) {
        const v = String(raw ?? '').trim();
        if (v === 'true' || v === 'yes' || v === 'on') return true;
        if (v === 'false' || v === 'no' || v === 'off') return false;
        if (/^-?\d+(?:\.\d+)?$/.test(v)) return parseFloat(v);
        return v;
    }

    function mapLegacyDispatcherToLua(action, argStr) {
        const act = String(action || '').trim().toLowerCase();
        const arg = String(argStr || '').trim();
        switch (act) {
            case 'exec':
                return { dispatcher: 'exec_cmd', arg };
            case 'execr':
                return { dispatcher: 'exec_raw', arg };
            case 'killactive':
                return { dispatcher: 'window.close', arg: '' };
            case 'forcekillactive':
                return { dispatcher: 'window.kill', arg: '' };
            case 'exit':
                return { dispatcher: 'exit', arg: '' };
            case 'togglefloating':
                return { dispatcher: 'window.float', arg: arg || 'toggle' };
            case 'setfloating':
                return { dispatcher: 'window.float', arg: 'enable' };
            case 'settiled':
                return { dispatcher: 'window.float', arg: 'disable' };
            case 'fullscreen': {
                const mode = arg === '1' ? 'maximized' : 'fullscreen';
                return { dispatcher: 'window.fullscreen', arg: mode };
            }
            case 'pseudo':
                return { dispatcher: 'window.pseudo', arg: '' };
            case 'pin':
                return { dispatcher: 'window.pin', arg: '' };
            case 'centerwindow':
                return { dispatcher: 'window.center', arg: '' };
            case 'movewindow':
                if (['l', 'r', 'u', 'd'].includes(arg)) {
                    return { dispatcher: 'window.swap', arg };
                }
                return { dispatcher: 'window.drag', arg: '' };
            case 'resizewindow':
                return { dispatcher: 'window.resize', arg: '' };
            case 'resizeactive':
                return { dispatcher: 'window.resize_delta', arg: arg.replace(/\s+/g, ', ') };
            case 'movefocus': {
                const dirMap = { l: 'left', r: 'right', u: 'up', d: 'down' };
                return { dispatcher: 'focus.direction', arg: dirMap[arg] || arg || 'left' };
            }
            case 'workspace':
                return { dispatcher: 'focus.workspace', arg: arg || '1' };
            case 'focusmonitor':
                return { dispatcher: 'focus.monitor', arg: arg || '+1' };
            case 'movetoworkspace':
                return { dispatcher: 'window.move_workspace', arg: arg || '1' };
            case 'movetoworkspacesilent':
                return { dispatcher: 'window.move_workspace_silent', arg: arg || '1' };
            case 'togglespecialworkspace':
                return { dispatcher: 'workspace.toggle_special', arg: (arg || 'magic').replace(/^special:/, '') };
            case 'movecurrentworkspacetomonitor':
                return { dispatcher: 'workspace.move', arg: arg || '+1' };
            case 'swapwindow':
                return { dispatcher: 'window.swap', arg: arg || 'l' };
            case 'cyclenext':
                return { dispatcher: arg === 'prev' ? 'window.cycle_prev' : 'window.cycle_next', arg: '' };
            case 'togglesplit':
                return { dispatcher: 'layout', arg: 'togglesplit' };
            case 'swapsplit':
                return { dispatcher: 'layout', arg: 'swapsplit' };
            case 'layoutmsg':
                return { dispatcher: 'layout', arg };
            case 'togglegroup':
                return { dispatcher: 'group.toggle', arg: '' };
            case 'changegroupactive':
                return { dispatcher: arg === 'b' ? 'group.prev' : 'group.next', arg: '' };
            case 'lockgroups':
                return { dispatcher: 'group.lock', arg: '' };
            case 'submap':
                return { dispatcher: 'submap', arg: arg || 'reset' };
            case 'pass':
                return { dispatcher: 'pass', arg };
            case 'dpms':
                return { dispatcher: 'dpms', arg: arg || 'toggle' };
            case 'forcerendererreload':
                return { dispatcher: 'force_renderer_reload', arg: '' };
            case 'tagwindow':
                return { dispatcher: 'window.tag', arg };
            default:
                return {
                    dispatcher: 'custom_fn',
                    arg: '',
                    customCode: '-- Migrated legacy dispatcher: ' + act + (arg ? ' ' + arg : '') + '\nhl.exec_cmd("hyprctl dispatch ' + act + (arg ? ' ' + arg : '') + '")'
                };
        }
    }

    function splitLegacyMods(modStr) {
        const s = String(modStr || '').trim();
        if (!s) return [];
        const tokens = s.split(/[\s+]+/).filter(Boolean);
        // Handle concatenated modifiers like SUPER_SHIFT or $mainModSHIFT
        const out = [];
        const known = ['$mainMod', 'SUPER', 'SHIFT', 'CTRL', 'CONTROL', 'ALT', 'MOD2', 'MOD3', 'MOD4', 'MOD5', 'LOCK'];
        tokens.forEach(tok => {
            let rem = tok;
            while (rem.length > 0) {
                const match = known.find(k => rem.toUpperCase().startsWith(k.toUpperCase()));
                if (match) {
                    out.push(match === '$mainMod' ? 'mainMod' : match.toUpperCase());
                    rem = rem.slice(match.length).replace(/^_+/, '');
                } else {
                    out.push(rem.replace(/^\$/, ''));
                    break;
                }
            }
        });
        return out;
    }

    function parseLegacyWindowRule(val, stats) {
        const parts = val.split(',').map(p => p.trim()).filter(Boolean);
        if (parts.length < 2) return null;
        const first = parts[0];
        const spaceIdx = first.indexOf(' ');
        const effectKey = (spaceIdx === -1 ? first : first.slice(0, spaceIdx)).toLowerCase();
        const effectVal = spaceIdx === -1 ? '' : first.slice(spaceIdx + 1).trim();

        const match = {};
        parts.slice(1).forEach(m => {
            const colonIdx = m.indexOf(':');
            if (colonIdx === -1) return;
            const mk = m.slice(0, colonIdx).trim().toLowerCase();
            const mv = m.slice(colonIdx + 1).trim();
            const keyMap = {
                class: 'class',
                title: 'title',
                initialclass: 'initial_class',
                initialtitle: 'initial_title',
                tag: 'tag',
                workspace: 'workspace',
                floating: 'float',
                float: 'float',
                fullscreen: 'fullscreen',
                xwayland: 'xwayland',
                pinned: 'pinned'
            };
            const targetKey = keyMap[mk];
            if (!targetKey) return;
            if (['float', 'fullscreen', 'xwayland', 'pinned'].includes(targetKey)) {
                match[targetKey] = mv === '1' || mv === 'true';
            } else {
                match[targetKey] = mv;
            }
        });

        if (!Object.keys(match).length) return null;

        const effects = {};
        const effMap = {
            float: () => { effects.float = effectVal === '' ? true : effectVal !== '0' && effectVal !== 'false'; },
            tile: () => { effects.tile = true; },
            fullscreen: () => { effects.fullscreen = true; },
            maximize: () => { effects.maximize = true; },
            center: () => { effects.center = true; },
            pin: () => { effects.pin = true; },
            nofocus: () => { effects.no_focus = true; },
            noinitialfocus: () => { effects.no_initial_focus = true; },
            noblur: () => { effects.no_blur = true; },
            noshadow: () => { effects.no_shadow = true; },
            noanim: () => { effects.no_anim = true; },
            nodim: () => { effects.no_dim = true; },
            dimaround: () => { effects.dim_around = true; },
            immediate: () => { effects.immediate = true; },
            stayfocused: () => { effects.stay_focused = true; },
            keepaspectratio: () => { effects.keep_aspect_ratio = true; },
            opacity: () => { effects.opacity = effectVal; },
            size: () => {
                const nums = effectVal.split(/[\s,]+/).map(Number).filter(n => !isNaN(n));
                if (nums.length >= 2) effects.size = [nums[0], nums[1]];
                else effects.size = effectVal;
            },
            move: () => { effects.move = effectVal; },
            workspace: () => { effects.workspace = effectVal; },
            monitor: () => { effects.monitor = effectVal; },
            bordersize: () => { effects.border_size = parseFloat(effectVal) || 0; },
            bordercolor: () => { effects.border_color = effectVal; },
            rounding: () => { effects.rounding = parseFloat(effectVal) || 0; },
            suppressevent: () => { effects.suppress_event = effectVal; },
            idleinhibit: () => { effects.idle_inhibit = effectVal; },
            animation: () => { effects.animation = effectVal; }
        };

        if (effMap[effectKey]) {
            effMap[effectKey]();
        } else {
            effects[effectKey] = effectVal || true;
        }
        stats.windowrules++;
        return { name: '', match, effects };
    }

    /**
     * Strip inline comments (# ...) outside quotes for .conf files.
     */
    function stripConfComment(line) {
        let inQuote = null;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (inQuote) {
                if (ch === '\\') { i++; continue; }
                if (ch === inQuote) inQuote = null;
            } else {
                if (ch === '"' || ch === "'") inQuote = ch;
                else if (ch === '#') return line.slice(0, i).trim();
            }
        }
        return line.trim();
    }

    function migrateConfToState(text, baseDefault) {
        const cfg = HyprGen.cloneState(baseDefault || HyprGen.DEFAULT_CONFIG);
        cfg.variables = [];
        cfg.monitors = [];
        cfg.env = [];
        cfg.autostart = [];
        cfg.devices = [];
        cfg.curves = [];
        cfg.assignments = [];
        cfg.keybinds = [];
        cfg.submaps = [];
        cfg.gestures = [];
        cfg.windowrules = [];
        cfg.workspacerules = [];
        cfg.layerrules = [];
        cfg.workspaceLoop = { enabled: false, modsFocus: ['mainMod'], modsMove: ['mainMod', 'SHIFT'], modsSilentMove: ['mainMod', 'CTRL'], includeSilent: false };

        const stats = {
            format: 'conf',
            variables: 0,
            monitors: 0,
            env: 0,
            autostart: 0,
            keybinds: 0,
            windowrules: 0,
            workspacerules: 0,
            layerrules: 0,
            curves: 0,
            animations: 0,
            gestures: 0,
            warnings: []
        };

        const rawLines = String(text || '').split('\n');
        const sectionStack = [];
        let legacySwipeEnabled = false;
        let legacySwipeFingers = 3;
        let currentSubmap = null;

        for (let i = 0; i < rawLines.length; i++) {
            const line = stripConfComment(rawLines[i]);
            if (!line) continue;

            if (line.endsWith('{')) {
                const secName = line.slice(0, -1).trim();
                sectionStack.push(secName);
                if (secName === 'device') {
                    cfg.devices.push({});
                }
                continue;
            }
            if (line === '}') {
                sectionStack.pop();
                continue;
            }

            const eqIdx = line.indexOf('=');
            if (eqIdx === -1) continue;
            const key = line.slice(0, eqIdx).trim();
            const val = line.slice(eqIdx + 1).trim();

            if (!sectionStack.length) {
                if (key.startsWith('$')) {
                    cfg.variables.push({ name: key.slice(1).trim(), value: val });
                    stats.variables++;
                    continue;
                }
                if (key === 'monitor') {
                    const p = val.split(',').map(s => s.trim());
                    const disabled = p[1] === 'disable' || p[1] === 'disabled';
                    const mon = {
                        output: p[0] === '""' ? '' : (p[0] || ''),
                        mode: disabled ? 'preferred' : (p[1] || 'preferred'),
                        position: p[2] || 'auto',
                        scale: p[3] || 'auto',
                        transform: 0,
                        vrr: -1,
                        cm: 'srgb',
                        bitdepth: 8,
                        disabled
                    };
                    for (let j = 4; j < p.length; j++) {
                        if (p[j] === 'transform' && p[j + 1] !== undefined) {
                            mon.transform = parseInt(p[j + 1], 10) || 0;
                            j++;
                        } else if (p[j] === 'vrr' && p[j + 1] !== undefined) {
                            mon.vrr = parseInt(p[j + 1], 10);
                            j++;
                        } else if (p[j] === 'cm' && p[j + 1]) {
                            mon.cm = p[j + 1];
                            j++;
                        } else if (p[j] === 'bitdepth' && p[j + 1]) {
                            mon.bitdepth = parseInt(p[j + 1], 10) || 8;
                            j++;
                        }
                    }
                    cfg.monitors.push(mon);
                    stats.monitors++;
                    continue;
                }
                if (key === 'env' || key === 'envd') {
                    const cIdx = val.indexOf(',');
                    if (cIdx !== -1) {
                        cfg.env.push({
                            name: val.slice(0, cIdx).trim(),
                            value: val.slice(cIdx + 1).trim(),
                            raw: false
                        });
                        stats.env++;
                    }
                    continue;
                }
                if (key === 'exec-once') {
                    cfg.autostart.push({ command: val });
                    stats.autostart++;
                    continue;
                }
                if (key === 'submap') {
                    if (val === 'reset') {
                        currentSubmap = null;
                    } else {
                        currentSubmap = {
                            name: val,
                            triggerMods: [],
                            triggerKey: '',
                            escapeKey: 'Escape',
                            binds: []
                        };
                        cfg.submaps.push(currentSubmap);
                    }
                    continue;
                }
                if (/^bind[melrndo]*$/.test(key)) {
                    const suffix = key.slice(4);
                    const hasDesc = suffix.includes('d');
                    const parts = val.split(',').map(s => s.trim());
                    const flags = {};
                    if (suffix.includes('m')) flags.mouse = true;
                    else {
                        if (suffix.includes('l')) flags.locked = true;
                        if (suffix.includes('e')) flags.repeating = true;
                        if (suffix.includes('r')) flags.release = true;
                    }
                    if (suffix.includes('n')) flags.non_consuming = true;
                    if (suffix.includes('o')) flags.bypass = true;

                    const mods = splitLegacyMods(parts[0]);
                    const bindKey = parts[1] || '';
                    let offset = 2;
                    if (hasDesc && parts.length > 3) {
                        flags.description = parts[2];
                        offset = 3;
                    }
                    const action = parts[offset] || '';
                    const arg = parts.slice(offset + 1).join(', ');
                    const mapped = mapLegacyDispatcherToLua(action, arg);
                    const bindObj = {
                        mods,
                        key: bindKey,
                        dispatcher: mapped.dispatcher,
                        arg: mapped.arg,
                        flags,
                        customCode: mapped.customCode || ''
                    };
                    if (currentSubmap) {
                        currentSubmap.binds.push(bindObj);
                    } else {
                        cfg.keybinds.push(bindObj);
                    }
                    stats.keybinds++;
                    continue;
                }
                if (key === 'windowrulev2' || key === 'windowrule') {
                    const parsed = parseLegacyWindowRule(val, stats);
                    if (parsed) cfg.windowrules.push(parsed);
                    continue;
                }
                if (key === 'workspace') {
                    const p = val.split(',').map(s => s.trim()).filter(Boolean);
                    if (p.length) {
                        const wr = { workspace: p[0], monitor: '', default: false, persistent: false, gaps_in: '', gaps_out: '', border_size: '', layout: '', on_created_empty: '' };
                        p.slice(1).forEach(item => {
                            const cIdx = item.indexOf(':');
                            if (cIdx === -1) return;
                            const rk = item.slice(0, cIdx).trim();
                            const rv = item.slice(cIdx + 1).trim();
                            if (rk === 'monitor') wr.monitor = rv;
                            if (rk === 'default') wr.default = rv === 'true';
                            if (rk === 'persistent') wr.persistent = rv === 'true';
                            if (rk === 'gapsin') wr.gaps_in = parseFloat(rv);
                            if (rk === 'gapsout') wr.gaps_out = parseFloat(rv);
                            if (rk === 'bordersize') wr.border_size = parseFloat(rv);
                            if (rk === 'layout') wr.layout = rv;
                            if (rk === 'on-created-empty') wr.on_created_empty = rv;
                        });
                        cfg.workspacerules.push(wr);
                        stats.workspacerules++;
                    }
                    continue;
                }
                if (key === 'layerrule') {
                    const p = val.split(',').map(s => s.trim()).filter(Boolean);
                    if (p.length >= 2) {
                        const eff = p[0];
                        const ns = p[1].replace(/^match:namespace\s*/, '');
                        const lr = { name: '', match: { namespace: ns }, blur: false, ignore_alpha: 0, no_anim: false, dim_around: false, animation: '' };
                        if (eff === 'blur') lr.blur = true;
                        else if (eff.startsWith('ignorealpha')) lr.ignore_alpha = parseFloat(eff.split(/\s+/)[1]) || 0.2;
                        else if (eff === 'noanim') lr.no_anim = true;
                        else if (eff === 'dimaround') lr.dim_around = true;
                        cfg.layerrules.push(lr);
                        stats.layerrules++;
                    }
                    continue;
                }
                if (key === 'gesture') {
                    const p = val.split(',').map(s => s.trim());
                    if (p.length >= 3) {
                        cfg.gestures.push({
                            fingers: parseInt(p[0], 10) || 3,
                            direction: p[1] || 'horizontal',
                            action: p[2] || 'workspace',
                            mods: '',
                            scale: 1.0,
                            disable_inhibit: false
                        });
                        stats.gestures++;
                    }
                    continue;
                }
                continue;
            }

            // Inside nested blocks
            const rootSec = sectionStack[0];
            const subSec = sectionStack[1];

            if (rootSec === 'device') {
                const curDev = cfg.devices[cfg.devices.length - 1];
                if (curDev) curDev[key] = parseLegacyScalar(val);
                continue;
            }

            if (rootSec === 'animations') {
                if (key === 'bezier') {
                    const p = val.split(',').map(s => parseFloat(s.trim()));
                    const nameMatch = val.match(/^([^,]+),/);
                    if (nameMatch) {
                        const cname = nameMatch[1].trim();
                        const nums = val.slice(nameMatch[0].length).split(',').map(s => parseFloat(s.trim()));
                        cfg.curves.push({
                            name: cname,
                            type: 'bezier',
                            points: [
                                [isNaN(nums[0]) ? 0.25 : nums[0], isNaN(nums[1]) ? 0.1 : nums[1]],
                                [isNaN(nums[2]) ? 0.25 : nums[2], isNaN(nums[3]) ? 1.0 : nums[3]]
                            ],
                            mass: 1, stiffness: 80, dampening: 16
                        });
                        stats.curves++;
                    }
                    void p;
                } else if (key === 'animation') {
                    const p = val.split(',').map(s => s.trim());
                    cfg.assignments.push({
                        leaf: p[0] || 'windows',
                        enabled: p[1] !== '0' && p[1] !== 'false',
                        speed: parseFloat(p[2]) || 5,
                        curve: p[3] || 'default',
                        style: p[4] || ''
                    });
                    stats.animations++;
                } else if (key === 'first_launch_animation') {
                    stats.warnings.push('Dropped deprecated `first_launch_animation` (replaced by monitorAdded leaf in Hyprland Lua).');
                } else {
                    cfg.animations[key] = parseLegacyScalar(val);
                }
                continue;
            }

            if (rootSec === 'gestures') {
                if (key === 'workspace_swipe') {
                    legacySwipeEnabled = parseLegacyScalar(val) === true;
                } else if (key === 'workspace_swipe_fingers') {
                    legacySwipeFingers = parseInt(val, 10) || 3;
                } else {
                    cfg.gesturesConfig[key] = parseLegacyScalar(val);
                }
                continue;
            }

            if (rootSec === 'general' && key.startsWith('col.')) {
                const colKey = key.slice(4);
                const parsedCol = parseLegacyColorOrGradient(val);
                if (parsedCol) cfg.general.col[colKey] = parsedCol;
                continue;
            }

            if (rootSec === 'decoration' && subSec === 'shadow' && key === 'offset') {
                const nums = val.split(/[\s,]+/).map(Number).filter(n => !isNaN(n));
                cfg.decoration.shadow.offset = nums.length >= 2 ? [nums[0], nums[1]] : [0, 0];
                continue;
            }

            if (rootSec === 'misc' && key === 'col.splash') {
                cfg.misc.col.splash = val;
                continue;
            }

            const validSections = new Set(['general', 'decoration', 'input', 'dwindle', 'master', 'scrolling', 'cursor', 'xwayland', 'render', 'ecosystem', 'misc']);
            if (validSections.has(rootSec)) {
                let target = cfg[rootSec];
                for (let s = 1; s < sectionStack.length; s++) {
                    if (!target[sectionStack[s]] || typeof target[sectionStack[s]] !== 'object') {
                        target[sectionStack[s]] = {};
                    }
                    target = target[sectionStack[s]];
                }
                target[key] = parseLegacyScalar(val);
            }
        }

        if (legacySwipeEnabled && !cfg.gestures.length) {
            cfg.gestures.push({
                fingers: legacySwipeFingers,
                direction: 'horizontal',
                action: 'workspace',
                mods: '',
                scale: 1.0,
                disable_inhibit: false
            });
            stats.gestures++;
            stats.warnings.push('Migrated legacy `gestures.workspace_swipe` to `hl.gesture({ fingers = ' + legacySwipeFingers + ', direction = "horizontal", action = "workspace" })`.');
        }

        return { config: cfg, stats, format: 'conf' };
    }

    // ────────────────────────── Native Lua Parser (Zero-eval) ──────────────────────────

    function tokenizeLua(src) {
        const tokens = [];
        let i = 0;
        const len = src.length;

        while (i < len) {
            const ch = src[i];
            if (/\s/.test(ch)) { i++; continue; }

            // Comments (-- or --[[ ]])
            if (ch === '-' && src[i + 1] === '-') {
                if (src[i + 2] === '[' && src[i + 3] === '[') {
                    const end = src.indexOf(']]', i + 4);
                    i = end === -1 ? len : end + 2;
                } else {
                    while (i < len && src[i] !== '\n') i++;
                }
                continue;
            }

            // Long string [[ ... ]]
            if (ch === '[' && src[i + 1] === '[') {
                const end = src.indexOf(']]', i + 2);
                const val = end === -1 ? src.slice(i + 2) : src.slice(i + 2, end);
                tokens.push({ type: 'string', value: val });
                i = end === -1 ? len : end + 2;
                continue;
            }

            // Quoted string
            if (ch === '"' || ch === "'") {
                const q = ch;
                let s = '';
                i++;
                while (i < len && src[i] !== q) {
                    if (src[i] === '\\' && i + 1 < len) {
                        const nxt = src[i + 1];
                        if (nxt === 'n') s += '\n';
                        else if (nxt === 't') s += '\t';
                        else if (nxt === 'r') s += '\r';
                        else s += nxt;
                        i += 2;
                    } else {
                        s += src[i++];
                    }
                }
                i++; // closing quote
                tokens.push({ type: 'string', value: s });
                continue;
            }

            // Numbers
            if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(src[i + 1] || ''))) {
                const m = src.slice(i).match(/^-?(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/);
                if (m) {
                    tokens.push({ type: 'number', value: Number(m[0]), raw: m[0] });
                    i += m[0].length;
                    continue;
                }
            }

            // Concatenation ..
            if (ch === '.' && src[i + 1] === '.') {
                tokens.push({ type: 'op', value: '..' });
                i += 2;
                continue;
            }

            // Two-char ops
            const two = src.slice(i, i + 2);
            if (['==', '~=', '<=', '>='].includes(two)) {
                tokens.push({ type: 'op', value: two });
                i += 2;
                continue;
            }

            // Identifiers / Keywords
            if (/[A-Za-z_]/.test(ch)) {
                const m = src.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
                const word = m[0];
                const kw = new Set(['local', 'function', 'end', 'true', 'false', 'nil', 'for', 'do', 'if', 'then', 'else', 'elseif', 'return', 'and', 'or', 'not', 'in']);
                tokens.push({ type: kw.has(word) ? 'keyword' : 'ident', value: word });
                i += word.length;
                continue;
            }

            tokens.push({ type: 'punct', value: ch });
            i++;
        }
        return tokens;
    }

    function parseLuaConfig(text, baseDefault) {
        const cfg = HyprGen.cloneState(baseDefault || HyprGen.DEFAULT_CONFIG);
        cfg.variables = [];
        cfg.monitors = [];
        cfg.env = [];
        cfg.autostart = [];
        cfg.devices = [];
        cfg.curves = [];
        cfg.assignments = [];
        cfg.keybinds = [];
        cfg.submaps = [];
        cfg.gestures = [];
        cfg.windowrules = [];
        cfg.workspacerules = [];
        cfg.layerrules = [];
        cfg.events = [];
        cfg.timers = [];
        cfg.permissions = [];
        cfg.workspaceLoop = { enabled: false, modsFocus: ['mainMod'], modsMove: ['mainMod', 'SHIFT'], modsSilentMove: ['mainMod', 'CTRL'], includeSilent: false };

        const stats = {
            format: 'lua',
            variables: 0,
            monitors: 0,
            env: 0,
            autostart: 0,
            keybinds: 0,
            windowrules: 0,
            workspacerules: 0,
            layerrules: 0,
            curves: 0,
            animations: 0,
            gestures: 0,
            warnings: []
        };

        const tokens = tokenizeLua(String(text || ''));
        let pos = 0;
        const localsMap = new Map();

        const peek = (offset = 0) => tokens[pos + offset];
        const next = () => tokens[pos++];

        function isPunct(tok, ch) {
            return tok && tok.type === 'punct' && tok.value === ch;
        }
        function isKw(tok, word) {
            return tok && tok.type === 'keyword' && tok.value === word;
        }

        function parseValue() {
            const t = peek();
            if (!t) return undefined;

            if (isKw(t, 'true')) { next(); return parseConcatTail(true); }
            if (isKw(t, 'false')) { next(); return parseConcatTail(false); }
            if (isKw(t, 'nil')) { next(); return null; }
            if (t.type === 'number') { next(); return t.value; }
            if (t.type === 'string') { next(); return parseConcatTail(t.value); }
            if (isPunct(t, '{')) return parseTable();

            // Anonymous function(...) ... end
            if (isKw(t, 'function')) {
                return parseFunctionBlock();
            }

            // Identifier / dotted path / call
            if (t.type === 'ident') {
                const startPos = pos;
                let path = next().value;
                while (isPunct(peek(), '.')) {
                    next();
                    if (peek() && peek().type === 'ident') {
                        path += '.' + next().value;
                    }
                }
                if (isPunct(peek(), '(')) {
                    const args = parseArgList();
                    const callObj = { __luaCall: path, args };
                    return parseConcatTail(callObj);
                }
                // Check if local variable string concatenation
                if (peek() && peek().type === 'op' && peek().value === '..') {
                    return parseConcatTail({ __luaIdent: path });
                }
                void startPos;
                return { __luaIdent: path };
            }

            next();
            return undefined;
        }

        function parseConcatTail(head) {
            if (!(peek() && peek().type === 'op' && peek().value === '..')) {
                return head;
            }
            const parts = [head];
            while (peek() && peek().type === 'op' && peek().value === '..') {
                next();
                parts.push(parseAtomNoConcat());
            }
            return { __luaConcat: parts };
        }

        function parseAtomNoConcat() {
            const t = peek();
            if (!t) return '';
            if (t.type === 'string') { next(); return t.value; }
            if (t.type === 'number') { next(); return String(t.value); }
            if (t.type === 'ident') {
                let path = next().value;
                while (isPunct(peek(), '.')) {
                    next();
                    if (peek() && peek().type === 'ident') path += '.' + next().value;
                }
                if (isPunct(peek(), '(')) {
                    const args = parseArgList();
                    return { __luaCall: path, args };
                }
                return { __luaIdent: path };
            }
            next();
            return '';
        }

        function parseFunctionBlock() {
            next(); // function
            const params = [];
            if (isPunct(peek(), '(')) {
                next();
                while (peek() && !isPunct(peek(), ')')) {
                    if (peek().type === 'ident') params.push(peek().value);
                    next();
                }
                if (isPunct(peek(), ')')) next();
            }
            const bodyStart = pos;
            let depth = 1;
            while (pos < tokens.length && depth > 0) {
                const tk = next();
                if (isKw(tk, 'function') || isKw(tk, 'if') || isKw(tk, 'for') || isKw(tk, 'while')) depth++;
                else if (isKw(tk, 'end')) depth--;
            }
            const bodyTokens = tokens.slice(bodyStart, pos - 1);
            return { __luaFn: true, params, bodyTokens };
        }

        function parseArgList() {
            next(); // '('
            const args = [];
            while (peek() && !isPunct(peek(), ')')) {
                args.push(parseValue());
                if (isPunct(peek(), ',')) next();
            }
            if (isPunct(peek(), ')')) next();
            return args;
        }

        function parseTable() {
            next(); // '{'
            const obj = {};
            const arr = [];
            let hasKeys = false;
            let hasArr = false;

            while (peek() && !isPunct(peek(), '}')) {
                if (isPunct(peek(), ',' ) || isPunct(peek(), ';')) {
                    next();
                    continue;
                }
                // ["key"] = val
                if (isPunct(peek(), '[')) {
                    next();
                    const keyTok = peek();
                    const kVal = keyTok ? keyTok.value : '';
                    if (keyTok) next();
                    if (isPunct(peek(), ']')) next();
                    if (isPunct(peek(), '=')) {
                        next();
                        obj[String(kVal)] = parseValue();
                        hasKeys = true;
                        continue;
                    }
                }
                // ident = val
                if (peek() && (peek().type === 'ident' || peek().type === 'keyword') && isPunct(peek(1), '=')) {
                    const k = next().value;
                    next(); // '='
                    obj[k] = parseValue();
                    hasKeys = true;
                    continue;
                }
                // array element
                arr.push(parseValue());
                hasArr = true;
            }
            if (isPunct(peek(), '}')) next();

            if (hasKeys && !hasArr) return obj;
            if (hasArr && !hasKeys) return arr;
            if (!hasKeys && !hasArr) return {};
            obj.__array = arr;
            return obj;
        }

        function extractStringWithVars(val) {
            if (typeof val === 'string') return val;
            if (typeof val === 'number') return String(val);
            if (val && val.__luaIdent) {
                const name = val.__luaIdent.replace(/^vars\./, '');
                if (localsMap.has(name)) return '$' + name;
                return name;
            }
            if (val && val.__luaConcat) {
                return val.__luaConcat.map(p => extractStringWithVars(p)).join('');
            }
            return '';
        }

        function parseKeyExprToModsAndKey(val) {
            const raw = extractStringWithVars(val);
            const parts = raw.split('+').map(s => s.trim()).filter(Boolean);
            if (!parts.length) return { mods: [], key: '' };
            const key = parts[parts.length - 1];
            const mods = parts.slice(0, -1).map(m => m.replace(/^\$/, ''));
            return { mods, key };
        }

        function extractDispatcherFromVal(val) {
            if (val && val.__luaFn) {
                // Reconstruct readable Lua code from bodyTokens
                const rawCode = reconstructTokens(val.bodyTokens);
                return { dispatcher: 'custom_fn', arg: '', customCode: rawCode };
            }
            if (!val || !val.__luaCall) {
                return { dispatcher: 'exec_cmd', arg: extractStringWithVars(val) };
            }
            const fn = val.__luaCall;
            const args = val.args || [];
            const first = args[0];

            switch (fn) {
                case 'hl.dsp.exec_cmd':
                    return { dispatcher: 'exec_cmd', arg: extractStringWithVars(first) };
                case 'hl.dsp.exec_raw':
                    return { dispatcher: 'exec_raw', arg: extractStringWithVars(first) };
                case 'hl.dsp.exit':
                    return { dispatcher: 'exit', arg: '' };
                case 'hl.dsp.force_renderer_reload':
                    return { dispatcher: 'force_renderer_reload', arg: '' };
                case 'hl.dsp.dpms':
                    return { dispatcher: 'dpms', arg: (first && first.action) || 'toggle' };
                case 'hl.dsp.pass':
                    return { dispatcher: 'pass', arg: typeof first === 'string' ? first : (first && first.window) || '' };
                case 'hl.dsp.submap':
                    return { dispatcher: 'submap', arg: String(first || 'reset') };
                case 'hl.dsp.focus':
                    if (first && first.direction) return { dispatcher: 'focus.direction', arg: String(first.direction) };
                    if (first && first.workspace !== undefined) return { dispatcher: 'focus.workspace', arg: String(first.workspace) };
                    if (first && first.monitor !== undefined) return { dispatcher: 'focus.monitor', arg: String(first.monitor) };
                    return { dispatcher: 'focus.direction', arg: 'left' };
                case 'hl.dsp.window.close':
                    return { dispatcher: 'window.close', arg: '' };
                case 'hl.dsp.window.kill':
                    return { dispatcher: 'window.kill', arg: '' };
                case 'hl.dsp.window.float':
                    return { dispatcher: 'window.float', arg: (first && first.action) || 'toggle' };
                case 'hl.dsp.window.fullscreen':
                    return { dispatcher: 'window.fullscreen', arg: (first && first.mode) || 'fullscreen' };
                case 'hl.dsp.window.pseudo':
                    return { dispatcher: 'window.pseudo', arg: '' };
                case 'hl.dsp.window.pin':
                    return { dispatcher: 'window.pin', arg: '' };
                case 'hl.dsp.window.center':
                    return { dispatcher: 'window.center', arg: '' };
                case 'hl.dsp.window.drag':
                    return { dispatcher: 'window.drag', arg: '' };
                case 'hl.dsp.window.resize':
                    if (first && (first.x !== undefined || first.y !== undefined)) {
                        return { dispatcher: 'window.resize_delta', arg: (first.x || 0) + ', ' + (first.y || 0) };
                    }
                    return { dispatcher: 'window.resize', arg: '' };
                case 'hl.dsp.window.move':
                    if (first && first.follow === false) {
                        return { dispatcher: 'window.move_workspace_silent', arg: String(first.workspace ?? '1') };
                    }
                    return { dispatcher: 'window.move_workspace', arg: String((first && first.workspace) ?? '1') };
                case 'hl.dsp.window.swap':
                    return { dispatcher: 'window.swap', arg: (first && first.direction) || 'l' };
                case 'hl.dsp.window.cycle_next':
                    return { dispatcher: 'window.cycle_next', arg: '' };
                case 'hl.dsp.window.cycle_prev':
                    return { dispatcher: 'window.cycle_prev', arg: '' };
                case 'hl.dsp.window.tag':
                    return { dispatcher: 'window.tag', arg: (first && first.tag) || '' };
                case 'hl.dsp.workspace.toggle_special':
                    return { dispatcher: 'workspace.toggle_special', arg: String(first || 'magic') };
                case 'hl.dsp.workspace.move':
                    return { dispatcher: 'workspace.move', arg: (first && first.monitor) || '+1' };
                case 'hl.dsp.layout':
                    return { dispatcher: 'layout', arg: String(first || 'togglesplit') };
                case 'hl.dsp.group.toggle':
                    return { dispatcher: 'group.toggle', arg: '' };
                case 'hl.dsp.group.next':
                    return { dispatcher: 'group.next', arg: '' };
                case 'hl.dsp.group.prev':
                    return { dispatcher: 'group.prev', arg: '' };
                case 'hl.dsp.group.lock':
                    return { dispatcher: 'group.lock', arg: '' };
                default:
                    return { dispatcher: 'custom_fn', arg: '', customCode: fn + '()' };
            }
        }

        function reconstructTokens(toks) {
            if (!Array.isArray(toks) || !toks.length) return '';
            const out = [];
            for (let i = 0; i < toks.length; i++) {
                const t = toks[i];
                if (t.type === 'string') out.push(JSON.stringify(t.value));
                else out.push(t.raw !== undefined ? t.raw : t.value);
            }
            return out.join(' ').replace(/\s+([,.)\]])/g, '$1').replace(/([(.\[])\s+/g, '$1');
        }

        function convertGradientOrColor(val) {
            if (typeof val === 'string') {
                return { mode: 'solid', colors: [val], angle: 0 };
            }
            if (val && typeof val === 'object' && Array.isArray(val.colors)) {
                return {
                    mode: val.colors.length > 1 ? 'gradient' : 'solid',
                    colors: val.colors.map(String),
                    angle: Number(val.angle) || 0
                };
            }
            return null;
        }

        function applyHlConfigTable(tbl) {
            if (!tbl || typeof tbl !== 'object') return;
            // Handle dot-notation single updates like ["decoration.blur.enabled"] = false
            for (const k of Object.keys(tbl)) {
                if (k.includes('.')) {
                    const parts = k.split('.');
                    let cur = cfg;
                    for (let p = 0; p < parts.length - 1; p++) {
                        if (!cur[parts[p]] || typeof cur[parts[p]] !== 'object') cur[parts[p]] = {};
                        cur = cur[parts[p]];
                    }
                    cur[parts[parts.length - 1]] = tbl[k];
                }
            }

            if (tbl.general) {
                const g = Object.assign({}, tbl.general);
                if (g.col) {
                    for (const ck of Object.keys(g.col)) {
                        const conv = convertGradientOrColor(g.col[ck]);
                        if (conv) cfg.general.col[ck] = conv;
                    }
                    delete g.col;
                }
                deepMerge(cfg.general, g);
            }
            if (tbl.decoration) {
                const d = Object.assign({}, tbl.decoration);
                if (d.shadow && Array.isArray(d.shadow.offset)) {
                    cfg.decoration.shadow.offset = d.shadow.offset.slice(0, 2).map(Number);
                    d.shadow = Object.assign({}, d.shadow);
                    delete d.shadow.offset;
                }
                deepMerge(cfg.decoration, d);
            }
            if (tbl.animations) deepMerge(cfg.animations, tbl.animations);
            if (tbl.input) deepMerge(cfg.input, tbl.input);
            if (tbl.dwindle) deepMerge(cfg.dwindle, tbl.dwindle);
            if (tbl.master) deepMerge(cfg.master, tbl.master);
            if (tbl.scrolling) deepMerge(cfg.scrolling, tbl.scrolling);
            if (tbl.gestures) deepMerge(cfg.gesturesConfig, tbl.gestures);
            if (tbl.cursor) deepMerge(cfg.cursor, tbl.cursor);
            if (tbl.xwayland) deepMerge(cfg.xwayland, tbl.xwayland);
            if (tbl.render) deepMerge(cfg.render, tbl.render);
            if (tbl.ecosystem) deepMerge(cfg.ecosystem, tbl.ecosystem);
            if (tbl.misc) deepMerge(cfg.misc, tbl.misc);
        }

        function handleStatementCall(callName, args) {
            const a0 = args[0];
            const a1 = args[1];
            const a2 = args[2];

            if (callName === 'hl.monitor' && a0 && typeof a0 === 'object') {
                cfg.monitors.push({
                    output: a0.output ?? '',
                    mode: a0.mode || 'preferred',
                    position: a0.position || 'auto',
                    scale: a0.scale !== undefined ? String(a0.scale) : 'auto',
                    transform: Number(a0.transform) || 0,
                    vrr: a0.vrr !== undefined ? Number(a0.vrr) : -1,
                    cm: a0.cm || 'srgb',
                    bitdepth: Number(a0.bitdepth) || 8,
                    disabled: Boolean(a0.disabled)
                });
                stats.monitors++;
                return;
            }

            if (callName === 'hl.env' && typeof a0 === 'string') {
                const isRaw = Boolean(a1 && typeof a1 === 'object');
                cfg.env.push({
                    name: a0,
                    value: isRaw ? reconstructEnvExpr(a1) : String(a1 ?? ''),
                    raw: isRaw
                });
                stats.env++;
                return;
            }

            if (callName === 'hl.config' && a0 && typeof a0 === 'object') {
                applyHlConfigTable(a0);
                return;
            }

            if (callName === 'hl.curve' && typeof a0 === 'string' && a1 && typeof a1 === 'object') {
                if (a1.type === 'spring') {
                    cfg.curves.push({
                        name: a0,
                        type: 'spring',
                        points: [[0.25, 1], [0.5, 1]],
                        mass: Number(a1.mass) || 1,
                        stiffness: Number(a1.stiffness) || 80,
                        dampening: Number(a1.dampening ?? a1.damping) || 16
                    });
                } else {
                    const pts = Array.isArray(a1.points) ? a1.points : [[0.25, 0.1], [0.25, 1.0]];
                    cfg.curves.push({
                        name: a0,
                        type: 'bezier',
                        points: [
                            [Number(pts[0]?.[0] ?? 0.25), Number(pts[0]?.[1] ?? 0.1)],
                            [Number(pts[1]?.[0] ?? 0.25), Number(pts[1]?.[1] ?? 1.0)]
                        ],
                        mass: 1, stiffness: 80, dampening: 16
                    });
                }
                stats.curves++;
                return;
            }

            if (callName === 'hl.animation' && a0 && typeof a0 === 'object') {
                cfg.assignments.push({
                    leaf: a0.leaf || 'windows',
                    enabled: a0.enabled !== false,
                    speed: Number(a0.speed) || 5,
                    curve: a0.bezier || a0.spring || 'default',
                    style: a0.style || ''
                });
                stats.animations++;
                return;
            }

            if (callName === 'hl.device' && a0 && typeof a0 === 'object') {
                cfg.devices.push(a0);
                return;
            }

            if (callName === 'hl.gesture' && a0 && typeof a0 === 'object') {
                let action = 'workspace';
                let customCode = '';
                if (typeof a0.action === 'string') action = a0.action;
                else if (a0.action && a0.action.__luaFn) {
                    action = 'custom';
                    customCode = reconstructTokens(a0.action.bodyTokens);
                }
                cfg.gestures.push({
                    fingers: Number(a0.fingers) || 3,
                    direction: a0.direction || 'horizontal',
                    action,
                    mods: a0.mods || '',
                    scale: Number(a0.scale) || 1.0,
                    disable_inhibit: Boolean(a0.disable_inhibit),
                    customCode
                });
                stats.gestures++;
                return;
            }

            if (callName === 'hl.bind') {
                const { mods, key } = parseKeyExprToModsAndKey(a0);
                const dsp = extractDispatcherFromVal(a1);
                const flags = a2 && typeof a2 === 'object' ? Object.assign({}, a2) : {};
                cfg.keybinds.push({
                    mods,
                    key,
                    dispatcher: dsp.dispatcher,
                    arg: dsp.arg,
                    flags,
                    customCode: dsp.customCode || ''
                });
                stats.keybinds++;
                return;
            }

            if (callName === 'hl.define_submap' && typeof a0 === 'string' && a1 && a1.__luaFn) {
                const subBinds = extractSubmapBinds(a1.bodyTokens);
                // Reattach matching trigger bind (hl.dsp.submap(name)) back onto the submap object
                let triggerMods = [];
                let triggerKey = '';
                const trigIdx = cfg.keybinds.findIndex(b => b.dispatcher === 'submap' && b.arg === a0);
                if (trigIdx !== -1) {
                    triggerMods = cfg.keybinds[trigIdx].mods || [];
                    triggerKey = cfg.keybinds[trigIdx].key || '';
                    cfg.keybinds.splice(trigIdx, 1);
                    stats.keybinds = Math.max(0, stats.keybinds - 1);
                }
                cfg.submaps.push({
                    name: a0,
                    triggerMods,
                    triggerKey,
                    escapeKey: 'Escape',
                    binds: subBinds
                });
                return;
            }

            if (callName === 'hl.window_rule' && a0 && typeof a0 === 'object') {
                const match = a0.match && typeof a0.match === 'object' ? Object.assign({}, a0.match) : {};
                const effects = {};
                for (const ek of Object.keys(a0)) {
                    if (ek === 'name' || ek === 'match') continue;
                    effects[ek] = a0[ek];
                }
                cfg.windowrules.push({
                    name: a0.name || '',
                    match,
                    effects
                });
                stats.windowrules++;
                return;
            }

            if (callName === 'hl.workspace_rule' && a0 && typeof a0 === 'object') {
                cfg.workspacerules.push({
                    workspace: String(a0.workspace || ''),
                    monitor: a0.monitor || '',
                    default: Boolean(a0.default),
                    persistent: Boolean(a0.persistent),
                    gaps_in: a0.gaps_in !== undefined ? a0.gaps_in : '',
                    gaps_out: a0.gaps_out !== undefined ? a0.gaps_out : '',
                    border_size: a0.border_size !== undefined ? a0.border_size : '',
                    no_border: Boolean(a0.no_border),
                    no_rounding: Boolean(a0.no_rounding),
                    decorate: a0.decorate !== false,
                    layout: a0.layout || '',
                    on_created_empty: a0.on_created_empty || ''
                });
                stats.workspacerules++;
                return;
            }

            if (callName === 'hl.layer_rule' && a0 && typeof a0 === 'object') {
                cfg.layerrules.push({
                    name: a0.name || '',
                    match: { namespace: (a0.match && a0.match.namespace) || '' },
                    blur: Boolean(a0.blur),
                    ignore_alpha: a0.ignore_alpha !== undefined ? Number(a0.ignore_alpha) : 0,
                    no_anim: Boolean(a0.no_anim),
                    dim_around: Boolean(a0.dim_around),
                    animation: a0.animation || ''
                });
                stats.layerrules++;
                return;
            }

            if (callName === 'hl.permission' && a0 && typeof a0 === 'object') {
                cfg.permissions.push({
                    binary: a0.binary || '',
                    type: a0.type || 'screencopy',
                    mode: a0.mode || 'ask'
                });
                return;
            }

            if (callName === 'hl.on' && typeof a0 === 'string' && a1 && a1.__luaFn) {
                if (a0 === 'hyprland.start') {
                    const cmds = extractExecCmds(a1.bodyTokens);
                    cmds.forEach(cmd => {
                        cfg.autostart.push({ command: cmd });
                        stats.autostart++;
                    });
                } else {
                    cfg.events.push({
                        event: a0,
                        argName: (a1.params && a1.params[0]) || '',
                        body: reconstructTokens(a1.bodyTokens)
                    });
                }
                return;
            }

            if (callName === 'hl.timer' && a0 && a0.__luaFn) {
                cfg.timers.push({
                    timeout: (a1 && Number(a1.timeout)) || 5000,
                    type: (a1 && a1.type) || 'repeat',
                    body: reconstructTokens(a0.bodyTokens)
                });
            }
        }

        function reconstructEnvExpr(val) {
            if (typeof val === 'string') return JSON.stringify(val);
            if (val && val.__luaCall) {
                const argsStr = (val.args || []).map(reconstructEnvExpr).join(', ');
                return val.__luaCall + '(' + argsStr + ')';
            }
            if (val && val.__luaConcat) {
                return val.__luaConcat.map(reconstructEnvExpr).join(' .. ');
            }
            if (val && val.__luaIdent) return val.__luaIdent;
            return String(val ?? '');
        }

        function extractExecCmds(bodyTokens) {
            const cmds = [];
            for (let i = 0; i < bodyTokens.length; i++) {
                if (bodyTokens[i].value === 'hl' &&
                    bodyTokens[i + 2]?.value === 'exec_cmd' &&
                    isPunct(bodyTokens[i + 3], '(') &&
                    bodyTokens[i + 4]?.type === 'string') {
                    cmds.push(bodyTokens[i + 4].value);
                }
            }
            return cmds;
        }

        function extractSubmapBinds(bodyTokens) {
            const innerSrc = reconstructTokens(bodyTokens);
            // Parse inner hl.bind calls safely by running parseLuaConfig on the sub-snippet
            const subRes = parseLuaConfig(innerSrc, HyprGen.DEFAULT_CONFIG);
            return subRes.config.keybinds.filter(b => !(b.dispatcher === 'submap' && b.arg === 'reset'));
        }

        // Top-level statement walk
        while (pos < tokens.length) {
            const t = peek();
            if (!t) break;

            // local name = value
            if (isKw(t, 'local') && peek(1)?.type === 'ident' && isPunct(peek(2), '=')) {
                next(); // local
                const vName = next().value;
                next(); // '='
                const val = parseValue();
                if (typeof val === 'string' || typeof val === 'number') {
                    localsMap.set(vName, String(val));
                    cfg.variables.push({ name: vName, value: String(val) });
                    stats.variables++;
                }
                continue;
            }

            // for i = 1, 10 do ... end -> recognize workspace loop
            if (isKw(t, 'for')) {
                const loopStart = pos;
                let depth = 1;
                next();
                while (pos < tokens.length && depth > 0) {
                    const tk = next();
                    if (isKw(tk, 'for') || isKw(tk, 'function') || isKw(tk, 'if')) depth++;
                    else if (isKw(tk, 'end')) depth--;
                }
                const slice = tokens.slice(loopStart, pos);
                const joined = slice.map(x => x.value).join(' ');
                if (/workspace\s*=/.test(joined) && /10/.test(joined)) {
                    cfg.workspaceLoop.enabled = true;
                    if (/follow\s*=\s*false/.test(joined)) {
                        cfg.workspaceLoop.includeSilent = true;
                    }
                }
                continue;
            }

            // Call statement: hl.xxx(...)
            if (t.type === 'ident') {
                let path = next().value;
                while (isPunct(peek(), '.')) {
                    next();
                    if (peek()?.type === 'ident') path += '.' + next().value;
                }
                if (isPunct(peek(), '(')) {
                    const args = parseArgList();
                    handleStatementCall(path, args);
                    continue;
                }
                continue;
            }

            next();
        }

        return { config: cfg, stats, format: 'lua' };
    }

    /**
     * Auto-detect and import either `hyprland.lua` or legacy `hyprland.conf`.
     */
    function importConfigAuto(text, baseDefault) {
        const format = detectFormat(text);
        if (format === 'lua') {
            return parseLuaConfig(text, baseDefault);
        }
        return migrateConfToState(text, baseDefault);
    }

    HyprGen.detectFormat = detectFormat;
    HyprGen.migrateConfToState = migrateConfToState;
    HyprGen.parseLuaConfig = parseLuaConfig;
    HyprGen.importConfigAuto = importConfigAuto;
})(typeof globalThis !== 'undefined' ? globalThis : window);
