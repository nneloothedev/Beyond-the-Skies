export type GameScreen = 'menu' | 'playing' | 'paused' | 'results';

export type GameMode = 'free_flight' | 'challenge';

export type ChallengeId =
  | 'mountain_passage'
  | 'ring_collection'
  | 'canyon_run'
  | 'precision_landing'
  | 'time_trial';

export type FlightState = 'wingsuit' | 'deploying' | 'parachute' | 'landed';

export type CameraMode = 'third_person' | 'first_person';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'epic';

export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';

export type LandingQuality =
  | 'PERFECT LANDING'
  | 'EXCELLENT LANDING'
  | 'GOOD LANDING'
  | 'ROUGH LANDING';

export type WorldId = 'alps' | 'tropical' | 'canyon' | 'frozen';

export interface WorldDefinition {
  id: WorldId;
  name: string;
  subtitle: string;
  elevationRange: string;
  unlocked: boolean;
  description: string;
}

export interface ChallengeDefinition {
  id: ChallengeId;
  title: string;
  subtitle: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  description: string;
  targetTimeSec?: number;
  checkpointCount: number;
  collectibleCount: number;
  startPos: [number, number, number];
  startYaw: number;
  landingZone: [number, number, number];
  playable: boolean;
}

export interface GearItem {
  id: string;
  category: 'wingsuit' | 'parachute' | 'helmet' | 'trail';
  name: string;
  cost: number;
  primaryColor: string;
  accentColor: string;
}

export interface GameSettings {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  graphicsQuality: GraphicsQuality;
  shadowQuality: ShadowQuality;
  showHud: boolean;
  cameraSensitivity: number; // 0.5..2.0
  preferredCameraMode: CameraMode;
}

export interface ProgressionData {
  totalPoints: number;
  spentPoints: number;
  flightsCompleted: number;
  bestScores: Record<string, number>;
  bestTimes: Record<string, number>;
  completedChallenges: ChallengeId[];
  unlockedGearIds: string[];
  equippedWingsuit: string;
  equippedParachute: string;
  equippedHelmet: string;
  equippedTrail: string;
}

export interface LandingResult {
  quality: LandingQuality;
  distanceFromTarget: number;
  horizontalSpeedKmh: number;
  verticalSpeedMs: number;
  landingBonus: number;
  crashedWithoutChute: boolean;
}

export interface FlightResultsSummary {
  mode: GameMode;
  challengeId?: ChallengeId;
  challengeTitle: string;
  finalScore: number;
  flightTimeSec: number;
  targetTimeSec?: number;
  checkpointsCompleted: number;
  totalCheckpoints: number;
  collectiblesCollected: number;
  totalCollectibles: number;
  landing: LandingResult;
  rating: 'S' | 'A' | 'B' | 'C';
  pointsEarned: number;
}

export interface HudSnapshot {
  screen: GameScreen;
  mode: GameMode;
  challengeId?: ChallengeId;
  challengeTitle: string;
  altitudeAgl: number; // Above ground level (m)
  altitudeMsl: number; // Above sea level (m)
  airspeedKmh: number;
  verticalSpeedMs: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  flightState: FlightState;
  cameraMode: CameraMode;
  score: number;
  checkpointsCompleted: number;
  totalCheckpoints: number;
  collectiblesCollected: number;
  totalCollectibles: number;
  elapsedTimeSec: number;
  targetTimeSec?: number;
  windDirectionDeg: number;
  windSpeedKts: number;
  distanceToLanding: number;
  nextTargetAngleDeg: number; // Relative to player heading (-180..180)
  nextTargetElevationDeg: number;
  nextTargetDistance: number;
  nextTargetLabel: string;
  parachuteAvailable: boolean;
  parachuteStatusText: string;
  statusBanner: string | null;
  nearLandingZone: boolean;
  webglError: string | null;
}

