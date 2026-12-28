// minimap.js - Elevation-aware 3-tier circuit minimap (Canvas 2D)

import * as C from './config.js';

export class Minimap {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.track = track;
    this.size = 156;
    if (canvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = this.size * dpr;
      canvas.height = this.size * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this._setupBounds();
  }

  _setupBounds() {
    const b = this.track.bounds;
    const pad = 42;
    const spanX = b.maxX - b.minX + pad * 2;
    const spanZ = b.maxZ - b.minZ + pad * 2;
    const span = Math.max(spanX, spanZ);
    this.scale = (this.size - 16) / span;
    this.cx = (b.minX + b.maxX) / 2;
    this.cz = (b.minZ + b.maxZ) / 2;
  }

  _map(wx, wz) {
    return [
      this.size / 2 + (wx - this.cx) * this.scale,
      this.size / 2 - (wz - this.cz) * this.scale,
    ];
  }

  draw(cars, nextCpIdx, racing) {
    const ctx = this.ctx;
    if (!ctx) return;
    const tr = this.track;

    ctx.clearRect(0, 0, this.size, this.size);

    // Draw ordered by altitude so overpasses clearly overlap ground roads
    const segOrder = Array.from({ length: tr.N }, (_, i) => i).sort((a, b) => tr.ys[a] - tr.ys[b]);

    ctx.lineCap = 'round';
    for (const i of segOrder) {
      const j = (i + 1) % tr.N;
      const [ax, ay] = this._map(tr.points[i][0], tr.points[i][1]);
      const [bx, by] = this._map(tr.points[j][0], tr.points[j][1]);
      const tier = tr.levels[i];

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.strokeStyle = C.TIER_COLORS[tier];
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Start / Finish bar
    const [sx, sy] = this._map(tr.points[0][0], tr.points[0][1]);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Next active checkpoint pulsing cyan dot
    if (racing && nextCpIdx < tr.checkpoints.length) {
      const ci = tr.checkpoints[nextCpIdx];
      const [px, py] = this._map(tr.points[ci][0], tr.points[ci][1]);
      ctx.fillStyle = '#19d3ff';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Racers (draw AI first, player on top)
    const ordered = [...cars].sort((a, b) => (a.isPlayer ? 1 : b.isPlayer ? -1 : 0));
    for (const car of ordered) {
      const [mx, my] = this._map(car.px, car.pz);
      ctx.fillStyle = '#' + car.color.toString(16).padStart(6, '0');
      ctx.strokeStyle = car.isPlayer ? '#111827' : '#ffffff';
      ctx.lineWidth = car.isPlayer ? 2.0 : 1.3;
      ctx.beginPath();
      ctx.arc(mx, my, car.isPlayer ? 5.2 : 3.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
