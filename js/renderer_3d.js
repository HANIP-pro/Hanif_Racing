// renderer_3d.js - v2 Realistic Three.js 0.188 renderer (PRISM 12-Pass Realism Stack)
// fBM displaced terrain + animated GLSL water + clearcoat GT cars + twin NOS flames + bump maps

import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import * as C from './config.js';
import {
  createAsphaltTextures,
  createSnowRoadTextures,
  createRallyPlateTexture,
  createSnowFrostTexture,
  createHighwaySignTexture,
  createGrassTexture,
  createConcreteTexture,
  createCheckeredTexture,
  createContactShadowTexture,
  createSmokeTexture,
  createChevronTexture,
  createBannerTexture,
} from './textures.js';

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

// Fast deterministic 2D fBM noise for displaced terrain cliffs/hills
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function valueNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < 4; i++) {
    v += a * valueNoise(x * f, y * f);
    f *= 2.02;
    a *= 0.5;
  }
  return v;
}

function pushQuad(pos, nor, uv, a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  const ax = a[0], ay = a[1], az = -a[2];
  const bx = b[0], by = b[1], bz = -b[2];
  const cx = c[0], cy = c[1], cz = -c[2];
  const dx = d[0], dy = d[1], dz = -d[2];

  const ux = cx - ax, uy = cy - ay, uz = cz - az;
  const vx = bx - ax, vy = by - ay, vz = bz - az;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;

  pos.push(ax, ay, az, cx, cy, cz, bx, by, bz, ax, ay, az, dx, dy, dz, cx, cy, cz);
  for (let i = 0; i < 6; i++) nor.push(nx, ny, nz);
  uv.push(u0, v0, u1, v1, u1, v0, u0, v0, u0, v1, u1, v1);
}

