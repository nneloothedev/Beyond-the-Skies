import * as THREE from 'three';
import { FlightState, LandingQuality, LandingResult } from '../types';
import { getAlpsTerrainHeight, LANDING_PAD_CENTER, WATER_LEVEL } from '../world/noise';

export interface FlightInput {
  pitchDown: boolean; // ArrowUp -> dive
  pitchUp: boolean; // ArrowDown -> pull up / glide
  steerLeft: boolean; // ArrowLeft -> bank & steer left
  steerRight: boolean; // ArrowRight -> bank & steer right
}

export class FlightPhysics {
  public position = new THREE.Vector3(0, 760, -980);
  public velocity = new THREE.Vector3(0, -10, 32);

  public yaw = 0; // Radians: 0 faces +Z, +yaw turns left (+X)
  public pitch = 0.22; // Radians: >0 pitches nose down into dive, <0 pitches nose up
  public roll = 0; // Radians: >0 banks left, <0 banks right

  public airspeedMs = 34;
  public flightState: FlightState = 'wingsuit';
  public deployProgress = 0; // 0..1 during canopy opening

  public steerSmooth = 0; // -1..1 for character animation
  public pitchSmooth = 0; // -1..1

  // Ambient mountain wind vector (gentle breeze from WNW)
  public readonly windDirectionDeg = 295;
  public readonly windSpeedMs = 3.6; // ~7 knots
  private readonly windVec = new THREE.Vector3(2.8, 0, 1.9);

  private readonly forwardVec = new THREE.Vector3();

  public reset(startPos: [number, number, number], startYaw: number): void {
    this.position.set(startPos[0], startPos[1], startPos[2]);
    this.yaw = startYaw;
    this.pitch = 0.24;
    this.roll = 0;
    this.airspeedMs = 36;
    this.flightState = 'wingsuit';
    this.deployProgress = 0;
    this.steerSmooth = 0;
    this.pitchSmooth = 0;

    this.forwardVec.set(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      -Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    this.velocity.copy(this.forwardVec).multiplyScalar(this.airspeedMs);
  }

  public canDeployParachute(): { ok: boolean; reason: string } {
    if (this.flightState === 'landed') {
      return { ok: false, reason: 'Already landed' };
    }
    if (this.flightState === 'deploying' || this.flightState === 'parachute') {
      return { ok: false, reason: 'Canopy already deployed' };
    }
    const agl = this.position.y - Math.max(WATER_LEVEL, getAlpsTerrainHeight(this.position.x, this.position.z));
    if (agl < 18) {
      return { ok: false, reason: 'Too low to deploy canopy' };
    }
    return { ok: true, reason: 'Ready' };
  }

  public triggerParachute(): boolean {
    const check = this.canDeployParachute();
    if (!check.ok) return false;
    this.flightState = 'deploying';
    this.deployProgress = 0;
    return true;
  }

  public step(dt: number, input: FlightInput): { landedNow: LandingResult | null } {
    if (this.flightState === 'landed') {
      return { landedNow: null };
    }

    // Smooth analog-feeling input interpolation
    const rawSteer = (input.steerLeft ? -1 : 0) + (input.steerRight ? 1 : 0);
    const rawPitch = (input.pitchDown ? 1 : 0) + (input.pitchUp ? -1 : 0);

    this.steerSmooth = THREE.MathUtils.damp(this.steerSmooth, rawSteer, 6.5, dt);
    this.pitchSmooth = THREE.MathUtils.damp(this.pitchSmooth, rawPitch, 5.5, dt);

    if (this.flightState === 'wingsuit') {
      this.stepWingsuit(dt);
    } else if (this.flightState === 'deploying') {
      this.deployProgress += dt / 1.05;
      this.stepParachuteTransition(dt);
      if (this.deployProgress >= 1) {
        this.deployProgress = 1;
        this.flightState = 'parachute';
      }
    } else if (this.flightState === 'parachute') {
      this.stepParachute(dt);
    }

    // Apply position integration with gentle mountain wind drift
    this.position.addScaledVector(this.velocity, dt);
    if (this.flightState === 'parachute' || this.flightState === 'deploying') {
      this.position.addScaledVector(this.windVec, dt * 0.55);
    } else {
      this.position.addScaledVector(this.windVec, dt * 0.18);
    }

    // Keep within expansive playable alpine valley bounds (soft gentle turnback / clamp)
    this.position.x = THREE.MathUtils.clamp(this.position.x, -1750, 1750);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -1750, 1750);

    // Terrain & water collision / landing detection
    const terrainY = getAlpsTerrainHeight(this.position.x, this.position.z);
    const surfaceY = Math.max(terrainY, WATER_LEVEL);
    const footClearance = this.flightState === 'wingsuit' ? 1.3 : 1.0;

    if (this.position.y <= surfaceY + footClearance) {
      this.position.y = surfaceY + footClearance;
      const landing = this.evaluateLanding();
      this.flightState = 'landed';
      this.velocity.set(0, 0, 0);
      this.airspeedMs = 0;
      return { landedNow: landing };
    }

    return { landedNow: null };
  }

