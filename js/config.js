// config.js - Exact constants ported from Python racing_game/config.py
// plus upgraded graphics, camera modes, and low-end quality presets.

export const TARGET_FPS = 60;
export const CLIP_NEAR = 0.5;
export const CLIP_FAR = 1600;
export const FOG_COLOR = 0xbfe2fa;
export const FOG_DENSITY = 0.00095;

// Map
export const MAP_SIZE = 1000;
export const HALF_MAP = MAP_SIZE / 2;
export const GROUND_CELLS = 40;

// Road cross-section
export const TRACK_WIDTH = 26.0;
export const HALF_TRACK = TRACK_WIDTH / 2;
export const KERB_WIDTH = 2.5;
export const WALL_OFFSET = HALF_TRACK + KERB_WIDTH; // inner edge of guardrail
export const WALL_HEIGHT = 1.65;
export const WALL_THICKNESS = 0.85;
export const ROAD_LIFT = 0.12;
export const DECK_THICK = 1.8;

export const SAMPLE_SPACING = 6.0;
export const SPLINE_SUBDIV = 24;

// Vertical tiers
export const LEVEL2_MIN_Y = 14.0;
export const LEVEL3_MIN_Y = 45.0;

export function levelForHeight(y) {
  if (y >= LEVEL3_MIN_Y) return 3;
  if (y >= LEVEL2_MIN_Y) return 2;
  return 1;
}

// Pillars
export const PILLAR_STEP = 4;
export const PILLAR_MIN_Y = 3.0;
export const PILLAR_WIDTH = 3.0;
export const PILLAR_CLEAR = 36.0;
export const PILLAR_BEAM_W = 2 * (WALL_OFFSET + WALL_THICKNESS) + 0.8;

// Exact 3D control points: [x, z, y] (counter-clockwise loop, original Ursina frame)
export const TRACK_CONTROL_POINTS = [
  // ---- TINGKAT 1 (y=0): start/finish straight + wide sweepers + central path ----
  [-100, -385, 0],        // 0 START / FINISH
  [60, -390, 0],
  [220, -385, 0],
  [335, -350, 0],
  [410, -285, 0],
  [430, -195, 0],
  [385, -115, 0],
  [290, -65, 0],
  [170, -40, 0],          // right under Level 2 overpass
  [40, -35, 0],
  [-80, -45, 0],
  // ---- RAMP 1 curving: Level 1 -> Level 2 ----
  [-185, -5, 9],
  [-265, 70, 22],
  [-285, 165, 30],
  [-240, 245, 31],
  // ---- TINGKAT 2 (y=30..33): elevated S-curve / chicane ----
  [-150, 300, 31],
  [-50, 345, 33],
  [45, 295, 31],
  [135, 350, 33],
  [235, 325, 32],
  [280, 240, 31],
  [240, 135, 30],
  [180, 40, 30],
  [165, -45, 30],         // crosses OVER (170, -40, 0)
  [160, -100, 30],
  [148, -128, 30],
  [120, -140, 30],
  [50, -142, 30],
  [-20, -141, 31],
  // ---- SPIRAL RAMP (ascending U-turn): Level 2 -> Level 3 ----
  [-75, -140, 34],
  [-101.5, -151, 39],
  [-112.5, -177.5, 44],
  [-101.5, -204, 49],
  [-75, -215, 53],
  // ---- TINGKAT 3 (y=57..62): sky-deck + hairpin ----
  [10, -215, 57],
  [80, -228, 60],
  [150, -207, 62],
  [230, -215, 62],        // hairpin (radius 40)
  [258, -227, 62],
  [270, -255, 62],
  [258, -283, 62],
  [230, -295, 62],
  // ---- STEEP LONG DOWNHILL: Level 3 -> Level 1 ----
  [150, -297, 50.5],
  [60, -296, 37.5],
  [-30, -295, 24.5],
  [-120, -295, 11.5],
  [-200, -295, 0],
  // ---- Ground U-turn back to start straight ----
  [-270, -296, 0],
  [-330, -295, 0],
  [-362, -308, 0],
  [-375, -340, 0],
  [-362, -372, 0],
  [-330, -385, 0],
  [-215, -387, 0],
];

export const NUM_CHECKPOINTS = 12;
export const CHECKPOINT_WINDOW = 10;
export const START_OFFSET_SAMPLES = 3;
export const GRID_SLOTS = [
  [-3, 0.0],    // player
  [-6, -5.5],   // AI 1 (VIPER)
  [-6, 5.5],    // AI 2 (NAVI)
];
export const TOTAL_LAPS = 3;
export const COUNTDOWN_SECONDS = 3.0;

// Car physics (units/s -> 72 u/s = ~259 km/h)
export const CAR_MAX_SPEED = 72.0;
export const CAR_MAX_REVERSE = 16.0;
export const CAR_MAX_OVERSPEED = 1.12;
export const CAR_ACCEL = 36.0;
export const CAR_REVERSE_ACCEL = 14.0;
export const CAR_BRAKE = 60.0;
export const CAR_COAST_DECEL = 9.0;
export const CAR_HANDBRAKE_DECEL = 14.0;

export const CAR_GRAVITY = 22.0;
export const CAR_PITCH_LERP = 12.0;

export const CAR_GRIP = 7.0;
export const CAR_GRIP_HANDBRAKE = 1.4;
export const CAR_GRIP_STEER_LOSS = 0.35;
export const CAR_DRIFT_SCRUB = 0.25;

