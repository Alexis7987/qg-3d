import * as THREE from 'three';

const BADGE_COLORS = {
  boss: 0xffb86b,
  worker_1: 0x7aa2f7,
  worker_2: 0x86b89a,
};

const STATE_LABELS = {
  idle: '',
  reading: 'Lit',
  editing: 'Édite',
  running: 'Exécute',
  delegating: 'Délègue',
  done: 'Terminé',
};

const MAX_BUBBLE_LEN = 24;

function clampLabel(text) {
  const s = String(text || '').trim();
  return s.length > MAX_BUBBLE_LEN ? `${s.slice(0, MAX_BUBBLE_LEN - 1)}…` : s;
}

function makeRoundedMat(color, roughness = 0.72, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

// Cozy low-poly stylized character (no external rigged GLB, no T-pose)
function createAgentRig(
  id,
  { shirtColor, badgeColor, seated = false, seatY = 0.50, ringInner = 0.165, ringOuter = 0.192, ringY = 0.018 }
) {
  const root = new THREE.Group();
  root.name = `Agent_${id}`;

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = seated ? seatY : 0.0;
  root.add(bodyPivot);

  const skinMat = makeRoundedMat(0xe8cbb4, 0.78, 0.0);
  const hairMat = makeRoundedMat(id === 'boss' ? 0x2c2420 : id === 'worker_1' ? 0x2a2d36 : 0x3b2d22, 0.85, 0.0);
  const shirtMat = makeRoundedMat(shirtColor, 0.82, 0.02);
  const pantsMat = makeRoundedMat(0x202530, 0.88, 0.02);
  const shoeMat = makeRoundedMat(0x161920, 0.72, 0.06);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.35 });
  const badgeMat = new THREE.MeshStandardMaterial({
    color: badgeColor,
    emissive: new THREE.Color(badgeColor),
    emissiveIntensity: 0.58,
    roughness: 0.36,
  });

  // Legs
  if (seated) {
    [-0.065, 0.065].forEach((lx) => {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.14, 4, 8), pantsMat);
      thigh.rotation.x = Math.PI * 0.5;
      thigh.position.set(lx, 0.03, 0.10);
      thigh.castShadow = true;
      bodyPivot.add(thigh);

      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.24, 4, 8), pantsMat);
      shin.position.set(lx, -0.14, 0.19);
      shin.castShadow = true;
      bodyPivot.add(shin);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.048, 0.11), shoeMat);
      shoe.position.set(lx, -0.29, 0.22);
      shoe.castShadow = true;
      bodyPivot.add(shoe);
    });
  } else {
    [-0.068, 0.068].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.28, 4, 8), pantsMat);
      leg.position.set(lx, 0.22, 0);
      leg.castShadow = true;
      bodyPivot.add(leg);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.052, 0.12), shoeMat);
      shoe.position.set(lx, 0.026, 0.025);
      shoe.castShadow = true;
      bodyPivot.add(shoe);
    });
  }

  // Torso group (leans for editing/reading, breathes gently)
  const torsoBaseY = seated ? 0.21 : 0.52;
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, torsoBaseY, 0);
  bodyPivot.add(torsoGroup);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.17, 6, 12), shirtMat);
  torso.scale.set(1.06, 1.0, 0.78);
  torso.castShadow = true;
  torso.receiveShadow = true;
  torsoGroup.add(torso);

  // Subtle color badge on chest (clearly legible in 3/4 isometric framing)
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.014, 16), badgeMat);
  badge.rotation.x = Math.PI * 0.5;
  badge.position.set(0.056, 0.068, 0.095);
  torsoGroup.add(badge);

  // Subtle shoulder color pin so badge color remains readable from side angles
  const shoulderBadge = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), badgeMat);
  shoulderBadge.position.set(0.145, 0.115, 0.015);
  torsoGroup.add(shoulderBadge);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.255, 0.005);
  torsoGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 14), skinMat);
  head.scale.set(1.0, 1.04, 0.96);
  head.castShadow = true;
  headGroup.add(head);

  // Stylized hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.124, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 0.012, -0.012);
  hair.rotation.x = -0.18;
  hair.castShadow = true;
  headGroup.add(hair);

  // Minimal expressive eyes
  [-0.042, 0.042].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), eyeMat);
    eye.position.set(ex, 0.005, 0.105);
    headGroup.add(eye);
  });

  // Subtle cozy collar / boss scarf accent
  if (id === 'boss') {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.092, 0.022, 8, 16),
      makeRoundedMat(0x2a2420, 0.88, 0.0)
    );
    scarf.rotation.x = Math.PI * 0.5;
    scarf.position.set(0, 0.155, 0);
    torsoGroup.add(scarf);
  }

  // Articulated arms (natural relaxed downward angle — never T-pose)
  function buildArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.148, 0.095, 0);
    torsoGroup.add(pivot);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.15, 4, 8), shirtMat);
    sleeve.position.set(0, -0.095, 0);
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), skinMat);
    hand.position.set(0, -0.195, 0.012);
    pivot.add(hand);

    pivot.rotation.z = side * 0.16;
    pivot.rotation.x = -0.10;
    return pivot;
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Small white reading sheet prop (shown when state === 'reading')
  const sheetGroup = new THREE.Group();
  sheetGroup.position.set(0, 0.01, 0.245);
  sheetGroup.visible = false;
  const sheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.19, 0.008),
    new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.9 })
  );
  sheet.rotation.x = -0.35;
  sheet.castShadow = true;
  sheetGroup.add(sheet);
  // Two tiny ink lines so it reads as a document
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x6b7280 });
  [0.04, 0.0, -0.04].forEach((ly, idx) => {
    const ln = new THREE.Mesh(new THREE.PlaneGeometry(idx === 2 ? 0.075 : 0.105, 0.008), lineMat);
    ln.position.set(-0.005, ly, 0.005);
    ln.rotation.x = -0.35;
    sheetGroup.add(ln);
  });
  torsoGroup.add(sheetGroup);

  // Small status ring at base (very discrete when idle, softly brightens when active)
  const indicatorMat = new THREE.MeshBasicMaterial({
    color: badgeColor,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  const baseRing = new THREE.Mesh(new THREE.RingGeometry(ringInner, ringOuter, 36), indicatorMat);
  baseRing.rotation.x = -Math.PI * 0.5;
  baseRing.position.y = ringY;
  root.add(baseRing);

  return {
    id,
    root,
    bodyPivot,
    torsoGroup,
    torsoBaseY,
    headGroup,
    leftArm,
    rightArm,
    sheetGroup,
    indicatorMat,
    badgeColor,
    baseRotY: 0,
    targetRotY: 0,
    state: 'idle',
    target: null,
    message: '',
    doneTimer: 0,
    activityLevel: 0,
    anchorOffsetY: seated ? 1.18 : 1.16,
    deskTarget: new THREE.Vector3(),
  };
}

// Compact side workstation for worker_2 (clear of window & PC_Case)
function createSideWorkstation() {
  const group = new THREE.Group();
  group.name = 'Agent_SideDesk';

  const woodMat = makeRoundedMat(0x4a3222, 0.44, 0.02);
  const metalMat = makeRoundedMat(0x1d2128, 0.40, 0.78);
  const fabricMat = makeRoundedMat(0x232832, 0.90, 0.0);
  const accentMat = makeRoundedMat(0x86b89a, 0.52, 0.06);

  // Desk top (compact 0.78 x 0.46 m at y = 0.72)
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.032, 0.46), woodMat);
  top.position.set(0, 0.704, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  // Minimal metal legs
  const legGeo = new THREE.BoxGeometry(0.026, 0.69, 0.026);
  [
    [-0.34, -0.19],
    [0.34, -0.19],
    [-0.34, 0.19],
    [0.34, 0.19],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, metalMat);
    leg.position.set(lx, 0.345, lz);
    leg.castShadow = true;
    group.add(leg);
  });

  // Compact low-profile monitor
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.04), metalMat);
  stand.position.set(0, 0.77, -0.14);
  group.add(stand);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.25, 0.022), metalMat);
  bezel.position.set(0, 0.91, -0.14);
  bezel.castShadow = true;
  group.add(bezel);

  // Tiny canvas screen texture for worker_2
  const scrCanvas = document.createElement('canvas');
  scrCanvas.width = 256;
  scrCanvas.height = 144;
  const sctx = scrCanvas.getContext('2d');
  const scrTex = new THREE.CanvasTexture(scrCanvas);
  scrTex.colorSpace = THREE.SRGBColorSpace;

  const scrMat = new THREE.MeshStandardMaterial({
    map: scrTex,
    emissiveMap: scrTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.78,
    roughness: 0.25,
  });
  const scrMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.385, 0.215), scrMat);
  scrMesh.position.set(0, 0.91, -0.128);
  group.add(scrMesh);

  // Small keyboard & mouse pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.004, 0.20), makeRoundedMat(0x1b1f27, 0.94, 0.0));
  pad.position.set(0, 0.722, 0.07);
  group.add(pad);

  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.10), makeRoundedMat(0x282e38, 0.65, 0.05));
  kb.position.set(-0.02, 0.730, 0.075);
  kb.castShadow = true;
  group.add(kb);

  // Minimal discrete indicator dot above monitor corner
  const statusDotMat = new THREE.MeshStandardMaterial({
    color: 0x86b89a,
    emissive: new THREE.Color(0x86b89a),
    emissiveIntensity: 0.3,
    roughness: 0.3,
  });
  const statusDot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), statusDotMat);
  statusDot.position.set(0.18, 1.01, -0.126);
  group.add(statusDot);

  // Subtle accent coaster / pen cup
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.068, 12), accentMat);
  cup.position.set(0.29, 0.754, -0.09);
  cup.castShadow = true;
  group.add(cup);

  // Minimal stool positioned in front of desk
  const stool = new THREE.Group();
  stool.position.set(0, 0, 0.42);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.155, 0.055, 18), fabricMat);
  seat.position.y = 0.47;
  seat.castShadow = true;
  seat.receiveShadow = true;
  stool.add(seat);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.024, 0.44, 12), metalMat);
  pole.position.y = 0.24;
  stool.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.024, 18), metalMat);
  base.position.y = 0.012;
  stool.add(base);
  group.add(stool);

  function drawScreen(t, state) {
    sctx.fillStyle = '#0E1218';
    sctx.fillRect(0, 0, 256, 144);
    sctx.fillStyle = '#141922';
    sctx.fillRect(0, 0, 256, 20);

    const activeColor = state === 'running' ? '#FFB86B' : '#86B89A';
    sctx.fillStyle = activeColor;
    sctx.beginPath();
    sctx.arc(14, 10, 3.5, 0, Math.PI * 2);
    sctx.fill();

    const speed = state === 'editing' ? 3.4 : state === 'running' ? 2.2 : 0.6;
    const rows = state === 'running' ? 7 : 6;
    for (let i = 0; i < rows; i++) {
      const y = 32 + i * 16;
      const pulse = 0.72 + Math.sin(t * speed + i * 0.9) * 0.18;
      const w = state === 'idle' ? 72 + ((i * 29) % 70) : 84 + Math.round(((Math.sin(t * speed * 0.7 + i) + 1) * 0.5) * 110);
      sctx.fillStyle = i === 0 || (state === 'running' && i === 3) ? activeColor : 'rgba(156,163,175,0.52)';
      sctx.globalAlpha = pulse;
      sctx.fillRect(18, y, Math.min(212, w), 6);
    }
    sctx.globalAlpha = 1;
    scrTex.needsUpdate = true;
  }

  drawScreen(0, 'idle');
  return { group, woodMat, accentMat, statusDotMat, drawScreen };
}

