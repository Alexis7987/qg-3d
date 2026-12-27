import * as THREE from 'three';

const WORK_SECONDS = 25 * 60;
const DEMO_SECONDS = 5;

function makeMat(color, roughness = 0.78, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

// Cozy low-poly sleeping cat curled up on the rug
function createSleepingCat() {
  const root = new THREE.Group();
  root.name = 'Cozy_Cat';

  const furMat = makeMat(0xb9855a, 0.90, 0.0);
  const bellyMat = makeMat(0xdfd1be, 0.92, 0.0);
  const earInnerMat = makeMat(0x8e5c4a, 0.88, 0.0);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x261d18 });

  // Soft small cushion/mat beneath cat for grounding
  const padMat = makeMat(0x282d36, 0.95, 0.0);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.195, 0.022, 18), padMat);
  pad.position.y = 0.011;
  pad.receiveShadow = true;
  pad.castShadow = true;
  root.add(pad);

  // Breathing body group
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.022;
  root.add(bodyGroup);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), furMat);
  torso.scale.set(1.24, 0.68, 0.94);
  torso.position.set(-0.02, 0.066, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Head resting low over tucked front paws (loaf pose)
  const headGroup = new THREE.Group();
  headGroup.position.set(0.10, 0.095, 0.0);
  headGroup.rotation.set(0.06, -0.22, -0.06);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), furMat);
  head.scale.set(1.06, 0.95, 1.02);
  head.castShadow = true;
  headGroup.add(head);

  // Cute muzzle
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.030, 8, 6), bellyMat);
  muzzle.scale.set(1.08, 0.70, 0.85);
  muzzle.position.set(0.056, -0.012, 0.0);
  headGroup.add(muzzle);

  // Little nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.010, 6, 6), earInnerMat);
  nose.position.set(0.083, -0.002, 0.0);
  headGroup.add(nose);

  // Closed sleepy eyes
  [-0.028, 0.028].forEach((ez) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.005, 0.022), eyeMat);
    eye.position.set(0.062, 0.014, ez);
    eye.rotation.y = ez > 0 ? -0.35 : 0.35;
    headGroup.add(eye);
  });

  // Two crisp pointed ears clearly legible from isometric view
  const earGeo = new THREE.ConeGeometry(0.030, 0.062, 4);
  const leftEar = new THREE.Mesh(earGeo, furMat);
  leftEar.position.set(-0.004, 0.078, -0.044);
  leftEar.rotation.set(-0.26, 0.3, 0.08);
  leftEar.castShadow = true;
  headGroup.add(leftEar);

  const rightEar = new THREE.Mesh(earGeo, furMat);
  rightEar.position.set(-0.004, 0.078, 0.044);
  rightEar.rotation.set(0.26, -0.3, 0.08);
  rightEar.castShadow = true;
  headGroup.add(rightEar);

  // Exactly 2 discrete front paws tucked symmetrically under the chest (loaf pose)
  [-0.034, 0.034].forEach((pz) => {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), bellyMat);
    paw.scale.set(1.22, 0.58, 0.88);
    paw.position.set(0.112, 0.016, pz);
    paw.castShadow = true;
    bodyGroup.add(paw);
  });

  // Single smooth curled tail hugging the rear/side of the body
  const tail = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.020, 8, 18, Math.PI * 0.92),
    furMat
  );
  tail.rotation.x = Math.PI * 0.5;
  tail.rotation.z = Math.PI * 0.58;
  tail.position.set(-0.055, 0.022, 0.018);
  tail.castShadow = true;
  bodyGroup.add(tail);

  return { root, bodyGroup, rightEar };
}