export const CAR_STEER_RATE = 105.0;
export const CAR_STEER_RESPONSE = 4.5;
export const CAR_STEER_RETURN = 7.0;
export const CAR_STEER_SPEED_REF = 9.0;
export const CAR_STEER_HS_REDUCTION = 0.5;
export const CAR_HANDBRAKE_YAW_BOOST = 1.35;

export const CAR_RADIUS = 1.4;
export const CAR_COLLISION_DIST = 3.4;
export const WALL_RESTITUTION = 0.3;
export const WALL_SCRAPE = 0.985;
export const WALL_ALIGN = 4.0;
export const KERB_DRAG = 0.6;

export const WHEEL_RADIUS = 0.42;
export const CAR_VISUAL_MAX_STEER = 28.0;

// Camera defaults
export const CAM_DISTANCE = 9.2;
export const CAM_SPEED_PULLBACK = 4.6;
export const CAM_HEIGHT = 3.9;
export const CAM_MIN_CLEARANCE = 2.2;
export const CAM_POS_LERP = 9.0;
export const CAM_YAW_LERP = 5.5;
export const CAM_LOOK_AHEAD = 7.0;
export const CAM_LOOK_HEIGHT = 1.35;
export const FOV_BASE = 68;
export const FOV_MAX = 88;
export const FOV_LERP = 4.5;

export const CAMERA_MODES = [
  { id: 'chase', label: 'CHASE', dist: 9.2, pullback: 4.6, height: 3.9, lookAhead: 7.0, lookHeight: 1.35 },
  { id: 'far', label: 'WIDE', dist: 14.2, pullback: 5.5, height: 6.2, lookAhead: 10.5, lookHeight: 1.5 },
  { id: 'hood', label: 'HOOD', dist: -0.35, pullback: 0.0, height: 1.45, lookAhead: 18.0, lookHeight: 1.15 },
];

// Racer identity & palette
export const PLAYER_LABEL = 'KAMU';
export const PLAYER_HEX = '#facd28';
export const PLAYER_COLOR = 0xfacd28; // Racing Gold/Yellow
export const PLAYER_STRIPE = 0x161922;

export const AI_AGGR_HEX = '#ff4d1a';
export const AI_AGGR_COLOR = 0xff4d1a; // Viper Blaze Orange-Red

export const AI_TACT_HEX = '#14b2f0';
export const AI_TACT_COLOR = 0x14b2f0; // Navi Cyan-Blue

export const TIER_COLORS = {
  1: '#2ea85a',
  2: '#f09c1e',
  3: '#e84855',
};

// AI 1 - Aggressive / Speedster ("VIPER")
export const AI_AGGR = {
  label: 'VIPER',
  color: AI_AGGR_COLOR,
  hex: AI_AGGR_HEX,
  stripe: 0xffffff,
  top_speed: 71.0,
  lat_accel: 42.0,
  brake_decel: 50.0,
  line_window: 10,
  line_smooth: 4,
  line_gain: 380.0,
  max_line_offset: 9.0,
  look_base: 9.0,
  look_gain: 0.42,
  steer_gain: 0.040,
  speed_anticipate: 0.25,
  brake_tol: 3.5,
  throttle_gain: 0.30,
  brake_gain: 0.18,
  overtake_dist: 46.0,
  overtake_lat_window: 7.5,
  overtake_side: 7.5,
  overtake_lerp: 3.0,
  follow_dist: 11.0,
  follow_lat: 3.2,
  follow_slow: 0.85,
  high_level_factor: 1.0,
};

// AI 2 - Tactical / Consistent ("NAVI")
export const AI_TACT = {
  label: 'NAVI',
  color: AI_TACT_COLOR,
  hex: AI_TACT_HEX,
  stripe: 0xe6f8ff,
  top_speed: 64.0,
  lat_accel: 29.0,
  brake_decel: 22.0,
  line_window: 10,
  line_smooth: 4,
  line_gain: 0.0,
  max_line_offset: 0.0,
  look_base: 11.0,
  look_gain: 0.45,
  steer_gain: 0.032,
  speed_anticipate: 0.35,
  brake_tol: 1.0,
  throttle_gain: 0.25,
  brake_gain: 0.10,
  brake_smooth: 5.0,
  high_level_factor: 0.90,
  rb_dead_ahead: 50.0,
  rb_dead_behind: 70.0,
  rb_gain: 0.0015,
  rb_max_boost: 0.10,
  rb_max_slow: 0.08,
  rb_lerp: 1.5,
  follow_dist: 14.0,
  follow_lat: 3.5,
  follow_slow: 0.88,
};

export const AI_HIGH_LEVEL_Y = 20.0;

// PRISM quality presets (low-end first)
export const QUALITY_PRESETS = {
  low: {
    dprCap: 1.0,
    shadows: false,
    shadowSize: 512,
    antialias: false,
    trees: 110,
    particles: false,
    skidmarks: false,
    envMap: false,
  },
  auto: {
    dprCap: 1.5,
    shadows: true,
    shadowSize: 1024,
    antialias: true,
    trees: 210,
    particles: true,
    skidmarks: true,
    envMap: true,
  },
  high: {
    dprCap: 2.0,
    shadows: true,
    shadowSize: 2048,
    antialias: true,
    trees: 300,
    particles: true,
    skidmarks: true,
    envMap: true,
  },
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function moveToward(v, target, delta) {
  if (v < target) return Math.min(v + delta, target);
  return Math.max(v - delta, target);
}

export function norm180(a) {
  return ((a + 180.0) % 360.0 + 360.0) % 360.0 - 180.0;
}

export function fmtTime(t) {
  if (t == null || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

// Convert original Ursina left-handed (x, y, z) -> Three.js right-handed (x, y, -z)
export function toThree(x, y, z) {
  return [x, y, -z];
}
