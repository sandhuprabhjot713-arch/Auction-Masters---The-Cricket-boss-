import * as THREE from 'three';
import type { QualityPreset } from '../game/quality';
import { resolveQualityProfile } from '../game/quality';
import type { Team } from '../game/types';
import {
  createConcreteBowlPBR,
  createContactShadowTexture,
  createProceduralHDRI,
  createTurfPBR,
} from './pbrTextures';
import {
  createAtmosphericParticles,
  createAtmosphericSkyDome,
  createPostProcessingPipeline,
  createVolumetricBeamMaterial,
  SKY_PALETTES,
} from './shaders';
import {
  configureColorTexture,
  createRenderer,
  detectSoftwareGl,
  scheduleAfterDraw,
  type ArticulatedFigure,
} from './softwareGl';

export type CeremonyPhase = 'walk' | 'handover' | 'team' | 'celebrate';

export interface CeremonyPhaseEvent {
  phase: CeremonyPhase;
  elapsed: number;
}

export interface TrophyCeremonyController {
  jumpToPhase: (phase: CeremonyPhase) => void;
  replay: () => void;
  setQuality: (preset: QualityPreset) => void;
  dispose: () => void;
}

const PHASE_STARTS: Record<CeremonyPhase, number> = {
  walk: 0,
  handover: 5.5,
  team: 10.5,
  celebrate: 16.0,
};

function createBannerTexture(
  renderer: THREE.WebGLRenderer,
  title: string,
  subtitle: string,
  primary: string,
  accent: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#070c18');
  grad.addColorStop(0.5, primary);
  grad.addColorStop(1, '#070c18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 1000, 232);

  ctx.fillStyle = '#facc15';
  ctx.font = '700 44px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 512, 92);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 84px "Barlow Condensed", sans-serif';
  ctx.fillText(subtitle, 512, 192);

  return configureColorTexture(canvas, renderer);
}

function createRibbonTexture(
  renderer: THREE.WebGLRenderer,
  text: string,
  bg: string,
  fg: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 96);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 1016, 88);
  ctx.fillStyle = fg;
  ctx.font = '700 48px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 64);
  ctx.fillText(text, 768, 64);
  const tex = configureColorTexture(canvas, renderer);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

/**
 * Composite 8-part procedural golden Championship Trophy pivoted at bottom-center.
 */
function createChampionshipTrophy(): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: '#f5c542',
    metalness: 0.96,
    roughness: 0.14,
    anisotropy: 0.72,
    clearcoat: 0.45,
    clearcoatRoughness: 0.12,
  });
  const brushedGold = new THREE.MeshPhysicalMaterial({
    color: '#d49d27',
    metalness: 0.92,
    roughness: 0.28,
  });
  const baseMat = new THREE.MeshPhysicalMaterial({
    color: '#1b1410',
    roughness: 0.22,
    metalness: 0.2,
    clearcoat: 0.85,
  });

  // 1. Stepped dark wood/marble base plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 24), baseMat);
  plinth.position.y = 0.07;
  plinth.castShadow = true;
  g.add(plinth);

  // 2. Engraved brass nameplate ring
  const plateRing = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.045, 24), brushedGold);
  plateRing.position.y = 0.07;
  g.add(plateRing);

  // 3. Flared gold pedestal collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.135, 0.07, 24), brushedGold);
  collar.position.y = 0.175;
  g.add(collar);

  // 4. Sculpted LatheGeometry trophy chalice
  const pts = [
    new THREE.Vector2(0.05, 0.0),
    new THREE.Vector2(0.075, 0.06),
    new THREE.Vector2(0.042, 0.14),
    new THREE.Vector2(0.07, 0.24),
    new THREE.Vector2(0.135, 0.36),
    new THREE.Vector2(0.175, 0.50),
    new THREE.Vector2(0.195, 0.58),
    new THREE.Vector2(0.165, 0.58),
    new THREE.Vector2(0.135, 0.42),
    new THREE.Vector2(0.0, 0.34),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), goldMat);
  cup.position.y = 0.21;
  cup.castShadow = true;
  g.add(cup);

  // 5 & 6. Ornate twin curved handles
  [-1, 1].forEach((dir) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.145, 0.68, 0),
      new THREE.Vector3(dir * 0.245, 0.66, 0),
      new THREE.Vector3(dir * 0.225, 0.52, 0),
      new THREE.Vector3(dir * 0.11, 0.44, 0),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.015, 8, false), goldMat);
    handle.castShadow = true;
    g.add(handle);
  });

  // 7. Crown rim accent ring
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.014, 10, 28), goldMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.78;
  g.add(rim);

  // 8. Center golden finial orb (subtle silhouette detail)
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), goldMat);
  orb.position.y = 0.28;
  g.add(orb);

  return g;
}

/**
 * Articulated cricket player jersey figure pivoted cleanly at bottom-center (y = 0).
 */
