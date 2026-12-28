// input.js - Unified Keyboard + Multi-Touch + Gamepad input controller (with NOS boost)

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.touch = { throttle: 0, brake: 0, left: 0, right: 0, analogSteer: 0, handbrake: false, boost: false };
    this._touchSources = new Map(); // prop -> Set<string> so multiple buttons share one input cleanly
    this._prevPadPause = false;
    this._prevPadCam = false;
    this._prevPadReset = false;

    this.onAction = null;
    this._onKeyDown = (e) => this._handleKeyDown(e);
    this._onKeyUp = (e) => this._handleKeyUp(e);
    this._onBlur = () => this.clear();
    this._onVis = () => {
      if (document.hidden) this.clear();
    };

    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('visibilitychange', this._onVis);
  }

  clear() {
    this.keys.clear();
    this._touchSources.clear();
    this.touch.throttle = 0;
    this.touch.brake = 0;
    this.touch.left = 0;
    this.touch.right = 0;
    this.touch.analogSteer = 0;
    this.touch.handbrake = false;
    this.touch.boost = false;
    this._resetStickUI?.();
  }

  _handleKeyDown(e) {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    const repeat = e.repeat;
    this.keys.add(code);

    if (!repeat && this.onAction) {
      if (code === 'Escape') this.onAction('pause');
      else if (code === 'KeyR') this.onAction('reset');
      else if (code === 'Enter') this.onAction('enter');
      else if (code === 'KeyC') this.onAction('camera');
      else if (code === 'KeyM') this.onAction('mute');
    }
  }

  _handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  bindTouchButton(el, prop, isBool = false) {
    if (!el) return;
    if (!this._touchSources.has(prop)) this._touchSources.set(prop, new Set());
    const propSet = this._touchSources.get(prop);
    const activeIds = new Set();
    const srcKey = el.id || `${prop}_${Math.random()}`;
    const update = () => {
      const on = activeIds.size > 0;
      el.classList.toggle('active', on);
      if (on) propSet.add(srcKey);
      else propSet.delete(srcKey);
      const anyOn = propSet.size > 0;
      this.touch[prop] = isBool ? anyOn : (anyOn ? 1 : 0);
    };
    const down = (e) => {
      e.preventDefault();
      activeIds.add(e.pointerId);
      el.setPointerCapture?.(e.pointerId);
      update();
    };
    const up = (e) => {
      activeIds.delete(e.pointerId);
      update();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }

  bindAnalogStick(baseEl, knobEl) {
    if (!baseEl || !knobEl) return;
    let activeId = null;
    const deadzone = 0.08;

    const reset = () => {
      activeId = null;
      this.touch.analogSteer = 0;
      knobEl.style.transform = 'translate(-50%, -50%)';
      baseEl.classList.remove('active');
    };
    this._resetStickUI = reset;

    const updateFromPointer = (e) => {
      const rect = baseEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.32;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        const s = maxR / dist;
        dx *= s;
        dy *= s;
      }
      knobEl.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
      const nx = dx / maxR;
      if (Math.abs(nx) <= deadzone) {
        this.touch.analogSteer = 0;
      } else {
        this.touch.analogSteer = ((Math.abs(nx) - deadzone) / (1 - deadzone)) * Math.sign(nx);
      }
    };

    baseEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (activeId !== null) return;
      activeId = e.pointerId;
      baseEl.setPointerCapture?.(e.pointerId);
      baseEl.classList.add('active');
      updateFromPointer(e);
    });
    baseEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      e.preventDefault();
      updateFromPointer(e);
    });
    const end = (e) => {
      if (e.pointerId !== activeId) return;
      reset();
    };
    baseEl.addEventListener('pointerup', end);
    baseEl.addEventListener('pointercancel', end);
    baseEl.addEventListener('lostpointercapture', end);
  }

  poll() {
    let throttle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    let brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    let steer =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    let handbrake = this.keys.has('Space');
    let boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyN');

    if (this.touch.throttle) throttle = 1;
    if (this.touch.brake) brake = 1;
    const tSteer = this.touch.right - this.touch.left;
    if (Math.abs(this.touch.analogSteer) > 0.01) steer = this.touch.analogSteer;
    else if (tSteer !== 0) steer = tSteer;
    if (this.touch.handbrake) handbrake = true;
    if (this.touch.boost) boost = true;

    const pads = navigator.getGamepads?.();
    if (pads) {
      for (const pad of pads) {
        if (!pad) continue;
        const ax = pad.axes?.[0] ?? 0;
        const dz = 0.16;
        if (Math.abs(ax) > dz) {
          const scaled = ((Math.abs(ax) - dz) / (1 - dz)) * Math.sign(ax);
          if (Math.abs(scaled) > Math.abs(steer)) steer = scaled;
        }
        if (pad.buttons?.[14]?.pressed) steer = -1;
        if (pad.buttons?.[15]?.pressed) steer = 1;
        const r2 = pad.buttons?.[7]?.value ?? 0;
        const aBtn = pad.buttons?.[0]?.pressed ? 1 : 0;
        const l2 = pad.buttons?.[6]?.value ?? 0;
        const bBtn = pad.buttons?.[1]?.pressed ? 1 : 0;
        throttle = Math.max(throttle, r2, aBtn);
        brake = Math.max(brake, l2, bBtn);
        if (pad.buttons?.[2]?.pressed || pad.buttons?.[5]?.pressed) handbrake = true;
        if (pad.buttons?.[4]?.pressed || pad.buttons?.[10]?.pressed) boost = true;

        const pNow = Boolean(pad.buttons?.[9]?.pressed);
        if (pNow && !this._prevPadPause && this.onAction) this.onAction('pause');
        this._prevPadPause = pNow;

        const cNow = Boolean(pad.buttons?.[3]?.pressed);
        if (cNow && !this._prevPadCam && this.onAction) this.onAction('camera');
        this._prevPadCam = cNow;

        const rNow = Boolean(pad.buttons?.[8]?.pressed);
        if (rNow && !this._prevPadReset && this.onAction) this.onAction('reset');
        this._prevPadReset = rNow;
        break;
      }
    }

    return { throttle, brake, steer, handbrake, boost };
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('visibilitychange', this._onVis);
  }
}
