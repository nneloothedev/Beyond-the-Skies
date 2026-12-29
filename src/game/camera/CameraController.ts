import * as THREE from 'three';
import { CameraMode, FlightState } from '../types';
import { SkydiverModel } from '../player/SkydiverModel';
import { FlightPhysics } from '../physics/FlightPhysics';

export class CameraController {
  public mode: CameraMode = 'third_person';
  private blendToFirstPerson = 0; // 0 = third person, 1 = first person

  private readonly currentPos = new THREE.Vector3();
  private readonly currentLook = new THREE.Vector3();

  // Pre-allocated scratch vectors (zero GC in render loop)
  private readonly tpPos = new THREE.Vector3();
  private readonly tpLook = new THREE.Vector3();
  private readonly fpPos = new THREE.Vector3();
  private readonly fpLook = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  private initialized = false;

  public setMode(mode: CameraMode, skydiver: SkydiverModel): void {
    this.mode = mode;
    skydiver.setFirstPersonMode(false);
  }

  public toggleMode(skydiver: SkydiverModel): CameraMode {
    this.mode = this.mode === 'third_person' ? 'first_person' : 'third_person';
    return this.mode;
  }

  public snapToPlayer(camera: THREE.PerspectiveCamera, physics: FlightPhysics): void {
    this.forward.set(Math.sin(physics.yaw), 0, Math.cos(physics.yaw));
    this.tpPos
      .copy(physics.position)
      .addScaledVector(this.forward, -8.5)
      .addScaledVector(this.up, 3.0);
    this.tpLook.copy(physics.position).addScaledVector(this.forward, 12);

    this.currentPos.copy(this.tpPos);
    this.currentLook.copy(this.tpLook);
    this.blendToFirstPerson = this.mode === 'first_person' ? 1 : 0;
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
    this.initialized = true;
  }

  public updateMenuShowcase(
    camera: THREE.PerspectiveCamera,
    elapsed: number,
    dt: number
  ): void {
    // Sweeping panoramic glide high over the Alps valley looking toward snow peaks
    const angle = elapsed * 0.045;
    const targetX = Math.sin(angle) * 460;
    const targetZ = -580 + Math.cos(angle * 0.7) * 260;
    const targetY = 470 + Math.sin(elapsed * 0.14) * 35;

    if (!this.initialized) {
      this.currentPos.set(targetX, targetY, targetZ);
      this.currentLook.set(40, 220, 120);
      this.initialized = true;
    } else {
      this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, targetX, 2.2, dt);
      this.currentPos.y = THREE.MathUtils.damp(this.currentPos.y, targetY, 2.2, dt);
      this.currentPos.z = THREE.MathUtils.damp(this.currentPos.z, targetZ, 2.2, dt);
      this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, Math.sin(angle * 0.5) * 140, 2.0, dt);
      this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, 190, 2.0, dt);
      this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, 260, 2.0, dt);
    }

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
    camera.fov = THREE.MathUtils.damp(camera.fov, 58, 3, dt);
    camera.updateProjectionMatrix();
  }

  public updateFlightCamera(
    camera: THREE.PerspectiveCamera,
    physics: FlightPhysics,
    skydiver: SkydiverModel,
    sensitivity: number,
    dt: number
  ): void {
    const targetBlend = this.mode === 'first_person' ? 1 : 0;
    this.blendToFirstPerson = THREE.MathUtils.damp(this.blendToFirstPerson, targetBlend, 7.5, dt);

    // Hide helmet geometry once camera enters visor to preserve clean sightlines
    skydiver.setFirstPersonMode(this.blendToFirstPerson > 0.65);

    const cosP = Math.cos(physics.pitch);
    this.forward.set(
      Math.sin(physics.yaw) * cosP,
      -Math.sin(physics.pitch) * 0.65,
      Math.cos(physics.yaw) * cosP
    ).normalize();
    this.right.crossVectors(this.forward, this.up).normalize();

    // 1. Third-person dynamic chase position
    const isChute = physics.flightState === 'parachute' || physics.flightState === 'deploying';
    const isLanded = physics.flightState === 'landed';
    const chaseDist = isLanded ? 6.8 : isChute ? 10.6 : 7.8 + Math.max(0, physics.airspeedMs - 30) * 0.045;
    const chaseHeight = isLanded ? 2.6 : isChute ? 4.1 : 2.35;

    this.tpPos
      .copy(physics.position)
      .addScaledVector(this.forward, -chaseDist)
      .addScaledVector(this.up, chaseHeight)
      .addScaledVector(this.right, -Math.sin(physics.roll) * 1.45);

    const lookAhead = isChute ? 14 : 18;
    this.tpLook
      .copy(physics.position)
      .addScaledVector(this.forward, lookAhead)
      .addScaledVector(this.up, isChute ? 0.8 : -0.4);

    // 2. First-person helmet visor perspective
    skydiver.root.updateMatrixWorld(true);
    skydiver.fpCameraAnchor.getWorldPosition(this.fpPos);
    this.fpLook
      .copy(this.fpPos)
      .addScaledVector(this.forward, 25)
      .addScaledVector(this.up, isChute ? -2.2 : -1.4);

    // Smooth camera damping for third person, crisp attachment for first person
    const followLambda = (isChute ? 5.2 : 7.4) * THREE.MathUtils.clamp(sensitivity, 0.5, 2.0);
    if (!this.initialized) {
      this.currentPos.copy(this.tpPos);
      this.currentLook.copy(this.tpLook);
      this.initialized = true;
    }

    // Interpolate third-person smoothly, then blend seamlessly to FP anchor
    this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, this.tpPos.x, followLambda, dt);
    this.currentPos.y = THREE.MathUtils.damp(this.currentPos.y, this.tpPos.y, followLambda, dt);
    this.currentPos.z = THREE.MathUtils.damp(this.currentPos.z, this.tpPos.z, followLambda, dt);

    this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, this.tpLook.x, followLambda * 1.25, dt);
    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, this.tpLook.y, followLambda * 1.25, dt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, this.tpLook.z, followLambda * 1.25, dt);

    camera.position.lerpVectors(this.currentPos, this.fpPos, this.blendToFirstPerson);
    const finalLookX = THREE.MathUtils.lerp(this.currentLook.x, this.fpLook.x, this.blendToFirstPerson);
    const finalLookY = THREE.MathUtils.lerp(this.currentLook.y, this.fpLook.y, this.blendToFirstPerson);
    const finalLookZ = THREE.MathUtils.lerp(this.currentLook.z, this.fpLook.z, this.blendToFirstPerson);

    camera.lookAt(finalLookX, finalLookY, finalLookZ);

    // Subtle banking roll in first-person & mild banking feel in third-person
    const bankRollWeight = THREE.MathUtils.lerp(0.14, 0.35, this.blendToFirstPerson);
    camera.rotateZ(physics.roll * bankRollWeight);

    // Speed-responsive FOV widening
    const speedRatio = THREE.MathUtils.clamp((physics.airspeedMs - 24) / 48, 0, 1);
    const baseFov = this.blendToFirstPerson > 0.5 ? 74 : 64;
    const targetFov = isChute ? 64 : baseFov + speedRatio * 14;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4.5, dt);
      camera.updateProjectionMatrix();
    }
  }
}
