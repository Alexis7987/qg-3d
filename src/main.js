import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { MOODS, TERMINAL_LOGS, ZONE_META } from './data.js';
import { createPanelController } from './panels.js';
import { createAgentsManager } from './agents3d.js';
import { createCozyProps } from './cozyProps.js';

// ---------------------------------------------------------------------------
// Renderer & Scene
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene');
const tooltipEl = document.getElementById('hover-tooltip');
const btnGlobal = document.getElementById('btn-global');
const btnReset = document.getElementById('btn-reset');
const btnAgents = document.getElementById('btn-agents');
const agentsMenu = document.getElementById('agents-menu');
const btnDemoAgents = document.getElementById('btn-demo-agents');
const btnToggleBubbles = document.getElementById('btn-toggle-bubbles');
const agentsBubblesEl = document.getElementById('agents-bubbles');
const moodBtns = Array.from(document.querySelectorAll('[data-mood]'));

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.24;
pmrem.dispose();

// ---------------------------------------------------------------------------
// Camera & OrbitControls (framing identical to Step 1)
// ---------------------------------------------------------------------------
const DEFAULT_CAM_POS = new THREE.Vector3(6.25, 4.65, 6.20);
const DEFAULT_CAM_TARGET = new THREE.Vector3(-0.08, 0.82, -0.14);

const camera = new THREE.PerspectiveCamera(
  34,
  window.innerWidth / window.innerHeight,
  0.1,
  60
);
camera.position.copy(DEFAULT_CAM_POS);

const controls = new OrbitControls(camera, canvas);
controls.target.copy(DEFAULT_CAM_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = true;
controls.panSpeed = 0.5;
controls.screenSpacePanning = false;
controls.minDistance = 1.8;
controls.maxDistance = 12.0;
controls.minPolarAngle = 0.34;
controls.maxPolarAngle = Math.PI * 0.465;
controls.minAzimuthAngle = -0.22;
controls.maxAzimuthAngle = Math.PI * 0.58;
controls.update();

// ---------------------------------------------------------------------------
// Post-processing (restrained bloom strictly on real light sources)
// ---------------------------------------------------------------------------
const renderTarget = new THREE.WebGLRenderTarget(
  window.innerWidth,
  window.innerHeight,
  { type: THREE.HalfFloatType, samples: 4 }
);
const composer = new EffectComposer(renderer, renderTarget);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.18,
  0.35,
  1.06
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------------------
// Lighting (3 micro-fixes applied)
// ---------------------------------------------------------------------------
const hemiLight = new THREE.HemisphereLight(0x8aa8d0, 0x241b15, 0.42);
scene.add(hemiLight);

// Fix 3: slightly stronger cool moonlight crossing the left floor & chair rim
const moonLight = new THREE.DirectionalLight(0x74b0f2, 2.85);
moonLight.position.set(-6.8, 3.2, 0.95);
moonLight.target.position.set(0.35, 0.38, -0.35);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
moonLight.shadow.camera.near = 1.5;
moonLight.shadow.camera.far = 16;
const sd = 3.8;
moonLight.shadow.camera.left = -sd;
moonLight.shadow.camera.right = sd;
moonLight.shadow.camera.top = sd;
moonLight.shadow.camera.bottom = -sd;
moonLight.shadow.bias = -0.0003;
moonLight.shadow.normalBias = 0.022;
scene.add(moonLight);
scene.add(moonLight.target);

const windowFill = new THREE.PointLight(0x6ba4e8, 3.15, 5.4, 1.85);
windowFill.position.set(-1.68, 1.48, -0.22);
scene.add(windowFill);

// Fix 1: tightened desk lamp spot + short high-decay bounce to kill leak under desk
const lampSpot = new THREE.SpotLight(0xffb86b, 16.0, 3.1, Math.PI * 0.27, 0.68, 1.9);
lampSpot.position.set(0.26, 1.18, -1.26);
lampSpot.target.position.set(-0.18, 0.74, -1.16);
lampSpot.castShadow = true;
lampSpot.shadow.mapSize.set(2048, 2048);
lampSpot.shadow.camera.near = 0.08;
lampSpot.shadow.camera.far = 2.6;
lampSpot.shadow.bias = -0.0002;
lampSpot.shadow.normalBias = 0.006;
scene.add(lampSpot);
scene.add(lampSpot.target);

// Strictly confined bounce above the desktop so zero light bleeds to the rug below
const lampBounce = new THREE.PointLight(0xffb86b, 0.72, 0.88, 2.4);
lampBounce.position.set(0.26, 1.15, -1.25);
scene.add(lampBounce);

// Fix 2: softer internal PC light so fans & glass stay crisp without hot bloom
const pcInnerLight = new THREE.PointLight(0xffb86b, 0.40, 0.82, 2.2);
pcInnerLight.position.set(0.84, 0.98, -1.34);
scene.add(pcInnerLight);

const rimLight = new THREE.DirectionalLight(0xaec4df, 0.34);
rimLight.position.set(5.0, 4.2, 4.8);
scene.add(rimLight);

// ---------------------------------------------------------------------------
// Subtle directional moonlight veil inside the window opening (Fix 3)
// ---------------------------------------------------------------------------
function createWindowVeil() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.0, 'rgba(116, 176, 242, 0.55)');
  g.addColorStop(0.45, 'rgba(107, 164, 232, 0.16)');
  g.addColorStop(1.0, 'rgba(107, 164, 232, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  const vMask = ctx.createLinearGradient(0, 0, 0, 128);
  vMask.addColorStop(0, 'rgba(0,0,0,0)');
  vMask.addColorStop(0.25, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.75, 'rgba(255,255,255,1)');
  vMask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, 256, 128);

  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const group = new THREE.Group();
  const planeA = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.05), mat);
  planeA.position.set(-0.92, 1.24, -0.22);
  planeA.rotation.z = -0.24;
  group.add(planeA);

  const planeB = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.92), mat);
  planeB.position.set(-0.96, 1.22, -0.22);
  planeB.rotation.z = -0.24;
  planeB.rotation.x = Math.PI * 0.38;
  group.add(planeB);

  scene.add(group);
  return { mat };
}
const windowVeil = createWindowVeil();

