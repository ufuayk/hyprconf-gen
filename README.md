# ufuayk's hyprconf-gen

A client-side configuration builder, modular exporter, and legacy `.conf` migrator for [Hyprland](https://hyprland.org/)'s native **Lua configuration API**.

## Features

* **Native Hyprland Lua Output (`hl.*`):**
* **Single File, Modular (`require()`), and LSP Export:**
* **Import `.lua` or Migrate Legacy `.conf`:**
* **Zero Build Required:** Runs directly from `index.html` or any static web server.

## Project Structure

* `index.html`: 3-pane tiling workbench markup and import/migrate modal.
* `style.css`: Minimalist dark workbench theme ("Nordic Ice & Wayland Slate") with Lua syntax token colors.
* `js/defaults.js`: Default Lua configuration state, starter presets, and dispatcher/rule schemas.
* `js/generator.js`: Compiles state into single-file `hyprland.lua`, modular `config/*.lua` files, and `.luarc.json`.
* `js/importer.js`: Safe zero-`eval` Lua config parser and legacy `.conf` → Lua migrator.
* `js/highlighter.js`: Single-pass Lua & JSON syntax highlighter.
* `js/curves.js`: High-DPI canvas renderer for Bezier curves and RK4-integrated Spring physics curves.
* `js/app.js`: UI state binding, quick search (`/`), gradient & dynamic list editors, and localStorage persistence.

## License

[MIT License](LICENSE)
