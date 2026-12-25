import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// --- Offscreen High-DPI Split-Flap Texture Atlas (0..9, top & bottom halves) ---
function createDigitHalfTexture(char, isTop) {
  const w = 256;
  const h = 180;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Matte charcoal card background with subtle vertical depth shading
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (isTop) {
    bg.addColorStop(0, '#1e1e23');
    bg.addColorStop(0.88, '#17171c');
    bg.addColorStop(1, '#111115');
  } else {
    bg.addColorStop(0, '#121216');
    bg.addColorStop(0.14, '#1a1a20');
    bg.addColorStop(1, '#15151a');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed texture noise
  ctx.fillStyle = 'rgba(250, 246, 238, 0.018)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }

  // Side mechanical pin notches
  ctx.fillStyle = '#09090b';
  if (isTop) {
    ctx.fillRect(0, h - 18, 12, 18);
    ctx.fillRect(w - 12, h - 18, 12, 18);
  } else {
    ctx.fillRect(0, 0, 12, 18);
    ctx.fillRect(w - 12, 0, 12, 18);
  }

  // Draw full-height numeral centered across the split line
  ctx.save();
  ctx.fillStyle = '#FAF6EE';
  ctx.font = '600 250px "JetBrains Mono", "Cascadia Mono", "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // If top half, center is at y = h; if bottom half, center is at y = 0
  const textY = isTop ? h + 4 : 4;
  ctx.fillText(char, w / 2, textY);
  ctx.restore();

  // Crisp split-line bevel shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  if (isTop) {
    ctx.fillRect(0, h - 3, w, 3);
  } else {
    ctx.fillRect(0, 0, w, 3);
  }

  // Subtle outer card border
  ctx.strokeStyle = 'rgba(250, 246, 238, 0.06)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildDigitAtlas() {
  const atlas = {};
  const chars = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ' '];
  for (const ch of chars) {
    atlas[ch] = {
      top: createDigitHalfTexture(ch, true),
      bottom: createDigitHalfTexture(ch, false)
    };
  }
  return atlas;
}