// Window backdrop (cool night sky gradient)
function createWindowBackdrop() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0D1829');
  g.addColorStop(0.55, '#19304E');
  g.addColorStop(1, '#264469');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const mg = ctx.createRadialGradient(78, 66, 6, 78, 66, 92);
  mg.addColorStop(0, 'rgba(195, 222, 255, 0.42)');
  mg.addColorStop(0.45, 'rgba(107, 164, 232, 0.14)');
  mg.addColorStop(1, 'rgba(25, 48, 78, 0)');
  ctx.fillStyle = mg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(10, 16, 26, 0.72)';
  const towers = [
    [0, 198, 36, 60], [34, 180, 26, 80], [60, 206, 42, 55],
    [100, 168, 30, 90], [130, 192, 44, 68], [174, 176, 32, 84],
    [206, 198, 50, 62],
  ];
  for (const [x, y, w, h] of towers) ctx.fillRect(x, y, w, h);

  ctx.fillStyle = 'rgba(255, 198, 130, 0.32)';
  for (let i = 0; i < 18; i++) {
    ctx.fillRect(8 + ((i * 37) % 236), 190 + ((i * 19) % 52), 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff, toneMapped: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.22), mat);
  mesh.position.set(-2.19, 1.47, -0.225);
  mesh.rotation.y = Math.PI * 0.5;
  scene.add(mesh);
  return mat;
}
const backdropMat = createWindowBackdrop();

// 3D Rain streaks outside the left window (active in 'rain' mood)
function createWindowRain() {
  const count = 90;
  const positions = new Float32Array(count * 6);
  const speeds = new Float32Array(count);
  const streaks = [];

  for (let i = 0; i < count; i++) {
    const x = -2.14 - Math.random() * 0.04;
    const y = 0.86 + Math.random() * 1.22;
    const z = -0.88 + Math.random() * 1.32;
    const len = 0.08 + Math.random() * 0.11;
    speeds[i] = 2.6 + Math.random() * 1.4;
    streaks.push({ x, y, z, len });
    positions[i * 6] = x;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = z;
    positions[i * 6 + 3] = x;
    positions[i * 6 + 4] = y - len;
    positions[i * 6 + 5] = z + 0.02;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0x9ec4f0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  scene.add(lines);
  return { lines, mat, streaks, speeds, count };
}
const rain = createWindowRain();

// Soft ground contact shadow disc below diorama socle
function createSocleShadow() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 22, 128, 128, 126);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  g.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 6.2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.72 })
  );
  plane.rotation.x = -Math.PI * 0.5;
  plane.position.set(-0.08, -0.295, -0.06);
  scene.add(plane);
}
createSocleShadow();

