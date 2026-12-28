// config.js - v4: Alpine Snow Rally (default) + Sky Circuit + Coastal GP + Canyon Touge
// 8 Cars (7 AI NPCs), Easy/Medium/Hard, NOS Boost, PlayStation L3 Analog Controller

export const TARGET_FPS = 60;
export const CLIP_NEAR = 0.5;
export const CLIP_FAR = 2000;

export const MAP_SIZE = 1000;
export const HALF_MAP = MAP_SIZE / 2;

export const TRACK_WIDTH = 27.0;
export const HALF_TRACK = TRACK_WIDTH / 2;
export const KERB_WIDTH = 2.6;
export const WALL_OFFSET = HALF_TRACK + KERB_WIDTH;
export const WALL_HEIGHT = 1.65;
export const WALL_THICKNESS = 0.9;
export const ROAD_LIFT = 0.14;
export const DECK_THICK = 1.9;

export const SAMPLE_SPACING = 6.0;
export const SPLINE_SUBDIV = 24;

export const LEVEL2_MIN_Y = 14.0;
export const LEVEL3_MIN_Y = 45.0;

export function levelForHeight(y) {
  if (y >= LEVEL3_MIN_Y) return 3;
  if (y >= LEVEL2_MIN_Y) return 2;
  return 1;
}

export const PILLAR_STEP = 4;
export const PILLAR_MIN_Y = 3.0;
export const PILLAR_WIDTH = 3.2;
export const PILLAR_CLEAR = 36.0;
export const PILLAR_BEAM_W = 2 * (WALL_OFFSET + WALL_THICKNESS) + 0.8;

