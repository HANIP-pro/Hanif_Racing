// main.js - v2 controller: 3 Maps, 8 Cars (7 AI NPCs), Easy/Medium/Hard, NOS Boost

import * as C from './config.js';
import { TrackData } from './track_data.js';
import { CarPhysics, createAIRacer } from './physics_car.js';
import { SoundEngine } from './audio.js';
import { InputManager } from './input.js';
import { Minimap } from './minimap.js';
import { RacingRenderer2D } from './renderer_2d.js';

class RaceEntry {
  constructor(track, car, name, hexColor, isPlayer, slot) {
    this.track = track;
    this.car = car;
    this.name = name;
    this.hexColor = hexColor;
    this.isPlayer = isPlayer;
    this.slot = slot;
    this.reset();
  }

  reset() {
    const N = this.track.N;
    const [relIdx, lat] = this.slot;
    this.spawnIndex = ((relIdx % N) + N) % N;
    this.car.placeAtIndex(this.spawnIndex, lat);
    this.lapsDone = 0;
    this.lap = 1;
    this.nextCp = 0;
    this.finished = false;
    this.finishTime = null;
    this.raceTime = 0;
    this.lapTime = 0;
    this.bestLap = null;
    this.lapTimes = [];
    this.safeIndex = this.spawnIndex;
    this.safeLat = lat;
    this.prevProgress = this.car.progress;
    this.syncUnwrapped();
  }

  syncUnwrapped() {
    const N = this.track.N;
    let p = this.car.progress;
    if (this.lapsDone === 0 && this.nextCp === 0 && p > 0.75 * N) p -= N;
    this.car.unwrapped = this.lapsDone * N + p;
  }

  teleportToSafe() {
    this.car.placeAtIndex(this.safeIndex, this.safeLat);
    this.prevProgress = this.car.progress;
    this.syncUnwrapped();
  }
}

class RacingGameApp {
  constructor() {
    this.audio = new SoundEngine();
    this.input = new InputManager();

    this.glCanvas = document.getElementById('game-canvas');
    this.fallbackCanvas = document.getElementById('fallback-canvas');

    this.mapId = localStorage.getItem('wrg_map_v4') || C.DEFAULT_MAP_ID;
    if (!C.MAPS[this.mapId]) this.mapId = C.DEFAULT_MAP_ID;

    this.difficulty = localStorage.getItem('wrg_diff') || C.DEFAULT_DIFFICULTY;
    if (!C.DIFFICULTIES[this.difficulty]) this.difficulty = C.DEFAULT_DIFFICULTY;

    this.carClassIdx = Number(localStorage.getItem('wrg_car_idx') || 0);
    if (!C.CAR_CLASSES[this.carClassIdx]) this.carClassIdx = 0;

    this.playerName = (localStorage.getItem('wrg_name') || C.PLAYER_LABEL).trim() || C.PLAYER_LABEL;

    this.quality = window.innerWidth < 720 ? 'low' : 'auto';
    this.use2DFallback = false;
    this.r3d = null;

    this.track = new TrackData(this.mapId);
    this.minimap = new Minimap(document.getElementById('minimap-canvas'), this.track);
    this.r2d = new RacingRenderer2D(this.fallbackCanvas, this.track);

    this.state = 'title';
    this.paused = false;
    this.countdownLeft = C.COUNTDOWN_SECONDS;
    this.lastCount = null;
    this.msgTimer = 0;
    this.timerAcc = 0;
    this.hudCache = {};

    this._buildRaceGrid();
    this._cacheDOM();
    this._bindUI();
    this._syncSelectionButtons();
    this._initRenderer3D();

    this.lastFrameTime = performance.now();
    window.addEventListener('resize', () => this._onResize());
    document.addEventListener('visibilitychange', () => {
      this.lastFrameTime = performance.now();
    });

    this.input.onAction = (act) => this._handleAction(act);
    this._syncScreens();
    this._loop(performance.now());
  }