// ---------------------------------------------------------------------------
// Live animated CanvasTextures for Monitor_Main & Monitor_Side
// ---------------------------------------------------------------------------
function createMainMonitorLive() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 460;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 8;

  const treeWidths = [74, 96, 62, 110, 84, 54, 90, 70, 102, 66];
  const codeLines = [
    [0, 118, '#6BA4E8'], [0, 164, '#9CA3AF'], [1, 198, '#D6DCE5'],
    [1, 146, '#9CA3AF'], [2, 220, '#FFB86B'], [2, 134, '#9CA3AF'],
    [1, 86, '#6B7280'], [0, 0, ''], [0, 142, '#6BA4E8'],
    [1, 210, '#D6DCE5'], [1, 172, '#9CA3AF'], [1, 128, '#9CA3AF'],
    [0, 96, '#6B7280'],
  ];
  const baseBars = [0.42, 0.65, 0.51, 0.80, 0.68, 0.45, 0.74, 0.88, 0.62, 0.55, 0.78, 0.48];
  let liveMeta = { tag: 'DÉMO', range: '7J', points: null };
  let lastT = 0;

  function draw(t, activity = 0) {
    lastT = t;
    ctx.fillStyle = '#0E1218';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#141922';
    ctx.fillRect(0, 0, c.width, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 30, c.width, 1);

    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#3B4252';
      ctx.beginPath();
      ctx.arc(20 + i * 16, 15, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#6BA4E8';
    ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${liveMeta.tag} · ${liveMeta.range}`, c.width - 18, 20);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#11161E';
    ctx.fillRect(0, 31, 180, c.height - 31);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(180, 31, 1, c.height - 31);

    treeWidths.forEach((w, i) => {
      if (i === 2) {
        ctx.fillStyle = 'rgba(107, 164, 232, 0.22)';
        ctx.fillRect(10, 52 + i * 26, 160, 20);
      }
      ctx.fillStyle = i === 2 ? '#C9D8EC' : 'rgba(156, 163, 175, 0.42)';
      ctx.fillRect(24 + (i % 3 === 1 ? 10 : 0), 59 + i * 26, w, 6);
    });

    codeLines.forEach(([indent, w, col], i) => {
      if (!w) return;
      ctx.fillStyle = 'rgba(156,163,175,0.20)';
      ctx.fillRect(202, 62 + i * 26, 16, 6);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(236 + indent * 24, 62 + i * 26, w, 6);
      ctx.globalAlpha = 1;
    });

    // Subtle blinking cursor at end of line 6
    const cursorRate = activity > 0.5 ? 9.0 : 3.8;
    if (Math.sin(t * cursorRate) > 0) {
      ctx.fillStyle = activity > 0.5 ? '#FFB86B' : '#6BA4E8';
      ctx.fillRect(236 + 2 * 24 + 142, 60 + 5 * 26, 3, 11);
    }

    ctx.fillStyle = '#11161E';
    ctx.fillRect(610, 31, c.width - 610, c.height - 31);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(610, 31, 1, c.height - 31);

    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let y = 90; y <= 260; y += 42) {
      ctx.beginPath();
      ctx.moveTo(646, y);
      ctx.lineTo(988, y);
      ctx.stroke();
    }

    const rawPts = liveMeta.points && liveMeta.points.length >= 2 ? liveMeta.points : null;
    const sampleCount = rawPts ? Math.min(12, rawPts.length) : 12;
    const maxRaw = rawPts ? Math.max(1, ...rawPts) : 1;
    const normPts = Array.from({ length: sampleCount }, (_, i) => {
      if (!rawPts) return baseBars[i % baseBars.length];
      const idx = Math.floor((i / Math.max(1, sampleCount - 1)) * (rawPts.length - 1));
      return Math.max(0.08, rawPts[idx] / maxRaw);
    });

    const pts = normPts.slice(0, 8).map((v, i, arr) => {
      const x = 646 + (i / Math.max(1, arr.length - 1)) * (988 - 646);
      const y = 248 - v * 124 + Math.sin(t * 0.7 + i * 0.8) * 5;
      return [x, y];
    });
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const px = (pts[i - 1][0] + pts[i][0]) * 0.5;
      ctx.bezierCurveTo(px, pts[i - 1][1], px, pts[i][1], pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = '#6BA4E8';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.lineTo(988, 260);
    ctx.lineTo(646, 260);
    ctx.closePath();
    const ag = ctx.createLinearGradient(0, 108, 0, 260);
    ag.addColorStop(0, 'rgba(107, 164, 232, 0.24)');
    ag.addColorStop(1, 'rgba(107, 164, 232, 0.0)');
    ctx.fillStyle = ag;
    ctx.fill();

    const barGap = (988 - 646) / normPts.length;
    normPts.forEach((v, i) => {
      const wave = Math.sin(t * 1.1 + i * 0.62) * 0.05;
      const bh = Math.max(0.10, Math.min(0.95, v + wave)) * 96;
      ctx.fillStyle = v > 0.78 ? 'rgba(255, 184, 107, 0.72)' : 'rgba(156, 163, 175, 0.24)';
      ctx.fillRect(646 + i * barGap, 412 - bh, Math.max(10, barGap - 8), bh);
    });

    tex.needsUpdate = true;
  }

  function setData(meta) {
    if (meta && typeof meta === 'object') {
      liveMeta = meta;
      draw(lastT);
    }
  }

  draw(0);
  return { tex, draw, setData };
}

function createSideMonitorLive() {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 768;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 8;

  let currentTasks = [];
  let lastT = 0;

  function draw(t, activity = 0) {
    lastT = t;
    ctx.fillStyle = '#0E1218';
    ctx.fillRect(0, 0, c.width, c.height);

    const total = currentTasks.length;
    const done = currentTasks.filter((tk) => tk.done).length;

    ctx.fillStyle = '#141922';
    ctx.fillRect(0, 0, c.width, 44);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, 44, c.width, 1);

    ctx.fillStyle = 'rgba(243,244,246,0.72)';
    ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('TÂCHES', 24, 29);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6BA4E8';
    ctx.fillText(`${done}/${total}`, 456, 29);
    ctx.textAlign = 'left';

    // Real persisted tasks preview at top of 3D monitor
    const visible = currentTasks.slice(0, 6);
    visible.forEach((tk, i) => {
      const y = 84 + i * 38;
      ctx.strokeStyle = tk.done ? '#6BA4E8' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, y - 14, 15, 15);
      if (tk.done) {
        ctx.fillStyle = '#6BA4E8';
        ctx.fillRect(28, y - 10, 7, 7);
      }
      ctx.fillStyle = tk.done ? 'rgba(156,163,175,0.42)' : 'rgba(243,244,246,0.78)';
      ctx.font = '400 17px ui-monospace, SFMono-Regular, Menlo, monospace';
      const label = tk.title.length > 26 ? `${tk.title.slice(0, 25)}…` : tk.title;
      ctx.fillText(label, 52, y);
    });

    // Subtle divider before calm log tail
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(24, 326, 432, 1);

    const lineH = 34;
    const totalH = TERMINAL_LOGS.length * lineH;
    const offset = (t * 12) % totalH;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 340, c.width, 196);
    ctx.clip();

    for (let rep = 0; rep < 2; rep++) {
      TERMINAL_LOGS.forEach((line, i) => {
        const y = 362 + i * lineH + rep * totalH - offset;
        if (y < 328 || y > 548) return;
        const isPrompt = i % 3 === 0;
        ctx.fillStyle = isPrompt ? 'rgba(107,164,232,0.78)' : 'rgba(156,163,175,0.38)';
        ctx.font = '400 15px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(isPrompt ? `> ${line}` : `  ${line}`, 24, y);
      });
    }
    ctx.restore();

    const fadeBottom = ctx.createLinearGradient(0, 496, 0, 540);
    fadeBottom.addColorStop(0, 'rgba(14,18,24,0)');
    fadeBottom.addColorStop(1, 'rgba(14,18,24,1)');
    ctx.fillStyle = fadeBottom;
    ctx.fillRect(0, 496, c.width, 46);

    // Bottom minimal ring gauge reflecting REAL task completion
    const cx = 240;
    const cy = 640;
    const pct = total > 0 ? done / total : 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.stroke();

    if (pct > 0) {
      ctx.strokeStyle = '#6BA4E8';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, 62, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(243,244,246,0.82)';
    ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(pct * 100)}%`, cx, cy + 9);

    tex.needsUpdate = true;
  }

  function setTasks(tasks) {
    currentTasks = Array.isArray(tasks) ? tasks : [];
    draw(lastT);
  }

  draw(0);
  return { tex, draw, setTasks };
}

const mainScreenLive = createMainMonitorLive();
const sideScreenLive = createSideMonitorLive();
const agents = createAgentsManager({ scene, overlayEl: agentsBubblesEl });
const cozyProps = createCozyProps({ scene });

const PALETTE_STORAGE_KEY = 'qg3d.palette.v1';
const ROOM_PREFS_KEY = 'qg3d.roomPrefs.v1';

