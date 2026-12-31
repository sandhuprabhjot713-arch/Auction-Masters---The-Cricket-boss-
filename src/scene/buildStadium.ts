import * as THREE from 'three';
import type { QualityPreset } from '../game/quality';
import { resolveQualityProfile } from '../game/quality';
import type { MatchEventKind, Team } from '../game/types';
import {
  createConcreteBowlPBR,
  createContactShadowTexture,
  createPitchClayPBR,
  createProceduralHDRI,
  createTurfPBR,
  type TimeOfDay,
} from './pbrTextures';
import {
  createAtmosphericParticles,
  createAtmosphericSkyDome,
  createPostProcessingPipeline,
  createRainSystem,
  createVolumetricBeamMaterial,
  SKY_PALETTES,
} from './shaders';
import {
  configureColorTexture,
  createRenderer,
  createSuitFigure,
  detectSoftwareGl,
  scheduleAfterDraw,
} from './softwareGl';

export type StadiumWeather = 'clear' | 'rain' | 'fog';

export interface StadiumController {
  triggerEvent: (kind: MatchEventKind, label?: string) => void;
  setQuality: (preset: QualityPreset) => void;
  setTimeOfDay: (mode: TimeOfDay) => void;
  setWeather: (weather: StadiumWeather) => void;
  dispose: () => void;
}

function createRibbonCanvas(renderer: THREE.WebGLRenderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const tex = configureColorTexture(canvas, renderer);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);

  const draw = (text: string, bg: string, fg: string) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 96);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 1016, 88);
    ctx.fillStyle = fg;
    ctx.font = '700 48px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, 256, 65);
    ctx.fillText(text, 768, 65);
    tex.needsUpdate = true;
  };
  return { tex, draw };
}