  private stepWingsuit(dt: number): void {
    // 1. Pitch control: ArrowUp dives (positive pitch up to 1.08 rad), ArrowDown flares (-0.08 rad)
    const targetPitchRate = this.pitchSmooth * 1.15;
    if (Math.abs(this.pitchSmooth) > 0.02) {
      this.pitch += targetPitchRate * dt;
    } else {
      // Gentle natural aerodynamic trim toward a smooth glide angle (~0.24 rad)
      this.pitch = THREE.MathUtils.damp(this.pitch, 0.24, 0.9, dt);
    }
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.14, 1.12);

    // 2. Banking & airspeed-dependent turning authority with realistic momentum
    const maxBank = 0.96; // ~55 degrees
    const targetRoll = -this.steerSmooth * maxBank;
    const rollResponsiveness = 4.2 + Math.min(2.0, this.airspeedMs / 40);
    this.roll = THREE.MathUtils.damp(this.roll, targetRoll, rollResponsiveness, dt);

    // Turning rate derives from bank angle + forward speed (no instant snapping)
    const speedAuthority = THREE.MathUtils.clamp(this.airspeedMs / 28, 0.45, 1.65);
    const yawRate = Math.sin(this.roll) * 0.92 * speedAuthority;
    this.yaw += yawRate * dt;

    // 3. Aerodynamics: Gravity + Lift + Quadratic Drag
    const gravity = 9.81;
    // Dive converts potential energy into forward acceleration; flare generates lift
    const diveAccel = Math.sin(this.pitch) * gravity * 1.55;
    // Lift & induced drag
    const liftFactor = Math.max(0.2, Math.cos(this.pitch));
    const dragCoeff = 0.0029 + Math.abs(this.roll) * 0.0007 + (this.pitch < 0.08 ? 0.0022 : 0);
    const dragDecel = dragCoeff * this.airspeedMs * this.airspeedMs;

    this.airspeedMs += (diveAccel - dragDecel + 2.8 * liftFactor) * dt;
    this.airspeedMs = THREE.MathUtils.clamp(this.airspeedMs, 19, 76); // ~68 km/h to 274 km/h

    // Desired flight direction vector
    this.forwardVec.set(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      -Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    );