function createCricketerFigure(opts: {
  jerseyColor: string;
  secondaryColor: string;
  skinColor: string;
  hairColor: string;
  scale?: number;
  isCaptain?: boolean;
  isPresenter?: boolean;
}): ArticulatedFigure {
  const root = new THREE.Group();
  root.scale.setScalar(opts.scale ?? 1);

  const jerseyMat = new THREE.MeshPhysicalMaterial({
    color: opts.isPresenter ? '#111827' : opts.jerseyColor,
    roughness: opts.isPresenter ? 0.62 : 0.56,
    metalness: 0.06,
    sheen: 0.48,
    sheenRoughness: 0.62,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: opts.isPresenter ? '#d4af37' : opts.secondaryColor,
    roughness: 0.4,
    metalness: opts.isPresenter ? 0.75 : 0.12,
  });
  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: opts.isPresenter ? '#0f172a' : opts.jerseyColor,
    roughness: 0.74,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: opts.skinColor,
    roughness: 0.54,
    clearcoat: 0.08,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor,
    roughness: 0.75,
  });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: opts.isPresenter ? '#0a0a0a' : '#f1f5f9',
    roughness: 0.28,
    metalness: 0.15,
  });

  // Legs
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  leftLeg.position.set(-0.105, 0.86, 0);
  rightLeg.position.set(0.105, 0.86, 0);
  const legGeo = new THREE.CylinderGeometry(0.078, 0.062, 0.8, 10);
  const shoeGeo = new THREE.BoxGeometry(0.13, 0.08, 0.23);
  [leftLeg, rightLeg].forEach((leg) => {
    const m = new THREE.Mesh(legGeo, pantsMat);
    m.position.y = -0.4;
    m.castShadow = true;
    const sh = new THREE.Mesh(shoeGeo, shoeMat);
    sh.position.set(0, -0.82, 0.04);
    leg.add(m, sh);
  });
  root.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.58, 0.22), jerseyMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  root.add(torso);

  // Team accent sash / presenter tie
  if (opts.isPresenter) {
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, 0.03),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.5 }),
    );
    shirt.position.set(0, 1.3, 0.105);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.3, 0.035), trimMat);
    tie.position.set(0, 1.24, 0.114);
    root.add(shirt, tie);
  } else {
    const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.23), trimMat);
    chestStripe.position.set(0, 1.22, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 12), trimMat);
    collar.position.set(0, 1.44, 0.01);
    root.add(chestStripe, collar);
  }

  // Captain golden armband
  if (opts.isCaptain) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.072, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.85, roughness: 0.22 }),
    );
    band.position.set(-0.25, 1.24, 0);
    root.add(band);
  }

  // Shoulders
  const shGeo = new THREE.SphereGeometry(0.088, 10, 8);
  const shL = new THREE.Mesh(shGeo, jerseyMat);
  shL.position.set(-0.225, 1.38, 0);
  const shR = shL.clone();
  shR.position.x = 0.225;
  root.add(shL, shR);

  // Arms
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  leftArm.position.set(-0.255, 1.36, 0);
  rightArm.position.set(0.255, 1.36, 0);
  const upperArmGeo = new THREE.CylinderGeometry(0.062, 0.056, 0.22, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.3, 8);
  const handGeo = new THREE.SphereGeometry(0.052, 8, 8);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(upperArmGeo, opts.isPresenter ? jerseyMat : jerseyMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    const fore = new THREE.Mesh(forearmGeo, opts.isPresenter ? jerseyMat : skinMat);
    fore.position.y = -0.35;
    fore.castShadow = true;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.53;
    arm.add(sleeve, fore, hand);
  });
  root.add(leftArm, rightArm);

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.066, 0.12, 8), skinMat);
  neck.position.y = 1.48;
  root.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), skinMat);
  head.position.y = 1.65;
  head.scale.set(0.95, 1.08, 1);
  head.castShadow = true;
  root.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hair.position.set(0, 1.67, -0.012);
  root.add(hair);

  // Subtle eyes
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#141110', roughness: 0.25 });
  const eyeGeo = new THREE.SphereGeometry(0.013, 6, 6);
  [-0.042, 0.042].forEach((ex) => {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(ex, 1.66, 0.125);
    root.add(eye);
  });

  return { root, leftLeg, rightLeg, leftArm, rightArm, head };
}

function stepYAtZ(z: number): number {
  if (z <= 3.15) return 0.46;
  if (z <= 3.7) return 0.30;
  if (z <= 4.25) return 0.15;
  return 0.0;
}

const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _smoothLook = new THREE.Vector3(0, 1.6, 0);
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

