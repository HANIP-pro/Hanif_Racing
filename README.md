# Turbo Racing 3D — Sirkuit 3 Tingkat (Web)

**Main langsung online (PC & HP):** **https://hanip-pro.github.io/Hanif_Racing/**

Port web dari game balap Python Ursina (`D:\PROGRAM\Coba Python\racing_game`) dengan **upgrade grafis Three.js WebGL (PRISM Realism Stack)**, 3 map, 8 pembalap, mode `Easy / Medium / Hard`, **NOS Boost**, dan dukungan **100% offline / lokal** (tanpa CDN, tanpa bundler wajib).

## Fitur Utama (v2)
- **3 Sirkuit**:
  - **Sky Circuit** — Sirkuit vertikal 3 tingkat siang hari (asli dari Python)
  - **Coastal GP** — Sirkuit pesisir *golden sunset* dengan shader air laut GLSL & pohon palem
  - **Canyon Touge** — Ngarai *dusk* dengan tebing & batu merah terdisplasi
- **8 Pembalap di Grid**: **KAMU** + 7 AI NPC (**VIPER**, **NAVI**, **APEX**, **BLITZ**, **KRONO**, **DRIFT**, **PULSE**) dengan *racing line* & gaya balap berbeda
- **Mode Kesulitan**: `EASY`, `MEDIUM`, `HARD` (kecepatan, tikungan, pengereman, rubber-banding, dan penggunaan NOS AI)
- **NOS Boost**: Api knalpot biru kembar, *speed lines* radial, FOV punch, guncangan kamera, & suara turbo jet (`+55%` akselerasi, top speed `1.28×`), terisi pelan saat melaju & **3× lebih cepat saat drift**
- **Grafis Three.js 0.188**: Terrain `fBM` noise-displaced, aspal bump + roughness map, mobil GT clearcoat `MeshPhysicalMaterial` + refleksi `PMREMGenerator`, partikel bokeh halus, start gantry 5-LED, skidmarks, asap drift, & percikan guardrail
- **Procedural Web Audio**: Synth mesin 5-gigi, decit ban drift, turbo NOS, angin, countdown, checkpoint/lap, & benturan
- **Ramah HP & Offline**: Kontrol sentuh multi-touch (`◀ ▶`, `NOS`, `DRIFT`, `REM`, `GAS`), Gamepad API, kualitas `Low / Auto / High`, & fallback Canvas 2D otomatis

## Cara Menjalankan Lokal
- Double-click **`PLAY.bat`**, atau:
```powershell
python server.py 8000
```
Lalu buka `http://127.0.0.1:8000`.

## Kontrol
- `W/S` atau Panah Atas/Bawah: Gas / Rem-Mundur
- `A/D` atau Panah Kiri/Kanan: Belok
- `SHIFT` / `N`: **NOS Boost**
- `SPACE`: Handbrake / Drift (+isi NOS lebih cepat)
- `R`: Reset ke checkpoint terakhir
- `C`: Ganti kamera (`CHASE` / `WIDE` / `HOOD`)
- `M`: Mute / Unmute audio
- `ESC`: Pause
- `ENTER`: Mulai / Ulangi balapan