function loadSavedPalette() {
  try {
    const raw = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePalette(patch) {
  try {
    const cur = loadSavedPalette();
    window.localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify({ ...cur, ...patch }));
  } catch {
    // ignore storage errors
  }
}

function loadRoomPrefs() {
  try {
    const raw = window.localStorage.getItem(ROOM_PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveRoomPrefs(patch) {
  try {
    const cur = loadRoomPrefs();
    window.localStorage.setItem(ROOM_PREFS_KEY, JSON.stringify({ ...cur, ...patch }));
  } catch {
    // ignore storage errors
  }
}

// Live room-control palette targets (screens are strictly excluded)
const savedPalette = loadSavedPalette();
const paletteTargets = {
  wallMats: [],
  deskMats: [agents.getSideDeskMats().deskMat],
  accentMats: [agents.getSideDeskMats().accentMat, cozyProps.pomodoroAccentMat],
  wallColor: parseHexColor(savedPalette.wall),
  deskColor: parseHexColor(savedPalette.desk),
  accentColor: parseHexColor(savedPalette.accent),
};

function parseHexColor(val) {
  if (typeof val !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(val.trim())) return null;
  return new THREE.Color(val.trim());
}

// Apply saved accent/desk colors immediately to procedural props
if (paletteTargets.deskColor) {
  paletteTargets.deskMats.forEach((m) => m.color.copy(paletteTargets.deskColor));
}
if (paletteTargets.accentColor) {
  paletteTargets.accentMats.forEach((m) => m.color.copy(paletteTargets.accentColor));
}

// ---------------------------------------------------------------------------
// Subtle floating dust motes inside the warm desk lamp beam
// ---------------------------------------------------------------------------
function createDustMotes() {
  const count = 42;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const basePositions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const t = Math.random();
    const spread = 0.08 + t * 0.40;
    const x = THREE.MathUtils.lerp(0.26, -0.14, t) + (Math.random() - 0.5) * spread * 1.4;
    const y = THREE.MathUtils.lerp(1.14, 0.78, t) + (Math.random() - 0.5) * 0.06;
    const z = THREE.MathUtils.lerp(-1.24, -1.16, t) + (Math.random() - 0.5) * spread * 1.1;

    positions[i * 3] = basePositions[i * 3] = x;
    positions[i * 3 + 1] = basePositions[i * 3 + 1] = y;
    positions[i * 3 + 2] = basePositions[i * 3 + 2] = z;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const dc = document.createElement('canvas');
  dc.width = 32;
  dc.height = 32;
  const dctx = dc.getContext('2d');
  const dg = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  dg.addColorStop(0, 'rgba(255, 210, 155, 0.95)');
  dg.addColorStop(0.35, 'rgba(255, 184, 107, 0.35)');
  dg.addColorStop(1, 'rgba(255, 184, 107, 0)');
  dctx.fillStyle = dg;
  dctx.fillRect(0, 0, 32, 32);

  const mat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(dc),
    size: 0.018,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);
  return { points, mat, basePositions, phases, count };
}
const dust = createDustMotes();

// ---------------------------------------------------------------------------
// Interactive state (Lamp, PC mode, Moods, Camera focus)
// ---------------------------------------------------------------------------
const savedPrefs = loadRoomPrefs();
let lampOn = typeof savedPrefs.lampOn === 'boolean' ? savedPrefs.lampOn : true;
let lampHovered = false;
let pcMode = 'auto';
let lastTelemetryLoad = { cpu: 30, gpu: 30, temp: 46 };
let currentMood = typeof savedPrefs.mood === 'string' ? savedPrefs.mood : 'night';

const MOOD_PRESETS = {
  night: {
    moonIntensity: 2.85,
    moonColor: 0x74b0f2,
    windowFill: 3.15,
    windowColor: 0x6ba4e8,
    hemiIntensity: 0.42,
    lampMult: 1.0,
    veilOpacity: 0.075,
    backdropTint: 0xffffff,
    rainOpacity: 0.0,
  },
  rain: {
    moonIntensity: 2.15,
    moonColor: 0x648fc0,
    windowFill: 2.45,
    windowColor: 0x648fc0,
    hemiIntensity: 0.32,
    lampMult: 1.08,
    veilOpacity: 0.055,
    backdropTint: 0xb7c6d8,
    rainOpacity: 0.36,
  },
  focus: {
    moonIntensity: 0.85,
    moonColor: 0x5278a8,
    windowFill: 0.95,
    windowColor: 0x5278a8,
    hemiIntensity: 0.22,
    lampMult: 1.42,
    veilOpacity: 0.025,
    backdropTint: 0x7b8da6,
    rainOpacity: 0.0,
  },
};

const lampMaterials = { bulb: null, shadeInner: null };
const pcLedMats = [];
const fans = [];
let currentFanMult = 1.0;

const INTERACTIVE_IDS = new Set(Object.keys(ZONE_META));
const zoneRoots = new Map();
const raycastTargets = [];

let hoveredZoneId = null;

// Subtle warm wireframe bounding-box outline on hover (zero material tint / zero bloom)
const hoverOutlineMat = new THREE.LineBasicMaterial({
  color: 0xffb86b,
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
});
const hoverOutlineGeo = new THREE.BufferGeometry();
const hoverOutline = new THREE.LineSegments(hoverOutlineGeo, hoverOutlineMat);
hoverOutline.visible = false;
hoverOutline.renderOrder = 2;
scene.add(hoverOutline);
const tmpBox = new THREE.Box3();
const tmpEdgesCache = new Map();

function updateHoverOutline(zid) {
  if (!zid || zid === 'Desk_Lamp') {
    hoverOutline.visible = false;
    return;
  }
  const rootObj = zoneRoots.get(zid);
  if (!rootObj) {
    hoverOutline.visible = false;
    return;
  }
  let posArr = tmpEdgesCache.get(zid);
  if (!posArr) {
    tmpBox.setFromObject(rootObj);
    const pad = 0.014;
    const minX = tmpBox.min.x - pad;
    const minY = tmpBox.min.y - pad;
    const minZ = tmpBox.min.z - pad;
    const maxX = tmpBox.max.x + pad;
    const maxY = tmpBox.max.y + pad;
    const maxZ = tmpBox.max.z + pad;
    posArr = new Float32Array([
      minX, minY, minZ, maxX, minY, minZ,
      maxX, minY, minZ, maxX, minY, maxZ,
      maxX, minY, maxZ, minX, minY, maxZ,
      minX, minY, maxZ, minX, minY, minZ,
      minX, maxY, minZ, maxX, maxY, minZ,
      maxX, maxY, minZ, maxX, maxY, maxZ,
      maxX, maxY, maxZ, minX, maxY, maxZ,
      minX, maxY, maxZ, minX, maxY, minZ,
      minX, minY, minZ, minX, maxY, minZ,
      maxX, minY, minZ, maxX, maxY, minZ,
      maxX, minY, maxZ, maxX, maxY, maxZ,
      minX, minY, maxZ, minX, maxY, maxZ,
    ]);
    tmpEdgesCache.set(zid, posArr);
  }
  hoverOutlineGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  hoverOutlineGeo.computeBoundingSphere();
  hoverOutline.visible = true;
}

// Smooth camera transition (0.8s ease-out cubic, immediately cancellable by user drag)
const camAnim = {
  active: false,
  elapsed: 0,
  duration: 0.82,
  fromPos: new THREE.Vector3(),
  fromTarget: new THREE.Vector3(),
  toPos: new THREE.Vector3(),
  toTarget: new THREE.Vector3(),
};

function startCameraTransition(posArr, targetArr, duration = 0.82) {
  camAnim.fromPos.copy(camera.position);
  camAnim.fromTarget.copy(controls.target);
  camAnim.toPos.set(posArr[0], posArr[1], posArr[2]);
  camAnim.toTarget.set(targetArr[0], targetArr[1], targetArr[2]);
  camAnim.elapsed = 0;
  camAnim.duration = duration;
  camAnim.active = true;
}

controls.addEventListener('start', () => {
  camAnim.active = false;
});

function setMood(moodId, persist = true) {
  if (!MOOD_PRESETS[moodId]) return;
  currentMood = moodId;
  moodBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.mood === moodId));
  if (persist) saveRoomPrefs({ mood: moodId });
}
if (MOOD_PRESETS[currentMood]) {
  setMood(currentMood, false);
} else {
  currentMood = 'night';
  setMood('night', false);
}

function cycleMood() {
  const idx = MOODS.findIndex((m) => m.id === currentMood);
  setMood(MOODS[(idx + 1) % MOODS.length].id);
}

function resetView() {
  panelCtrl.close();
  btnGlobal.classList.add('is-hidden');
  startCameraTransition(
    [DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z],
    [DEFAULT_CAM_TARGET.x, DEFAULT_CAM_TARGET.y, DEFAULT_CAM_TARGET.z],
    0.78
  );
}

const panelCtrl = createPanelController({
  drawerEl: document.getElementById('inspector-drawer'),
  titleEl: document.getElementById('drawer-title'),
  subtitleEl: document.getElementById('drawer-subtitle'),
  bodyEl: document.getElementById('drawer-body'),
  closeBtn: document.getElementById('drawer-close'),
  onClose: () => {
    resetView();
  },
  onPcModeChange: (mode) => {
    pcMode = mode;
  },
  getPcMode: () => pcMode,
  onTasksChange: (tasks) => {
    sideScreenLive.setTasks(tasks);
  },
  onTelemetrySample: (sample) => {
    lastTelemetryLoad = sample;
  },
  onMainScreenUpdate: (meta) => {
    mainScreenLive.setData(meta);
  },
});

moodBtns.forEach((btn) => {
  btn.addEventListener('click', () => setMood(btn.dataset.mood));
});
btnGlobal.addEventListener('click', resetView);
btnReset.addEventListener('click', resetView);

// Agents mini-menu (demo team + toggle bubbles)
btnAgents.addEventListener('click', (e) => {
  e.stopPropagation();
  const isHidden = agentsMenu.classList.toggle('is-hidden');
  btnAgents.setAttribute('aria-expanded', String(!isHidden));
});
btnDemoAgents.addEventListener('click', () => {
  const next = !agents.isDemoEnabled();
  agents.setDemoEnabled(next);
  const st = btnDemoAgents.querySelector('[data-state]');
  if (st) {
    st.textContent = next ? 'ON' : 'OFF';
    st.classList.toggle('is-on', next);
  }
});
btnToggleBubbles.addEventListener('click', () => {
  const next = !agents.isBubblesVisible();
  agents.setBubblesVisible(next);
  const st = btnToggleBubbles.querySelector('[data-state]');
  if (st) {
    st.textContent = next ? 'ON' : 'OFF';
    st.classList.toggle('is-on', next);
  }
});
document.addEventListener('click', (e) => {
  if (!agentsMenu.classList.contains('is-hidden') && !e.target.closest('.agents-menu-wrap')) {
    agentsMenu.classList.add('is-hidden');
    btnAgents.setAttribute('aria-expanded', 'false');
  }
});

// SSE bridge for live agent events & room-control
const MOOD_ALIAS = { nuit: 'night', night: 'night', pluie: 'rain', rain: 'rain', focus: 'focus' };
function connectAgentStream() {
  if (typeof EventSource === 'undefined') return;
  const es = new EventSource('/api/agent-stream');
  es.addEventListener('snapshot', (e) => {
    try {
      const list = JSON.parse(e.data);
      if (Array.isArray(list)) list.forEach((ev) => agents.applyEvent(ev));
    } catch {
      // ignore malformed snapshot
    }
  });
  es.addEventListener('agent-event', (e) => {
    try {
      const ev = JSON.parse(e.data);
      agents.applyEvent(ev);
    } catch {
      // ignore malformed event
    }
  });
  es.addEventListener('room-control', (e) => {
    try {
      const cmd = JSON.parse(e.data);
      if (!cmd || typeof cmd !== 'object') return;
      if (cmd.action === 'mood') {
        const mapped = MOOD_ALIAS[String(cmd.value || '').toLowerCase()];
        if (mapped) setMood(mapped);
      } else if (cmd.action === 'lamp') {
        if (cmd.value === 'on' || cmd.value === true) {
          lampOn = true;
          saveRoomPrefs({ lampOn: true });
        } else if (cmd.value === 'off' || cmd.value === false) {
          lampOn = false;
          saveRoomPrefs({ lampOn: false });
        }
      } else if (cmd.action === 'palette' && cmd.value && typeof cmd.value === 'object') {
        const w = parseHexColor(cmd.value.wall);
        const d = parseHexColor(cmd.value.desk);
        const a = parseHexColor(cmd.value.accent);
        const patch = {};
        if (w) {
          paletteTargets.wallColor = w;
          patch.wall = cmd.value.wall.trim();
        }
        if (d) {
          paletteTargets.deskColor = d;
          patch.desk = cmd.value.desk.trim();
        }
        if (a) {
          paletteTargets.accentColor = a;
          patch.accent = cmd.value.accent.trim();
        }
        if (Object.keys(patch).length > 0) savePalette(patch);
      } else if (cmd.action === 'assign_task' && cmd.value && typeof cmd.value === 'object') {
        const worker = typeof cmd.value.worker === 'string' && cmd.value.worker.trim() ? cmd.value.worker.trim() : 'worker_1';
        const text = typeof cmd.value.text === 'string' ? cmd.value.text.trim() : '';
        if (text) {
          panelCtrl.addTask(text, worker === 'worker_2' ? 'W2' : 'W1');
          agents.applyEvent({ agentId: 'boss', state: 'delegating', target: worker, message: text });
        }
      }
    } catch {
      // ignore malformed control command
    }
  });
}
connectAgentStream();

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    resetView();
  }
});

