// renderer_3d.js - Upgraded Three.js 0.188 daylight motorsport renderer
// Zero-GLB procedural geometry + GLSL sky dome + PMREM reflections + instancing + skidmarks/particles

import * as THREE from 'three';
import * as C from './config.js';
import {
  createAsphaltTextures,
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

// Helper: push quad in Three.js space from original Ursina coords (automatically flips Z & fixes winding)
function pushQuad(pos, nor, uv, a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  const ax = a[0], ay = a[1], az = -a[2];
  const bx = b[0], by = b[1], bz = -b[2];
  const cx = c[0], cy = c[1], cz = -c[2];
  const dx = d[0], dy = d[1], dz = -d[2];

  // Reversed winding (a, c, b), (a, d, c) preserves outward face normal after Z-flip
  const ux = cx - ax, uy = cy - ay, uz = cz - az;
  const vx = bx - ax, vy = by - ay, vz = bz - az;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl;
  ny /= nl;
  nz /= nl;

  const verts = [
    ax, ay, az, cx, cy, cz, bx, by, bz,
    ax, ay, az, dx, dy, dz, cx, cy, cz,
  ];
  const uvs = [
    u0, v0, u1, v1, u1, v0,
    u0, v0, u0, v1, u1, v1,
  ];
  for (let i = 0; i < verts.length; i++) pos.push(verts[i]);
  for (let i = 0; i < 6; i++) nor.push(nx, ny, nz);
  for (let i = 0; i < uvs.length; i++) uv.push(uvs[i]);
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
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // r186+ safe

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(C.FOG_COLOR);
    this.scene.fog = new THREE.FogExp2(C.FOG_COLOR, C.FOG_DENSITY);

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

    this.textures = {
      asphalt: createAsphaltTextures(),
      grass: createGrassTexture(),
      concrete: createConcreteTexture(),
      checkered: createCheckeredTexture(),
      contactShadow: createContactShadowTexture(),
      smoke: createSmokeTexture(),
      chevron: createChevronTexture(),
      banner: createBannerTexture('SIRKUIT 3 TINGKAT', 'TURBO WEB'),
    };

    this._buildSkyAndLighting();
    this._buildGroundAndHills();
    this._buildTrackMeshes();
    this._buildStartGantryAndGrandstand();
    this._buildEnvironmentProps();
    this._buildCheckpointGate();
    this._buildVFXPools();

    this.carMeshes = new Map();
    this.animTime = 0;
    this.resize();
  }

  _buildSkyAndLighting() {
    // Custom GLSL atmospheric sky dome with solar disc, Mie glow, & drifting soft clouds
    const skyGeo = new THREE.SphereGeometry(1200, 32, 20);
    const sunDir = new THREE.Vector3(0.58, 0.52, -0.62).normalize();
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: sunDir },
        uTime: { value: 0 },
        uZenith: { value: new THREE.Color(0x2d7fd9) },
        uHorizon: { value: new THREE.Color(0xcceaff) },
        uGround: { value: new THREE.Color(0x88b896) },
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

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0,0.0)), hash(i + vec2(1.0,0.0)), u.x),
            mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0,1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.04;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
          if (d.y < 0.0) {
            col = mix(uHorizon, uGround, clamp(-d.y * 4.0, 0.0, 1.0));
          }

          // Sun halo + crisp solar disc
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.92, 0.72) * pow(sunDot, 12.0) * 0.25;
          col += vec3(1.0, 0.97, 0.88) * smoothstep(0.9965, 0.9992, sunDot) * 1.1;

          // Drifting soft cumulus clouds
          if (d.y > 0.04) {
            vec2 uv = d.xz / (d.y + 0.16) * 1.65 + vec2(uTime * 0.012, uTime * 0.005);
            float c = fbm(uv);
            float cloud = smoothstep(0.50, 0.76, c) * smoothstep(0.04, 0.22, d.y);
            vec3 cloudCol = mix(vec3(0.94, 0.97, 1.0), vec3(1.0, 0.99, 0.95), pow(sunDot, 3.0));
            col = mix(col, cloudCol, cloud * 0.78);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    // Procedural PMREM environment reflections (zero HDR file)
    if (this.preset.envMap) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envDome = new THREE.Mesh(
        new THREE.SphereGeometry(20, 16, 12),
        new THREE.MeshBasicMaterial({
          side: THREE.BackSide,
          color: 0x8cc6f7,
        })
      );
      envScene.add(envDome);
      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(2.5, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff3d0 })
      );
      sunOrb.position.set(12, 11, -13);
      envScene.add(sunOrb);
      const groundCard = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 40),
        new THREE.MeshBasicMaterial({ color: 0x5c8f52 })
      );
      groundCard.rotation.x = -Math.PI / 2;
      groundCard.position.y = -4;
      envScene.add(groundCard);
      const rt = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = rt.texture;
      pmrem.dispose();
    }

    // 3-piece crisp daylight lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xd9efff, 0x5e8f4f, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e3, 2.05);
    this.sunLight.position.set(140, 165, -140);
    if (this.preset.shadows) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(this.preset.shadowSize, this.preset.shadowSize);
      const r = 95;
      this.sunLight.shadow.camera.left = -r;
      this.sunLight.shadow.camera.right = r;
      this.sunLight.shadow.camera.top = r;
      this.sunLight.shadow.camera.bottom = -r;
      this.sunLight.shadow.camera.near = 20;
      this.sunLight.shadow.camera.far = 420;
      this.sunLight.shadow.bias = -0.0007;
      this.sunLight.shadow.normalBias = 0.04;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool sky rim fill from opposite angle
    const rim = new THREE.DirectionalLight(0x9ecaff, 0.45);
    rim.position.set(-120, 60, 150);
    this.scene.add(rim);
  }

  _buildGroundAndHills() {
    // Flat crisp mowed turf inside the circuit bounds (y = 0)
    const groundGeo = new THREE.PlaneGeometry(2400, 2400);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.grass,
      roughness: 0.95,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Rolling distant hills outside the map border so the horizon feels expansive
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x5d9d57,
      roughness: 0.96,
      flatShading: true,
    });
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: 0x6ea074,
      roughness: 0.98,
      flatShading: true,
    });
    const rng = mulberry32(314);
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const dist = 680 + rng() * 240;
      const radius = 140 + rng() * 140;
      const height = 45 + rng() * 115;
      const geo = new THREE.ConeGeometry(radius, height, 7 + Math.floor(rng() * 4));
      const mesh = new THREE.Mesh(geo, i % 2 === 0 ? hillMat : ridgeMat);
      mesh.position.set(Math.cos(ang) * dist, height * 0.34, Math.sin(ang) * dist);
      mesh.rotation.y = rng() * Math.PI;
      mesh.scale.set(1.3, 1.0, 0.85 + rng() * 0.5);
      this.scene.add(mesh);
    }

    // Perimeter wooden/metal boundary fence at HALF_MAP
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xb79060, roughness: 0.85 });
    const e = C.HALF_MAP - 2;
    const specs = [
      [0, 1.6, -e, C.MAP_SIZE, 3.2, 1.5],
      [0, 1.6, e, C.MAP_SIZE, 3.2, 1.5],
      [e, 1.6, 0, 1.5, 3.2, C.MAP_SIZE],
      [-e, 1.6, 0, 1.5, 3.2, C.MAP_SIZE],
    ];
    for (const [x, y, z, sx, sy, sz] of specs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), fenceMat);
      m.position.set(x, y, z);
      this.scene.add(m);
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

    // 1. Textured asphalt ribbon with continuous UV along track
    {
      const pos = [], nor = [], uv = [];
      let vAcc = 0;
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        const [ax, az] = tr.edge(i, -h);
        const [bx, bz] = tr.edge(i, h);
        const [cx, cz] = tr.edge(j, h);
        const [dx, dz] = tr.edge(j, -h);
        const yi = ys[i] + lift;
        const yj = ys[j] + lift;
        const vNext = vAcc + tr.spacing / 24.0;
        pushQuad(
          pos, nor, uv,
          [ax, yi, az], [bx, yi, bz], [cx, yj, cz], [dx, yj, dz],
          0, vAcc, 1, vNext
        );
        vAcc = vNext;
      }
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.asphalt.map,
        roughnessMap: this.textures.asphalt.roughnessMap,
        roughness: 0.86,
        metalness: 0.08,
        side: THREE.DoubleSide,
      });
      const roadMesh = new THREE.Mesh(makeBufferGeom(pos, nor, uv), mat);
      roadMesh.receiveShadow = true;
      this.scene.add(roadMesh);
    }

    // 2. Red & white FIA kerbs (separate red / white geometries -> 2 draw calls total)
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
      const redMat = new THREE.MeshStandardMaterial({ color: 0xde2e2e, roughness: 0.62, side: THREE.DoubleSide });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.62, side: THREE.DoubleSide });
      const redMesh = new THREE.Mesh(makeBufferGeom(rPos, rNor, rUv), redMat);
      const whiteMesh = new THREE.Mesh(makeBufferGeom(wPos, wNor, wUv), whiteMat);
      redMesh.receiveShadow = true;
      whiteMesh.receiveShadow = true;
      this.scene.add(redMesh, whiteMesh);
    }

    // 3. Sculpted concrete guardrails + elevated deck sides & soffits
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
        const u0 = i * 0.5;
        const u1 = u0 + 0.5;

        for (const side of [-1, 1]) {
          const [ix0, iz0] = tr.edge(i, side * inner);
          const [ix1, iz1] = tr.edge(j, side * inner);
          const [ox0, oz0] = tr.edge(i, side * outer);
          const [ox1, oz1] = tr.edge(j, side * outer);

          // Inner wall face
          if (side === -1) {
            pushQuad(wPos, wNor, wUv, [ix0, yi, iz0], [ix0, yi + H, iz0], [ix1, yj + H, iz1], [ix1, yj, iz1], u0, 0, u1, 1);
          } else {
            pushQuad(wPos, wNor, wUv, [ix1, yj, iz1], [ix1, yj + H, iz1], [ix0, yi + H, iz0], [ix0, yi, iz0], u0, 0, u1, 1);
          }
          // Subtle racing accent stripe on wall top edge (red/white alternating by tier!)
          const tierStripe = i % 6 < 3;
          if (tierStripe && maxLevelHigh(ys[i], ys[j])) {
            const sy0 = yi + H - 0.35;
            const sy1 = yj + H - 0.35;
            const offIn = side * (inner - 0.04);
            const [sx0, sz0] = tr.edge(i, offIn);
            const [sx1, sz1] = tr.edge(j, offIn);
            pushQuad(stripePos, stripeNor, stripeUv, [sx0, sy0, sz0], [sx0, yi + H, sz0], [sx1, yj + H, sz1], [sx1, sy1, sz1]);
          }

          // Top cap
          pushQuad(capPos, capNor, capUv, [ix0, yi + H, iz0], [ox0, yi + H, oz0], [ox1, yj + H, oz1], [ix1, yj + H, iz1], u0, 0, u1, 1);

          // Outer deck facade
          pushQuad(deckPos, deckNor, deckUv, [ox0, bi, oz0], [ox0, yi + H, oz0], [ox1, yj + H, oz1], [ox1, bj, oz1], u0, 0, u1, 1);
        }

        if (Math.max(ys[i], ys[j]) > 1.0) {
          const [lx0, lz0] = tr.edge(i, -outer);
          const [rx0, rz0] = tr.edge(i, outer);
          const [lx1, lz1] = tr.edge(j, -outer);
          const [rx1, rz1] = tr.edge(j, outer);
          pushQuad(underPos, underNor, underUv, [lx0, bi, lz0], [rx0, bi, rz0], [rx1, bj, rz1], [lx1, bj, lz1]);
        }
      }

      const wallMat = new THREE.MeshStandardMaterial({
        map: this.textures.concrete,
        roughness: 0.78,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });
      const capMat = new THREE.MeshStandardMaterial({ color: 0x8d96a6, roughness: 0.45, metalness: 0.45, side: THREE.DoubleSide });
      const deckMat = new THREE.MeshStandardMaterial({
        map: this.textures.concrete,
        color: 0xc5ccd8,
        roughness: 0.82,
        side: THREE.DoubleSide,
      });
      const underMat = new THREE.MeshStandardMaterial({ color: 0x626b7a, roughness: 0.9, side: THREE.DoubleSide });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xff5a20, roughness: 0.5, side: THREE.DoubleSide });

      const wallsMesh = new THREE.Mesh(makeBufferGeom(wPos, wNor, wUv), wallMat);
      wallsMesh.receiveShadow = true;
      wallsMesh.castShadow = this.preset.shadows;
      const capMesh = new THREE.Mesh(makeBufferGeom(capPos, capNor, capUv), capMat);
      const deckMesh = new THREE.Mesh(makeBufferGeom(deckPos, deckNor, deckUv), deckMat);
      deckMesh.castShadow = this.preset.shadows;
      deckMesh.receiveShadow = true;
      const underMesh = new THREE.Mesh(makeBufferGeom(underPos, underNor, underUv), underMat);
      const stripeMesh = new THREE.Mesh(makeBufferGeom(stripePos, stripeNor, stripeUv), stripeMat);

      this.scene.add(wallsMesh, capMesh, deckMesh, underMesh, stripeMesh);
    }

    // 4. Support pillars & crossbeams (instanced for minimal draw calls!)
    {
      const pillarTransforms = [];
      const beamTransforms = [];
      for (let i = 0; i < N; i += C.PILLAR_STEP) {
        const y = ys[i];
        if (y < C.PILLAR_MIN_Y) continue;
        const [x, z] = tr.points[i];
        if (tr.blockedBelow(i, x, z, y)) continue;
        const deckBottom = y + lift - C.DECK_THICK;
        const colH = Math.max(0.2, deckBottom - 0.8);
        const hRad = (-tr.headings[i] * Math.PI) / 180;
        pillarTransforms.push({ x, y: colH / 2, z: -z, sx: C.PILLAR_WIDTH, sy: colH, sz: C.PILLAR_WIDTH, rotY: hRad });
        beamTransforms.push({ x, y: deckBottom - 0.45, z: -z, sx: C.PILLAR_BEAM_W, sy: 1.0, sz: 3.6, rotY: hRad });
      }
      const dummy = new THREE.Object3D();
      const pilMat = new THREE.MeshStandardMaterial({
        map: this.textures.concrete,
        color: 0xd0d6e0,
        roughness: 0.78,
      });
      const beamMat = new THREE.MeshStandardMaterial({ color: 0x8e98a8, roughness: 0.72, metalness: 0.12 });

      if (pillarTransforms.length) {
        const pilMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.54, 0.62, 1, 8), pilMat, pillarTransforms.length);
        pilMesh.castShadow = this.preset.shadows;
        pilMesh.receiveShadow = true;
        pillarTransforms.forEach((p, idx) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.set(p.sx, p.sy, p.sz);
          dummy.updateMatrix();
          pilMesh.setMatrixAt(idx, dummy.matrix);
        });
        pilMesh.instanceMatrix.needsUpdate = true;
        this.scene.add(pilMesh);

        const beamMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), beamMat, beamTransforms.length);
        beamMesh.castShadow = this.preset.shadows;
        beamMesh.receiveShadow = true;
        beamTransforms.forEach((p, idx) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.set(p.sx, p.sy, p.sz);
          dummy.updateMatrix();
          beamMesh.setMatrixAt(idx, dummy.matrix);
        });
        beamMesh.instanceMatrix.needsUpdate = true;
        this.scene.add(beamMesh);
      }
    }

    // 5. Start/Finish checkered line decal + painted starting grid boxes
    {
      const [px, pz] = tr.points[0];
      const hRad = (-tr.headings[0] * Math.PI) / 180;
      const startMat = new THREE.MeshStandardMaterial({
        map: this.textures.checkered,
        roughness: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(C.TRACK_WIDTH, 4.0), startMat);
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = hRad;
      strip.position.set(px, ys[0] + lift + 0.06, -pz);
      strip.receiveShadow = true;
      this.scene.add(strip);

      // Starting grid bracket boxes
      const boxMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      for (const [relIdx, lat] of C.GRID_SLOTS) {
        const pose = tr.poseAt(tr.wrapIdx(relIdx), lat);
        const gGroup = new THREE.Group();
        gGroup.position.set(pose.x, pose.y + 0.05, -pose.z);
        gGroup.rotation.y = (-pose.heading * Math.PI) / 180;
        const barF = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.35), boxMat);
        barF.rotation.x = -Math.PI / 2;
        barF.position.set(0, 0, -2.5);
        const barL = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.2), boxMat);
        barL.rotation.x = -Math.PI / 2;
        barL.position.set(-1.5, 0, -1.5);
        const barR = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.2), boxMat);
        barR.rotation.x = -Math.PI / 2;
        barR.position.set(1.5, 0, -1.5);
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

    // Steel truss Start/Finish Gantry + 5-light LED countdown array
    const gantry = new THREE.Group();
    gantry.position.set(p0x, y0, -p0z);
    gantry.rotation.y = hRad;

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.4, metalness: 0.72 });
    const span = C.WALL_OFFSET + 2.8;
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.6, 12.5, 1.8), steelMat);
      col.position.set(side * span, 6.25, 0);
      col.castShadow = this.preset.shadows;
      gantry.add(col);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.8, 2.2, 1.8), steelMat);
    cross.position.set(0, 11.4, 0);
    cross.castShadow = this.preset.shadows;
    gantry.add(cross);

    const bannerMat = new THREE.MeshStandardMaterial({
      map: this.textures.banner,
      roughness: 0.42,
      metalness: 0.1,
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(span * 1.9, 2.8, 0.35), bannerMat);
    banner.position.set(0, 11.4, 1.05);
    gantry.add(banner);
    const bannerBack = banner.clone();
    bannerBack.position.z = -1.05;
    bannerBack.rotation.y = Math.PI;
    gantry.add(bannerBack);

    // 5 countdown LED lights mounted on the gantry facing the starting grid (+Z in local gantry frame)
    this.gantryLights = [];
    const housing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.7, 0.7), steelMat);
    housing.position.set(0, 8.9, 0.9);
    gantry.add(housing);
    for (let k = 0; k < 5; k++) {
      const lm = new THREE.MeshBasicMaterial({ color: 0x20242c });
      const orb = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), lm);
      orb.position.set(-4.0 + k * 2.0, 8.9, 1.28);
      gantry.add(orb);
      this.gantryLights.push(lm);
    }
    this.scene.add(gantry);

    // Tiered spectator grandstand beside the start straight
    const stand = new THREE.Group();
    stand.position.set(p0x, y0, -p0z);
    stand.rotation.y = hRad;

    const baseOff = C.WALL_OFFSET + 6.5;
    const rng = mulberry32(77);
    const crowdGeo = new THREE.BoxGeometry(1.1, 1.45, 1.1);
    const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    const crowdPositions = [];
    const crowdColors = [];
    const palette = [0xe84855, 0xfacd28, 0x2b82e8, 0xf4f6f9, 0xff7b29, 0x28b878, 0x8e5ce6];

    for (let r = 0; r < 5; r++) {
      const off = baseOff + r * 3.6;
      const hgt = 2.0 + r * 2.3;
      const tier = new THREE.Mesh(
        new THREE.BoxGeometry(3.5, hgt, 86),
        new THREE.MeshStandardMaterial({ color: r % 2 === 0 ? 0xe8ecf2 : 0x3b6fc2, roughness: 0.72 })
      );
      tier.position.set(off, hgt / 2, 0);
      tier.castShadow = this.preset.shadows;
      tier.receiveShadow = true;
      stand.add(tier);

      for (let k = -10; k <= 10; k++) {
        if (rng() > 0.14) {
          crowdPositions.push([off, hgt + 0.75, k * 3.9 + (rng() - 0.5) * 0.8]);
          crowdColors.push(palette[Math.floor(rng() * palette.length)]);
        }
      }
    }
    const crowdInst = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdPositions.length);
    const dummy = new THREE.Object3D();
    const cObj = new THREE.Color();
    crowdPositions.forEach((p, idx) => {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 0.85 + rng() * 0.35, 1);
      dummy.updateMatrix();
      crowdInst.setMatrixAt(idx, dummy.matrix);
      cObj.setHex(crowdColors[idx]);
      crowdInst.setColorAt(idx, cObj);
    });
    crowdInst.instanceMatrix.needsUpdate = true;
    if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
    stand.add(crowdInst);

    // Grandstand canopy roof
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.65, 90),
      new THREE.MeshStandardMaterial({ color: 0xd9362f, roughness: 0.45, metalness: 0.18 })
    );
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
    const rng = mulberry32(7);
    const dummy = new THREE.Object3D();
    const cObj = new THREE.Color();

    // 1. Instanced Stylized Multi-Tier Trees (zero-GLB, ~3 draw calls total!)
    const treeData = [];
    let tries = 0;
    while (treeData.length < this.preset.trees && tries < 4000) {
      tries++;
      const x = (rng() * 2 - 1) * (C.HALF_MAP - 22);
      const z = (rng() * 2 - 1) * (C.HALF_MAP - 22);
      if (tr.minDistToTrack(x, z) < 42) continue;
      treeData.push({
        x,
        z: -z,
        s: 0.85 + rng() * 0.9,
        rot: rng() * Math.PI * 2,
        tint: rng(),
      });
    }
    if (treeData.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.45, 0.72, 4.8, 6);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4d32, roughness: 0.95 });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeData.length);

      const leaf1Geo = new THREE.ConeGeometry(3.6, 7.0, 7);
      const leaf2Geo = new THREE.ConeGeometry(2.6, 5.4, 7);
      const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true });
      const leaves1 = new THREE.InstancedMesh(leaf1Geo, leafMat, treeData.length);
      const leaves2 = new THREE.InstancedMesh(leaf2Geo, leafMat, treeData.length);
      leaves1.castShadow = this.preset.shadows;
      leaves2.castShadow = this.preset.shadows;

      treeData.forEach((t, i) => {
        dummy.position.set(t.x, 2.4 * t.s, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.set(t.s, t.s, t.s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 6.8 * t.s, t.z);
        dummy.updateMatrix();
        leaves1.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 10.6 * t.s, t.z);
        dummy.updateMatrix();
        leaves2.setMatrixAt(i, dummy.matrix);

        cObj.setHSL(0.32 + (t.tint - 0.5) * 0.05, 0.48, 0.28 + t.tint * 0.14);
        leaves1.setColorAt(i, cObj);
        cObj.setHSL(0.31 + (t.tint - 0.5) * 0.05, 0.50, 0.36 + t.tint * 0.14);
        leaves2.setColorAt(i, cObj);
      });
      trunks.instanceMatrix.needsUpdate = true;
      leaves1.instanceMatrix.needsUpdate = true;
      leaves2.instanceMatrix.needsUpdate = true;
      if (leaves1.instanceColor) leaves1.instanceColor.needsUpdate = true;
      if (leaves2.instanceColor) leaves2.instanceColor.needsUpdate = true;
      this.scene.add(trunks, leaves1, leaves2);
    }

    // 2. Trackside speed reference pylons / streetlamps along all 3 vertical tiers
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.5, metalness: 0.6 });
    const blueLamp = new THREE.MeshBasicMaterial({ color: 0x3c9aff });
    const goldLamp = new THREE.MeshBasicMaterial({ color: 0xffc830 });
    const polePositions = [];
    for (let i = 0; i < tr.N; i += 6) {
      const [x, z] = tr.points[i];
      const [nx, nz] = tr.normals[i];
      const y = tr.ys[i];
      for (const side of [-1, 1]) {
        const off = y < 1.0 ? side * (C.WALL_OFFSET + 5.2) : side * (C.WALL_OFFSET + C.WALL_THICKNESS * 0.5);
        const baseY = y < 1.0 ? 0 : y + C.ROAD_LIFT + C.WALL_HEIGHT;
        const hgt = y < 1.0 ? 5.2 : 2.6;
        polePositions.push({ x: x + nx * off, y: baseY + hgt / 2, z: -(z + nz * off), hgt, isBlue: Math.floor(i / 6) % 2 === 0 });
      }
    }
    if (polePositions.length) {
      const poles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 1, 0.45), poleMat, polePositions.length);
      polePositions.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, p.hgt, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(idx, dummy.matrix);
      });
      poles.instanceMatrix.needsUpdate = true;
      this.scene.add(poles);

      const capGeo = new THREE.BoxGeometry(0.75, 0.55, 0.75);
      const blueList = polePositions.filter((p) => p.isBlue);
      const goldList = polePositions.filter((p) => !p.isBlue);
      if (blueList.length) {
        const bm = new THREE.InstancedMesh(capGeo, blueLamp, blueList.length);
        blueList.forEach((p, i) => {
          dummy.position.set(p.x, p.y + p.hgt / 2 + 0.25, p.z);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bm.setMatrixAt(i, dummy.matrix);
        });
        bm.instanceMatrix.needsUpdate = true;
        this.scene.add(bm);
      }
      if (goldList.length) {
        const gm = new THREE.InstancedMesh(capGeo, goldLamp, goldList.length);
        goldList.forEach((p, i) => {
          dummy.position.set(p.x, p.y + p.hgt / 2 + 0.25, p.z);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          gm.setMatrixAt(i, dummy.matrix);
        });
        gm.instanceMatrix.needsUpdate = true;
        this.scene.add(gm);
      }
    }

    // 3. Automatic Corner Chevron Warning Boards on sharp turns!
    const chevMat = new THREE.MeshStandardMaterial({ map: this.textures.chevron, roughness: 0.45, side: THREE.DoubleSide });
    const chevGeo = new THREE.PlaneGeometry(5.4, 2.2);
    for (let i = 0; i < tr.N; i += 3) {
      const k = tr.curvature[i];
      if (Math.abs(k) < 0.0115) continue;
      // Place on the outside of the curve
      const outside = k > 0 ? -1 : 1;
      const off = outside * (C.WALL_OFFSET + C.WALL_THICKNESS + 0.4);
      const [bx, bz] = tr.edge(i, off);
      const by = tr.ys[i] + C.ROAD_LIFT + C.WALL_HEIGHT + 1.3;
      const board = new THREE.Mesh(chevGeo, chevMat);
      board.position.set(bx, by, -bz);
      const hRad = (-tr.headings[i] * Math.PI) / 180;
      board.rotation.y = hRad + (outside < 0 ? 0.25 : -0.25);
      this.scene.add(board);
    }

    // 4. Landmark Towers (upgraded cylindrical beacons) + Wind Turbines (animated!)
    const towerCoords = [
      [-150, 60], [90, 180], [330, 60], [-380, -120],
      [350, -180], [-330, 340], [380, 330],
    ];
    for (const [tx, tz] of towerCoords) {
      if (tr.minDistToTrack(tx, tz) < 62) continue;
      const bands = 4 + Math.floor(rng() * 4);
      const g = new THREE.Group();
      g.position.set(tx, 0, -tz);
      for (let k = 0; k < bands; k++) {
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(k % 2 === 0 ? 6.8 : 7.4, k % 2 === 0 ? 7.2 : 7.8, 10, 12),
          new THREE.MeshStandardMaterial({ color: k % 2 === 0 ? 0xf2f4f8 : 0xe8483c, roughness: 0.5 })
        );
        cyl.position.y = k * 10 + 5;
        g.add(cyl);
      }
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(10.5, 9.5, 4.2, 12),
        new THREE.MeshStandardMaterial({ color: 0xffc830, roughness: 0.35, metalness: 0.3 })
      );
      cap.position.y = bands * 10 + 2;
      g.add(cap);
      this.scene.add(g);
    }

    // Animated Hot Air Balloons floating above Level 3 sky-deck for vertical scale!
    this.balloons = [];
    const bConfigs = [
      { x: -160, y: 122, z: 180, col: 0xff5a36 },
      { x: 260, y: 138, z: -260, col: 0x1ea8f0 },
      { x: -40, y: 148, z: -120, col: 0xfacd28 },
      { x: 180, y: 128, z: 260, col: 0x9b5de5 },
    ];
    for (const b of bConfigs) {
      const bg = new THREE.Group();
      const env = new THREE.Mesh(
        new THREE.SphereGeometry(14, 16, 12),
        new THREE.MeshStandardMaterial({ color: b.col, roughness: 0.55 })
      );
      env.scale.set(1, 1.24, 1);
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(13.8, 1.1, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })
      );
      stripe.rotation.x = Math.PI / 2;
      const basket = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 2.8, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x8a5b32, roughness: 0.9 })
      );
      basket.position.y = -21;
      bg.add(env, stripe, basket);
      bg.position.set(b.x, b.y, b.z);
      this.scene.add(bg);
      this.balloons.push({ mesh: bg, baseY: b.y, phase: rng() * Math.PI * 2 });
    }
  }

  _buildCheckpointGate() {
    this.cpGate = new THREE.Group();
    const archMat = new THREE.MeshBasicMaterial({
      color: 0x19d3ff,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const postGeo = new THREE.BoxGeometry(1.1, 10, 1.1);
    const leftPost = new THREE.Mesh(postGeo, archMat);
    leftPost.position.set(-C.HALF_TRACK - 0.5, 5, 0);
    const rightPost = new THREE.Mesh(postGeo, archMat);
    rightPost.position.set(C.HALF_TRACK + 0.5, 5, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(C.TRACK_WIDTH + 2.2, 1.3, 1.1), archMat);
    topBar.position.set(0, 10.2, 0);
    this.cpGate.add(leftPost, rightPost, topBar);

    const curtain = new THREE.Mesh(
      new THREE.PlaneGeometry(C.TRACK_WIDTH, 9.5),
      new THREE.MeshBasicMaterial({ color: 0x3ae2ff, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false })
    );
    curtain.position.set(0, 4.8, 0);
    this.cpGate.add(curtain);
    this.cpGate.visible = false;
    this.scene.add(this.cpGate);
  }

  _buildVFXPools() {
    // Skidmark pool (InstancedMesh laid flat on asphalt)
    this.skidMax = this.preset.skidmarks ? 320 : 0;
    this.skidCursor = 0;
    if (this.skidMax > 0) {
      const geo = new THREE.PlaneGeometry(0.46, 1.45);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x111418,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
      this.skidMesh = new THREE.InstancedMesh(geo, mat, this.skidMax);
      this.skidMesh.frustumCulled = false;
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < this.skidMax; i++) this.skidMesh.setMatrixAt(i, zero);
      this.skidMesh.instanceMatrix.needsUpdate = true;
      this.scene.add(this.skidMesh);
    }

    // Smoke & Spark particles (Sprite pool)
    this.smokePool = [];
    this.sparkPool = [];
    if (this.preset.particles) {
      const sMat = new THREE.SpriteMaterial({ map: this.textures.smoke, transparent: true, opacity: 0.5, depthWrite: false });
      for (let i = 0; i < 48; i++) {
        const sp = new THREE.Sprite(sMat.clone());
        sp.visible = false;
        this.scene.add(sp);
        this.smokePool.push({ sp, life: 0, maxLife: 0.7, vx: 0, vy: 0, vz: 0 });
      }
      const spGeo = new THREE.BoxGeometry(0.22, 0.22, 0.55);
      const spMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
      for (let i = 0; i < 24; i++) {
        const m = new THREE.Mesh(spGeo, spMat);
        m.visible = false;
        this.scene.add(m);
        this.sparkPool.push({ m, life: 0, maxLife: 0.35, vx: 0, vy: 0, vz: 0 });
      }
    }
    this._dummy = new THREE.Object3D();
    this._skidAcc = 0;
  }

  // Sculpted Zero-GLB GT Supercar (facing -Z in local frame!)
  createCarMesh(carPhys) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const paintMat = new THREE.MeshStandardMaterial({
      color: carPhys.color,
      roughness: 0.24,
      metalness: 0.52,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: carPhys.stripeColor,
      roughness: 0.3,
      metalness: 0.25,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1b1f29,
      roughness: 0.58,
      metalness: 0.35,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1d2f45,
      roughness: 0.08,
      metalness: 0.88,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.88 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.24, metalness: 0.85 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfffce0 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xd42222 });

    // Lower chassis slab
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.52, 4.5), paintMat);
    chassis.position.set(0, 0.56, 0);
    chassis.castShadow = this.preset.shadows;
    body.add(chassis);

    // Sculpted wedge hood sloping toward -Z
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.34, 1.85), paintMat);
    hood.position.set(0, 0.78, -1.25);
    hood.rotation.x = 0.08;
    hood.castShadow = this.preset.shadows;
    body.add(hood);

    // Center racing stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 4.46), stripeMat);
    stripe.position.set(0, 0.88, -0.02);
    body.add(stripe);

    // Side skirts / air-intake pods
    for (const sx of [-1.02, 1.02]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 2.3), darkMat);
      pod.position.set(sx, 0.48, 0.1);
      body.add(pod);
    }

    // Raked cockpit canopy (glass)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.54, 2.0), glassMat);
    cabin.position.set(0, 1.12, 0.22);
    cabin.castShadow = this.preset.shadows;
    body.add(cabin);

    // Roof cap
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 1.4), paintMat);
    roof.position.set(0, 1.41, 0.32);
    body.add(roof);

    // Roof stripe continuation
    const rStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 1.42), stripeMat);
    rStripe.position.set(0, 1.47, 0.32);
    body.add(rStripe);

    // Front carbon splitter & rear diffuser
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.11, 0.52), darkMat);
    splitter.position.set(0, 0.28, -2.28);
    body.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.22, 0.36), darkMat);
    diffuser.position.set(0, 0.34, 2.22);
    body.add(diffuser);

    // Twin chrome exhausts
    for (const sx of [-0.52, 0.52]) {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 10), rimMat);
      ex.rotation.x = Math.PI / 2;
      ex.position.set(sx, 0.36, 2.34);
      body.add(ex);
    }

    // Swan-neck GT rear wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.09, 0.58), darkMat);
    wing.position.set(0, 1.36, 2.06);
    wing.rotation.x = 0.12;
    wing.castShadow = this.preset.shadows;
    body.add(wing);
    for (const sx of [-0.62, 0.62]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.28), darkMat);
      strut.position.set(sx, 1.05, 1.98);
      body.add(strut);
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.64), paintMat);
      endplate.position.set(sx < 0 ? -1.04 : 1.04, 1.38, 2.06);
      body.add(endplate);
    }

    // LED headlights (front = -Z) & dynamic brake lights (rear = +Z)
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.08), headMat);
      hl.position.set(sx, 0.68, -2.27);
      body.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.08), tailMat);
      tl.position.set(sx, 0.72, 2.27);
      body.add(tl);
    }

    // Soft contact blob shadow right below car (guaranteed crisp even in Low quality!)
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 5.8),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.06;
    root.add(shadowPlane);

    // 4 sculpted multi-spoke wheels
    const spinners = [];
    const frontMounts = [];
    const wheelGeo = new THREE.CylinderGeometry(C.WHEEL_RADIUS, C.WHEEL_RADIUS, 0.36, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(C.WHEEL_RADIUS * 0.62, C.WHEEL_RADIUS * 0.62, 0.39, 10);
    rimGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.41, 0.1, C.WHEEL_RADIUS * 1.15);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) { // -1 = front (-Z), +1 = rear (+Z)
        const mount = new THREE.Group();
        mount.position.set(sx * 1.04, C.WHEEL_RADIUS, sz * 1.42);
        const spinner = new THREE.Group();
        spinner.add(new THREE.Mesh(wheelGeo, tireMat));
        spinner.add(new THREE.Mesh(rimGeo, rimMat));
        spinner.add(new THREE.Mesh(spokeGeo, rimMat));
        const spoke2 = new THREE.Mesh(spokeGeo, rimMat);
        spoke2.rotation.x = Math.PI / 2;
        spinner.add(spoke2);
        mount.add(spinner);
        root.add(mount);
        spinners.push(spinner);
        if (sz === -1) frontMounts.push(mount);
      }
    }

    this.scene.add(root);
    const record = { root, body, spinners, frontMounts, tailMat };
    this.carMeshes.set(carPhys, record);
    return record;
  }

  _spawnSmoke(x, y, z, vx, vz) {
    for (const p of this.smokePool) {
      if (p.life <= 0) {
        p.life = p.maxLife = 0.52 + Math.random() * 0.28;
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

      // Exact Z-flip transform: Ursina (px, py, pz) -> Three.js (px, py, -pz)
      m.root.position.set(car.px, car.py, -car.pz);
      m.root.rotation.order = 'YXZ';
      m.root.rotation.set(
        (car.pitchDeg * Math.PI) / 180,
        -hRad,
        (-car.rollDeg * Math.PI) / 180
      );

      // Dynamic suspension body roll lean on cornering
      m.body.rotation.z = (-car.leanDeg * Math.PI) / 180;

      // Wheels spin & front steer
      for (const sp of m.spinners) sp.rotation.x = -car.wheelSpin;
      const steerRad = (-car.steer * C.CAR_VISUAL_MAX_STEER * Math.PI) / 180;
      for (const fm of m.frontMounts) fm.rotation.y = steerRad;

      // Dynamic brake light flare
      m.tailMat.color.setHex(car.isBraking ? 0xff2222 : 0x7c1414);

      // Drift smoke & skidmarks
      if (car.driftIntensity > 0.25 && emitSkid) {
        const fx = Math.sin(hRad), fz = Math.cos(hRad);
        const rx = Math.cos(hRad), rz = -Math.sin(hRad);
        for (const side of [-0.95, 0.95]) {
          const wx = car.px - fx * 1.45 + rx * side;
          const wz = -(car.pz - fz * 1.45 + rz * side);
          this._stampSkid(wx, car.py, wz, hRad);
          if (Math.random() < car.driftIntensity) {
            this._spawnSmoke(wx, car.py + 0.3, wz, car.vx, -car.vz);
          }
        }
      }

      // Guardrail scrape sparks + camera shake on player hit
      if (car.lastHit > 5.0) {
        this._spawnSparks(car.px, car.py + 0.8, -car.pz, 6);
        if (car.isPlayer) {
          this.shakeAmp = Math.max(this.shakeAmp, Math.min(0.65, car.lastHit * 0.025));
        }
      }
    }

    // Step smoke sprites
    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sp.visible = false;
        continue;
      }
      const k = 1 - p.life / p.maxLife;
      p.sp.position.x += p.vx * dt;
      p.sp.position.y += p.vy * dt;
      p.sp.position.z += p.vz * dt;
      p.sp.scale.setScalar(0.85 + k * 2.4);
      p.sp.material.opacity = (1 - k) * 0.45;
    }

    // Step spark particles
    for (const p of this.sparkPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.m.visible = false;
        continue;
      }
      p.vy -= 28 * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      p.m.position.z += p.vz * dt;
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
    const idx = this.track.checkpoints[nextCpIndex];
    const pose = this.track.poseAt(idx, 0);
    this.cpGate.visible = true;
    this.cpGate.position.set(pose.x, pose.y, -pose.z);
    this.cpGate.rotation.y = (-pose.heading * Math.PI) / 180;
  }

  snapCamera(car) {
    this.camYaw = car.heading;
    this.camFov = C.FOV_BASE;
    this.camLookSlope = car.slope;
    const mode = C.CAMERA_MODES[this.camModeIndex];
    const desired = this._desiredCamPos(car, mode);
    this.camera.position.copy(desired);
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    this._lookCam(car, mode);
  }

  cycleCameraMode() {
    this.camModeIndex = (this.camModeIndex + 1) % C.CAMERA_MODES.length;
    return C.CAMERA_MODES[this.camModeIndex];
  }

  getCameraMode() {
    return C.CAMERA_MODES[this.camModeIndex];
  }

  _desiredCamPos(car, mode) {
    const r = (this.camYaw * Math.PI) / 180;
    const speedRatio = Math.min(1, car.speed / C.CAR_MAX_SPEED);
    const dist = mode.dist + mode.pullback * speedRatio;
    const bx = -Math.sin(r);
    const bz = Math.cos(r); // Three.js flipped Z!

    const rise = mode.height + Math.max(0, -car.slope) * Math.max(0, dist);
    let px = car.px + bx * dist;
    let py = car.py + rise;
    let pz = -car.pz + bz * dist;

    if (mode.id !== 'hood') {
      const backIdx = Math.max(0, dist) / this.track.spacing;
      const surf = this.track.surface(car.progress - backIdx);
      py = Math.max(py, surf.y + C.CAM_MIN_CLEARANCE);
    }
    return new THREE.Vector3(px, py, pz);
  }

  _lookCam(car, mode) {
    const r = (this.camYaw * Math.PI) / 180;
    const fx = Math.sin(r);
    const fz = -Math.cos(r);
    const target = new THREE.Vector3(
      car.px + fx * mode.lookAhead,
      car.py + mode.lookHeight + this.camLookSlope * mode.lookAhead,
      -car.pz + fz * mode.lookAhead
    );
    this.camera.lookAt(target);
  }

  updateCamera(car, dt, isTitleOrbit = false) {
    if (isTitleOrbit) {
      this.titleAngle += dt * 0.14;
      const cx = car.px + Math.sin(this.titleAngle) * 58;
      const cz = -car.pz + Math.cos(this.titleAngle) * 58;
      const cy = car.py + 28 + Math.sin(this.titleAngle * 1.4) * 6;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(car.px + 18, car.py + 8, -car.pz - 12);
      this.camera.fov = 56;
      this.camera.updateProjectionMatrix();
      this._followSunShadow(car);
      return;
    }

    const mode = C.CAMERA_MODES[this.camModeIndex];
    const diff = C.norm180(car.heading - this.camYaw);
    const yawRate = mode.id === 'hood' ? 18 : C.CAM_YAW_LERP;
    this.camYaw = (((this.camYaw + diff * Math.min(1, yawRate * dt)) % 360) + 360) % 360;

    const desired = this._desiredCamPos(car, mode);
    if (mode.id === 'hood') {
      this.camera.position.copy(desired);
    } else {
      this.camera.position.lerp(desired, Math.min(1, C.CAM_POS_LERP * dt));
      const backIdx = Math.max(0, mode.dist) / this.track.spacing;
      const minY = this.track.surface(car.progress - backIdx).y + C.CAM_MIN_CLEARANCE;
      if (this.camera.position.y < minY) this.camera.position.y = minY;
    }

    // Impact shake decay
    if (this.shakeAmp > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp * 0.7;
      this.shakeAmp *= Math.exp(-10 * dt);
    }

    this.camLookSlope += (car.slope - this.camLookSlope) * Math.min(1, 4.5 * dt);
    this._lookCam(car, mode);

    // Subtle speed FOV widening
    const speedRatio = Math.min(1, car.speed / C.CAR_MAX_SPEED);
    const targetFov = C.FOV_BASE + (C.FOV_MAX - C.FOV_BASE) * Math.pow(speedRatio, 1.4);
    this.camFov += (targetFov - this.camFov) * Math.min(1, C.FOV_LERP * dt);
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    this._followSunShadow(car);
  }

  _followSunShadow(car) {
    if (!this.preset.shadows) return;
    this.sunLight.target.position.set(car.px, car.py, -car.pz);
    this.sunLight.position.set(car.px + 110, car.py + 150, -car.pz - 110);
  }

  render(dt) {
    if (this.contextLost || this.disposed) return;
    this.animTime += dt;
    this.skyMat.uniforms.uTime.value = this.animTime;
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
    this.renderer.dispose();
  }
}

function maxLevelHigh(y0, y1) {
  return Math.max(y0, y1) >= C.LEVEL2_MIN_Y;
}