function makeBufferGeom(pos, nor, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export class RacingRenderer3D {
  constructor(canvas, track, qualityKey = 'auto') {
    this.canvas = canvas;
    this.track = track;
    this.mapDef = track.mapDef;
    this.qualityKey = qualityKey;
    this.preset = C.QUALITY_PRESETS[qualityKey] || C.QUALITY_PRESETS.auto;
    this.disposed = false;
    this.contextLost = false;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.preset.antialias,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.mapDef.exposure || 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.mapDef.fogColor);
    this.scene.fog = new THREE.FogExp2(this.mapDef.fogColor, this.mapDef.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      C.FOV_BASE,
      window.innerWidth / Math.max(1, window.innerHeight),
      C.CLIP_NEAR,
      C.CLIP_FAR
    );

    this.camYaw = 0;
    this.camFov = C.FOV_BASE;
    this.camLookSlope = 0;
    this.camModeIndex = 0;
    this.shakeAmp = 0;
    this.titleAngle = 0;

    this.isSnowMap = this.mapDef.theme === 'snow';
    this.textures = {
      asphalt: this.isSnowMap ? createSnowRoadTextures() : createAsphaltTextures(),
      grass: createGrassTexture(),
      concrete: createConcreteTexture(),
      checkered: createCheckeredTexture(),
      contactShadow: createContactShadowTexture(),
      smoke: createSmokeTexture(),
      chevron: createChevronTexture(),
      snowFrost: this.isSnowMap ? createSnowFrostTexture() : null,
      banner: createBannerTexture(this.mapDef.bannerLeft, this.mapDef.bannerRight),
    };

    this._buildSkyAndLighting();
    this._buildDisplacedTerrainAndWater();
    this._buildTrackMeshes();
    this._buildStartGantryAndGrandstand();
    this._buildEnvironmentProps();
    this._buildCheckpointGate();
    this._buildVFXPools();
    this._buildAtmosphereMotes();

    this.carMeshes = new Map();
    this.animTime = 0;
    this.glbTemplate = null;
    this._loadApexGtrModel();
    this.resize();
  }

  _loadApexGtrModel() {
    // Cache parsed GLTF scene globally across map/quality switches
    if (RacingRenderer3D._cachedApexGtr) {
      this.glbTemplate = RacingRenderer3D._cachedApexGtr;
      this._upgradeAllCarsToGlb();
      return;
    }
    const loader = new GLTFLoader();
    loader.load(
      './assets/apex_gtr.glb',
      (gltf) => {
        const scene = gltf.scene;
        // Rotate +90° around Y so GLB +X front faces Three.js -Z forward!
        scene.rotation.y = Math.PI / 2;
        scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(scene);
        const center = box.getCenter(new THREE.Vector3());
        // Center X/Z, sit tires flush on y = 0
        scene.position.set(-center.x, -box.min.y, -center.z);
        // Flag geometries as shared so map/quality switches never dispose cached GLB buffers
        scene.traverse((c) => {
          if (c.isMesh && c.geometry) c.geometry.userData.shared = true;
        });
        RacingRenderer3D._cachedApexGtr = scene;
        this.glbTemplate = scene;
        this._upgradeAllCarsToGlb();
      },
      undefined,
      (err) => {
        console.warn('Could not load assets/apex_gtr.glb, keeping procedural fallback:', err);
      }
    );
  }

  _upgradeAllCarsToGlb() {
    if (this.disposed || !this.glbTemplate) return;
    const cars = Array.from(this.carMeshes.keys());
    for (const car of cars) {
      const oldRec = this.carMeshes.get(car);
      if (oldRec && !oldRec.isGlb) {
        this.scene.remove(oldRec.root);
        this.carMeshes.delete(car);
        this.createCarMesh(car);
      }
    }
  }

  _buildSkyAndLighting() {
    const md = this.mapDef;
    const sunDir = new THREE.Vector3(...md.sunPos).normalize();
    this.sunDir = sunDir;

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: sunDir },
        uTime: { value: 0 },
        uZenith: { value: new THREE.Color(md.zenith) },
        uHorizon: { value: new THREE.Color(md.horizon) },
        uGround: { value: new THREE.Color(md.groundFog) },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        varying vec3 vWorldDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0,0.0)), hash(i + vec2(1.0,0.0)), u.x),
            mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0,1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
          return v;
        }
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.56));
          if (d.y < 0.0) col = mix(uHorizon, uGround, clamp(-d.y * 4.5, 0.0, 1.0));

          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.88, 0.65) * pow(sunDot, 10.0) * 0.32;
          col += vec3(1.0, 0.96, 0.86) * smoothstep(0.996, 0.9993, sunDot) * 1.4;

          if (d.y > 0.035) {
            vec2 uv = d.xz / (d.y + 0.14) * 1.55 + vec2(uTime * 0.011, uTime * 0.004);
            float c = fbm(uv);
            float cloud = smoothstep(0.49, 0.77, c) * smoothstep(0.035, 0.22, d.y);
            vec3 cloudCol = mix(uHorizon * 0.96 + vec3(0.08), vec3(1.0, 0.98, 0.94), pow(sunDot, 2.2) * 0.65 + 0.35);
            col = mix(col, cloudCol, cloud * 0.8);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 20), this.skyMat));

    // Procedural PMREM environment for clearcoat car paint reflections
    if (this.preset.envMap) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      envScene.add(new THREE.Mesh(
        new THREE.SphereGeometry(20, 16, 12),
        new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: md.horizon })
      ));
      const zenithCap = new THREE.Mesh(
        new THREE.SphereGeometry(19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
        new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: md.zenith })
      );
      envScene.add(zenithCap);
      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 8, 8),
        new THREE.MeshBasicMaterial({ color: md.sunColor })
      );
      sunOrb.position.copy(sunDir).multiplyScalar(15);
      envScene.add(sunOrb);
      const gCard = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 40),
        new THREE.MeshBasicMaterial({ color: md.terrainBase })
      );
      gCard.rotation.x = -Math.PI / 2;
      gCard.position.y = -4;
      envScene.add(gCard);
      const rt = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = rt.texture;
      pmrem.dispose();
    }

    this.hemiLight = new THREE.HemisphereLight(md.hemiSky, md.hemiGround, md.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(md.sunColor, md.sunIntensity);
    this.sunLight.position.copy(sunDir).multiplyScalar(220);
    if (this.preset.shadows) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(this.preset.shadowSize, this.preset.shadowSize);
      const r = 105;
      this.sunLight.shadow.camera.left = -r;
      this.sunLight.shadow.camera.right = r;
      this.sunLight.shadow.camera.top = r;
      this.sunLight.shadow.camera.bottom = -r;
      this.sunLight.shadow.camera.near = 25;
      this.sunLight.shadow.camera.far = 480;
      this.sunLight.shadow.bias = -0.0006;
      this.sunLight.shadow.normalBias = 0.05;
      this.sunLight.shadow.radius = 2.6;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rim = new THREE.DirectionalLight(md.horizon, 0.45);
    rim.position.copy(sunDir).multiplyScalar(-140);
    rim.position.y = 70;
    this.scene.add(rim);
  }

  _buildDisplacedTerrainAndWater() {
    const md = this.mapDef;
    const segs = this.preset.terrainSegs;
    const size = 2400;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(md.terrainBase);
    const cHill = new THREE.Color(md.terrainHill);
    const cRock = new THREE.Color(md.terrainRock);
    const cPeak = new THREE.Color(md.terrainPeak);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);

      let y = 0;
      if (md.hasWater) {
        // Coastal GP: gentle beaches inside, sculpted island cliffs far outside
        const n = fbm(x * 0.0024 + 4.2, z * 0.0024 + 1.7);
        const rim = THREE.MathUtils.smoothstep(r, 520, 880);
        const insideDip = THREE.MathUtils.smoothstep(r, 40, 180) * (1 - rim);
        y = rim * (n * 175 - 10) - (1 - rim) * (insideDip > 0.2 ? 3.8 : 0.0);
        // Keep coastline flat under track zone
        if (r < 480) y = -3.4;
      } else if (md.theme === 'snow') {
        // Ridged-multifractal jagged snow-capped alpine mountains surrounding the snowy valley!
        const blend = THREE.MathUtils.smoothstep(r, 470, 880);
        const r1 = 1.0 - Math.abs(fbm(x * 0.0022 + 3.1, z * 0.0022 + 6.7) * 2.0 - 1.0);
        const r2 = 1.0 - Math.abs(fbm(x * 0.0052 + 8.4, z * 0.0052 + 1.9) * 2.0 - 1.0);
        const peak = Math.pow(r1, 1.5) * 320 + Math.pow(r2, 1.4) * 75;
        y = blend * Math.max(0, peak);
        // Subtle rolling snow drifts inside valley
        if (r > 390 && r <= 470) y += (fbm(x * 0.015, z * 0.015) - 0.35) * 5.0 * THREE.MathUtils.smoothstep(r, 390, 470);
      } else {
        // Sky Circuit / Canyon Touge: flat playable floor under track, dramatic fBM mountain ring outside!
        const blend = THREE.MathUtils.smoothstep(r, 500, 920);
        const n1 = fbm(x * 0.0025 + 7.1, z * 0.0025 + 3.4);
        const n2 = fbm(x * 0.006 + 1.3, z * 0.006 + 8.9);
        const ridge = Math.pow(n1, 1.35) * 210 + (n2 - 0.5) * 42;
        y = blend * Math.max(0, ridge);
      }

      pos.setY(i, y);

      // Biome vertex coloring (elevation + ridged alpine rock/snow!)
      if (md.theme === 'snow') {
        const slopeNoise = valueNoise(x * 0.014, z * 0.014);
        if (y < 18) tmp.copy(cBase).lerp(cHill, slopeNoise * 0.55);
        else if (y < 95 && slopeNoise > 0.42) tmp.copy(cRock).lerp(cPeak, (y - 18) / 140);
        else tmp.copy(cRock).lerp(cPeak, THREE.MathUtils.clamp((y - 25) / 140 + slopeNoise * 0.35, 0.25, 1));
      } else {
        const hNorm = THREE.MathUtils.clamp((y + 4) / 145, 0, 1);
        if (hNorm < 0.24) tmp.copy(cBase).lerp(cHill, hNorm / 0.24);
        else if (hNorm < 0.68) tmp.copy(cHill).lerp(cRock, (hNorm - 0.24) / 0.44);
        else tmp.copy(cRock).lerp(cPeak, (hNorm - 0.68) / 0.32);
      }

      // Subtle AO crevice shading
      const ao = 0.88 + 0.14 * valueNoise(x * 0.02, z * 0.02);
      colors[i * 3] = tmp.r * ao;
      colors[i * 3 + 1] = tmp.g * ao;
      colors[i * 3 + 2] = tmp.b * ao;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures.grass,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: false,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Animated GLSL Ocean Water Shader for Coastal GP!
    if (md.hasWater) {
      this.waterMat = new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uSunDir: { value: this.sunDir },
          uSunCol: { value: new THREE.Color(md.sunColor) },
          uDeep: { value: new THREE.Color(0x0b4f6c) },
          uShallow: { value: new THREE.Color(0x1b9aaa) },
          uHorizon: { value: new THREE.Color(md.horizon) },
        },
        vertexShader: `
          uniform float uTime;
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            wp.y += sin(wp.x * 0.03 + uTime * 1.4) * 0.28 + cos(wp.z * 0.035 + uTime * 1.1) * 0.24;
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uSunDir;
          uniform vec3 uSunCol;
          uniform vec3 uDeep;
          uniform vec3 uShallow;
          uniform vec3 uHorizon;
          varying vec3 vWorldPos;

          void main() {
            vec2 p = vWorldPos.xz;
            float w1 = sin(p.x * 0.08 + uTime * 1.8) * cos(p.y * 0.06 - uTime * 1.3);
            float w2 = sin(p.x * 0.16 - uTime * 2.2 + p.y * 0.12);
            vec3 N = normalize(vec3((w1 + w2 * 0.5) * 0.08, 1.0, (w1 - w2 * 0.4) * 0.08));
            vec3 V = normalize(cameraPosition - vWorldPos);
            float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
            vec3 waterCol = mix(uDeep, uShallow, 0.35 + w1 * 0.18);
            vec3 col = mix(waterCol, uHorizon, fresnel * 0.72);

            // Sparkling sun specular glints
            vec3 H = normalize(normalize(uSunDir) + V);
            float spec = pow(max(dot(N, H), 0.0), 96.0);
            col += uSunCol * spec * 1.6;

            // Gentle aerial distance haze
            float dist = length(cameraPosition - vWorldPos);
            float fog = 1.0 - exp(-dist * dist * 0.00000055);
            col = mix(col, uHorizon, clamp(fog, 0.0, 1.0));

            gl_FragColor = vec4(col, 0.90);
          }
        `,
      });
      const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 40, 40), this.waterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.y = md.waterLevel;
      this.scene.add(water);
    }

    // Perimeter fence on Sky Circuit only (keeps open coastal/canyon horizons clean)
    if (this.track.mapId === 'sky') {
      const fenceMat = new THREE.MeshStandardMaterial({ color: 0xb79060, roughness: 0.85 });
      const e = C.HALF_MAP - 2;
      for (const [x, y, z, sx, sy, sz] of [
        [0, 1.6, -e, C.MAP_SIZE, 3.2, 1.5],
        [0, 1.6, e, C.MAP_SIZE, 3.2, 1.5],
        [e, 1.6, 0, 1.5, 3.2, C.MAP_SIZE],
        [-e, 1.6, 0, 1.5, 3.2, C.MAP_SIZE],
      ]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), fenceMat);
        m.position.set(x, y, z);
        this.scene.add(m);
      }
    }
  }

  _buildTrackMeshes() {
    const tr = this.track;
    const N = tr.N;
    const ys = tr.ys;
    const lift = C.ROAD_LIFT;
    const h = C.HALF_TRACK;
    const kw = C.KERB_WIDTH;
    const inner = C.WALL_OFFSET;
    const outer = C.WALL_OFFSET + C.WALL_THICKNESS;
    const H = C.WALL_HEIGHT;

    // 1. PBR asphalt ribbon with bump map & roughness map
    {
      const pos = [], nor = [], uv = [];
      let vAcc = 0;
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        const [ax, az] = tr.edge(i, -h);
        const [bx, bz] = tr.edge(i, h);
        const [cx, cz] = tr.edge(j, h);
        const [dx, dz] = tr.edge(j, -h);
        const vNext = vAcc + tr.spacing / 24.0;
        pushQuad(pos, nor, uv, [ax, ys[i] + lift, az], [bx, ys[i] + lift, bz], [cx, ys[j] + lift, cz], [dx, ys[j] + lift, dz], 0, vAcc, 1, vNext);
        vAcc = vNext;
      }
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.asphalt.map,
        bumpMap: this.textures.asphalt.bumpMap,
        bumpScale: this.isSnowMap ? 0.16 : 0.08,
        roughnessMap: this.textures.asphalt.roughnessMap,
        roughness: this.isSnowMap ? 0.92 : 0.84,
        metalness: this.isSnowMap ? 0.18 : 0.1,
        side: THREE.DoubleSide,
      });
      const roadMesh = new THREE.Mesh(makeBufferGeom(pos, nor, uv), mat);
      roadMesh.receiveShadow = true;
      this.scene.add(roadMesh);
    }

    // 2. Red/White FIA kerbs
    {
      const rPos = [], rNor = [], rUv = [];
      const wPos = [], wNor = [], wUv = [];
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        const yi = ys[i] + lift + 0.04;
        const yj = ys[j] + lift + 0.04;
        const isRed = i % 2 === 0;
        const p = isRed ? rPos : wPos;
        const n = isRed ? rNor : wNor;
        const u = isRed ? rUv : wUv;
        for (const [oa, ob] of [[-h - kw, -h], [h, h + kw]]) {
          const [ax, az] = tr.edge(i, oa);
          const [bx, bz] = tr.edge(i, ob);
          const [cx, cz] = tr.edge(j, ob);
          const [dx, dz] = tr.edge(j, oa);
          pushQuad(p, n, u, [ax, yi, az], [bx, yi, bz], [cx, yj, cz], [dx, yj, dz]);
        }
      }
      const redMesh = new THREE.Mesh(
        makeBufferGeom(rPos, rNor, rUv),
        new THREE.MeshStandardMaterial({ color: this.isSnowMap ? 0xdde5ee : 0xd92b2b, roughness: this.isSnowMap ? 0.96 : 0.6, side: THREE.DoubleSide })
      );
      const whiteMesh = new THREE.Mesh(
        makeBufferGeom(wPos, wNor, wUv),
        new THREE.MeshStandardMaterial({ color: this.isSnowMap ? 0xf2f6fa : 0xf4f6f9, roughness: this.isSnowMap ? 0.96 : 0.6, side: THREE.DoubleSide })
      );
      redMesh.receiveShadow = true; whiteMesh.receiveShadow = true;
      this.scene.add(redMesh, whiteMesh);
    }

    // 3. Guardrails + concrete deck facades + accent stripes
    {
      const wPos = [], wNor = [], wUv = [];
      const capPos = [], capNor = [], capUv = [];
      const deckPos = [], deckNor = [], deckUv = [];
      const underPos = [], underNor = [], underUv = [];
      const stripePos = [], stripeNor = [], stripeUv = [];

      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        const yi = ys[i] + lift;
        const yj = ys[j] + lift;
        const bi = tr.deckBottom(i);
        const bj = tr.deckBottom(j);
        const u0 = i * 0.5, u1 = u0 + 0.5;

        for (const side of [-1, 1]) {
          const [ix0, iz0] = tr.edge(i, side * inner);
          const [ix1, iz1] = tr.edge(j, side * inner);
          const [ox0, oz0] = tr.edge(i, side * outer);
          const [ox1, oz1] = tr.edge(j, side * outer);

          if (side === -1) {
            pushQuad(wPos, wNor, wUv, [ix0, yi, iz0], [ix0, yi + H, iz0], [ix1, yj + H, iz1], [ix1, yj, iz1], u0, 0, u1, 1);
          } else {
            pushQuad(wPos, wNor, wUv, [ix1, yj, iz1], [ix1, yj + H, iz1], [ix0, yi + H, iz0], [ix0, yi, iz0], u0, 0, u1, 1);
          }
          if (i % 6 < 3 && Math.max(ys[i], ys[j]) >= 10) {
            const offIn = side * (inner - 0.04);
            const [sx0, sz0] = tr.edge(i, offIn);
            const [sx1, sz1] = tr.edge(j, offIn);
            pushQuad(stripePos, stripeNor, stripeUv, [sx0, yi + H - 0.36, sz0], [sx0, yi + H, sz0], [sx1, yj + H, sz1], [sx1, yj + H - 0.36, sz1]);
          }
          pushQuad(capPos, capNor, capUv, [ix0, yi + H, iz0], [ox0, yi + H, oz0], [ox1, yj + H, oz1], [ix1, yj + H, iz1], u0, 0, u1, 1);
          pushQuad(deckPos, deckNor, deckUv, [ox0, bi, oz0], [ox0, yi + H, oz0], [ox1, yj + H, oz1], [ox1, bj, oz1], u0, 0, u1, 1);
        }

      if (Math.max(ys[i], ys[j]) >= 14.0 && i % 2 === 0) {
        // Guardrail vertical steel support posts on elevated decks
        for (const side of [-1, 1]) {
          const off = side * (outer - 0.12);
          const [px0, pz0] = tr.edge(i, off);
          const [px1, pz1] = tr.edge(i, side * (outer + 0.16));
          pushQuad(capPos, capNor, capUv, [px0, yi + H, pz0], [px0, yi + H + 1.15, pz0], [px1, yi + H + 1.15, pz1], [px1, yi + H, pz1]);
        }
      }

      if (Math.max(ys[i], ys[j]) > 1.0) {
          const [lx0, lz0] = tr.edge(i, -outer);
          const [rx0, rz0] = tr.edge(i, outer);
          const [lx1, lz1] = tr.edge(j, -outer);
          const [rx1, rz1] = tr.edge(j, outer);
          pushQuad(underPos, underNor, underUv, [lx0, bi, lz0], [rx0, bi, rz0], [rx1, bj, rz1], [lx1, bj, lz1]);
        }
      }

      const wallsMesh = new THREE.Mesh(
        makeBufferGeom(wPos, wNor, wUv),
        this.isSnowMap
          ? new THREE.MeshStandardMaterial({ color: 0xe6edf4, roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide })
          : new THREE.MeshStandardMaterial({ map: this.textures.concrete, roughness: 0.78, metalness: 0.06, side: THREE.DoubleSide })
      );
      wallsMesh.receiveShadow = true; wallsMesh.castShadow = this.preset.shadows;
      const capMesh = new THREE.Mesh(
        makeBufferGeom(capPos, capNor, capUv),
        new THREE.MeshStandardMaterial({ color: this.isSnowMap ? 0xf6f9fc : 0x8b95a5, roughness: this.isSnowMap ? 0.95 : 0.4, metalness: this.isSnowMap ? 0.0 : 0.52, side: THREE.DoubleSide })
      );
      const deckMesh = new THREE.Mesh(
        makeBufferGeom(deckPos, deckNor, deckUv),
        this.isSnowMap
          ? new THREE.MeshStandardMaterial({ color: 0xd5dfe9, roughness: 0.95, side: THREE.DoubleSide })
          : new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: 0xc2cad6, roughness: 0.82, side: THREE.DoubleSide })
      );
      deckMesh.castShadow = this.preset.shadows; deckMesh.receiveShadow = true;
      const underMesh = new THREE.Mesh(makeBufferGeom(underPos, underNor, underUv), new THREE.MeshStandardMaterial({ color: 0x5c6472, roughness: 0.92, side: THREE.DoubleSide }));
      const stripeMesh = new THREE.Mesh(makeBufferGeom(stripePos, stripeNor, stripeUv), new THREE.MeshStandardMaterial({ color: this.mapDef.accentWall, roughness: 0.45, side: THREE.DoubleSide }));

      this.scene.add(wallsMesh, capMesh, deckMesh, underMesh, stripeMesh);
    }

    // 4. Support pillars (instanced)
    {
      const pList = [], bList = [];
      const baseFloor = this.mapDef.hasWater ? this.mapDef.waterLevel - 2.0 : 0.0;
      for (let i = 0; i < N; i += C.PILLAR_STEP) {
        const y = ys[i];
        if (y < C.PILLAR_MIN_Y) continue;
        const [x, z] = tr.points[i];
        if (tr.blockedBelow(i, x, z, y)) continue;
        const deckBottom = y + lift - C.DECK_THICK;
        const colH = Math.max(0.2, deckBottom - baseFloor - 0.5);
        const hRad = (-tr.headings[i] * Math.PI) / 180;
        pList.push({ x, y: baseFloor + colH / 2, z: -z, sx: C.PILLAR_WIDTH, sy: colH, sz: C.PILLAR_WIDTH, rotY: hRad });
        bList.push({ x, y: deckBottom - 0.45, z: -z, sx: C.PILLAR_BEAM_W, sy: 1.0, sz: 3.6, rotY: hRad });
      }
      if (pList.length) {
        const dummy = new THREE.Object3D();
        const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.54, 0.62, 1, 8), new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: 0xcbd2dd, roughness: 0.8 }), pList.length);
        const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8892a2, roughness: 0.72, metalness: 0.14 }), bList.length);
        pm.castShadow = this.preset.shadows; pm.receiveShadow = true;
        bm.castShadow = this.preset.shadows; bm.receiveShadow = true;
        pList.forEach((p, idx) => {
          dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rotY, 0); dummy.scale.set(p.sx, p.sy, p.sz); dummy.updateMatrix();
          pm.setMatrixAt(idx, dummy.matrix);
        });
        bList.forEach((p, idx) => {
          dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rotY, 0); dummy.scale.set(p.sx, p.sy, p.sz); dummy.updateMatrix();
          bm.setMatrixAt(idx, dummy.matrix);
        });
        pm.instanceMatrix.needsUpdate = true; bm.instanceMatrix.needsUpdate = true;
        this.scene.add(pm, bm);
      }
    }

    // 5. Start/Finish checkered strip + 2x4 starting grid boxes
    {
      const [px, pz] = tr.points[0];
      const hRad = (-tr.headings[0] * Math.PI) / 180;
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(C.TRACK_WIDTH, 4.2),
        new THREE.MeshStandardMaterial({ map: this.textures.checkered, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })
      );
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = hRad;
      strip.position.set(px, ys[0] + lift + 0.06, -pz);
      strip.receiveShadow = true;
      this.scene.add(strip);

      const boxMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      for (const [relIdx, lat] of C.GRID_SLOTS) {
        const pose = tr.poseAt(tr.wrapIdx(relIdx), lat);
        const gGroup = new THREE.Group();
        gGroup.position.set(pose.x, pose.y + 0.05, -pose.z);
        gGroup.rotation.y = (-pose.heading * Math.PI) / 180;
        const barF = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.35), boxMat);
        barF.rotation.x = -Math.PI / 2; barF.position.set(0, 0, -2.5);
        const barL = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.2), boxMat);
        barL.rotation.x = -Math.PI / 2; barL.position.set(-1.5, 0, -1.5);
        const barR = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.2), boxMat);
        barR.rotation.x = -Math.PI / 2; barR.position.set(1.5, 0, -1.5);
        gGroup.add(barF, barL, barR);
        this.scene.add(gGroup);
      }
    }
  }

  _buildStartGantryAndGrandstand() {
    const tr = this.track;
    const [p0x, p0z] = tr.points[0];
    const hRad = (-tr.headings[0] * Math.PI) / 180;
    const y0 = tr.ys[0];

    const gantry = new THREE.Group();
    gantry.position.set(p0x, y0, -p0z);
    gantry.rotation.y = hRad;

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x222936, roughness: 0.38, metalness: 0.78 });
    const span = C.WALL_OFFSET + 2.8;
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.6, 12.8, 1.8), steelMat);
      col.position.set(side * span, 6.4, 0);
      col.castShadow = this.preset.shadows;
      gantry.add(col);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.8, 2.2, 1.8), steelMat);
    cross.position.set(0, 11.6, 0);
    cross.castShadow = this.preset.shadows;
    gantry.add(cross);

    const banner = new THREE.Mesh(new THREE.BoxGeometry(span * 1.9, 2.8, 0.35), new THREE.MeshStandardMaterial({ map: this.textures.banner, roughness: 0.4 }));
    banner.position.set(0, 11.6, 1.05);
    gantry.add(banner);
    const bBack = banner.clone(); bBack.position.z = -1.05; bBack.rotation.y = Math.PI;
    gantry.add(bBack);

    this.gantryLights = [];
    const housing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.7, 0.7), steelMat);
    housing.position.set(0, 9.0, 0.9);
    gantry.add(housing);
    for (let k = 0; k < 5; k++) {
      const lm = new THREE.MeshBasicMaterial({ color: 0x20242c });
      const orb = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), lm);
      orb.position.set(-4.0 + k * 2.0, 9.0, 1.28);
      gantry.add(orb);
      this.gantryLights.push(lm);
    }
    this.scene.add(gantry);

    // Grandstand along start straight
    const stand = new THREE.Group();
    stand.position.set(p0x, y0, -p0z);
    stand.rotation.y = hRad;
    const baseOff = C.WALL_OFFSET + 6.5;
    const rng = mulberry32(77);
    const crowdPositions = [], crowdColors = [];
    const palette = [0xe84855, 0xfacd28, 0x2b82e8, 0xf4f6f9, 0xff7b29, 0x28b878, 0x8e5ce6];
    for (let r = 0; r < 5; r++) {
      const off = baseOff + r * 3.6;
      const hgt = 2.0 + r * 2.3;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(3.5, hgt, 86), new THREE.MeshStandardMaterial({ color: r % 2 === 0 ? 0xe8ecf2 : 0x3b6fc2, roughness: 0.72 }));
      tier.position.set(off, hgt / 2, 0);
      tier.castShadow = this.preset.shadows; tier.receiveShadow = true;
      stand.add(tier);
      for (let k = -10; k <= 10; k++) {
        if (rng() > 0.14) {
          crowdPositions.push([off, hgt + 0.75, k * 3.9 + (rng() - 0.5) * 0.8]);
          crowdColors.push(palette[Math.floor(rng() * palette.length)]);
        }
      }
    }
    const crowdInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 1.45, 1.1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), crowdPositions.length);
    const dummy = new THREE.Object3D();
    const cObj = new THREE.Color();
    crowdPositions.forEach((p, idx) => {
      dummy.position.set(p[0], p[1], p[2]); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 0.85 + rng() * 0.35, 1); dummy.updateMatrix();
      crowdInst.setMatrixAt(idx, dummy.matrix);
      cObj.setHex(crowdColors[idx]);
      crowdInst.setColorAt(idx, cObj);
    });
    crowdInst.instanceMatrix.needsUpdate = true;
    if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
    stand.add(crowdInst);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.65, 90), new THREE.MeshStandardMaterial({ color: 0xc8322a, roughness: 0.45, metalness: 0.2 }));
    roof.position.set(baseOff + 8.5, 15.6, 0);
    roof.castShadow = this.preset.shadows;
    stand.add(roof);
    for (const sz of [-42, 0, 42]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 15.6, 8), steelMat);
      post.position.set(baseOff + 18, 7.8, sz);
      stand.add(post);
    }
    this.scene.add(stand);
  }

  _buildEnvironmentProps() {
    const tr = this.track;
    const md = this.mapDef;
    const rng = mulberry32(17);
    const dummy = new THREE.Object3D();
    const cObj = new THREE.Color();

    // Map-specific vegetation & boulders!
    const spots = [];
    let tries = 0;
    while (spots.length < this.preset.trees && tries < 5000) {
      tries++;
      const x = (rng() * 2 - 1) * (C.HALF_MAP - 22);
      const z = (rng() * 2 - 1) * (C.HALF_MAP - 22);
      if (tr.minDistToTrack(x, z) < 42) continue;
      spots.push({ x, z: -z, s: 0.85 + rng() * 0.95, rot: rng() * Math.PI * 2, tint: rng() });
    }

    if (spots.length) {
      if (md.treeStyle === 'palm') {
        // Coastal Palm Trees (curved trunks + radiating fronds!)
        const trunkGeo = new THREE.CylinderGeometry(0.32, 0.56, 11.5, 6);
        const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.92 }), spots.length);
        const frondGeo = new THREE.ConeGeometry(4.4, 2.2, 6);
        const fronds = new THREE.InstancedMesh(frondGeo, new THREE.MeshStandardMaterial({ color: 0x3b9a44, roughness: 0.78, flatShading: true }), spots.length);
        spots.forEach((t, i) => {
          dummy.position.set(t.x, 5.2 * t.s - 2.0, t.z);
          dummy.rotation.set(0.08 * (t.tint - 0.5), t.rot, 0.1 * (t.tint - 0.5));
          dummy.scale.set(t.s, t.s, t.s);
          dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);
          dummy.position.set(t.x, 11.2 * t.s - 2.0, t.z);
          dummy.scale.set(t.s * 1.15, t.s, t.s * 1.15);
          dummy.updateMatrix();
          fronds.setMatrixAt(i, dummy.matrix);
        });
        trunks.instanceMatrix.needsUpdate = true;
        fronds.instanceMatrix.needsUpdate = true;
        this.scene.add(trunks, fronds);
      } else if (md.treeStyle === 'canyon') {
        // Displaced sandstone boulders + rugged canyon pines
        const rockGeo = new THREE.DodecahedronGeometry(4.5, 1);
        const rp = rockGeo.attributes.position;
        for (let i = 0; i < rp.count; i++) {
          const n = 0.8 + 0.45 * hash2(rp.getX(i), rp.getZ(i));
          rp.setXYZ(i, rp.getX(i) * n, rp.getY(i) * n * 0.78, rp.getZ(i) * n);
        }
        rockGeo.computeVertexNormals();
        const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0xa45d3b, roughness: 0.96, flatShading: true }), Math.floor(spots.length * 0.65));
        rocks.castShadow = this.preset.shadows;
        rocks.receiveShadow = true;
        for (let i = 0; i < rocks.count; i++) {
          const t = spots[i];
          dummy.position.set(t.x, 1.8 * t.s, t.z);
          dummy.rotation.set(t.tint, t.rot, t.tint * 0.5);
          dummy.scale.set(t.s * (1 + t.tint * 0.8), t.s * 0.85, t.s);
          dummy.updateMatrix();
          rocks.setMatrixAt(i, dummy.matrix);
          cObj.setHSL(0.055, 0.48, 0.34 + t.tint * 0.14);
          rocks.setColorAt(i, cObj);
        }
        rocks.instanceMatrix.needsUpdate = true;
        if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
        this.scene.add(rocks);
      } else if (md.treeStyle === 'snow_pine') {
        // Dense Frosted Alpine Conifer Forest (dark evergreens + white snow-dusted boughs!)
        const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.78, 6.2, 6), new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.95 }), spots.length);
        const l1 = new THREE.InstancedMesh(new THREE.ConeGeometry(4.2, 8.8, 7), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), spots.length);
        const l2 = new THREE.InstancedMesh(new THREE.ConeGeometry(3.2, 7.0, 7), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), spots.length);
        const l3 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.1, 4.8, 7), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), spots.length);
        const snowCap = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 2.2, 7), new THREE.MeshStandardMaterial({ color: 0xf1f6fa, roughness: 0.95, flatShading: true }), spots.length);
        l1.castShadow = this.preset.shadows; l2.castShadow = this.preset.shadows;
        spots.forEach((t, i) => {
          const hScale = t.s * (1.0 + t.tint * 0.65);
          dummy.position.set(t.x, 2.8 * hScale, t.z); dummy.rotation.set(0, t.rot, 0); dummy.scale.set(t.s, hScale, t.s); dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);
          dummy.position.set(t.x, 7.5 * hScale, t.z); dummy.updateMatrix(); l1.setMatrixAt(i, dummy.matrix);
          dummy.position.set(t.x, 12.2 * hScale, t.z); dummy.updateMatrix(); l2.setMatrixAt(i, dummy.matrix);
          dummy.position.set(t.x, 16.0 * hScale, t.z); dummy.updateMatrix(); l3.setMatrixAt(i, dummy.matrix);
          dummy.position.set(t.x, 17.6 * hScale, t.z); dummy.updateMatrix(); snowCap.setMatrixAt(i, dummy.matrix);
          cObj.setHSL(0.36, 0.24, 0.14 + t.tint * 0.08); l1.setColorAt(i, cObj);
          cObj.setHSL(0.35, 0.22, 0.18 + t.tint * 0.08); l2.setColorAt(i, cObj);
          cObj.setHSL(0.34, 0.18, 0.24 + t.tint * 0.10); l3.setColorAt(i, cObj);
        });
        [trunks, l1, l2, l3, snowCap].forEach((m) => {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
          this.scene.add(m);
        });
        // Add scattered snow-dusted boulders right beside the snowbanks!
        const rockGeo = new THREE.DodecahedronGeometry(3.2, 1);
        const rp = rockGeo.attributes.position;
        for (let i = 0; i < rp.count; i++) {
          const n = 0.8 + 0.4 * hash2(rp.getX(i), rp.getZ(i));
          rp.setXYZ(i, rp.getX(i) * n, rp.getY(i) * n * 0.7, rp.getZ(i) * n);
        }
        rockGeo.computeVertexNormals();
        const bCount = Math.min(48, Math.floor(spots.length * 0.25));
        const boulders = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x626b75, roughness: 0.94, flatShading: true }), bCount);
        for (let i = 0; i < bCount; i++) {
          const t = spots[i];
          dummy.position.set(t.x * 0.96, 1.0 * t.s, t.z * 0.96); dummy.rotation.set(t.tint, t.rot, 0); dummy.scale.setScalar(t.s * 0.9); dummy.updateMatrix();
          boulders.setMatrixAt(i, dummy.matrix);
        }
        boulders.instanceMatrix.needsUpdate = true;
        this.scene.add(boulders);
      } else {
        // Lush multi-tier conifers
        const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.75, 5.0, 6), new THREE.MeshStandardMaterial({ color: 0x6b492f, roughness: 0.95 }), spots.length);
        const l1 = new THREE.InstancedMesh(new THREE.ConeGeometry(3.8, 7.2, 7), new THREE.MeshStandardMaterial({ roughness: 0.84, flatShading: true }), spots.length);
        const l2 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.7, 5.6, 7), new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true }), spots.length);
        const l3 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.6, 3.8, 7), new THREE.MeshStandardMaterial({ roughness: 0.80, flatShading: true }), spots.length);
        l1.castShadow = this.preset.shadows; l2.castShadow = this.preset.shadows;
        spots.forEach((t, i) => {
          dummy.position.set(t.x, 2.5 * t.s, t.z); dummy.rotation.set(0, t.rot, 0); dummy.scale.setScalar(t.s); dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);
          dummy.position.set(t.x, 6.8 * t.s, t.z); dummy.updateMatrix(); l1.setMatrixAt(i, dummy.matrix);
          dummy.position.set(t.x, 10.6 * t.s, t.z); dummy.updateMatrix(); l2.setMatrixAt(i, dummy.matrix);
          dummy.position.set(t.x, 13.4 * t.s, t.z); dummy.updateMatrix(); l3.setMatrixAt(i, dummy.matrix);
          cObj.setHSL(0.32 + (t.tint - 0.5) * 0.05, 0.48, 0.25 + t.tint * 0.12); l1.setColorAt(i, cObj);
          cObj.setHSL(0.31 + (t.tint - 0.5) * 0.05, 0.50, 0.33 + t.tint * 0.12); l2.setColorAt(i, cObj);
          cObj.setHSL(0.30 + (t.tint - 0.5) * 0.05, 0.52, 0.40 + t.tint * 0.12); l3.setColorAt(i, cObj);
        });
        [trunks, l1, l2, l3].forEach((m) => {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
          this.scene.add(m);
        });
      }
    }

    // Trackside speed pylons
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x333c4c, roughness: 0.48, metalness: 0.65 });
    const blueLamp = new THREE.MeshBasicMaterial({ color: 0x3c9aff });
    const goldLamp = new THREE.MeshBasicMaterial({ color: 0xffc830 });
    const poleList = [];
    for (let i = 0; i < tr.N; i += 6) {
      const [x, z] = tr.points[i];
      const [nx, nz] = tr.normals[i];
      const y = tr.ys[i];
      for (const side of [-1, 1]) {
        const off = y < 1.5 ? side * (C.WALL_OFFSET + 5.2) : side * (C.WALL_OFFSET + C.WALL_THICKNESS * 0.5);
        const baseY = y < 1.5 ? 0 : y + C.ROAD_LIFT + C.WALL_HEIGHT;
        const hgt = y < 1.5 ? 5.4 : 2.6;
        poleList.push({ x: x + nx * off, y: baseY + hgt / 2, z: -(z + nz * off), hgt, isBlue: Math.floor(i / 6) % 2 === 0 });
      }
    }
    if (poleList.length) {
      const poles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 1, 0.42), poleMat, poleList.length);
      poleList.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, p.hgt, 1); dummy.updateMatrix();
        poles.setMatrixAt(idx, dummy.matrix);
      });
      poles.instanceMatrix.needsUpdate = true;
      this.scene.add(poles);

      const capGeo = new THREE.BoxGeometry(0.75, 0.55, 0.75);
      for (const [list, mat] of [[poleList.filter((p) => p.isBlue), blueLamp], [poleList.filter((p) => !p.isBlue), goldLamp]]) {
        if (!list.length) continue;
        const cm = new THREE.InstancedMesh(capGeo, mat, list.length);
        list.forEach((p, i) => {
          dummy.position.set(p.x, p.y + p.hgt / 2 + 0.25, p.z); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
          cm.setMatrixAt(i, dummy.matrix);
        });
        cm.instanceMatrix.needsUpdate = true;
        this.scene.add(cm);
      }
    }

    // Corner chevron boards
    const chevMat = new THREE.MeshStandardMaterial({ map: this.textures.chevron, roughness: 0.42, side: THREE.DoubleSide });
    const chevGeo = new THREE.PlaneGeometry(5.5, 2.2);
    for (let i = 0; i < tr.N; i += 3) {
      const k = tr.curvature[i];
      if (Math.abs(k) < 0.011) continue;
      const outside = k > 0 ? -1 : 1;
      const [bx, bz] = tr.edge(i, outside * (C.WALL_OFFSET + C.WALL_THICKNESS + 0.4));
      const board = new THREE.Mesh(chevGeo, chevMat);
      board.position.set(bx, tr.ys[i] + C.ROAD_LIFT + C.WALL_HEIGHT + 1.3, -bz);
      board.rotation.y = (-tr.headings[i] * Math.PI) / 180 + (outside < 0 ? 0.25 : -0.25);
      this.scene.add(board);
    }

    // Authentic green Indonesian toll-road overhead signboards around each circuit!
    const signLabels = [
      ['TIKUNGAN', 'CHECKPOINT', '300 m'],
      ['RAMP NAIK', 'PUNCAK', '500 m'],
      ['TURUNAN', 'START / FINISH', '400 m'],
    ];
    const signSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
    signLabels.forEach(([lTxt, rTxt, dTxt], sIdx) => {
      const idx = Math.floor(((sIdx + 1) * tr.N) / (signLabels.length + 1));
      const [sx, sz] = tr.points[idx];
      const sy = tr.ys[idx];
      const sg = new THREE.Group();
      sg.position.set(sx, sy, -sz);
      sg.rotation.y = (-tr.headings[idx] * Math.PI) / 180;
      const span = C.WALL_OFFSET + 2.4;
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 11.2, 0.95), signSteel);
        leg.position.set(side * span, 5.6, 0);
        sg.add(leg);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.0, 0.9, 0.9), signSteel);
      beam.position.set(0, 10.6, 0);
      sg.add(beam);
      const tex = createHighwaySignTexture(lTxt, rTxt, dTxt);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(16.5, 6.0, 0.35),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.08 })
      );
      board.position.set(0, 10.8, 0.55);
      sg.add(board);
      this.scene.add(sg);
    });

    // Landmark beacons / lighthouses
    for (const [tx, tz] of md.towers || []) {
      if (tr.minDistToTrack(tx, tz) < 55) continue;
      const bands = 4 + Math.floor(rng() * 4);
      const g = new THREE.Group();
      g.position.set(tx, md.hasWater ? -2.5 : 0, -tz);
      for (let k = 0; k < bands; k++) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 10, 12), new THREE.MeshStandardMaterial({ color: k % 2 === 0 ? 0xf2f4f8 : 0xe8483c, roughness: 0.5 }));
        cyl.position.y = k * 10 + 5;
        g.add(cyl);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 9.5, 4.2, 12), new THREE.MeshStandardMaterial({ color: 0xffc830, roughness: 0.3, metalness: 0.35 }));
      cap.position.y = bands * 10 + 2;
      g.add(cap);
      this.scene.add(g);
    }

    // Floating Hot Air Balloons
    this.balloons = [];
    for (const b of [
      { x: -160, y: 125, z: 180, col: 0xff5a36 },
      { x: 260, y: 142, z: -260, col: 0x1ea8f0 },
      { x: -40, y: 152, z: -120, col: 0xfacd28 },
      { x: 180, y: 132, z: 260, col: 0x9b5de5 },
    ]) {
      const bg = new THREE.Group();
      const env = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), new THREE.MeshStandardMaterial({ color: b.col, roughness: 0.52 }));
      env.scale.set(1, 1.24, 1);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(13.8, 1.1, 8, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }));
      stripe.rotation.x = Math.PI / 2;
      const basket = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 3.2), new THREE.MeshStandardMaterial({ color: 0x8a5b32, roughness: 0.9 }));
      basket.position.y = -21;
      bg.add(env, stripe, basket);
      bg.position.set(b.x, b.y, b.z);
      this.scene.add(bg);
      this.balloons.push({ mesh: bg, baseY: b.y, phase: rng() * Math.PI * 2 });
    }
  }

  _buildAtmosphereMotes() {
    if (!this.preset.motes) return;
    const count = this.preset.motes;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 260;
      positions[i * 3 + 1] = Math.random() * 45 + 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 260;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: this.mapDef.theme === 'sunset' ? 0xffe4b5 : 0xffffff,
      map: this.textures.smoke,
      size: this.isSnowMap ? 1.85 : 1.5,
      transparent: true,
      opacity: this.isSnowMap ? 0.72 : 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(geo, mat);
    this.scene.add(this.motes);
  }

  _buildCheckpointGate() {
    this.cpGate = new THREE.Group();
    const archMat = new THREE.MeshBasicMaterial({ color: 0x19d3ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const postGeo = new THREE.BoxGeometry(1.1, 10, 1.1);
    const l = new THREE.Mesh(postGeo, archMat); l.position.set(-C.HALF_TRACK - 0.5, 5, 0);
    const r = new THREE.Mesh(postGeo, archMat); r.position.set(C.HALF_TRACK + 0.5, 5, 0);
    const t = new THREE.Mesh(new THREE.BoxGeometry(C.TRACK_WIDTH + 2.2, 1.3, 1.1), archMat); t.position.set(0, 10.2, 0);
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(C.TRACK_WIDTH, 9.5), new THREE.MeshBasicMaterial({ color: 0x3ae2ff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    curtain.position.set(0, 4.8, 0);
    this.cpGate.add(l, r, t, curtain);
    this.cpGate.visible = false;
    this.scene.add(this.cpGate);
  }

  _buildVFXPools() {
    this.skidMax = this.preset.skidmarks ? 420 : 0;
    this.skidCursor = 0;
    if (this.skidMax > 0) {
      const geo = new THREE.PlaneGeometry(0.46, 1.45);
      geo.rotateX(-Math.PI / 2);
      this.skidMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0x111418, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), this.skidMax);
      this.skidMesh.frustumCulled = false;
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < this.skidMax; i++) this.skidMesh.setMatrixAt(i, zero);
      this.skidMesh.instanceMatrix.needsUpdate = true;
      this.scene.add(this.skidMesh);
    }

    this.smokePool = [];
    this.sparkPool = [];
    if (this.preset.particles) {
      const sMat = new THREE.SpriteMaterial({ map: this.textures.smoke, transparent: true, opacity: 0.48, depthWrite: false });
      for (let i = 0; i < 64; i++) {
        const sp = new THREE.Sprite(sMat.clone()); sp.visible = false;
        this.scene.add(sp);
        this.smokePool.push({ sp, life: 0, maxLife: 0.7, vx: 0, vy: 0, vz: 0 });
      }
      const spGeo = new THREE.BoxGeometry(0.22, 0.22, 0.55);
      const spMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
      for (let i = 0; i < 32; i++) {
        const m = new THREE.Mesh(spGeo, spMat); m.visible = false;
        this.scene.add(m);
        this.sparkPool.push({ m, life: 0, maxLife: 0.35, vx: 0, vy: 0, vz: 0 });
      }
    }
    this._dummy = new THREE.Object3D();
    this._skidAcc = 0;
  }

  // Load apex_gtr.glb (from D:\Coba Antigravity\coba blender) with dynamic liveries, lights & NOS flames
  createCarMesh(carPhys) {
    if (this.glbTemplate) {
      return this._createApexGtrCarMesh(carPhys);
    }
    return this._createProceduralCarMesh(carPhys);
  }

  _createApexGtrCarMesh(carPhys) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const modelClone = this.glbTemplate.clone(true);
    const scaleFactor = 1.04; // 5.0m -> crisp motorsport scale on 27m wide track
    modelClone.scale.setScalar(scaleFactor);

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: carPhys.color,
      roughness: 0.18,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.5,
    });
    const stripeMat = new THREE.MeshPhysicalMaterial({
      color: carPhys.stripeColor,
      roughness: 0.22,
      metalness: 0.22,
      clearcoat: 0.85,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xcc1818,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.2,
      roughness: 0.15,
    });

    modelClone.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = this.preset.shadows;
      child.receiveShadow = true;
      const n = (child.name || '').toLowerCase();
      const mn = (child.material?.name || '').toLowerCase();

      if (n.includes('body_shell') || n.includes('wing_endplates') || n.includes('tire_accents') || n.includes('shark_fin')) {
        child.material = paintMat;
      } else if (n.includes('livery_stripe')) {
        child.material = stripeMat;
      } else if (n.includes('taillight') || n.includes('rain_light')) {
        child.material = tailMat;
      } else if (n.includes('headlights')) {
        child.material = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xfff8dc,
          emissiveIntensity: 1.8,
          roughness: 0.08,
        });
      } else if (n.includes('canopy_glass')) {
        child.material = new THREE.MeshPhysicalMaterial({
          color: 0x162230,
          roughness: 0.05,
          metalness: 0.82,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.78,
          envMapIntensity: 1.65,
        });
      } else if (mn.includes('carbon') || mn.includes('matte_black')) {
        if (child.material) {
          child.material = child.material.clone();
          child.material.envMapIntensity = 1.1;
        }
      }
    });

    body.add(modelClone);

    // Subtle snow-frost rear crust on Snow Rally map
    if (this.isSnowMap && this.textures.snowFrost) {
      const frost = new THREE.Mesh(
        new THREE.PlaneGeometry(1.98, 0.44),
        new THREE.MeshBasicMaterial({ map: this.textures.snowFrost, transparent: true, opacity: 0.65, depthWrite: false })
      );
      frost.position.set(0, 0.44, 2.38);
      body.add(frost);
    }

    // Twin/Quad NOS exhaust flame cones aligned to apex_gtr center exhausts!
    const nosFlames = [];
    const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0x00d9ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const coneGeo = new THREE.ConeGeometry(0.11, 1.8, 10);
    coneGeo.rotateX(Math.PI / 2);
    const coreGeo = new THREE.ConeGeometry(0.055, 1.1, 8);
    coreGeo.rotateX(Math.PI / 2);

    for (const sx of [-0.24, -0.08, 0.08, 0.24]) {
      const fg = new THREE.Group();
      fg.position.set(sx, 0.46, 2.48);
      const outer = new THREE.Mesh(coneGeo, flameOuterMat); outer.position.z = 0.86;
      const inner = new THREE.Mesh(coreGeo, flameInnerMat); inner.position.z = 0.52;
      fg.add(outer, inner);
      fg.visible = false;
      body.add(fg);
      nosFlames.push(fg);
    }

    // Headlight ground pool (Sunset / Dusk / Snow)
    if (this.mapDef.theme !== 'daylight') {
      const beam = new THREE.Mesh(
        new THREE.PlaneGeometry(4.6, 12.0),
        new THREE.MeshBasicMaterial({
          map: this.textures.smoke, color: 0xfff3cc, transparent: true, opacity: 0.26,
          blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
        })
      );
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0.1, -8.2);
      root.add(beam);
    }

    // Dynamic brake-light tarmac glow + cyan NOS underglow
    const brakeGlowMat = new THREE.MeshBasicMaterial({
      map: this.textures.smoke, color: 0xff2222, transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    const brakeGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.0), brakeGlowMat);
    brakeGlow.rotation.x = -Math.PI / 2; brakeGlow.position.set(0, 0.1, 3.15);
    root.add(brakeGlow);

    const nosGlowMat = new THREE.MeshBasicMaterial({
      map: this.textures.smoke, color: 0x00d9ff, transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    const nosGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6.4), nosGlowMat);
    nosGlow.rotation.x = -Math.PI / 2; nosGlow.position.set(0, 0.09, 0.9);
    root.add(nosGlow);

    // Contact AO shadow
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 6.2),
      new THREE.MeshBasicMaterial({ map: this.textures.contactShadow, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = 0.05;
    root.add(shadowPlane);

    this.scene.add(root);
    const rec = { root, body, spinners: [], frontMounts: [], tailMat, nosFlames, brakeGlowMat, nosGlowMat, isGlb: true };
    this.carMeshes.set(carPhys, rec);
    return rec;
  }

  // Fallback procedural GT supercar shown only before apex_gtr.glb finishes loading
  _createProceduralCarMesh(carPhys) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: carPhys.color,
      roughness: 0.22,
      metalness: 0.58,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
    });
    const stripeMat = new THREE.MeshPhysicalMaterial({
      color: carPhys.stripeColor,
      roughness: 0.26,
      metalness: 0.28,
      clearcoat: 0.85,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.55, metalness: 0.38 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x162436,
      roughness: 0.06,
      metalness: 0.9,
      clearcoat: 1.0,
      envMapIntensity: 1.6,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.92 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xdce2ec, roughness: 0.2, metalness: 0.9 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35, metalness: 0.4 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfffce0 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xd42222 });

    // Lower sculpted chassis + wide rear haunches
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.5, 4.55), paintMat);
    chassis.position.set(0, 0.56, 0);
    chassis.castShadow = this.preset.shadows;
    body.add(chassis);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.34, 1.9), paintMat);
    hood.position.set(0, 0.78, -1.25);
    hood.rotation.x = 0.09;
    hood.castShadow = this.preset.shadows;
    body.add(hood);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 4.52), stripeMat);
    stripe.position.set(0, 0.86, -0.02);
    body.add(stripe);

    // Side aero skirts & mirrors
    for (const sx of [-1.05, 1.05]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 2.38), darkMat);
      pod.position.set(sx, 0.46, 0.1);
      body.add(pod);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.18), paintMat);
      mirror.position.set(sx * 0.94, 1.02, -0.68);
      body.add(mirror);
    }

    // Raked cockpit glass + roof + shark-fin antenna
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.54, 2.02), glassMat);
    cabin.position.set(0, 1.12, 0.22);
    cabin.castShadow = this.preset.shadows;
    body.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 1.42), paintMat);
    roof.position.set(0, 1.41, 0.32);
    body.add(roof);

    const rStripe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 1.44), stripeMat);
    rStripe.position.set(0, 1.47, 0.32);
    body.add(rStripe);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.34), darkMat);
    fin.position.set(0, 1.54, 0.82);
    body.add(fin);

    // Carbon splitter + diffuser + fins
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.1, 0.54), darkMat);
    splitter.position.set(0, 0.28, -2.32);
    body.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 0.38), darkMat);
    diffuser.position.set(0, 0.34, 2.24);
    body.add(diffuser);
    for (const fx of [-0.72, -0.24, 0.24, 0.72]) {
      const dfin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.3), darkMat);
      dfin.position.set(fx, 0.32, 2.4);
      body.add(dfin);
    }

    // Twin chrome exhaust pipes + twin animated NOS flame cones!
    const nosFlames = [];
    const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0x00d9ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const coneGeo = new THREE.ConeGeometry(0.16, 1.85, 10);
    coneGeo.rotateX(Math.PI / 2);
    const coreGeo = new THREE.ConeGeometry(0.08, 1.15, 8);
    coreGeo.rotateX(Math.PI / 2);

    for (const sx of [-0.54, 0.54]) {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 12), rimMat);
      ex.rotation.x = Math.PI / 2;
      ex.position.set(sx, 0.36, 2.38);
      body.add(ex);

      const fg = new THREE.Group();
      fg.position.set(sx, 0.36, 2.52);
      const outer = new THREE.Mesh(coneGeo, flameOuterMat);
      outer.position.z = 0.92;
      const inner = new THREE.Mesh(coreGeo, flameInnerMat);
      inner.position.z = 0.58;
      fg.add(outer, inner);
      fg.visible = false;
      body.add(fg);
      nosFlames.push(fg);
    }

    // Swan-neck GT wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.08, 0.58), darkMat);
    wing.position.set(0, 1.38, 2.08);
    wing.rotation.x = 0.12;
    wing.castShadow = this.preset.shadows;
    body.add(wing);
    for (const sx of [-0.62, 0.62]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.64, 0.28), darkMat);
      strut.position.set(sx, 1.06, 2.0);
      body.add(strut);
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.66), paintMat);
      endplate.position.set(sx < 0 ? -1.06 : 1.06, 1.38, 2.08);
      body.add(endplate);
    }

    // Headlights + LED rear lightbar
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.08), headMat);
      hl.position.set(sx, 0.68, -2.3);
      body.add(hl);
    }
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 0.08), tailMat);
    tailBar.position.set(0, 0.72, 2.3);
    body.add(tailBar);

    // Group B Retro Rally details: license/rally plate, mudflaps, radio antenna, snow frost crust!
    const plateTex = createRallyPlateTexture(carPhys.carNum || '56', this.isSnowMap);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.26),
      new THREE.MeshBasicMaterial({ map: plateTex })
    );
    plate.position.set(0, 0.56, 2.295);
    body.add(plate);

    for (const sx of [-0.98, 0.98]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.04), darkMat);
      flap.position.set(sx, 0.28, 1.88);
      body.add(flap);
    }

    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.48), darkMat);
    scoop.position.set(0, 1.5, -0.05);
    body.add(scoop);
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.9, 6), darkMat);
    whip.position.set(0.45, 1.82, 0.78);
    whip.rotation.x = -0.18;
    body.add(whip);

    if (this.isSnowMap && this.textures.snowFrost) {
      const frost = new THREE.Mesh(
        new THREE.PlaneGeometry(2.08, 0.52),
        new THREE.MeshBasicMaterial({ map: this.textures.snowFrost, transparent: true, opacity: 0.92, depthWrite: false })
      );
      frost.position.set(0, 0.54, 2.305);
      body.add(frost);
    }

    // Subtle headlight ground pool for Sunset & Dusk maps (Coastal GP / Canyon Touge)
    if (this.mapDef.theme !== 'daylight') {
      const beamMat = new THREE.MeshBasicMaterial({
        map: this.textures.smoke,
        color: 0xfff3cc,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 11.5), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0.1, -7.8);
      root.add(beam);
    }

    // Dynamic brake-light tarmac pool & cyan NOS underglow
    const brakeGlowMat = new THREE.MeshBasicMaterial({
      map: this.textures.smoke,
      color: 0xff2a2a,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const brakeGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.0), brakeGlowMat);
    brakeGlow.rotation.x = -Math.PI / 2;
    brakeGlow.position.set(0, 0.1, 3.2);
    root.add(brakeGlow);

    const nosGlowMat = new THREE.MeshBasicMaterial({
      map: this.textures.smoke,
      color: 0x00d9ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const nosGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 6.2), nosGlowMat);
    nosGlow.rotation.x = -Math.PI / 2;
    nosGlow.position.set(0, 0.09, 0.8);
    root.add(nosGlow);

    // Wide sculpted wheel-arch fender flares
    for (const sx of [-1.06, 1.06]) {
      for (const sz of [-1.44, 1.44]) {
        const flare = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 1.06), paintMat);
        flare.position.set(sx, 0.8, sz);
        body.add(flare);
      }
    }

    // Contact shadow blob
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.3, 6.0),
      new THREE.MeshBasicMaterial({ map: this.textures.contactShadow, transparent: true, opacity: 0.76, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.06;
    root.add(shadowPlane);

    // Wheels + rims + brake calipers
    const spinners = [], frontMounts = [];
    const wheelGeo = new THREE.CylinderGeometry(C.WHEEL_RADIUS, C.WHEEL_RADIUS, 0.38, 18); wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(C.WHEEL_RADIUS * 0.64, C.WHEEL_RADIUS * 0.64, 0.41, 12); rimGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.43, 0.08, C.WHEEL_RADIUS * 1.18);
    const calGeo = new THREE.BoxGeometry(0.18, 0.24, 0.26);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const mount = new THREE.Group();
        mount.position.set(sx * 1.06, C.WHEEL_RADIUS, sz * 1.44);
        const cal = new THREE.Mesh(calGeo, caliperMat);
        cal.position.set(sx * -0.05, 0.05, 0.14);
        mount.add(cal);

        const spinner = new THREE.Group();
        spinner.add(new THREE.Mesh(wheelGeo, tireMat));
        spinner.add(new THREE.Mesh(rimGeo, rimMat));
        for (let k = 0; k < 3; k++) {
          const sp = new THREE.Mesh(spokeGeo, rimMat);
          sp.rotation.x = (k * Math.PI) / 3;
          spinner.add(sp);
        }
        mount.add(spinner);
        root.add(mount);
        spinners.push(spinner);
        if (sz === -1) frontMounts.push(mount);
      }
    }

    this.scene.add(root);
    const rec = { root, body, spinners, frontMounts, tailMat, nosFlames, brakeGlowMat, nosGlowMat };
    this.carMeshes.set(carPhys, rec);
    return rec;
  }

  _spawnSmoke(x, y, z, vx, vz) {
    for (const p of this.smokePool) {
      if (p.life <= 0) {
        p.life = p.maxLife = 0.5 + Math.random() * 0.28;
        p.sp.position.set(x, y, z);
        p.sp.scale.setScalar(0.85);
        p.sp.material.opacity = 0.48;
        p.sp.visible = true;
        p.vx = vx * 0.12 + (Math.random() - 0.5) * 2.2;
        p.vy = 1.6 + Math.random() * 1.4;
        p.vz = vz * 0.12 + (Math.random() - 0.5) * 2.2;
        return;
      }
    }
  }

  _spawnSparks(x, y, z, count = 6) {
    let n = 0;
    for (const p of this.sparkPool) {
      if (p.life <= 0) {
        p.life = p.maxLife = 0.2 + Math.random() * 0.18;
        p.m.position.set(x, y, z);
        p.m.visible = true;
        p.vx = (Math.random() - 0.5) * 18;
        p.vy = 4 + Math.random() * 10;
        p.vz = (Math.random() - 0.5) * 18;
        if (++n >= count) return;
      }
    }
  }

  _stampSkid(x, y, z, headingRad) {
    if (!this.skidMesh) return;
    this._dummy.position.set(x, y + 0.05, z);
    this._dummy.rotation.set(0, -headingRad, 0);
    this._dummy.scale.set(1, 1, 1);
    this._dummy.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidCursor, this._dummy.matrix);
    this.skidCursor = (this.skidCursor + 1) % this.skidMax;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  updateCars(cars, dt) {
    this._skidAcc += dt;
    const emitSkid = this._skidAcc >= 0.04;
    if (emitSkid) this._skidAcc = 0;

    for (const car of cars) {
      const m = this.carMeshes.get(car) || this.createCarMesh(car);
      const hRad = (car.heading * Math.PI) / 180;

      m.root.position.set(car.px, car.py, -car.pz);
      m.root.rotation.order = 'YXZ';
      m.root.rotation.set((car.pitchDeg * Math.PI) / 180, -hRad, (-car.rollDeg * Math.PI) / 180);
      m.body.rotation.z = (-car.leanDeg * Math.PI) / 180;

      for (const sp of m.spinners) sp.rotation.x = -car.wheelSpin;
      const steerRad = (-car.steer * C.CAR_VISUAL_MAX_STEER * Math.PI) / 180;
      for (const fm of m.frontMounts) fm.rotation.y = steerRad;

      m.tailMat.color.setHex(car.isBraking ? 0xff2222 : 0x8a1414);
      if (m.tailMat.emissiveIntensity !== undefined) {
        m.tailMat.emissiveIntensity = car.isBraking ? 3.2 : 0.75;
      }
      if (m.brakeGlowMat) m.brakeGlowMat.opacity = car.isBraking ? 0.55 : 0.0;
      if (m.nosGlowMat) m.nosGlowMat.opacity = car.nosVisual * 0.5;

      // Flickering twin NOS flame cones!
      const showNos = car.nosVisual > 0.08;
      for (const fg of m.nosFlames) {
        fg.visible = showNos;
        if (showNos) {
          const flick = 0.8 + Math.random() * 0.55;
          fg.scale.set(1.0 + car.nosVisual * 0.25, 1.0 + car.nosVisual * 0.25, car.nosVisual * flick * 1.3);
        }
      }

      if ((car.driftIntensity > 0.25 || (this.isSnowMap && car.speed > 14)) && emitSkid) {
        const fx = Math.sin(hRad), fz = Math.cos(hRad);
        const rx = Math.cos(hRad), rz = -Math.sin(hRad);
        for (const side of [-0.95, 0.95]) {
          const wx = car.px - fx * 1.45 + rx * side;
          const wz = -(car.pz - fz * 1.45 + rz * side);
          if (car.driftIntensity > 0.25) this._stampSkid(wx, car.py, wz, hRad);
          const puffProb = this.isSnowMap ? Math.min(0.95, 0.45 + car.driftIntensity * 0.5) : car.driftIntensity;
          if (Math.random() < puffProb) this._spawnSmoke(wx, car.py + 0.34, wz, car.vx, -car.vz);
        }
      }

      if (car.lastHit > 5.0) {
        this._spawnSparks(car.px, car.py + 0.8, -car.pz, 6);
        if (car.isPlayer) this.shakeAmp = Math.max(this.shakeAmp, Math.min(0.65, car.lastHit * 0.025));
      }
    }

    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.sp.visible = false; continue; }
      const k = 1 - p.life / p.maxLife;
      p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt; p.sp.position.z += p.vz * dt;
      p.sp.scale.setScalar(0.85 + k * 2.4);
      p.sp.material.opacity = (1 - k) * 0.45;
    }

    for (const p of this.sparkPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      p.vy -= 28 * dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    }
  }

  updateGantryLights(state, countdownLeft) {
    if (!this.gantryLights) return;
    if (state === 'countdown') {
      const n = Math.ceil(countdownLeft);
      this.gantryLights.forEach((m, idx) => {
        if (n <= 3 && idx <= (3 - n) + 1) m.color.setHex(0xff2b2b);
        else m.color.setHex(0x20242c);
      });
    } else if (state === 'racing') {
      this.gantryLights.forEach((m) => m.color.setHex(0x22e564));
    } else {
      this.gantryLights.forEach((m) => m.color.setHex(0x20242c));
    }
  }

  updateCheckpointGate(nextCpIndex, active) {
    if (!active || nextCpIndex >= this.track.checkpoints.length) {
      this.cpGate.visible = false;
      return;
    }
    const pose = this.track.poseAt(this.track.checkpoints[nextCpIndex], 0);
    this.cpGate.visible = true;
    this.cpGate.position.set(pose.x, pose.y, -pose.z);
    this.cpGate.rotation.y = (-pose.heading * Math.PI) / 180;
  }

  snapCamera(car) {
    this.camYaw = car.heading;
    this.camFov = C.FOV_BASE;
    this.camLookSlope = car.slope;
    const mode = C.CAMERA_MODES[this.camModeIndex];
    this.camera.position.copy(this._desiredCamPos(car, mode));
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    this._lookCam(car, mode);
  }

  cycleCameraMode() {
    this.camModeIndex = (this.camModeIndex + 1) % C.CAMERA_MODES.length;
    return C.CAMERA_MODES[this.camModeIndex];
  }

  _desiredCamPos(car, mode) {
    const r = (this.camYaw * Math.PI) / 180;
    const speedRatio = Math.min(1.2, car.speed / C.CAR_MAX_SPEED);
    const dist = mode.dist + mode.pullback * speedRatio;
    const bx = -Math.sin(r), bz = Math.cos(r);
    const rise = mode.height + Math.max(0, -car.slope) * Math.max(0, dist);
    let py = car.py + rise;
    if (mode.id !== 'hood') {
      const backIdx = Math.max(0, dist) / this.track.spacing;
      py = Math.max(py, this.track.surface(car.progress - backIdx).y + C.CAM_MIN_CLEARANCE);
    }
    return new THREE.Vector3(car.px + bx * dist, py, -car.pz + bz * dist);
  }

  _lookCam(car, mode) {
    const r = (this.camYaw * Math.PI) / 180;
    const fx = Math.sin(r), fz = -Math.cos(r);
    this.camera.lookAt(car.px + fx * mode.lookAhead, car.py + mode.lookHeight + this.camLookSlope * mode.lookAhead, -car.pz + fz * mode.lookAhead);
  }

  updateCamera(car, dt, isTitleOrbit = false) {
    if (isTitleOrbit) {
      this.titleAngle += dt * 0.14;
      // Frame the open highway/circuit from behind-left of the starting grid (never blocked by grandstand roof!)
      const sway = Math.sin(this.titleAngle * 1.1) * 14;
      const r = (car.heading * Math.PI) / 180;
      const bx = -Math.sin(r), bz = Math.cos(r);
      const rx = Math.cos(r), rz = Math.sin(r);
      this.camera.position.set(
        car.px + bx * 24 + rx * (-14 + sway),
        car.py + 9.5 + Math.sin(this.titleAngle * 0.8) * 1.8,
        -car.pz + bz * 24 + rz * (-14 + sway)
      );
      this.camera.lookAt(car.px - bx * 28, car.py + 5.5, -car.pz - bz * 28);
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
      this._followSunShadow(car);
      return;
    }

    const mode = C.CAMERA_MODES[this.camModeIndex];
    const diff = C.norm180(car.heading - this.camYaw);
    const yawRate = mode.id === 'hood' ? 18 : C.CAM_YAW_LERP;
    this.camYaw = (((this.camYaw + diff * Math.min(1, yawRate * dt)) % 360) + 360) % 360;

    const desired = this._desiredCamPos(car, mode);
    if (mode.id === 'hood') this.camera.position.copy(desired);
    else {
      this.camera.position.lerp(desired, Math.min(1, C.CAM_POS_LERP * dt));
      const minY = this.track.surface(car.progress - Math.max(0, mode.dist) / this.track.spacing).y + C.CAM_MIN_CLEARANCE;
      if (this.camera.position.y < minY) this.camera.position.y = minY;
    }

    // Subtle NOS thrust micro-shake + impact shake
    const activeShake = Math.max(this.shakeAmp, car.nosVisual * 0.11);
    if (activeShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * activeShake;
      this.camera.position.y += (Math.random() - 0.5) * activeShake * 0.65;
      this.shakeAmp *= Math.exp(-10 * dt);
    }

    this.camLookSlope += (car.slope - this.camLookSlope) * Math.min(1, 4.5 * dt);
    this._lookCam(car, mode);

    // Dynamic speed + NOS punch FOV widening
    const speedRatio = Math.min(1, car.speed / C.CAR_MAX_SPEED);
    const targetFov = C.FOV_BASE + (C.FOV_MAX - C.FOV_BASE) * Math.pow(speedRatio, 1.4) + car.nosVisual * C.FOV_NOS_BONUS;
    this.camFov += (targetFov - this.camFov) * Math.min(1, C.FOV_LERP * dt);
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    this._followSunShadow(car);
    if (this.motes) {
      if (this.isSnowMap) {
        const attr = this.motes.geometry.attributes.position;
        for (let i = 0; i < attr.count; i++) {
          let y = attr.getY(i) - dt * 11.5;
          let x = attr.getX(i) + dt * 3.5;
          if (y < 0.5) { y = 46; x = (Math.random() - 0.5) * 260; }
          attr.setXY(i, x, y);
        }
        attr.needsUpdate = true;
      }
      this.motes.position.set(car.px, car.py, -car.pz);
    }
  }

  _followSunShadow(car) {
    if (!this.preset.shadows) return;
    this.sunLight.target.position.set(car.px, car.py, -car.pz);
    this.sunLight.position.set(car.px + this.sunDir.x * 200, car.py + this.sunDir.y * 200, -car.pz + this.sunDir.z * 200);
  }

  render(dt) {
    if (this.contextLost || this.disposed) return;
    this.animTime += dt;
    this.skyMat.uniforms.uTime.value = this.animTime;
    if (this.waterMat) this.waterMat.uniforms.uTime.value = this.animTime;
    if (this.balloons) {
      for (const b of this.balloons) {
        b.mesh.position.y = b.baseY + Math.sin(this.animTime * 0.45 + b.phase) * 4.5;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.preset.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.disposed = true;
    this.scene.traverse((obj) => {
      if (obj.geometry && !obj.geometry.userData?.shared) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
  }
}