// ---------------------------------------------------------------------------
// Load room.glb (read-only — never modified)
// ---------------------------------------------------------------------------
function resolveZoneId(obj) {
  let cur = obj;
  while (cur) {
    if (INTERACTIVE_IDS.has(cur.name)) return cur.name;
    cur = cur.parent;
  }
  return null;
}

const loader = new GLTFLoader();
loader.load(
  './models/room.glb',
  (gltf) => {
    const root = gltf.scene;

    root.traverse((obj) => {
      if (!obj.isMesh) return;

      const name = obj.name || '';
      const isGlass = name === 'PC_Glass_Front' || name === 'PC_Glass_Side' || name === 'Window_Glass';

      if (isGlass) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        // Fix 2: softer clearcoat & slight opacity drop on PC glass so fans stay razor crisp
        obj.material = new THREE.MeshPhysicalMaterial({
          color: name === 'Window_Glass' ? 0x6ba4e8 : 0x8ea4be,
          roughness: name === 'Window_Glass' ? 0.06 : 0.09,
          metalness: 0.03,
          transparent: true,
          opacity: name === 'Window_Glass' ? 0.14 : 0.11,
          depthWrite: false,
          reflectivity: 0.65,
          clearcoat: name === 'Window_Glass' ? 0.9 : 0.5,
          clearcoatRoughness: 0.06,
        });
      } else {
        obj.castShadow = true;
        obj.receiveShadow = true;

        // Fix 1: double-sided shadow occlusion on desk slab & rug to eliminate edge leaks
        if (name === 'Desk_Top' || name.startsWith('Rug_') || name === 'Desk_Mat') {
          if (obj.material) {
            obj.material = obj.material.clone();
            obj.material.shadowSide = THREE.DoubleSide;
          }
        }

        // Collect live-recolorable materials (walls, desk wood, accent — never screen textures)
        const isScreenMesh = name === 'Monitor_Main_Screen' || name === 'Monitor_Side_Screen';
        if (!isScreenMesh && obj.material && obj.material.color) {
          const matName = obj.material.name || '';
          if (matName === 'Wall_Slate' && !paletteTargets.wallMats.includes(obj.material)) {
            paletteTargets.wallMats.push(obj.material);
          } else if (name === 'Desk_Top' || name === 'Desk_Drawer_Front') {
            if (!name.startsWith('Desk_Top')) obj.material = obj.material.clone();
            if (!paletteTargets.deskMats.includes(obj.material)) {
              paletteTargets.deskMats.push(obj.material);
            }
          } else if (matName === 'Accent_Amber' && !paletteTargets.accentMats.includes(obj.material)) {
            paletteTargets.accentMats.push(obj.material);
          }
        }

        if (name === 'Monitor_Main_Screen') {
          obj.castShadow = false;
          obj.material = new THREE.MeshStandardMaterial({
            map: mainScreenLive.tex,
            emissiveMap: mainScreenLive.tex,
            emissive: new THREE.Color(0xffffff),
            emissiveIntensity: 0.92,
            roughness: 0.22,
            metalness: 0.05,
          });
        } else if (name === 'Monitor_Side_Screen') {
          obj.castShadow = false;
          obj.material = new THREE.MeshStandardMaterial({
            map: sideScreenLive.tex,
            emissiveMap: sideScreenLive.tex,
            emissive: new THREE.Color(0xffffff),
            emissiveIntensity: 0.86,
            roughness: 0.22,
            metalness: 0.05,
          });
        } else if (name === 'Desk_Lamp_Bulb') {
          obj.castShadow = false;
          obj.material = new THREE.MeshStandardMaterial({
            color: 0xffe4bc,
            emissive: new THREE.Color(0xffb86b),
            emissiveIntensity: 3.1,
            roughness: 0.12,
          });
          lampMaterials.bulb = obj.material;
        } else if (name === 'Lamp_Shade_Inner') {
          obj.castShadow = false;
          obj.material = new THREE.MeshStandardMaterial({
            color: 0xf4cfa0,
            emissive: new THREE.Color(0xffb86b),
            emissiveIntensity: 0.58,
            roughness: 0.35,
          });
          lampMaterials.shadeInner = obj.material;
        } else if (
          name === 'PC_LED_Bar_Top' ||
          name === 'PC_GPU_LED' ||
          name === 'PC_CPU_Ring' ||
          name === 'PC_Power_LED'
        ) {
          // Fix 2: calmer emissive on PC internal LEDs
          obj.castShadow = false;
          const ledMat = new THREE.MeshStandardMaterial({
            color: 0xffd2a8,
            emissive: new THREE.Color(0xffb86b),
            emissiveIntensity: 1.15,
            roughness: 0.24,
          });
          obj.material = ledMat;
          pcLedMats.push(ledMat);
        } else if (name === 'Monitor_Main_LED') {
          obj.castShadow = false;
          obj.material = new THREE.MeshStandardMaterial({
            color: 0x8cc2ff,
            emissive: new THREE.Color(0x6ba4e8),
            emissiveIntensity: 1.35,
            roughness: 0.2,
          });
        }
      }

      // Collect spinning PC fans
      if (/^PC_Fan_\d+$/.test(name)) {
        const axis = name === 'PC_Fan_3' ? 'x' : 'z';
        fans.push({ obj, axis, baseSpeed: name === 'PC_Fan_3' ? 4.2 : 3.6 + fans.length * 0.4 });
      }

      // Register interactive zone meshes (keep all original materials untouched on hover!)
      const zid = resolveZoneId(obj);
      if (zid && !isGlass) {
        obj.userData.zoneId = zid;
        raycastTargets.push(obj);
      }
    });

    // Store top-level interactive group roots for crisp bounding-box outlines
    root.traverse((obj) => {
      if (INTERACTIVE_IDS.has(obj.name)) {
        zoneRoots.set(obj.name, obj);
      }
    });

    scene.add(root);
    if (paletteTargets.wallColor) {
      paletteTargets.wallMats.forEach((m) => m.color.copy(paletteTargets.wallColor));
    }
    if (paletteTargets.deskColor) {
      paletteTargets.deskMats.forEach((m) => m.color.copy(paletteTargets.deskColor));
    }
    if (paletteTargets.accentColor) {
      paletteTargets.accentMats.forEach((m) => m.color.copy(paletteTargets.accentColor));
    }
    agents.attachToRoom(root);
  },
  undefined,
  (err) => console.error('Failed to load room.glb:', err)
);

