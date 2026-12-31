import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { QualityPreset, QualityProfile } from '../game/quality';
import { resolveQualityProfile } from '../game/quality';
import { TEAMS } from '../game/teams';
import type {
  CameraPreset,
  PlayableCharacter,
  SceneBroadcastPayload,
  Team,
  TeamId,
} from '../game/types';
import {
  createBrushedBrassPBR,
  createCarpetPBR,
  createContactShadowTexture,
  createMarblePBR,
  createProceduralHDRI,
  createSplatMaskTexture,
  createWoodPBR,
} from './pbrTextures';
import {
  applySplatMapping,
  createAtmosphericParticles,
  createPostProcessingPipeline,
  createVolumetricBeamMaterial,
} from './shaders';
import {
  configureColorTexture,
  createRenderer,
  createSuitFigure,
  detectSoftwareGl,
  scheduleAfterDraw,
  type ArticulatedFigure,
} from './softwareGl';

export interface AuctionHallController {
  updateBroadcast: (payload: SceneBroadcastPayload) => void;
  setTimer: (ratio: number, stage: SceneBroadcastPayload['stage']) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setQuality: (preset: QualityPreset) => void;
  triggerGavel: (sold: boolean) => void;
  triggerBidFlash: (teamId: TeamId) => void;
  triggerSledge: (fromTeamId: TeamId, toTeamId: TeamId) => void;
  dispose: () => void;
}

interface TeamTableRig {
  team: Team;
  group: THREE.Group;
  paddleGroup: THREE.Group;
  buttonMat: THREE.MeshStandardMaterial;
  plaqueCanvas: HTMLCanvasElement;
  plaqueCtx: CanvasRenderingContext2D;
  plaqueTex: THREE.CanvasTexture;
  figures: ArticulatedFigure[];
  paddleRaise: number;
  celebrateTimer: number;
  lastPurseText: string;
  visitPoint: THREE.Vector3;
}

/** Composite 3D Sheru Bhai lion host standing behind the auction lectern */
function createSheruBhaiLion(brassMat: THREE.Material): {
  root: THREE.Group;
  headGroup: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
} {
  const root = new THREE.Group();
  const velvetMat = new THREE.MeshPhysicalMaterial({
    color: '#0e131e',
    roughness: 0.72,
    sheen: 0.65,
    sheenColor: new THREE.Color('#3f3220'),
  });
  const shirtMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
  const furMat = new THREE.MeshStandardMaterial({ color: '#c48334', roughness: 0.78 });
  const snoutMat = new THREE.MeshStandardMaterial({ color: '#dfad67', roughness: 0.74 });
  const maneMat = new THREE.MeshStandardMaterial({ color: '#3b2414', roughness: 0.9 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#1b1410', roughness: 0.35 });
  const glassesMat = new THREE.MeshPhysicalMaterial({
    color: '#090d16',
    metalness: 0.9,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  // Legs
  const legGeo = new THREE.CylinderGeometry(0.1, 0.085, 0.88, 10);
  [-0.14, 0.14].forEach((lx) => {
    const leg = new THREE.Mesh(legGeo, velvetMat);
    leg.position.set(lx, 0.44, 0);
    root.add(leg);
  });

  // Broad royal tuxedo torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.34), velvetMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  root.add(torso);

  // Crisp shirt front & gold lapels
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.05), shirtMat);
  shirt.position.set(0, 1.34, 0.16);
  const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.05), brassMat);
  lapelL.position.set(-0.15, 1.34, 0.165);
  lapelL.rotation.z = 0.22;
  const lapelR = lapelL.clone();
  lapelR.position.x = 0.15;
  lapelR.rotation.z = -0.22;
  // Gold bowtie
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.06), brassMat);
  bow.position.set(0, 1.54, 0.185);
  root.add(shirt, lapelL, lapelR, bow);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.37, 1.52, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 1.52, 0);
  const armGeo = new THREE.CylinderGeometry(0.082, 0.072, 0.62, 10);
  const pawGeo = new THREE.SphereGeometry(0.075, 10, 8);
  [leftArm, rightArm].forEach((arm) => {
    const sleeve = new THREE.Mesh(armGeo, velvetMat);
    sleeve.position.y = -0.3;
    sleeve.castShadow = true;
    const paw = new THREE.Mesh(pawGeo, furMat);
    paw.position.y = -0.62;
    arm.add(sleeve, paw);
  });
  root.add(leftArm, rightArm);

  // Sculpted Lion Head + Rich Layered Mane
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.88, 0.04);

  const maneOuter = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), maneMat);
  maneOuter.scale.set(1.06, 1.12, 0.85);
  maneOuter.position.set(0, 0.02, -0.09);
  headGroup.add(maneOuter);

  // Secondary golden-brown mane ruff tuft
  const maneRuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.11, 8, 14),
    new THREE.MeshStandardMaterial({ color: '#5c381c', roughness: 0.88 }),
  );
  maneRuff.position.set(0, 0.01, -0.02);
  headGroup.add(maneRuff);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), furMat);
  skull.scale.set(1.0, 1.05, 1.04);
  skull.position.set(0, 0.02, 0.07);
  skull.castShadow = true;
  headGroup.add(skull);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.075, 8, 8);
  [-0.2, 0.2].forEach((ex) => {
    const ear = new THREE.Mesh(earGeo, furMat);
    ear.position.set(ex, 0.25, -0.01);
    headGroup.add(ear);
  });

  // Lion muzzle / snout + nose
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.18), snoutMat);
  snout.position.set(0, -0.05, 0.25);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.06), noseMat);
  nose.position.set(0, 0.0, 0.34);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), snoutMat);
  chin.position.set(0, -0.14, 0.24);
  headGroup.add(snout, nose, chin);

  // Signature Sheru Bhai aviator sunglasses with gold rims
  const rimL = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.01, 6, 12), brassMat);
  rimL.position.set(-0.09, 0.08, 0.28);
  const rimR = rimL.clone();
  rimR.position.x = 0.09;
  const lensGeo = new THREE.CircleGeometry(0.064, 12);
  const lensL = new THREE.Mesh(lensGeo, glassesMat);
  lensL.position.set(-0.09, 0.08, 0.282);
  const lensR = lensL.clone();
  lensR.position.x = 0.09;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), brassMat);
  bridge.position.set(0, 0.1, 0.282);
  headGroup.add(rimL, rimR, lensL, lensR, bridge);

  root.add(headGroup);
  return { root, headGroup, rightArm, leftArm };
}

