import * as THREE from 'three';
import { GraphicsQuality } from '../types';
import {
  getAlpsSlope,
  getAlpsTerrainHeight,
  getRiverCenterX,
  LANDING_PAD_CENTER,
  WATER_LEVEL,
} from './noise';

export interface AlpsWorldHandle {
  group: THREE.Group;
  windsockPivot: THREE.Group;
  update: (elapsed: number, dt: number) => void;
  rebuildForQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

/**
 * Creates a crisp procedural canvas texture for the alpine landing zone target.
 */
function createLandingTargetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 512);

  // Outer tarmac/alpine gravel pad
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(256, 256, 246, 0, Math.PI * 2);
  ctx.fill();

  // Outer amber ring
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Middle white ring
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 256, 152, 0, Math.PI * 2);
  ctx.stroke();

  // Inner cyan ring
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 256, 82, 0, Math.PI * 2);
  ctx.stroke();

  // Center bullseye
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(256, 256, 28, 0, Math.PI * 2);
  ctx.fill();

  // Cardinal tick marks
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 185, 256 + Math.sin(a) * 185);
    ctx.lineTo(256 + Math.cos(a) * 212, 256 + Math.sin(a) * 212);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an atmospheric sky dome with zenith gradient, horizon haze, and solar glow.
 */
