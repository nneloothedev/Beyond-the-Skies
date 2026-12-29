import * as THREE from 'three';
import { CHALLENGES, ChallengeDefinition, ChallengeId, GameMode } from '../types';
import { getAlpsTerrainHeight, getRiverCenterX, LANDING_PAD_CENTER } from '../world/noise';

interface CheckpointNode {
  index: number;
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  radius: number;
  completed: boolean;
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  beacon: THREE.Mesh;
}

interface CollectibleNode {
  index: number;
  position: THREE.Vector3;
  collected: boolean;
  group: THREE.Group;
}

export class ChallengeManager {
  public readonly root = new THREE.Group();

  private checkpoints: CheckpointNode[] = [];
  private collectibles: CollectibleNode[] = [];
  private activeCheckpointIndex = 0;

  private activeMode: GameMode = 'free_flight';
  private activeChallenge: ChallengeDefinition | null = null;

  // Shared geometries & materials
  private readonly outerRingGeo = new THREE.TorusGeometry(13.5, 0.85, 12, 36);
  private readonly innerRingGeo = new THREE.TorusGeometry(10.8, 0.32, 8, 32);
  private readonly beaconGeo = new THREE.CylinderGeometry(0.45, 0.45, 180, 8, 1, true);
  private readonly crystalGeo = new THREE.OctahedronGeometry(2.6, 0);
  private readonly haloGeo = new THREE.TorusGeometry(3.8, 0.2, 8, 24);

