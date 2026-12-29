import { ChallengeId, GameSettings, GEAR_CATALOG, ProgressionData } from './types';

const SETTINGS_KEY = 'btc_settings_v1';
const PROGRESSION_KEY = 'btc_progression_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  musicVolume: 0.55,
  sfxVolume: 0.85,
  graphicsQuality: 'high',
  shadowQuality: 'medium',
  showHud: true,
  cameraSensitivity: 1.0,
  preferredCameraMode: 'third_person',
};

export const DEFAULT_PROGRESSION: ProgressionData = {
  totalPoints: 0,
  spentPoints: 0,
  flightsCompleted: 0,
  bestScores: {},
  bestTimes: {},
  completedChallenges: [],
  unlockedGearIds: ['ws_alpine_amber', 'chute_sunrise', 'helm_carbon', 'trail_mist'],
  equippedWingsuit: 'ws_alpine_amber',
  equippedParachute: 'chute_sunrise',
  equippedHelmet: 'helm_carbon',
  equippedTrail: 'trail_mist',
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function loadProgression(): ProgressionData {
  try {
    const raw = localStorage.getItem(PROGRESSION_KEY);
    if (!raw) return { ...DEFAULT_PROGRESSION };
    const parsed = JSON.parse(raw) as Partial<ProgressionData>;
    return {
      ...DEFAULT_PROGRESSION,
      ...parsed,
      bestScores: parsed.bestScores ?? {},
      bestTimes: parsed.bestTimes ?? {},
      completedChallenges: parsed.completedChallenges ?? [],
      unlockedGearIds: Array.from(
        new Set([...DEFAULT_PROGRESSION.unlockedGearIds, ...(parsed.unlockedGearIds ?? [])])
      ),
    };
  } catch {
    return { ...DEFAULT_PROGRESSION };
  }
}

export function saveProgression(data: ProgressionData): void {
  try {
    localStorage.setItem(PROGRESSION_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

export function getAvailablePoints(prog: ProgressionData): number {
  return Math.max(0, prog.totalPoints - prog.spentPoints);
}

export function recordFlightCompletion(
  current: ProgressionData,
  key: string,
  score: number,
  timeSec: number,
  challengeId?: ChallengeId,
  challengeCompleted?: boolean
): ProgressionData {
  const next: ProgressionData = {
    ...current,
    totalPoints: current.totalPoints + Math.max(0, Math.round(score)),
    flightsCompleted: current.flightsCompleted + 1,
    bestScores: {
      ...current.bestScores,
      [key]: Math.max(current.bestScores[key] ?? 0, Math.round(score)),
    },
    bestTimes: {
      ...current.bestTimes,
    },
    completedChallenges: [...current.completedChallenges],
  };

  if (challengeId && challengeCompleted) {
    if (!next.completedChallenges.includes(challengeId)) {
      next.completedChallenges.push(challengeId);
    }
    const prevBestTime = next.bestTimes[challengeId];
    if (prevBestTime === undefined || timeSec < prevBestTime) {
      next.bestTimes[challengeId] = Number(timeSec.toFixed(2));
    }
  }

  saveProgression(next);
  return next;
}

export function unlockAndEquipGear(
  current: ProgressionData,
  gearId: string
): ProgressionData {
  const item = GEAR_CATALOG.find((g) => g.id === gearId);
  if (!item) return current;

  const isUnlocked = current.unlockedGearIds.includes(gearId);
  const available = getAvailablePoints(current);

  if (!isUnlocked && available < item.cost) {
    return current;
  }

  const next: ProgressionData = {
    ...current,
    spentPoints: isUnlocked ? current.spentPoints : current.spentPoints + item.cost,
    unlockedGearIds: isUnlocked
      ? current.unlockedGearIds
      : [...current.unlockedGearIds, gearId],
  };

  if (item.category === 'wingsuit') next.equippedWingsuit = gearId;
  if (item.category === 'parachute') next.equippedParachute = gearId;
  if (item.category === 'helmet') next.equippedHelmet = gearId;
  if (item.category === 'trail') next.equippedTrail = gearId;

  saveProgression(next);
  return next;
}
