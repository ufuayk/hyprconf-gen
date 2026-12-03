(function (root) {
    'use strict';

    const HyprGen = (root.HyprGen = root.HyprGen || {});

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    const LUA_KEYWORDS = new Set([
        'and', 'break', 'do', 'else', 'elseif', 'end', 'for',
        'function', 'goto', 'if', 'in', 'local', 'not', 'or',
        'repeat', 'return', 'then', 'until', 'while'
    ]);

    const LUA_CONSTANTS = new Set(['true', 'false', 'nil']);

    /**
     * Single-pass Lua syntax highlighter returning XSS-safe HTML with semantic spans.
     */
    function highlightLua(code) {
        const src = String(code ?? '');
        const out = [];
        let i = 0;
        const len = src.length;

        while (i < len) {
            const ch = src[i];

            // Line comment (-- ...) or block comment (--[[ ... ]])
            if (ch === '-' && src[i + 1] === '-') {
                if (src[i + 2] === '[' && src[i + 3] === '[') {
                    const end = src.indexOf(']]', i + 4);
                    const slice = end === -1 ? src.slice(i) : src.slice(i, end + 2);
                    out.push('<span class="tok-comment">' + escapeHtml(slice) + '</span>');
                    i = end === -1 ? len : end + 2;
                } else {
                    const nl = src.indexOf('\n', i);
                    const slice = nl === -1 ? src.slice(i) : src.slice(i, nl);
                    out.push('<span class="tok-comment">' + escapeHtml(slice) + '</span>');
                    i = nl === -1 ? len : nl;
                }
                continue;
            }

            // Long string [[ ... ]]
            if (ch === '[' && src[i + 1] === '[') {
                const end = src.indexOf(']]', i + 2);
                const slice = end === -1 ? src.slice(i) : src.slice(i, end + 2);
                out.push('<span class="tok-string">' + escapeHtml(slice) + '</span>');
                i = end === -1 ? len : end + 2;
                continue;
            }

            // Quoted strings
            if (ch === '"' || ch === "'") {
                const q = ch;
                let j = i + 1;
                while (j < len) {
                    if (src[j] === '\\') { j += 2; continue; }
                    if (src[j] === q) { j++; break; }
                    if (src[j] === '\n') break;
                    j++;
                }
                out.push('<span class="tok-string">' + escapeHtml(src.slice(i, j)) + '</span>');
                i = j;
                continue;
            }

            // Numbers
            if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(src[i + 1] || '') && (i === 0 || /[\s=({,[]/.test(src[i - 1])))) {
                const m = src.slice(i).match(/^-?(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/);
                if (m) {
                    out.push('<span class="tok-number">' + escapeHtml(m[0]) + '</span>');
                    i += m[0].length;
                    continue;
                }
            }

            // Dotted Hyprland API paths like hl.config / hl.dsp.window.close / os.getenv
            if (/[A-Za-z_]/.test(ch)) {
                const m = src.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
                const word = m[0];
                if (word === 'hl' && src[i + 2] === '.') {
                    const apiMatch = src.slice(i).match(/^hl(?:\.[A-Za-z_][A-Za-z0-9_]*)+/);
                    if (apiMatch) {
                        out.push('<span class="tok-api">' + escapeHtml(apiMatch[0]) + '</span>');
                        i += apiMatch[0].length;
                        continue;
                    }
                }
                if (LUA_KEYWORDS.has(word)) {
                    out.push('<span class="tok-kw">' + escapeHtml(word) + '</span>');
                } else if (LUA_CONSTANTS.has(word)) {
                    out.push('<span class="tok-bool">' + escapeHtml(word) + '</span>');
                } else if (word === 'require' || word === 'tostring' || word === 'os') {
                    out.push('<span class="tok-builtin">' + escapeHtml(word) + '</span>');
                } else {
                    // Check if followed by '=' -> table property key
                    const after = src.slice(i + word.length);
                    if (/^\s*=[^=]/.test(after)) {
                        out.push('<span class="tok-key">' + escapeHtml(word) + '</span>');
                    } else {
                        out.push(escapeHtml(word));
                    }
                }
                i += word.length;
                continue;
            }

            // Concatenation ..
            if (ch === '.' && src[i + 1] === '.') {
                out.push('<span class="tok-op">..</span>');
                i += 2;
                continue;
            }

            out.push(escapeHtml(ch));
            i++;
        }

        return out.join('');
    }

    /**
     * Single-pass JSON syntax highlighter for `.luarc.json`.
     */
    function highlightJson(code) {
        const src = String(code ?? '');
        const out = [];
        let i = 0;
        const len = src.length;

        while (i < len) {
            const ch = src[i];
            if (ch === '"') {
                let j = i + 1;
                while (j < len) {
                    if (src[j] === '\\') { j += 2; continue; }
                    if (src[j] === '"') { j++; break; }
                    j++;
                }
                const strTok = src.slice(i, j);
                const after = src.slice(j);
                const cls = /^\s*:/.test(after) ? 'tok-key' : 'tok-string';
                out.push('<span class="' + cls + '">' + escapeHtml(strTok) + '</span>');
                i = j;
                continue;
            }
            if (/[0-9-]/.test(ch)) {
                const m = src.slice(i).match(/^-?\d+(?:\.\d+)?/);
                if (m) {
                    out.push('<span class="tok-number">' + escapeHtml(m[0]) + '</span>');
                    i += m[0].length;
                    continue;
                }
            }
            if (/[a-z]/.test(ch)) {
                const m = src.slice(i).match(/^(?:true|false|null)\b/);
                if (m) {
                    out.push('<span class="tok-bool">' + escapeHtml(m[0]) + '</span>');
                    i += m[0].length;
                    continue;
                }
            }
            out.push(escapeHtml(ch));
            i++;
        }
        return out.join('');
    }

    HyprGen.escapeHtml = escapeHtml;
    HyprGen.highlightLua = highlightLua;
    HyprGen.highlightJson = highlightJson;
})(typeof globalThis !== 'undefined' ? globalThis : window);
