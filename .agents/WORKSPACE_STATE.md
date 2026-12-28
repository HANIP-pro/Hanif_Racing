# Workspace State — Web Racing Game

## Confirmed User Preferences
- **Browser / visual QA tool:** Gunakan **Playwright** (`playwright-core` + Chrome lokal) untuk pengujian & screenshot.
- **Target platform:** Local web (`python server.py 8000` / `PLAY.bat`, zero CDN, offline-ready).

## Current Status (v2)
- **3 Selectable Maps:** `Sky Circuit` (3 tier siang), `Coastal GP` (sunset + GLSL ocean shader + palm trees), `Canyon Touge` (dusk + red rock boulders).
- **8 Racers on Grid:** Player (`KAMU`) + 7 AI NPCs (`VIPER`, `NAVI`, `APEX`, `BLITZ`, `KRONO`, `DRIFT`, `PULSE`).
- **Difficulty Modes:** `EASY` / `MEDIUM` / `HARD` (AI speed, cornering, braking, rubber-banding, NOS usage).
- **NOS Boost System:** `SHIFT` / `N` / touch `NOS` / gamepad `L1`, twin cyan flames, radial speed lines, FOV punch, micro-shake, turbo whistle audio, auto-recharge (+3× saat drift).
- **PRISM Realism Stack:** fBM noise-displaced terrain & cliffs, procedural asphalt bump+roughness maps, automotive clearcoat `MeshPhysicalMaterial` + `PMREMGenerator` reflections, soft shadows, bokeh atmosphere motes, GLSL sky & water shaders.
- **Verified:** Playwright across desktop (`1280×720`) + mobile (`375×812`) + all 3 maps + active NOS (`0` console errors, `0` failed requests) & `ui_audit.py --strict --json` passed.