// ----------------------------------------------------------------------------
// 4 SELECTABLE MAPS (Default: 'snow' — inspired by Alpine Group B Snow Rally)
// ----------------------------------------------------------------------------
export const MAPS = {
  snow: {
    id: 'snow',
    name: 'Alpine Snow Rally',
    shortName: 'SNOW RALLY',
    tag: 'GROUP B · WINTER',
    theme: 'snow',
    fogColor: 0xe3e8f0,
    fogDensity: 0.00145,
    zenith: 0x7c97b8,
    horizon: 0xf4ece4,
    groundFog: 0xdbe3ec,
    sunColor: 0xffe4bc,
    sunPos: [-0.28, 0.24, -0.92],
    hemiSky: 0xd5e4f5,
    hemiGround: 0xdce4ee,
    sunIntensity: 2.65,
    hemiIntensity: 1.05,
    exposure: 1.12,
    hasWater: false,
    waterLevel: -8,
    terrainBase: 0xe8edf3,
    terrainHill: 0xd6dee8,
    terrainRock: 0x5c646e,
    terrainPeak: 0xf7fafc,
    treeStyle: 'snow_pine',
    useSnowBanks: true,
    accentWall: 0xe05224,
    bannerLeft: 'ALPINE RALLY',
    bannerRight: 'GROUP B · 56',
    controlPoints: [
      [-100, -350, 2], [80, -355, 2], [240, -340, 5], [375, -260, 12],
      [410, -145, 20], [340, -40, 24], [210, -10, 22], [115, 70, 26],
      [185, 170, 32], [295, 245, 36], [260, 355, 32], [110, 385, 24],
      [-45, 330, 18], [-155, 360, 22], [-300, 330, 20], [-395, 230, 14],
      [-370, 100, 10], [-255, 45, 14], [-170, -45, 18], [-255, -135, 12],
      [-365, -170, 6], [-395, -265, 3], [-320, -340, 2], [-210, -350, 2],
    ],
    towers: [],
  },

  sky: {
    id: 'sky',
    name: 'Sirkuit 3 Tingkat',
    shortName: 'SKY CIRCUIT',
    tag: '3 TIER · OVERPASS',
    theme: 'daylight',
    fogColor: 0xc2e3fc,
    fogDensity: 0.00085,
    zenith: 0x2474d6,
    horizon: 0xcceaff,
    groundFog: 0x86ba8d,
    sunColor: 0xfff5de,
    sunPos: [0.58, 0.52, -0.62],
    hemiSky: 0xd9efff,
    hemiGround: 0x568249,
    sunIntensity: 2.25,
    hemiIntensity: 0.95,
    exposure: 1.05,
    hasWater: false,
    waterLevel: -6,
    terrainBase: 0x519e49,
    terrainHill: 0x619956,
    terrainRock: 0x7b8288,
    terrainPeak: 0xe6edf2,
    treeStyle: 'pine',
    useSnowBanks: false,
    accentWall: 0xff5a20,
    bannerLeft: 'SKY CIRCUIT',
    bannerRight: '3 TINGKAT',
    controlPoints: [
      [-100, -385, 0], [60, -390, 0], [220, -385, 0], [335, -350, 0],
      [410, -285, 0], [430, -195, 0], [385, -115, 0], [290, -65, 0],
      [170, -40, 0], [40, -35, 0], [-80, -45, 0],
      [-185, -5, 9], [-265, 70, 22], [-285, 165, 30], [-240, 245, 31],
      [-150, 300, 31], [-50, 345, 33], [45, 295, 31], [135, 350, 33],
      [235, 325, 32], [280, 240, 31], [240, 135, 30], [180, 40, 30],
      [165, -45, 30], [160, -100, 30], [148, -128, 30], [120, -140, 30],
      [50, -142, 30], [-20, -141, 31],
      [-75, -140, 34], [-101.5, -151, 39], [-112.5, -177.5, 44],
      [-101.5, -204, 49], [-75, -215, 53],
      [10, -215, 57], [80, -228, 60], [150, -207, 62],
      [230, -215, 62], [258, -227, 62], [270, -255, 62],
      [258, -283, 62], [230, -295, 62],
      [150, -297, 50.5], [60, -296, 37.5], [-30, -295, 24.5],
      [-120, -295, 11.5], [-200, -295, 0],
      [-270, -296, 0], [-330, -295, 0], [-362, -308, 0],
      [-375, -340, 0], [-362, -372, 0], [-330, -385, 0], [-215, -387, 0],
    ],
    towers: [[-150, 60], [90, 180], [330, 60], [-380, -120], [350, -180], [-330, 340], [380, 330]],
  },

  coastal: {
    id: 'coastal',
    name: 'Coastal GP',
    shortName: 'COASTAL GP',
    tag: 'SUNSET · OCEAN',
    theme: 'sunset',
    fogColor: 0xf6c9a5,
    fogDensity: 0.00078,
    zenith: 0x2c5c9e,
    horizon: 0xffc694,
    groundFog: 0x3b8ea5,
    sunColor: 0xffd29b,
    sunPos: [-0.72, 0.24, -0.65],
    hemiSky: 0xffdfb8,
    hemiGround: 0x3d6e78,
    sunIntensity: 2.55,
    hemiIntensity: 0.88,
    exposure: 1.08,
    hasWater: true,
    waterLevel: -2.2,
    terrainBase: 0xd9bf86,
    terrainHill: 0x6ea052,
    terrainRock: 0x877b6f,
    terrainPeak: 0xcbc2b5,
    treeStyle: 'palm',
    useSnowBanks: false,
    accentWall: 0x0ea5e9,
    bannerLeft: 'COASTAL GP',
    bannerRight: 'SUNSET BAY',
    controlPoints: [
      [-140, -320, 1.5], [40, -320, 1.5], [220, -315, 1.5], [355, -260, 2.5],
      [410, -140, 4.0], [365, -20, 9.0], [260, 50, 15.0], [190, 145, 19.0],
      [255, 255, 16.0], [330, 335, 10.0], [250, 405, 4.5], [90, 390, 2.0],
      [-60, 315, 2.0], [-145, 210, 8.0], [-245, 245, 16.0], [-360, 285, 20.0],
      [-430, 180, 15.0], [-405, 50, 7.0], [-345, -60, 2.0], [-345, -180, 1.5],
      [-300, -285, 1.5], [-220, -320, 1.5],
    ],
    towers: [[0, -100], [45, 160], [-220, -100], [390, 180]],
  },

  canyon: {
    id: 'canyon',
    name: 'Canyon Touge',
    shortName: 'CANYON TOUGE',
    tag: 'DUSK · SWITCHBACK',
    theme: 'dusk',
    fogColor: 0xdba98d,
    fogDensity: 0.00092,
    zenith: 0x3b356e,
    horizon: 0xf4a87d,
    groundFog: 0x8f5b42,
    sunColor: 0xffb878,
    sunPos: [0.68, 0.28, 0.67],
    hemiSky: 0xd8b4c8,
    hemiGround: 0x73452e,
    sunIntensity: 2.35,
    hemiIntensity: 0.85,
    exposure: 1.12,
    hasWater: false,
    waterLevel: -8,
    terrainBase: 0xb8764f,
    terrainHill: 0x9b5638,
    terrainRock: 0x6f3e2c,
    terrainPeak: 0xe3b896,
    treeStyle: 'canyon',
    useSnowBanks: false,
    accentWall: 0xf59e0b,
    bannerLeft: 'CANYON TOUGE',
    bannerRight: 'RED ROCK',
    controlPoints: [
      [-100, -350, 4], [80, -350, 4], [260, -345, 6], [385, -270, 14],
      [410, -140, 24], [340, -35, 30], [220, -45, 34], [140, 45, 38],
      [250, 120, 44], [345, 210, 49], [285, 320, 50], [130, 355, 45],
      [-20, 310, 36], [-135, 355, 29], [-280, 345, 25], [-385, 255, 22],
      [-370, 120, 19], [-240, 85, 23], [-155, 0, 29], [-240, -90, 26],
      [-360, -110, 18], [-405, -225, 10], [-330, -330, 5], [-210, -350, 4],
    ],
    towers: [[0, -190], [60, 180], [-290, 210]],
  },
};

