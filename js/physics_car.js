// physics_car.js - v2: Car physics + NOS Boost + 7 AI NPCs + Easy/Medium/Hard difficulty

import * as C from './config.js';

export class CarPhysics {
  constructor(track, color, label, stripeColor = 0xffffff, isPlayer = false, carNum = '56', mods = null) {
    this.track = track;
    this.color = color;
    this.stripeColor = stripeColor;
    this.label = label;
    this.isPlayer = isPlayer;
    this.carNum = carNum;
    this.maxSpeedMult = mods?.maxSpeedMult ?? 1.0;
    this.accelMult = mods?.accelMult ?? 1.0;
    this.gripMult = mods?.gripMult ?? 1.0;
    this.nosMult = mods?.nosMult ?? 1.0;

    this.px = 0;
    this.py = 0;
    this.pz = 0;
    this.heading = 0;
    this.vx = 0;
    this.vz = 0;
    this.vf = 0;
    this.vl = 0;
    this.steer = 0;
    this.progress = 0;
    this.lateral = 0;
    this.slope = 0;
    this.unwrapped = 0;
    this.hint = 0;
    this.lastHit = 0;
    this.pitchDeg = 0;
    this.rollDeg = 0;
    this.wheelSpin = 0;
    this.leanDeg = 0;
    this.yawRate = 0;

    // Telemetry & NOS Boost
    this.throttleCmd = 0;
    this.brakeCmd = 0;
    this.handbrakeCmd = false;
    this.driftIntensity = 0;
    this.isBraking = false;
    this.isWrongWay = false;
    this.wrongWayTimer = 0;
    this.onKerb = false;

    this.nos = C.NOS_MAX;
    this.nosActive = false;
    this.nosVisual = 0; // smooth 0..1 for flames / FOV / speedlines

    this.placeAtIndex(track.startIndex, 0);
  }