/** Composite 3D Steward / Server carrying tea kettle, chai cups & samosa platter */
function createTeaFoodServer(brassMat: THREE.Material): {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  trayPivot: THREE.Group;
} {
  const fig = createSuitFigure({
    suitColor: '#e2e8f0', // Crisp white steward jacket
    tieColor: '#b91c1c',
    shirtColor: '#ffffff',
    skinColor: '#b9835b',
    hairColor: '#1a1412',
    scale: 0.96,
  });

  // Raise both arms forward to hold the serving tray
  fig.leftArm.rotation.x = -1.15;
  fig.rightArm.rotation.x = -1.15;

  const trayPivot = new THREE.Group();
  trayPivot.position.set(0, 1.02, 0.44);

  const silverMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.92,
    roughness: 0.18,
  });
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.035, 18), silverMat);
  trayPivot.add(tray);

  // Brass chai teapot / kettle
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.18, 12), brassMat);
  kettle.position.set(-0.1, 0.1, -0.02);
  const kettleLid = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), brassMat);
  kettleLid.position.set(-0.1, 0.2, -0.02);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.11, 8), brassMat);
  spout.position.set(-0.19, 0.13, -0.02);
  spout.rotation.z = 0.65;
  trayPivot.add(kettle, kettleLid, spout);

  // 2 terracotta chai cups
  const cupMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
  const teaMat = new THREE.MeshStandardMaterial({ color: '#b4692c', roughness: 0.25 });
  [[0.12, 0.1], [0.16, -0.08]].forEach(([cx, cz]) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.07, 10), cupMat);
    cup.position.set(cx, 0.052, cz);
    const tea = new THREE.Mesh(new THREE.CircleGeometry(0.038, 10), teaMat);
    tea.rotation.x = -Math.PI / 2;
    tea.position.set(cx, 0.088, cz);
    trayPivot.add(cup, tea);
  });

  // Golden samosa / snack plate
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.018, 12), cupMat);
  plate.position.set(0.0, 0.03, 0.14);
  const snackMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.72 });
  [[-0.035, 0.13], [0.04, 0.15]].forEach(([sx, sz]) => {
    const samosa = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.068, 3), snackMat);
    samosa.position.set(sx, 0.065, sz);
    samosa.rotation.y = sx * 12;
    trayPivot.add(samosa);
  });
  trayPivot.add(plate);

  fig.root.add(trayPivot);
  return {
    root: fig.root,
    leftLeg: fig.leftLeg,
    rightLeg: fig.rightLeg,
    trayPivot,
  };
}

function drawMainScreen(
  ctx: CanvasRenderingContext2D,
  payload: SceneBroadcastPayload,
) {
  const w = 1024;
  const h = 512;

  const bg = ctx.createRadialGradient(w / 2, h * 0.4, 40, w / 2, h / 2, 620);
  bg.addColorStop(0, '#121c34');
  bg.addColorStop(1, '#04070e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle =
    payload.stage === 'sold'
      ? '#22c55e'
      : payload.stage === 'goingOnce' || payload.stage === 'goingTwice'
        ? '#f59e0b'
        : payload.stage === 'unsold'
          ? '#64748b'
          : '#d4af37';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  ctx.fillStyle = 'rgba(212, 175, 55, 0.14)';
  ctx.fillRect(36, 32, w - 72, 48);
  ctx.fillStyle = '#e5c76b';
  ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    `SET ${payload.setNumber}/${payload.totalSets}  ·  ${payload.category.toUpperCase()}  ·  ${payload.setName.toUpperCase()}`,
    56,
    65,
  );
  ctx.textAlign = 'right';
  ctx.fillText(`OVR ${payload.rating}  ·  ${payload.country.toUpperCase()}`, w - 56, 65);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 84px "Barlow Condensed", sans-serif';
  ctx.fillText(payload.playerName.toUpperCase(), w / 2, 172);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `${payload.role}  ·  ${payload.statLine}  ·  Base ${payload.basePriceText}`,
    w / 2,
    218,
  );

  ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.fillRect(140, 242, w - 280, 2);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    payload.stage === 'sold'
      ? 'FINAL WINNING BID'
      : payload.stage === 'unsold'
        ? 'NO BIDS RECEIVED'
        : 'CURRENT BID',
    w / 2,
    286,
  );

  ctx.fillStyle =
    payload.stage === 'sold'
      ? '#4ade80'
      : payload.stage === 'unsold'
        ? '#94a3b8'
        : '#facc15';
  ctx.font = '700 112px "JetBrains Mono", monospace';
  ctx.fillText(payload.currentBidText, w / 2, 388);

  const bannerColor = payload.leadingTeamAbbr ? payload.leadingTeamColor : '#1e293b';
  ctx.fillStyle = bannerColor;
  ctx.fillRect(36, 418, w - 72, 62);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 32px "Barlow Condensed", sans-serif';
  const bannerText =
    payload.stage === 'sold'
      ? `SOLD TO ${payload.leadingTeamName.toUpperCase()}`
      : payload.stage === 'unsold'
        ? 'UNSOLD — NO PURSE DEDUCTED'
        : payload.stage === 'goingOnce'
          ? `GOING ONCE  ·  ${payload.leadingTeamName.toUpperCase()}`
          : payload.stage === 'goingTwice'
            ? `GOING TWICE  ·  ${payload.leadingTeamName.toUpperCase()}`
            : payload.leadingTeamAbbr
              ? `LEADING: ${payload.leadingTeamName.toUpperCase()}`
              : 'WAITING FOR OPENING BID';
  ctx.fillText(bannerText, w / 2, 460);
}

function drawPurseBoard(
  ctx: CanvasRenderingContext2D,
  payload: SceneBroadcastPayload,
) {
  ctx.fillStyle = '#060a12';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 496);

  ctx.fillStyle = '#e5c76b';
  ctx.font = '700 34px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FRANCHISE PURSE', 256, 52);

  payload.purses.forEach((p, idx) => {
    const y = 74 + idx * 42;
    if (p.teamId === payload.playerTeamId) {
      ctx.fillStyle = 'rgba(212, 175, 55, 0.16)';
      ctx.fillRect(20, y - 2, 472, 36);
    }
    ctx.fillStyle = p.color;
    ctx.fillRect(28, y + 6, 8, 22);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 22px "Barlow Condensed", sans-serif';
    ctx.fillText(p.abbr, 48, y + 25);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(`${p.squadCount} PLY`, 175, y + 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(p.purseText, 482, y + 24);
  });
}