export const MAP_ORDER = ['snow', 'sky', 'coastal', 'canyon'];
export const DEFAULT_MAP_ID = 'snow';

export const DIFFICULTIES = {
  easy: { id: 'easy', label: 'EASY', desc: 'Santai — cocok untuk pemula', speedMult: 0.78, latMult: 0.76, brakeMult: 0.76, rbBoostMax: 0.03, rbSlowMax: 0.14 },
  medium: { id: 'medium', label: 'MEDIUM', desc: 'Seimbang — duel ketat di grid', speedMult: 0.94, latMult: 0.95, brakeMult: 0.95, rbBoostMax: 0.08, rbSlowMax: 0.08 },
  hard: { id: 'hard', label: 'HARD', desc: 'Pro — late braking & agresif', speedMult: 1.07, latMult: 1.14, brakeMult: 1.15, rbBoostMax: 0.12, rbSlowMax: 0.02 },
};
export const DEFAULT_DIFFICULTY = 'medium';

export const NUM_CHECKPOINTS = 12;
export const CHECKPOINT_WINDOW = 10;
export const START_OFFSET_SAMPLES = 3;
export const TOTAL_LAPS = 3;
export const COUNTDOWN_SECONDS = 3.0;

export const GRID_SLOTS = [
  [-6, -5.2],   // P4 PLAYER (KAMU) — classic rally hero view!
  [-3, -5.2],   // P1 VIPER
  [-3, 5.2],    // P2 NAVI
  [-6, 5.2],    // P3 APEX
  [-9, -5.2],   // P5 BLITZ
  [-9, 5.2],    // P6 KRONO
  [-12, -5.2],  // P7 DRIFT
  [-12, 5.2],   // P8 PULSE
];