export function createAgentsManager({ scene, overlayEl }) {
  const agentsRoot = new THREE.Group();
  agentsRoot.name = 'Agents_Layer';
  scene.add(agentsRoot);

  // Create 3 stylized agents (with floor rings sized cleanly outside chair/stool bases)
  const boss = createAgentRig('boss', {
    shirtColor: 0x3b332b,
    badgeColor: BADGE_COLORS.boss,
    seated: false,
    ringInner: 0.17,
    ringOuter: 0.198,
    ringY: 0.018,
  });
  const worker1 = createAgentRig('worker_1', {
    shirtColor: 0x2a3444,
    badgeColor: BADGE_COLORS.worker_1,
    seated: true,
    seatY: 0.56,
    ringInner: 0.35,
    ringOuter: 0.382,
    ringY: 0.018,
  });
  worker1.root.scale.setScalar(1.06);
  const worker2 = createAgentRig('worker_2', {
    shirtColor: 0x283630,
    badgeColor: BADGE_COLORS.worker_2,
    seated: true,
    seatY: 0.50,
    ringInner: 0.245,
    ringOuter: 0.275,
    ringY: 0.016,
  });

  // Boss stands behind/right of Chair on the rug, looking toward workers
  boss.root.position.set(0.76, 0.012, 0.24);
  boss.baseRotY = -2.42;
  boss.targetRotY = boss.baseRotY;
  boss.root.rotation.y = boss.baseRotY;

  // Worker 1 default (snaps to Chair when room.glb loads)
  worker1.root.position.set(-0.10, 0.012, -0.30);
  worker1.baseRotY = Math.PI + 0.42;
  worker1.targetRotY = worker1.baseRotY;
  worker1.root.rotation.y = worker1.baseRotY;
  worker1.deskTarget.set(-0.16, 0.86, -1.24);

  // Worker 2 compact side desk (front-left open parquet, clear of window z∈[-0.88,0.44] & PC_Case)
  const sideStation = createSideWorkstation();
  sideStation.group.position.set(-1.32, 0.0, 1.12);
  sideStation.group.rotation.y = Math.PI * 0.5 + 0.14;
  agentsRoot.add(sideStation.group);

  // Place worker 2 cleanly onto its stool facing the compact desk
  const stoolWorldPos = new THREE.Vector3(0, 0.0, 0.42);
  sideStation.group.updateMatrixWorld(true);
  stoolWorldPos.applyMatrix4(sideStation.group.matrixWorld);
  worker2.root.position.set(stoolWorldPos.x, 0.0, stoolWorldPos.z);
  worker2.baseRotY = sideStation.group.rotation.y + Math.PI;
  worker2.targetRotY = worker2.baseRotY;
  worker2.root.rotation.y = worker2.baseRotY;

  const w2DeskWorld = new THREE.Vector3(0, 0.86, -0.05);
  w2DeskWorld.applyMatrix4(sideStation.group.matrixWorld);
  worker2.deskTarget.copy(w2DeskWorld);

  agentsRoot.add(boss.root, worker1.root, worker2.root);
  const agentsMap = new Map([
    ['boss', boss],
    ['worker_1', worker1],
    ['worker_2', worker2],
  ]);

  // Subtle status indicator dot on main monitor bezel
  const mainDotMat = new THREE.MeshStandardMaterial({
    color: BADGE_COLORS.worker_1,
    emissive: new THREE.Color(BADGE_COLORS.worker_1),
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });
  const mainDot = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), mainDotMat);
  mainDot.position.set(0.24, 1.32, -1.52);
  mainDot.visible = false;
  agentsRoot.add(mainDot);

  // Flying delegation ticket / note pool
  const flyingNotes = [];
  const noteGeo = new THREE.BoxGeometry(0.11, 0.012, 0.085);
  function spawnTicket(fromPos, toPos, colorHex = BADGE_COLORS.boss) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf4ede0,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.35,
      roughness: 0.72,
    });
    const mesh = new THREE.Mesh(noteGeo, mat);
    mesh.castShadow = true;
    agentsRoot.add(mesh);
    flyingNotes.push({
      mesh,
      mat,
      start: fromPos.clone(),
      end: toPos.clone(),
      t: 0,
      duration: 0.95,
    });
  }

  // Minimal 2D HTML bubbles (only above active agents, toggleable)
  let showBubbles = true;
  const bubbleEls = new Map();
  if (overlayEl) {
    for (const [id, agent] of agentsMap.entries()) {
      const hex = `#${agent.badgeColor.toString(16).padStart(6, '0')}`;
      const el = document.createElement('div');
      el.className = 'agent-bubble';
      el.style.setProperty('--bubble-accent', hex);
      const dot = document.createElement('span');
      dot.className = 'agent-bubble-dot';
      dot.style.backgroundColor = hex;
      const txt = document.createElement('span');
      txt.className = 'agent-bubble-text';
      el.append(dot, txt);
      overlayEl.appendChild(el);
      bubbleEls.set(id, { el, txt });
    }
  }

  function updateBubbleText(agent) {
    const ref = bubbleEls.get(agent.id);
    if (!ref) return;
    if (agent.state === 'idle') {
      ref.txt.textContent = '';
      ref.el.classList.remove('is-visible');
      return;
    }
    const base = agent.message || STATE_LABELS[agent.state] || agent.state;
    ref.txt.textContent = clampLabel(base);
  }

  function applyEvent(ev) {
    if (!ev || !ev.agentId) return;
    const agent = agentsMap.get(ev.agentId);
    if (!agent) return;
    const nextState = ev.state || 'idle';
    agent.state = nextState;
    agent.target = ev.target || null;
    agent.message = ev.message || '';
    agent.doneTimer = nextState === 'done' ? 1.8 : 0;

    if (nextState === 'delegating') {
      const destAgent = (ev.target && agentsMap.get(ev.target)) || worker1;
      const dx = destAgent.root.position.x - agent.root.position.x;
      const dz = destAgent.root.position.z - agent.root.position.z;
      agent.targetRotY = Math.atan2(dx, dz);

      const start = agent.root.position.clone().add(new THREE.Vector3(0, 0.88, 0));
      const end = destAgent.deskTarget.clone();
      spawnTicket(start, end, agent.badgeColor);
    } else if (agent.id === 'boss') {
      agent.targetRotY = agent.baseRotY;
    }

    updateBubbleText(agent);
  }

  function attachToRoom(roomRoot) {
    const chair = roomRoot.getObjectByName('Chair');
    if (chair) {
      // Gently pivot Chair outward so worker_1 faces Monitor_Main in 3/4 view (clear of backrest)
      chair.position.set(-0.28, 0.012, -0.46);
      chair.rotation.y = -0.78;
      chair.updateMatrixWorld(true);
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      chair.getWorldPosition(pos);
      chair.getWorldQuaternion(quat);
      const euler = new THREE.Euler().setFromQuaternion(quat, 'YXZ');

      worker1.root.position.set(pos.x, pos.y, pos.z);
      worker1.baseRotY = euler.y + Math.PI;
      worker1.targetRotY = worker1.baseRotY;
      worker1.root.rotation.y = worker1.baseRotY;
    }
    const deskTop = roomRoot.getObjectByName('Desk_Top');
    if (deskTop) {
      const b = new THREE.Box3().setFromObject(deskTop);
      worker1.deskTarget.set(-0.16, b.max.y + 0.12, (b.min.z + b.max.z) * 0.5 + 0.12);
    }
    const monMain = roomRoot.getObjectByName('Monitor_Main_Screen');
    if (monMain) {
      const mb = new THREE.Box3().setFromObject(monMain);
      mainDot.position.set(mb.max.x - 0.04, mb.max.y - 0.03, mb.max.z + 0.015);
      mainDot.visible = true;
    }
  }

  // Demo team scenario
  let demoActive = false;
  let demoTimer = 0;
  let demoStep = -1;
  const DEMO_SCRIPT = [
    { t: 0.0, ev: { agentId: 'boss', state: 'delegating', target: 'worker_1', message: 'Assigne src/main.js' } },
    { t: 1.4, ev: { agentId: 'worker_1', state: 'reading', message: 'Lit src/main.js' } },
    { t: 3.6, ev: { agentId: 'boss', state: 'delegating', target: 'worker_2', message: 'Assigne style.css' } },
    { t: 4.4, ev: { agentId: 'worker_1', state: 'editing', message: 'Édite src/main.js' } },
    { t: 5.2, ev: { agentId: 'worker_2', state: 'reading', message: 'Lit style.css' } },
    { t: 7.4, ev: { agentId: 'boss', state: 'idle', message: '' } },
    { t: 7.8, ev: { agentId: 'worker_2', state: 'editing', message: 'Édite style.css' } },
    { t: 9.8, ev: { agentId: 'worker_1', state: 'running', message: 'Lance npm run build' } },
    { t: 11.4, ev: { agentId: 'worker_2', state: 'running', message: 'Vérifie le rendu' } },
    { t: 13.0, ev: { agentId: 'worker_1', state: 'done', message: 'Build OK' } },
    { t: 14.0, ev: { agentId: 'worker_2', state: 'done', message: 'Styles prêts' } },
    { t: 16.5, ev: { agentId: 'boss', state: 'idle', message: '' } },
  ];

  function setDemoEnabled(enabled) {
    demoActive = Boolean(enabled);
    demoTimer = 0;
    demoStep = -1;
    if (!demoActive) {
      for (const id of ['boss', 'worker_1', 'worker_2']) {
        applyEvent({ agentId: id, state: 'idle', message: '' });
      }
    }
  }

  function setBubblesVisible(visible) {
    showBubbles = Boolean(visible);
    if (!showBubbles) {
      for (const { el } of bubbleEls.values()) el.classList.remove('is-visible');
    }
  }

  let lastSideScrDraw = -1;
  const projVec = new THREE.Vector3();

  function update(delta, elapsed, camera, width, height) {
    const damp = 1 - Math.exp(-6.5 * delta);
    const fastDamp = 1 - Math.exp(-10 * delta);

    // Demo script progression
    if (demoActive) {
      demoTimer += delta;
      while (demoStep + 1 < DEMO_SCRIPT.length && demoTimer >= DEMO_SCRIPT[demoStep + 1].t) {
        demoStep += 1;
        applyEvent(DEMO_SCRIPT[demoStep].ev);
      }
      if (demoTimer > 18.2) {
        demoTimer = 0;
        demoStep = -1;
      }
    }

    // Animate each agent smoothly via delta damping
    for (const [id, a] of agentsMap.entries()) {
      if (a.state === 'done') {
        a.doneTimer -= delta;
        if (a.doneTimer <= 0) {
          a.state = 'idle';
          a.message = '';
          updateBubbleText(a);
        }
      }

      // Smooth facing rotation (shortest arc)
      let diff = a.targetRotY - a.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.root.rotation.y += diff * damp;

      // Default idle targets
      let torsoY = a.torsoBaseY + Math.sin(elapsed * 1.9 + (id === 'worker_1' ? 1.1 : id === 'worker_2' ? 2.4 : 0)) * 0.009;
      let torsoPitch = 0.02;
      let headPitch = 0.0;
      let headYaw = 0.0;
      let lArmX = -0.14;
      let rArmX = -0.14;
      let lArmZ = -0.16;
      let rArmZ = 0.16;
      let showSheet = false;
      let ringOpacity = 0.10;
      let activity = 0.0;

      if (a.state === 'reading') {
        torsoPitch = 0.10;
        headPitch = 0.24 + Math.sin(elapsed * 1.4) * 0.04;
        headYaw = Math.sin(elapsed * 1.1) * 0.12;
        lArmX = -1.05 + Math.sin(elapsed * 1.8) * 0.04;
        rArmX = -1.05 + Math.sin(elapsed * 1.8 + 0.6) * 0.04;
        lArmZ = 0.26;
        rArmZ = -0.26;
        showSheet = true;
        ringOpacity = 0.52;
        activity = 0.35;
      } else if (a.state === 'editing') {
        torsoPitch = 0.20;
        headPitch = 0.14;
        lArmX = -0.92 + Math.sin(elapsed * 14.0) * 0.12;
        rArmX = -0.92 + Math.cos(elapsed * 14.8 + 0.8) * 0.12;
        lArmZ = 0.12;
        rArmZ = -0.12;
        ringOpacity = 0.62;
        activity = 1.0;
      } else if (a.state === 'running') {
        torsoPitch = -0.02;
        headPitch = Math.sin(elapsed * 4.2) * 0.07;
        lArmX = -0.35;
        rArmX = -0.35;
        ringOpacity = 0.56;
        activity = 0.65;
      } else if (a.state === 'delegating') {
        torsoPitch = 0.06;
        rArmX = -1.35 + Math.sin(elapsed * 3.0) * 0.08;
        rArmZ = -0.10;
        lArmX = -0.24;
        headPitch = -0.04;
        ringOpacity = 0.64;
        activity = 0.8;
      } else if (a.state === 'done') {
        torsoPitch = -0.03;
        rArmX = -1.95;
        rArmZ = 0.38 + Math.sin(elapsed * 10.5) * 0.24;
        headPitch = Math.sin(elapsed * 5.0) * 0.06;
        ringOpacity = 0.54;
        activity = 0.5;
      }

      a.torsoGroup.position.y = THREE.MathUtils.lerp(a.torsoGroup.position.y, torsoY, damp);
      a.torsoGroup.rotation.x = THREE.MathUtils.lerp(a.torsoGroup.rotation.x, torsoPitch, damp);
      a.headGroup.rotation.x = THREE.MathUtils.lerp(a.headGroup.rotation.x, headPitch, damp);
      a.headGroup.rotation.y = THREE.MathUtils.lerp(a.headGroup.rotation.y, headYaw, damp);
      a.leftArm.rotation.x = THREE.MathUtils.lerp(a.leftArm.rotation.x, lArmX, fastDamp);
      a.rightArm.rotation.x = THREE.MathUtils.lerp(a.rightArm.rotation.x, rArmX, fastDamp);
      a.leftArm.rotation.z = THREE.MathUtils.lerp(a.leftArm.rotation.z, lArmZ, fastDamp);
      a.rightArm.rotation.z = THREE.MathUtils.lerp(a.rightArm.rotation.z, rArmZ, fastDamp);
      a.sheetGroup.visible = showSheet;
      if (showSheet) {
        a.sheetGroup.rotation.z = Math.sin(elapsed * 1.6) * 0.04;
      }
      a.indicatorMat.opacity = THREE.MathUtils.lerp(a.indicatorMat.opacity, ringOpacity, damp);
      a.activityLevel = THREE.MathUtils.lerp(a.activityLevel, activity, damp);

      // Update projected 2D bubble precisely above the agent's real world head position
      const bRef = bubbleEls.get(id);
      if (bRef && showBubbles && a.state !== 'idle') {
        a.headGroup.getWorldPosition(projVec);
        projVec.y += 0.26;
        projVec.project(camera);
        if (projVec.z >= -1 && projVec.z <= 1) {
          const sx = (projVec.x * 0.5 + 0.5) * width;
          const sy = (-projVec.y * 0.5 + 0.5) * height;
          bRef.el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, calc(-100% - 12px))`;
          bRef.el.classList.add('is-visible');
        } else {
          bRef.el.classList.remove('is-visible');
        }
      } else if (bRef) {
        bRef.el.classList.remove('is-visible');
      }
    }

    // Update flying delegation notes
    for (let i = flyingNotes.length - 1; i >= 0; i--) {
      const n = flyingNotes[i];
      n.t += delta / n.duration;
      if (n.t >= 1) {
        agentsRoot.remove(n.mesh);
        n.mat.dispose();
        flyingNotes.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - n.t, 3);
      n.mesh.position.lerpVectors(n.start, n.end, ease);
      n.mesh.position.y += Math.sin(n.t * Math.PI) * 0.42;
      n.mesh.rotation.y = elapsed * 2.2;
      n.mesh.rotation.z = Math.sin(n.t * Math.PI * 2) * 0.25;
      n.mesh.scale.setScalar(1 - n.t * 0.35);
    }

    // Monitor status dots & worker_2 compact screen refresh
    const w1Active = worker1.state === 'running' || worker1.state === 'editing';
    mainDotMat.emissiveIntensity = THREE.MathUtils.lerp(
      mainDotMat.emissiveIntensity,
      w1Active ? (worker1.state === 'running' ? 1.15 : 0.72) : 0.0,
      damp
    );
    mainDotMat.color.setHex(worker1.state === 'running' ? 0xffb86b : BADGE_COLORS.worker_1);
    mainDotMat.emissive.setHex(worker1.state === 'running' ? 0xffb86b : BADGE_COLORS.worker_1);

    const w2Active = worker2.state === 'running' || worker2.state === 'editing';
    sideStation.statusDotMat.emissiveIntensity = THREE.MathUtils.lerp(
      sideStation.statusDotMat.emissiveIntensity,
      w2Active ? (worker2.state === 'running' ? 1.15 : 0.72) : 0.16,
      damp
    );
    sideStation.statusDotMat.color.setHex(worker2.state === 'running' ? 0xffb86b : BADGE_COLORS.worker_2);
    sideStation.statusDotMat.emissive.setHex(worker2.state === 'running' ? 0xffb86b : BADGE_COLORS.worker_2);

    if (elapsed - lastSideScrDraw > 0.14) {
      sideStation.drawScreen(elapsed, worker2.state);
      lastSideScrDraw = elapsed;
    }
  }

  return {
    attachToRoom,
    applyEvent,
    update,
    setDemoEnabled,
    isDemoEnabled: () => demoActive,
    setBubblesVisible,
    isBubblesVisible: () => showBubbles,
    getWorker1Activity: () => worker1.activityLevel,
    getSideDeskMats: () => ({ deskMat: sideStation.woodMat, accentMat: sideStation.accentMat }),
  };
}