export const WORLDS: WorldDefinition[] = [
  {
    id: 'alps',
    name: 'THE ALPS',
    subtitle: 'Alpine Ridges & Glacial Valleys',
    elevationRange: '0m – 1,450m',
    unlocked: true,
    description:
      'Soar past snow-dusted granite peaks, carve through pine-lined canyon corridors, and follow the winding glacial river to the valley landing meadow.',
  },
  {
    id: 'tropical',
    name: 'TROPICAL PARADISE',
    subtitle: 'Emerald Atolls & Sea Cliffs',
    elevationRange: '0m – 820m',
    unlocked: false,
    description:
      'Upcoming Expansion: Volcanic sea stacks, turquoise lagoons, coastal waterfalls, and warm ocean updrafts.',
  },
  {
    id: 'canyon',
    name: 'THE CANYON',
    subtitle: 'Red Sandstone Monoliths',
    elevationRange: '0m – 1,100m',
    unlocked: false,
    description:
      'Upcoming Expansion: Sun-baked desert mesas, narrow sandstone slot canyons, and golden-hour thermals.',
  },
  {
    id: 'frozen',
    name: 'FROZEN HEIGHTS',
    subtitle: 'Arctic Spires & Icefields',
    elevationRange: '0m – 1,680m',
    unlocked: false,
    description:
      'Upcoming Expansion: Towering ice walls, blizzard-swept ridges, and aurora-lit polar basins.',
  },
];

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'mountain_passage',
    title: 'Mountain Passage',
    subtitle: 'Alpine Ridge Slalom',
    difficulty: 'Beginner',
    description:
      'Launch above the North Summit and thread eight aerial checkpoints between twin alpine peaks into the central valley.',
    targetTimeSec: 75,
    checkpointCount: 8,
    collectibleCount: 6,
    startPos: [-220, 760, -980],
    startYaw: 0.14,
    landingZone: [140, 62, 720],
    playable: true,
  },
  {
    id: 'ring_collection',
    title: 'Ring Collection',
    subtitle: 'Skyline Collector Run',
    difficulty: 'Beginner',
    description:
      'Sweep through twelve wide-arc sky rings and harvest floating energy crystals draped across the sunlit alpine ridge.',
    targetTimeSec: 95,
    checkpointCount: 12,
    collectibleCount: 10,
    startPos: [380, 820, -1040],
    startYaw: -0.28,
    landingZone: [140, 62, 720],
    playable: true,
  },
  {
    id: 'canyon_run',
    title: 'Canyon Run',
    subtitle: 'River Gorge Proximity',
    difficulty: 'Advanced',
    description:
      'Drop low into the carved river canyon and maintain disciplined banking control through nine tight gorge gates.',
    targetTimeSec: 70,
    checkpointCount: 9,
    collectibleCount: 8,
    startPos: [-360, 660, -940],
    startYaw: 0.36,
    landingZone: [140, 62, 720],
    playable: true,
  },
  {
    id: 'precision_landing',
    title: 'Precision Landing',
    subtitle: 'Bullseye Canopy Approach',
    difficulty: 'Intermediate',
    description:
      'Judge your high-altitude wingsuit glide, deploy your canopy at the optimal moment, and touch down at the heart of the meadow pad.',
    targetTimeSec: 65,
    checkpointCount: 4,
    collectibleCount: 4,
    startPos: [-40, 690, -480],
    startYaw: 0.15,
    landingZone: [140, 62, 720],
    playable: true,
  },
  {
    id: 'time_trial',
    title: 'Time Trial',
    subtitle: 'Summit to Basin Sprint',
    difficulty: 'Advanced',
    description:
      'Maximum dive velocity from the Western Glacier Spire down to the Lake Basin. Every second counts before flaring for touchdown.',
    targetTimeSec: 58,
    checkpointCount: 10,
    collectibleCount: 6,
    startPos: [120, 860, -1120],
    startYaw: 0.02,
    landingZone: [140, 62, 720],
    playable: true,
  },
];

export const GEAR_CATALOG: GearItem[] = [
  // Wingsuits
  {
    id: 'ws_alpine_amber',
    category: 'wingsuit',
    name: 'Alpine Amber',
    cost: 0,
    primaryColor: '#1e293b',
    accentColor: '#f59e0b',
  },
  {
    id: 'ws_glacier_cyan',
    category: 'wingsuit',
    name: 'Glacier Aero',
    cost: 800,
    primaryColor: '#0f172a',
    accentColor: '#38bdf8',
  },
  {
    id: 'ws_summit_crimson',
    category: 'wingsuit',
    name: 'Summit Flare',
    cost: 1800,
    primaryColor: '#27272a',
    accentColor: '#ef4444',
  },
  {
    id: 'ws_emerald_ridge',
    category: 'wingsuit',
    name: 'Pine Stealth',
    cost: 3000,
    primaryColor: '#14241e',
    accentColor: '#34d399',
  },
  // Parachutes
  {
    id: 'chute_sunrise',
    category: 'parachute',
    name: 'Sunrise Arc',
    cost: 0,
    primaryColor: '#f59e0b',
    accentColor: '#f8fafc',
  },
  {
    id: 'chute_cobalt',
    category: 'parachute',
    name: 'Cobalt Wing',
    cost: 700,
    primaryColor: '#0284c7',
    accentColor: '#e0f2fe',
  },
  {
    id: 'chute_crimson',
    category: 'parachute',
    name: 'Rescue Red',
    cost: 1600,
    primaryColor: '#dc2626',
    accentColor: '#fef2f2',
  },
  // Helmets
  {
    id: 'helm_carbon',
    category: 'helmet',
    name: 'Carbon Visor',
    cost: 0,
    primaryColor: '#1e293b',
    accentColor: '#38bdf8',
  },
  {
    id: 'helm_arctic',
    category: 'helmet',
    name: 'Arctic White',
    cost: 600,
    primaryColor: '#f1f5f9',
    accentColor: '#f59e0b',
  },
  {
    id: 'helm_gold',
    category: 'helmet',
    name: 'Solar Gold',
    cost: 2200,
    primaryColor: '#0f172a',
    accentColor: '#fbbf24',
  },
  // Trails
  {
    id: 'trail_mist',
    category: 'trail',
    name: 'Wingtip Mist',
    cost: 0,
    primaryColor: '#e2e8f0',
    accentColor: '#cbd5e1',
  },
  {
    id: 'trail_amber',
    category: 'trail',
    name: 'Amber Smoke',
    cost: 900,
    primaryColor: '#fbbf24',
    accentColor: '#f59e0b',
  },
  {
    id: 'trail_cyan',
    category: 'trail',
    name: 'Glacier Jet',
    cost: 1900,
    primaryColor: '#38bdf8',
    accentColor: '#0ea5e9',
  },
];