export const CAR_MAX_SPEED = 74.0;
export const CAR_MAX_REVERSE = 16.0;
export const CAR_MAX_OVERSPEED = 1.12;
export const CAR_ACCEL = 38.0;
export const CAR_REVERSE_ACCEL = 15.0;
export const CAR_BRAKE = 62.0;
export const CAR_COAST_DECEL = 9.0;
export const CAR_HANDBRAKE_DECEL = 13.5;

export const NOS_MAX = 100.0;
export const NOS_DRAIN_RATE = 34.0;
export const NOS_PASSIVE_RECHARGE = 4.2;
export const NOS_DRIFT_RECHARGE = 24.0;
export const NOS_ACCEL_MULT = 1.55;
export const NOS_TOP_SPEED_MULT = 1.28;
export const NOS_MIN_START = 12.0;

export const CAR_GRAVITY = 22.0;
export const CAR_PITCH_LERP = 12.0;

export const CAR_GRIP = 7.2;
export const CAR_GRIP_HANDBRAKE = 1.45;
export const CAR_GRIP_STEER_LOSS = 0.35;
export const CAR_DRIFT_SCRUB = 0.22;

export const CAR_STEER_RATE = 106.0;
export const CAR_STEER_RESPONSE = 4.8;
export const CAR_STEER_RETURN = 7.4;
export const CAR_STEER_SPEED_REF = 9.0;
export const CAR_STEER_HS_REDUCTION = 0.48;
export const CAR_HANDBRAKE_YAW_BOOST = 1.38;

export const CAR_RADIUS = 1.4;
export const CAR_COLLISION_DIST = 3.5;
export const WALL_RESTITUTION = 0.28;
export const WALL_SCRAPE = 0.985;
export const WALL_ALIGN = 4.2;
export const KERB_DRAG = 0.5;

export const WHEEL_RADIUS = 0.42;
export const CAR_VISUAL_MAX_STEER = 28.0;

export const CAM_DISTANCE = 9.0;
export const CAM_SPEED_PULLBACK = 4.4;
export const CAM_HEIGHT = 3.6;
export const CAM_MIN_CLEARANCE = 2.1;
export const CAM_POS_LERP = 9.5;
export const CAM_YAW_LERP = 6.0;
export const CAM_LOOK_AHEAD = 7.5;
export const CAM_LOOK_HEIGHT = 1.4;
export const FOV_BASE = 66;
export const FOV_MAX = 86;
export const FOV_NOS_BONUS = 12;
export const FOV_LERP = 4.8;

export const CAMERA_MODES = [
  { id: 'chase', label: 'CHASE', dist: 8.2, pullback: 4.2, height: 3.15, lookAhead: 7.5, lookHeight: 1.25 },
  { id: 'far', label: 'WIDE', dist: 13.8, pullback: 5.2, height: 5.8, lookAhead: 10.5, lookHeight: 1.45 },
  { id: 'hood', label: 'HOOD', dist: -0.3, pullback: 0.0, height: 1.28, lookAhead: 18.0, lookHeight: 1.05 },
];

// Player sports the iconic burnt orange-red Group B rally livery!
export const PLAYER_LABEL = 'KAMU';
export const PLAYER_HEX = '#d9532f';
export const PLAYER_COLOR = 0xd9532f;
export const PLAYER_STRIPE = 0xf4f6f9;
export const PLAYER_NUM = '56';

