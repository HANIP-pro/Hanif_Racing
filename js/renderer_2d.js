// renderer_2d.js - PRISM Low-End / WebGL-Fallback Canvas 2D renderer
// Shares the exact same TrackData & CarPhysics state; zero CDN/WebGL dependency.

import * as C from './config.js';

export class RacingRenderer2D {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.scale = 1.6;
    this.camX = 0;
    this.camZ = 0;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = window.innerWidth;
    this.h = Math.max(1, window.innerHeight);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _drawTierSegments(ctx, tierId, toScreen, strokeStyle, lineWidth, offsetX = 0, offsetY = 0, dashStep = 0, cap = 'round') {
    const tr = this.track;
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = cap;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let penDown = false;
    for (let i = 0; i < tr.N; i++) {
      if (tr.levels[i] !== tierId) {
        penDown = false;
        continue;
      }
      if (dashStep > 0 && i % dashStep !== 0) {
        penDown = false;
        continue;
      }
      const j = (i + 1) % tr.N;
      const [ax, az] = toScreen(tr.points[i][0], tr.points[i][1]);
      const [bx, bz] = toScreen(tr.points[j][0], tr.points[j][1]);
      if (!penDown) {
        ctx.moveTo(ax + offsetX, az + offsetY);
        penDown = true;
      }
      ctx.lineTo(bx + offsetX, bz + offsetY);
    }
    ctx.stroke();
  }

  render(cars, focusCar, nextCpIdx, isTitleOrbit = false) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const tr = this.track;

    if (isTitleOrbit) {
      this.camX = 20;
      this.camZ = -10;
      this.scale = Math.min(w, h) / 960;
    } else if (focusCar) {
      this.camX += (focusCar.px - this.camX) * 0.14;
      this.camZ += (focusCar.pz - this.camZ) * 0.14;
      this.scale = Math.min(w, h) / 260;
    }

    // Lush daylight grass background with stadium mowing stripes
    ctx.fillStyle = '#56a64e';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    const stripeW = Math.max(12, 42 * this.scale);
    const startX = -((this.camX * this.scale) % (stripeW * 2));
    for (let x = startX - stripeW * 2; x < w + stripeW; x += stripeW * 2) {
      ctx.fillRect(x, 0, stripeW, h);
    }

    const toScreen = (wx, wz) => [
      w / 2 + (wx - this.camX) * this.scale,
      h / 2 - (wz - this.camZ) * this.scale,
    ];

    // Layered smooth rendering per elevation tier (no crescent overlap artifacts!)
    const roadW = C.TRACK_WIDTH * this.scale;
    const railW = (C.WALL_OFFSET * 2 + 1.8) * this.scale;
    const kerbW = (C.HALF_TRACK * 2 + C.KERB_WIDTH * 1.4) * this.scale;

    for (const tier of [1, 2, 3]) {
      // Soft drop shadow for elevated bridges (Tier 2 & Tier 3)
      if (tier > 1) {
        this._drawTierSegments(
          ctx, tier, toScreen,
          'rgba(12, 22, 16, 0.28)', railW + 4,
          tier === 3 ? 12 : 7, tier === 3 ? 14 : 9
        );
      }
      // Outer guardrail border color-coded subtly by tier
      const railCol = tier === 3 ? '#e84855' : tier === 2 ? '#f09c1e' : '#e2e8f0';
      this._drawTierSegments(ctx, tier, toScreen, railCol, railW);
      // Red/white shoulder kerb band
      this._drawTierSegments(ctx, tier, toScreen, '#c83434', kerbW, 0, 0, 0, 'round');
      this._drawTierSegments(ctx, tier, toScreen, '#f5f7fa', kerbW, 0, 0, 2, 'butt');
      // Smooth continuous asphalt ribbon
      const asphaltCol = tier === 3 ? '#404552' : tier === 2 ? '#3b404c' : '#353942';
      this._drawTierSegments(ctx, tier, toScreen, asphaltCol, roadW);
      // Crisp dashed white center line
      this._drawTierSegments(
        ctx, tier, toScreen,
        'rgba(255,255,255,0.72)', Math.max(1.5, 0.65 * this.scale),
        0, 0, 2, 'butt'
      );
    }

    // Start/finish checkered bar
    const [slx, slz] = tr.edge(0, -C.HALF_TRACK);
    const [srx, srz] = tr.edge(0, C.HALF_TRACK);
    const [saX, saY] = toScreen(slx, slz);
    const [sbX, sbY] = toScreen(srx, srz);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(3, 3.2 * this.scale);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(saX, saY);
    ctx.lineTo(sbX, sbY);
    ctx.stroke();

    ctx.setLineDash([Math.max(4, 3 * this.scale), Math.max(4, 3 * this.scale)]);
    ctx.strokeStyle = '#181c24';
    ctx.beginPath();
    ctx.moveTo(saX, saY);
    ctx.lineTo(sbX, sbY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Next active checkpoint line
    if (nextCpIdx < tr.checkpoints.length) {
      const ci = tr.checkpoints[nextCpIdx];
      const [clx, clz] = tr.edge(ci, -C.HALF_TRACK);
      const [crx, crz] = tr.edge(ci, C.HALF_TRACK);
      const [caX, caY] = toScreen(clx, clz);
      const [cbX, cbY] = toScreen(crx, crz);
      ctx.strokeStyle = '#19d3ff';
      ctx.lineWidth = Math.max(3, 2.4 * this.scale);
      ctx.beginPath();
      ctx.moveTo(caX, caY);
      ctx.lineTo(cbX, cbY);
      ctx.stroke();
    }

    // Cars sorted by elevation
    const sortedCars = [...cars].sort((a, b) => a.py - b.py);
    for (const car of sortedCars) {
      const [cx, cy] = toScreen(car.px, car.pz);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((car.heading * Math.PI) / 180);
      const cw = Math.max(8, 2.4 * this.scale);
      const ch = Math.max(15, 4.8 * this.scale);
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.roundRect(-cw / 2 + 2, -ch / 2 + 2, cw, ch, cw * 0.25);
      ctx.fill();

      ctx.fillStyle = '#' + car.color.toString(16).padStart(6, '0');
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-cw / 2, -ch / 2, cw, ch, cw * 0.25);
      ctx.fill();
      ctx.stroke();

      // Windshield & racing stripe
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-cw * 0.34, -ch * 0.16, cw * 0.68, ch * 0.36);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-cw * 0.1, -ch * 0.45, cw * 0.2, ch * 0.22);
      ctx.restore();
    }
  }
}