// Register Pomodoro timer meshes as clickable
cozyProps.pomodoroRoot.traverse((obj) => {
  if (obj.isMesh) raycastTargets.push(obj);
});
zoneRoots.set('Pomodoro_Timer', cozyProps.pomodoroRoot);

// ---------------------------------------------------------------------------
// Raycasting (hover highlight + click vs orbit drag threshold)
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-999, -999);
let pointerDownPos = null;
let pointerMoved = false;

function setZoneHover(zid) {
  if (hoveredZoneId === zid) return;
  hoveredZoneId = zid;
  lampHovered = zid === 'Desk_Lamp';
  updateHoverOutline(zid);

  if (zid) {
    canvas.style.cursor = 'pointer';
    const meta = ZONE_META[zid];
    tooltipEl.textContent = meta ? `${meta.label}` : zid;
    tooltipEl.classList.add('is-visible');
  } else {
    canvas.style.cursor = 'grab';
    tooltipEl.classList.remove('is-visible');
  }
}

function pickZone(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(raycastTargets, false);
  return hits.length > 0 ? hits[0].object.userData.zoneId : null;
}

canvas.addEventListener('pointermove', (e) => {
  if (pointerDownPos) {
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    if (dx * dx + dy * dy > 36) pointerMoved = true;
  }

  const zid = pickZone(e.clientX, e.clientY);
  setZoneHover(zid);
  if (zid) {
    tooltipEl.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
  }
});