    // Momentum-carrying velocity alignment (prevents robotic instant vector snaps)
    const targetVx = this.forwardVec.x * this.airspeedMs;
    const targetVz = this.forwardVec.z * this.airspeedMs;
    // Wingsuit always has realistic downward sink even in flat glide (~4.5 - 6 m/s minimum)
    const minSink = this.pitch < 0.1 ? 5.2 : 3.2;
    const targetVy = Math.min(this.forwardVec.y * this.airspeedMs, -minSink + Math.max(0, -this.pitch) * 6);

    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, 3.6, dt);
    this.velocity.y = THREE.MathUtils.damp(this.velocity.y, targetVy, 3.4, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, 3.6, dt);
  }

  private stepParachuteTransition(dt: number): void {
    // Dramatic opening flare: pitches body upright, slows descent & forward speed sharply
    this.pitch = THREE.MathUtils.damp(this.pitch, 0.05, 4.5, dt);
    this.roll = THREE.MathUtils.damp(this.roll, -this.steerSmooth * 0.35, 3.5, dt);
    this.yaw += Math.sin(this.roll) * 0.55 * dt;

    this.airspeedMs = THREE.MathUtils.damp(this.airspeedMs, 13.5, 2.8, dt);

    const targetVx = Math.sin(this.yaw) * this.airspeedMs;
    const targetVz = Math.cos(this.yaw) * this.airspeedMs;
    const targetVy = -5.6;

    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, 4.2, dt);
    this.velocity.y = THREE.MathUtils.damp(this.velocity.y, targetVy, 4.8, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, 4.2, dt);
  }

  private stepParachute(dt: number): void {
    // Controlled canopy flight: gentle forward glide, soft braking/flare on ArrowDown, steeper descent on ArrowUp
    const targetPitch = this.pitchSmooth > 0.1 ? 0.28 : this.pitchSmooth < -0.1 ? -0.12 : 0.06;
    this.pitch = THREE.MathUtils.damp(this.pitch, targetPitch, 3.5, dt);

    const targetRoll = -this.steerSmooth * 0.42;
    this.roll = THREE.MathUtils.damp(this.roll, targetRoll, 4.0, dt);

    // Smooth, deliberate canopy turning
    const yawRate = Math.sin(this.roll) * 1.15;
    this.yaw += yawRate * dt;

    // Forward speed ~32 km/h (flared) to ~52 km/h (tucked)
    const targetAirspeed = this.pitchSmooth > 0.1 ? 15.2 : this.pitchSmooth < -0.1 ? 8.6 : 12.2;
    this.airspeedMs = THREE.MathUtils.damp(this.airspeedMs, targetAirspeed, 3.2, dt);

    // Vertical sink rate ~3.8 m/s (flared) to ~7.5 m/s (steep turn/dive)
    const turnSinkPenalty = Math.abs(this.roll) * 2.2;
    const targetSink =
      (this.pitchSmooth > 0.1 ? 7.4 : this.pitchSmooth < -0.1 ? 3.8 : 5.1) + turnSinkPenalty;

    const targetVx = Math.sin(this.yaw) * this.airspeedMs;
    const targetVz = Math.cos(this.yaw) * this.airspeedMs;

    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, 3.8, dt);
    this.velocity.y = THREE.MathUtils.damp(this.velocity.y, -targetSink, 4.2, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, 3.8, dt);
  }

  private evaluateLanding(): LandingResult {
    const distFromTarget = Math.hypot(
      this.position.x - LANDING_PAD_CENTER.x,
      this.position.z - LANDING_PAD_CENTER.z
    );
    const horizSpeedKmh = Math.hypot(this.velocity.x, this.velocity.z) * 3.6;
    const vertSpeedMs = Math.abs(this.velocity.y);
    const crashedWithoutChute = this.flightState === 'wingsuit' && vertSpeedMs > 12;

    let quality: LandingQuality;
    let landingBonus = 0;

    if (crashedWithoutChute || vertSpeedMs > 14) {
      quality = 'ROUGH LANDING';
      landingBonus = 50;
    } else if (distFromTarget <= 14 && vertSpeedMs <= 6.2 && Math.abs(this.roll) < 0.25) {
      quality = 'PERFECT LANDING';
      landingBonus = 1000;
    } else if (distFromTarget <= 34 && vertSpeedMs <= 7.8) {
      quality = 'EXCELLENT LANDING';
      landingBonus = 650;
    } else if (distFromTarget <= 85 && vertSpeedMs <= 9.8) {
      quality = 'GOOD LANDING';
      landingBonus = 350;
    } else {
      quality = 'ROUGH LANDING';
      landingBonus = 150;
    }

    return {
      quality,
      distanceFromTarget: Math.round(distFromTarget),
      horizontalSpeedKmh: Math.round(horizSpeedKmh),
      verticalSpeedMs: Number(vertSpeedMs.toFixed(1)),
      landingBonus,
      crashedWithoutChute,
    };
  }
}