  placeAtIndex(idx, lateral = 0.0) {
    const pose = this.track.poseAt(idx, lateral);
    this.px = pose.x;
    this.pz = pose.z;
    this.heading = pose.heading;
    this.vx = 0;
    this.vz = 0;
    this.vf = 0;
    this.vl = 0;
    this.steer = 0;
    this.leanDeg = 0;
    this.yawRate = 0;
    this.driftIntensity = 0;
    this.isBraking = false;
    this.isWrongWay = false;
    this.wrongWayTimer = 0;
    this.lastHit = 0;
    this.nos = C.NOS_MAX;
    this.nosActive = false;
    this.nosVisual = 0;

    this.hint = this.track.wrapIdx(idx);
    const q = this.track.query(this.px, this.pz, this.hint);
    this.progress = q.progress;
    this.lateral = q.lateral;
    this.hint = this.track.wrapIdx(this.progress);
    this._sampleSurface(0, true);
  }

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }

  get kmh() {
    return this.speed * 3.6;
  }

  updatePhysics(dt, throttle, brake, steerIn, handbrake, controllable = true, boost = false) {
    const track = this.track;
    const ctrl = controllable;

    this.throttleCmd = ctrl ? throttle : 0;
    this.brakeCmd = ctrl ? brake : 0;
    this.handbrakeCmd = ctrl && handbrake;

    // NOS boost state machine
    if (ctrl && boost && throttle > 0) {
      if (this.nosActive && this.nos > 0.2) {
        this.nosActive = true;
      } else if (!this.nosActive && this.nos >= C.NOS_MIN_START) {
        this.nosActive = true;
      } else {
        this.nosActive = false;
      }
    } else {
      this.nosActive = false;
    }

    if (this.nosActive) {
      this.nos = Math.max(0, this.nos - C.NOS_DRAIN_RATE * dt);
      if (this.nos <= 0.1) this.nosActive = false;
    } else if (ctrl && this.vf > 6.0) {
      const recharge = C.NOS_PASSIVE_RECHARGE + this.driftIntensity * C.NOS_DRIFT_RECHARGE;
      this.nos = Math.min(C.NOS_MAX, this.nos + recharge * dt);
    }

    const nosTarget = this.nosActive ? 1.0 : 0.0;
    this.nosVisual += (nosTarget - this.nosVisual) * Math.min(1, 14 * dt);

    // Steering
    const target = ctrl ? steerIn : 0.0;
    const rate = target !== 0 ? C.CAR_STEER_RESPONSE : C.CAR_STEER_RETURN;
    this.steer = C.moveToward(this.steer, target, rate * dt);

    let h = (this.heading * Math.PI) / 180;
    let fx = Math.sin(h);
    let fz = Math.cos(h);
    let vf = this.vx * fx + this.vz * fz;

    const spd = Math.abs(vf);
    const speedFactor = Math.min(1.0, spd / C.CAR_STEER_SPEED_REF);
    const hs = 1.0 - C.CAR_STEER_HS_REDUCTION * Math.min(1.0, spd / C.CAR_MAX_SPEED);
    const direction = vf >= 0 ? 1.0 : -1.0;
    let yawRate = this.steer * C.CAR_STEER_RATE * speedFactor * hs * direction;
    if (handbrake && ctrl) yawRate *= C.CAR_HANDBRAKE_YAW_BOOST;
    this.yawRate = yawRate;
    this.heading = (((this.heading + yawRate * dt) % 360.0) + 360.0) % 360.0;

    h = (this.heading * Math.PI) / 180;
    fx = Math.sin(h);
    fz = Math.cos(h);
    const rx = Math.cos(h);
    const rz = -Math.sin(h);
    vf = this.vx * fx + this.vz * fz;
    let vl = this.vx * rx + this.vz * rz;

    // Slope gravity along forward axis
    const [tx, tz] = track.tangents[this.hint];
    const sf = this.slope * (tx * fx + tz * fz);
    vf -= ((C.CAR_GRAVITY * sf) / Math.sqrt(1.0 + sf * sf)) * dt;

    // Longitudinal acceleration / braking / NOS
    const baseMax = C.CAR_MAX_SPEED * this.maxSpeedMult;
    const activeMaxSpeed = this.nosActive ? baseMax * C.NOS_TOP_SPEED_MULT * this.nosMult : baseMax;
    const activeAccel = (this.nosActive ? C.CAR_ACCEL * C.NOS_ACCEL_MULT * this.nosMult : C.CAR_ACCEL) * this.accelMult;

    this.isBraking = false;
    if (!ctrl) {
      vf = C.moveToward(vf, 0.0, C.CAR_BRAKE * dt);
    } else {
      if (throttle > 0) {
        if (vf >= -0.5) {
          vf += activeAccel * throttle * (1.0 - Math.max(vf, 0.0) / activeMaxSpeed) * dt;
        } else {
          vf += C.CAR_BRAKE * dt;
          this.isBraking = true;
        }
      } else if (brake > 0) {
        this.isBraking = true;
        if (vf > 0.5) {
          vf = Math.max(0.0, vf - C.CAR_BRAKE * brake * dt);
        } else {
          vf -= C.CAR_REVERSE_ACCEL * brake * (1.0 - -vf / C.CAR_MAX_REVERSE) * dt;
        }
      } else {
        vf = C.moveToward(vf, 0.0, C.CAR_COAST_DECEL * dt);
      }
      if (handbrake) {
        vf = C.moveToward(vf, 0.0, C.CAR_HANDBRAKE_DECEL * dt);
        this.isBraking = true;
      }
      this.onKerb = Math.abs(this.lateral) > C.HALF_TRACK;
      if (this.onKerb) {
        vf *= Math.max(0.0, 1.0 - C.KERB_DRAG * dt);
      }
    }
    const cap = baseMax * (this.nosActive ? C.NOS_TOP_SPEED_MULT * this.nosMult : C.CAR_MAX_OVERSPEED);
    // Gentle decay when releasing NOS above normal top speed
    if (!this.nosActive && vf > baseMax * C.CAR_MAX_OVERSPEED) {
      vf = C.moveToward(vf, baseMax * C.CAR_MAX_OVERSPEED, 14.0 * dt);
    } else {
      vf = C.clamp(vf, -C.CAR_MAX_REVERSE, cap);
    }

    // Lateral grip (drift)
    let grip = (handbrake && ctrl ? C.CAR_GRIP_HANDBRAKE : C.CAR_GRIP) * this.gripMult;
    grip *= 1.0 - C.CAR_GRIP_STEER_LOSS * Math.abs(this.steer) * Math.min(1.0, Math.abs(vf) / C.CAR_MAX_SPEED);
    const factor = C.clamp(grip * dt, 0.0, 1.0);
    const removed = Math.abs(vl) * factor;
    vl *= 1.0 - factor;
    vf = C.moveToward(vf, 0.0, removed * C.CAR_DRIFT_SCRUB);

    this.vf = vf;
    this.vl = vl;
    this.vx = vf * fx + vl * rx;
    this.vz = vf * fz + vl * rz;

    // Drift intensity for smoke/skidmarks/audio/NOS recharge
    const slip = Math.abs(vl);
    const targetDrift =
      spd > 8.0 && (slip > 2.8 || (handbrake && ctrl && spd > 10.0))
        ? C.clamp((slip - 2.2) / 14.0 + (handbrake ? 0.35 : 0), 0, 1)
        : 0;
    this.driftIntensity += (targetDrift - this.driftIntensity) * Math.min(1, 10 * dt);

    // Wrong way detection
    const dotDir = tx * fx + tz * fz;
    if (dotDir < -0.35 && vf > 2.0 && ctrl) {
      this.wrongWayTimer += dt;
      this.isWrongWay = this.wrongWayTimer > 0.7;
    } else {
      this.wrongWayTimer = 0;
      this.isWrongWay = false;
    }

    // Integrate XZ
    this.px += this.vx * dt;
    this.pz += this.vz * dt;

    // Guardrail collision
    let q = track.query(this.px, this.pz, this.hint);
    const limit = C.WALL_OFFSET - C.CAR_RADIUS;
    this.lastHit = 0.0;
    if (q.dist > limit && q.dist > 1e-6) {
      const nx = (this.px - q.cx) / q.dist;
      const nz = (this.pz - q.cz) / q.dist;
      this.px = q.cx + nx * limit;
      this.pz = q.cz + nz * limit;
      const vn = this.vx * nx + this.vz * nz;
      if (vn > 0) {
        this.lastHit = vn;
        this.vx -= (1.0 + C.WALL_RESTITUTION) * vn * nx;
        this.vz -= (1.0 + C.WALL_RESTITUTION) * vn * nz;
      }
      this.vx *= C.WALL_SCRAPE;
      this.vz *= C.WALL_SCRAPE;
      const sp = Math.hypot(this.vx, this.vz);
      if (sp > 4.0 && this.vf > 1.0) {
        const tgt = (Math.atan2(this.vx, this.vz) * 180) / Math.PI;
        const diff = C.norm180(tgt - this.heading);
        this.heading = (((this.heading + diff * Math.min(1.0, C.WALL_ALIGN * dt)) % 360.0) + 360.0) % 360.0;
      }
      q = track.query(this.px, this.pz, this.hint);
    }

    this.progress = q.progress;
    this.lateral = q.lateral;
    this.hint = track.wrapIdx(q.progress);

    this._sampleSurface(dt, false);

    this.wheelSpin = (this.wheelSpin + (vf * dt) / C.WHEEL_RADIUS) % (Math.PI * 2);
    const targetLean = C.clamp(((yawRate * Math.PI) / 180) * vf * 0.14, -5.2, 5.2);
    this.leanDeg += (targetLean - this.leanDeg) * Math.min(1.0, 8.0 * dt);
  }

  _sampleSurface(dt, snap = false) {
    const { y, slope } = this.track.surface(this.progress);
    this.py = y;
    this.slope = slope;

    const i = this.track.wrapIdx(this.progress);
    const [tx, tz] = this.track.tangents[i];
    let nx = -slope * tx;
    let ny = 1.0;
    let nz = -slope * tz;
    const inv = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx *= inv;
    ny *= inv;
    nz *= inv;

    const h = (this.heading * Math.PI) / 180;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const rx = Math.cos(h);
    const rz = -Math.sin(h);
    const pitchUp = (Math.atan2(-(nx * fx + nz * fz), ny) * 180) / Math.PI;
    const rollLeft = (Math.atan2(-(nx * rx + nz * rz), ny) * 180) / Math.PI;
    if (snap) {
      this.pitchDeg = pitchUp;
      this.rollDeg = rollLeft;
    } else {
      const k = Math.min(1.0, C.CAR_PITCH_LERP * dt);
      this.pitchDeg += (pitchUp - this.pitchDeg) * k;
      this.rollDeg += (rollLeft - this.rollDeg) * k;
    }
  }
}