  _buildRaceGrid() {
    const cls = C.CAR_CLASSES[this.carClassIdx] || C.CAR_CLASSES[0];
    this.player = new CarPhysics(
      this.track,
      cls.color,
      this.playerName,
      cls.stripe,
      true,
      cls.num,
      cls
    );
    this.entries = [
      new RaceEntry(this.track, this.player, this.playerName, cls.hex, true, C.GRID_SLOTS[0]),
    ];

    C.AI_ROSTER.forEach((spec, idx) => {
      const ai = createAIRacer(this.track, spec, this.difficulty);
      const slot = C.GRID_SLOTS[idx + 1] || [-12 - idx * 3, (idx % 2 === 0 ? -5.2 : 5.2)];
      this.entries.push(new RaceEntry(this.track, ai, spec.label, spec.hex, false, slot));
    });

    this.playerEntry = this.entries[0];
    const allCars = this.entries.map((e) => e.car);
    for (let i = 1; i < this.entries.length; i++) {
      this.entries[i].car.setRivals(allCars, this.player);
    }
    this.hudCache = {};
  }

  _cacheDOM() {
    this.dom = {
      titleOverlay: document.getElementById('title-overlay'),
      pauseOverlay: document.getElementById('pause-overlay'),
      finishOverlay: document.getElementById('finish-overlay'),
      hud: document.getElementById('hud'),
      btnPlay: document.getElementById('btn-play'),
      btnResume: document.getElementById('btn-resume'),
      btnRestartPause: document.getElementById('btn-restart-pause'),
      btnMenuPause: document.getElementById('btn-menu-pause'),
      btnRestartFinish: document.getElementById('btn-restart-finish'),
      btnMenuFinish: document.getElementById('btn-menu-finish'),
      btnPauseHud: document.getElementById('btn-pause-hud'),
      btnPauseCorner: document.getElementById('btn-pause-corner'),
      btnResetHud: document.getElementById('btn-reset-hud'),
      btnResetPause: document.getElementById('btn-reset-pause'),
      btnCamHud: document.getElementById('btn-cam-hud'),
      btnCamPause: document.getElementById('btn-cam-pause'),
      btnMuteHud: document.getElementById('btn-mute-hud'),
      btnMutePause: document.getElementById('btn-mute-pause'),
      btnFullscreen: document.getElementById('btn-fullscreen'),
      qualityBtns: [...document.querySelectorAll('[data-quality]')],
      mapBtns: [...document.querySelectorAll('[data-map]')],
      diffBtns: [...document.querySelectorAll('[data-diff]')],
      camSegBtns: [...document.querySelectorAll('[data-cam-idx]')],
      playerNameInput: document.getElementById('player-name-input'),
      plateNum: document.getElementById('plate-num'),
      ledDiff: document.getElementById('led-diff'),
      carPrev: document.getElementById('car-prev'),
      carNext: document.getElementById('car-next'),
      carName: document.getElementById('car-name'),
      carTagline: document.getElementById('car-tagline'),
      carColorDot: document.getElementById('car-color-dot'),
      barSpeed: document.getElementById('bar-speed'),
      barAccel: document.getElementById('bar-accel'),
      barHandling: document.getElementById('bar-handling'),
      barNos: document.getElementById('bar-nos'),
      diffHudBadge: document.getElementById('hud-diff-badge'),
      mapHudName: document.getElementById('hud-map-name'),
      lapVal: document.getElementById('hud-lap'),
      cpVal: document.getElementById('hud-cp'),
      posVal: document.getElementById('hud-pos'),
      timeVal: document.getElementById('hud-time'),
      bestVal: document.getElementById('hud-best'),
      altVal: document.getElementById('hud-alt'),
      tierPills: [...document.querySelectorAll('.tier-pill')],
      standings: document.getElementById('hud-standings'),
      speedVal: document.getElementById('hud-speed'),
      speedArc: document.getElementById('hud-speed-arc'),
      speedBar: document.getElementById('hud-speed-bar'),
      nosFill: document.getElementById('hud-nos-fill'),
      nosVal: document.getElementById('hud-nos-val'),
      nosBadge: document.getElementById('nos-badge'),
      nosSpeedLines: document.getElementById('nos-speed-lines'),
      topNosWrap: document.getElementById('top-nos-wrap'),
      topNosFillL: document.getElementById('top-nos-fill-l'),
      topNosFillR: document.getElementById('top-nos-fill-r'),
      topNosCore: document.getElementById('top-nos-core'),
      driftBadge: document.getElementById('drift-badge'),
      wrongWayBadge: document.getElementById('wrong-way-badge'),
      centerMsg: document.getElementById('center-msg'),
      centerSub: document.getElementById('center-sub'),
      finishSummary: document.getElementById('finish-summary'),
      finishPos: document.getElementById('finish-pos'),
      modeBadge: document.getElementById('render-mode-badge'),
      touchLayer: document.getElementById('touch-controls'),
    };
  }