// Playable Car Classes (real physics + NYELIP-style stat bars /10)
export const CAR_CLASSES = [
  {
    id: 'rally',
    name: 'Group B #56',
    tagline: 'Lincah di salju, raja tikungan tajam.',
    color: 0xd9532f,
    hex: '#d9532f',
    stripe: 0xf4f6f9,
    num: '56',
    stats: { speed: 8, accel: 9, handling: 9, nos: 8 },
    maxSpeedMult: 1.0,
    accelMult: 1.06,
    gripMult: 1.08,
    nosMult: 1.0,
  },
  {
    id: 'gt',
    name: 'GT-R Apex',
    tagline: 'Top speed ganas, NOS super panjang.',
    color: 0x0ea5e9,
    hex: '#0ea5e9',
    stripe: 0xffffff,
    num: '01',
    stats: { speed: 10, accel: 8, handling: 7, nos: 10 },
    maxSpeedMult: 1.07,
    accelMult: 0.96,
    gripMult: 0.95,
    nosMult: 1.15,
  },
  {
    id: 'trophy',
    name: 'Baja Turbo',
    tagline: 'Tarikan instan, anti senggol di grid.',
    color: 0xfacc15,
    hex: '#facc15',
    stripe: 0x111827,
    num: '77',
    stats: { speed: 8, accel: 10, handling: 8, nos: 8 },
    maxSpeedMult: 0.97,
    accelMult: 1.14,
    gripMult: 1.04,
    nosMult: 1.05,
  },
];

export const TIER_COLORS = { 1: '#2ea85a', 2: '#f09c1e', 3: '#e84855' };