export class AICarPhysics extends CarPhysics {
  constructor(track, color, label, stripeColor, diffKey = C.DEFAULT_DIFFICULTY, carNum = '00') {
    super(track, color, label, stripeColor, false, carNum);
    this.diffKey = diffKey;
    this.diff = C.DIFFICULTIES[diffKey] || C.DIFFICULTIES[C.DEFAULT_DIFFICULTY];
    this.rivals = [];
    this.playerRef = null;
    this.spacing = track.spacing;
    this.maxLat = C.HALF_TRACK - 3.6;
    this.stuckTimer = 0;
  }

  setRivals(allCars, player) {
    this.rivals = allCars.filter((c) => c !== this);
    this.playerRef = player;
  }

  placeAtIndex(idx, lateral = 0.0) {
    super.placeAtIndex(idx, lateral);
    this.stuckTimer = 0;
  }

  steerTowards(tx, tz, gain) {
    const dx = tx - this.px;
    const dz = tz - this.pz;
    const bearing = (Math.atan2(dx, dz) * 180) / Math.PI;
    const diff = C.norm180(bearing - this.heading);
    return C.clamp(diff * gain, -1.0, 1.0);
  }

  static pedalsForSpeed(target, v, tol, throttleGain, brakeGain) {
    const err = target - v;
    const throttle = C.clamp(err * throttleGain, 0.0, 1.0);
    let brake = 0.0;
    if (err < -tol) {
      brake = C.clamp((-err - tol) * brakeGain + 0.2, 0.0, 1.0);
    }
    return [throttle, brake];
  }

