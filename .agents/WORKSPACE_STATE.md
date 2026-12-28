# Workspace State — Web Racing Game

## Confirmed User Preferences
- **Browser / visual QA tool:** Gunakan **Playwright** (`playwright-core` + Chrome lokal) untuk pengujian & screenshot.
- **Target platform:** GitHub Pages (`https://hanip-pro.github.io/Hanif_Racing/`) + offline local (`server.py` / `PLAY.bat`).
- **Visual inspiration:** Reel Instagram `holcdenis` — *Alpine Group B Snow Rally*.

## Current Status (v4)
- **4 Selectable Maps:** `Snow Rally` (default, Group B winter alpine), `Sky Circuit` (3-tier), `Coastal GP` (sunset + GLSL ocean), `Canyon Touge` (dusk + boulders).
- **Group B Rally Cars (8 racers):** Player (`KAMU #56` burnt orange-red) + 7 AI (`VIPER`, `NAVI`, `APEX`, `BLITZ`, `KRONO`, `DRIFT`, `PULSE`) with snow-crusted rear bumper, license plate, mudflaps, roof scoop, whip antenna, twin cyan NOS flames, headlight pools, and brake glow.
- **Mobile Controller:** PlayStation `L3` proportional analog thumbstick + `L1 NOS` bumper + PS Diamond (`△ NOS`, `□ REM`, `○ DRIFT`, `× GAS`) + top-right `PAUSE` (`❚❚`) + Asphalt split top Nitro bar.
- **Verified:** Playwright desktop (`1280×720`) & mobile (`375×812`) with `0` console errors; `ui_audit.py --strict --json` passed.