// --- Single 3D Mechanical Split-Flap Module ---
class SplitFlapModule {
  constructor(atlas, xPos) {
    this.atlas = atlas;
    this.currentChar = '0';
    this.nextChar = '0';
    this.queue = [];
    this.flipping = false;
    this.progress = 0; // 0 -> 1
    this.bouncePhase = 0;
    this.bouncing = false;

    this.group = new THREE.Group();
    this.group.position.set(xPos, 0.08, 0.02);

    const cardW = 1.06;
    const halfH = 0.74;
    const gap = 0.022;

    // Dark recessed housing backing
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(cardW + 0.08, halfH * 2 + 0.14, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.9, metalness: 0.2 })
    );
    backing.position.z = -0.1;
    this.group.add(backing);

    // Materials (4 distinct half-faces)
    const makeMat = (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.48,
        metalness: 0.08
      });

    this.matUpperBack = makeMat(atlas['0'].top);
    this.matLowerBase = makeMat(atlas['0'].bottom);
    this.matFlipFront = makeMat(atlas['0'].top);
    this.matFlipBack = makeMat(atlas['0'].bottom);

    const halfGeo = new THREE.PlaneGeometry(cardW, halfH);

    // 1. Static Upper Back Card (shows NEXT digit top half)
    this.upperBack = new THREE.Mesh(halfGeo, this.matUpperBack);
    this.upperBack.position.set(0, halfH / 2 + gap * 0.5, 0.0);
    this.group.add(this.upperBack);

    // 2. Static Lower Base Card (shows CURRENT digit bottom half)
    this.lowerBase = new THREE.Mesh(halfGeo, this.matLowerBase);
    this.lowerBase.position.set(0, -(halfH / 2 + gap * 0.5), 0.0);
    this.group.add(this.lowerBase);

    // 3. Pivoting Flap Assembly (rotates around X axis from 0 to +PI forward/down)
    this.pivot = new THREE.Group();
    this.pivot.position.set(0, 0, 0.015);

    const flipFront = new THREE.Mesh(halfGeo, this.matFlipFront);
    flipFront.position.set(0, halfH / 2 + gap * 0.5, 0.004);
    this.pivot.add(flipFront);

    const flipBack = new THREE.Mesh(halfGeo, this.matFlipBack);
    flipBack.position.set(0, halfH / 2 + gap * 0.5, -0.004);
    flipBack.rotation.x = Math.PI;
    this.pivot.add(flipBack);

    this.group.add(this.pivot);

    // 4. Brushed Steel Horizontal Axle + End Brackets
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xa6a096,
      roughness: 0.3,
      metalness: 0.88
    });
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, cardW + 0.08, 12),
      steelMat
    );
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0, 0.025);
    this.group.add(axle);

    [-cardW / 2 - 0.02, cardW / 2 + 0.02].forEach((bx) => {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.08), steelMat);
      bracket.position.set(bx, 0, 0.01);
      this.group.add(bracket);
    });
  }

  setDigit(targetChar, onClack, immediate = false) {
    const ch = this.atlas[targetChar] ? targetChar : '0';
    if (immediate) {
      this.currentChar = ch;
      this.nextChar = ch;
      this.queue = [];
      this.flipping = false;
      this.bouncing = false;
      this.pivot.rotation.x = 0;
      this._applyStaticTextures(ch, ch);
      return;
    }

    const lastQueued = this.queue.length ? this.queue[this.queue.length - 1] : (this.flipping ? this.nextChar : this.currentChar);
    if (lastQueued === ch) return;
    // Keep queue bounded so rapid changes stay crisp
    this.queue = [ch];
    if (!this.flipping) {
      this._beginNextFlip(onClack);
    }
  }

  _applyStaticTextures(curr, next) {
    this.matUpperBack.map = this.atlas[next].top;
    this.matLowerBase.map = this.atlas[curr].bottom;
    this.matFlipFront.map = this.atlas[curr].top;
    this.matFlipBack.map = this.atlas[next].bottom;
    this.matUpperBack.needsUpdate = true;
    this.matLowerBase.needsUpdate = true;
    this.matFlipFront.needsUpdate = true;
    this.matFlipBack.needsUpdate = true;
  }

  _beginNextFlip(onClack) {
    if (!this.queue.length) return;
    this.nextChar = this.queue.shift();
    this.flipping = true;
    this.bouncing = false;
    this.progress = 0;
    this.onClackCb = onClack;
    this._applyStaticTextures(this.currentChar, this.nextChar);
    this.pivot.rotation.x = 0;
  }

  update(dt) {
    if (this.flipping) {
      // Gravity-accelerated flip (~0.24s)
      this.progress += dt * 4.4;
      if (this.progress >= 1) {
        this.currentChar = this.nextChar;
        this.flipping = false;
        this.bouncing = true;
        this.bouncePhase = 0;
        this._applyStaticTextures(this.currentChar, this.currentChar);
        this.pivot.rotation.x = 0;
        if (typeof this.onClackCb === 'function') {
          this.onClackCb();
        }
        if (this.queue.length) {
          this._beginNextFlip(this.onClackCb);
        }
      } else {
        // Ease-in gravity fall forward (0 -> PI)
        const eased = this.progress < 0.5
          ? 2 * this.progress * this.progress
          : 1 - Math.pow(-2 * this.progress + 2, 2) / 2;
        this.pivot.rotation.x = eased * Math.PI;
      }
    } else if (this.bouncing) {
      this.bouncePhase += dt * 26;
      if (this.bouncePhase >= Math.PI) {
        this.bouncing = false;
        this.lowerBase.rotation.x = 0;
      } else {
        this.lowerBase.rotation.x = -Math.sin(this.bouncePhase) * 0.055;
      }
    }
  }
}

// --- Camera Presets ---
const CAM_PRESETS = [
  { pos: new THREE.Vector3(0.0, 1.35, 7.6), target: new THREE.Vector3(0.0, 0.15, 0.0) },   // 1 Front
  { pos: new THREE.Vector3(4.2, 2.35, 6.4), target: new THREE.Vector3(0.0, 0.1, 0.0) },    // 2 Iso 3/4
  { pos: new THREE.Vector3(-2.6, 0.65, 6.6), target: new THREE.Vector3(0.0, 0.25, 0.0) },  // 3 Low Desk
  { pos: new THREE.Vector3(1.1, 0.65, 4.15), target: new THREE.Vector3(0.4, 0.15, 0.2) }   // 4 Flap Macro
];

// --- Main 3D Solari Console Controller ---
class Solari3DScene {
  constructor(container) {
    this.container = container;
    this.running = false;
    this.rafId = null;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this.mode = 'clock';
    this.barProgress = 0;
    this.isActive = false;
    this.isAlert = false;

    this.targetCamPos = CAM_PRESETS[0].pos.clone();
    this.targetCamLook = CAM_PRESETS[0].target.clone();
    this.lerpingCam = false;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.hardwareKeys = [];
    this.hoveredKey = null;

    this._initRenderer();
    this._initScene();
    this._buildConsoleHardware();
    this._buildSplitFlaps();
    this._buildTelemetryBar();
    this._buildTopHardwareKeys();
    this._bindEvents();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0c0f);
    this.scene.fog = new THREE.FogExp2(0x0c0c0f, 0.038);

