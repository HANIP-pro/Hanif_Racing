# Sirkuit 3 Tingkat — Web Racing Game

Port web 1:1 dari game balap Python Ursina (`D:\PROGRAM\Coba Python\racing_game`) dengan **upgrade grafis Three.js WebGL** dan dukungan **100% offline / lokal** (tanpa CDN, tanpa bundler wajib).

## Cara Menjalankan Lokal

### Cara Paling Cepat
Double-click **`PLAY.bat`** — otomatis membuka `http://localhost:8000` di browser.

### Lewat Terminal
```powershell
cd "D:\Coba Antigravity\Web Racing Game"
python server.py 8000
```
Lalu buka `http://127.0.0.1:8000`.

## Upgrade Grafis & Fitur Baru
- **Three.js 0.188 Local Vendor** (zero CDN, zero `.glb`/`.hdr` download)
- **Custom GLSL Sky Dome**: gradasi atmosfer cerah, piringan matahari, halo scattering, dan awan bergerak
- **Procedural PBR Textures**: aspal tarmac + jalur ban + roughness map, rumput bergaris stadion, beton panel, garis start checkered, dan papan tikungan chevron
- **Sculpted GT Supercars**: bodi aerodinamis, strip livery, kaca kokpit reflektif, sayap GT belakang, knalpot ganda, lampu rem dinamis, velg multi-spoke yang berputar & berbelok
- **VFX & Juice**: bayangan kontak halus, tire skidmarks permanen sementara (pooled `InstancedMesh`), asap drift, percikan api tabrakan guardrail, dynamic FOV widening, dan guncangan kamera
- **Start/Finish Gantry**: lampu LED 5-titik sinkron dengan countdown + tribun penonton + balon udara di atas sky-deck Level 3
- **Procedural Web Audio**: suara mesin RPM 5-gigi, decit ban saat drift, suara angin kecepatan tinggi, beep countdown, checkpoint/lap/finish chime, & benturan
- **Minimap 3 Tingkat**: berwarna sesuai elevasi (L1 hijau, L2 kuning/oranye, L3 merah-coral) + checkpoint aktif
- **Auto Fallback Canvas 2D**: tetap jalan mulus jika WebGL tidak tersedia atau context lost
- **Multi-Input**: Keyboard (`WASD`/Arrow/`SPACE`/`R`/`C`/`M`/`ESC`), Touchscreen, & Gamepad API

## Kontrol
- `W` / `Panah Atas`: Gas
- `S` / `Panah Bawah`: Rem / Mundur
- `A` / `D` atau `Panah Kiri/Kanan`: Belok
- `SPACE`: Handbrake / Drift
- `R`: Reset ke checkpoint terakhir (sesuai ketinggian tingkat)
- `C`: Ganti kamera (`CHASE` / `WIDE` / `HOOD`)
- `M`: Mute / Unmute audio
- `ESC`: Pause
- `ENTER`: Mulai / Ulangi balapan