export function mountStadiumScene(
  container: HTMLElement,
  homeTeam: Team,
  awayTeam: Team,
  initialPreset: QualityPreset,
): StadiumController {
  const isSoftwareGl = detectSoftwareGl();
  let profile = resolveQualityProfile(initialPreset, isSoftwareGl);
  let currentTimeOfDay: TimeOfDay = 'night';
  let currentWeather: StadiumWeather = 'clear';

  const renderer = createRenderer(container, isSoftwareGl);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.dprCap));
  renderer.shadowMap.enabled = profile.shadowsEnabled;

  const scene = new THREE.Scene();
  const initialPal = SKY_PALETTES[currentTimeOfDay];
  const fog = new THREE.FogExp2(initialPal.fogColor, initialPal.fogDensity);
  scene.background = new THREE.Color(initialPal.fogColor);
  scene.fog = fog;

  let envTex = createProceduralHDRI(renderer, currentTimeOfDay);
  scene.environment = envTex;
  scene.environmentIntensity = profile.envIntensity;

  const sky = createAtmosphericSkyDome(280, currentTimeOfDay);
  scene.add(sky.mesh);

  const camera = new THREE.PerspectiveCamera(
    46,
    (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight),
    0.1,
    380,
  );
  camera.position.set(0, 22, 50);
  camera.lookAt(0, 1.5, 0);

  const postPipeline = createPostProcessingPipeline(renderer, scene, camera, profile);

  // PBR Material Library
  const turfPBR = createTurfPBR(renderer, 5, 5);
  const pitchPBR = createPitchClayPBR(renderer);
  const concretePBR = createConcreteBowlPBR(renderer, 16, 1);
  const contactShadowTex = createContactShadowTexture();

  // Dynamic 3-Point Floodlight + Sky Illumination
  const hemi = new THREE.HemisphereLight(
    initialPal.hemiSky,
    initialPal.hemiGround,
    initialPal.hemiIntensity + 0.28,
  );
  scene.add(hemi);

  const floodKey = new THREE.DirectionalLight(initialPal.keyColor, initialPal.keyIntensity + 0.55);
  floodKey.position.set(28, 44, 24);
  floodKey.castShadow = profile.shadowsEnabled;
  floodKey.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
  floodKey.shadow.radius = 3.5;
  floodKey.shadow.camera.left = -46;
  floodKey.shadow.camera.right = 46;
  floodKey.shadow.camera.top = 46;
  floodKey.shadow.camera.bottom = -46;
  floodKey.shadow.bias = -0.0005;
  floodKey.shadow.normalBias = 0.03;
  scene.add(floodKey);

  const rimLight = new THREE.DirectionalLight(initialPal.rimColor, initialPal.rimIntensity + 0.22);
  rimLight.position.set(-34, 30, -28);
  scene.add(rimLight);

  // Subtle center-pitch flood bounce pool
  const pitchFill = new THREE.PointLight('#fff3cf', 14, 52, 1.45);
  pitchFill.position.set(0, 12, 0);
  scene.add(pitchFill);

  // Lush PBR Outfield Grass (dew sheen lowers roughness during rain!)
  const outfieldGeo = new THREE.CircleGeometry(42.5, 72);
  outfieldGeo.setAttribute('uv2', outfieldGeo.attributes.uv);
  const outfieldMat = new THREE.MeshPhysicalMaterial({
    map: turfPBR.map,
    normalMap: turfPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: turfPBR.roughnessMap,
    aoMap: turfPBR.aoMap,
    aoMapIntensity: 0.72,
    roughness: 0.88,
    metalness: 0.04,
    sheen: 0.35,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#4ca85d'),
  });
  const outfield = new THREE.Mesh(outfieldGeo, outfieldMat);
  outfield.rotation.x = -Math.PI / 2;
  outfield.receiveShadow = true;
  scene.add(outfield);

  // Outer parkland ground extending seamlessly into horizon fog
  const outerGround = new THREE.Mesh(
    new THREE.CircleGeometry(210, 64),
    new THREE.MeshStandardMaterial({ color: '#0a1418', roughness: 0.96 }),
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.18;
  scene.add(outerGround);

  // Continuous Boundary Advertising Cushions & Rope
  const cushionMat = new THREE.MeshPhysicalMaterial({
    color: homeTeam.primaryColor,
    roughness: 0.42,
    metalness: 0.1,
    clearcoat: 0.45,
  });
  const cushionAltMat = new THREE.MeshPhysicalMaterial({
    color: awayTeam.primaryColor,
    roughness: 0.42,
    metalness: 0.1,
    clearcoat: 0.45,
  });
  const boundaryRope = new THREE.Mesh(
    new THREE.TorusGeometry(36.2, 0.18, 8, 72),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.62 }),
  );
  boundaryRope.rotation.x = Math.PI / 2;
  boundaryRope.position.y = 0.18;
  scene.add(boundaryRope);

  const cushionGeo = new THREE.BoxGeometry(2.6, 0.65, 0.45);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const m = new THREE.Mesh(cushionGeo, i % 2 === 0 ? cushionMat : cushionAltMat);
    m.position.set(Math.sin(a) * 37.8, 0.325, Math.cos(a) * 37.8);
    m.lookAt(0, 0.325, 0);
    m.castShadow = profile.shadowsEnabled;
    m.receiveShadow = true;
    scene.add(m);
  }

  const innerCircle = new THREE.Mesh(
    new THREE.RingGeometry(16.8, 17.08, 64),
    new THREE.MeshBasicMaterial({ color: '#f1f5f9', transparent: true, opacity: 0.55 }),
  );
  innerCircle.rotation.x = -Math.PI / 2;
  innerCircle.position.y = 0.03;
  scene.add(innerCircle);

  // Rolled Dry Clay Cricket Pitch (Full PBR normal/roughness/AO + wear marks)
  const pitchGeo = new THREE.PlaneGeometry(3.6, 20.5);
  pitchGeo.setAttribute('uv2', pitchGeo.attributes.uv);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchPBR.map,
    normalMap: pitchPBR.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: pitchPBR.roughnessMap,
    aoMap: pitchPBR.aoMap,
    aoMapIntensity: 0.85,
    roughness: 0.96,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.04;
  pitch.receiveShadow = true;
  scene.add(pitch);

  // Crisp Painted Crease Lines
  const creaseMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  [-8.6, 8.6].forEach((cz) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.14), creaseMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.055, cz);
    const popL = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 1.8), creaseMat);
    popL.rotation.x = -Math.PI / 2;
    popL.position.set(-1.32, 0.055, cz + (cz > 0 ? 0.8 : -0.8));
    const popR = popL.clone();
    popR.position.x = 1.32;
    scene.add(line, popL, popR);
  });

  // Sightscreens at both ends
  const sightMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.52 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.82, roughness: 0.34 });
  [-38.6, 38.6].forEach((sz) => {
    const g = new THREE.Group();
    g.position.set(0, 0, sz);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.4, 0.3), sightMat);
    panel.position.y = 2.4;
    const base = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.35, 0.6), frameMat);
    base.position.y = 0.18;
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.8, 0.5), frameMat);
    strutL.position.set(-5.3, 2.4, 0);
    const strutR = strutL.clone();
    strutR.position.x = 5.3;
    g.add(panel, base, strutL, strutR);
    scene.add(g);
  });

  // Stumps & animated glowing LED bails
  const woodMat = new THREE.MeshPhysicalMaterial({
    color: '#e5c17d',
    roughness: 0.45,
    clearcoat: 0.25,
  });
  const bailMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const stumpGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.05, 10);
  const bails: THREE.Mesh[] = [];
  [-8.8, 8.8].forEach((sz, endIdx) => {
    [-0.2, 0, 0.2].forEach((sx) => {
      const stump = new THREE.Mesh(stumpGeo, woodMat);
      stump.position.set(sx, 0.54, sz);
      stump.castShadow = profile.shadowsEnabled;
      scene.add(stump);
    });
    const bail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), bailMat);
    bail.position.set(0, 1.09, sz);
    scene.add(bail);
    if (endIdx === 1) bails.push(bail);
  });

  // Contact Shadow helper for grounding cricketers on turf
  const playerShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const addContactShadow = (parent: THREE.Object3D, radius = 0.65) => {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 1.15), playerShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.045;
    parent.add(sh);
  };

  // Cricketers (Batter, Bowler, Keeper, 6 Fielders)
  const batter = createSuitFigure({
    suitColor: homeTeam.primaryColor,
    tieColor: homeTeam.secondaryColor,
    shirtColor: homeTeam.primaryColor,
    scale: 1.08,
  });
  batter.root.position.set(0.35, 0, 7.6);
  batter.root.rotation.y = Math.PI;
  addContactShadow(batter.root, 0.72);
  const bat = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 1.12, 0.06),
    new THREE.MeshPhysicalMaterial({ color: '#e8c480', roughness: 0.44, clearcoat: 0.3 }),
  );
  bat.position.set(0, -0.78, 0.28);
  bat.rotation.x = 0.5;
  batter.rightArm.add(bat);
  scene.add(batter.root);

  const bowler = createSuitFigure({
    suitColor: awayTeam.primaryColor,
    tieColor: awayTeam.secondaryColor,
    shirtColor: awayTeam.primaryColor,
    scale: 1.05,
  });
  bowler.root.position.set(-0.35, 0, -10.5);
  addContactShadow(bowler.root, 0.7);
  scene.add(bowler.root);

  const keeper = createSuitFigure({
    suitColor: awayTeam.primaryColor,
    tieColor: awayTeam.secondaryColor,
    shirtColor: awayTeam.primaryColor,
    scale: 0.96,
  });
  keeper.root.position.set(0, 0, 11.4);
  keeper.root.rotation.y = Math.PI;
  addContactShadow(keeper.root, 0.65);
  scene.add(keeper.root);

  const fielderAngles = [0.45, 1.25, 2.1, -0.48, -1.3, -2.15];
  fielderAngles.forEach((ang, i) => {
    const rad = i % 2 === 0 ? 22 : 29;
    const f = createSuitFigure({
      suitColor: awayTeam.primaryColor,
      tieColor: awayTeam.secondaryColor,
      shirtColor: awayTeam.primaryColor,
      scale: 0.94,
    });
    f.root.position.set(Math.sin(ang) * rad, 0, Math.cos(ang) * rad);
    f.root.lookAt(0, 0, 0);
    addContactShadow(f.root, 0.62);
    scene.add(f.root);
  });

  // Glowing Cricket Ball + Dynamic Comet Trail
  const ballMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    emissive: '#fef08a',
    emissiveIntensity: 1.9,
    roughness: 0.16,
    clearcoat: 1.0,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), ballMat);
  ball.position.set(0, 1.2, -8);
  scene.add(ball);

  const TRAIL_POINTS = 22;
  const trailPositions = new Float32Array(TRAIL_POINTS * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  const trailMat = new THREE.LineBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ballTrail = new THREE.Line(trailGeo, trailMat);
  ballTrail.frustumCulled = false;
  scene.add(ballTrail);

  // Stadium Multi-Tier Stepped Concrete Bowl & Glowing LED Ribbon
  const ribbon = createRibbonCanvas(renderer);
  ribbon.draw(`${homeTeam.shortName}  VS  ${awayTeam.shortName}`, '#0b1426', '#facc15');
  const ledRibbon = new THREE.Mesh(
    new THREE.CylinderGeometry(41.8, 41.8, 2.3, 64, 1, true),
    new THREE.MeshBasicMaterial({ map: ribbon.tex, side: THREE.BackSide }),
  );
  ledRibbon.position.y = 1.6;
  scene.add(ledRibbon);

  // Upper Deck LED Accent Ring
  const upperLedMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: homeTeam.primaryColor,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });
  const upperLedRing = new THREE.Mesh(new THREE.TorusGeometry(48.3, 0.2, 8, 72), upperLedMat);
  upperLedRing.rotation.x = Math.PI / 2;
  upperLedRing.position.y = 7.7;
  scene.add(upperLedRing);

  const bowlMat = new THREE.MeshStandardMaterial({
    map: concretePBR.map,
    normalMap: concretePBR.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: concretePBR.roughnessMap,
    aoMap: concretePBR.aoMap,
    aoMapIntensity: 0.85,
    roughness: 0.9,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  [
    { rBot: 42.2, rTop: 48.0, y: 4.5, h: 6.5 },
    { rBot: 48.2, rTop: 55.2, y: 11.2, h: 7.5 },
    { rBot: 55.2, rTop: 61.5, y: 17.5, h: 5.5 },
  ].forEach((tier) => {
    const geo = new THREE.CylinderGeometry(tier.rTop, tier.rBot, tier.h, 64, 1, true);
    geo.setAttribute('uv2', geo.attributes.uv);
    const mesh = new THREE.Mesh(geo, bowlMat);
    mesh.position.y = tier.y;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // Roof Canopy Ring + Radial Structural Steel Truss Ribs
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: '#253247',
    metalness: 0.86,
    roughness: 0.28,
    anisotropy: 0.6,
  });
  const roofRing = new THREE.Mesh(
    new THREE.RingGeometry(49.2, 62.8, 64),
    new THREE.MeshPhysicalMaterial({
      color: '#121b2c',
      roughness: 0.42,
      metalness: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  roofRing.rotation.x = Math.PI / 2;
  roofRing.position.y = 20.4;
  scene.add(roofRing);

  const roofRim = new THREE.Mesh(
    new THREE.TorusGeometry(49.2, 0.28, 10, 72),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#dbeafe',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  roofRim.rotation.x = Math.PI / 2;
  roofRim.position.y = 20.32;
  scene.add(roofRim);

  const ribInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.65, 13.8), steelMat, 24);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.sin(a) * 56, 20.05, Math.cos(a) * 56);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ribInst.setMatrixAt(i, dummy.matrix);
  }
  ribInst.computeBoundingSphere();
  scene.add(ribInst);

  // 4 Multi-Part Lattice Steel Floodlight Towers + Instanced LED Pod Grids + Volumetric Cones
  const beamMat = createVolumetricBeamMaterial('#fff5d6', 0.085);
  const lightPodMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fff7d6',
    emissiveIntensity: 3.6,
    roughness: 0.12,
  });
  const beamGroup = new THREE.Group();
  const podGeo = new THREE.BoxGeometry(0.95, 0.68, 0.35);

  [
    [-42, -40],
    [42, -40],
    [-44, 34],
    [44, 34],
  ].forEach(([px, pz]) => {
    const towerGroup = new THREE.Group();
    towerGroup.position.set(px, 0, pz);

    // Tapered twin-leg steel pylon + cross braces
    [-0.85, 0.85].forEach((ox) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.82, 34.5, 10), steelMat);
      leg.position.set(ox, 17.25, 0);
      leg.rotation.z = ox > 0 ? 0.032 : -0.032;
      towerGroup.add(leg);
    });
    for (let h = 6; h <= 30; h += 6) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(2.2 - h * 0.02, 0.28, 0.28), steelMat);
      brace.position.set(0, h, 0);
      towerGroup.add(brace);
    }

    // Floodlight head frame holding 18 individual glowing LED pods
    const head = new THREE.Group();
    head.position.set(0, 34.8, 0);
    head.lookAt(0, 0, 0);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.4, 0.55), steelMat);
    backing.position.z = -0.35;
    head.add(backing);

    const pods = new THREE.InstancedMesh(podGeo, lightPodMat, 18);
    let idx = 0;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        dummy.position.set((col - 2.5) * 1.32, (row - 1) * 1.25, 0.02);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pods.setMatrixAt(idx++, dummy.matrix);
      }
    }
    pods.computeBoundingSphere();
    head.add(pods);
    towerGroup.add(head);
    scene.add(towerGroup);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(16, 44, 20, 1, true), beamMat);
    cone.position.set(px * 0.62, 18, pz * 0.62);
    cone.lookAt(0, 0, 0);
    cone.rotateX(Math.PI / 2);
    beamGroup.add(cone);
  });
  beamGroup.visible = profile.volumetricEnabled;
  scene.add(beamGroup);

  // Exterior Surrounding Skyline & Parkland Trees (natural horizon depth)
  const skylineGeo = new THREE.BoxGeometry(1, 1, 1);
  const skylineMat = new THREE.MeshStandardMaterial({ color: '#0c1324', roughness: 0.72, metalness: 0.35 });
  const skylineInst = new THREE.InstancedMesh(skylineGeo, skylineMat, 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const dist = 102 + (i % 5) * 14;
    const w = 10 + (i % 4) * 4;
    const h = 24 + ((i * 17) % 48);
    const d = 10 + (i % 3) * 4;
    dummy.position.set(Math.sin(a) * dist, h * 0.5 - 0.5, Math.cos(a) * dist);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    skylineInst.setMatrixAt(i, dummy.matrix);
  }
  skylineInst.computeBoundingSphere();
  scene.add(skylineInst);

  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#3b2b1f', roughness: 0.9 });
  const treeCanopyMat = new THREE.MeshStandardMaterial({ color: '#1b3d26', roughness: 0.86 });
  const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.65, 5.2, 6), treeTrunkMat, 28);
  const canopyInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(3.8, 1), treeCanopyMat, 28);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + 0.08;
    const dist = 76 + (i % 3) * 6;
    const sc = 0.85 + (i % 4) * 0.14;
    dummy.position.set(Math.sin(a) * dist, 2.5, Math.cos(a) * dist);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(Math.sin(a) * dist, 6.2 * sc, Math.cos(a) * dist);
    dummy.scale.set(sc * 1.15, sc * 0.92, sc * 1.15);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(i, dummy.matrix);
  }
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  scene.add(trunkInst, canopyInst);

  // Stadium Atmospheric Dust Motes / Floodlight Haze & Camera Flashbulbs
  const stadiumMotes = createAtmosphericParticles({
    count: 140,
    spreadX: 78,
    spreadY: 24,
    spreadZ: 78,
    center: [0, 3, 0],
    color: '#fff3cc',
    size: 0.42,
  });
  stadiumMotes.points.visible = profile.particlesEnabled;
  scene.add(stadiumMotes.points);

  // Dynamic Rain Weather System
  const rainSystem = createRainSystem(520);
  rainSystem.setVisible(false);
  scene.add(rainSystem.lines);

  // ── 720 GPU-INSTANCED CHEERING AUDIENCE FANS ────────────────
  const FAN_COUNT = 720;
  const fanGeo = new THREE.CapsuleGeometry(0.32, 0.72, 4, 6);
  const fanMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.74 });
  const crowdInst = new THREE.InstancedMesh(fanGeo, fanMat, FAN_COUNT);
  const fanBasePos: Array<{ x: number; y: number; z: number; ang: number; phase: number }> = [];
  const palette = [
    new THREE.Color(homeTeam.primaryColor),
    new THREE.Color(awayTeam.primaryColor),
    new THREE.Color(homeTeam.secondaryColor),
    new THREE.Color('#f8fafc'),
    new THREE.Color('#f59e0b'),
  ];

  for (let i = 0; i < FAN_COUNT; i++) {
    const tier = i % 3;
    const ang = (i / FAN_COUNT) * Math.PI * 2 + tier * 0.17;
    const r = tier === 0 ? 44.6 + (i % 4) * 0.6 : tier === 1 ? 50.8 + (i % 4) * 0.7 : 56.8 + (i % 4) * 0.65;
    const y = tier === 0 ? 3.8 + (i % 4) * 0.95 : tier === 1 ? 10.2 + (i % 4) * 1.1 : 16.5 + (i % 4) * 0.85;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const phase = Math.random() * Math.PI * 2;
    fanBasePos.push({ x, y, z, ang, phase });
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, ang + Math.PI, 0);
    dummy.scale.set(0.92 + (i % 3) * 0.08, 0.9 + (i % 2) * 0.15, 0.92);
    dummy.updateMatrix();
    crowdInst.setMatrixAt(i, dummy.matrix);
    crowdInst.setColorAt(i, palette[i % palette.length]);
  }
  crowdInst.frustumCulled = false;
  if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
  scene.add(crowdInst);

  // Fireworks / Celebration Burst Particles for 4, 6, Wicket
  const FW_COUNT = 260;
  const fwGeo = new THREE.BufferGeometry();
  const fwPos = new Float32Array(FW_COUNT * 3);
  const fwCol = new Float32Array(FW_COUNT * 3);
  const fwVel = new Float32Array(FW_COUNT * 3);
  for (let i = 0; i < FW_COUNT; i++) fwPos[i * 3 + 1] = -80;
  fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3));
  fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3));
  const fwPoints = new THREE.Points(
    fwGeo,
    new THREE.PointsMaterial({
      size: 0.95,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  fwPoints.frustumCulled = false;
  scene.add(fwPoints);

  let crowdExcitement = 0.25;
  let fwTimer = 0;
  let bailTimer = 0;
  let ballAnim = 0;
  let activeKind: MatchEventKind = 'dot';
  let disposed = false;
  let frameId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  const camTargetPos = new THREE.Vector3();
  const camLookTarget = new THREE.Vector3(0, 2.0, -2);
  const smoothLook = new THREE.Vector3(0, 2.0, -2);
  const ballStart = new THREE.Vector3(0, 1.8, -9.2);
  const ballMid = new THREE.Vector3(0, 1.0, 7.6);
  const ballEnd = new THREE.Vector3(0, 1.2, 34);

  const applyEnvironmentAndWeather = () => {
    const pal = SKY_PALETTES[currentTimeOfDay];
    sky.setMode(currentTimeOfDay);
    const prevEnv = envTex;
    envTex = createProceduralHDRI(renderer, currentTimeOfDay);
    scene.environment = envTex;
    prevEnv.dispose();

    const isFog = currentWeather === 'fog';
    const isRain = currentWeather === 'rain';
    const densityBoost = isFog ? 2.4 : isRain ? 1.55 : 1.0;

    fog.color.set(pal.fogColor);
    fog.density = pal.fogDensity * densityBoost;
    (scene.background as THREE.Color).set(pal.fogColor);

    hemi.color.set(pal.hemiSky);
    hemi.groundColor.set(pal.hemiGround);
    hemi.intensity = (pal.hemiIntensity + 0.28) * (isRain ? 0.86 : 1.0);
    floodKey.color.set(pal.keyColor);
    floodKey.intensity = (pal.keyIntensity + 0.55) * (isRain ? 0.85 : 1.0);
    rimLight.color.set(pal.rimColor);
    rimLight.intensity = pal.rimIntensity + 0.22;

    const lightsBright = currentTimeOfDay === 'night' || currentTimeOfDay === 'dusk' || isRain;
    lightPodMat.emissiveIntensity = lightsBright ? 3.8 : 1.6;
    beamMat.uniforms.uOpacity.value = lightsBright ? (isFog ? 0.14 : isRain ? 0.12 : 0.09) : 0.025;
    outfieldMat.roughness = isRain ? 0.42 : 0.88;
    outfieldMat.clearcoat = isRain ? 0.38 : 0.0;
    pitchMat.roughness = isRain ? 0.52 : 0.96;
    rainSystem.setVisible(isRain);
  };

  const launchFireworks = (colorHex: string) => {
    const pos = fwGeo.attributes.position.array as Float32Array;
    const col = fwGeo.attributes.color.array as Float32Array;
    const c1 = new THREE.Color(colorHex);
    const c2 = new THREE.Color('#fef08a');
    for (let i = 0; i < FW_COUNT; i++) {
      const i3 = i * 3;
      const side = i % 2 === 0 ? -24 : 24;
      pos[i3] = side + (Math.random() - 0.5) * 8;
      pos[i3 + 1] = 16 + Math.random() * 8;
      pos[i3 + 2] = -28 + (Math.random() - 0.5) * 10;
      fwVel[i3] = (Math.random() - 0.5) * 15;
      fwVel[i3 + 1] = 5 + Math.random() * 14;
      fwVel[i3 + 2] = (Math.random() - 0.5) * 15;
      const pick = i % 2 === 0 ? c1 : c2;
      col[i3] = pick.r;
      col[i3 + 1] = pick.g;
      col[i3 + 2] = pick.b;
    }
    fwGeo.attributes.position.needsUpdate = true;
    fwGeo.attributes.color.needsUpdate = true;
    fwTimer = 2.4;
  };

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

  const tick = () => {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    sky.material.uniforms.uTime.value = elapsed;
    beamMat.uniforms.uTime.value = elapsed;
    stadiumMotes.material.uniforms.uTime.value = elapsed;
    rainSystem.update(dt);
    ribbon.tex.offset.x += dt * (0.04 + crowdExcitement * 0.14);

    // Crowd cheering jump animation reacting dramatically to 4, 6, Wicket
    crowdExcitement = THREE.MathUtils.damp(crowdExcitement, 0.2, 0.75, dt);
    const jumpAmp = 0.08 + crowdExcitement * 1.1;
    const jumpFreq = 3.0 + crowdExcitement * 9.5;
    for (let i = 0; i < FAN_COUNT; i++) {
      const f = fanBasePos[i];
      const hop = Math.abs(Math.sin(elapsed * jumpFreq + f.phase)) * jumpAmp;
      dummy.position.set(f.x, f.y + hop, f.z);
      dummy.rotation.set(0, f.ang + Math.PI, Math.sin(elapsed * jumpFreq * 0.5 + f.phase) * 0.12 * crowdExcitement);
      dummy.scale.set(0.95, 0.96 + crowdExcitement * 0.18, 0.95);
      dummy.updateMatrix();
      crowdInst.setMatrixAt(i, dummy.matrix);
    }
    crowdInst.instanceMatrix.needsUpdate = true;

    // Animated delivery, shot trajectory & glowing comet trail
    if (ballAnim > 0) {
      ballAnim = Math.max(0, ballAnim - dt * 0.88);
      const p = 1 - ballAnim;
      if (p < 0.38) {
        const bp = p / 0.38;
        ball.position.lerpVectors(ballStart, ballMid, bp);
        ball.position.y = THREE.MathUtils.lerp(1.8, 0.4, bp) + Math.sin(bp * Math.PI) * 1.1;
        bowler.rightArm.rotation.x = -bp * Math.PI * 1.7;
        batter.rightArm.rotation.x = THREE.MathUtils.lerp(0, -1.2, bp);
        trailMat.opacity = 0.22;
      } else {
        const sp = (p - 0.38) / 0.62;
        ball.position.lerpVectors(ballMid, ballEnd, sp);
        if (activeKind === '6') {
          ball.position.y = Math.sin(sp * Math.PI) * 23 + 1.0;
          trailMat.color.set('#facc15');
          trailMat.opacity = 0.9;
        } else if (activeKind === '4') {
          ball.position.y = Math.abs(Math.sin(sp * Math.PI * 2.5)) * 1.2 + 0.25;
          trailMat.color.set('#38bdf8');
          trailMat.opacity = 0.78;
        } else if (activeKind === 'W') {
          ball.position.y = Math.max(0.25, 0.9 - sp * 0.6);
          trailMat.color.set('#ef4444');
          trailMat.opacity = 0.75;
        } else {
          ball.position.y = Math.sin(sp * Math.PI) * 4.5 + 0.35;
          trailMat.opacity = 0.35;
        }
        batter.rightArm.rotation.x = THREE.MathUtils.damp(batter.rightArm.rotation.x, 0.65, 10, dt);
      }

      const arr = trailGeo.attributes.position.array as Float32Array;
      for (let i = TRAIL_POINTS - 1; i > 0; i--) {
        arr[i * 3] = arr[(i - 1) * 3];
        arr[i * 3 + 1] = arr[(i - 1) * 3 + 1];
        arr[i * 3 + 2] = arr[(i - 1) * 3 + 2];
      }
      arr[0] = ball.position.x;
      arr[1] = ball.position.y;
      arr[2] = ball.position.z;
      trailGeo.attributes.position.needsUpdate = true;
    } else {
      trailMat.opacity = THREE.MathUtils.damp(trailMat.opacity, 0, 5, dt);
    }

    // Flying bails on WICKET
    if (bailTimer > 0) {
      bailTimer = Math.max(0, bailTimer - dt);
      const bt = 1 - bailTimer / 1.6;
      bails[0].position.set(bt * 2.2, 1.09 + Math.sin(bt * Math.PI) * 3.4, 8.8 + bt * 5.2);
      bails[0].rotation.set(bt * 12, bt * 9, bt * 6);
    } else {
      bails[0].position.set(0, 1.09, 8.8);
      bails[0].rotation.set(0, 0, 0);
    }

    // Fireworks update
    if (fwTimer > 0) {
      fwTimer = Math.max(0, fwTimer - dt);
      const pos = fwGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < FW_COUNT; i++) {
        const i3 = i * 3;
        fwVel[i3 + 1] -= 9.8 * dt;
        pos[i3] += fwVel[i3] * dt;
        pos[i3 + 1] += fwVel[i3 + 1] * dt;
        pos[i3 + 2] += fwVel[i3 + 2] * dt;
      }
      fwGeo.attributes.position.needsUpdate = true;
    }

    // Cinematic broadcast camera dolly with subtle organic breathing drift
    const orbit = Math.sin(elapsed * 0.14) * 19;
    const zoomIn = crowdExcitement > 0.55 ? 5.5 : 0;
    const driftY = Math.sin(elapsed * 0.42) * 0.6;
    camTargetPos.set(orbit, 20.5 - zoomIn * 0.45 + driftY, 47.5 - zoomIn);
    camLookTarget.set(
      ballAnim > 0.1 ? ball.position.x * 0.12 : 0,
      ballAnim > 0.1 ? 2.0 + ball.position.y * 0.12 : 2.0,
      -2,
    );
    camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, 2.4, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, 2.4, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, 2.4, dt);
    smoothLook.x = THREE.MathUtils.damp(smoothLook.x, camLookTarget.x, 3.2, dt);
    smoothLook.y = THREE.MathUtils.damp(smoothLook.y, camLookTarget.y, 3.2, dt);
    smoothLook.z = THREE.MathUtils.damp(smoothLook.z, camLookTarget.z, 3.2, dt);
    camera.lookAt(smoothLook);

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
    triggerEvent: (kind: MatchEventKind, label?: string) => {
      activeKind = kind;
      ballAnim = 1.0;
      const arr = trailGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < TRAIL_POINTS; i++) {
        arr[i * 3] = ballStart.x;
        arr[i * 3 + 1] = ballStart.y;
        arr[i * 3 + 2] = ballStart.z;
      }
      trailGeo.attributes.position.needsUpdate = true;

      const side = (Math.random() - 0.5) * 44;
      if (kind === '6') {
        ballEnd.set(side, 12, Math.random() > 0.5 ? -44 : 44);
        crowdExcitement = 1.0;
        ribbon.draw(label ?? 'HUGE SIX!', '#7c2d12', '#facc15');
        launchFireworks('#facc15');
      } else if (kind === '4') {
        ballEnd.set(side * 0.8, 0.4, 34);
        crowdExcitement = 0.82;
        ribbon.draw(label ?? 'BOUNDARY FOUR!', '#0c4a6e', '#38bdf8');
        launchFireworks('#38bdf8');
      } else if (kind === 'W') {
        ballEnd.set(0.3, 0.8, 9.2);
        bailTimer = 1.6;
        crowdExcitement = 0.96;
        ribbon.draw(label ?? 'WICKET!', '#7f1d1d', '#fca5a5');
        launchFireworks('#ef4444');
      } else {
        ballEnd.set(side * 0.4, 0.4, 18);
        crowdExcitement = Math.max(crowdExcitement, 0.35);
      }
    },
    setQuality: (preset: QualityPreset) => {
      profile = resolveQualityProfile(preset, isSoftwareGl);
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.dprCap));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = profile.shadowsEnabled;
      floodKey.castShadow = profile.shadowsEnabled;
      scene.environmentIntensity = profile.envIntensity;
      beamGroup.visible = profile.volumetricEnabled;
      stadiumMotes.points.visible = profile.particlesEnabled;
      postPipeline.setSize(w, h);
      postPipeline.applyQuality(profile);
    },
    setTimeOfDay: (mode: TimeOfDay) => {
      if (mode === currentTimeOfDay) return;
      currentTimeOfDay = mode;
      applyEnvironmentAndWeather();
    },
    setWeather: (weather: StadiumWeather) => {
      if (weather === currentWeather) return;
      currentWeather = weather;
      applyEnvironmentAndWeather();
    },
    dispose: () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      postPipeline.dispose();
      sky.dispose();
      turfPBR.dispose();
      pitchPBR.dispose();
      concretePBR.dispose();
      contactShadowTex.dispose();
      stadiumMotes.dispose();
      rainSystem.dispose();
      ribbon.tex.dispose();
      beamMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
