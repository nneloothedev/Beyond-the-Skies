import * as THREE from 'three';
import { FlightState, GEAR_CATALOG, ProgressionData } from '../types';

function createParachuteCanopyTexture(primaryHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 512, 256);

  // 7 ram-air cells with alternating accent panels
  const cells = 7;
  const cellW = 512 / cells;
  for (let i = 0; i < cells; i++) {
    if (i % 2 === 1) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(i * cellW, 0, cellW, 256);
    }
    // Cell seam rib
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(i * cellW, 0);
    ctx.lineTo(i * cellW, 256);
    ctx.stroke();
  }

  // Leading edge vent stripe
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  ctx.fillRect(0, 0, 512, 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Composite procedural 3D human skydiver + wingsuit + ram-air parachute canopy + wingtip trails.
 * Local orientation: +Z is forward flight direction, +Y is up, +X is left.
 */
export class SkydiverModel {
  public readonly root = new THREE.Group();
  public readonly characterPivot = new THREE.Group();
  public readonly headPivot = new THREE.Group();
  public readonly fpCameraAnchor = new THREE.Object3D();

  private readonly torsoGroup = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly wingsGroup = new THREE.Group();

  private readonly parachuteGroup = new THREE.Group();
  private readonly canopyGroup = new THREE.Group();
  private readonly linesMesh: THREE.LineSegments;
  private readonly linesPositions: Float32Array;

  private readonly suitPrimaryMat: THREE.MeshStandardMaterial;
  private readonly suitAccentMat: THREE.MeshStandardMaterial;
  private readonly wingFabricMat: THREE.MeshStandardMaterial;
  private readonly helmetMat: THREE.MeshStandardMaterial;
  private readonly visorMat: THREE.MeshPhysicalMaterial;
  private readonly canopyMat: THREE.MeshStandardMaterial;
  private canopyTexture: THREE.CanvasTexture | null = null;

  // Wingtip trail particles
  private readonly trailCount = 80;
  private readonly trailPositions: Float32Array;
  private readonly trailPoints: THREE.Points;
  private readonly trailMat: THREE.PointsMaterial;
  private trailCursor = 0;
  private trailTimer = 0;
  private readonly leftWingtipLocal = new THREE.Vector3(0.95, 0.02, 0.15);
  private readonly rightWingtipLocal = new THREE.Vector3(-0.95, 0.02, 0.15);
  private readonly tmpVec = new THREE.Vector3();

  private disposables: { dispose: () => void }[] = [];

  constructor(progression: ProgressionData) {
    this.root.add(this.characterPivot);

    // Materials
    this.suitPrimaryMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.62,
      metalness: 0.08,
    });
    this.suitAccentMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.48,
      metalness: 0.15,
    });
    this.wingFabricMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    this.helmetMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.28,
      metalness: 0.35,
    });
    this.visorMat = new THREE.MeshPhysicalMaterial({
      color: '#0c4a6e',
      roughness: 0.08,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const darkGearMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.8,
      metalness: 0.2,
    });
    const gloveBootMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.55,
      metalness: 0.18,
    });
    this.canopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.68,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    this.disposables.push(
      this.suitPrimaryMat,
      this.suitAccentMat,
      this.wingFabricMat,
      this.helmetMat,
      this.visorMat,
      darkGearMat,
      gloveBootMat,
      this.canopyMat
    );

    // --- 1. Torso & Parachute Container Rig ---
    const chestGeo = new THREE.CapsuleGeometry(0.18, 0.42, 6, 12);
    const chestMesh = new THREE.Mesh(chestGeo, this.suitPrimaryMat);
    chestMesh.castShadow = true;
    this.torsoGroup.add(chestMesh);

    const stripeGeo = new THREE.BoxGeometry(0.32, 0.38, 0.28);
    const stripeMesh = new THREE.Mesh(stripeGeo, this.suitAccentMat);
    stripeMesh.position.set(0, 0.05, 0.03);
    this.torsoGroup.add(stripeMesh);

    // Parachute container backpack
    const packGeo = new THREE.BoxGeometry(0.32, 0.48, 0.18);
    const packMesh = new THREE.Mesh(packGeo, darkGearMat);
    packMesh.position.set(0, 0.02, -0.2);
    packMesh.castShadow = true;
    this.torsoGroup.add(packMesh);

    const packAccentGeo = new THREE.BoxGeometry(0.24, 0.14, 0.04);
    const packAccent = new THREE.Mesh(packAccentGeo, this.suitAccentMat);
    packAccent.position.set(0, 0.12, -0.29);
    this.torsoGroup.add(packAccent);

    // Harness shoulder straps
    const strapGeo = new THREE.BoxGeometry(0.06, 0.46, 0.34);
    const strapL = new THREE.Mesh(strapGeo, darkGearMat);
    strapL.position.set(0.11, 0.04, -0.02);
    const strapR = new THREE.Mesh(strapGeo, darkGearMat);
    strapR.position.set(-0.11, 0.04, -0.02);
    this.torsoGroup.add(strapL, strapR);

    this.characterPivot.add(this.torsoGroup);
    this.disposables.push(chestGeo, stripeGeo, packGeo, packAccentGeo, strapGeo);

    // --- 2. Head & Aerodynamic Helmet + Visor ---
    this.headPivot.position.set(0, 0.46, 0.04);
    const helmetGeo = new THREE.SphereGeometry(0.145, 16, 14);
    helmetGeo.scale(0.95, 1.06, 1.16);
    const helmetMesh = new THREE.Mesh(helmetGeo, this.helmetMat);
    helmetMesh.castShadow = true;

    const visorGeo = new THREE.SphereGeometry(0.132, 14, 12, -Math.PI * 0.36, Math.PI * 0.72, 0.35, 1.25);
    const visorMesh = new THREE.Mesh(visorGeo, this.visorMat);
    visorMesh.position.set(0, 0.01, 0.045);

    this.headPivot.add(helmetMesh, visorMesh);

    // First-person camera anchor just inside front of visor looking forward (+Z)
    this.fpCameraAnchor.position.set(0, 0.03, 0.18);
    this.headPivot.add(this.fpCameraAnchor);
    this.characterPivot.add(this.headPivot);
    this.disposables.push(helmetGeo, visorGeo);

    // --- 3. Articulated Arms + Gloves ---
    const upperArmGeo = new THREE.CapsuleGeometry(0.062, 0.24, 5, 8);
    const foreArmGeo = new THREE.CapsuleGeometry(0.052, 0.24, 5, 8);
    const gloveGeo = new THREE.SphereGeometry(0.058, 8, 8);
    this.disposables.push(upperArmGeo, foreArmGeo, gloveGeo);

    const buildArm = (side: 1 | -1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.22, 0.24, 0.02);
      const upper = new THREE.Mesh(upperArmGeo, this.suitPrimaryMat);
      upper.rotation.z = side * -Math.PI / 2;
      upper.position.set(side * 0.15, 0, 0);
      upper.castShadow = true;

      const fore = new THREE.Mesh(foreArmGeo, this.suitAccentMat);
      fore.rotation.z = side * -Math.PI / 2;
      fore.position.set(side * 0.42, 0, 0.04);
      fore.castShadow = true;

      const glove = new THREE.Mesh(gloveGeo, gloveBootMat);
      glove.position.set(side * 0.62, 0, 0.06);

      pivot.add(upper, fore, glove);
      this.characterPivot.add(pivot);
    };
    buildArm(1, this.leftArmPivot);
    buildArm(-1, this.rightArmPivot);

    // --- 4. Articulated Legs + Boots ---
    const thighGeo = new THREE.CapsuleGeometry(0.082, 0.34, 5, 8);
    const shinGeo = new THREE.CapsuleGeometry(0.065, 0.34, 5, 8);
    const bootGeo = new THREE.BoxGeometry(0.11, 0.1, 0.22);
    this.disposables.push(thighGeo, shinGeo, bootGeo);

    const buildLeg = (side: 1 | -1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.11, -0.26, 0);
      const thigh = new THREE.Mesh(thighGeo, this.suitPrimaryMat);
      thigh.position.set(side * 0.03, -0.22, 0);
      thigh.castShadow = true;

      const shin = new THREE.Mesh(shinGeo, this.suitPrimaryMat);
      shin.position.set(side * 0.04, -0.58, -0.02);
      shin.castShadow = true;

      const boot = new THREE.Mesh(bootGeo, gloveBootMat);
      boot.position.set(side * 0.04, -0.82, 0.04);
      boot.castShadow = true;

      pivot.add(thigh, shin, boot);
      this.characterPivot.add(pivot);
    };
    buildLeg(1, this.leftLegPivot);
    buildLeg(-1, this.rightLegPivot);

    // --- 5. Wingsuit Airfoil Membranes ---
    const wingShapeL = new THREE.BufferGeometry();
    wingShapeL.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0.18, 0.25, 0.02, // shoulder
          0.86, 0.22, 0.06, // wrist
          0.20, -0.68, -0.02, // ankle/hip
        ]),
        3
      )
    );
    wingShapeL.computeVertexNormals();

    const wingShapeR = new THREE.BufferGeometry();
    wingShapeR.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          -0.18, 0.25, 0.02,
          -0.20, -0.68, -0.02,
          -0.86, 0.22, 0.06,
        ]),
        3
      )
    );
    wingShapeR.computeVertexNormals();

    const legWebGeo = new THREE.BufferGeometry();
    legWebGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0.0, -0.24, -0.02,
          0.15, -0.78, -0.02,
          -0.15, -0.78, -0.02,
        ]),
        3
      )
    );
    legWebGeo.computeVertexNormals();

    const wingL = new THREE.Mesh(wingShapeL, this.wingFabricMat);
    const wingR = new THREE.Mesh(wingShapeR, this.wingFabricMat);
    const legWeb = new THREE.Mesh(legWebGeo, this.wingFabricMat);
    wingL.castShadow = true;
    wingR.castShadow = true;
    this.wingsGroup.add(wingL, wingR, legWeb);
    this.characterPivot.add(this.wingsGroup);
    this.disposables.push(wingShapeL, wingShapeR, legWebGeo);

    // --- 6. Ram-Air Parachute Canopy + Suspension Lines ---
    const canopyGeo = this.createParafoilGeometry();
    const canopyMesh = new THREE.Mesh(canopyGeo, this.canopyMat);
    canopyMesh.castShadow = true;
    this.canopyGroup.add(canopyMesh);

    // Side stabilizer flares
    const flareGeo = new THREE.PlaneGeometry(1.5, 0.65);
    flareGeo.rotateY(Math.PI / 2);
    const flareL = new THREE.Mesh(flareGeo, this.suitAccentMat);
    flareL.position.set(2.45, -0.35, 0);
    const flareR = new THREE.Mesh(flareGeo, this.suitAccentMat);
    flareR.position.set(-2.45, -0.35, 0);
    this.canopyGroup.add(flareL, flareR);

    this.canopyGroup.position.set(0, 3.85, -0.15);
    this.parachuteGroup.add(this.canopyGroup);

    // 8 suspension lines from risers up to canopy corners & center ribs
    const linesGeo = new THREE.BufferGeometry();
    this.linesPositions = new Float32Array(8 * 2 * 3);
    linesGeo.setAttribute('position', new THREE.BufferAttribute(this.linesPositions, 3));
    const linesMat = new THREE.LineBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.78,
    });
    this.linesMesh = new THREE.LineSegments(linesGeo, linesMat);
    this.parachuteGroup.add(this.linesMesh);
    this.parachuteGroup.visible = false;
    this.root.add(this.parachuteGroup);
    this.disposables.push(canopyGeo, flareGeo, linesGeo, linesMat);

    // --- 7. Wingtip Vapor Trails ---
    const trailGeo = new THREE.BufferGeometry();
    this.trailPositions = new Float32Array(this.trailCount * 3);
    for (let i = 0; i < this.trailPositions.length; i++) {
      this.trailPositions[i] = 99999;
    }
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailMat = new THREE.PointsMaterial({
      color: '#e2e8f0',
      size: 0.42,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.trailPoints = new THREE.Points(trailGeo, this.trailMat);
    this.trailPoints.frustumCulled = false;
    this.disposables.push(trailGeo, this.trailMat);

    this.applyGear(progression);
  }

  public getTrailObject(): THREE.Points {
    return this.trailPoints;
  }

  public clearTrails(): void {
    for (let i = 0; i < this.trailPositions.length; i++) {
      this.trailPositions[i] = 99999;
    }
    this.trailPoints.geometry.attributes.position.needsUpdate = true;
  }

  private createParafoilGeometry(): THREE.BufferGeometry {
    // Arched rectangular ram-air wing (5m span x 1.8m chord)
    const spanSegs = 14;
    const chordSegs = 4;
    const geo = new THREE.PlaneGeometry(5.0, 1.8, spanSegs, chordSegs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const normX = x / 2.5;
      // Smooth arch curve + slight airfoil camber
      const archY = (1 - normX * normX * 0.85) * 0.52;
      const camber = Math.cos((z / 0.9) * Math.PI * 0.5) * 0.22;
      pos.setY(i, archY + camber - 0.35);
    }
    geo.computeVertexNormals();
    return geo;
  }

  public applyGear(progression: ProgressionData): void {
    const ws = GEAR_CATALOG.find((g) => g.id === progression.equippedWingsuit) ?? GEAR_CATALOG[0];
    const chute = GEAR_CATALOG.find((g) => g.id === progression.equippedParachute) ?? GEAR_CATALOG[4];
    const helm = GEAR_CATALOG.find((g) => g.id === progression.equippedHelmet) ?? GEAR_CATALOG[7];
    const trail = GEAR_CATALOG.find((g) => g.id === progression.equippedTrail) ?? GEAR_CATALOG[10];

    this.suitPrimaryMat.color.set(ws.primaryColor);
    this.suitAccentMat.color.set(ws.accentColor);
    this.wingFabricMat.color.set(ws.accentColor);
    this.helmetMat.color.set(helm.primaryColor);
    this.visorMat.color.set(helm.accentColor);
    this.trailMat.color.set(trail.primaryColor);

    if (this.canopyTexture) {
      this.canopyTexture.dispose();
    }
    this.canopyTexture = createParachuteCanopyTexture(chute.primaryColor, chute.accentColor);
    this.canopyMat.map = this.canopyTexture;
    this.canopyMat.needsUpdate = true;
  }

  public setFirstPersonMode(isFirstPerson: boolean): void {
    // Keep torso/arms/legs visible for subtle peripheral equipment sightlines when looking down,
    // while hiding the helmet shell so it never clips or blocks the forward view.
    this.headPivot.children.forEach((child) => {
      if (child !== this.fpCameraAnchor) {
        child.visible = !isFirstPerson;
      }
    });
  }

  public updatePose(
    dt: number,
    elapsed: number,
    flightState: FlightState,
    deployProgress: number,
    pitch: number,
    roll: number,
    steerInput: number,
    airspeedKmh: number
  ): void {
    if (flightState === 'wingsuit') {
      this.parachuteGroup.visible = false;
      this.wingsGroup.visible = true;

      // Body lies horizontal facing +Z, tilted by pitch/dive
      const targetCharRotX = Math.PI * 0.46 + pitch * 0.55;
      this.characterPivot.rotation.x = THREE.MathUtils.damp(
        this.characterPivot.rotation.x,
        targetCharRotX,
        8,
        dt
      );
      this.characterPivot.rotation.z = THREE.MathUtils.damp(
        this.characterPivot.rotation.z,
        -roll * 0.85,
        8,
        dt
      );
      this.characterPivot.position.y = THREE.MathUtils.damp(this.characterPivot.position.y, 0, 8, dt);

      // Head looks slightly up toward horizon
      this.headPivot.rotation.x = THREE.MathUtils.damp(this.headPivot.rotation.x, -0.52, 8, dt);

      // Arms tuck slightly in fast dives, spread wide in flat glide
      const diveTuck = Math.max(0, Math.min(1, (pitch - 0.1) / 0.8));
      const flutter = Math.sin(elapsed * 14) * (airspeedKmh / 240) * 0.03;
      this.leftArmPivot.rotation.y = -0.15 - diveTuck * 0.55;
      this.rightArmPivot.rotation.y = 0.15 + diveTuck * 0.55;
      this.leftArmPivot.rotation.z = flutter + steerInput * 0.14;
      this.rightArmPivot.rotation.z = -flutter + steerInput * 0.14;

      // Legs straight with subtle aerodynamic arch
      this.leftLegPivot.rotation.x = 0.08 + flutter * 0.6;
      this.rightLegPivot.rotation.x = 0.08 - flutter * 0.6;
      this.wingsGroup.scale.set(1 - diveTuck * 0.28, 1, 1);

      // Emit wingtip trails when speed > 85 km/h
      this.trailTimer += dt;
      if (airspeedKmh > 85 && this.trailTimer > 0.024) {
        this.trailTimer = 0;
        this.root.updateMatrixWorld();

        this.tmpVec.copy(this.leftWingtipLocal);
        this.characterPivot.localToWorld(this.tmpVec);
        const iL = (this.trailCursor % this.trailCount) * 3;
        this.trailPositions[iL] = this.tmpVec.x;
        this.trailPositions[iL + 1] = this.tmpVec.y;
        this.trailPositions[iL + 2] = this.tmpVec.z;
        this.trailCursor++;

        this.tmpVec.copy(this.rightWingtipLocal);
        this.characterPivot.localToWorld(this.tmpVec);
        const iR = (this.trailCursor % this.trailCount) * 3;
        this.trailPositions[iR] = this.tmpVec.x;
        this.trailPositions[iR + 1] = this.tmpVec.y;
        this.trailPositions[iR + 2] = this.tmpVec.z;
        this.trailCursor++;

        this.trailPoints.geometry.attributes.position.needsUpdate = true;
      }
    } else if (flightState === 'deploying' || flightState === 'parachute') {
      this.parachuteGroup.visible = true;
      const p = flightState === 'parachute' ? 1 : Math.min(1, deployProgress);
      const openCurve = Math.sin(p * Math.PI * 0.5);

      // Transition diver from horizontal into upright hanging posture beneath risers
      const hangPitch = THREE.MathUtils.lerp(Math.PI * 0.46, 0.14 + pitch * 0.35, openCurve);
      this.characterPivot.rotation.x = THREE.MathUtils.damp(
        this.characterPivot.rotation.x,
        hangPitch,
        6,
        dt
      );
      this.characterPivot.rotation.z = THREE.MathUtils.damp(
        this.characterPivot.rotation.z,
        -roll * 0.55,
        5,
        dt
      );
      this.headPivot.rotation.x = THREE.MathUtils.damp(this.headPivot.rotation.x, -0.1, 6, dt);

      // Fold wingsuit webbing
      this.wingsGroup.visible = openCurve < 0.45;
      this.wingsGroup.scale.setScalar(Math.max(0.05, 1 - openCurve * 2));

      // Arms reach up to steer risers
      this.leftArmPivot.rotation.y = THREE.MathUtils.damp(this.leftArmPivot.rotation.y, 0.2, 6, dt);
      this.rightArmPivot.rotation.y = THREE.MathUtils.damp(this.rightArmPivot.rotation.y, -0.2, 6, dt);
      this.leftArmPivot.rotation.z = THREE.MathUtils.damp(
        this.leftArmPivot.rotation.z,
        1.05 - Math.max(0, -steerInput) * 0.28,
        8,
        dt
      );
      this.rightArmPivot.rotation.z = THREE.MathUtils.damp(
        this.rightArmPivot.rotation.z,
        -1.05 + Math.max(0, steerInput) * 0.28,
        8,
        dt
      );

      // Legs dangle & brace slightly forward
      this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, -0.32, 6, dt);
      this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, -0.24, 6, dt);

      // Canopy unfurl scale & subtle sway
      const spanScale = 0.15 + openCurve * 0.85;
      const chordScale = 0.2 + openCurve * 0.8;
      this.canopyGroup.scale.set(spanScale, openCurve, chordScale);
      this.canopyGroup.position.y = THREE.MathUtils.lerp(0.6, 3.85, openCurve);
      this.canopyGroup.rotation.z = -roll * 0.35 + Math.sin(elapsed * 2.1) * 0.02;

      // Update 8 suspension lines dynamically between harness risers and canopy corners
      const anchorPts = [
        [2.3 * spanScale, this.canopyGroup.position.y - 0.32, 0.7 * chordScale],
        [2.3 * spanScale, this.canopyGroup.position.y - 0.32, -0.7 * chordScale],
        [0.9 * spanScale, this.canopyGroup.position.y + 0.05, 0.75 * chordScale],
        [0.9 * spanScale, this.canopyGroup.position.y + 0.05, -0.75 * chordScale],
        [-0.9 * spanScale, this.canopyGroup.position.y + 0.05, 0.75 * chordScale],
        [-0.9 * spanScale, this.canopyGroup.position.y + 0.05, -0.75 * chordScale],
        [-2.3 * spanScale, this.canopyGroup.position.y - 0.32, 0.7 * chordScale],
        [-2.3 * spanScale, this.canopyGroup.position.y - 0.32, -0.7 * chordScale],
      ];
      for (let i = 0; i < 8; i++) {
        const riserX = i < 4 ? 0.18 : -0.18;
        const riserY = 0.32;
        const riserZ = -0.05;
        const idx = i * 6;
        this.linesPositions[idx] = riserX;
        this.linesPositions[idx + 1] = riserY;
        this.linesPositions[idx + 2] = riserZ;
        this.linesPositions[idx + 3] = anchorPts[i][0];
        this.linesPositions[idx + 4] = anchorPts[i][1];
        this.linesPositions[idx + 5] = anchorPts[i][2];
      }
      this.linesMesh.geometry.attributes.position.needsUpdate = true;
    } else if (flightState === 'landed') {
      // Standing recovery pose, canopy settling softly behind
      this.characterPivot.rotation.x = THREE.MathUtils.damp(this.characterPivot.rotation.x, 0.04, 6, dt);
      this.characterPivot.rotation.z = THREE.MathUtils.damp(this.characterPivot.rotation.z, 0, 6, dt);
      this.characterPivot.position.y = THREE.MathUtils.damp(this.characterPivot.position.y, 0.92, 6, dt);
      this.headPivot.rotation.x = THREE.MathUtils.damp(this.headPivot.rotation.x, 0, 6, dt);

      this.leftArmPivot.rotation.set(0, 0, -0.85);
      this.rightArmPivot.rotation.set(0, 0, 0.85);
      this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, 0.05, 6, dt);
      this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, -0.05, 6, dt);
      this.wingsGroup.visible = false;

      if (this.parachuteGroup.visible) {
        this.canopyGroup.position.y = THREE.MathUtils.damp(this.canopyGroup.position.y, 1.4, 3, dt);
        this.canopyGroup.position.z = THREE.MathUtils.damp(this.canopyGroup.position.z, -2.4, 3, dt);
        this.canopyGroup.rotation.x = THREE.MathUtils.damp(this.canopyGroup.rotation.x, -0.6, 3, dt);
        this.canopyGroup.scale.y = THREE.MathUtils.damp(this.canopyGroup.scale.y, 0.35, 3, dt);
      }
    }
  }

  public dispose(): void {
    this.canopyTexture?.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