  rivalAhead(maxGap, latWindow, levelTol = 4.5) {
    let best = null;
    let bestGap = maxGap;
    for (const r of this.rivals) {
      const gap = (r.unwrapped - this.unwrapped) * this.spacing;
      if (
        gap > 0.0 &&
        gap < bestGap &&
        Math.abs(r.py - this.py) < levelTol &&
        Math.abs(r.lateral - this.lateral) < latWindow
      ) {
        best = r;
        bestGap = gap;
      }
    }
    return [best, best ? bestGap : null];
  }

  makeSpeedProfile(line, topSpeed, latAccel, brakeDecel, highLevelFactor = 1.0) {
    const tr = this.track;
    const N = tr.N;
    const pts = [];
    for (let i = 0; i < N; i++) pts.push(tr.waypoint(i, line[i]));
    const prof = new Array(N);
    for (let i = 0; i < N; i++) {
      const a = pts[(i - 2 + N) % N];
      const b = pts[i];
      const c = pts[(i + 2) % N];
      const abx = b[0] - a[0], abz = b[2] - a[2];
      const bcx = c[0] - b[0], bcz = c[2] - b[2];
      const acx = c[0] - a[0], acz = c[2] - a[2];
      const cross = abx * bcz - abz * bcx;
      const den = Math.hypot(abx, abz) * Math.hypot(bcx, bcz) * Math.hypot(acx, acz);
      const k = (2.0 * Math.abs(cross)) / Math.max(den, 1e-6);
      let v = Math.sqrt(latAccel / Math.max(k, 1e-4));
      if (tr.ys[i] > C.AI_HIGH_LEVEL_Y) v *= highLevelFactor;
      prof[i] = Math.min(topSpeed, v);
    }
    const ds = this.spacing;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = N - 1; i >= 0; i--) {
        const nxt = prof[(i + 1) % N];
        prof[i] = Math.min(prof[i], Math.sqrt(nxt * nxt + 2.0 * brakeDecel * ds));
      }
    }
    return prof;
  }

  decide(_dt) {
    return [0, 0, 0, false, false];
  }

  updateAI(dt, active = true) {
    if (!active) {
      this.updatePhysics(dt, 0, 0, 0, false, false, false);
      return;
    }
    const [throttle, brake, steer, hb, boost] = this.decide(dt);
    this.updatePhysics(dt, throttle, brake, steer, hb, true, Boolean(boost));

    if (this.speed < 2.5) {
      this.stuckTimer += dt;
      if (this.stuckTimer > 3.0) {
        this.placeAtIndex(this.track.wrapIdx(this.progress), 0.0);
      }
    } else {
      this.stuckTimer = 0;
    }
  }
}

