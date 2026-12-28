// textures.js - Zero-download procedural PBR CanvasTextures for Three.js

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

  // Base deep charcoal tarmac
  ctx.fillStyle = '#383c44';
  ctx.fillRect(0, 0, size, size);

  // Subtle tire-wear rubber lanes
  const lanes = [0.28, 0.72];
  for (const lx of lanes) {
    const g = ctx.createLinearGradient(size * (lx - 0.14), 0, size * (lx + 0.14), 0);
    g.addColorStop(0, 'rgba(20, 22, 26, 0)');
    g.addColorStop(0.5, 'rgba(20, 22, 26, 0.36)');
    g.addColorStop(1, 'rgba(20, 22, 26, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Fine mineral aggregate speckle
  for (let i = 0; i < 16000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const v = 42 + Math.floor(rng() * 52);
    const a = 0.25 + rng() * 0.45;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},${a})`;
    const s = rng() > 0.85 ? 2 : 1;
    ctx.fillRect(x, y, s, s);
  }

  // Crisp white motorsport edge lines
  ctx.fillStyle = 'rgba(245, 247, 250, 0.92)';
  ctx.fillRect(10, 0, 12, size);
  ctx.fillRect(size - 22, 0, 12, size);

  // Subtle dashed center line painted into texture
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fillRect(size / 2 - 4, 24, 8, 175);
  ctx.fillRect(size / 2 - 4, 280, 8, 175);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  // Roughness map (rubber lanes slightly glossier)
  const rc = document.createElement('canvas');
  rc.width = 256;
  rc.height = 256;
  const rctx = rc.getContext('2d');
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, 256, 256);
  for (const lx of lanes) {
    const g = rctx.createLinearGradient(256 * (lx - 0.14), 0, 256 * (lx + 0.14), 0);
    g.addColorStop(0, 'rgba(120,120,120,0)');
    g.addColorStop(0.5, 'rgba(110,110,110,0.55)');
    g.addColorStop(1, 'rgba(120,120,120,0)');
    rctx.fillStyle = g;
    rctx.fillRect(0, 0, 256, 256);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap };
}

export function createGrassTexture() {
  const size = 512;
  const rng = mulberry32(99);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Mowed lawn stripes with warm sunlight tint
  const stripes = 8;
  const sw = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#57a84f' : '#64b659';
    ctx.fillRect(i * sw, 0, sw, size);
  }

  // Subtle perpendicular cross-mow blend
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,230,0.035)' : 'rgba(20,55,20,0.045)';
    ctx.fillRect(0, i * sw, size, sw);
  }

  // Turf grain blades
  for (let i = 0; i < 12000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const bright = rng() > 0.5;
    ctx.fillStyle = bright ? 'rgba(155, 220, 105, 0.22)' : 'rgba(40, 92, 42, 0.22)';
    ctx.fillRect(x, y, 2, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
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

  ctx.fillStyle = '#d0d5dd';
  ctx.fillRect(0, 0, size, size);

  // Architectural panel seams
  ctx.strokeStyle = 'rgba(70, 78, 92, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  // Subtle grime & weathering gradient near base
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, 'rgba(255,255,255,0.12)');
  g.addColorStop(0.75, 'rgba(100,108,120,0.0)');
  g.addColorStop(1, 'rgba(55,62,72,0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const v = 165 + Math.floor(rng() * 55);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.16)`;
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
  const g = ctx.createRadialGradient(64, 128, 12, 64, 128, 60);
  g.addColorStop(0, 'rgba(10, 14, 22, 0.72)');
  g.addColorStop(0.55, 'rgba(10, 14, 22, 0.40)');
  g.addColorStop(1, 'rgba(10, 14, 22, 0.0)');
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
  g.addColorStop(0, 'rgba(248, 250, 255, 0.75)');
  g.addColorStop(0.5, 'rgba(235, 240, 248, 0.35)');
  g.addColorStop(1, 'rgba(235, 240, 248, 0.0)');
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
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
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

export function createBannerTexture(leftText, rightText, bgA = '#d9362f', bgB = '#1a5fd6') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#141923');
  g.addColorStop(0.18, bgA);
  g.addColorStop(0.5, '#141923');
  g.addColorStop(0.82, bgB);
  g.addColorStop(1, '#141923');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 160);

  ctx.fillStyle = '#ffd038';
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 150, 1024, 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${leftText}   ·   ${rightText}`, 512, 82);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