// Compact desk Pomodoro timer that drops small tokens when a session finishes
function createPomodoroTimer(sceneParent) {
  const root = new THREE.Group();
  root.name = 'Pomodoro_Timer';

  const bodyMat = makeMat(0x1b1f27, 0.56, 0.25);
  const accentMat = makeMat(0xd97b48, 0.45, 0.12);
  const baseMat = makeMat(0x14171d, 0.68, 0.35);

  // Subtle plinth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.060, 0.016, 20), baseMat);
  base.position.y = 0.008;
  base.castShadow = true;
  base.receiveShadow = true;
  root.add(base);

  // Slightly angled matte cylinder body
  const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.082, 20), bodyMat);
  casing.position.y = 0.055;
  casing.castShadow = true;
  casing.receiveShadow = true;
  root.add(casing);

  // Top tactile start/pause button
  const capBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.018, 16), accentMat);
  capBtn.position.y = 0.104;
  capBtn.castShadow = true;
  root.add(capBtn);

  // Front angled dial CanvasTexture
  const dialCanvas = document.createElement('canvas');
  dialCanvas.width = 128;
  dialCanvas.height = 128;
  const ctx = dialCanvas.getContext('2d');
  const dialTex = new THREE.CanvasTexture(dialCanvas);
  dialTex.colorSpace = THREE.SRGBColorSpace;

  const dialMat = new THREE.MeshStandardMaterial({
    map: dialTex,
    emissiveMap: dialTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.72,
    roughness: 0.28,
  });
  const dialMesh = new THREE.Mesh(new THREE.CircleGeometry(0.036, 24), dialMat);
  dialMesh.position.set(0, 0.058, 0.0525);
  root.add(dialMesh);

  let remaining = WORK_SECONDS;
  let duration = WORK_SECONDS;
  let running = false;
  let lastDrawSec = -1;
  let lastDrawRunning = null;
  let capPress = 0;

  // Falling celebration tokens
  const tokens = [];
  const tokenGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.007, 14);
  const deskFloorY = 0.004;

  function spawnTokens(count = 5) {
    for (let i = 0; i < count; i++) {
      // Cap total resting tokens on desk so it stays tidy
      if (tokens.length >= 12) {
        const old = tokens.shift();
        root.remove(old.mesh);
        old.mat.dispose();
      }
      const mat = new THREE.MeshStandardMaterial({
        color: accentMat.color.getHex(),
        emissive: accentMat.color.clone(),
        emissiveIntensity: 0.28,
        roughness: 0.42,
        metalness: 0.35,
      });
      const mesh = new THREE.Mesh(tokenGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      mesh.position.set(Math.cos(ang) * 0.025, 0.14 + i * 0.022, Math.sin(ang) * 0.025);
      mesh.rotation.set(Math.random() * 0.8, Math.random() * 3, Math.random() * 0.8);
      mesh.castShadow = true;
      root.add(mesh);

      const speed = 0.24 + Math.random() * 0.22;
      tokens.push({
        mesh,
        mat,
        vx: Math.cos(ang) * speed,
        vy: 0.72 + Math.random() * 0.45,
        vz: Math.sin(ang) * speed,
        vrx: (Math.random() - 0.5) * 8,
        vrz: (Math.random() - 0.5) * 8,
        bounces: 0,
        settled: false,
      });
    }
  }

  function drawDial() {
    const secs = Math.max(0, Math.ceil(remaining));
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    const pct = duration > 0 ? Math.max(0, Math.min(1, remaining / duration)) : 0;

    ctx.fillStyle = '#12161C';
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(64, 64, 50, 0, Math.PI * 2);
    ctx.stroke();

    const ringColor = running ? '#FFB86B' : '#86B89A';
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(64, 64, 50, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
    ctx.stroke();

    ctx.fillStyle = '#F3F4F6';
    ctx.font = '600 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${mm}:${ss}`, 64, 66);

    dialTex.needsUpdate = true;
    lastDrawSec = secs;
    lastDrawRunning = running;
  }

  function toggle(quickDemo = false) {
    capPress = 1.0;
    if (quickDemo) {
      duration = DEMO_SECONDS;
      remaining = DEMO_SECONDS;
      running = true;
      drawDial();
      return;
    }
    if (remaining <= 0) {
      duration = WORK_SECONDS;
      remaining = WORK_SECONDS;
    }
    running = !running;
    drawDial();
  }

  function update(delta) {
    const damp = 1 - Math.exp(-10 * delta);
    capPress = THREE.MathUtils.lerp(capPress, 0, damp);
    capBtn.position.y = 0.104 - capPress * 0.008;

    if (running) {
      remaining -= delta;
      if (remaining <= 0) {
        remaining = 0;
        running = false;
        spawnTokens(5);
        drawDial();
      }
    }

    const secs = Math.max(0, Math.ceil(remaining));
    if (secs !== lastDrawSec || running !== lastDrawRunning) {
      drawDial();
    }

    // Update falling tokens
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      if (tk.settled) continue;
      tk.vy -= 4.8 * delta;
      tk.mesh.position.x += tk.vx * delta;
      tk.mesh.position.y += tk.vy * delta;
      tk.mesh.position.z += tk.vz * delta;
      tk.mesh.rotation.x += tk.vrx * delta;
      tk.mesh.rotation.z += tk.vrz * delta;

      if (tk.mesh.position.y <= deskFloorY) {
        tk.mesh.position.y = deskFloorY;
        if (tk.bounces < 2 && Math.abs(tk.vy) > 0.25) {
          tk.vy = -tk.vy * 0.36;
          tk.vx *= 0.55;
          tk.vz *= 0.55;
          tk.bounces += 1;
        } else {
          tk.settled = true;
          tk.mesh.rotation.x = 0;
          tk.mesh.rotation.z = 0;
        }
      }
    }
  }

  // Register interactive zone meshes
  root.traverse((obj) => {
    if (obj.isMesh) obj.userData.zoneId = 'Pomodoro_Timer';
  });

  drawDial();
  sceneParent.add(root);
  return { root, accentMat, toggle, update, isRunning: () => running };
}

export function createCozyProps({ scene }) {
  const group = new THREE.Group();
  group.name = 'Cozy_Props';
  scene.add(group);

  // Sleeping cat resting on open warm corner of the rug
  const cat = createSleepingCat();
  cat.root.position.set(0.34, 0.012, 0.72);
  cat.root.rotation.y = 0.72;
  group.add(cat.root);

  // Pomodoro timer sitting cleanly on front-right walnut desk near the mug
  const pomodoro = createPomodoroTimer(group);
  pomodoro.root.position.set(0.58, 0.75, -1.06);
  pomodoro.root.rotation.y = -0.32;

  let twitchCooldown = 4.2;
  let twitchTimer = 0;

  function update(delta, elapsed) {
    // Gentle sleeping breath
    const breath = Math.sin(elapsed * 1.45);
    cat.bodyGroup.scale.y = 1.0 + breath * 0.032;
    cat.bodyGroup.scale.x = 1.0 - breath * 0.012;

    // Occasional calm ear twitch
    twitchCooldown -= delta;
    if (twitchCooldown <= 0) {
      twitchTimer = 0.35;
      twitchCooldown = 5.0 + Math.random() * 5.0;
    }
    if (twitchTimer > 0) {
      twitchTimer -= delta;
      cat.rightEar.rotation.z = 0.08 + Math.sin(twitchTimer * 28) * 0.18;
    } else {
      cat.rightEar.rotation.z = 0.08;
    }

    pomodoro.update(delta);
  }

  return {
    catRoot: cat.root,
    pomodoroRoot: pomodoro.root,
    pomodoroAccentMat: pomodoro.accentMat,
    togglePomodoro: pomodoro.toggle,
    update,
  };
}
