import * as THREE from 'three';

export function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createRenderer(
  container: HTMLElement,
  isSoftwareGl: boolean,
): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
  );
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  container.appendChild(renderer.domElement);
  return renderer;
}

export function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  setTimer: (id: number) => void,
) {
  try {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        setTimer(window.setTimeout(poll, 5));
      } else {
        if (sync) gl.deleteSync(sync);
        setTimer(window.setTimeout(cb, 80));
      }
    };
    setTimer(window.setTimeout(poll, 5));
  } catch {
    setTimer(window.setTimeout(cb, 90));
  }
}

export function configureColorTexture(
  canvas: HTMLCanvasElement,
  renderer: THREE.WebGLRenderer,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

export interface ArticulatedFigure {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Mesh;
}

/**
 * Composite 10-part human figure (manager, player, security guard, executive)
 * pivoted cleanly at bottom-center (y = 0 at soles of shoes).
 */
export function createSuitFigure(opts: {
  suitColor: string;
  tieColor: string;
  shirtColor?: string;
  skinColor?: string;
  hairColor?: string;
  seated?: boolean;
  scale?: number;
  isGuard?: boolean;
}): ArticulatedFigure {
  const root = new THREE.Group();
  const s = opts.scale ?? 1;
  root.scale.setScalar(s);

  const suitMat = new THREE.MeshPhysicalMaterial({
    color: opts.suitColor,
    roughness: 0.78,
    metalness: 0.04,
    sheen: 0.55,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(opts.suitColor).offsetHSL(0, -0.08, 0.22),
  });
  const trouserMat = new THREE.MeshPhysicalMaterial({
    color: opts.isGuard ? '#111827' : opts.suitColor,
    roughness: 0.82,
    metalness: 0.04,
    sheen: 0.42,
    sheenRoughness: 0.72,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.shirtColor ?? '#e2e8f0',
    roughness: 0.56,
  });
  const tieMat = new THREE.MeshPhysicalMaterial({
    color: opts.tieColor,
    roughness: 0.34,
    metalness: 0.16,
    sheen: 0.7,
    sheenRoughness: 0.42,
    clearcoat: 0.18,
  });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: opts.skinColor ?? '#b9835b',
    roughness: 0.54,
    metalness: 0.0,
    clearcoat: 0.1,
    clearcoatRoughness: 0.58,
    sheen: 0.22,
    sheenColor: new THREE.Color('#f4c7a8'),
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: opts.hairColor ?? '#1c1917',
    roughness: 0.72,
    sheen: 0.4,
    sheenRoughness: 0.5,
  });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.22,
    metalness: 0.28,
    clearcoat: 0.9,
    clearcoatRoughness: 0.15,
  });

  // Legs
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  if (opts.seated) {
    leftLeg.position.set(-0.11, 0.48, 0.02);
    rightLeg.position.set(0.11, 0.48, 0.02);
    const thighGeo = new THREE.BoxGeometry(0.14, 0.13, 0.42);
    const calfGeo = new THREE.BoxGeometry(0.12, 0.42, 0.13);
    const shoeGeo = new THREE.BoxGeometry(0.13, 0.08, 0.2);
    [leftLeg, rightLeg].forEach((leg) => {
      const thigh = new THREE.Mesh(thighGeo, trouserMat);
      thigh.position.set(0, 0, 0.2);
      const calf = new THREE.Mesh(calfGeo, trouserMat);
      calf.position.set(0, -0.22, 0.36);
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(0, -0.44, 0.4);
      leg.add(thigh, calf, shoe);
    });
  } else {
    leftLeg.position.set(-0.1, 0.86, 0);
    rightLeg.position.set(0.1, 0.86, 0);
    const legGeo = new THREE.CylinderGeometry(0.075, 0.06, 0.8, 10);
    const shoeGeo = new THREE.BoxGeometry(0.12, 0.08, 0.22);
    [leftLeg, rightLeg].forEach((leg) => {
      const mesh = new THREE.Mesh(legGeo, trouserMat);
      mesh.position.y = -0.4;
      mesh.castShadow = true;
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(0, -0.82, 0.04);
      leg.add(mesh, shoe);
    });
  }
  root.add(leftLeg, rightLeg);

  const torsoBaseY = opts.seated ? 0.52 : 0.86;
  // Torso jacket
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.22), suitMat);
  torso.position.y = torsoBaseY + 0.28;
  torso.castShadow = true;
  root.add(torso);

  // Shirt collar V & tie
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.03), shirtMat);
  shirt.position.set(0, torsoBaseY + 0.42, 0.105);
  root.add(shirt);

  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.035), tieMat);
  tie.position.set(0, torsoBaseY + 0.34, 0.112);
  root.add(tie);

  // Shoulders
  const shoulderGeo = new THREE.SphereGeometry(0.085, 10, 8);
  const shL = new THREE.Mesh(shoulderGeo, suitMat);
  shL.position.set(-0.22, torsoBaseY + 0.5, 0);
  const shR = shL.clone();
  shR.position.x = 0.22;
  root.add(shL, shR);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.25, torsoBaseY + 0.48, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.25, torsoBaseY + 0.48, 0);
  const armGeo = new THREE.CylinderGeometry(0.058, 0.048, 0.52, 8);
  const handGeo = new THREE.SphereGeometry(0.052, 8, 8);
  [leftArm, rightArm].forEach((arm) => {
    const m = new THREE.Mesh(armGeo, suitMat);
    m.position.y = -0.26;
    m.castShadow = true;
    const h = new THREE.Mesh(handGeo, skinMat);
    h.position.y = -0.54;
    arm.add(m, h);
  });
  root.add(leftArm, rightArm);

  // Neck + Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.12, 8), skinMat);
  neck.position.y = torsoBaseY + 0.6;
  root.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), skinMat);
  head.position.y = torsoBaseY + 0.77;
  head.scale.set(0.95, 1.08, 1);
  head.castShadow = true;
  root.add(head);

  // Hair / Cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.138, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat,
  );
  hair.position.set(0, torsoBaseY + 0.79, -0.01);
  root.add(hair);

  // Subtle blazer lapels & brushed brass belt buckle
  const lapelGeo = new THREE.BoxGeometry(0.065, 0.24, 0.025);
  const lapelL = new THREE.Mesh(lapelGeo, suitMat);
  lapelL.position.set(-0.08, torsoBaseY + 0.42, 0.112);
  lapelL.rotation.z = 0.2;
  const lapelR = lapelL.clone();
  lapelR.position.x = 0.08;
  lapelR.rotation.z = -0.2;
  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.41, 0.045, 0.23),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4 }),
  );
  belt.position.set(0, torsoBaseY + 0.03, 0);
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.04, 0.02),
    new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.92, roughness: 0.18 }),
  );
  buckle.position.set(0, torsoBaseY + 0.03, 0.118);
  root.add(lapelL, lapelR, belt, buckle);

  // Subtle eyes/brows for close-up readability when not wearing guard sunglasses
  if (!opts.isGuard) {
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#141110', roughness: 0.25 });
    const eyeGeo = new THREE.SphereGeometry(0.014, 6, 6);
    [-0.044, 0.044].forEach((ex) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(ex, torsoBaseY + 0.775, 0.125);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.01, 0.012), hairMat);
      brow.position.set(ex, torsoBaseY + 0.805, 0.122);
      root.add(eye, brow);
    });
  }

  if (opts.isGuard) {
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.07, 0.02),
      new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.9, roughness: 0.2 }),
    );
    badge.position.set(0.12, torsoBaseY + 0.4, 0.115);
    root.add(badge);
    // Dark sunglasses
    const glasses = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.042, 0.04),
      new THREE.MeshStandardMaterial({ color: '#05080f', metalness: 0.8, roughness: 0.1 }),
    );
    glasses.position.set(0, torsoBaseY + 0.78, 0.125);
    root.add(glasses);
  }

  return { root, leftLeg, rightLeg, leftArm, rightArm, head };
}
