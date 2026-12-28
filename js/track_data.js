// track_data.js - Multi-map 3D centerline spline math & query API
// Supports Sky Circuit (3-tier), Coastal GP (sunset), and Canyon Touge (dusk)

import * as C from './config.js';

function cr2(p0, p1, p2, p3, u, alpha = 0.5) {
  function tj(ti, a, b) {
    return ti + Math.pow(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), 1e-4), alpha);
  }
  const t0 = 0.0;
  const t1 = tj(t0, p0, p1);
  const t2 = tj(t1, p1, p2);
  const t3 = tj(t2, p2, p3);
  const t = t1 + (t2 - t1) * u;

  function mix(a, b, ta, tb) {
    const k = (t - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }

  const a1 = mix(p0, p1, t0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, t0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
}

function hermiteSlopes(vals) {
  const K = vals.length;
  const d = [];
  for (let k = 0; k < K; k++) d.push(vals[(k + 1) % K] - vals[k]);
  const m = [];
  for (let k = 0; k < K; k++) {
    const d0 = d[(k - 1 + K) % K];
    const d1 = d[k];
    m.push(d0 * d1 <= 0 ? 0.0 : (2.0 * d0 * d1) / (d0 + d1));
  }
  return m;
}

function hermite(y0, y1, m0, m1, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * y0 +
    (u3 - 2 * u2 + u) * m0 +
    (-2 * u3 + 3 * u2) * y1 +
    (u3 - u2) * m1
  );
}

export class TrackData {
  constructor(mapId = C.DEFAULT_MAP_ID) {
    this.mapDef = C.MAPS[mapId] || C.MAPS[C.DEFAULT_MAP_ID];
    this.mapId = this.mapDef.id;
    this._buildCenterline();
    this._buildCheckpoints();
    this._computeBounds();
  }