canvas.addEventListener('pointerleave', () => {
  setZoneHover(null);
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  pointerDownPos = { x: e.clientX, y: e.clientY };
  pointerMoved = false;
});

canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return;
  const wasDrag = pointerMoved;
  pointerDownPos = null;
  pointerMoved = false;
  if (wasDrag) return;

  const zid = pickZone(e.clientX, e.clientY);
  if (!zid) {
    if (panelCtrl.getActiveZone()) resetView();
    return;
  }

  const meta = ZONE_META[zid];
  if (!meta) return;

  if (zid === 'Desk_Lamp') {
    lampOn = !lampOn;
    saveRoomPrefs({ lampOn });
    return;
  }
  if (zid === 'Pomodoro_Timer') {
    cozyProps.togglePomodoro(e.shiftKey);
    return;
  }
  if (zid === 'Window_Frame') {
    cycleMood();
    return;
  }

  if (meta.hasPanel) {
    panelCtrl.open(meta);
    btnGlobal.classList.remove('is-hidden');
    if (meta.camera) {
      startCameraTransition(meta.camera.pos, meta.camera.target, 0.82);
    }
  }
});

// ---------------------------------------------------------------------------
// Resize handler
// ---------------------------------------------------------------------------
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
});

// ---------------------------------------------------------------------------
// Animation loop (60 fps, delta-based exponential damping)
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let elapsed = 0;
let lastMainDraw = -1;
let lastSideDraw = -1;
const tmpColorA = new THREE.Color();
const tmpColorB = new THREE.Color();
const ledSilentColor = new THREE.Color(0xffb86b);
const ledBoostColor = new THREE.Color(0x6ba4e8);

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  elapsed += delta;
  const damp = 1 - Math.exp(-6 * delta);
  const mood = MOOD_PRESETS[currentMood];

  // Smooth camera transition
  if (camAnim.active) {
    camAnim.elapsed += delta;
    const t = Math.min(1, camAnim.elapsed / camAnim.duration);
    const ease = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, ease);
    controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, ease);
    if (t >= 1) camAnim.active = false;
  }

  // Smooth mood & desk lamp lighting transitions
  const lampFactor = lampOn ? mood.lampMult : 0.0;
  lampSpot.intensity = THREE.MathUtils.lerp(lampSpot.intensity, 16.0 * lampFactor, damp);
  lampBounce.intensity = THREE.MathUtils.lerp(lampBounce.intensity, 0.72 * lampFactor, damp);
  dust.mat.opacity = THREE.MathUtils.lerp(dust.mat.opacity, lampOn ? 0.46 : 0.0, damp);
  if (lampMaterials.bulb) {
    const bulbTarget = lampOn
      ? 3.1 * Math.min(1.25, mood.lampMult) + (lampHovered ? 0.55 : 0)
      : lampHovered
        ? 0.24
        : 0.04;
    lampMaterials.bulb.emissiveIntensity = THREE.MathUtils.lerp(
      lampMaterials.bulb.emissiveIntensity,
      bulbTarget,
      damp
    );
  }
  if (lampMaterials.shadeInner) {
    const shadeTarget = lampOn
      ? 0.58 * Math.min(1.25, mood.lampMult) + (lampHovered ? 0.20 : 0)
      : lampHovered
        ? 0.10
        : 0.0;
    lampMaterials.shadeInner.emissiveIntensity = THREE.MathUtils.lerp(
      lampMaterials.shadeInner.emissiveIntensity,
      shadeTarget,
      damp
    );
  }

  moonLight.intensity = THREE.MathUtils.lerp(moonLight.intensity, mood.moonIntensity, damp);
  moonLight.color.lerp(tmpColorA.setHex(mood.moonColor), damp);
  windowFill.intensity = THREE.MathUtils.lerp(windowFill.intensity, mood.windowFill, damp);
  windowFill.color.lerp(tmpColorB.setHex(mood.windowColor), damp);
  hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, mood.hemiIntensity, damp);
  windowVeil.mat.opacity = THREE.MathUtils.lerp(windowVeil.mat.opacity, mood.veilOpacity, damp);
  backdropMat.color.lerp(tmpColorA.setHex(mood.backdropTint), damp);

  // PC fans & internal LED mode (Auto / Silent / Boost)
  let targetFanMult = 1.0;
  let targetLedInt = 1.05;
  let targetLedColor = ledSilentColor;
  let targetInnerLight = 0.36;

  if (pcMode === 'boost') {
    targetFanMult = 2.8;
    targetLedInt = 1.48;
    targetLedColor = ledBoostColor;
    targetInnerLight = 0.52;
  } else if (pcMode === 'silent') {
    targetFanMult = 0.85;
    targetLedInt = 0.92;
    targetLedColor = ledSilentColor;
    targetInnerLight = 0.30;
  } else {
    const loadPct = Math.max(lastTelemetryLoad.cpu ?? 0, lastTelemetryLoad.gpu ?? 0) / 100;
    const tempPct = lastTelemetryLoad.temp
      ? THREE.MathUtils.clamp((lastTelemetryLoad.temp - 40) / 40, 0, 1)
      : 0;
    const autoFactor = Math.max(loadPct, tempPct);
    targetFanMult = THREE.MathUtils.lerp(0.85, 2.9, autoFactor);
    targetLedInt = THREE.MathUtils.lerp(0.88, 1.42, autoFactor);
    targetInnerLight = THREE.MathUtils.lerp(0.30, 0.50, autoFactor);
    targetLedColor = autoFactor > 0.7 ? ledBoostColor : ledSilentColor;
  }

  currentFanMult = THREE.MathUtils.lerp(currentFanMult, targetFanMult, damp);
  for (let i = 0; i < fans.length; i++) {
    const f = fans[i];
    f.obj.rotation[f.axis] += delta * f.baseSpeed * currentFanMult;
  }
  pcInnerLight.color.lerp(targetLedColor, damp);
  pcInnerLight.intensity = THREE.MathUtils.lerp(pcInnerLight.intensity, targetInnerLight, damp);
  for (let i = 0; i < pcLedMats.length; i++) {
    pcLedMats[i].emissive.lerp(targetLedColor, damp);
    pcLedMats[i].emissiveIntensity = THREE.MathUtils.lerp(pcLedMats[i].emissiveIntensity, targetLedInt, damp);
  }

  // Dust motes drift
  const posAttr = dust.points.geometry.attributes.position;
  for (let i = 0; i < dust.count; i++) {
    const p = dust.phases[i];
    posAttr.array[i * 3] = dust.basePositions[i * 3] + Math.sin(elapsed * 0.32 + p) * 0.022;
    posAttr.array[i * 3 + 1] = dust.basePositions[i * 3 + 1] + Math.cos(elapsed * 0.24 + p * 1.3) * 0.018;
    posAttr.array[i * 3 + 2] = dust.basePositions[i * 3 + 2] + Math.sin(elapsed * 0.28 + p * 0.7) * 0.018;
  }
  posAttr.needsUpdate = true;

  // Window rain streaks animation
  rain.mat.opacity = THREE.MathUtils.lerp(rain.mat.opacity, mood.rainOpacity, damp);
  if (rain.mat.opacity > 0.01) {
    const rp = rain.lines.geometry.attributes.position;
    for (let i = 0; i < rain.count; i++) {
      const s = rain.streaks[i];
      s.y -= delta * rain.speeds[i];
      s.z += delta * 0.35;
      if (s.y < 0.84) {
        s.y = 2.08 + Math.random() * 0.12;
        s.z = -0.88 + Math.random() * 1.24;
      }
      rp.array[i * 6] = s.x;
      rp.array[i * 6 + 1] = s.y;
      rp.array[i * 6 + 2] = s.z;
      rp.array[i * 6 + 3] = s.x;
      rp.array[i * 6 + 4] = s.y - s.len;
      rp.array[i * 6 + 5] = s.z + 0.02;
    }
    rp.needsUpdate = true;
  }

  // Smooth live palette transitions
  if (paletteTargets.wallColor) {
    paletteTargets.wallMats.forEach((m) => m.color.lerp(paletteTargets.wallColor, damp));
  }
  if (paletteTargets.deskColor) {
    paletteTargets.deskMats.forEach((m) => m.color.lerp(paletteTargets.deskColor, damp));
  }
  if (paletteTargets.accentColor) {
    paletteTargets.accentMats.forEach((m) => m.color.lerp(paletteTargets.accentColor, damp));
  }

  // Update 3D agents, cozy props (cat + Pomodoro) & projected 2D micro-bubbles
  agents.update(delta, elapsed, camera, window.innerWidth, window.innerHeight);
  cozyProps.update(delta, elapsed);

  // Live screen CanvasTexture redraws (throttled cleanly for 60 fps headroom)
  if (elapsed - lastMainDraw > 0.10) {
    mainScreenLive.draw(elapsed, agents.getWorker1Activity());
    lastMainDraw = elapsed;
  }
  if (elapsed - lastSideDraw > 0.14) {
    sideScreenLive.draw(elapsed);
    lastSideDraw = elapsed;
  }

  controls.update();
  composer.render();
}
animate();