function drawRecentBoard(
  ctx: CanvasRenderingContext2D,
  payload: SceneBroadcastPayload,
) {
  ctx.fillStyle = '#060a12';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 496);

  ctx.fillStyle = '#e5c76b';
  ctx.font = '700 34px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RECENT HAMMER FALLS', 256, 52);

  if (payload.recentSold.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Auction underway…', 256, 250);
    return;
  }

  payload.recentSold.slice(0, 8).forEach((item, idx) => {
    const y = 84 + idx * 51;
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'transparent';
    ctx.fillRect(20, y - 6, 472, 44);

    ctx.fillStyle = item.sold ? item.teamColor : '#475569';
    ctx.fillRect(26, y + 4, 8, 26);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(item.name.slice(0, 18), 46, y + 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = item.sold ? '#facc15' : '#64748b';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(
      item.sold ? `${item.teamAbbr} · ${item.priceText}` : 'UNSOLD',
      482,
      y + 24,
    );
  });
}

function drawTablePlaque(
  ctx: CanvasRenderingContext2D,
  team: Team,
  purseText: string,
) {
  ctx.fillStyle = team.darkBg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = team.primaryColor;
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillStyle = team.secondaryColor;
  ctx.fillRect(0, 114, 512, 14);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 44px "Barlow Condensed", sans-serif';
  ctx.fillText(team.name.toUpperCase(), 256, 68);

  ctx.fillStyle = '#e5c76b';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillText(purseText, 256, 102);
}