  _buildCenterline() {
    const pts = this.mapDef.controlPoints;
    const K = pts.length;
    const yc = pts.map((p) => p[2]);
    const mc = hermiteSlopes(yc);

    const dense = [];
    for (let k = 0; k < K; k++) {
      const a = pts[(k - 1 + K) % K];
      const b = pts[k];
      const c = pts[(k + 1) % K];
      const d = pts[(k + 2) % K];
      for (let s = 0; s < C.SPLINE_SUBDIV; s++) {
        const u = s / C.SPLINE_SUBDIV;
        const [x, z] = cr2([a[0], a[1]], [b[0], b[1]], [c[0], c[1]], [d[0], d[1]], u);
        const y = hermite(yc[k], yc[(k + 1) % K], mc[k], mc[(k + 1) % K], u);
        dense.push([x, z, y]);
      }
    }

    const m = dense.length;
    const cum = [0.0];
    for (let i = 0; i < m; i++) {
      const a = dense[i];
      const b = dense[(i + 1) % m];
      cum.push(cum[cum.length - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const total = cum[cum.length - 1];

    const N = Math.max(16, Math.round(total / C.SAMPLE_SPACING));
    const step = total / N;
    const points = [];
    const ys = [];
    let j = 0;
    for (let k = 0; k < N; k++) {
      const dist = k * step;
      while (j + 1 < m && cum[j + 1] < dist) j++;
      const a = dense[j];
      const b = dense[(j + 1) % m];
      const seg = cum[j + 1] - cum[j];
      const t = seg > 0 ? (dist - cum[j]) / seg : 0.0;
      points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      ys.push(a[2] + (b[2] - a[2]) * t);
    }

    this.N = N;
    this.length = total;
    this.spacing = total / N;
    this.points = points;
    this.ys = ys;

    this.tangents = [];
    this.normals = [];
    this.headings = [];
    for (let i = 0; i < N; i++) {
      const a = points[(i - 1 + N) % N];
      const b = points[(i + 1) % N];
      let tx = b[0] - a[0];
      let tz = b[1] - a[1];
      const L = Math.hypot(tx, tz) || 1;
      tx /= L;
      tz /= L;
      this.tangents.push([tx, tz]);
      this.normals.push([tz, -tx]);
      this.headings.push((Math.atan2(tx, tz) * 180) / Math.PI);
    }

    this.slopes = [];
    this._segs = [];
    for (let i = 0; i < N; i++) {
      const [ax, az] = points[i];
      const [bx, bz] = points[(i + 1) % N];
      const dx = bx - ax;
      const dz = bz - az;
      const L = Math.hypot(dx, dz) || 1;
      this.slopes.push((ys[(i + 1) % N] - ys[i]) / L);
      this._segs.push([ax, az, dx, dz, L * L, dz / L, -dx / L]);
    }

    this.curvature = [];
    for (let i = 0; i < N; i++) {
      const dh = C.norm180(this.headings[(i + 1) % N] - this.headings[(i - 1 + N) % N]) / 2.0;
      this.curvature.push(((dh * Math.PI) / 180) / this.spacing);
    }

    this.levels = ys.map((y) => C.levelForHeight(y));
  }

  _buildCheckpoints() {
    const K = C.NUM_CHECKPOINTS;
    const N = this.N;
    this.checkpoints = [];
    for (let j = 0; j < K; j++) {
      this.checkpoints.push(Math.round((N * (j + 1)) / (K + 1)) % N);
    }
    this.checkpointPoses = this.checkpoints.map((i) => this.poseAt(i));
    this.startIndex = ((-C.START_OFFSET_SAMPLES) % N + N) % N;
  }

  _computeBounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of this.points) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    this.bounds = { minX, maxX, minZ, maxZ };
    this.maxSlopeDeg =
      (Math.atan(Math.max(...this.slopes.map((s) => Math.abs(s)))) * 180) / Math.PI;
  }

  wrapIdx(idx) {
    const N = this.N;
    return ((Math.floor(idx) % N) + N) % N;
  }

  edge(idx, off) {
    const i = this.wrapIdx(idx);
    const [x, z] = this.points[i];
    const [nx, nz] = this.normals[i];
    return [x + nx * off, z + nz * off];
  }

  waypoint(idx, lateral = 0.0) {
    const i = this.wrapIdx(idx);
    const [x, z] = this.points[i];
    const [nx, nz] = this.normals[i];
    return [x + nx * lateral, this.ys[i] + C.ROAD_LIFT, z + nz * lateral];
  }

  poseAt(idx, lateral = 0.0) {
    const [x, y, z] = this.waypoint(idx, lateral);
    return { x, y, z, heading: this.headings[this.wrapIdx(idx)] };
  }

  surface(progress) {
    const N = this.N;
    const p = ((progress % N) + N) % N;
    const i = Math.floor(p);
    const t = p - i;
    const j = (i + 1) % N;
    const y = this.ys[i] + (this.ys[j] - this.ys[i]) * t + C.ROAD_LIFT;
    return { y, slope: this.slopes[i] };
  }

  deckBottom(i) {
    const base = this.mapDef.hasWater ? this.mapDef.waterLevel - 0.5 : 0.0;
    return Math.max(base, this.ys[this.wrapIdx(i)] + C.ROAD_LIFT - C.DECK_THICK);
  }

  query(x, z, hint = null) {
    const N = this.N;
    let bestD2 = Infinity;
    let best = null;
    const segs = this._segs;

    if (hint === null || hint === undefined) {
      for (let i = 0; i < N; i++) {
        const s = segs[i];
        let t = ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / s[4];
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const cx = s[0] + s[2] * t;
        const cz = s[1] + s[3] * t;
        const ex = x - cx;
        const ez = z - cz;
        const d2 = ex * ex + ez * ez;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = [i, t, cx, cz, s[5], s[6], ex, ez];
        }
      }
    } else {
      const h = this.wrapIdx(hint);
      for (let k = -12; k <= 12; k++) {
        const i = (h + k + N) % N;
        const s = segs[i];
        let t = ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / s[4];
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const cx = s[0] + s[2] * t;
        const cz = s[1] + s[3] * t;
        const ex = x - cx;
        const ez = z - cz;
        const d2 = ex * ex + ez * ez;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = [i, t, cx, cz, s[5], s[6], ex, ez];
        }
      }
    }

    const [i, t, cx, cz, rx, rz, ex, ez] = best;
    return {
      progress: i + t,
      lateral: ex * rx + ez * rz,
      cx,
      cz,
      dist: Math.sqrt(bestD2),
    };
  }

  minDistToTrack(x, z) {
    let best = Infinity;
    for (let i = 0; i < this.N; i++) {
      const [px, pz] = this.points[i];
      const d = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  blockedBelow(i, x, z, y) {
    const N = this.N;
    const clear2 = C.PILLAR_CLEAR * C.PILLAR_CLEAR;
    for (let j = 0; j < N; j++) {
      const gap = Math.min((j - i + N) % N, (i - j + N) % N);
      if (gap < 25) continue;
      const [px, pz] = this.points[j];
      if ((px - x) * (px - x) + (pz - z) * (pz - z) < clear2 && this.ys[j] < y - 6.0) {
        return true;
      }
    }
    return false;
  }

  getCurvatureAt(idx) {
    return this.curvature[this.wrapIdx(idx)];
  }
}