    this.camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 60);
    this.camera.position.copy(CAM_PRESETS[0].pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAM_PRESETS[0].target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.6;
    this.controls.maxDistance = 13.0;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.49;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.36;
    pmrem.dispose();

    // Warm Architectural Studio Lighting (Zero blue/purple tints)
    this.scene.add(new THREE.AmbientLight(0xfaf6ee, 0.24));

    const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.25);
    keyLight.position.set(4.5, 7.2, 5.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const warmRim = new THREE.DirectionalLight(0xe4572e, 0.65);
    warmRim.position.set(-6.0, 2.5, -4.0);
    this.scene.add(warmRim);

    const brassFill = new THREE.PointLight(0xf2b134, 4.5, 16, 1.8);
    brassFill.position.set(0.0, 2.6, 3.6);
    this.scene.add(brassFill);

    // Matte Charcoal Architectural Desk Surface
    const desk = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshStandardMaterial({ color: 0x0e0e12, roughness: 0.92, metalness: 0.06 })
    );
    desk.rotation.x = -Math.PI / 2;
    desk.position.y = -1.28;
    desk.receiveShadow = true;
    this.scene.add(desk);

    // Subtle warm hairline desk grid accents
    const grid = new THREE.GridHelper(28, 28, 0x262420, 0x18171a);
    grid.position.y = -1.275;
    grid.material.opacity = 0.35;
    grid.material.transparent = true;
    this.scene.add(grid);
  }

  _buildConsoleHardware() {
    this.consoleGroup = new THREE.Group();
    // Subtle Braun-style ergonomic backward tilt
    this.consoleGroup.rotation.x = -0.14;
    this.consoleGroup.position.set(0, 0.02, 0);
    this.scene.add(this.consoleGroup);

    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x16161a,
      roughness: 0.44,
      metalness: 0.68
    });

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x9e784b,
      roughness: 0.34,
      metalness: 0.86
    });

    const cavityMat = new THREE.MeshStandardMaterial({
      color: 0x09090c,
      roughness: 0.88,
      metalness: 0.15
    });

    // Main Chassis Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.5, 1.55), obsidianMat);
    body.position.set(0, 0, -0.78);
    body.castShadow = true;
    body.receiveShadow = true;
    this.consoleGroup.add(body);

    // Outer Front Frame Bezel Strips (Top, Bottom, Left, Right) creating a true recessed face
    const topBezel = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.24, 0.28), obsidianMat);
    topBezel.position.set(0, 1.13, 0.06);
    topBezel.castShadow = true;
    this.consoleGroup.add(topBezel);

    const botBezel = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.34, 0.28), obsidianMat);
    botBezel.position.set(0, -1.08, 0.06);
    botBezel.castShadow = true;
    this.consoleGroup.add(botBezel);

    [-4.12, 4.12].forEach((sx) => {
      const sideBezel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.5, 0.28), obsidianMat);
      sideBezel.position.set(sx, 0, 0.06);
      sideBezel.castShadow = true;
      this.consoleGroup.add(sideBezel);
    });

    // Warm Brushed-Bronze Side Accent Plates
    [-4.27, 4.27].forEach((sx) => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.18, 1.48), bronzeMat);
      plate.position.set(sx, 0, -0.68);
      this.consoleGroup.add(plate);
    });

    // Recessed Dark Interior Backing
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(8.02, 2.02, 0.08), cavityMat);
    cavity.position.set(0, 0.04, -0.05);
    this.consoleGroup.add(cavity);

    // Rear Ventilation Louvers
    for (let i = -3; i <= 3; i++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.07, 0.08), cavityMat);
      louver.position.set(i * 1.0, 0.25, -1.56);
      this.consoleGroup.add(louver);
    }

    // 4 Machined Brass & Rubber Isolation Feet (planted onto desk)
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x101013, roughness: 0.92, metalness: 0.05 });
    const footCoords = [
      [-3.55, -1.22, -0.22],
      [3.55, -1.22, -0.22],
      [-3.55, -1.22, -1.18],
      [3.55, -1.22, -1.18]
    ];
    footCoords.forEach(([fx, fy, fz]) => {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.14, 24), bronzeMat);
      collar.position.set(fx, fy, fz);
      this.scene.add(collar);

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 24), rubberMat);
      pad.position.set(fx, fy - 0.08, fz);
      this.scene.add(pad);
    });
  }

  _buildSplitFlaps() {
    this.atlas = buildDigitAtlas();
    // 6 digit modules arranged in HH : MM : SS pairs
    const xPositions = [-3.22, -2.06, -0.58, 0.58, 2.06, 3.22];
    this.flaps = xPositions.map((x) => {
      const mod = new SplitFlapModule(this.atlas, x);
      this.consoleGroup.add(mod.group);
      return mod;
    });

    // Subtle Warm-Amber LED Colon Dots between HH:MM and MM:SS
    this.colonMat = new THREE.MeshStandardMaterial({
      color: 0xf2b134,
      emissive: 0xf2b134,
      emissiveIntensity: 0.9,
      roughness: 0.3
    });
    const dotGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.08, 16);
    dotGeo.rotateX(Math.PI / 2);

    [-1.32, 1.32].forEach((cx) => {
      [-0.24, 0.36].forEach((cy) => {
        const dot = new THREE.Mesh(dotGeo, this.colonMat);
        dot.position.set(cx, cy, 0.02);
        this.consoleGroup.add(dot);
      });
    });
  }

  _buildTelemetryBar() {
    // 32-segment recessed light-pipe telemetry bar along the bottom bezel
    this.barSegments = [];
    const segCount = 32;
    const totalW = 7.6;
    const gap = 0.045;
    const segW = (totalW - gap * (segCount - 1)) / segCount;

    const segGeo = new THREE.BoxGeometry(segW, 0.085, 0.05);
    for (let i = 0; i < segCount; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x262421,
        emissive: 0xf2b134,
        emissiveIntensity: 0.04,
        roughness: 0.35,
        metalness: 0.1
      });
      const mesh = new THREE.Mesh(segGeo, mat);
      const x = -totalW / 2 + segW / 2 + i * (segW + gap);
      mesh.position.set(x, -0.84, 0.08);
      this.consoleGroup.add(mesh);
      this.barSegments.push({ mesh, mat });
    }
  }

  _buildTopHardwareKeys() {
    // 3 spring-loaded physical keys mounted on top of the console
    const keySpecs = [
      { id: 'play',  x: -2.4, color: 0xe4572e, w: 0.92 }, // Terracotta — Play / Pause
      { id: 'reset', x: -1.2, color: 0x323238, w: 0.78 }, // Graphite — Reset
      { id: 'mode',  x: 2.35, color: 0xc89b54, w: 1.05 }  // Brushed Brass — Mode Switch
    ];

    const socketMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.9 });

    keySpecs.forEach((spec) => {
      const socket = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.1, 0.08, 0.54), socketMat);
      socket.position.set(spec.x, 1.25, -0.52);
      this.consoleGroup.add(socket);

      const capMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.36,
        metalness: spec.id === 'mode' ? 0.82 : 0.24
      });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.24, 0.44), capMat);
      cap.position.set(spec.x, 1.36, -0.52);
      cap.castShadow = true;
      cap.userData = {
        keyId: spec.id,
        restY: 1.36,
        pressOffset: 0
      };
      this.consoleGroup.add(cap);
      this.hardwareKeys.push(cap);
    });
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.controls.addEventListener('start', () => {
      this.lerpingCam = false;
    });

    const dom = this.renderer.domElement;
    let downX = 0;
    let downY = 0;

    dom.addEventListener('pointermove', (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.hardwareKeys, false);
      this.hoveredKey = hits.length ? hits[0].object : null;
      this.container.classList.toggle('key-hover', Boolean(this.hoveredKey));
    });

    dom.addEventListener('pointerdown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
    });

    dom.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.hardwareKeys, false);
      if (hits.length) {
        const keyMesh = hits[0].object;
        keyMesh.userData.pressOffset = 1.0;
        window.dispatchEvent(new CustomEvent('solari:key-press', {
          detail: { keyId: keyMesh.userData.keyId }
        }));
      }
    });
  }

  triggerKeyRecoil(keyId) {
    const found = this.hardwareKeys.find((k) => k.userData.keyId === keyId);
    if (found) found.userData.pressOffset = 1.0;
  }

  setDigits(sixCharStr, onClack, immediate = false) {
    const padded = String(sixCharStr || '000000').padStart(6, '0').slice(0, 6);
    for (let i = 0; i < 6; i++) {
      this.flaps[i].setDigit(padded[i], onClack, immediate);
    }
  }

  setTelemetry({ mode, progress, active, alert }) {
    if (mode !== undefined) this.mode = mode;
    if (progress !== undefined) this.barProgress = Math.max(0, Math.min(1, progress));
    if (active !== undefined) this.isActive = Boolean(active);
    if (alert !== undefined) this.isAlert = Boolean(alert);
  }

  setCameraPreset(index) {
    const preset = CAM_PRESETS[index] || CAM_PRESETS[0];
    this.targetCamPos.copy(preset.pos);
    this.targetCamLook.copy(preset.target);
    this.lerpingCam = true;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this._tick();
  }

  pause() {
    this.running = false;
    this.clock.stop();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _updateTelemetryBar() {
    const count = this.barSegments.length;
    const colMustard = 0xf2b134;
    const colSage = 0x7a9e7e;
    const colTerracotta = 0xe4572e;
    const colOff = 0x201f22;

    const breathe = 0.5 + 0.5 * Math.sin(this.elapsed * 2.4);

    for (let i = 0; i < count; i++) {
      const seg = this.barSegments[i];
      const frac = (i + 0.5) / count;

      if (this.mode === 'clock') {
        const lit = frac <= this.barProgress;
        seg.mat.color.setHex(lit ? colMustard : colOff);
        seg.mat.emissive.setHex(colMustard);
        seg.mat.emissiveIntensity = lit ? 0.85 : 0.03;
      } else if (this.mode === 'track') {
        if (this.isActive) {
          const wave = 0.5 + 0.5 * Math.sin(this.elapsed * 3.0 - i * 0.25);
          seg.mat.color.setHex(colSage);
          seg.mat.emissive.setHex(colSage);
          seg.mat.emissiveIntensity = 0.35 + wave * 0.65;
        } else {
          seg.mat.color.setHex(0x2a2e2a);
          seg.mat.emissive.setHex(colSage);
          seg.mat.emissiveIntensity = 0.08;
        }
      } else {
        // Timer mode: drains right-to-left; shifts to terracotta in final 15%
        const lit = this.isAlert ? true : frac <= this.barProgress;
        const low = this.barProgress <= 0.15 || this.isAlert;
        const activeCol = low ? colTerracotta : colMustard;

        seg.mat.color.setHex(lit ? activeCol : colOff);
        seg.mat.emissive.setHex(activeCol);
        if (this.isAlert) {
          seg.mat.emissiveIntensity = 0.35 + breathe * 1.1;
        } else if (lit) {
          seg.mat.emissiveIntensity = this.isActive ? 0.95 : 0.4;
        } else {
          seg.mat.emissiveIntensity = 0.03;
        }
      }
    }

    // Subtle colon LED pulse
    const colonCol = this.mode === 'track' && this.isActive
      ? colSage
      : (this.isAlert ? colTerracotta : colMustard);
    this.colonMat.color.setHex(colonCol);
    this.colonMat.emissive.setHex(colonCol);
    this.colonMat.emissiveIntensity = 0.55 + 0.4 * Math.sin(this.elapsed * Math.PI);
  }

  _tick() {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(() => this._tick());

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // 1. Update all 6 physical split-flaps
    for (let i = 0; i < this.flaps.length; i++) {
      this.flaps[i].update(dt);
    }

    // 2. Hardware key spring recoil
    for (let i = 0; i < this.hardwareKeys.length; i++) {
      const k = this.hardwareKeys[i];
      if (k.userData.pressOffset > 0.001) {
        k.userData.pressOffset = Math.max(0, k.userData.pressOffset - dt * 6.5);
      }
      const hoverDip = this.hoveredKey === k ? 0.015 : 0;
      k.position.y = k.userData.restY - k.userData.pressOffset * 0.09 - hoverDip;
    }

    // 3. Telemetry bar animation
    this._updateTelemetryBar();

    // 4. Smooth camera preset glide
    if (this.lerpingCam) {
      const alpha = Math.min(1, dt * 5.0);
      this.camera.position.lerp(this.targetCamPos, alpha);
      this.controls.target.lerp(this.targetCamLook, alpha);
      if (this.camera.position.distanceTo(this.targetCamPos) < 0.02) {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetCamLook);
        this.lerpingCam = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

// Mount & expose cleanly to app.js
try {
  const container = document.getElementById('webgl-container');
  const controller = new Solari3DScene(container);
  window.SOLARI_3D = controller;
  controller.start();
  window.dispatchEvent(new CustomEvent('solari:3d-ready'));
} catch (err) {
  console.error('SOLARI-01 3D initialization error:', err);
}
