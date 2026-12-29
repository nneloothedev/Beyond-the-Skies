import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AudioManager } from './audio/AudioManager';
import { CameraController } from './camera/CameraController';
import { ChallengeManager } from './missions/ChallengeManager';
import { FlightPhysics } from './physics/FlightPhysics';
import { SkydiverModel } from './player/SkydiverModel';
import {
  CameraMode,
  ChallengeId,
  FlightResultsSummary,
  GameMode,
  GameScreen,
  GameSettings,
  HudSnapshot,
  LandingResult,
  ProgressionData,
} from './types';
import { AlpsWorldHandle, buildAlpsEnvironment } from './world/AlpsEnvironment';
import { getAlpsTerrainHeight, LANDING_PAD_CENTER, WATER_LEVEL } from './world/noise';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onScreenChange: (screen: GameScreen) => void;
  onFlightComplete: (summary: FlightResultsSummary) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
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

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly audio: AudioManager;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private alpsWorld!: AlpsWorldHandle;
  private skydiver!: SkydiverModel;
  private physics = new FlightPhysics();
  private camController = new CameraController();
  private challengeMgr = new ChallengeManager();

  // Airspeed wind-streak particles around player
  private windStreaks!: THREE.LineSegments;
  private windStreakPositions!: Float32Array;
  private readonly streakCount = 44;

  private settings: GameSettings;
  private progression: ProgressionData;

  private screen: GameScreen = 'menu';
  private mode: GameMode = 'free_flight';
  private challengeId: ChallengeId | undefined = undefined;
  private challengeTitle = 'Free Flight — The Alps';
  private targetTimeSec: number | undefined = undefined;

  private score = 0;
  private elapsedMissionSec = 0;
  private totalWorldElapsed = 0;
  private statusBanner: string | null = null;
  private bannerTimer = 0;
  private steadyFlightScoreAccum = 0;

  private heldKeys = new Set<string>();
  private isSoftwareGl = false;
  private frameId = 0;
  private isDisposed = false;
  private lastTimestamp = 0;
  private hudEmitTimer = 0;
  private webglError: string | null = null;

  // Scratch vectors (zero GC in loop)
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpPlayerFwd = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    settings: GameSettings,
    progression: ProgressionData,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = settings;
    this.progression = progression;
    this.callbacks = callbacks;
    this.audio = new AudioManager(settings);

    this.initScene();
    this.bindEvents();
    this.startLoop();
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareWebGL();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL rendering is unavailable in this browser environment.';
      this.emitHud(true);
      return;
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyRendererQuality();

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8e0f0');
    this.scene.fog = new THREE.FogExp2('#cde2ef', 0.00042);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 6500);

    // Mandatory studio/outdoor environment reflection via PMREM + RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmremGenerator.dispose();

    // Warm/cool 3-point outdoor alpine lighting rig
    this.hemiLight = new THREE.HemisphereLight('#9bd0ff', '#5b4b3a', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff1d6', 1.85);
    this.sunLight.position.set(650, 920, -680);
    this.sunLight.castShadow = !this.isSoftwareGl && this.settings.shadowQuality !== 'off';
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.updateShadowFrustumSize();
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#a5d8ff', 0.45);
    this.rimLight.position.set(-520, 320, 620);
    this.scene.add(this.rimLight);

    // Build Alps World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.alpsWorld = buildAlpsEnvironment(this.settings.graphicsQuality, maxAniso);
    this.scene.add(this.alpsWorld.group);

    // Build Skydiver & Trails
    this.skydiver = new SkydiverModel(this.progression);
    this.skydiver.root.visible = false;
    this.scene.add(this.skydiver.root);
    this.scene.add(this.skydiver.getTrailObject());

    // Challenge & Checkpoints root
    this.scene.add(this.challengeMgr.root);

    // Subtle wind speed streaks
    this.initWindStreaks();

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud(true);
  }

  private initWindStreaks(): void {
    const geo = new THREE.BufferGeometry();
    this.windStreakPositions = new Float32Array(this.streakCount * 2 * 3);
    for (let i = 0; i < this.streakCount; i++) {
      const x = (Math.random() - 0.5) * 28;
      const y = (Math.random() - 0.5) * 18;
      const z = (Math.random() - 0.5) * 32;
      const idx = i * 6;
      this.windStreakPositions[idx] = x;
      this.windStreakPositions[idx + 1] = y;
      this.windStreakPositions[idx + 2] = z;
      this.windStreakPositions[idx + 3] = x;
      this.windStreakPositions[idx + 4] = y;
      this.windStreakPositions[idx + 5] = z - 2.4;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.windStreakPositions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.25,
    });
    this.windStreaks = new THREE.LineSegments(geo, mat);
    this.windStreaks.visible = false;
    this.scene.add(this.windStreaks);
  }

  private applyRendererQuality(): void {
    if (!this.renderer) return;
    const allowShadows = !this.isSoftwareGl && this.settings.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = allowShadows;

    if (this.sunLight) {
      this.sunLight.castShadow = allowShadows;
      const mapSize =
        this.settings.shadowQuality === 'high'
          ? 2048
          : this.settings.shadowQuality === 'medium'
          ? 1024
          : 512;
      if (this.sunLight.shadow.mapSize.width !== mapSize) {
        this.sunLight.shadow.mapSize.set(mapSize, mapSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    if (this.scene?.fog instanceof THREE.FogExp2) {
      const density =
        this.settings.graphicsQuality === 'low'
          ? 0.00056
          : this.settings.graphicsQuality === 'medium'
          ? 0.00048
          : 0.00038;
      this.scene.fog.density = density;
    }
  }

  private updateShadowFrustumSize(): void {
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 1800;
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  // --- Public Controls from React UI ---

  public startGame(mode: GameMode, challengeId?: ChallengeId): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.heldKeys.clear();

    this.mode = mode;
    this.challengeId = challengeId;

    const mission = this.challengeMgr.setupMission(mode, challengeId);
    this.challengeTitle = mission.challengeDef
      ? mission.challengeDef.title
      : 'Free Flight — The Alps';
    this.targetTimeSec = mission.challengeDef?.targetTimeSec;

    this.physics.reset(mission.startPos, mission.startYaw);
    this.skydiver.root.visible = true;
    this.skydiver.clearTrails();
    this.skydiver.root.position.copy(this.physics.position);
    this.skydiver.root.rotation.set(0, this.physics.yaw, 0);

    this.camController.setMode(this.settings.preferredCameraMode, this.skydiver);
    this.camController.snapToPlayer(this.camera, this.physics);

    this.score = 0;
    this.elapsedMissionSec = 0;
    this.steadyFlightScoreAccum = 0;
    this.screen = 'playing';
    this.showBanner(
      mission.challengeDef ? `${mission.challengeDef.title.toUpperCase()} — LAUNCH` : 'FREE FLIGHT — THE ALPS',
      2.8
    );

    this.audio.startAmbientMusic(false);
    this.callbacks.onScreenChange('playing');
    this.emitHud(true);
  }

  public restartFlight(): void {
    if (this.screen === 'menu') return;
    this.startGame(this.mode, this.challengeId);
  }

  public pauseGame(): void {
    if (this.screen !== 'playing') return;
    this.heldKeys.clear();
    this.screen = 'paused';
    this.audio.updateWind(0, this.physics.flightState, false);
    this.audio.playUiClick();
    this.callbacks.onScreenChange('paused');
    this.emitHud(true);
  }

  public resumeGame(): void {
    if (this.screen !== 'paused') return;
    this.heldKeys.clear();
    this.screen = 'playing';
    this.lastTimestamp = performance.now();
    this.audio.playUiClick();
    this.callbacks.onScreenChange('playing');
    this.emitHud(true);
  }

  public returnToMenu(): void {
    this.heldKeys.clear();
    this.screen = 'menu';
    this.skydiver.root.visible = false;
    this.windStreaks.visible = false;
    this.audio.updateWind(0, 'wingsuit', false);
    this.audio.startAmbientMusic(true);
    this.audio.playUiClick();
    this.callbacks.onScreenChange('menu');
    this.emitHud(true);
  }

  public toggleCameraPerspective(): void {
    if (this.screen !== 'playing') return;
    const nextMode: CameraMode = this.camController.toggleMode(this.skydiver);
    this.audio.playUiClick();
    this.showBanner(
      nextMode === 'first_person' ? 'FIRST-PERSON VISOR' : 'THIRD-PERSON CAMERA',
      1.5
    );
    this.emitHud(true);
  }

  public deployParachuteAction(): void {
    if (this.screen !== 'playing') return;
    const check = this.physics.canDeployParachute();
    if (!check.ok) {
      this.showBanner(check.reason.toUpperCase(), 1.8);
      return;
    }
    if (this.physics.triggerParachute()) {
      this.audio.playParachuteDeploy();
      this.showBanner('CANOPY DEPLOYED — STEER TOWARD LANDING PAD', 2.6);
      this.emitHud(true);
    }
  }

  public updateSettings(next: GameSettings): void {
    const qualityChanged = next.graphicsQuality !== this.settings.graphicsQuality;
    const shadowChanged = next.shadowQuality !== this.settings.shadowQuality;
    this.settings = next;
    this.audio.updateSettings(next);

    if (qualityChanged && this.alpsWorld) {
      this.alpsWorld.rebuildForQuality(next.graphicsQuality);
    }
    if (qualityChanged || shadowChanged) {
      this.applyRendererQuality();
    }
  }

  public updateProgression(next: ProgressionData): void {
    this.progression = next;
    if (this.skydiver) {
      this.skydiver.applyGear(next);
    }
  }

  public playUiSound(): void {
    this.audio.playUiClick();
  }

  private showBanner(text: string, durationSec: number): void {
    this.statusBanner = text;
    this.bannerTimer = durationSec;
  }

  // --- Events & Input Handling ---

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    if (this.screen === 'menu' && e.code === 'Enter') {
      // Allow Enter on menu to launch quick play
      return;
    }

    const isArrow =
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight';

    if (this.screen === 'playing' && (isArrow || e.code === 'Space')) {
      e.preventDefault();
    }

    if (e.repeat) return;

    if (e.code === 'Escape') {
      if (this.screen === 'playing') this.pauseGame();
      else if (this.screen === 'paused') this.resumeGame();
      return;
    }

    if (this.screen !== 'playing') return;

    if (isArrow) {
      this.heldKeys.add(e.code);
    } else if (e.code === 'Space') {
      this.deployParachuteAction();
    } else if (e.code === 'KeyV') {
      this.toggleCameraPerspective();
    } else if (e.code === 'KeyR') {
      this.restartFlight();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.heldKeys.clear();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.heldKeys.clear();
      if (this.screen === 'playing') {
        this.pauseGame();
      }
    }
  };

  private onResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglError = 'Graphics context paused. Attempting recovery...';
    this.emitHud(true);
  };

  private onContextRestored = (): void => {
    this.webglError = null;
    this.emitHud(true);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('resize', this.onResize);
    if (this.renderer?.domElement) {
      this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    }
  }

  // --- Main Animation Loop ---

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = () => {
      if (this.isDisposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt);

      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl && this.renderer) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    if (!this.scene || !this.alpsWorld) return;

    if (this.screen !== 'paused') {
      this.totalWorldElapsed += dt;
      this.alpsWorld.update(this.totalWorldElapsed, dt);
    }

    if (this.screen === 'menu') {
      this.camController.updateMenuShowcase(this.camera, this.totalWorldElapsed, dt);
      return;
    }

    if (this.screen === 'paused') {
      return;
    }

    // Active flight or results settling
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.statusBanner = null;
      }
    }

    if (this.screen === 'playing') {
      if (this.physics.flightState !== 'landed') {
        this.elapsedMissionSec += dt;
      }

      const input = {
        pitchDown: this.heldKeys.has('ArrowUp'),
        pitchUp: this.heldKeys.has('ArrowDown'),
        steerLeft: this.heldKeys.has('ArrowLeft'),
        steerRight: this.heldKeys.has('ArrowRight'),
      };

      const { landedNow } = this.physics.step(dt, input);

      // Update skydiver mesh transform & animations
      this.skydiver.root.position.copy(this.physics.position);
      this.skydiver.root.rotation.set(0, this.physics.yaw, 0);
      const airspeedKmh = this.physics.airspeedMs * 3.6;

      this.skydiver.updatePose(
        dt,
        this.totalWorldElapsed,
        this.physics.flightState,
        this.physics.deployProgress,
        this.physics.pitch,
        this.physics.roll,
        this.physics.steerSmooth,
        airspeedKmh
      );

      // Keep shadow frustum centered near player
      this.sunLight.position.set(
        this.physics.position.x + 280,
        this.physics.position.y + 420,
        this.physics.position.z - 260
      );
      this.sunLight.target.position.copy(this.physics.position);

      // Checkpoints & Collectibles
      const { checkpointHit, collectibleHit } = this.challengeMgr.update(
        this.physics.position,
        this.totalWorldElapsed
      );

      if (checkpointHit !== null) {
        const speedBonus = Math.round(airspeedKmh * 1.2);
        const pts = 250 + speedBonus;
        this.score += pts;
        this.audio.playCheckpoint(checkpointHit);
        this.showBanner(`CHECKPOINT ${checkpointHit} CLEARED +${pts}`, 1.6);
      }

      if (collectibleHit) {
        this.score += 150;
        this.audio.playCollectible();
        this.showBanner('SKY CRYSTAL COLLECTED +150', 1.4);
      }

      // Controlled flight steady bonus
      if (this.physics.flightState === 'wingsuit' && airspeedKmh > 125) {
        this.steadyFlightScoreAccum += dt * 18;
        if (this.steadyFlightScoreAccum >= 10) {
          const whole = Math.floor(this.steadyFlightScoreAccum);
          this.score += whole;
          this.steadyFlightScoreAccum -= whole;
        }
      }

      // Wind speed streaks around player during high-speed flight
      this.updateWindStreaks(dt, airspeedKmh);

      // Update camera & audio
      this.camController.updateFlightCamera(
        this.camera,
        this.physics,
        this.skydiver,
        this.settings.cameraSensitivity,
        dt
      );
      this.audio.updateWind(airspeedKmh, this.physics.flightState, true);

      // Landing completion
      if (landedNow) {
        this.handleLanding(landedNow);
      }

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.05) {
        this.hudEmitTimer = 0;
        this.emitHud(false);
      }
    } else if (this.screen === 'results') {
      // Gently orbit landed skydiver
      this.skydiver.updatePose(
        dt,
        this.totalWorldElapsed,
        'landed',
        1,
        0,
        0,
        0,
        0
      );
      this.camController.updateFlightCamera(
        this.camera,
        this.physics,
        this.skydiver,
        this.settings.cameraSensitivity,
        dt
      );
    }
  }

  private updateWindStreaks(dt: number, airspeedKmh: number): void {
    const show = this.physics.flightState === 'wingsuit' && airspeedKmh > 105;
    this.windStreaks.visible = show;
    if (!show) return;

    this.windStreaks.position.copy(this.physics.position);
    this.windStreaks.rotation.set(0, this.physics.yaw, 0);

    const speed = (airspeedKmh / 140) * 52;
    for (let i = 0; i < this.streakCount; i++) {
      const idx = i * 6;
      this.windStreakPositions[idx + 2] -= speed * dt;
      this.windStreakPositions[idx + 5] -= speed * dt;
      if (this.windStreakPositions[idx + 2] < -18) {
        const x = (Math.random() - 0.5) * 24;
        const y = (Math.random() - 0.5) * 16;
        const z = 14 + Math.random() * 10;
        this.windStreakPositions[idx] = x;
        this.windStreakPositions[idx + 1] = y;
        this.windStreakPositions[idx + 2] = z;
        this.windStreakPositions[idx + 3] = x;
        this.windStreakPositions[idx + 4] = y;
        this.windStreakPositions[idx + 5] = z - 2.6;
      }
    }
    this.windStreaks.geometry.attributes.position.needsUpdate = true;
  }

  private handleLanding(landing: LandingResult): void {
    this.heldKeys.clear();
    this.audio.updateWind(0, 'landed', false);
    this.audio.playLanding(landing.quality, landing.crashedWithoutChute);

    const progress = this.challengeMgr.getProgress();
    const challengeBonus =
      this.mode === 'challenge' &&
      progress.checkpointsCompleted === progress.totalCheckpoints &&
      !landing.crashedWithoutChute
        ? 500
        : 0;

    const timeBonus =
      challengeBonus > 0 &&
      this.targetTimeSec &&
      this.elapsedMissionSec <= this.targetTimeSec
        ? Math.round((this.targetTimeSec - this.elapsedMissionSec) * 15)
        : 0;

    const finalScore = Math.max(
      0,
      this.score + landing.landingBonus + challengeBonus + timeBonus
    );

    const cpRatio =
      progress.totalCheckpoints > 0
        ? progress.checkpointsCompleted / progress.totalCheckpoints
        : 1;

    let rating: 'S' | 'A' | 'B' | 'C' = 'C';
    if (!landing.crashedWithoutChute) {
      if (cpRatio >= 1 && (landing.quality === 'PERFECT LANDING' || landing.quality === 'EXCELLENT LANDING')) {
        rating = 'S';
      } else if (cpRatio >= 0.75 && landing.quality !== 'ROUGH LANDING') {
        rating = 'A';
      } else if (cpRatio >= 0.4) {
        rating = 'B';
      }
    }

    const summary: FlightResultsSummary = {
      mode: this.mode,
      challengeId: this.challengeId,
      challengeTitle: this.challengeTitle,
      finalScore,
      flightTimeSec: Number(this.elapsedMissionSec.toFixed(1)),
      targetTimeSec: this.targetTimeSec,
      checkpointsCompleted: progress.checkpointsCompleted,
      totalCheckpoints: progress.totalCheckpoints,
      collectiblesCollected: progress.collectiblesCollected,
      totalCollectibles: progress.totalCollectibles,
      landing,
      rating,
      pointsEarned: finalScore,
    };

    this.score = finalScore;
    this.screen = 'results';
    this.emitHud(true);
    this.callbacks.onScreenChange('results');
    this.callbacks.onFlightComplete(summary);
  }

  private emitHud(force: boolean): void {
    const groundY = Math.max(
      WATER_LEVEL,
      getAlpsTerrainHeight(this.physics.position.x, this.physics.position.z)
    );
    const agl = Math.max(0, Math.round(this.physics.position.y - groundY));
    const msl = Math.max(0, Math.round(this.physics.position.y));
    const airspeedKmh = Math.round(this.physics.airspeedMs * 3.6);
    const verticalSpeedMs = Number(this.physics.velocity.y.toFixed(1));

    // Convert Three.js yaw (0 = +Z South) to compass degrees (0 = North, 180 = South)
    const compassRad = Math.atan2(-Math.sin(this.physics.yaw), -Math.cos(this.physics.yaw));
    const headingDeg = ((Math.round((compassRad * 180) / Math.PI) % 360) + 360) % 360;

    const prog = this.challengeMgr.getProgress();
    this.tmpDir.subVectors(prog.nextTarget, this.physics.position);
    const nextDist = Math.round(this.tmpDir.length());

    const horizDist = Math.max(1, Math.hypot(this.tmpDir.x, this.tmpDir.z));
    const nextTargetElevationDeg = Math.round((Math.atan2(this.tmpDir.y, horizDist) * 180) / Math.PI);

    this.tmpPlayerFwd.set(Math.sin(this.physics.yaw), 0, Math.cos(this.physics.yaw));
    const targetFlatX = this.tmpDir.x / horizDist;
    const targetFlatZ = this.tmpDir.z / horizDist;
    const dot = THREE.MathUtils.clamp(
      this.tmpPlayerFwd.x * targetFlatX + this.tmpPlayerFwd.z * targetFlatZ,
      -1,
      1
    );
    const cross = this.tmpPlayerFwd.x * targetFlatZ - this.tmpPlayerFwd.z * targetFlatX;
    // Positive = target is to the right of heading, Negative = to the left
    const nextTargetAngleDeg = Math.round((Math.atan2(cross, dot) * 180) / Math.PI);

    const distLanding = Math.round(
      Math.hypot(
        this.physics.position.x - LANDING_PAD_CENTER.x,
        this.physics.position.z - LANDING_PAD_CENTER.z
      )
    );

    const chuteCheck = this.physics.canDeployParachute();
    let parachuteStatusText = 'SPACE: DEPLOY CANOPY';
    if (this.physics.flightState === 'deploying') parachuteStatusText = 'CANOPY OPENING';
    else if (this.physics.flightState === 'parachute') parachuteStatusText = 'CANOPY OPEN';
    else if (this.physics.flightState === 'landed') parachuteStatusText = 'TOUCHDOWN';
    else if (!chuteCheck.ok) parachuteStatusText = chuteCheck.reason.toUpperCase();

    if (!force && this.isDisposed) return;

    this.callbacks.onHudUpdate({
      screen: this.screen,
      mode: this.mode,
      challengeId: this.challengeId,
      challengeTitle: this.challengeTitle,
      altitudeAgl: agl,
      altitudeMsl: msl,
      airspeedKmh,
      verticalSpeedMs,
      headingDeg,
      pitchDeg: Math.round((this.physics.pitch * 180) / Math.PI),
      rollDeg: Math.round((this.physics.roll * 180) / Math.PI),
      flightState: this.physics.flightState,
      cameraMode: this.camController.mode,
      score: this.score,
      checkpointsCompleted: prog.checkpointsCompleted,
      totalCheckpoints: prog.totalCheckpoints,
      collectiblesCollected: prog.collectiblesCollected,
      totalCollectibles: prog.totalCollectibles,
      elapsedTimeSec: Number(this.elapsedMissionSec.toFixed(1)),
      targetTimeSec: this.targetTimeSec,
      windDirectionDeg: this.physics.windDirectionDeg,
      windSpeedKts: Math.round(this.physics.windSpeedMs * 1.94384),
      distanceToLanding: distLanding,
      nextTargetAngleDeg,
      nextTargetElevationDeg,
      nextTargetDistance: nextDist,
      nextTargetLabel: prog.nextTargetLabel,
      parachuteAvailable: chuteCheck.ok,
      parachuteStatusText,
      statusBanner: this.statusBanner,
      nearLandingZone: distLanding < 260 && agl < 190 && this.physics.flightState === 'wingsuit',
      webglError: this.webglError,
    });
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('resize', this.onResize);

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    }

    this.alpsWorld?.dispose();
    this.skydiver?.dispose();
    this.challengeMgr?.dispose();
    this.windStreaks?.geometry.dispose();
    (this.windStreaks?.material as THREE.Material | undefined)?.dispose();
    this.envRT?.dispose();
    this.audio.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