export class AggressiveRacer extends AICarPhysics {
  constructor(track, spec, diffKey) {
    super(track, spec.color, spec.label, spec.stripe, diffKey, spec.num || '07');
    this.P = spec;
    this.line = this._buildRacingLine();
    this.profile = this.makeSpeedProfile(
      this.line,
      spec.top_speed * this.diff.speedMult,
      spec.lat_accel * this.diff.latMult,
      spec.brake_decel * this.diff.brakeMult,
      spec.high_level_factor
    );
    this.otOffset = 0;
    this.overtaking = false;
  }

  _buildRacingLine() {
    const tr = this.track;
    const P = this.P;
    const N = tr.N;
    const W = P.line_window;
    const S = P.line_smooth;
    const bias = P.lane_bias || 0;
    const raw = new Array(N);
    for (let i = 0; i < N; i++) {
      let sum = 0;
      for (let k = -W; k <= W; k++) sum += tr.getCurvatureAt(i + k);
      raw[i] = C.clamp((sum / (2 * W + 1)) * P.line_gain + bias, -P.max_line_offset, P.max_line_offset);
    }
    const out = new Array(N);
    for (let i = 0; i < N; i++) {
      let sum = 0;
      for (let k = -S; k <= S; k++) sum += raw[(i + k + N) % N];
      out[i] = sum / (2 * S + 1);
    }
    return out;
  }

  _updateOvertake(dt, i) {
    const P = this.P;
    const [rival] = this.rivalAhead(P.overtake_dist, P.overtake_lat_window);
    let desired = 0.0;
    this.overtaking = rival !== null;
    if (rival !== null) {
      const roomR = this.maxLat - rival.lateral;
      const roomL = this.maxLat + rival.lateral;
      const side = roomR >= roomL ? 1.0 : -1.0;
      const want = C.clamp(rival.lateral + side * P.overtake_side, -this.maxLat, this.maxLat);
      desired = want - this.line[i];
    }
    this.otOffset += (desired - this.otOffset) * Math.min(1.0, P.overtake_lerp * dt);
  }