  private readonly activeOuterMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.4,
  });
  private readonly upcomingOuterMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.75,
    roughness: 0.35,
    metalness: 0.3,
    transparent: true,
    opacity: 0.65,
  });
  private readonly innerMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 1.1,
    transparent: true,
    opacity: 0.75,
  });
  private readonly beaconMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private readonly crystalMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.15,
    roughness: 0.15,
    metalness: 0.55,
  });
  private readonly haloMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.6,
  });

  public setupMission(mode: GameMode, challengeId?: ChallengeId): {
    startPos: [number, number, number];
    startYaw: number;
    challengeDef: ChallengeDefinition | null;
  } {
    this.clearMissionObjects();
    this.activeMode = mode;
    this.activeCheckpointIndex = 0;

    if (mode === 'free_flight') {
      this.activeChallenge = null;
      this.buildFreeFlightCourse();
      return {
        startPos: [-80, 760, -960],
        startYaw: 0.08,
        challengeDef: null,
      };
    }

    const def = CHALLENGES.find((c) => c.id === challengeId) ?? CHALLENGES[0];
    this.activeChallenge = def;
    this.buildChallengeCourse(def);

    return {
      startPos: def.startPos,
      startYaw: def.startYaw,
      challengeDef: def,
    };
  }

  private clearMissionObjects(): void {
    this.checkpoints.forEach((cp) => this.root.remove(cp.group));
    this.collectibles.forEach((col) => this.root.remove(col.group));
    this.checkpoints = [];
    this.collectibles = [];
  }

  private safeElevation(x: number, z: number, minClearance: number, desiredY: number): number {
    const ground = getAlpsTerrainHeight(x, z);
    return Math.max(ground + minClearance, desiredY);
  }

  private buildFreeFlightCourse(): void {
    // Optional scenic rings along the alpine valley + collectibles
    const ringCoords: [number, number, number][] = [
      [-55, 590, -680],
      [25, 480, -390],
      [getRiverCenterX(-100) + 10, 360, -100],
      [getRiverCenterX(190), 260, 190],
      [90, 185, 440],
      [130, 125, 610],
    ];
    this.spawnCheckpointSequence(ringCoords, false);

    const crystalCoords: [number, number, number][] = [
      [-140, 620, -760],
      [110, 520, -520],
      [-70, 410, -240],
      [180, 310, 50],
      [40, 230, 310],
      [210, 165, 510],
    ];
    this.spawnCollectibles(crystalCoords);
  }

  private buildChallengeCourse(def: ChallengeDefinition): void {
    if (def.id === 'mountain_passage') {
      const pts: [number, number, number][] = [
        [-170, 640, -780],
        [-95, 560, -580],
        [-15, 485, -360],
        [65, 410, -140],
        [120, 335, 80],
        [95, 265, 280],
        [115, 200, 460],
        [135, 138, 610],
      ];
      this.spawnCheckpointSequence(pts, true);
      this.spawnCollectibles([
        [-130, 600, -680],
        [-50, 520, -470],
        [30, 445, -250],
        [95, 370, -30],
        [105, 295, 180],
        [120, 165, 535],
      ]);
    } else if (def.id === 'ring_collection') {
      const pts: [number, number, number][] = [
        [290, 720, -860],
        [180, 650, -700],
        [60, 585, -540],
        [-40, 520, -380],
        [-80, 455, -210],
        [-20, 395, -50],
        [75, 340, 110],
        [165, 285, 260],
        [195, 230, 400],
        [170, 180, 515],
        [150, 140, 605],
        [142, 108, 670],
      ];
      this.spawnCheckpointSequence(pts, false);
      this.spawnCollectibles([
        [235, 685, -780],
        [120, 615, -620],
        [10, 550, -460],
        [-65, 485, -295],
        [-55, 425, -130],
        [25, 368, 30],
        [125, 312, 185],
        [185, 255, 330],
        [182, 205, 458],
        [155, 155, 560],
      ]);
    } else if (def.id === 'canyon_run') {
      const zSteps = [-740, -580, -420, -260, -100, 60, 220, 380, 540];
      const pts: [number, number, number][] = zSteps.map((z, idx) => {
        const cx = getRiverCenterX(z);
        const targetY = 470 - idx * 42;
        return [cx, this.safeElevation(cx, z, 36, targetY), z];
      });
      this.spawnCheckpointSequence(pts, true);
      const crystals: [number, number, number][] = zSteps.slice(0, 8).map((z, idx) => {
        const cx = getRiverCenterX(z + 70) + (idx % 2 === 0 ? 18 : -18);
        return [cx, this.safeElevation(cx, z + 70, 34, 445 - idx * 41), z + 70];
      });
      this.spawnCollectibles(crystals);
    } else if (def.id === 'precision_landing') {
      const pts: [number, number, number][] = [
        [10, 550, -220],
        [55, 420, 40],
        [95, 285, 300],
        [125, 165, 540],
      ];
      this.spawnCheckpointSequence(pts, true);
      this.spawnCollectibles([
        [32, 485, -90],
        [75, 355, 170],
        [110, 225, 420],
        [135, 120, 635],
      ]);
    } else {
      // time_trial
      const pts: [number, number, number][] = [
        [115, 735, -930],
        [105, 650, -740],
        [95, 565, -550],
        [85, 485, -360],
        [90, 405, -170],
        [105, 330, 20],
        [120, 260, 210],
        [130, 195, 390],
        [136, 145, 535],
        [140, 108, 650],
      ];
      this.spawnCheckpointSequence(pts, true);
      this.spawnCollectibles([
        [110, 690, -835],
        [98, 605, -645],
        [90, 525, -455],
        [88, 445, -265],
        [112, 295, 115],
        [132, 168, 465],
      ]);
    }
  }

  private spawnCheckpointSequence(coords: [number, number, number][], sequential: boolean): void {
    for (let i = 0; i < coords.length; i++) {
      const [x, rawY, z] = coords[i];
      const y = this.safeElevation(x, z, 28, rawY);
      const pos = new THREE.Vector3(x, y, z);

      const nextCoord = coords[i + 1] ?? [LANDING_PAD_CENTER.x, LANDING_PAD_CENTER.y + 20, LANDING_PAD_CENTER.z];
      const lookAt = new THREE.Vector3(nextCoord[0], nextCoord[1], nextCoord[2]);

      const group = new THREE.Group();
      group.position.copy(pos);
      group.lookAt(lookAt);

      const isActive = !sequential || i === 0;
      const outerRing = new THREE.Mesh(
        this.outerRingGeo,
        isActive ? this.activeOuterMat : this.upcomingOuterMat
      );
      const innerRing = new THREE.Mesh(this.innerRingGeo, this.innerMat);
      group.add(outerRing, innerRing);

      const vBeacon = new THREE.Mesh(this.beaconGeo, this.beaconMat);
      vBeacon.visible = i === 0;
      this.root.add(group);

      this.checkpoints.push({
        index: i,
        position: pos,
        lookAt,
        radius: 17.5, // Generous aerodynamic pass-through radius
        completed: false,
        group,
        outerRing,
        innerRing,
        beacon: vBeacon,
      });
    }

    // Add beacon meshes directly on root at checkpoint positions so they always stand vertically
    this.checkpoints.forEach((cp, idx) => {
      cp.beacon.position.copy(cp.position);
      cp.beacon.visible = idx === 0;
      this.root.add(cp.beacon);
    });
  }

  private spawnCollectibles(coords: [number, number, number][]): void {
    coords.forEach(([x, rawY, z], idx) => {
      const y = this.safeElevation(x, z, 22, rawY);
      const pos = new THREE.Vector3(x, y, z);
      const group = new THREE.Group();
      group.position.copy(pos);

      const crystal = new THREE.Mesh(this.crystalGeo, this.crystalMat);
      const halo = new THREE.Mesh(this.haloGeo, this.haloMat);
      halo.rotation.x = Math.PI / 2.4;
      group.add(crystal, halo);
      this.root.add(group);

      this.collectibles.push({
        index: idx,
        position: pos,
        collected: false,
        group,
      });
    });
  }

  public update(
    playerPos: THREE.Vector3,
    elapsed: number
  ): { checkpointHit: number | null; collectibleHit: boolean } {
    let checkpointHit: number | null = null;
    let collectibleHit = false;

    const isSequential =
      this.activeMode === 'challenge' && this.activeChallenge?.id !== 'ring_collection';

    for (let i = 0; i < this.checkpoints.length; i++) {
      const cp = this.checkpoints[i];
      if (cp.completed) continue;

      // Animate inner ring rotation
      cp.innerRing.rotation.z = elapsed * 1.4 + i;
      const isCurrent = i === this.activeCheckpointIndex;
      cp.beacon.visible = isCurrent;

      if (isSequential) {
        cp.outerRing.material = isCurrent ? this.activeOuterMat : this.upcomingOuterMat;
        const pulse = isCurrent ? 1 + Math.sin(elapsed * 4.5) * 0.05 : 0.92;
        cp.group.scale.setScalar(pulse);
      } else {
        cp.outerRing.material = this.activeOuterMat;
        const pulse = 1 + Math.sin(elapsed * 3.5 + i) * 0.04;
        cp.group.scale.setScalar(pulse);
      }

      // Check collision (can pass current sequential ring or any ring in non-sequential mode)
      const canTrigger = !isSequential || isCurrent;
      if (canTrigger && playerPos.distanceTo(cp.position) <= cp.radius) {
        cp.completed = true;
        cp.group.visible = false;
        cp.beacon.visible = false;
        checkpointHit = i + 1;

        if (isSequential) {
          this.activeCheckpointIndex++;
        } else {
          // Advance pointer to nearest uncompleted ring
          const nextIdx = this.checkpoints.findIndex((c) => !c.completed);
          this.activeCheckpointIndex = nextIdx >= 0 ? nextIdx : this.checkpoints.length;
        }
      }
    }

    // Collectibles
    for (let i = 0; i < this.collectibles.length; i++) {
      const col = this.collectibles[i];
      if (col.collected) continue;
      col.group.rotation.y = elapsed * 2.1 + i;
      col.group.position.y = col.position.y + Math.sin(elapsed * 2.6 + i) * 1.2;

      if (playerPos.distanceTo(col.position) <= 10.5) {
        col.collected = true;
        col.group.visible = false;
        collectibleHit = true;
      }
    }

    return { checkpointHit, collectibleHit };
  }

  public getProgress(): {
    checkpointsCompleted: number;
    totalCheckpoints: number;
    collectiblesCollected: number;
    totalCollectibles: number;
    nextTarget: THREE.Vector3;
    nextTargetLabel: string;
  } {
    const completedCp = this.checkpoints.filter((c) => c.completed).length;
    const collected = this.collectibles.filter((c) => c.collected).length;

    const nextCp = this.checkpoints.find((c, idx) =>
      this.activeMode === 'challenge' && this.activeChallenge?.id !== 'ring_collection'
        ? idx === this.activeCheckpointIndex && !c.completed
        : !c.completed
    );

    if (nextCp) {
      return {
        checkpointsCompleted: completedCp,
        totalCheckpoints: this.checkpoints.length,
        collectiblesCollected: collected,
        totalCollectibles: this.collectibles.length,
        nextTarget: nextCp.position,
        nextTargetLabel: `GATE ${nextCp.index + 1}`,
      };
    }

    return {
      checkpointsCompleted: completedCp,
      totalCheckpoints: this.checkpoints.length,
      collectiblesCollected: collected,
      totalCollectibles: this.collectibles.length,
      nextTarget: new THREE.Vector3(
        LANDING_PAD_CENTER.x,
        LANDING_PAD_CENTER.y,
        LANDING_PAD_CENTER.z
      ),
      nextTargetLabel: 'LANDING ZONE',
    };
  }

  public dispose(): void {
    this.checkpoints.forEach((cp) => {
      this.root.remove(cp.group);
      this.root.remove(cp.beacon);
    });
    this.collectibles.forEach((col) => this.root.remove(col.group));
    this.outerRingGeo.dispose();
    this.innerRingGeo.dispose();
    this.beaconGeo.dispose();
    this.crystalGeo.dispose();
    this.haloGeo.dispose();
    this.activeOuterMat.dispose();
    this.upcomingOuterMat.dispose();
    this.innerMat.dispose();
    this.beaconMat.dispose();
    this.crystalMat.dispose();
    this.haloMat.dispose();
  }
}
