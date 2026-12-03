(function (root) {
    'use strict';

    const HyprGen = (root.HyprGen = root.HyprGen || {});

    /**
     * Deep-clone helper safe for JSON-serializable state objects.
     */
    function cloneState(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    /**
     * Default Lua-native Hyprland configuration state (Hyprland v0.55+ / Lua API).
     */
    const DEFAULT_CONFIG = {
        variables: [
            { name: 'mainMod', value: 'SUPER' },
            { name: 'terminal', value: 'kitty' },
            { name: 'fileManager', value: 'dolphin' },
            { name: 'menu', value: 'wofi --show drun' }
        ],
        monitors: [
            {
                output: '',
                mode: 'preferred',
                position: 'auto',
                scale: 'auto',
                transform: 0,
                vrr: -1,
                cm: 'srgb',
                bitdepth: 8,
                disabled: false
            }
        ],
        env: [
            { name: 'XCURSOR_SIZE', value: '24', raw: false },
            { name: 'HYPRCURSOR_SIZE', value: '24', raw: false }
        ],
        autostart: [
            { command: 'waybar' },
            { command: 'hyprpaper' }
        ],
        general: {
            border_size: 2,
            gaps_in: 5,
            gaps_out: 20,
            gaps_workspaces: 0,
            layout: 'dwindle',
            resize_on_border: false,
            extend_border_grab_area: 15,
            hover_icon_on_border: true,
            allow_tearing: false,
            col: {
                active_border: {
                    mode: 'gradient',
                    colors: ['rgba(33ccffee)', 'rgba(00ff99ee)'],
                    angle: 45
                },
                inactive_border: {
                    mode: 'solid',
                    colors: ['rgba(595959aa)'],
                    angle: 0
                },
                nogroup_border: {
                    mode: 'solid',
                    colors: ['rgba(ff0000aa)'],
                    angle: 0
                },
                nogroup_border_active: {
                    mode: 'solid',
                    colors: ['rgba(ffff00aa)'],
                    angle: 0
                }
            },
            snap: {
                enabled: false,
                window_gap: 10,
                monitor_gap: 10,
                border_overlap: false,
                respect_gaps: false
            }
        },
        decoration: {
            rounding: 10,
            rounding_power: 2.0,
            active_opacity: 1.0,
            inactive_opacity: 1.0,
            fullscreen_opacity: 1.0,
            dim_inactive: false,
            dim_strength: 0.5,
            dim_special: 0.2,
            dim_around: 0.4,
            border_part_of_window: true,
            blur: {
                enabled: true,
                size: 8,
                passes: 1,
                ignore_opacity: false,
                new_optimizations: true,
                xray: false,
                noise: 0.0117,
                contrast: 0.8916,
                brightness: 0.8172,
                vibrancy: 0.1696,
                vibrancy_darkness: 0.0,
                special: false,
                popups: false,
                popups_ignorealpha: 0.2,
                input_methods: false,
                input_methods_ignorealpha: 0.2
            },
            shadow: {
                enabled: true,
                range: 4,
                render_power: 3,
                sharp: false,
                ignore_window: true,
                color: 'rgba(1a1a1aee)',
                color_inactive: '',
                offset: [0, 0],
                scale: 1.0
            }
        },
        animations: {
            enabled: true,
            workspace_wraparound: false
        },
        curves: [
            { name: 'easeOutQuint', type: 'bezier', points: [[0.23, 1.0], [0.32, 1.0]], mass: 1, stiffness: 80, dampening: 16 },
            { name: 'easeInOutCubic', type: 'bezier', points: [[0.65, 0.05], [0.36, 1.0]], mass: 1, stiffness: 80, dampening: 16 },
            { name: 'linear', type: 'bezier', points: [[0, 0], [1, 1]], mass: 1, stiffness: 80, dampening: 16 },
            { name: 'almostLinear', type: 'bezier', points: [[0.5, 0.5], [0.75, 1.0]], mass: 1, stiffness: 80, dampening: 16 },
            { name: 'quick', type: 'bezier', points: [[0.15, 0], [0.1, 1]], mass: 1, stiffness: 80, dampening: 16 },
            { name: 'snappySpring', type: 'spring', points: [[0.25, 1], [0.5, 1]], mass: 1.0, stiffness: 120.0, dampening: 18.0 }
        ],
        assignments: [
            { leaf: 'global', enabled: true, speed: 10, curve: 'default', style: '' },
            { leaf: 'border', enabled: true, speed: 5.39, curve: 'easeOutQuint', style: '' },
            { leaf: 'windows', enabled: true, speed: 4.79, curve: 'easeOutQuint', style: '' },
            { leaf: 'windowsIn', enabled: true, speed: 4.1, curve: 'easeOutQuint', style: 'popin 87%' },
            { leaf: 'windowsOut', enabled: true, speed: 1.49, curve: 'linear', style: 'popin 87%' },
            { leaf: 'fadeIn', enabled: true, speed: 1.73, curve: 'almostLinear', style: '' },
            { leaf: 'fadeOut', enabled: true, speed: 1.46, curve: 'almostLinear', style: '' },
            { leaf: 'fade', enabled: true, speed: 3.03, curve: 'quick', style: '' },
            { leaf: 'layers', enabled: true, speed: 3.81, curve: 'easeOutQuint', style: '' },
            { leaf: 'layersIn', enabled: true, speed: 4, curve: 'easeOutQuint', style: 'fade' },
            { leaf: 'layersOut', enabled: true, speed: 1.5, curve: 'linear', style: 'fade' },
            { leaf: 'fadeLayersIn', enabled: true, speed: 1.79, curve: 'almostLinear', style: '' },
            { leaf: 'fadeLayersOut', enabled: true, speed: 1.39, curve: 'almostLinear', style: '' },
            { leaf: 'workspaces', enabled: true, speed: 1.94, curve: 'almostLinear', style: 'fade' },
            { leaf: 'workspacesIn', enabled: true, speed: 1.21, curve: 'almostLinear', style: 'fade' },
            { leaf: 'workspacesOut', enabled: true, speed: 1.94, curve: 'almostLinear', style: 'fade' }
        ],
        input: {
            kb_layout: 'us',
            kb_variant: '',
            kb_model: '',
            kb_options: '',
            kb_rules: '',
            numlock_by_default: false,
            repeat_rate: 25,
            repeat_delay: 600,
            sensitivity: 0.0,
            accel_profile: '',
            force_no_accel: false,
            left_handed: false,
            scroll_method: '',
            scroll_button: 0,
            scroll_button_lock: false,
            natural_scroll: false,
            follow_mouse: 1,
            mouse_refocus: true,
            float_switch_override_focus: 1,
            focus_on_close: 0,
            touchpad: {
                disable_while_typing: true,
                natural_scroll: false,
                scroll_factor: 1.0,
                middle_button_emulation: false,
                clickfinger_behavior: 0,
                'tap-to-click': true,
                drag_lock: false,
                'tap-and-drag': true,
                flip_x: false,
                flip_y: false
            }
        },
        devices: [
            { name: 'epic-mouse-v1', sensitivity: -0.5, accel_profile: '' }
        ],
        dwindle: {
            pseudotile: true,
            force_split: 0,
            preserve_split: true,
            smart_split: false,
            smart_resizing: true,
            permanent_direction_override: false,
            special_scale_factor: 1.0,
            split_width_multiplier: 1.0,
            use_active_for_splits: true,
            default_split_ratio: 1.0,
            split_bias: 0
        },
        master: {
            allow_small_split: false,
            special_scale_factor: 1.0,
            mfact: 0.55,
            new_status: 'master',
            new_on_top: false,
            new_on_active: 'none',
            orientation: 'left',
            always_keep_position: false,
            smart_resizing: true,
            drop_at_cursor: true
        },
        scrolling: {
            fullscreen_on_one_column: true,
            column_width: 0.5,
            focus_fit_method: 1,
            follow_focus: 1,
            follow_min_visible: 0.4,
            explicit_column_widths: '0.333, 0.5, 0.667, 1.0',
            direction: 'right',
            wrap_focus: true,
            wrap_swapcol: true
        },
        gesturesConfig: {
            workspace_swipe_distance: 300,
            workspace_swipe_touch: false,
            workspace_swipe_invert: true,
            workspace_swipe_touch_invert: false,
            workspace_swipe_min_speed_to_force: 30,
            workspace_swipe_cancel_ratio: 0.5,
            workspace_swipe_create_new: true,
            workspace_swipe_direction_lock: true,
            workspace_swipe_direction_lock_threshold: 10,
            workspace_swipe_forever: false,
            workspace_swipe_use_r: false
        },
        gestures: [
            { fingers: 3, direction: 'horizontal', action: 'workspace', mods: '', scale: 1.0, disable_inhibit: false }
        ],
        workspaceLoop: {
            enabled: true,
            modsFocus: ['mainMod'],
            modsMove: ['mainMod', 'SHIFT'],
            modsSilentMove: ['mainMod', 'CTRL'],
            includeSilent: false
        },
        keybinds: [
            { mods: ['mainMod'], key: 'Q', dispatcher: 'exec_cmd', arg: '$terminal', flags: { description: 'Open terminal' }, customCode: '' },
            { mods: ['mainMod'], key: 'C', dispatcher: 'window.close', arg: '', flags: { description: 'Close active window' }, customCode: '' },
            { mods: ['mainMod'], key: 'M', dispatcher: 'exit', arg: '', flags: { description: 'Exit Hyprland' }, customCode: '' },
            { mods: ['mainMod'], key: 'E', dispatcher: 'exec_cmd', arg: '$fileManager', flags: { description: 'Open file manager' }, customCode: '' },
            { mods: ['mainMod'], key: 'V', dispatcher: 'window.float', arg: 'toggle', flags: { description: 'Toggle floating' }, customCode: '' },
            { mods: ['mainMod'], key: 'R', dispatcher: 'exec_cmd', arg: '$menu', flags: { description: 'Open app launcher' }, customCode: '' },
            { mods: ['mainMod'], key: 'P', dispatcher: 'window.pseudo', arg: '', flags: { description: 'Toggle pseudotile' }, customCode: '' },
            { mods: ['mainMod'], key: 'J', dispatcher: 'layout', arg: 'togglesplit', flags: { description: 'Toggle dwindle split' }, customCode: '' },
            { mods: ['mainMod'], key: 'left', dispatcher: 'focus.direction', arg: 'left', flags: {}, customCode: '' },
            { mods: ['mainMod'], key: 'right', dispatcher: 'focus.direction', arg: 'right', flags: {}, customCode: '' },
            { mods: ['mainMod'], key: 'up', dispatcher: 'focus.direction', arg: 'up', flags: {}, customCode: '' },
            { mods: ['mainMod'], key: 'down', dispatcher: 'focus.direction', arg: 'down', flags: {}, customCode: '' },
            { mods: ['mainMod'], key: 'S', dispatcher: 'workspace.toggle_special', arg: 'magic', flags: { description: 'Toggle scratchpad' }, customCode: '' },
            { mods: ['mainMod', 'SHIFT'], key: 'S', dispatcher: 'window.move_workspace', arg: 'special:magic', flags: {}, customCode: '' },
            { mods: ['mainMod'], key: 'mouse_down', dispatcher: 'focus.workspace', arg: 'e+1', flags: {}, customCode: '' },
            { mods: ['mainMod'], key: 'mouse_up', dispatcher: 'focus.workspace', arg: 'e-1', flags: {}, customCode: '' },
            { mods: ['mainMod'], key: 'mouse:272', dispatcher: 'window.drag', arg: '', flags: { mouse: true }, customCode: '' },
            { mods: ['mainMod'], key: 'mouse:273', dispatcher: 'window.resize', arg: '', flags: { mouse: true }, customCode: '' },
            { mods: [], key: 'XF86AudioRaiseVolume', dispatcher: 'exec_cmd', arg: 'wpctl set-volume -l 1 @DEFAULT_AUDIO_SINK@ 5%+', flags: { locked: true, repeating: true }, customCode: '' },
            { mods: [], key: 'XF86AudioLowerVolume', dispatcher: 'exec_cmd', arg: 'wpctl set-volume @DEFAULT_AUDIO_SINK@ 5%-', flags: { locked: true, repeating: true }, customCode: '' },
            { mods: [], key: 'XF86AudioMute', dispatcher: 'exec_cmd', arg: 'wpctl set-mute @DEFAULT_AUDIO_SINK@ toggle', flags: { locked: true, repeating: true }, customCode: '' },
            { mods: [], key: 'XF86AudioMicMute', dispatcher: 'exec_cmd', arg: 'wpctl set-mute @DEFAULT_AUDIO_SOURCE@ toggle', flags: { locked: true, repeating: true }, customCode: '' },
            { mods: [], key: 'XF86MonBrightnessUp', dispatcher: 'exec_cmd', arg: 'brightnessctl -e4 -n2 set 5%+', flags: { locked: true, repeating: true }, customCode: '' },
            { mods: [], key: 'XF86MonBrightnessDown', dispatcher: 'exec_cmd', arg: 'brightnessctl -e4 -n2 set 5%-', flags: { locked: true, repeating: true }, customCode: '' },
            { mods: [], key: 'XF86AudioNext', dispatcher: 'exec_cmd', arg: 'playerctl next', flags: { locked: true }, customCode: '' },
            { mods: [], key: 'XF86AudioPause', dispatcher: 'exec_cmd', arg: 'playerctl play-pause', flags: { locked: true }, customCode: '' },
            { mods: [], key: 'XF86AudioPlay', dispatcher: 'exec_cmd', arg: 'playerctl play-pause', flags: { locked: true }, customCode: '' },
            { mods: [], key: 'XF86AudioPrev', dispatcher: 'exec_cmd', arg: 'playerctl previous', flags: { locked: true }, customCode: '' }
        ],
        submaps: [
            {
                name: 'resize',
                triggerMods: ['ALT'],
                triggerKey: 'R',
                escapeKey: 'Escape',
                binds: [
                    { mods: [], key: 'right', dispatcher: 'window.resize_delta', arg: '20, 0', flags: { repeating: true }, customCode: '' },
                    { mods: [], key: 'left', dispatcher: 'window.resize_delta', arg: '-20, 0', flags: { repeating: true }, customCode: '' },
                    { mods: [], key: 'up', dispatcher: 'window.resize_delta', arg: '0, -20', flags: { repeating: true }, customCode: '' },
                    { mods: [], key: 'down', dispatcher: 'window.resize_delta', arg: '0, 20', flags: { repeating: true }, customCode: '' }
                ]
            }
        ],
        windowrules: [
            {
                name: 'suppress-maximize-events',
                match: { class: '.*' },
                effects: { suppress_event: 'maximize' }
            },
            {
                name: 'fix-xwayland-drags',
                match: { class: '^$', title: '^$', xwayland: true, float: true, fullscreen: false, pinned: false },
                effects: { no_focus: true }
            }
        ],
        workspacerules: [],
        layerrules: [
            { name: 'waybar-blur', match: { namespace: 'waybar' }, blur: true, ignore_alpha: 0.2, no_anim: false, dim_around: false, animation: '' }
        ],
        events: [],
        timers: [],
        permissions: [],
        cursor: {
            sync_gsettings_theme: true,
            no_hardware_cursors: 2,
            inactive_timeout: 0,
            hide_on_key_press: false,
            hide_on_touch: true,
            enable_hyprcursor: true,
            warp_on_change_workspace: 0,
            zoom_factor: 1.0,
            zoom_rigid: false
        },
        xwayland: {
            enabled: true,
            use_nearest_neighbor: true,
            force_zero_scaling: false,
            create_abstract_socket: false
        },
        render: {
            direct_scanout: 0,
            explicit_sync: 2,
            explicit_sync_kms: 2,
            cm_enabled: true,
            cm_fs_passthrough: 2,
            expand_undersized_textures: true
        },
        ecosystem: {
            no_update_news: false,
            no_donation_nag: false,
            enforce_permissions: false
        },
        misc: {
            disable_hyprland_logo: false,
            disable_splash_rendering: false,
            force_default_wallpaper: -1,
            col: {
                splash: 'rgba(ffffff55)'
            },
            font_family: 'Sans',
            vfr: true,
            vrr: 0,
            mouse_move_enables_dpms: false,
            key_press_enables_dpms: false,
            always_follow_on_dnd: true,
            layers_hog_keyboard_focus: true,
            animate_manual_resizes: false,
            animate_mouse_windowdragging: false,
            disable_autoreload: false,
            enable_swallow: false,
            swallow_regex: '',
            swallow_exception_regex: '',
            focus_on_activate: false,
            new_window_takes_over_fullscreen: 0,
            initial_workspace_tracking: 1,
            middle_click_paste: true,
            close_special_on_empty: true,
            render_unfocused_fps: 15
        }
    };

    /**
     * Starter presets tailored to modern Hyprland Lua setups.
     */
    const STARTER_PRESETS = {
        default: {
            label: 'Hyprland default',
            description: 'Standard Lua configuration matching Hyprland v0.55+ defaults.',
            apply: () => cloneState(DEFAULT_CONFIG)
        },
        minimal: {
            label: 'Minimal & crisp',
            description: 'Sharp corners, zero blur or animations, distraction-free tiling.',
            apply: () => {
                const cfg = cloneState(DEFAULT_CONFIG);
                cfg.general.gaps_in = 3;
                cfg.general.gaps_out = 6;
                cfg.general.border_size = 1;
                cfg.general.col.active_border = { mode: 'solid', colors: ['rgba(58d1ebee)'], angle: 0 };
                cfg.general.col.inactive_border = { mode: 'solid', colors: ['rgba(1e2633aa)'], angle: 0 };
                cfg.decoration.rounding = 0;
                cfg.decoration.blur.enabled = false;
                cfg.decoration.shadow.enabled = false;
                cfg.animations.enabled = false;
                cfg.misc.disable_hyprland_logo = true;
                cfg.misc.disable_splash_rendering = true;
                cfg.misc.force_default_wallpaper = 0;
                cfg.layerrules = [];
                return cfg;
            }
        },
        scrolling: {
            label: 'Scrolling tape',
            description: 'Infinite horizontal column scrolling layout with column navigation binds.',
            apply: () => {
                const cfg = cloneState(DEFAULT_CONFIG);
                cfg.general.layout = 'scrolling';
                cfg.general.gaps_in = 6;
                cfg.general.gaps_out = 12;
                cfg.scrolling.fullscreen_on_one_column = true;
                cfg.scrolling.column_width = 0.5;
                cfg.scrolling.focus_fit_method = 1;
                cfg.scrolling.direction = 'right';
                cfg.scrolling.wrap_focus = false;
                // Add helpful scrolling keybinds alongside navigation
                cfg.keybinds.push(
                    { mods: ['mainMod'], key: 'period', dispatcher: 'layout', arg: 'colresize +conf', flags: { description: 'Cycle column width' }, customCode: '' },
                    { mods: ['mainMod', 'SHIFT'], key: 'left', dispatcher: 'layout', arg: 'swapcol l', flags: { description: 'Swap column left' }, customCode: '' },
                    { mods: ['mainMod', 'SHIFT'], key: 'right', dispatcher: 'layout', arg: 'swapcol r', flags: { description: 'Swap column right' }, customCode: '' },
                    { mods: ['mainMod'], key: 'F', dispatcher: 'window.fullscreen', arg: 'fullscreen', flags: { description: 'Toggle fullscreen' }, customCode: '' }
                );
                return cfg;
            }
        },
        gaming: {
            label: 'Low-latency gaming',
            description: 'VRR, direct scanout, tearing enabled, zero dimming, Steam/game rules.',
            apply: () => {
                const cfg = cloneState(DEFAULT_CONFIG);
                cfg.general.allow_tearing = true;
                cfg.general.gaps_in = 3;
                cfg.general.gaps_out = 6;
                cfg.decoration.blur.enabled = false;
                cfg.decoration.shadow.enabled = false;
                cfg.decoration.dim_inactive = false;
                cfg.misc.vrr = 2;
                cfg.misc.vfr = true;
                cfg.misc.disable_hyprland_logo = true;
                cfg.misc.disable_splash_rendering = true;
                cfg.render.direct_scanout = 2;
                cfg.input.accel_profile = 'flat';
                cfg.input.force_no_accel = true;
                cfg.windowrules.push(
                    {
                        name: 'games-immediate-tearing',
                        match: { class: '^(cs2|gamescope|steam_app_.*)$' },
                        effects: { immediate: true, fullscreen: true, no_blur: true, no_anim: true }
                    }
                );
                return cfg;
            }
        }
    };

    const DISPATCHER_DEFS = [
        { id: 'exec_cmd', label: 'hl.dsp.exec_cmd(cmd)', group: 'Execution', hasArg: true, argLabel: 'Command (or $var)', argPlaceholder: '$terminal or kitty' },
        { id: 'exec_raw', label: 'hl.dsp.exec_raw(cmd)', group: 'Execution', hasArg: true, argLabel: 'Raw command', argPlaceholder: '/usr/bin/grim' },
        { id: 'exit', label: 'hl.dsp.exit()', group: 'Session', hasArg: false },
        { id: 'force_renderer_reload', label: 'hl.dsp.force_renderer_reload()', group: 'Session', hasArg: false },
        { id: 'dpms', label: 'hl.dsp.dpms({ action })', group: 'Session', hasArg: true, argLabel: 'Action', argPlaceholder: 'toggle | on | off' },
        { id: 'pass', label: 'hl.dsp.pass({ window })', group: 'Session', hasArg: true, argLabel: 'Window matcher', argPlaceholder: 'class:^(com\\.obsproject\\.Studio)$' },
        { id: 'submap', label: 'hl.dsp.submap(name)', group: 'Session', hasArg: true, argLabel: 'Submap name', argPlaceholder: 'resize or reset' },
        { id: 'focus.direction', label: 'hl.dsp.focus({ direction })', group: 'Focus', hasArg: true, argLabel: 'Direction', argPlaceholder: 'left | right | up | down' },
        { id: 'focus.workspace', label: 'hl.dsp.focus({ workspace })', group: 'Focus', hasArg: true, argLabel: 'Workspace', argPlaceholder: '1 | e+1 | e-1 | previous' },
        { id: 'focus.monitor', label: 'hl.dsp.focus({ monitor })', group: 'Focus', hasArg: true, argLabel: 'Monitor', argPlaceholder: '+1 | -1 | DP-1' },
        { id: 'window.close', label: 'hl.dsp.window.close()', group: 'Window', hasArg: false },
        { id: 'window.kill', label: 'hl.dsp.window.kill()', group: 'Window', hasArg: false },
        { id: 'window.float', label: 'hl.dsp.window.float({ action })', group: 'Window', hasArg: true, argLabel: 'Action', argPlaceholder: 'toggle | enable | disable' },
        { id: 'window.fullscreen', label: 'hl.dsp.window.fullscreen({ mode })', group: 'Window', hasArg: true, argLabel: 'Mode', argPlaceholder: 'fullscreen | maximized' },
        { id: 'window.pseudo', label: 'hl.dsp.window.pseudo()', group: 'Window', hasArg: false },
        { id: 'window.pin', label: 'hl.dsp.window.pin()', group: 'Window', hasArg: false },
        { id: 'window.center', label: 'hl.dsp.window.center()', group: 'Window', hasArg: false },
        { id: 'window.drag', label: 'hl.dsp.window.drag()', group: 'Window (mouse)', hasArg: false },
        { id: 'window.resize', label: 'hl.dsp.window.resize()', group: 'Window (mouse)', hasArg: false },
        { id: 'window.resize_delta', label: 'hl.dsp.window.resize({ x, y, relative })', group: 'Window', hasArg: true, argLabel: 'x, y delta', argPlaceholder: '20, 0' },
        { id: 'window.move_workspace', label: 'hl.dsp.window.move({ workspace })', group: 'Window', hasArg: true, argLabel: 'Workspace', argPlaceholder: '1 | special:magic' },
        { id: 'window.move_workspace_silent', label: 'hl.dsp.window.move({ workspace, follow = false })', group: 'Window', hasArg: true, argLabel: 'Workspace', argPlaceholder: '1 | special:magic' },
        { id: 'window.swap', label: 'hl.dsp.window.swap({ direction })', group: 'Window', hasArg: true, argLabel: 'Direction', argPlaceholder: 'l | r | u | d' },
        { id: 'window.cycle_next', label: 'hl.dsp.window.cycle_next()', group: 'Window', hasArg: false },
        { id: 'window.cycle_prev', label: 'hl.dsp.window.cycle_prev()', group: 'Window', hasArg: false },
        { id: 'window.tag', label: 'hl.dsp.window.tag({ tag })', group: 'Window', hasArg: true, argLabel: 'Tag name', argPlaceholder: '+pinned-app' },
        { id: 'workspace.toggle_special', label: 'hl.dsp.workspace.toggle_special(name)', group: 'Workspace', hasArg: true, argLabel: 'Special name (no prefix)', argPlaceholder: 'magic' },
        { id: 'workspace.move', label: 'hl.dsp.workspace.move({ monitor })', group: 'Workspace', hasArg: true, argLabel: 'Target monitor', argPlaceholder: '+1 | DP-1' },
        { id: 'layout', label: 'hl.dsp.layout(msg)', group: 'Layout', hasArg: true, argLabel: 'Layout message', argPlaceholder: 'togglesplit | swapsplit | colresize +conf' },
        { id: 'group.toggle', label: 'hl.dsp.group.toggle()', group: 'Group', hasArg: false },
        { id: 'group.next', label: 'hl.dsp.group.next()', group: 'Group', hasArg: false },
        { id: 'group.prev', label: 'hl.dsp.group.prev()', group: 'Group', hasArg: false },
        { id: 'group.lock', label: 'hl.dsp.group.lock()', group: 'Group', hasArg: false },
        { id: 'custom_fn', label: 'function() ... end (Custom Lua)', group: 'Lua scripting', hasArg: false, isCustomFn: true }
    ];

    const MODIFIER_OPTIONS = ['mainMod', 'SUPER', 'ALT', 'CTRL', 'SHIFT', 'MOD2', 'MOD3', 'MOD5'];

    const BIND_FLAGS = [
        { key: 'locked', label: 'locked', hint: 'Works on lockscreen', excludesMouse: true },
        { key: 'repeating', label: 'repeating', hint: 'Repeats while held', excludesMouse: true },
        { key: 'release', label: 'release', hint: 'Triggers on release', excludesMouse: true },
        { key: 'mouse', label: 'mouse', hint: 'Pointer drag/resize bind', excludesOthers: true },
        { key: 'non_consuming', label: 'non_consuming', hint: 'Pass event to window' },
        { key: 'bypass', label: 'bypass', hint: 'Bypass shortcut inhibitors' },
        { key: 'transparent', label: 'transparent', hint: 'Allow shadowing' },
        { key: 'ignore_mods', label: 'ignore_mods', hint: 'Ignore modifiers' }
    ];

    const MONITOR_TRANSFORMS = [
        { value: 0, label: '0 - Normal' },
        { value: 1, label: '1 - 90 deg' },
        { value: 2, label: '2 - 180 deg' },
        { value: 3, label: '3 - 270 deg' },
        { value: 4, label: '4 - Flipped' },
        { value: 5, label: '5 - Flipped 90 deg' },
        { value: 6, label: '6 - Flipped 180 deg' },
        { value: 7, label: '7 - Flipped 270 deg' }
    ];

    const MONITOR_CM_OPTIONS = [
        { value: 'srgb', label: 'srgb (default)' },
        { value: 'wide', label: 'wide (BT2020)' },
        { value: 'edid', label: 'edid' },
        { value: 'hdr', label: 'hdr' },
        { value: 'hdredid', label: 'hdredid' }
    ];

    const ANIMATION_LEAVES = [
        'global', 'windows', 'windowsIn', 'windowsOut', 'windowsMove',
        'layers', 'layersIn', 'layersOut', 'fade', 'fadeIn', 'fadeOut',
        'fadeSwitch', 'fadeShadow', 'fadeDim', 'fadeLayers', 'fadeLayersIn', 'fadeLayersOut',
        'fadePopups', 'fadePopupsIn', 'fadePopupsOut', 'fadeDpms',
        'workspaces', 'workspacesIn', 'workspacesOut',
        'specialWorkspace', 'specialWorkspaceIn', 'specialWorkspaceOut',
        'border', 'borderangle', 'zoomFactor', 'monitorAdded'
    ];

    const BEZIER_PRESETS = {
        linear: [[0.0, 0.0], [1.0, 1.0]],
        easeOutQuint: [[0.23, 1.0], [0.32, 1.0]],
        easeInOutCubic: [[0.65, 0.05], [0.36, 1.0]],
        almostLinear: [[0.5, 0.5], [0.75, 1.0]],
        quick: [[0.15, 0.0], [0.1, 1.0]],
        easeOutExpo: [[0.16, 1.0], [0.3, 1.0]],
        easeOutBack: [[0.34, 1.56], [0.64, 1.0]],
        overshot: [[0.18, 0.95], [0.22, 1.03]],
        easeInOutSine: [[0.37, 0.0], [0.63, 1.0]],
        easeInOutQuart: [[0.76, 0.0], [0.24, 1.0]]
    };

    const SPRING_PRESETS = {
        snappy: { mass: 1.0, stiffness: 120.0, dampening: 18.0 },
        easy: { mass: 1.0, stiffness: 71.26, dampening: 15.83 },
        bouncy: { mass: 1.0, stiffness: 180.0, dampening: 12.0 },
        gentle: { mass: 1.2, stiffness: 55.0, dampening: 14.5 }
    };

    const GESTURE_DIRECTIONS = ['horizontal', 'vertical', 'left', 'right', 'up', 'down', 'swipe', 'pinch', 'pinchin', 'pinchout'];
    const GESTURE_ACTIONS = ['workspace', 'close', 'fullscreen', 'float', 'unset', 'dispatcher', 'custom'];

    const WINDOW_MATCH_PROPS = [
        { key: 'class', label: 'class', type: 'text', placeholder: '^(kitty)$' },
        { key: 'title', label: 'title', type: 'text', placeholder: '.*Picture-in-Picture.*' },
        { key: 'initial_class', label: 'initial_class', type: 'text', placeholder: '^(firefox)$' },
        { key: 'initial_title', label: 'initial_title', type: 'text', placeholder: '.*' },
        { key: 'tag', label: 'tag', type: 'text', placeholder: 'gaming' },
        { key: 'workspace', label: 'workspace', type: 'text', placeholder: 'w[tv1]' },
        { key: 'float', label: 'float', type: 'tribool' },
        { key: 'fullscreen', label: 'fullscreen', type: 'tribool' },
        { key: 'xwayland', label: 'xwayland', type: 'tribool' },
        { key: 'pinned', label: 'pinned', type: 'tribool' }
    ];

    const WINDOW_EFFECT_DEFS = [
        { key: 'float', label: 'float', type: 'bool' },
        { key: 'tile', label: 'tile', type: 'bool' },
        { key: 'fullscreen', label: 'fullscreen', type: 'bool' },
        { key: 'maximize', label: 'maximize', type: 'bool' },
        { key: 'center', label: 'center', type: 'bool' },
        { key: 'pin', label: 'pin', type: 'bool' },
        { key: 'no_focus', label: 'no_focus', type: 'bool' },
        { key: 'no_initial_focus', label: 'no_initial_focus', type: 'bool' },
        { key: 'no_blur', label: 'no_blur', type: 'bool' },
        { key: 'no_shadow', label: 'no_shadow', type: 'bool' },
        { key: 'no_anim', label: 'no_anim', type: 'bool' },
        { key: 'no_dim', label: 'no_dim', type: 'bool' },
        { key: 'dim_around', label: 'dim_around', type: 'bool' },
        { key: 'immediate', label: 'immediate (tearing)', type: 'bool' },
        { key: 'stay_focused', label: 'stay_focused', type: 'bool' },
        { key: 'keep_aspect_ratio', label: 'keep_aspect_ratio', type: 'bool' },
        { key: 'opacity', label: 'opacity', type: 'text', placeholder: '0.9 override 0.8 override' },
        { key: 'size', label: 'size', type: 'vec2', placeholder: '800, 600' },
        { key: 'move', label: 'move', type: 'text', placeholder: '100%-w-20 40' },
        { key: 'workspace', label: 'workspace', type: 'text', placeholder: '2 or special:magic' },
        { key: 'monitor', label: 'monitor', type: 'text', placeholder: 'DP-1' },
        { key: 'border_size', label: 'border_size', type: 'number', placeholder: '0' },
        { key: 'border_color', label: 'border_color', type: 'text', placeholder: 'rgba(58d1ebee)' },
        { key: 'rounding', label: 'rounding', type: 'number', placeholder: '12' },
        { key: 'suppress_event', label: 'suppress_event', type: 'text', placeholder: 'maximize' },
        { key: 'idle_inhibit', label: 'idle_inhibit', type: 'text', placeholder: 'fullscreen | focus | always' },
        { key: 'animation', label: 'animation', type: 'text', placeholder: 'popin 80%' }
    ];

    const ENV_PRESETS = [
        { name: 'XCURSOR_SIZE', value: '24', label: 'Cursor size', raw: false },
        { name: 'HYPRCURSOR_SIZE', value: '24', label: 'Hyprcursor size', raw: false },
        { name: 'QT_QPA_PLATFORM', value: 'wayland', label: 'Qt Wayland', raw: false },
        { name: 'QT_WAYLAND_DISABLE_WINDOWDECORATION', value: '1', label: 'Qt no deco', raw: false },
        { name: 'GDK_BACKEND', value: 'wayland,x11,*', label: 'GTK backend', raw: false },
        { name: 'SDL_VIDEODRIVER', value: 'wayland', label: 'SDL Wayland', raw: false },
        { name: 'XDG_CURRENT_DESKTOP', value: 'Hyprland', label: 'XDG desktop', raw: false },
        { name: 'SSH_AUTH_SOCK', value: 'os.getenv("XDG_RUNTIME_DIR") .. "/ssh-agent.socket"', label: 'SSH agent (os.getenv)', raw: true },
        { name: 'LIBVA_DRIVER_NAME', value: 'nvidia', label: 'NVIDIA libva', raw: false },
        { name: '__GLX_VENDOR_LIBRARY_NAME', value: 'nvidia', label: 'NVIDIA GLX', raw: false },
        { name: 'NVD_BACKEND', value: 'direct', label: 'NVIDIA NVD', raw: false }
    ];

    const LAYER_PRESETS = [
        { name: 'waybar-blur', match: { namespace: 'waybar' }, blur: true, ignore_alpha: 0.2, no_anim: false, dim_around: false, animation: '' },
        { name: 'rofi-blur-dim', match: { namespace: 'rofi' }, blur: true, ignore_alpha: 0.5, no_anim: false, dim_around: true, animation: '' },
        { name: 'wofi-blur', match: { namespace: 'wofi' }, blur: true, ignore_alpha: 0.4, no_anim: false, dim_around: false, animation: '' },
        { name: 'swaync-blur', match: { namespace: 'swaync-control-center' }, blur: true, ignore_alpha: 0.3, no_anim: false, dim_around: false, animation: '' },
        { name: 'selection-noanim', match: { namespace: 'selection' }, blur: false, ignore_alpha: 0.0, no_anim: true, dim_around: false, animation: '' }
    ];

    const PERMISSION_PRESETS = [
        { binary: '/usr/bin/grim', type: 'screencopy', mode: 'allow', label: 'grim (screencopy)' },
        { binary: '/usr/libexec/xdg-desktop-portal-hyprland', type: 'screencopy', mode: 'allow', label: 'xdg-portal-hyprland' },
        { binary: '/usr/bin/hyprlock', type: 'screencopy', mode: 'allow', label: 'hyprlock' },
        { binary: '/usr/bin/obs', type: 'screencopy', mode: 'ask', label: 'obs (ask)' }
    ];

    const EVENT_RECIPES = [
        {
            label: 'Notify on active window change',
            event: 'window.active',
            argName: 'win',
            body: 'if win and win.title then\n    hl.notification.create({\n        text = "Focused: " .. win.title,\n        timeout = 2500,\n    })\nend'
        },
        {
            label: 'Reload waybar on monitor hotplug',
            event: 'monitor.added',
            argName: 'mon',
            body: 'hl.exec_cmd("pkill -SIGUSR2 waybar")'
        },
        {
            label: 'Notify on submap switch',
            event: 'submap',
            argName: 'name',
            body: 'if name ~= "" then\n    hl.notification.create({ text = "Submap: " .. name, timeout = 2000 })\nend'
        },
        {
            label: 'Notify after config reload',
            event: 'config.reloaded',
            argName: '',
            body: 'hl.notification.create({ text = "Hyprland Lua config reloaded", timeout = 2000 })'
        }
    ];

    const HYPRLAND_EVENTS = [
        'hyprland.start', 'hyprland.shutdown', 'config.reloaded', 'config.unload',
        'window.active', 'window.open', 'window.close', 'window.move', 'window.float', 'window.fullscreen',
        'workspace', 'workspace.create', 'workspace.destroy', 'workspace.focused_monitor',
        'monitor.added', 'monitor.removed', 'submap', 'urgent'
    ];

    HyprGen.cloneState = cloneState;
    HyprGen.DEFAULT_CONFIG = DEFAULT_CONFIG;
    HyprGen.STARTER_PRESETS = STARTER_PRESETS;
    HyprGen.DISPATCHER_DEFS = DISPATCHER_DEFS;
    HyprGen.MODIFIER_OPTIONS = MODIFIER_OPTIONS;
    HyprGen.BIND_FLAGS = BIND_FLAGS;
    HyprGen.MONITOR_TRANSFORMS = MONITOR_TRANSFORMS;
    HyprGen.MONITOR_CM_OPTIONS = MONITOR_CM_OPTIONS;
    HyprGen.ANIMATION_LEAVES = ANIMATION_LEAVES;
    HyprGen.BEZIER_PRESETS = BEZIER_PRESETS;
    HyprGen.SPRING_PRESETS = SPRING_PRESETS;
    HyprGen.GESTURE_DIRECTIONS = GESTURE_DIRECTIONS;
    HyprGen.GESTURE_ACTIONS = GESTURE_ACTIONS;
    HyprGen.WINDOW_MATCH_PROPS = WINDOW_MATCH_PROPS;
    HyprGen.WINDOW_EFFECT_DEFS = WINDOW_EFFECT_DEFS;
    HyprGen.ENV_PRESETS = ENV_PRESETS;
    HyprGen.LAYER_PRESETS = LAYER_PRESETS;
    HyprGen.PERMISSION_PRESETS = PERMISSION_PRESETS;
    HyprGen.EVENT_RECIPES = EVENT_RECIPES;
    HyprGen.HYPRLAND_EVENTS = HYPRLAND_EVENTS;
})(typeof globalThis !== 'undefined' ? globalThis : window);