  decide(dt) {
    const P = this.P;
    const tr = this.track;
    const N = tr.N;
    const i = tr.wrapIdx(this.progress);
    const v = Math.max(this.vf, 0.0);

    this._updateOvertake(dt, i);

    const look = P.look_base + P.look_gain * v;
    const j = (i + Math.max(2, Math.floor(look / this.spacing))) % N;
    const lat = C.clamp(this.line[j] + this.otOffset, -this.maxLat, this.maxLat);
    const [tx, , tz] = tr.waypoint(j, lat);
    const steer = this.steerTowards(tx, tz, P.steer_gain);

    const ahead = (i + 1 + Math.floor((v * P.speed_anticipate) / this.spacing)) % N;
    let target = Math.min(this.profile[i], this.profile[ahead]);
    const [blocker] = this.rivalAhead(P.follow_dist, P.follow_lat);
    if (blocker !== null && !this.overtaking) target *= P.follow_slow;

    const [throttle, brake] = AICarPhysics.pedalsForSpeed(
      target, v, P.brake_tol, P.throttle_gain, P.brake_gain
    );

    // Hard/Medium AI fires NOS on straightaways!
    const straight = Math.abs(tr.getCurvatureAt(i)) < 0.005 && Math.abs(tr.getCurvatureAt(ahead)) < 0.005;
    const useNos = this.diffKey !== 'easy' && straight && throttle > 0.85 && this.nos > 55 && Math.abs(this.steer) < 0.18;

    return [throttle, brake, steer, false, useNos];
  }
}

export class TacticalRacer extends AICarPhysics {
  constructor(track, spec, diffKey) {
    super(track, spec.color, spec.label, spec.stripe, diffKey, spec.num || '12');
    this.P = spec;
    const bias = spec.lane_bias || 0;
    this.line = new Array(track.N).fill(bias);
    this.profile = this.makeSpeedProfile(
      this.line,
      spec.top_speed * this.diff.speedMult,
      spec.lat_accel * this.diff.latMult,
      spec.brake_decel * this.diff.brakeMult,
      spec.high_level_factor
    );
    this.rb = 1.0;
    this._brakeCmd = 0.0;
  }

  _rubberBandTarget() {
    const P = this.P;
    const ref = this.playerRef;
    if (!ref) return 1.0;
    const gap = (ref.unwrapped - this.unwrapped) * this.spacing;
    if (gap > P.rb_dead_ahead) {
      return 1.0 + Math.min(this.diff.rbBoostMax, (gap - P.rb_dead_ahead) * P.rb_gain);
    }
    if (gap < -P.rb_dead_behind) {
      return 1.0 - Math.min(this.diff.rbSlowMax, (-gap - P.rb_dead_behind) * P.rb_gain);
    }
    return 1.0;
  }

  decide(dt) {
    const P = this.P;
    const tr = this.track;
    const N = tr.N;
    const i = tr.wrapIdx(this.progress);
    const v = Math.max(this.vf, 0.0);

    this.rb += (this._rubberBandTarget() - this.rb) * Math.min(1.0, P.rb_lerp * dt);

    const look = P.look_base + P.look_gain * v;
    const j = (i + Math.max(2, Math.floor(look / this.spacing))) % N;
    const [tx, , tz] = tr.waypoint(j, this.line[j]);
    const steer = this.steerTowards(tx, tz, P.steer_gain);

    const ahead = (i + 1 + Math.floor((v * P.speed_anticipate) / this.spacing)) % N;
    let target = Math.min(this.profile[i], this.profile[ahead]) * this.rb;
    const [blocker] = this.rivalAhead(P.follow_dist, P.follow_lat);
    if (blocker !== null) target *= P.follow_slow;

    let [throttle, brake] = AICarPhysics.pedalsForSpeed(
      target, v, P.brake_tol, P.throttle_gain, P.brake_gain
    );
    if (throttle > 0.0) {
      this._brakeCmd = 0.0;
    } else {
      this._brakeCmd += (brake - this._brakeCmd) * Math.min(1.0, P.brake_smooth * dt);
      brake = this._brakeCmd;
    }

    const useNos = this.diffKey === 'hard' && Math.abs(tr.getCurvatureAt(i)) < 0.004 && throttle > 0.9 && this.nos > 65;
    return [throttle, brake, steer, false, useNos];
  }
}

export function createAIRacer(track, spec, diffKey) {
  return spec.type === 'tactical'
    ? new TacticalRacer(track, spec, diffKey)
    : new AggressiveRacer(track, spec, diffKey);
}
