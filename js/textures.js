// textures.js - Procedural PBR CanvasTextures + Bump/Roughness maps (PRISM Realism Ladder)

import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createAsphaltTextures() {
  const size = 512;
  const rng = mulberry32(42);

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Rich charcoal tarmac
  ctx.fillStyle = '#33373f';
  ctx.fillRect(0, 0, size, size);

  // Subtle dual rubber tire-wear racing lanes
  const lanes = [0.27, 0.73];
  for (const lx of lanes) {
    const g = ctx.createLinearGradient(size * (lx - 0.14), 0, size * (lx + 0.14), 0);
    g.addColorStop(0, 'rgba(15, 17, 22, 0)');
    g.addColorStop(0.5, 'rgba(15, 17, 22, 0.44)');
    g.addColorStop(1, 'rgba(15, 17, 22, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Subtle seam weathering cracks
  ctx.strokeStyle = 'rgba(20, 22, 26, 0.25)';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 5; k++) {
    let px = rng() * size;
    let py = rng() * size;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let s = 0; s < 7; s++) {
      px += (rng() - 0.5) * 28;
      py += rng() * 32;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Tactile aggregate noise + matching bump canvas
  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 20000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const v = 38 + Math.floor(rng() * 58);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.22 + rng() * 0.48})`;
    const s = rng() > 0.82 ? 2 : 1;
    ctx.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 9000; i++) {
    const bv = 80 + Math.floor(rng() * 110);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }

  // Crisp motorsport painted white edge lines + subtle double dashed center
  ctx.fillStyle = 'rgba(246, 248, 252, 0.94)';
  ctx.fillRect(10, 0, 12, size);
  ctx.fillRect(size - 22, 0, 12, size);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.fillRect(size / 2 - 4, 24, 8, 175);
  ctx.fillRect(size / 2 - 4, 280, 8, 175);

  // Subtle ambient occlusion darkening near kerb walls
  const aoL = ctx.createLinearGradient(0, 0, 32, 0);
  aoL.addColorStop(0, 'rgba(10,12,16,0.45)');
  aoL.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.fillStyle = aoL;
  ctx.fillRect(0, 0, 32, size);
  const aoR = ctx.createLinearGradient(size, 0, size - 32, 0);
  aoR.addColorStop(0, 'rgba(10,12,16,0.45)');
  aoR.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.fillStyle = aoR;
  ctx.fillRect(size - 32, 0, 32, size);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const rc = document.createElement('canvas');
  rc.width = 256;
  rc.height = 256;
  const rctx = rc.getContext('2d');
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, 256, 256);
  for (const lx of lanes) {
    const g = rctx.createLinearGradient(256 * (lx - 0.14), 0, 256 * (lx + 0.14), 0);
    g.addColorStop(0, 'rgba(105,105,105,0)');
    g.addColorStop(0.5, 'rgba(95,95,95,0.68)');
    g.addColorStop(1, 'rgba(105,105,105,0)');
    rctx.fillStyle = g;
    rctx.fillRect(0, 0, 256, 256);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

export function createGrassTexture() {
  const size = 256;
  const rng = mulberry32(99);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, size, size);

  // Neutral grayscale micro-noise multiplied onto vertex-colored terrain!
  for (let i = 0; i < 12000; i++) {
    const v = 175 + Math.floor(rng() * 75);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rng() * size, rng() * size, 2, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.anisotropy = 4;
  return tex;
}

export function createConcreteTexture() {
  const size = 256;
  const rng = mulberry32(123);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#cfd4dc';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(65, 72, 85, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, 'rgba(255,255,255,0.14)');
  g.addColorStop(0.7, 'rgba(90,98,110,0.0)');
  g.addColorStop(1, 'rgba(40,46,56,0.34)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    const v = 160 + Math.floor(rng() * 62);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.2)`;
    ctx.fillRect(rng() * size, rng() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createCheckeredTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const cols = 16;
  const rows = 4;
  const cw = c.width / cols;
  const rh = c.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#f6f7f9' : '#1b1f29';
      ctx.fillRect(col * cw, r * rh, cw, rh);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 128, 10, 64, 128, 60);
  g.addColorStop(0, 'rgba(8, 12, 20, 0.80)');
  g.addColorStop(0.55, 'rgba(8, 12, 20, 0.45)');
  g.addColorStop(1, 'rgba(8, 12, 20, 0.0)');
  ctx.save();
  ctx.scale(1, 2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

export function createSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(248, 250, 255, 0.78)');
  g.addColorStop(0.5, 'rgba(232, 238, 248, 0.35)');
  g.addColorStop(1, 'rgba(232, 238, 248, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#ffbe20';
  ctx.lineWidth = 28;
  for (let x = -40; x < 260; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x + 56, 64);
    ctx.lineTo(x, 116);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBannerTexture(leftText, rightText) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#111827');
  g.addColorStop(0.22, '#c82d2d');
  g.addColorStop(0.5, '#111827');
  g.addColorStop(0.78, '#1a5fd6');
  g.addColorStop(1, '#111827');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 160);
  ctx.fillStyle = '#facd28';
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 150, 1024, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${leftText}   ·   ${rightText}`, 512, 82);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Snowy rally road: powdery white banks/crest + twin glossy compacted ice/slush tire ruts!
export function createSnowRoadTextures() {
  const size = 512;
  const rng = mulberry32(56);

  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');

  // Base bright winter packed snow
  ctx.fillStyle = '#dde5ee';
  ctx.fillRect(0, 0, size, size);

  // Subtle blue ambient snow shadow drift across shoulders
  const shL = ctx.createLinearGradient(0, 0, 96, 0);
  shL.addColorStop(0, 'rgba(130, 152, 180, 0.36)');
  shL.addColorStop(1, 'rgba(130, 152, 180, 0)');
  ctx.fillStyle = shL; ctx.fillRect(0, 0, 96, size);
  const shR = ctx.createLinearGradient(size, 0, size - 96, 0);
  shR.addColorStop(0, 'rgba(130, 152, 180, 0.36)');
  shR.addColorStop(1, 'rgba(130, 152, 180, 0)');
  ctx.fillStyle = shR; ctx.fillRect(size - 96, 0, 96, size);

  // Twin glossy compacted slush/ice tire ruts (just like the reference reel!)
  const ruts = [0.27, 0.35, 0.65, 0.73];
  for (const rx of ruts) {
    const g = ctx.createLinearGradient(size * (rx - 0.08), 0, size * (rx + 0.08), 0);
    g.addColorStop(0, 'rgba(85, 92, 102, 0)');
    g.addColorStop(0.5, 'rgba(72, 78, 86, 0.62)');
    g.addColorStop(1, 'rgba(85, 92, 102, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(size * (rx - 0.08), 0, size * 0.16, size);
  }

  // Fine longitudinal tire tracks + icy sheen streaks
  for (let i = 0; i < 420; i++) {
    const lane = ruts[Math.floor(rng() * ruts.length)];
    const x = size * (lane + (rng() - 0.5) * 0.09);
    const y = rng() * size;
    const h = 30 + rng() * 140;
    ctx.fillStyle = rng() > 0.45 ? 'rgba(62, 68, 76, 0.25)' : 'rgba(255, 250, 240, 0.32)';
    ctx.fillRect(x, y, 2, h);
  }

  // Snow speckle & grit
  for (let i = 0; i < 14000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const bright = rng() > 0.3;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.42)' : 'rgba(95, 102, 112, 0.22)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Roughness map: VERY glossy ice inside ruts (dark!), powdery matte snow outside (white!)
  const rc = document.createElement('canvas');
  rc.width = 256; rc.height = 256;
  const rctx = rc.getContext('2d');
  rctx.fillStyle = '#f2f2f2';
  rctx.fillRect(0, 0, 256, 256);
  for (const rx of ruts) {
    const g = rctx.createLinearGradient(256 * (rx - 0.09), 0, 256 * (rx + 0.09), 0);
    g.addColorStop(0, 'rgba(35,35,35,0)');
    g.addColorStop(0.5, 'rgba(30,30,30,0.92)');
    g.addColorStop(1, 'rgba(35,35,35,0)');
    rctx.fillStyle = g;
    rctx.fillRect(0, 0, 256, 256);
  }

  // Bump map for sculpted snow crests & tire treads
  const bc = document.createElement('canvas');
  bc.width = 256; bc.height = 256;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#b8b8b8';
  bctx.fillRect(0, 0, 256, 256);
  for (const rx of ruts) {
    const g = bctx.createLinearGradient(256 * (rx - 0.08), 0, 256 * (rx + 0.08), 0);
    g.addColorStop(0, 'rgba(40,40,40,0)');
    g.addColorStop(0.5, 'rgba(40,40,40,0.8)');
    g.addColorStop(1, 'rgba(40,40,40,0)');
    bctx.fillStyle = g;
    bctx.fillRect(0, 0, 256, 256);
  }
  for (let i = 0; i < 6000; i++) {
    const bv = 90 + Math.floor(rng() * 140);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(rng() * 256, rng() * 256, 2, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap, bumpMap };
}

// Rear license / rally plate texture (e.g. "56") with subtle frost/snow crust
export function createRallyPlateTexture(numText = '56', snowy = false) {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = snowy ? '#e6ebf0' : '#f8fafc';
  ctx.fillRect(0, 0, 160, 64);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, 154, 58);
  ctx.fillStyle = '#111827';
  ctx.font = '900 42px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(numText), 80, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Snow/frost splatter texture for weathered Group B rear bumper!
export function createSnowFrostTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const rng = mulberry32(560);
  // Transparent top, heavy crusty snow/slush along bottom edge
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(236, 242, 248, 0.0)');
  g.addColorStop(0.45, 'rgba(236, 242, 248, 0.35)');
  g.addColorStop(1, 'rgba(236, 242, 248, 0.92)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 650; i++) {
    const x = rng() * 256;
    const y = 20 + Math.pow(rng(), 0.7) * 108;
    const r = 1 + rng() * 4.5;
    ctx.fillStyle = rng() > 0.25 ? 'rgba(244,248,252,0.75)' : 'rgba(120,96,82,0.45)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Authentic green Indonesian toll-road overhead directional signboard!
export function createHighwaySignTexture(leftDest = 'TIKUNGAN', mainDest = 'FINISH', distText = '500 m') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 192;
  const ctx = c.getContext('2d');

  // Classic toll-road green
  ctx.fillStyle = '#0b6e44';
  ctx.fillRect(0, 0, 512, 192);

  // Crisp double white highway border
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);

  // Vertical divider
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(210, 26);
  ctx.lineTo(210, 166);
  ctx.stroke();

  // Left lane arrow (curve/turn)
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('↖', 110, 74);
  ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(leftDest, 110, 128);

  // Right lane arrow (straight ahead)
  ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('↑', 360, 74);
  ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(mainDest, 360, 120);
  ctx.fillStyle = '#fde047';
  ctx.font = '800 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(distText, 360, 156);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