  _bindUI() {
    this.dom.btnPlay?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRace();
    });
    this.dom.btnResume?.addEventListener('click', () => this.togglePause(false));
    this.dom.btnRestartPause?.addEventListener('click', () => this.startRace());
    this.dom.btnMenuPause?.addEventListener('click', () => this.goToMenu());
    this.dom.btnRestartFinish?.addEventListener('click', () => this.startRace());
    this.dom.btnMenuFinish?.addEventListener('click', () => this.goToMenu());
    this.dom.btnPauseHud?.addEventListener('click', () => this.togglePause());
    this.dom.btnPauseCorner?.addEventListener('click', () => this.togglePause());
    this.dom.btnResetHud?.addEventListener('click', () => this.resetCar());
    this.dom.btnResetPause?.addEventListener('click', () => { this.togglePause(false); this.resetCar(); });
    this.dom.btnCamHud?.addEventListener('click', () => this.cycleCamera());
    this.dom.btnCamPause?.addEventListener('click', () => this.cycleCamera());
    this.dom.btnMuteHud?.addEventListener('click', () => this.toggleMute());
    this.dom.btnMutePause?.addEventListener('click', () => this.toggleMute());
    this.dom.btnFullscreen?.addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    for (const btn of this.dom.qualityBtns) {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality;
        if (q && q !== this.quality) {
          this.quality = q;
          this._syncSelectionButtons();
          this._initRenderer3D();
        }
      });
    }

    for (const btn of this.dom.mapBtns) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.map;
        if (id && id !== this.mapId && C.MAPS[id]) {
          this.mapId = id;
          localStorage.setItem('wrg_map_v4', id);
          this._rebuildMapAndGrid();
        }
      });
    }

    for (const btn of this.dom.diffBtns) {
      btn.addEventListener('click', () => {
        const d = btn.dataset.diff;
        if (d && d !== this.difficulty && C.DIFFICULTIES[d]) {
          this.difficulty = d;
          localStorage.setItem('wrg_diff', d);
          this._buildRaceGrid();
          this._syncSelectionButtons();
        }
      });
    }

    // Player license-plate name input
    if (this.dom.playerNameInput) {
      this.dom.playerNameInput.value = this.playerName === C.PLAYER_LABEL ? '' : this.playerName;
      this.dom.playerNameInput.addEventListener('input', () => {
        const clean = this.dom.playerNameInput.value.trim().toUpperCase().slice(0, 10);
        this.playerName = clean || C.PLAYER_LABEL;
        localStorage.setItem('wrg_name', this.playerName);
        this.playerEntry.name = this.playerName;
        this.player.label = this.playerName;
        this.hudCache.stand = '';
      });
    }

    // Car class carousel (< / >)
    const switchCar = (delta) => {
      const len = C.CAR_CLASSES.length;
      this.carClassIdx = (this.carClassIdx + delta + len) % len;
      localStorage.setItem('wrg_car_idx', String(this.carClassIdx));
      this._buildRaceGrid();
      this._syncSelectionButtons();
      this._initRenderer3D();
    };
    this.dom.carPrev?.addEventListener('click', () => switchCar(-1));
    this.dom.carNext?.addEventListener('click', () => switchCar(1));

    // Camera segmented control on home screen
    for (const btn of this.dom.camSegBtns) {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.camIdx);
        if (this.r3d && Number.isFinite(idx)) {
          this.r3d.camModeIndex = idx;
          this.dom.camSegBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.camIdx) === idx));
          const mode = C.CAMERA_MODES[idx];
          if (mode && this.dom.btnCamHud) this.dom.btnCamHud.textContent = mode.label;
        }
      });
    }

    this.input.bindAnalogStick(
      document.getElementById('analog-base'),
      document.getElementById('analog-knob')
    );
    this.input.bindTouchButton(document.getElementById('tc-gas'), 'throttle');
    this.input.bindTouchButton(document.getElementById('tc-brake'), 'brake');
    this.input.bindTouchButton(document.getElementById('tc-drift'), 'handbrake', true);
    this.input.bindTouchButton(document.getElementById('tc-nos'), 'boost', true);
    this.input.bindTouchButton(document.getElementById('tc-nos-l'), 'boost', true);
  }

  _rebuildMapAndGrid() {
    this.track = new TrackData(this.mapId);
    this.minimap.setTrack(this.track);
    this.r2d = new RacingRenderer2D(this.fallbackCanvas, this.track);
    this._buildRaceGrid();
    this._syncSelectionButtons();
    this._initRenderer3D();
  }

  _renderSegBar(el, val) {
    if (!el) return;
    let html = '';
    for (let i = 1; i <= 10; i++) {
      html += `<span class="seg-pip${i <= val ? ' on' : ''}"></span>`;
    }
    el.innerHTML = html;
  }

  _syncSelectionButtons() {
    this.dom.qualityBtns.forEach((b) => b.classList.toggle('active', b.dataset.quality === this.quality));
    this.dom.mapBtns.forEach((b) => b.classList.toggle('active', b.dataset.map === this.mapId));
    this.dom.diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === this.difficulty));
    if (this.dom.diffHudBadge) this.dom.diffHudBadge.textContent = C.DIFFICULTIES[this.difficulty].label;
    if (this.dom.ledDiff) this.dom.ledDiff.textContent = C.DIFFICULTIES[this.difficulty].label;
    if (this.dom.mapHudName) this.dom.mapHudName.textContent = C.MAPS[this.mapId].shortName;

    const cls = C.CAR_CLASSES[this.carClassIdx] || C.CAR_CLASSES[0];
    if (this.dom.carName) this.dom.carName.textContent = cls.name;
    if (this.dom.carTagline) this.dom.carTagline.textContent = cls.tagline;
    if (this.dom.carColorDot) this.dom.carColorDot.style.background = cls.hex;
    if (this.dom.plateNum) this.dom.plateNum.textContent = cls.num;
    this._renderSegBar(this.dom.barSpeed, cls.stats.speed);
    this._renderSegBar(this.dom.barAccel, cls.stats.accel);
    this._renderSegBar(this.dom.barHandling, cls.stats.handling);
    this._renderSegBar(this.dom.barNos, cls.stats.nos);
  }

  async _initRenderer3D() {
    if (this.r3d) {
      this.r3d.dispose();
      this.r3d = null;
    }
    try {
      const mod = await import('./renderer_3d.js');
      this.r3d = new mod.RacingRenderer3D(this.glCanvas, this.track, this.quality);
      this.use2DFallback = false;
      this.glCanvas.style.display = 'block';
      this.fallbackCanvas.style.display = 'none';
      if (this.dom.modeBadge) this.dom.modeBadge.textContent = `3D WebGL · ${this.quality.toUpperCase()}`;

      this.glCanvas.addEventListener(
        'webglcontextlost',
        (e) => {
          e.preventDefault();
          this._activate2DFallback('WebGL context lost');
        },
        { once: true }
      );
      this.r3d.snapCamera(this.player);
    } catch (err) {
      console.warn('3D WebGL unavailable, using Canvas 2D fallback:', err);
      this._activate2DFallback('Canvas 2D Mode');
    }
  }

  _activate2DFallback(reason = 'Canvas 2D') {
    this.use2DFallback = true;
    this.glCanvas.style.display = 'none';
    this.fallbackCanvas.style.display = 'block';
    this.r2d.resize();
    if (this.dom.modeBadge) this.dom.modeBadge.textContent = reason;
  }

  _resetPositions() {
    for (const e of this.entries) e.reset();
    if (this.r3d) this.r3d.snapCamera(this.player);
  }

  goToMenu() {
    this.state = 'title';
    this.paused = false;
    this._resetPositions();
    this._syncScreens();
  }

  startRace() {
    this.audio.unlock();
    this._resetPositions();
    this.state = 'countdown';
    this.countdownLeft = C.COUNTDOWN_SECONDS;
    this.lastCount = null;
    this.paused = false;
    this.hudCache = {};
    this._showMsg('', '');
    this._syncScreens();
    this._updateStandingsDOM();
  }

  resetCar() {
    if (this.state === 'racing' || this.state === 'countdown') {
      this.playerEntry.teleportToSafe();
      if (this.r3d) this.r3d.snapCamera(this.player);
      this._showMsg('RESET', 'Kembali ke checkpoint terakhir', 0.85);
    }
  }

  togglePause(force) {
    if (this.state !== 'racing' && this.state !== 'countdown') return;
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    this._syncScreens();
  }

  cycleCamera() {
    if (!this.r3d) return;
    const mode = this.r3d.cycleCameraMode();
    if (this.dom.btnCamHud) this.dom.btnCamHud.textContent = mode.label;
    if (this.dom.btnCamPause) this.dom.btnCamPause.textContent = `KAMERA: ${mode.label}`;
    this._showMsg(`KAMERA: ${mode.label}`, '', 0.85);
  }

  toggleMute() {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    const txt = muted ? 'AUDIO OFF' : 'AUDIO ON';
    if (this.dom.btnMuteHud) {
      this.dom.btnMuteHud.textContent = txt;
      this.dom.btnMuteHud.classList.toggle('muted', muted);
    }
    if (this.dom.btnMutePause) {
      this.dom.btnMutePause.textContent = txt;
      this.dom.btnMutePause.classList.toggle('muted', muted);
    }
  }

  _handleAction(act) {
    this.audio.unlock();
    if (act === 'pause') {
      if (this.state === 'racing' || this.state === 'countdown') this.togglePause();
    } else if (act === 'reset') {
      if (!this.paused) this.resetCar();
    } else if (act === 'camera') this.cycleCamera();
    else if (act === 'mute') this.toggleMute();
    else if (act === 'enter') {
      if (this.state === 'title' || this.state === 'finished' || this.paused) this.startRace();
    }
  }

  _syncScreens() {
    this.dom.titleOverlay?.classList.toggle('hidden', this.state !== 'title');
    this.dom.pauseOverlay?.classList.toggle('hidden', !this.paused);
    this.dom.finishOverlay?.classList.toggle('hidden', this.state !== 'finished');
    this.dom.hud?.classList.toggle('hidden', this.state === 'title');
    this.dom.btnPauseCorner?.classList.toggle('hidden', this.state === 'title' || this.state === 'finished');
    this.dom.touchLayer?.classList.toggle('hidden', this.state === 'title' || this.paused || this.state === 'finished');
    if (this.dom.nosSpeedLines) this.dom.nosSpeedLines.style.opacity = '0';
  }

  _showMsg(text, sub = '', seconds = 1.2) {
    if (this.dom.centerMsg) this.dom.centerMsg.textContent = text;
    if (this.dom.centerSub) this.dom.centerSub.textContent = sub;
    this.msgTimer = seconds;
  }

  _signed(progress, idx, N) {
    return (((progress - idx + N / 2) % N) + N) % N - N / 2;
  }

  _advanceEntry(e, racing) {
    const tr = this.track;
    const N = tr.N;
    const K = tr.checkpoints.length;
    const p = e.car.progress;
    const prev = e.prevProgress;

    e.car.unwrapped += (((p - prev + N / 2) % N) + N) % N - N / 2;

    if (racing && !e.finished) {
      const target = e.nextCp < K ? tr.checkpoints[e.nextCp] : 0;
      const oPrev = this._signed(prev, target, N);
      const oNow = this._signed(p, target, N);
      const w = C.CHECKPOINT_WINDOW;
      if (oPrev < 0 && oNow >= 0 && Math.abs(oPrev) < w && Math.abs(oNow) < w) {
        if (e.nextCp < K) {
          e.nextCp++;
          e.safeIndex = target;
          e.safeLat = 0.0;
          if (e.isPlayer) {
            this.audio.playCheckpoint();
            this._showMsg(`CHECKPOINT ${e.nextCp}/${K}`, '', 0.85);
          }
        } else {
          this._completeLap(e);
        }
      }
    }
    e.prevProgress = p;
  }

  _completeLap(e) {
    const t = e.lapTime;
    e.lapTimes.push(t);
    const newBest = e.bestLap === null || t < e.bestLap;
    if (newBest) e.bestLap = t;
    e.lapsDone++;
    e.nextCp = 0;
    e.safeIndex = 0;
    e.safeLat = 0.0;
    e.lapTime = 0.0;

    if (e.lapsDone >= C.TOTAL_LAPS) {
      e.finished = true;
      e.finishTime = e.raceTime;
      if (e.isPlayer) {
        this.state = 'finished';
        const pos = this._ranking().indexOf(e) + 1;
        this.audio.playFinish(pos);
        this._populateFinish(e, pos);
        this._syncScreens();
      }
    } else {
      e.lap = e.lapsDone + 1;
      if (e.isPlayer) {
        this.audio.playLap(newBest);
        this._showMsg(`LAP ${e.lapsDone}  ${C.fmtTime(t)}`, newBest ? 'BEST LAP BARU!' : '', 2.4);
      }
    }
  }

  _populateFinish(e, pos) {
    if (this.dom.finishPos) this.dom.finishPos.textContent = `POSISI ${pos} / ${this.entries.length}`;
    if (this.dom.finishSummary) {
      const rows = e.lapTimes.map((t, i) => `<div class="fin-row"><span>Lap ${i + 1}</span><span>${C.fmtTime(t)}</span></div>`).join('');
      const total = e.lapTimes.reduce((a, b) => a + b, 0);
      this.dom.finishSummary.innerHTML =
        rows +
        `<div class="fin-row fin-best"><span>Map / Level</span><span>${C.MAPS[this.mapId].shortName} · ${C.DIFFICULTIES[this.difficulty].label}</span></div>` +
        `<div class="fin-row fin-best"><span>Best Lap</span><span>${C.fmtTime(e.bestLap)}</span></div>` +
        `<div class="fin-row fin-total"><span>Total Waktu</span><span>${C.fmtTime(total)}</span></div>`;
    }
  }

  _ranking() {
    const N = this.track.N;
    const K = this.track.checkpoints.length;
    return [...this.entries].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.lapsDone !== b.lapsDone) return b.lapsDone - a.lapsDone;
      if (a.nextCp !== b.nextCp) return b.nextCp - a.nextCp;
      const ta = a.nextCp < K ? this.track.checkpoints[a.nextCp] : 0;
      const tb = b.nextCp < K ? this.track.checkpoints[b.nextCp] : 0;
      const da = ((ta - a.car.progress) % N + N) % N;
      const db = ((tb - b.car.progress) % N + N) % N;
      return da - db;
    });
  }

  _resolveCollisions() {
    const R = C.CAR_COLLISION_DIST;
    const cars = this.entries.map((e) => e.car);
    for (let a = 0; a < cars.length; a++) {
      for (let b = a + 1; b < cars.length; b++) {
        const A = cars[a], B = cars[b];
        if (Math.abs(A.py - B.py) > 4.2) continue;
        const dx = B.px - A.px, dz = B.pz - A.pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= R * R || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, nz = dz / d;
        const push = (R - d) * 0.5;
        A.px -= nx * push; A.pz -= nz * push;
        B.px += nx * push; B.pz += nz * push;
        const rel = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
        if (rel < 0) {
          const j = -(1.0 + 0.25) * rel * 0.5;
          A.vx -= j * nx; A.vz -= j * nz;
          B.vx += j * nx; B.vz += j * nz;
          if (A.isPlayer || B.isPlayer) this.audio.playImpact(Math.abs(rel));
        }
      }
    }
  }

  _updateStandingsDOM() {
    const ranked = this._ranking();
    const key = ranked.map((e) => e.name).join('|');
    if (this.hudCache.stand !== key && this.dom.standings) {
      this.hudCache.stand = key;
      // Show top 5 + player if player is lower (keeps HUD compact with 8 cars!)
      const pIdx = ranked.findIndex((e) => e.isPlayer);
      const visible = ranked.slice(0, 5);
      if (pIdx >= 5) visible[4] = ranked[pIdx];
      this.dom.standings.innerHTML = visible
        .map((e) => {
          const rank = ranked.indexOf(e) + 1;
          return `
          <div class="stand-row ${e.isPlayer ? 'is-player' : ''}">
            <span class="stand-pos">${rank}</span>
            <span class="stand-swatch" style="background:${e.hexColor}"></span>
            <span class="stand-name">${e.name}</span>
          </div>`;
        })
        .join('');
    }
    return ranked;
  }

  _updateHUD(dt, ranked) {
    const pe = this.playerEntry;
    const p = this.player;
    const kmh = Math.round(p.kmh);
    const ratio = Math.min(1, p.speed / (C.CAR_MAX_SPEED * C.NOS_TOP_SPEED_MULT));
    const pos = ranked.indexOf(pe) + 1;
    const level = C.levelForHeight(p.py);

    if (this.hudCache.speed !== kmh && this.dom.speedVal) {
      this.hudCache.speed = kmh;
      this.dom.speedVal.textContent = String(kmh);
    }

    if (this.dom.speedArc) {
      const arcLen = 220;
      this.dom.speedArc.style.strokeDashoffset = String(arcLen * (1 - ratio));
      this.dom.speedArc.style.stroke = p.nosActive ? '#06b6d4' : ratio < 0.55 ? '#22c55e' : ratio < 0.8 ? '#f59e0b' : '#ef4444';
    }
    if (this.dom.speedBar) {
      this.dom.speedBar.style.width = `${Math.round(ratio * 100)}%`;
      this.dom.speedBar.style.background = p.nosActive ? '#06b6d4' : ratio < 0.55 ? '#22c55e' : ratio < 0.8 ? '#f59e0b' : '#ef4444';
    }

    // NOS gauge + Asphalt top split bar + radial speed lines
    const nosPct = Math.round(p.nos);
    if (this.dom.nosFill) this.dom.nosFill.style.width = `${nosPct}%`;
    if (this.dom.nosVal) this.dom.nosVal.textContent = `${nosPct}%`;
    if (this.dom.topNosFillL) this.dom.topNosFillL.style.width = `${nosPct}%`;
    if (this.dom.topNosFillR) this.dom.topNosFillR.style.width = `${nosPct}%`;
    if (this.dom.topNosWrap) {
      this.dom.topNosWrap.classList.toggle('boosting', p.nosActive && this.state === 'racing');
      this.dom.topNosWrap.classList.toggle('full', nosPct >= 99 && !p.nosActive);
    }
    if (this.dom.topNosCore) {
      this.dom.topNosCore.textContent = p.nosActive ? 'BOOST' : nosPct >= 99 ? 'MAX' : 'NOS';
    }
    if (this.dom.nosBadge) this.dom.nosBadge.classList.toggle('show', p.nosActive && this.state === 'racing');
    if (this.dom.nosSpeedLines) {
      this.dom.nosSpeedLines.style.opacity = this.state === 'racing' && !this.paused ? String((p.nosVisual * 0.85).toFixed(2)) : '0';
    }

    const lapStr = `${Math.min(pe.lap, C.TOTAL_LAPS)} / ${C.TOTAL_LAPS}`;
    if (this.hudCache.lap !== lapStr && this.dom.lapVal) { this.hudCache.lap = lapStr; this.dom.lapVal.textContent = lapStr; }
    const cpStr = `${pe.nextCp} / ${this.track.checkpoints.length}`;
    if (this.hudCache.cp !== cpStr && this.dom.cpVal) { this.hudCache.cp = cpStr; this.dom.cpVal.textContent = cpStr; }
    const posStr = `${pos}/${this.entries.length}`;
    if (this.hudCache.pos !== posStr && this.dom.posVal) { this.hudCache.pos = posStr; this.dom.posVal.textContent = posStr; }

    if (this.hudCache.level !== level) {
      this.hudCache.level = level;
      this.dom.tierPills.forEach((pill) => pill.classList.toggle('active', Number(pill.dataset.tier) === level));
    }
    const altStr = `${Math.round(p.py)} m`;
    if (this.hudCache.alt !== altStr && this.dom.altVal) { this.hudCache.alt = altStr; this.dom.altVal.textContent = altStr; }
    const bestStr = C.fmtTime(pe.bestLap);
    if (this.hudCache.best !== bestStr && this.dom.bestVal) { this.hudCache.best = bestStr; this.dom.bestVal.textContent = bestStr; }

    this.timerAcc += dt;
    if (this.state === 'finished' || this.timerAcc >= 0.04) {
      this.timerAcc = 0;
      if (this.dom.timeVal) this.dom.timeVal.textContent = C.fmtTime(pe.lapTime);
    }

    if (this.dom.driftBadge) this.dom.driftBadge.classList.toggle('show', p.driftIntensity > 0.35 && this.state === 'racing');
    if (this.dom.wrongWayBadge) this.dom.wrongWayBadge.classList.toggle('show', p.isWrongWay && this.state === 'racing');

    if (this.msgTimer > 0) {
      this.msgTimer -= dt;
      if (this.msgTimer <= 0) {
        if (this.dom.centerMsg) this.dom.centerMsg.textContent = '';
        if (this.dom.centerSub) this.dom.centerSub.textContent = '';
      }
    }
  }

  _onResize() {
    if (this.r3d) this.r3d.resize();
    this.r2d.resize();
  }

  _loop(now) {
    this.rafId = requestAnimationFrame((t) => this._loop(t));
    if (document.hidden) { this.lastFrameTime = now; return; }

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    const inp = this.input.poll();

    if (!this.paused) {
      if (this.state === 'countdown') {
        this.countdownLeft -= dt;
        const n = Math.ceil(this.countdownLeft);
        if (this.countdownLeft <= 0) {
          this.state = 'racing';
          this.audio.playCountdown(0);
          this._showMsg('GO!', '', 0.95);
        } else if (n !== this.lastCount) {
          this.lastCount = n;
          this.audio.playCountdown(n);
          this._showMsg(String(n), 'BERSIAP...', 1.05);
        }
      }

      const racing = this.state === 'racing';
      if (racing) {
        for (const e of this.entries) {
          if (!e.finished) { e.raceTime += dt; e.lapTime += dt; }
        }
      }

      if (this.state !== 'title') {
        const pe = this.playerEntry;
        this.player.updatePhysics(dt, inp.throttle, inp.brake, inp.steer, inp.handbrake, racing && !pe.finished, inp.boost);
        if (this.player.lastHit > 6.0) this.audio.playImpact(this.player.lastHit);
        for (const e of this.entries.slice(1)) e.car.updateAI(dt, racing && !e.finished);
        this._resolveCollisions();
        for (const e of this.entries) this._advanceEntry(e, racing);
      }

      const ranked = this._updateStandingsDOM();
      if (this.state !== 'title') {
        this._updateHUD(dt, ranked);
        this.minimap.draw(this.entries.map((e) => e.car), this.playerEntry.nextCp, racing);
      }

      this.audio.updateContinuous(
        Math.min(1, this.player.speed / C.CAR_MAX_SPEED),
        inp.throttle,
        this.player.driftIntensity,
        this.player.nosVisual,
        racing && !this.paused && !this.playerEntry.finished
      );
    } else {
      this.audio.updateContinuous(0, 0, 0, 0, false);
    }

    const cars = this.entries.map((e) => e.car);
    const isTitle = this.state === 'title';

    if (this.use2DFallback || !this.r3d) {
      this.r2d.render(cars, this.player, this.playerEntry.nextCp, isTitle);
    } else {
      this.r3d.updateCars(cars, this.paused ? 0 : dt);
      this.r3d.updateGantryLights(this.state, this.countdownLeft);
      this.r3d.updateCheckpointGate(this.playerEntry.nextCp, this.state === 'racing');
      this.r3d.updateCamera(this.player, this.paused ? 0 : dt, isTitle);
      this.r3d.render(this.paused ? 0 : dt);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__racingApp = new RacingGameApp();
});