export function mountTrophyCeremonyScene(
  container: HTMLElement,
  championTeam: Team,
  initialPreset: QualityPreset,
  onPhaseChange?: (evt: CeremonyPhaseEvent) => void,
): TrophyCeremonyController {
  const isSoftwareGl = detectSoftwareGl();
  let profile = resolveQualityProfile(initialPreset, isSoftwareGl);

  const renderer = createRenderer(container, isSoftwareGl);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.dprCap));
  renderer.shadowMap.enabled = profile.shadowsEnabled;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  const pal = SKY_PALETTES.night;
  scene.background = new THREE.Color(pal.fogColor);
  scene.fog = new THREE.FogExp2(pal.fogColor, 0.0085);

  const envTex = createProceduralHDRI(renderer, 'night');
  scene.environment = envTex;
  scene.environmentIntensity = profile.envIntensity + 0.15;

  const sky = createAtmosphericSkyDome(280, 'night');
  scene.add(sky.mesh);

  const camera = new THREE.PerspectiveCamera(
    42,
    (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight),
    0.1,
    360,
  );
  camera.position.set(4.5, 2.4, 14.5);
  camera.lookAt(0, 1.5, 4);

  const postPipeline = createPostProcessingPipeline(renderer, scene, camera, profile);

  // PBR Textures
  const turfPBR = createTurfPBR(renderer, 6, 6);
  const concretePBR = createConcreteBowlPBR(renderer, 16, 1);
  const contactShadowTex = createContactShadowTexture();

  // Warm Stage Spotlight + Cool Stadium Fill + Rim
  const hemi = new THREE.HemisphereLight('#7aa0e8', '#14261c', 0.85);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fff4d8', 2.4);
  keyLight.position.set(16, 28, 18);
  keyLight.castShadow = profile.shadowsEnabled;
  keyLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
  keyLight.shadow.camera.left = -18;
  keyLight.shadow.camera.right = 18;
  keyLight.shadow.camera.top = 18;
  keyLight.shadow.camera.bottom = -18;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(championTeam.primaryColor, 1.55);
  rimLight.position.set(-14, 16, -16);
  scene.add(rimLight);

  const trophySpot = new THREE.SpotLight('#ffe7a0', 48, 32, Math.PI / 5.2, 0.55, 1.2);
  trophySpot.position.set(0, 12, 5.5);
  trophySpot.target.position.set(0, 1.5, 0);
  scene.add(trophySpot, trophySpot.target);

  // Lush Outfield Turf
  const outfieldGeo = new THREE.CircleGeometry(46, 72);
  outfieldGeo.setAttribute('uv2', outfieldGeo.attributes.uv);
  const outfield = new THREE.Mesh(
    outfieldGeo,
    new THREE.MeshPhysicalMaterial({
      map: turfPBR.map,
      normalMap: turfPBR.normalMap,
      roughnessMap: turfPBR.roughnessMap,
      aoMap: turfPBR.aoMap,
      roughness: 0.84,
      sheen: 0.3,
      sheenColor: new THREE.Color('#3e8d50'),
    }),
  );
  outfield.rotation.x = -Math.PI / 2;
  outfield.receiveShadow = true;
  scene.add(outfield);

  // Stadium Concrete Bowl & Cheering Crowd LEDs
  const bowlGeo = new THREE.CylinderGeometry(49, 43.5, 17, 56, 1, true);
  const bowl = new THREE.Mesh(
    bowlGeo,
    new THREE.MeshStandardMaterial({
      map: concretePBR.map,
      normalMap: concretePBR.normalMap,
      roughness: 0.85,
      side: THREE.BackSide,
      color: '#1e293b',
    }),
  );
  bowl.position.y = 8.4;
  scene.add(bowl);

  const ribbonTex = createRibbonTexture(
    renderer,
    `CHAMPIONS  ·  ${championTeam.name.toUpperCase()}  ·  `,
    championTeam.primaryColor,
    '#facc15',
  );
  const ribbonMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(43.2, 43.2, 1.9, 64, 1, true),
    new THREE.MeshBasicMaterial({ map: ribbonTex, side: THREE.BackSide }),
  );
  ribbonMesh.position.y = 3.2;
  scene.add(ribbonMesh);

  // Instanced Crowd in Stands
  const CROWD_COUNT = 520;
  const crowdGeo = new THREE.BoxGeometry(0.45, 0.85, 0.35);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, CROWD_COUNT);
  const crowdPhases = new Float32Array(CROWD_COUNT);
  const crowdRadii = new Float32Array(CROWD_COUNT);
  const crowdAngles = new Float32Array(CROWD_COUNT);
  const crowdBaseY = new Float32Array(CROWD_COUNT);
  const teamCol = new THREE.Color(championTeam.primaryColor);
  const goldCol = new THREE.Color('#facc15');
  const secCol = new THREE.Color(championTeam.secondaryColor);

  for (let i = 0; i < CROWD_COUNT; i++) {
    const tier = i % 3;
    const angle = (i / CROWD_COUNT) * Math.PI * 2 + Math.random() * 0.1;
    const radius = 44.3 + tier * 1.45;
    const baseY = 4.6 + tier * 3.4;
    crowdAngles[i] = angle;
    crowdRadii[i] = radius;
    crowdBaseY[i] = baseY;
    crowdPhases[i] = Math.random() * Math.PI * 2;
    _dummy.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    _dummy.lookAt(0, baseY, 0);
    _dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, _dummy.matrix);
    if (i % 4 === 0) crowdMesh.setColorAt(i, goldCol);
    else if (i % 2 === 0) crowdMesh.setColorAt(i, teamCol);
    else crowdMesh.setColorAt(i, secCol);
  }
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  scene.add(crowdMesh);

  // 4 Floodlight Towers with Volumetric Beams
  const beamMat = createVolumetricBeamMaterial('#fff3c4', 0.11);
  const beamGroup = new THREE.Group();
  beamGroup.visible = profile.volumetricEnabled;
  const towerPositions = [
    [-38, -32],
    [38, -32],
    [-38, 32],
    [38, 32],
  ];
  const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.72, roughness: 0.4 });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fff8dc' });
  towerPositions.forEach(([tx, tz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 34, 8), poleMat);
    pole.position.set(tx, 17, tz);
    scene.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.2, 1.0), lampMat);
    head.position.set(tx, 34.5, tz);
    head.lookAt(0, 0, 0);
    scene.add(head);

    const beamGeo = new THREE.ConeGeometry(16, 48, 20, 1, true);
    beamGeo.translate(0, -24, 0);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(tx, 34, tz);
    beam.lookAt(0, 0, 0);
    beam.rotateX(Math.PI / 2);
    beamGroup.add(beam);
  });
  scene.add(beamGroup);

  // ── CENTER STADIUM CHAMPIONSHIP STAGE ──
  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const stageDeck = new THREE.Mesh(
    new THREE.BoxGeometry(10.8, 0.46, 6.4),
    new THREE.MeshPhysicalMaterial({
      color: '#0b1222',
      roughness: 0.24,
      metalness: 0.35,
      clearcoat: 0.65,
    }),
  );
  stageDeck.position.set(0, 0.23, 0);
  stageDeck.receiveShadow = true;
  stageDeck.castShadow = true;
  stageGroup.add(stageDeck);

  // Brushed Gold Stage Trim Frame
  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: '#d4af37',
    metalness: 0.92,
    roughness: 0.2,
  });
  const stageRimFront = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.1, 0.14), goldTrimMat);
  stageRimFront.position.set(0, 0.44, 3.2);
  stageGroup.add(stageRimFront);

  // Front Wide Steps + Team Carpet Runner
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.15, 0.6), goldTrimMat);
  step1.position.set(0, 0.075, 4.05);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 0.6), new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4 }));
  step2.position.set(0, 0.15, 3.5);
  stageGroup.add(step1, step2);

  const carpetMat = new THREE.MeshPhysicalMaterial({
    color: championTeam.primaryColor,
    roughness: 0.82,
    sheen: 0.55,
    sheenColor: new THREE.Color('#facc15'),
  });
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 8.8), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.025, 8.7);
  carpet.receiveShadow = true;
  stageGroup.add(carpet);

  // Stage Carpet Runner on Deck
  const deckCarpet = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 6.2), carpetMat);
  deckCarpet.rotation.x = -Math.PI / 2;
  deckCarpet.position.set(0, 0.47, 0);
  stageGroup.add(deckCarpet);

  // Soft stage contact shadow
  const stageShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 12),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  stageShadow.rotation.x = -Math.PI / 2;
  stageShadow.position.y = 0.015;
  scene.add(stageShadow);

  // Glowing Backdrop Arch Wall
  const bannerTex = createBannerTexture(
    renderer,
    'CHAMPIONS',
    championTeam.name.toUpperCase(),
    championTeam.primaryColor,
    '#facc15',
  );
  const backdrop = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 3.1, 0.28),
    [
      goldTrimMat,
      goldTrimMat,
      goldTrimMat,
      goldTrimMat,
      new THREE.MeshBasicMaterial({ map: bannerTex }),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 }),
    ],
  );
  backdrop.position.set(0, 2.02, -2.9);
  backdrop.castShadow = true;
  stageGroup.add(backdrop);

  // Trophy Pedestal at stage center
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.5, 0.92, 24),
    new THREE.MeshPhysicalMaterial({ color: '#111827', roughness: 0.26, metalness: 0.45, clearcoat: 0.7 }),
  );
  pedestal.position.set(0, 0.46 + 0.46, 0.0);
  pedestal.castShadow = true;
  const pedestalCap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 24), goldTrimMat);
  pedestalCap.position.set(0, 0.46 + 0.92, 0.0);
  stageGroup.add(pedestal, pedestalCap);

  // Pyro flame cannon housings flanking stage front corners
  const cannonMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.75, roughness: 0.35 });
  const pyroGlows: THREE.PointLight[] = [];
  [-4.9, 4.9].forEach((cx) => {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.5, 12), cannonMat);
    housing.position.set(cx, 0.46 + 0.25, 2.6);
    stageGroup.add(housing);
    const glow = new THREE.PointLight('#fb923c', 0, 12);
    glow.position.set(cx, 1.8, 2.6);
    scene.add(glow);
    pyroGlows.push(glow);
  });

  // Hero Championship Trophy
  const trophy = createChampionshipTrophy();
  trophy.position.set(0, 0.46 + 0.95, 0.0);
  trophy.scale.setScalar(1.22);
  scene.add(trophy);

  // ── ARTICULATED ACTORS ──
  const SKIN_TONES = ['#b9835b', '#9c6a47', '#c9966f', '#825636', '#d6a57e', '#a9754f'];
  const HAIR_COLORS = ['#181412', '#261c15', '#1c1917', '#352518'];

  const presenter = createCricketerFigure({
    jerseyColor: '#111827',
    secondaryColor: '#d4af37',
    skinColor: '#c38f68',
    hairColor: '#3f3f46',
    scale: 1.0,
    isPresenter: true,
  });
  presenter.root.position.set(0, 0.46, -0.95);
  scene.add(presenter.root);

  const captain = createCricketerFigure({
    jerseyColor: championTeam.primaryColor,
    secondaryColor: championTeam.secondaryColor,
    skinColor: '#b57e54',
    hairColor: '#141110',
    scale: 1.03,
    isCaptain: true,
  });
  captain.root.position.set(0, 0, 10.6);
  captain.root.rotation.y = Math.PI; // Walking toward stage (-Z)
  scene.add(captain.root);

  interface TeammateActor {
    fig: ArticulatedFigure;
    startX: number;
    startZ: number;
    targetX: number;
    targetZ: number;
    delay: number;
    jumpPhase: number;
    jumpAmp: number;
  }

  const teammateSlots: Array<[number, number, number, number, number]> = [
    [-6.6, 8.6, -1.35, -0.75, 0.0],
    [6.6, 8.6, 1.35, -0.75, 0.15],
    [-7.4, 9.8, -2.55, -0.5, 0.35],
    [7.4, 9.8, 2.55, -0.5, 0.45],
    [-8.2, 10.9, -3.7, -0.1, 0.65],
    [8.2, 10.9, 3.7, -0.1, 0.78],
    [-6.2, 11.4, -2.0, -1.55, 0.95],
    [6.2, 11.4, 2.0, -1.55, 1.1],
    [-4.8, 12.2, -0.85, -1.75, 1.25],
    [4.8, 12.2, 0.85, -1.75, 1.38],
  ];

  const teammates: TeammateActor[] = teammateSlots.map(([sx, sz, tx, tz, delay], idx) => {
    const fig = createCricketerFigure({
      jerseyColor: championTeam.primaryColor,
      secondaryColor: championTeam.secondaryColor,
      skinColor: SKIN_TONES[idx % SKIN_TONES.length],
      hairColor: HAIR_COLORS[idx % HAIR_COLORS.length],
      scale: 0.95 + (idx % 4) * 0.032,
    });
    fig.root.position.set(sx, 0, sz);
    fig.root.rotation.y = Math.atan2(tx - sx, tz - sz);
    scene.add(fig.root);
    return {
      fig,
      startX: sx,
      startZ: sz,
      targetX: tx,
      targetZ: tz,
      delay,
      jumpPhase: idx * 0.85,
      jumpAmp: 0.24 + (idx % 3) * 0.08,
    };
  });

  // ── GOLDEN CONFETTI CANNONS (InstancedMesh) ──
  const CONFETTI_COUNT = 320;
  const confGeo = new THREE.PlaneGeometry(0.18, 0.1);
  const confMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const confMesh = new THREE.InstancedMesh(confGeo, confMat, CONFETTI_COUNT);
  const confPos = new Float32Array(CONFETTI_COUNT * 3);
  const confVel = new Float32Array(CONFETTI_COUNT * 3);
  const confRot = new Float32Array(CONFETTI_COUNT * 3);
  const confActive = { on: false };

  const confettiPalette = [
    new THREE.Color('#facc15'),
    new THREE.Color('#fde047'),
    new THREE.Color(championTeam.primaryColor),
    new THREE.Color(championTeam.secondaryColor),
    new THREE.Color('#ffffff'),
  ];

  const burstConfetti = () => {
    confActive.on = true;
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const i3 = i * 3;
      const side = i % 2 === 0 ? -1 : 1;
      confPos[i3] = side * (4.4 + Math.random() * 0.8);
      confPos[i3 + 1] = 1.0 + Math.random() * 0.5;
      confPos[i3 + 2] = (Math.random() - 0.5) * 4.2;
      confVel[i3] = -side * (1.8 + Math.random() * 5.2);
      confVel[i3 + 1] = 6.5 + Math.random() * 8.5;
      confVel[i3 + 2] = (Math.random() - 0.5) * 4.8;
      confRot[i3] = Math.random() * Math.PI * 2;
      confRot[i3 + 1] = Math.random() * Math.PI * 2;
      confRot[i3 + 2] = Math.random() * Math.PI * 2;
      confMesh.setColorAt(i, confettiPalette[i % confettiPalette.length]);
    }
    if (confMesh.instanceColor) confMesh.instanceColor.needsUpdate = true;
  };
  confMesh.visible = false;
  scene.add(confMesh);

  // Stadium Sky Fireworks
  const FW_COUNT = 220;
  const fwGeo = new THREE.BufferGeometry();
  const fwPos = new Float32Array(FW_COUNT * 3);
  const fwVel = new Float32Array(FW_COUNT * 3);
  fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3));
  const fwMat = new THREE.PointsMaterial({
    size: 0.9,
    color: '#fde047',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fwPoints = new THREE.Points(fwGeo, fwMat);
  fwPoints.visible = false;
  scene.add(fwPoints);
  let fwTimer = 0;

  const launchFirework = () => {
    fwPoints.visible = true;
    fwTimer = 2.6;
    const cx = (Math.random() - 0.5) * 32;
    const cy = 19 + Math.random() * 10;
    const cz = -24 - Math.random() * 12;
    fwMat.color.set(Math.random() > 0.4 ? '#fde047' : championTeam.primaryColor);
    for (let i = 0; i < FW_COUNT; i++) {
      const i3 = i * 3;
      fwPos[i3] = cx;
      fwPos[i3 + 1] = cy;
      fwPos[i3 + 2] = cz;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const sp = 5 + Math.random() * 10;
      fwVel[i3] = Math.sin(ph) * Math.cos(th) * sp;
      fwVel[i3 + 1] = Math.cos(ph) * sp + 2;
      fwVel[i3 + 2] = Math.sin(ph) * Math.sin(th) * sp;
    }
    fwGeo.attributes.position.needsUpdate = true;
  };

  // Ambient night golden motes
  const motes = createAtmosphericParticles({
    count: 180,
    spreadX: 46,
    spreadY: 18,
    spreadZ: 46,
    center: [0, 8, 0],
    color: '#ffe9a8',
    size: 0.22,
  });
  motes.points.visible = profile.particlesEnabled;
  scene.add(motes.points);

  // State
  let ceremonyTime = 0;
  let lastPhase: CeremonyPhase = 'walk';
  let confettiBurstTimer = 0;
  let fireworkCooldown = 0.8;
  let lastTs = performance.now();
  let frameId = 0;
  let disposed = false;

  const onResize = () => {
    if (disposed) return;
    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postPipeline.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  onPhaseChange?.({ phase: 'walk', elapsed: 0 });

  const getPhase = (t: number): CeremonyPhase => {
    if (t < PHASE_STARTS.handover) return 'walk';
    if (t < PHASE_STARTS.team) return 'handover';
    if (t < PHASE_STARTS.celebrate) return 'team';
    return 'celebrate';
  };

  const resetPose = (fig: ArticulatedFigure) => {
    fig.leftLeg.rotation.set(0, 0, 0);
    fig.rightLeg.rotation.set(0, 0, 0);
    fig.leftArm.rotation.set(0, 0, 0);
    fig.rightArm.rotation.set(0, 0, 0);
    fig.head.rotation.set(0, 0, 0);
  };

  const tick = () => {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    ceremonyTime += dt;

    const phase = getPhase(ceremonyTime);
    if (phase !== lastPhase) {
      lastPhase = phase;
      onPhaseChange?.({ phase, elapsed: ceremonyTime });
      if (phase === 'celebrate') {
        burstConfetti();
        confMesh.visible = true;
        confettiBurstTimer = 4.6;
        launchFirework();
      } else if (phase === 'handover') {
        launchFirework();
      }
    }

    // ── Phase Animation Logic ──
    if (phase === 'walk') {
      const p = Math.min(1, ceremonyTime / PHASE_STARTS.handover);
      const ease = THREE.MathUtils.smoothstep(p, 0, 1);
      const capZ = THREE.MathUtils.lerp(10.6, 0.95, ease);
      const stride = ceremonyTime * 5.8;
      const walkBob = p < 0.96 ? Math.abs(Math.sin(stride)) * 0.06 : 0;
      const walking = p < 0.96 ? 1 : 0;

      captain.root.position.set(0, stepYAtZ(capZ) + walkBob, capZ);
      captain.root.rotation.y = Math.PI;
      captain.leftLeg.rotation.x = Math.sin(stride) * 0.52 * walking;
      captain.rightLeg.rotation.x = -Math.sin(stride) * 0.52 * walking;
      captain.leftArm.rotation.x = -Math.sin(stride) * 0.36 * walking;
      captain.rightArm.rotation.x = Math.sin(stride) * 0.36 * walking;

      // Presenter waits smiling & clapping slightly behind pedestal
      presenter.root.position.set(0, 0.46, -0.95);
      presenter.root.rotation.y = 0;
      resetPose(presenter);
      presenter.leftArm.rotation.x = -0.35 + Math.sin(ceremonyTime * 6.5) * 0.08;
      presenter.rightArm.rotation.x = -0.35 + Math.sin(ceremonyTime * 6.5) * 0.08;

      // Trophy gleams on pedestal
      trophy.position.set(0, 0.46 + 0.95, 0.0);
      trophy.rotation.set(0, ceremonyTime * 0.35, 0);

      // Teammates wait eagerly at sides clapping
      teammates.forEach((tm) => {
        tm.fig.root.position.set(tm.startX, 0, tm.startZ);
        tm.fig.root.rotation.y = Math.atan2(-tm.startX, -tm.startZ);
        resetPose(tm.fig);
        const wave = Math.sin(ceremonyTime * 5 + tm.jumpPhase);
        tm.fig.leftArm.rotation.x = -0.45 + wave * 0.14;
        tm.fig.rightArm.rotation.x = -0.45 - wave * 0.14;
      });

      // Pyro pulse while captain enters
      pyroGlows.forEach((g) => {
        g.intensity = p < 0.7 ? 12 + Math.sin(ceremonyTime * 16) * 5 : 4;
      });

      // Low tracking broadcast camera following captain onto stage
      _camPos.set(3.2 + Math.sin(p * Math.PI) * 1.6, 2.1 + p * 0.5, capZ + 4.8);
      _camLook.set(0, 1.55 + stepYAtZ(capZ) * 0.5, capZ - 1.4);
    } else if (phase === 'handover') {
      const p = Math.min(1, (ceremonyTime - PHASE_STARTS.handover) / (PHASE_STARTS.team - PHASE_STARTS.handover));

      captain.root.position.set(0, 0.46, 0.95);
      resetPose(captain);
      captain.root.rotation.y = THREE.MathUtils.lerp(Math.PI, 0, THREE.MathUtils.smoothstep(p, 0.74, 1));

      presenter.root.position.set(0, 0.46, THREE.MathUtils.lerp(-0.95, -0.58, Math.sin(Math.min(1, p * 1.6) * Math.PI * 0.5)));
      resetPose(presenter);
      presenter.root.rotation.y = 0;

      if (p < 0.45) {
        // Presenter lifts trophy off pedestal & extends forward
        const hp = THREE.MathUtils.smoothstep(p / 0.45, 0, 1);
        presenter.leftArm.rotation.x = THREE.MathUtils.lerp(-0.6, -1.35, hp);
        presenter.rightArm.rotation.x = THREE.MathUtils.lerp(-0.6, -1.35, hp);
        captain.leftArm.rotation.x = THREE.MathUtils.lerp(0, -1.25, hp);
        captain.rightArm.rotation.x = THREE.MathUtils.lerp(0, -1.25, hp);
        trophy.position.set(0, THREE.MathUtils.lerp(1.41, 1.72, hp), THREE.MathUtils.lerp(0, 0.36, hp));
        trophy.rotation.set(0, 0, 0);
      } else if (p < 0.76) {
        // Captain takes trophy firmly & nods
        const gp = THREE.MathUtils.smoothstep((p - 0.45) / 0.31, 0, 1);
        presenter.leftArm.rotation.x = THREE.MathUtils.lerp(-1.35, -0.25, gp);
        presenter.rightArm.rotation.x = THREE.MathUtils.lerp(-1.35, -0.25, gp);
        captain.leftArm.rotation.x = THREE.MathUtils.lerp(-1.25, -1.65, gp);
        captain.rightArm.rotation.x = THREE.MathUtils.lerp(-1.25, -1.65, gp);
        captain.head.rotation.x = Math.sin(gp * Math.PI) * 0.18;
        trophy.position.set(0, THREE.MathUtils.lerp(1.72, 1.98, gp), THREE.MathUtils.lerp(0.36, 0.72, gp));
        trophy.rotation.set(0, gp * 0.3, 0);
      } else {
        // Captain turns proudly to face the stadium crowd holding trophy!
        const tp = THREE.MathUtils.smoothstep((p - 0.76) / 0.24, 0, 1);
        captain.leftArm.rotation.x = THREE.MathUtils.lerp(-1.65, -2.15, tp);
        captain.rightArm.rotation.x = THREE.MathUtils.lerp(-1.65, -2.15, tp);
        trophy.position.set(0, THREE.MathUtils.lerp(1.98, 2.24, tp), THREE.MathUtils.lerp(0.72, 1.15, tp));
        trophy.rotation.set(0, Math.sin(ceremonyTime * 2) * 0.08, 0);
      }

      pyroGlows.forEach((g) => {
        g.intensity = 6;
      });

      // Dramatic tight cinematic orbit around handover
      const ang = -0.75 + p * 1.65;
      _camPos.set(Math.sin(ang) * 5.2, 2.35, Math.cos(ang) * 5.2 + 0.5);
      _camLook.set(0, 1.85, 0.25);
    } else if (phase === 'team') {
      const localT = ceremonyTime - PHASE_STARTS.team;
      const p = Math.min(1, localT / (PHASE_STARTS.celebrate - PHASE_STARTS.team));

      // Presenter gracefully steps aside to stage wing
      presenter.root.position.x = THREE.MathUtils.damp(presenter.root.position.x, -4.1, 2.8, dt);
      presenter.root.position.z = THREE.MathUtils.damp(presenter.root.position.z, -1.6, 2.8, dt);
      presenter.root.rotation.y = 0.6;
      resetPose(presenter);
      presenter.leftArm.rotation.z = 0.25;
      presenter.rightArm.rotation.x = -0.6 + Math.sin(ceremonyTime * 6) * 0.2;

      // Captain stands center stage holding trophy high while welcoming teammates
      captain.root.position.set(0, 0.46, 0.95);
      captain.root.rotation.y = 0;
      resetPose(captain);
      captain.leftArm.rotation.x = -2.25 + Math.sin(ceremonyTime * 3.5) * 0.1;
      captain.rightArm.rotation.x = -2.25 + Math.sin(ceremonyTime * 3.5) * 0.1;
      trophy.position.set(0, 2.35 + Math.sin(ceremonyTime * 3.5) * 0.08, 1.12);
      trophy.rotation.set(0, Math.sin(ceremonyTime * 2) * 0.1, 0);

      // All 10 teammates sprint/jog eagerly onto the center stage in staggered waves!
      teammates.forEach((tm) => {
        const tp = Math.max(0, Math.min(1, (localT - tm.delay) / 2.6));
        const ease = THREE.MathUtils.smoothstep(tp, 0, 1);
        const x = THREE.MathUtils.lerp(tm.startX, tm.targetX, ease);
        const z = THREE.MathUtils.lerp(tm.startZ, tm.targetZ, ease);
        const yGround = stepYAtZ(z);
        const runStride = ceremonyTime * 11.5 + tm.jumpPhase;

        if (tp < 0.96 && tp > 0) {
          tm.fig.root.position.set(x, yGround + Math.abs(Math.sin(runStride)) * 0.11, z);
          tm.fig.root.rotation.y = Math.atan2(tm.targetX - tm.startX, tm.targetZ - tm.startZ);
          tm.fig.leftLeg.rotation.x = Math.sin(runStride) * 0.72;
          tm.fig.rightLeg.rotation.x = -Math.sin(runStride) * 0.72;
          tm.fig.leftArm.rotation.x = -Math.sin(runStride) * 0.58;
          tm.fig.rightArm.rotation.x = Math.sin(runStride) * 0.58;
        } else if (tp >= 0.96) {
          // Arrived: turn forward & start raising arms!
          tm.fig.root.position.set(x, yGround + Math.abs(Math.sin(ceremonyTime * 6.5 + tm.jumpPhase)) * 0.12, z);
          tm.fig.root.rotation.y = THREE.MathUtils.damp(tm.fig.root.rotation.y, 0, 6, dt);
          tm.fig.leftLeg.rotation.x = 0;
          tm.fig.rightLeg.rotation.x = 0;
          tm.fig.leftArm.rotation.x = -2.4 + Math.sin(ceremonyTime * 7 + tm.jumpPhase) * 0.25;
          tm.fig.rightArm.rotation.x = -2.4 - Math.sin(ceremonyTime * 7 + tm.jumpPhase) * 0.25;
        }
      });

      pyroGlows.forEach((g) => {
        g.intensity = 10 + Math.sin(ceremonyTime * 14) * 4;
      });

      // Pull camera back wide so entire team running onto center stage reads clearly
      _camPos.set(Math.sin(p * 0.9) * 3.5, 3.6 + p * 0.8, 11.2 + p * 2.2);
      _camLook.set(0, 1.8, -0.2);
    } else {
      // ── PHASE 4: GRAND STADIUM MIDDLE CELEBRATION ──
      const celebT = ceremonyTime - PHASE_STARTS.celebrate;

      // Captain triumphant trophy lift pumps
      const capBounce = Math.abs(Math.sin(celebT * 5.2)) * 0.16;
      captain.root.position.set(0, 0.46 + capBounce, 0.95);
      captain.root.rotation.y = Math.sin(celebT * 0.8) * 0.28;
      resetPose(captain);
      captain.leftArm.rotation.x = -2.75 + Math.sin(celebT * 5.2) * 0.2;
      captain.rightArm.rotation.x = -2.75 + Math.sin(celebT * 5.2) * 0.2;
      captain.leftArm.rotation.z = -0.22;
      captain.rightArm.rotation.z = 0.22;
      trophy.position.set(
        Math.sin(captain.root.rotation.y) * 0.12,
        2.56 + capBounce + Math.sin(celebT * 5.2) * 0.12,
        0.95 + Math.cos(captain.root.rotation.y) * 0.12,
      );
      trophy.rotation.set(0, celebT * 1.4, Math.sin(celebT * 5.2) * 0.08);

      // Entire team celebrates wildly jumping & waving around captain!
      teammates.forEach((tm) => {
        const j = Math.abs(Math.sin(celebT * 6.2 + tm.jumpPhase)) * tm.jumpAmp;
        tm.fig.root.position.set(tm.targetX, 0.46 + j, tm.targetZ);
        tm.fig.root.rotation.y = Math.sin(celebT * 1.2 + tm.jumpPhase) * 0.35;
        tm.fig.leftLeg.rotation.x = Math.sin(celebT * 6.2 + tm.jumpPhase) * 0.18;
        tm.fig.rightLeg.rotation.x = -Math.sin(celebT * 6.2 + tm.jumpPhase) * 0.18;
        tm.fig.leftArm.rotation.x = -2.55 + Math.sin(celebT * 8.4 + tm.jumpPhase) * 0.38;
        tm.fig.rightArm.rotation.x = -2.55 - Math.sin(celebT * 8.4 + tm.jumpPhase) * 0.38;
        tm.fig.leftArm.rotation.z = -0.28;
        tm.fig.rightArm.rotation.z = 0.28;
      });

      // Presenter applauds warmly from stage side
      presenter.root.position.set(-4.1, 0.46, -1.6);
      presenter.root.rotation.y = 0.65;
      presenter.leftArm.rotation.x = -0.5 + Math.sin(celebT * 7) * 0.15;
      presenter.rightArm.rotation.x = -0.5 - Math.sin(celebT * 7) * 0.15;

      pyroGlows.forEach((g) => {
        g.intensity = 14 + Math.sin(celebT * 18) * 6;
      });

      // Periodic golden confetti bursts & stadium fireworks
      confettiBurstTimer -= dt;
      if (confettiBurstTimer <= 0) {
        burstConfetti();
        confettiBurstTimer = 5.4;
      }
      fireworkCooldown -= dt;
      if (fireworkCooldown <= 0) {
        launchFirework();
        fireworkCooldown = 2.4 + Math.random() * 1.5;
      }

      // Sweeping helicopter broadcast orbit around celebrating champions
      const orbitAng = celebT * 0.26;
      _camPos.set(
        Math.sin(orbitAng) * 12.2,
        4.2 + Math.sin(celebT * 0.4) * 1.1,
        Math.cos(orbitAng) * 12.2,
      );
      _camLook.set(0, 1.9, 0.0);
    }

    // Smooth camera damping
    camera.position.x = THREE.MathUtils.damp(camera.position.x, _camPos.x, 3.0, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, _camPos.y, 3.0, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, _camPos.z, 3.0, dt);
    _smoothLook.x = THREE.MathUtils.damp(_smoothLook.x, _camLook.x, 3.5, dt);
    _smoothLook.y = THREE.MathUtils.damp(_smoothLook.y, _camLook.y, 3.5, dt);
    _smoothLook.z = THREE.MathUtils.damp(_smoothLook.z, _camLook.z, 3.5, dt);
    camera.lookAt(_smoothLook);

    // Crowd cheering wave animation
    const excite = phase === 'celebrate' ? 1.0 : phase === 'team' ? 0.72 : 0.42;
    for (let i = 0; i < CROWD_COUNT; i += 2) {
      const a = crowdAngles[i];
      const r = crowdRadii[i];
      const y = crowdBaseY[i] + Math.abs(Math.sin(ceremonyTime * 5.2 + crowdPhases[i])) * 0.35 * excite;
      _dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      _dummy.lookAt(0, y, 0);
      _dummy.updateMatrix();
      crowdMesh.setMatrixAt(i, _dummy.matrix);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;

    // LED ribbon gentle scroll
    ribbonTex.offset.x = (ribbonTex.offset.x + dt * 0.08) % 1;

    // Confetti physics
    if (confActive.on) {
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const i3 = i * 3;
        confVel[i3 + 1] -= 5.8 * dt;
        confVel[i3] *= 1 - 0.55 * dt;
        confVel[i3 + 2] *= 1 - 0.55 * dt;
        confPos[i3] += confVel[i3] * dt + Math.sin(ceremonyTime * 4 + i) * 0.015;
        confPos[i3 + 1] += confVel[i3 + 1] * dt;
        confPos[i3 + 2] += confVel[i3 + 2] * dt + Math.cos(ceremonyTime * 3.5 + i) * 0.015;
        if (confPos[i3 + 1] < 0.04) {
          confPos[i3 + 1] = 0.04;
          confVel[i3 + 1] = 0;
          confVel[i3] = 0;
          confVel[i3 + 2] = 0;
        } else {
          confRot[i3] += dt * 4.2;
          confRot[i3 + 1] += dt * 3.1;
          confRot[i3 + 2] += dt * 2.5;
        }
        _dummy.position.set(confPos[i3], confPos[i3 + 1], confPos[i3 + 2]);
        _dummy.rotation.set(confRot[i3], confRot[i3 + 1], confRot[i3 + 2]);
        _dummy.updateMatrix();
        confMesh.setMatrixAt(i, _dummy.matrix);
      }
      confMesh.instanceMatrix.needsUpdate = true;
    }

    // Fireworks update
    if (fwTimer > 0) {
      fwTimer = Math.max(0, fwTimer - dt);
      const arr = fwGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < FW_COUNT; i++) {
        const i3 = i * 3;
        fwVel[i3 + 1] -= 7.8 * dt;
        arr[i3] += fwVel[i3] * dt;
        arr[i3 + 1] += fwVel[i3 + 1] * dt;
        arr[i3 + 2] += fwVel[i3 + 2] * dt;
      }
      fwGeo.attributes.position.needsUpdate = true;
      fwMat.opacity = Math.min(1, fwTimer * 0.8);
    } else {
      fwPoints.visible = false;
    }

    // Subtle rim color shimmer in celebration
    if (phase === 'celebrate') {
      _tmpColor.set(championTeam.primaryColor).lerp(goldCol, 0.35 + Math.sin(ceremonyTime * 2) * 0.25);
      rimLight.color.copy(_tmpColor);
    }

    postPipeline.render();

    if (isSoftwareGl) {
      scheduleAfterDraw(renderer, tick, (id) => {
        frameId = id;
      });
    } else {
      frameId = requestAnimationFrame(tick);
    }
  };

  if (isSoftwareGl) {
    scheduleAfterDraw(renderer, tick, (id) => {
      frameId = id;
    });
  } else {
    frameId = requestAnimationFrame(tick);
  }

  return {
    jumpToPhase: (phase: CeremonyPhase) => {
      ceremonyTime = PHASE_STARTS[phase];
      lastPhase = phase;
      onPhaseChange?.({ phase, elapsed: ceremonyTime });
      if (phase === 'celebrate') {
        burstConfetti();
        confMesh.visible = true;
        confettiBurstTimer = 5.0;
        launchFirework();
      } else if (phase === 'handover') {
        confActive.on = false;
        confMesh.visible = false;
        launchFirework();
      } else {
        confActive.on = false;
        confMesh.visible = false;
      }
    },
    replay: () => {
      ceremonyTime = 0;
      lastPhase = 'walk';
      confActive.on = false;
      confMesh.visible = false;
      onPhaseChange?.({ phase: 'walk', elapsed: 0 });
    },
    setQuality: (preset: QualityPreset) => {
      profile = resolveQualityProfile(preset, isSoftwareGl);
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.dprCap));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = profile.shadowsEnabled;
      keyLight.castShadow = profile.shadowsEnabled;
      scene.environmentIntensity = profile.envIntensity + 0.15;
      beamGroup.visible = profile.volumetricEnabled;
      motes.points.visible = profile.particlesEnabled;
      postPipeline.setSize(w, h);
      postPipeline.applyQuality(profile);
    },
    dispose: () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      postPipeline.dispose();
      sky.dispose();
      turfPBR.dispose();
      concretePBR.dispose();
      contactShadowTex.dispose();
      bannerTex.dispose();
      ribbonTex.dispose();
      motes.dispose();
      beamMat.dispose();
      fwGeo.dispose();
      fwMat.dispose();
      confGeo.dispose();
      confMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