export function mountAuctionHallScene(
  container: HTMLElement,
  playerTeamId: TeamId,
  playerCharacter: PlayableCharacter,
  initialPreset: QualityPreset,
): AuctionHallController {
  const isSoftwareGl = detectSoftwareGl();
  let currentProfile: QualityProfile = resolveQualityProfile(initialPreset, isSoftwareGl);

  const renderer = createRenderer(container, isSoftwareGl);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, currentProfile.dprCap));
  renderer.shadowMap.enabled = currentProfile.shadowsEnabled;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050810');
  scene.fog = new THREE.FogExp2('#050810', 0.012);

  const hdriEnv = createProceduralHDRI(renderer, 'auctionHall');
  scene.environment = hdriEnv;
  scene.environmentIntensity = currentProfile.envIntensity;

  const camera = new THREE.PerspectiveCamera(
    50,
    (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight),
    0.1,
    180,
  );
  camera.position.set(0, 9.2, 18.5);
  camera.lookAt(0, 3.0, -9);

  const postPipeline = createPostProcessingPipeline(renderer, scene, camera, currentProfile);

  const marblePBR = createMarblePBR(renderer, 4, 4);
  const woodPBR = createWoodPBR(renderer, 1, 2);
  const carpetPBR = createCarpetPBR(renderer, 12, 12);
  const brassPBR = createBrushedBrassPBR(renderer);
  const marbleSplat = createSplatMaskTexture(renderer, 777, 256);

  const hemi = new THREE.HemisphereLight('#8faee0', '#2a201b', 0.96);
  scene.add(hemi);

  const stageKey = new THREE.DirectionalLight('#ffe8c8', 1.55);
  stageKey.position.set(8, 22, 12);
  stageKey.castShadow = currentProfile.shadowsEnabled;
  stageKey.shadow.mapSize.set(currentProfile.shadowMapSize, currentProfile.shadowMapSize);
  stageKey.shadow.radius = 4;
  stageKey.shadow.camera.left = -26;
  stageKey.shadow.camera.right = 26;
  stageKey.shadow.camera.top = 26;
  stageKey.shadow.camera.bottom = -26;
  stageKey.shadow.bias = -0.0004;
  stageKey.shadow.normalBias = 0.025;
  scene.add(stageKey);

  const stageSpot = new THREE.SpotLight('#ffefd1', 28, 54, Math.PI / 3.6, 0.85, 1.25);
  stageSpot.position.set(0, 14, -4);
  stageSpot.target.position.set(0, 1.2, -11.5);
  scene.add(stageSpot, stageSpot.target);

  const rimLight = new THREE.DirectionalLight('#7ab2ff', 0.78);
  rimLight.position.set(-14, 11, -18);
  scene.add(rimLight);

  const stageBounce = new THREE.PointLight('#fbbf24', 5.5, 24, 1.65);
  stageBounce.position.set(0, 1.4, -7.5);
  scene.add(stageBounce);

  let softboxCenter: THREE.RectAreaLight | null = null;
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    softboxCenter = new THREE.RectAreaLight('#ffe8c4', 2.8, 16, 4.2);
    softboxCenter.position.set(0, 13.2, -5.5);
    softboxCenter.lookAt(0, 1.2, -12.0);
    softboxCenter.visible = currentProfile.tier === 'high' || currentProfile.tier === 'ultra';
    scene.add(softboxCenter);
  }

  const aoShadowTex = createContactShadowTexture();
  const tableAoMat = new THREE.MeshBasicMaterial({
    map: aoShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const brassMat = new THREE.MeshPhysicalMaterial({
    map: brassPBR.map,
    normalMap: brassPBR.normalMap,
    roughnessMap: brassPBR.roughnessMap,
    metalness: 0.95,
    roughness: 0.18,
    anisotropy: 0.82,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodPBR.map,
    normalMap: woodPBR.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: woodPBR.roughnessMap,
    aoMap: woodPBR.aoMap,
    aoMapIntensity: 0.85,
    roughness: 0.88,
    metalness: 0.06,
  });
  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: '#0b101b',
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.8,
  });
  const carpetGeo = new THREE.CircleGeometry(36, 56);
  carpetGeo.setAttribute('uv2', carpetGeo.attributes.uv);
  const carpetMat = new THREE.MeshStandardMaterial({
    map: carpetPBR.map,
    normalMap: carpetPBR.normalMap,
    roughnessMap: carpetPBR.roughnessMap,
    aoMap: carpetPBR.aoMap,
    roughness: 1.0,
  });
  const floor = new THREE.Mesh(carpetGeo, carpetMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Planar reflective marble floor
  const marbleGeo = new THREE.CircleGeometry(15.6, 48);
  marbleGeo.setAttribute('uv2', marbleGeo.attributes.uv);
  const marbleFloorMat = new THREE.MeshPhysicalMaterial({
    map: marblePBR.map,
    normalMap: marblePBR.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: marblePBR.roughnessMap,
    aoMap: marblePBR.aoMap,
    roughness: 0.22,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: currentProfile.reflectorScale > 0,
    opacity: currentProfile.reflectorScale > 0 ? 0.68 : 1.0,
  });
  applySplatMapping(marbleFloorMat, {
    splatMap: marbleSplat,
    colorLayerB: '#181e2c',
    colorLayerC: '#2b2416',
    roughLayerB: 0.14,
    roughLayerC: 0.32,
    worldScale: 0.075,
  });
  const marbleDisc = new THREE.Mesh(marbleGeo, marbleFloorMat);
  marbleDisc.rotation.x = -Math.PI / 2;
  marbleDisc.position.set(0, 0.03, -4);
  marbleDisc.receiveShadow = true;
  scene.add(marbleDisc);

  let floorReflector: Reflector | null = null;
  const rebuildFloorReflector = (profile: QualityProfile) => {
    if (floorReflector) {
      scene.remove(floorReflector);
      floorReflector.geometry.dispose();
      floorReflector.dispose();
      floorReflector = null;
    }
    if (profile.reflectorScale > 0 && !isSoftwareGl) {
      const w = Math.max(128, Math.floor((container.clientWidth || window.innerWidth) * profile.reflectorScale));
      const h = Math.max(128, Math.floor((container.clientHeight || window.innerHeight) * profile.reflectorScale));
      floorReflector = new Reflector(new THREE.CircleGeometry(15.5, 36), {
        clipBias: 0.004,
        textureWidth: w,
        textureHeight: h,
        color: 0x555d6e,
      });
      floorReflector.rotation.x = -Math.PI / 2;
      floorReflector.position.set(0, 0.015, -4);
      scene.add(floorReflector);
      marbleFloorMat.transparent = true;
      marbleFloorMat.opacity = 0.68;
    } else {
      marbleFloorMat.transparent = false;
      marbleFloorMat.opacity = 1.0;
    }
  };
  rebuildFloorReflector(currentProfile);

  const farDetailGroup = new THREE.Group();
  scene.add(farDetailGroup);

  const hallWall = new THREE.Mesh(
    new THREE.CylinderGeometry(31, 31, 20, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: '#080c16', roughness: 0.88, side: THREE.BackSide }),
  );
  hallWall.position.set(0, 10, 0);
  scene.add(hallWall);

  const ceiling = new THREE.Mesh(
    new THREE.CircleGeometry(31.5, 48),
    new THREE.MeshStandardMaterial({ color: '#05070d', roughness: 0.92 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 19.6;
  scene.add(ceiling);

  const ribGeo = new THREE.BoxGeometry(0.85, 19.6, 1.15);
  ribGeo.setAttribute('uv2', ribGeo.attributes.uv);
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const rib = new THREE.Mesh(ribGeo, woodMat);
    rib.position.set(Math.sin(ang) * 30.2, 9.8, Math.cos(ang) * 30.2);
    rib.rotation.y = ang;
    scene.add(rib);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 19.2, 0.16), brassMat);
    trim.position.set(Math.sin(ang) * 29.55, 9.8, Math.cos(ang) * 29.55);
    trim.rotation.y = ang;
    scene.add(trim);

    // Recessed warm-amber architectural column uplight sconces
    const sconce = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 3.6, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#ffefc8',
        emissive: i % 2 === 0 ? '#f59e0b' : '#38bdf8',
        emissiveIntensity: i % 2 === 0 ? 1.85 : 1.15,
        roughness: 0.2,
      }),
    );
    sconce.position.set(Math.sin(ang) * 29.38, 2.8, Math.cos(ang) * 29.38);
    sconce.rotation.y = ang;
    farDetailGroup.add(sconce);
  }

  const coveRing = new THREE.Mesh(
    new THREE.TorusGeometry(29.2, 0.12, 8, 64),
    new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 2.0 }),
  );
  coveRing.rotation.x = Math.PI / 2;
  coveRing.position.set(0, 17.8, 0);
  farDetailGroup.add(coveRing);

  const trussRing = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.28, 12, 56), brassMat);
  trussRing.rotation.x = Math.PI / 2;
  trussRing.position.set(0, 13.8, -1.5);
  scene.add(trussRing);

  const trussGlow = new THREE.Mesh(
    new THREE.TorusGeometry(13.1, 0.08, 8, 56),
    new THREE.MeshStandardMaterial({ color: '#fff4d2', emissive: '#fbbf24', emissiveIntensity: 2.8 }),
  );
  trussGlow.rotation.x = Math.PI / 2;
  trussGlow.position.set(0, 13.6, -1.5);
  scene.add(trussGlow);

  const dummy = new THREE.Object3D();
  const canInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 10), obsidianMat, 24);
  const lensInst = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.18, 10),
    new THREE.MeshStandardMaterial({ color: '#fff7dd', emissive: '#fde68a', emissiveIntensity: 3.4 }),
    24,
  );
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 13.5, 13.25, Math.sin(a) * 13.5 - 1.5);
    dummy.rotation.set(0.28, -a, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    canInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(Math.cos(a) * 13.5, 12.97, Math.sin(a) * 13.5 - 1.5);
    dummy.rotation.set(Math.PI / 2 + 0.28, -a, 0);
    dummy.updateMatrix();
    lensInst.setMatrixAt(i, dummy.matrix);
  }
  canInst.computeBoundingSphere();
  lensInst.computeBoundingSphere();
  farDetailGroup.add(canInst, lensInst);

  const warmBeamMat = createVolumetricBeamMaterial('#ffebbf', 0.1);
  const coolBeamMat = createVolumetricBeamMaterial('#8abaff', 0.075);
  const beamGroup = new THREE.Group();
  [
    { x: -6.8, z: -10.5, rotZ: -0.14, mat: coolBeamMat, r: 4.4 },
    { x: 0, z: -10.2, rotZ: 0, mat: warmBeamMat, r: 4.9 },
    { x: 6.8, z: -10.5, rotZ: 0.14, mat: coolBeamMat, r: 4.4 },
  ].forEach((b) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(b.r, 13.6, 20, 1, true), b.mat);
    cone.position.set(b.x, 7.35, b.z);
    cone.rotation.z = b.rotZ;
    beamGroup.add(cone);
  });
  beamGroup.visible = currentProfile.volumetricEnabled;
  scene.add(beamGroup);

  const stageMotes = createAtmosphericParticles({
    count: 110,
    spreadX: 28,
    spreadY: 13,
    spreadZ: 22,
    center: [0, 1.5, -6],
    color: '#ffe4ad',
    size: 0.36,
  });
  stageMotes.points.visible = currentProfile.particlesEnabled;
  scene.add(stageMotes.points);

  // ── STAGE & SHERU BHAI (LION HOST) ──────────────────────────
  const stageGroup = new THREE.Group();
  stageGroup.position.set(0, 0, -12.5);

  const stepDeck = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 12.1, 0.45, 42), obsidianMat);
  stepDeck.position.y = 0.225;
  stepDeck.receiveShadow = true;
  const stageDeck = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.9, 0.65, 42), obsidianMat);
  stageDeck.position.y = 0.72;
  stageDeck.receiveShadow = true;
  const stageRim = new THREE.Mesh(
    new THREE.TorusGeometry(10.55, 0.08, 10, 56),
    new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#d4af37', emissiveIntensity: 2.4 }),
  );
  stageRim.rotation.x = Math.PI / 2;
  stageRim.position.y = 1.05;
  stageGroup.add(stepDeck, stageDeck, stageRim);

  const lecternGeo = new THREE.BoxGeometry(1.6, 1.32, 0.96);
  lecternGeo.setAttribute('uv2', lecternGeo.attributes.uv);
  const lectern = new THREE.Mesh(lecternGeo, woodMat);
  lectern.position.set(0, 1.7, 2.95);
  lectern.castShadow = true;
  const lecternTrim = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.09, 1.04), brassMat);
  lecternTrim.position.set(0, 2.36, 2.95);
  const micStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.34, 8), brassMat);
  micStem.position.set(-0.38, 2.55, 2.8);
  micStem.rotation.x = -0.3;
  const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), obsidianMat);
  micTip.position.set(-0.38, 2.71, 2.74);
  stageGroup.add(lectern, lecternTrim, micStem, micTip);

  // SHERU BHAI — Lion Host with Brass Gavel
  const sheruBhai = createSheruBhaiLion(brassMat);
  sheruBhai.root.position.set(0, 1.05, 1.95);
  stageGroup.add(sheruBhai.root);

  const gavelPivot = new THREE.Group();
  gavelPivot.position.set(0, -0.58, 0.14);
  const gavelHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), woodMat);
  gavelHandle.rotation.x = Math.PI / 2;
  const gavelHead = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.19, 12), brassMat);
  gavelHead.rotation.z = Math.PI / 2;
  gavelHead.position.z = 0.17;
  gavelPivot.add(gavelHandle, gavelHead);
  sheruBhai.rightArm.add(gavelPivot);
  sheruBhai.rightArm.rotation.x = -0.7;

  // Dynamic Centerpiece LED Screen + Side Boards
  const mainCanvas = document.createElement('canvas');
  mainCanvas.width = 1024;
  mainCanvas.height = 512;
  const mainCtx = mainCanvas.getContext('2d')!;
  const mainTex = configureColorTexture(mainCanvas, renderer);
  const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(14.9, 7.7, 0.68), brassMat);
  screenFrame.position.set(0, 6.2, -5.8);
  const mainScreen = new THREE.Mesh(new THREE.PlaneGeometry(14.2, 7.1), new THREE.MeshBasicMaterial({ map: mainTex }));
  mainScreen.position.set(0, 6.2, -5.44);
  stageGroup.add(screenFrame, mainScreen);

  const timerBarMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const timerBarWidth = 13.2;
  const timerBar = new THREE.Mesh(new THREE.PlaneGeometry(timerBarWidth, 0.12), timerBarMat);
  timerBar.position.set(0, 2.94, -5.4);
  stageGroup.add(timerBar);

  const purseCanvas = document.createElement('canvas');
  purseCanvas.width = 512;
  purseCanvas.height = 512;
  const purseCtx = purseCanvas.getContext('2d')!;
  const purseTex = configureColorTexture(purseCanvas, renderer);
  const leftPanel = new THREE.Group();
  leftPanel.position.set(-10.8, 5.8, -3.5);
  leftPanel.rotation.y = 0.42;
  leftPanel.add(new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.6, 0.42), brassMat));
  const leftScreen = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), new THREE.MeshBasicMaterial({ map: purseTex }));
  leftScreen.position.z = 0.23;
  leftPanel.add(leftScreen);
  stageGroup.add(leftPanel);

  const recentCanvas = document.createElement('canvas');
  recentCanvas.width = 512;
  recentCanvas.height = 512;
  const recentCtx = recentCanvas.getContext('2d')!;
  const recentTex = configureColorTexture(recentCanvas, renderer);
  const rightPanel = new THREE.Group();
  rightPanel.position.set(10.8, 5.8, -3.5);
  rightPanel.rotation.y = -0.42;
  rightPanel.add(new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.6, 0.42), brassMat));
  const rightScreen = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), new THREE.MeshBasicMaterial({ map: recentTex }));
  rightScreen.position.z = 0.23;
  rightPanel.add(rightScreen);
  stageGroup.add(rightPanel);

  scene.add(stageGroup);

  // ── 10 TEAM TABLES WITH MANAGEMENT & PLAYABLE CHARACTER ─────
  const tableRigs = new Map<TeamId, TeamTableRig>();
  const orderedVisitPoints: THREE.Vector3[] = [];
  const chairMat = new THREE.MeshPhysicalMaterial({
    color: '#111827',
    roughness: 0.78,
    sheen: 0.5,
    sheenColor: new THREE.Color('#334155'),
  });
  const laptopMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.85, roughness: 0.25 });

  const tableSpot = new THREE.SpotLight('#ffd86b', 0, 28, Math.PI / 8, 0.6, 1.1);
  tableSpot.position.set(0, 13.5, 1.5);
  scene.add(tableSpot, tableSpot.target);

  TEAMS.forEach((team, idx) => {
    const isFrontRow = idx < 5;
    const rowIdx = isFrontRow ? idx : idx - 5;
    const arcNorm = (rowIdx - 2) / 2;
    const angle = arcNorm * (isFrontRow ? 0.64 : 0.72);
    const radius = isFrontRow ? 12.2 : 16.8;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius - 11.2;
    const yBase = isFrontRow ? 0.02 : 0.42;

    const tg = new THREE.Group();
    tg.position.set(x, yBase, z);
    tg.rotation.y = angle + Math.PI;

    const tableAo = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.2), tableAoMat);
    tableAo.rotation.x = -Math.PI / 2;
    tableAo.position.y = 0.025;
    tg.add(tableAo);

    const clothMat = new THREE.MeshPhysicalMaterial({
      color: team.darkBg,
      roughness: 0.85,
      sheen: 0.4,
      sheenColor: new THREE.Color(team.primaryColor),
    });
    const tableBody = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.86, 1.18), clothMat);
    tableBody.position.y = 0.43;
    tableBody.castShadow = true;
    tableBody.receiveShadow = true;
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.96, 0.09, 1.28),
      team.id === playerTeamId ? brassMat : obsidianMat,
    );
    tableTop.position.y = 0.9;
    tg.add(tableBody, tableTop);

    // Small tea cups resting on each team table
    [-1.4, 1.45].forEach((tx) => {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.032, 0.075, 10),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
      );
      cup.position.set(tx, 0.985, 0.25);
      tg.add(cup);
    });

    const pCanvas = document.createElement('canvas');
    pCanvas.width = 512;
    pCanvas.height = 128;
    const pCtx = pCanvas.getContext('2d')!;
    drawTablePlaque(pCtx, team, '₹120.0 Cr');
    const pTex = configureColorTexture(pCanvas, renderer);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 0.78), new THREE.MeshBasicMaterial({ map: pTex }));
    plaque.position.set(0, 0.46, 0.61);
    tg.add(plaque);

    const buttonMat = new THREE.MeshStandardMaterial({
      color: team.primaryColor,
      emissive: team.primaryColor,
      emissiveIntensity: 0.5,
      roughness: 0.16,
      metalness: 0.2,
    });
    const bidBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.09, 16), buttonMat);
    bidBtn.position.set(-1.35, 0.97, 0.22);
    tg.add(bidBtn);

    [-0.55, 0.7].forEach((lx) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 0.32), laptopMat);
      base.position.set(lx, 0.95, 0.06);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.03), laptopMat);
      lid.position.set(lx, 1.09, 0.22);
      lid.rotation.x = -0.3;
      tg.add(base, lid);
    });

    const paddleGroup = new THREE.Group();
    paddleGroup.position.set(0.05, 0.96, 0.0);
    const pStick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), brassMat);
    pStick.position.y = 0.35;
    const pCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.38, 0.05),
      new THREE.MeshStandardMaterial({
        color: team.primaryColor,
        emissive: team.primaryColor,
        emissiveIntensity: 0.8,
        roughness: 0.25,
      }),
    );
    pCard.position.y = 0.76;
    paddleGroup.add(pStick, pCard);
    paddleGroup.rotation.x = Math.PI * 0.48;
    tg.add(paddleGroup);

    const figures: ArticulatedFigure[] = [];
    [-1.1, 0, 1.1].forEach((fx, fi) => {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.75, 0.56), chairMat);
      chair.position.set(fx, 0.45, -0.95);
      tg.add(chair);

      const isUserAvatar = team.id === playerTeamId && fi === 1;
      const fig = createSuitFigure({
        suitColor: isUserAvatar ? playerCharacter.suitColor : fi === 1 ? team.darkBg : '#101622',
        tieColor: isUserAvatar ? playerCharacter.accentColor : team.primaryColor,
        shirtColor: isUserAvatar ? playerCharacter.shirtColor : '#e2e8f0',
        skinColor: isUserAvatar ? playerCharacter.skinTone : '#b9835b',
        hairColor: isUserAvatar ? playerCharacter.hairColor : '#1c1917',
        seated: true,
        scale: 0.98,
      });
      fig.root.position.set(fx, 0.02, -0.82);
      tg.add(fig.root);
      figures.push(fig);
    });

    // Server stop point right beside/behind each team's table
    const visitLocal = new THREE.Vector3(0, yBase, -1.78);
    visitLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle + Math.PI);
    const visitPoint = visitLocal.add(tg.position);
    orderedVisitPoints.push(visitPoint);

    scene.add(tg);
    tableRigs.set(team.id, {
      team,
      group: tg,
      paddleGroup,
      buttonMat,
      plaqueCanvas: pCanvas,
      plaqueCtx: pCtx,
      plaqueTex: pTex,
      figures,
      paddleRaise: 0,
      celebrateTimer: 0,
      lastPurseText: '₹120.0 Cr',
      visitPoint,
    });
  });

  // Order server patrol cleanly across front row (0→4) then back row (9→5) for smooth loop
  const serverRoute = [
    orderedVisitPoints[0],
    orderedVisitPoints[1],
    orderedVisitPoints[2],
    orderedVisitPoints[3],
    orderedVisitPoints[4],
    orderedVisitPoints[9],
    orderedVisitPoints[8],
    orderedVisitPoints[7],
    orderedVisitPoints[6],
    orderedVisitPoints[5],
  ];

  // ── WALKING TEA & FOOD SERVER PATROLLING ALL 10 TABLES ──────
  const server = createTeaFoodServer(brassMat);
  server.root.position.copy(serverRoute[0]);
  scene.add(server.root);
  let serverStopIdx = 0;
  let serverPauseTimer = 1.6;
  const serverDir = new THREE.Vector3();

  // Confetti Burst System for SOLD moments
  const CONFETTI_COUNT = 160;
  const confettiGeo = new THREE.BufferGeometry();
  const cPos = new Float32Array(CONFETTI_COUNT * 3);
  const cCol = new Float32Array(CONFETTI_COUNT * 3);
  const cVel = new Float32Array(CONFETTI_COUNT * 3);
  for (let i = 0; i < CONFETTI_COUNT; i++) cPos[i * 3 + 1] = -50;
  confettiGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  confettiGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
  const confettiPoints = new THREE.Points(
    confettiGeo,
    new THREE.PointsMaterial({ size: 0.28, vertexColors: true, transparent: true, opacity: 0.95 }),
  );
  confettiPoints.frustumCulled = false;
  scene.add(confettiPoints);
  let confettiTimer = 0;

  farDetailGroup.visible = currentProfile.farDetailVisible;
  if (!isSoftwareGl) renderer.compile(scene, camera);

  let currentPreset: CameraPreset = 'hall';
  let userYawOffset = 0;
  let userPitchOffset = 0;
  let isDragging = false;
  let lastPtrX = 0;
  let lastPtrY = 0;

  const myTableRig = tableRigs.get(playerTeamId);
  const myWorldPos = new THREE.Vector3();
  if (myTableRig) myTableRig.group.getWorldPosition(myWorldPos);

  const targetCamPos = new THREE.Vector3();
  const targetLookAt = new THREE.Vector3();
  const smoothLookAt = new THREE.Vector3(0, 3.4, -10.5);

  const onPointerDown = (e: PointerEvent) => {
    isDragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    userYawOffset = THREE.MathUtils.clamp(userYawOffset - dx * 0.004, -0.55, 0.55);
    userPitchOffset = THREE.MathUtils.clamp(userPitchOffset + dy * 0.003, -0.25, 0.25);
  };
  const onPointerUp = () => {
    isDragging = false;
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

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

  let gavelAnim = 0;
  let activeLeadTeam: TeamId | null = null;
  let sledgeHighlightTimer = 0;
  let disposed = false;
  let frameId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  const tick = () => {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    warmBeamMat.uniforms.uTime.value = elapsed;
    coolBeamMat.uniforms.uTime.value = elapsed;
    stageMotes.material.uniforms.uTime.value = elapsed;

    // Sheru Bhai host animations
    if (gavelAnim > 0) {
      gavelAnim = Math.max(0, gavelAnim - dt * 2.2);
      sheruBhai.rightArm.rotation.x = -0.7 - Math.sin(gavelAnim * Math.PI * 1.4) * 0.9;
    } else {
      sheruBhai.rightArm.rotation.x = -0.7 + Math.sin(elapsed * 1.6) * 0.08;
    }
    sheruBhai.leftArm.rotation.x = -0.22 + Math.sin(elapsed * 1.1) * 0.06;
    sheruBhai.headGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.24;
    sheruBhai.headGroup.rotation.x = Math.sin(elapsed * 2.4) * 0.03;

    // Walking Tea & Food Server patrolling all 10 tables
    if (serverPauseTimer > 0) {
      serverPauseTimer -= dt;
      server.leftLeg.rotation.x = THREE.MathUtils.damp(server.leftLeg.rotation.x, 0, 8, dt);
      server.rightLeg.rotation.x = THREE.MathUtils.damp(server.rightLeg.rotation.x, 0, 8, dt);
      // Polite serving bow/lean offering tea & samosas
      server.trayPivot.position.y = 1.02 + Math.sin(elapsed * 3.0) * 0.015;
    } else {
      const target = serverRoute[(serverStopIdx + 1) % serverRoute.length];
      serverDir.subVectors(target, server.root.position);
      const dist = serverDir.length();
      if (dist < 0.25) {
        serverStopIdx = (serverStopIdx + 1) % serverRoute.length;
        serverPauseTimer = 2.0; // Pause at each table to serve tea & snacks
      } else {
        serverDir.normalize();
        const walkSpeed = 2.7;
        server.root.position.addScaledVector(serverDir, Math.min(dist, walkSpeed * dt));
        server.root.rotation.y = Math.atan2(serverDir.x, serverDir.z);
        const stride = Math.sin(elapsed * 8.5) * 0.42;
        server.leftLeg.rotation.x = stride;
        server.rightLeg.rotation.x = -stride;
      }
    }

    if (sledgeHighlightTimer > 0) {
      sledgeHighlightTimer = Math.max(0, sledgeHighlightTimer - dt);
      if (sledgeHighlightTimer === 0 && !activeLeadTeam) {
        tableSpot.intensity = 0;
      }
    }

    tableRigs.forEach((rig) => {
      const targetRaise = activeLeadTeam === rig.team.id ? 1 : 0;
      rig.paddleRaise = THREE.MathUtils.damp(rig.paddleRaise, targetRaise, 10, dt);
      rig.paddleGroup.rotation.x = THREE.MathUtils.lerp(Math.PI * 0.48, 0.0, rig.paddleRaise);
      rig.buttonMat.emissiveIntensity = activeLeadTeam === rig.team.id ? 3.2 : 0.4;

      if (rig.celebrateTimer > 0) {
        rig.celebrateTimer = Math.max(0, rig.celebrateTimer - dt);
        const cheer = Math.abs(Math.sin(elapsed * 11)) * 0.28;
        rig.figures.forEach((f, i) => {
          f.rightArm.rotation.x = -2.3 + cheer * (i % 2 === 0 ? 1 : -1);
          f.leftArm.rotation.x = -2.1 - cheer;
        });
      } else {
        rig.figures.forEach((f, i) => {
          f.rightArm.rotation.x = THREE.MathUtils.damp(f.rightArm.rotation.x, 0, 6, dt);
          f.leftArm.rotation.x = THREE.MathUtils.damp(f.leftArm.rotation.x, 0, 6, dt);
          f.head.rotation.y = Math.sin(elapsed * 0.7 + i + rig.team.tableIndex) * 0.14;
        });
      }
    });

    if (confettiTimer > 0) {
      confettiTimer = Math.max(0, confettiTimer - dt);
      const posArr = confettiGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const idx3 = i * 3;
        cVel[idx3 + 1] -= 5.8 * dt;
        posArr[idx3] += cVel[idx3] * dt;
        posArr[idx3 + 1] += cVel[idx3 + 1] * dt;
        posArr[idx3 + 2] += cVel[idx3 + 2] * dt;
      }
      confettiGeo.attributes.position.needsUpdate = true;
    }

    const breathX = isDragging ? 0 : Math.sin(elapsed * 0.28) * 0.55;
    const breathY = isDragging ? 0 : Math.cos(elapsed * 0.36) * 0.22;
    if (currentPreset === 'hall') {
      targetCamPos.set(
        Math.sin(userYawOffset) * 16 + breathX,
        8.6 + userPitchOffset * 5 + breathY,
        13.5 + Math.cos(userYawOffset) * 2.5,
      );
      targetLookAt.set(0, 3.6, -11.2);
    } else if (currentPreset === 'stage') {
      targetCamPos.set(
        Math.sin(userYawOffset) * 6.5 + breathX * 0.5,
        3.8 + userPitchOffset * 2.5 + breathY * 0.5,
        -5.0,
      );
      targetLookAt.set(0, 3.1, -12.5);
    } else if (currentPreset === 'myTable') {
      targetCamPos.set(myWorldPos.x * 0.72 + Math.sin(userYawOffset) * 5, 3.6 + userPitchOffset * 2, myWorldPos.z + 5.8);
      targetLookAt.set(myWorldPos.x, 1.3, myWorldPos.z - 0.5);
    } else {
      targetCamPos.set(Math.sin(userYawOffset) * 18, 16.5, 4.5 + Math.cos(userYawOffset) * 4);
      targetLookAt.set(0, 1.5, -9.5);
    }

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPos.x, 4.2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPos.y, 4.2, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPos.z, 4.2, dt);
    smoothLookAt.x = THREE.MathUtils.damp(smoothLookAt.x, targetLookAt.x, 4.2, dt);
    smoothLookAt.y = THREE.MathUtils.damp(smoothLookAt.y, targetLookAt.y, 4.2, dt);
    smoothLookAt.z = THREE.MathUtils.damp(smoothLookAt.z, targetLookAt.z, 4.2, dt);
    camera.lookAt(smoothLookAt);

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

  let lastMainKey = '';
  let lastPurseKey = '';
  let lastRecentKey = '';
  let lastLeadTeamId: TeamId | null | undefined = undefined;

  const updateTimerBar = (ratio: number, stage: SceneBroadcastPayload['stage']) => {
    const r = Math.max(0.001, Math.min(1, ratio));
    timerBar.scale.x = r;
    timerBar.position.x = -((1 - r) * timerBarWidth) * 0.5;
    if (stage === 'goingTwice') timerBarMat.color.set('#ef4444');
    else if (stage === 'goingOnce') timerBarMat.color.set('#f59e0b');
    else if (stage === 'sold') timerBarMat.color.set('#22c55e');
    else if (stage === 'unsold') timerBarMat.color.set('#64748b');
    else timerBarMat.color.set('#f8fafc');
  };

  return {
    updateBroadcast: (payload: SceneBroadcastPayload) => {
      activeLeadTeam = payload.activeBidTeamId;
      updateTimerBar(payload.timerRatio, payload.stage);

      const mainKey = `${payload.playerName}|${payload.currentBidText}|${payload.leadingTeamAbbr}|${payload.stage}|${payload.setNumber}`;
      if (mainKey !== lastMainKey) {
        lastMainKey = mainKey;
        drawMainScreen(mainCtx, payload);
        mainTex.needsUpdate = true;
      }

      const purseKey = payload.purses.map((p) => `${p.purseText}:${p.squadCount}`).join('|');
      if (purseKey !== lastPurseKey) {
        lastPurseKey = purseKey;
        drawPurseBoard(purseCtx, payload);
        purseTex.needsUpdate = true;
      }

      const recentKey = payload.recentSold.map((r) => `${r.name}:${r.teamAbbr}:${r.priceText}`).join('|');
      if (recentKey !== lastRecentKey) {
        lastRecentKey = recentKey;
        drawRecentBoard(recentCtx, payload);
        recentTex.needsUpdate = true;
      }

      payload.purses.forEach((p) => {
        const rig = tableRigs.get(p.teamId);
        if (rig && rig.lastPurseText !== p.purseText) {
          rig.lastPurseText = p.purseText;
          drawTablePlaque(rig.plaqueCtx, rig.team, p.purseText);
          rig.plaqueTex.needsUpdate = true;
        }
      });

      if (payload.activeBidTeamId !== lastLeadTeamId) {
        lastLeadTeamId = payload.activeBidTeamId;
        if (payload.activeBidTeamId) {
          const rig = tableRigs.get(payload.activeBidTeamId);
          if (rig) {
            rig.group.getWorldPosition(tableSpot.target.position);
            tableSpot.color.set(rig.team.accentColor);
            tableSpot.intensity = 22;
            stageBounce.color.set(rig.team.accentColor);
            stageBounce.intensity = 10;
          }
        } else {
          tableSpot.intensity = 0;
          stageBounce.color.set('#fbbf24');
          stageBounce.intensity = 5.5;
        }
      }
    },
    setTimer: (ratio: number, stage: SceneBroadcastPayload['stage']) => {
      updateTimerBar(ratio, stage);
    },
    setCameraPreset: (preset: CameraPreset) => {
      currentPreset = preset;
      userYawOffset = 0;
      userPitchOffset = 0;
    },
    setQuality: (preset: QualityPreset) => {
      currentProfile = resolveQualityProfile(preset, isSoftwareGl);
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, currentProfile.dprCap));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = currentProfile.shadowsEnabled;
      stageKey.castShadow = currentProfile.shadowsEnabled;
      if (softboxCenter) {
        softboxCenter.visible = currentProfile.tier === 'high' || currentProfile.tier === 'ultra';
      }
      scene.environmentIntensity = currentProfile.envIntensity;
      farDetailGroup.visible = currentProfile.farDetailVisible;
      beamGroup.visible = currentProfile.volumetricEnabled;
      stageMotes.points.visible = currentProfile.particlesEnabled;
      postPipeline.setSize(w, h);
      postPipeline.applyQuality(currentProfile);
      rebuildFloorReflector(currentProfile);
    },
    triggerGavel: (sold: boolean) => {
      gavelAnim = 1.0;
      if (sold && activeLeadTeam) {
        const rig = tableRigs.get(activeLeadTeam);
        if (rig) {
          rig.celebrateTimer = 2.6;
          const posArr = confettiGeo.attributes.position.array as Float32Array;
          const colArr = confettiGeo.attributes.color.array as Float32Array;
          const wp = new THREE.Vector3();
          rig.group.getWorldPosition(wp);
          const c1 = new THREE.Color(rig.team.primaryColor);
          const c2 = new THREE.Color(rig.team.secondaryColor);
          const c3 = new THREE.Color('#facc15');
          for (let i = 0; i < CONFETTI_COUNT; i++) {
            const idx3 = i * 3;
            posArr[idx3] = (i % 2 === 0 ? wp.x : 0) + (Math.random() - 0.5) * 4;
            posArr[idx3 + 1] = 2.5 + Math.random() * 4;
            posArr[idx3 + 2] = (i % 2 === 0 ? wp.z : -10) + (Math.random() - 0.5) * 4;
            cVel[idx3] = (Math.random() - 0.5) * 6;
            cVel[idx3 + 1] = 3.5 + Math.random() * 5.5;
            cVel[idx3 + 2] = (Math.random() - 0.5) * 6;
            const pick = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
            colArr[idx3] = pick.r;
            colArr[idx3 + 1] = pick.g;
            colArr[idx3 + 2] = pick.b;
          }
          confettiGeo.attributes.position.needsUpdate = true;
          confettiGeo.attributes.color.needsUpdate = true;
          confettiTimer = 3.2;
        }
      }
    },
    triggerBidFlash: (teamId: TeamId) => {
      const rig = tableRigs.get(teamId);
      if (rig) {
        rig.paddleRaise = 1.0;
        rig.buttonMat.emissiveIntensity = 4.2;
      }
    },
    triggerSledge: (fromTeamId: TeamId, toTeamId: TeamId) => {
      const toRig = tableRigs.get(toTeamId);
      const fromRig = tableRigs.get(fromTeamId);
      if (toRig) {
        toRig.group.getWorldPosition(tableSpot.target.position);
        tableSpot.color.set('#f59e0b');
        tableSpot.intensity = 28;
        sledgeHighlightTimer = 2.0;
      }
      if (fromRig) {
        fromRig.celebrateTimer = 1.0;
      }
    },
    dispose: () => {
      disposed = true;
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (floorReflector) {
        floorReflector.geometry.dispose();
        floorReflector.dispose();
      }
      postPipeline.dispose();
      warmBeamMat.dispose();
      coolBeamMat.dispose();
      stageMotes.dispose();
      aoShadowTex.dispose();
      tableAoMat.dispose();
      marblePBR.dispose();
      woodPBR.dispose();
      carpetPBR.dispose();
      brassPBR.dispose();
      marbleSplat.dispose();
      hdriEnv.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