export const AI_ROSTER = [
  { id: 'viper', type: 'aggressive', label: 'VIPER', num: '07', color: 0xfacd28, hex: '#facd28', stripe: 0x161922, top_speed: 73.0, lat_accel: 43.0, brake_decel: 52.0, line_window: 10, line_smooth: 4, line_gain: 390.0, max_line_offset: 9.0, look_base: 9.0, look_gain: 0.42, steer_gain: 0.041, speed_anticipate: 0.25, brake_tol: 3.5, throttle_gain: 0.31, brake_gain: 0.18, overtake_dist: 48.0, overtake_lat_window: 7.5, overtake_side: 7.5, overtake_lerp: 3.2, follow_dist: 11.0, follow_lat: 3.2, follow_slow: 0.86, high_level_factor: 1.0, lane_bias: 0.0 },
  { id: 'navi', type: 'tactical', label: 'NAVI', num: '12', color: 0x14b2f0, hex: '#14b2f0', stripe: 0xe6f8ff, top_speed: 68.5, lat_accel: 34.0, brake_decel: 28.0, line_window: 10, line_smooth: 4, line_gain: 120.0, max_line_offset: 3.5, look_base: 11.0, look_gain: 0.44, steer_gain: 0.034, speed_anticipate: 0.32, brake_tol: 1.5, throttle_gain: 0.27, brake_gain: 0.12, brake_smooth: 5.0, high_level_factor: 0.94, rb_dead_ahead: 45.0, rb_dead_behind: 65.0, rb_gain: 0.0018, rb_max_boost: 0.08, rb_max_slow: 0.08, rb_lerp: 1.5, follow_dist: 13.0, follow_lat: 3.4, follow_slow: 0.88, lane_bias: 2.2 },
  { id: 'apex', type: 'aggressive', label: 'APEX', num: '21', color: 0x22c55e, hex: '#22c55e', stripe: 0x102a1a, top_speed: 71.5, lat_accel: 41.0, brake_decel: 46.0, line_window: 9, line_smooth: 4, line_gain: 420.0, max_line_offset: 9.5, look_base: 9.5, look_gain: 0.40, steer_gain: 0.042, speed_anticipate: 0.28, brake_tol: 2.8, throttle_gain: 0.30, brake_gain: 0.17, overtake_dist: 42.0, overtake_lat_window: 7.0, overtake_side: 7.0, overtake_lerp: 3.4, follow_dist: 10.5, follow_lat: 3.0, follow_slow: 0.87, high_level_factor: 0.98, lane_bias: -2.5 },
  { id: 'blitz', type: 'aggressive', label: 'BLITZ', num: '88', color: 0x9333ea, hex: '#9333ea', stripe: 0xfef08a, top_speed: 74.5, lat_accel: 39.0, brake_decel: 44.0, line_window: 11, line_smooth: 4, line_gain: 300.0, max_line_offset: 8.0, look_base: 10.0, look_gain: 0.44, steer_gain: 0.039, speed_anticipate: 0.26, brake_tol: 3.2, throttle_gain: 0.32, brake_gain: 0.16, overtake_dist: 52.0, overtake_lat_window: 7.8, overtake_side: 8.0, overtake_lerp: 3.1, follow_dist: 11.5, follow_lat: 3.2, follow_slow: 0.85, high_level_factor: 0.96, lane_bias: 3.2 },
  { id: 'krono', type: 'tactical', label: 'KRONO', num: '04', color: 0xf1f5f9, hex: '#f1f5f9', stripe: 0xef4444, top_speed: 67.5, lat_accel: 32.0, brake_decel: 26.0, line_window: 10, line_smooth: 5, line_gain: 80.0, max_line_offset: 2.5, look_base: 11.5, look_gain: 0.45, steer_gain: 0.033, speed_anticipate: 0.36, brake_tol: 1.2, throttle_gain: 0.26, brake_gain: 0.11, brake_smooth: 5.5, high_level_factor: 0.92, rb_dead_ahead: 50.0, rb_dead_behind: 70.0, rb_gain: 0.0016, rb_max_boost: 0.08, rb_max_slow: 0.08, rb_lerp: 1.4, follow_dist: 14.0, follow_lat: 3.5, follow_slow: 0.89, lane_bias: -1.8 },
  { id: 'drift', type: 'aggressive', label: 'DRIFT', num: '99', color: 0xec4899, hex: '#ec4899', stripe: 0x111827, top_speed: 70.0, lat_accel: 40.0, brake_decel: 42.0, line_window: 12, line_smooth: 5, line_gain: 350.0, max_line_offset: 8.5, look_base: 8.8, look_gain: 0.41, steer_gain: 0.043, speed_anticipate: 0.24, brake_tol: 3.0, throttle_gain: 0.29, brake_gain: 0.15, overtake_dist: 44.0, overtake_lat_window: 7.2, overtake_side: 7.2, overtake_lerp: 3.5, follow_dist: 10.5, follow_lat: 3.2, follow_slow: 0.86, high_level_factor: 0.95, lane_bias: 4.0 },
  { id: 'pulse', type: 'tactical', label: 'PULSE', num: '33', color: 0x3b82f6, hex: '#3b82f6', stripe: 0xfacc15, top_speed: 69.5, lat_accel: 36.0, brake_decel: 32.0, line_window: 10, line_smooth: 4, line_gain: 180.0, max_line_offset: 5.0, look_base: 10.5, look_gain: 0.43, steer_gain: 0.036, speed_anticipate: 0.30, brake_tol: 1.8, throttle_gain: 0.28, brake_gain: 0.13, brake_smooth: 4.5, high_level_factor: 0.95, rb_dead_ahead: 40.0, rb_dead_behind: 60.0, rb_gain: 0.002, rb_max_boost: 0.08, rb_max_slow: 0.08, rb_lerp: 1.6, follow_dist: 12.5, follow_lat: 3.3, follow_slow: 0.87, lane_bias: -4.0 },
];

export const AI_HIGH_LEVEL_Y = 20.0;

export const QUALITY_PRESETS = {
  low: { dprCap: 1.0, shadows: false, shadowSize: 512, antialias: false, trees: 130, particles: false, skidmarks: false, envMap: false, terrainSegs: 52, motes: 80 },
  auto: { dprCap: 1.5, shadows: true, shadowSize: 1024, antialias: true, trees: 340, particles: true, skidmarks: true, envMap: true, terrainSegs: 92, motes: 260 },
  high: { dprCap: 2.0, shadows: true, shadowSize: 2048, antialias: true, trees: 480, particles: true, skidmarks: true, envMap: true, terrainSegs: 124, motes: 420 },
};

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function moveToward(v, target, delta) { return v < target ? Math.min(v + delta, target) : Math.max(v - delta, target); }
export function norm180(a) { return ((a + 180.0) % 360.0 + 360.0) % 360.0 - 180.0; }
export function fmtTime(t) {
  if (t == null || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}