function createSkyDome(): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(5200, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#1d4e89') },
      uMidColor: { value: new THREE.Color('#6baed6') },
      uHorizonColor: { value: new THREE.Color('#d8eaf5') },
      uSunDir: { value: new THREE.Vector3(0.55, 0.42, -0.72).normalize() },
      uSunColor: { value: new THREE.Color('#fff4d6') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldPos;

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, pow(h, 0.45));
        col = mix(col, uTopColor, pow(h, 1.15));

        float sunDot = max(dot(dir, uSunDir), 0.0);
        col += uSunColor * pow(sunDot, 16.0) * 0.28;
        col += vec3(1.0, 0.98, 0.92) * pow(sunDot, 360.0) * 1.4;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

/**
 * Builds the entire playable Alps environment:
 * terrain with vertex-colored elevation/slope biomes, instanced multi-part pine trees,
 * instanced alpine boulders, winding river & lake water, waterfall mist, cloud strata,
 * distant mountain silhouette ring, and the designated valley landing zone.
 */
export function buildAlpsEnvironment(
  initialQuality: GraphicsQuality,
  maxAnisotropy: number
): AlpsWorldHandle {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // 1. Sky Dome
  const skyDome = createSkyDome();
  group.add(skyDome);
  disposables.push(skyDome.geometry, skyDome.material as THREE.Material);

  // 2. Main Procedural Alpine Terrain
  let terrainMesh: THREE.Mesh | null = null;
  let treeGroup: THREE.Group | null = null;
  let rockInstanced: THREE.InstancedMesh | null = null;

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: false,
  });
  disposables.push(terrainMat);

  const buildTerrain = (quality: GraphicsQuality) => {
    if (terrainMesh) {
      group.remove(terrainMesh);
      terrainMesh.geometry.dispose();
    }

    const segments =
      quality === 'low' ? 120 : quality === 'medium' ? 170 : quality === 'high' ? 220 : 260;
    const size = 4400;
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const colSnow = new THREE.Color('#f1f5f9');
    const colGranite = new THREE.Color('#64748b');
    const colDarkRock = new THREE.Color('#475569');
    const colAlpineGrass = new THREE.Color('#4d6b45');
    const colMeadow = new THREE.Color('#5d7d47');
    const colGravel = new THREE.Color('#8c8273');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getAlpsTerrainHeight(x, z);
      pos.setY(i, y);

      const slope = getAlpsSlope(x, z);

      // Biome coloring based on elevation and steepness
      if (y < WATER_LEVEL + 6) {
        tmp.copy(colGravel);
      } else if (slope > 0.56) {
        tmp.copy(colDarkRock).lerp(colGranite, Math.min(1, (slope - 0.56) * 2.5));
      } else if (y > 390 - slope * 130) {
        // Snow line drops slightly on gentler high ridges
        const snowBlend = Math.min(1, Math.max(0, (y - (350 - slope * 110)) / 75));
        tmp.copy(colGranite).lerp(colSnow, snowBlend);
      } else if (y > 220) {
        const rockBlend = Math.min(1, Math.max(0, (y - 210) / 140) + slope * 0.45);
        tmp.copy(colAlpineGrass).lerp(colGranite, Math.min(1, rockBlend));
      } else {
        const meadowBlend = Math.min(1, Math.max(0, 1 - slope * 2.4));
        tmp.copy(colAlpineGrass).lerp(colMeadow, meadowBlend);
      }

      // Subtle variation
      const jitter = (Math.sin(x * 0.05 + z * 0.07) * 0.5 + 0.5) * 0.05 - 0.025;
      colors[i * 3] = Math.min(1, Math.max(0, tmp.r + jitter));
      colors[i * 3 + 1] = Math.min(1, Math.max(0, tmp.g + jitter));
      colors[i * 3 + 2] = Math.min(1, Math.max(0, tmp.b + jitter));
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    terrainMesh = new THREE.Mesh(geo, terrainMat);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = true;
    group.add(terrainMesh);
  };

  // 3. Composite Instanced Pine Forests (Trunk + 3 Foliage Tiers = 4-part composite via 4 InstancedMeshes)
  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.8, 6.5, 6);
  trunkGeo.translate(0, 3.25, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.92 });

  const tier1Geo = new THREE.ConeGeometry(3.8, 7.5, 7);
  tier1Geo.translate(0, 8.0, 0);
  const tier2Geo = new THREE.ConeGeometry(3.0, 6.5, 7);
  tier2Geo.translate(0, 12.0, 0);
  const tier3Geo = new THREE.ConeGeometry(2.0, 5.4, 7);
  tier3Geo.translate(0, 15.6, 0);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.85,
    metalness: 0.02,
  });

  const snowCapGeo = new THREE.ConeGeometry(1.5, 3.6, 7);
  snowCapGeo.translate(0, 16.9, 0);
  const snowCapMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 });

  disposables.push(
    trunkGeo,
    trunkMat,
    tier1Geo,
    tier2Geo,
    tier3Geo,
    foliageMat,
    snowCapGeo,
    snowCapMat
  );

  // 4. Instanced Alpine Rock Formations
  const rockGeo = new THREE.DodecahedronGeometry(4.5, 1);
  // Slightly flatten & crag vertices deterministically
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const warp = 0.82 + 0.35 * Math.sin(vx * 1.9 + vz * 1.3);
    rPos.setXYZ(i, vx * warp, vy * 0.72, vz * warp);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#768393',
    roughness: 0.9,
    metalness: 0.06,
    flatShading: true,
  });
  disposables.push(rockGeo, rockMat);

  const buildFoliageAndRocks = (quality: GraphicsQuality) => {
    if (treeGroup) {
      group.remove(treeGroup);
      treeGroup = null;
    }
    if (rockInstanced) {
      group.remove(rockInstanced);
      rockInstanced = null;
    }

    const maxTrees =
      quality === 'low' ? 420 : quality === 'medium' ? 780 : quality === 'high' ? 1200 : 1650;
    const maxRocks =
      quality === 'low' ? 140 : quality === 'medium' ? 240 : quality === 'high' ? 360 : 480;

    // Deterministic candidate scatter for pines
    const treeTransforms: { x: number; y: number; z: number; s: number; rot: number; tint: THREE.Color }[] = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const pinePalette = [
      new THREE.Color('#23422c'),
      new THREE.Color('#2b4f34'),
      new THREE.Color('#1f3a29'),
      new THREE.Color('#32573a'),
    ];

    for (let attempt = 0; attempt < maxTrees * 4 && treeTransforms.length < maxTrees; attempt++) {
      const x = (rand() - 0.5) * 2600;
      const z = (rand() - 0.5) * 2600;
      // Keep clear of landing pad & riverbed
      const distPad = Math.hypot(x - LANDING_PAD_CENTER.x, z - LANDING_PAD_CENTER.z);
      if (distPad < 115) continue;
      if (Math.abs(x - getRiverCenterX(z)) < 36) continue;

      const y = getAlpsTerrainHeight(x, z);
      const slope = getAlpsSlope(x, z);
      if (y < WATER_LEVEL + 6 || y > 265 || slope > 0.45) continue;

      const scale = 0.85 + rand() * 0.45;
      treeTransforms.push({
        x,
        y: y - 0.4,
        z,
        s: scale,
        rot: rand() * Math.PI * 2,
        tint: pinePalette[Math.floor(rand() * pinePalette.length)],
      });
    }

    const tCount = treeTransforms.length;
    if (tCount > 0) {
      treeGroup = new THREE.Group();
      const mTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, tCount);
      const mT1 = new THREE.InstancedMesh(tier1Geo, foliageMat, tCount);
      const mT2 = new THREE.InstancedMesh(tier2Geo, foliageMat, tCount);
      const mT3 = new THREE.InstancedMesh(tier3Geo, foliageMat, tCount);
      const mSnow = new THREE.InstancedMesh(snowCapGeo, snowCapMat, tCount);

      mTrunk.castShadow = quality !== 'low';
      mT1.castShadow = quality !== 'low';
      mT2.castShadow = quality === 'high' || quality === 'epic';

      const dummy = new THREE.Object3D();
      for (let i = 0; i < tCount; i++) {
        const t = treeTransforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.setScalar(t.s);
        dummy.updateMatrix();

        mTrunk.setMatrixAt(i, dummy.matrix);
        mT1.setMatrixAt(i, dummy.matrix);
        mT2.setMatrixAt(i, dummy.matrix);
        mT3.setMatrixAt(i, dummy.matrix);
        mSnow.setMatrixAt(i, dummy.matrix);

        mT1.setColorAt(i, t.tint);
        mT2.setColorAt(i, t.tint);
        mT3.setColorAt(i, t.tint);
      }

      [mTrunk, mT1, mT2, mT3, mSnow].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        treeGroup!.add(m);
      });
      group.add(treeGroup);
    }

    // Alpine boulders
    rockInstanced = new THREE.InstancedMesh(rockGeo, rockMat, maxRocks);
    rockInstanced.castShadow = quality === 'high' || quality === 'epic';
    rockInstanced.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const rockColor = new THREE.Color();
    let placedRocks = 0;
    for (let attempt = 0; attempt < maxRocks * 3 && placedRocks < maxRocks; attempt++) {
      const x = (rand() - 0.5) * 2800;
      const z = (rand() - 0.5) * 2800;
      const distPad = Math.hypot(x - LANDING_PAD_CENTER.x, z - LANDING_PAD_CENTER.z);
      if (distPad < 95) continue;

      const y = getAlpsTerrainHeight(x, z);
      const sx = 0.7 + rand() * 2.4;
      const sy = 0.6 + rand() * 1.8;
      const sz = 0.7 + rand() * 2.4;

      dummy.position.set(x, y - 0.9, z);
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();

      rockInstanced.setMatrixAt(placedRocks, dummy.matrix);
      const shade = 0.75 + rand() * 0.35;
      rockColor.setRGB(shade * 0.95, shade * 0.97, shade);
      rockInstanced.setColorAt(placedRocks, rockColor);
      placedRocks++;
    }
    rockInstanced.count = placedRocks;
    rockInstanced.instanceMatrix.needsUpdate = true;
    if (rockInstanced.instanceColor) rockInstanced.instanceColor.needsUpdate = true;
    rockInstanced.computeBoundingSphere();
    group.add(rockInstanced);
  };

  // 5. Winding Alpine River & Lake Basin Water Plane
  const waterGeo = new THREE.PlaneGeometry(3600, 3600, 48, 48);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#1b6b8f',
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.86,
  });
  // Animated subtle water ripples via onBeforeCompile
  const waterUniforms = { uTime: { value: 0 } };
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(position.x * 0.08 + uTime * 1.9) * 0.35 + cos(position.z * 0.09 + uTime * 1.4) * 0.35;`
      );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // 6. Alpine Waterfall on Eastern Gorge Wall
  const waterfallCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(310, 260, 120),
    new THREE.Vector3(265, 200, 126),
    new THREE.Vector3(215, 115, 130),
    new THREE.Vector3(175, WATER_LEVEL - 2, 134),
  ]);
  const waterfallGeo = new THREE.TubeGeometry(waterfallCurve, 20, 7.5, 8, false);
  const waterfallMat = new THREE.MeshStandardMaterial({
    color: '#d9f2ff',
    emissive: '#38bdf8',
    emissiveIntensity: 0.18,
    roughness: 0.25,
    transparent: true,
    opacity: 0.78,
  });
  const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallMat);
  group.add(waterfallMesh);
  disposables.push(waterfallGeo, waterfallMat);

  // Waterfall Mist Plume
  const mistGeo = new THREE.SphereGeometry(22, 12, 10);
  const mistMat = new THREE.MeshStandardMaterial({
    color: '#f0f9ff',
    roughness: 1.0,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.position.set(175, WATER_LEVEL + 8, 134);
  mistMesh.scale.set(1.6, 0.7, 1.6);
  group.add(mistMesh);
  disposables.push(mistGeo, mistMat);

  // 7. Distant Mountain Silhouette Ring (extends world far into horizon fog)
  const distantPeakCount = 28;
  const distantGeo = new THREE.ConeGeometry(420, 760, 5);
  const distantMat = new THREE.MeshStandardMaterial({
    color: '#6b829b',
    roughness: 0.95,
    flatShading: true,
  });
  const distantRing = new THREE.InstancedMesh(distantGeo, distantMat, distantPeakCount);
  const dDummy = new THREE.Object3D();
  for (let i = 0; i < distantPeakCount; i++) {
    const angle = (i / distantPeakCount) * Math.PI * 2;
    const dist = 2550 + (i % 3) * 280;
    const heightScale = 0.75 + ((i * 7) % 5) * 0.24;
    dDummy.position.set(Math.cos(angle) * dist, 180 * heightScale, Math.sin(angle) * dist);
    dDummy.rotation.set(0, angle * 1.7, 0);
    dDummy.scale.set(1.2 + (i % 2) * 0.4, heightScale, 1.0 + (i % 3) * 0.3);
    dDummy.updateMatrix();
    distantRing.setMatrixAt(i, dDummy.matrix);
  }
  distantRing.instanceMatrix.needsUpdate = true;
  distantRing.computeBoundingSphere();
  group.add(distantRing);
  disposables.push(distantGeo, distantMat);

  // 8. Atmospheric Volumetric-Looking Cloud Banks (Composite Multi-Puff Clouds)
  const cloudGroup = new THREE.Group();
  const cloudGeo = new THREE.IcosahedronGeometry(1, 2);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.84,
  });
  disposables.push(cloudGeo, cloudMat);

  const cloudData: { baseX: number; y: number; z: number; speed: number; mesh: THREE.Group }[] = [];
  for (let c = 0; c < 34; c++) {
    const cluster = new THREE.Group();
    const angle = c * 0.74;
    const radius = 250 + (c % 7) * 290;
    const cx = Math.cos(angle) * radius * 1.1;
    const cz = -750 + c * 62 + Math.sin(angle) * 180;
    const cy = 240 + (c % 5) * 85;

    const puffs = 4 + (c % 4);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      const sx = 34 + ((c + p) % 4) * 18;
      const sy = 14 + ((c * 2 + p) % 3) * 7;
      const sz = 28 + ((c + p * 3) % 4) * 14;
      puff.scale.set(sx, sy, sz);
      puff.position.set((p - puffs / 2) * 28, ((p % 2) - 0.5) * 9, ((p * 17) % 19) - 9);
      cluster.add(puff);
    }

    cluster.position.set(cx, cy, cz);
    cloudGroup.add(cluster);
    cloudData.push({
      baseX: cx,
      y: cy,
      z: cz,
      speed: 2.2 + (c % 4) * 0.9,
      mesh: cluster,
    });
  }
  group.add(cloudGroup);

  // 9. Designated Valley Landing Zone (Composite Pad + Beacons + Animated Windsock)
  const landingGroup = new THREE.Group();
  landingGroup.position.set(LANDING_PAD_CENTER.x, LANDING_PAD_CENTER.y, LANDING_PAD_CENTER.z);

  const padTex = createLandingTargetTexture();
  padTex.anisotropy = maxAnisotropy;
  const padGeo = new THREE.CircleGeometry(42, 48);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({
    map: padTex,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const padMesh = new THREE.Mesh(padGeo, padMat);
  padMesh.position.y = 0.12;
  padMesh.receiveShadow = true;
  landingGroup.add(padMesh);
  disposables.push(padTex, padGeo, padMat);

  // Perimeter Light Beacons around the pad
  const beaconPoleGeo = new THREE.CylinderGeometry(0.3, 0.38, 2.2, 8);
  const beaconPoleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.4 });
  const beaconBulbGeo = new THREE.SphereGeometry(0.55, 10, 10);
  const beaconBulbMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 1.8,
  });
  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2;
    const bx = Math.cos(a) * 43;
    const bz = Math.sin(a) * 43;
    const pole = new THREE.Mesh(beaconPoleGeo, beaconPoleMat);
    pole.position.set(bx, 1.1, bz);
    const bulb = new THREE.Mesh(beaconBulbGeo, beaconBulbMat);
    bulb.position.set(bx, 2.35, bz);
    landingGroup.add(pole, bulb);
  }
  disposables.push(beaconPoleGeo, beaconPoleMat, beaconBulbGeo, beaconBulbMat);

  // Animated Windsock Mast beside the landing pad
  const mastGeo = new THREE.CylinderGeometry(0.22, 0.32, 12, 8);
  const mastMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7, roughness: 0.35 });
  const mast = new THREE.Mesh(mastGeo, mastMat);
  mast.position.set(49, 6, -12);
  landingGroup.add(mast);

  const windsockPivot = new THREE.Group();
  windsockPivot.position.set(49, 11.6, -12);
  const sockGeo = new THREE.ConeGeometry(1.1, 5.2, 10, 1, true);
  sockGeo.rotateZ(Math.PI / 2);
  sockGeo.translate(2.6, 0, 0);
  const sockMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const sockMesh = new THREE.Mesh(sockGeo, sockMat);
  windsockPivot.add(sockMesh);
  landingGroup.add(windsockPivot);
  disposables.push(mastGeo, mastMat, sockGeo, sockMat);

  group.add(landingGroup);

  // Initial quality build
  buildTerrain(initialQuality);
  buildFoliageAndRocks(initialQuality);

  return {
    group,
    windsockPivot,
    update(elapsed: number) {
      waterUniforms.uTime.value = elapsed;

      // Gentle cloud drift
      for (let i = 0; i < cloudData.length; i++) {
        const c = cloudData[i];
        c.mesh.position.x = ((c.baseX + elapsed * c.speed + 2000) % 4000) - 2000;
      }

      // Waterfall mist pulse
      const pulse = 1 + Math.sin(elapsed * 3.1) * 0.12;
      mistMesh.scale.set(1.6 * pulse, 0.7 * pulse, 1.6 * pulse);

      // Windsock flutter in alpine breeze
      windsockPivot.rotation.y = 0.55 + Math.sin(elapsed * 2.4) * 0.14;
      windsockPivot.rotation.z = -0.15 + Math.cos(elapsed * 4.7) * 0.08;
    },
    rebuildForQuality(quality: GraphicsQuality) {
      buildTerrain(quality);
      buildFoliageAndRocks(quality);
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
      if (terrainMesh) terrainMesh.geometry.dispose();
    },
  };
}
