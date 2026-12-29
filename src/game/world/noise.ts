/**
 * Deterministic 2D noise and Alps terrain heightfield math.
 * Pure functions shared identically by mesh generation, object placement,
 * mission routing, and real-time collision/landing detection.
 */

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fz;
}

export function fbm2D(x: number, z: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

export function ridgedNoise2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.55;
  let freq = 1;
  let weight = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(valueNoise2D(x * freq, z * freq) * 2 - 1);
    n = n * n * weight;
    weight = Math.min(1, Math.max(0.2, n * 1.4));
    value += n * amp;
    freq *= 2.12;
    amp *= 0.5;
  }
  return value;
}

/**
 * Winding centerline of the alpine river & canyon corridor.
 */
export function getRiverCenterX(z: number): number {
  return Math.sin(z * 0.0022) * 180 - Math.cos(z * 0.0011) * 75;
}

export const LANDING_PAD_CENTER = { x: 140, y: 62, z: 720 };
export const WATER_LEVEL = 44;

/**
 * Master heightfield for THE ALPS (returns elevation in meters).
 * Playable valley runs from Z = -1400 (high peaks) to Z = +1200 (alpine basin).
 */
export function getAlpsTerrainHeight(x: number, z: number): number {
  // North-to-South alpine slope (higher in the north -Z, opening to basin in +Z)
  const northSlope = Math.max(0, (-z + 400) * 0.14);

  // Ridged mountain ranges + organic FBM undulation
  const macroRidge = ridgedNoise2D(x * 0.00085 + 3.1, z * 0.00085 - 1.7, 4) * 520;
  const midDetail = fbm2D(x * 0.0028 + 11.4, z * 0.0028 + 5.2, 4) * 95;
  const fineCrags = ridgedNoise2D(x * 0.009, z * 0.009, 2) * 24;

  let h = 56 + northSlope + macroRidge + midDetail + fineCrags;

  // Dramatic twin perimeter ridges framing the playable valley (natural outdoor walls)
  const riverX = getRiverCenterX(z);
  const distFromRiver = Math.abs(x - riverX);

  // Carve main alpine valley & narrow canyon corridor
  const canyonWidth = z < 100 ? 155 : 230;
  const valleyMask = Math.exp(-Math.pow(distFromRiver / canyonWidth, 2));
  const riverFloor = WATER_LEVEL + 6 + Math.max(0, (-z + 200) * 0.035);
  h = h * (1 - valleyMask * 0.78) + riverFloor * (valleyMask * 0.78);

  // Deepen actual riverbed channel
  const riverChannelMask = Math.exp(-Math.pow(distFromRiver / 38, 2));
  h -= riverChannelMask * 14;

  // Raise towering framing peaks on East & West flanks + Far North/South horizon
  const lateralWall = Math.pow(Math.max(0, (Math.abs(x) - 520) / 900), 1.55) * 620;
  const northPeaks = Math.pow(Math.max(0, (-z - 700) / 900), 1.5) * 540;
  const southRim = Math.pow(Math.max(0, (z - 1150) / 800), 1.6) * 440;
  h += lateralWall + northPeaks + southRim;

  // Smoothly flatten designated Valley Landing Zone meadow at (140, 62, 720)
  const dxPad = x - LANDING_PAD_CENTER.x;
  const dzPad = z - LANDING_PAD_CENTER.z;
  const distPad = Math.hypot(dxPad, dzPad);
  if (distPad < 190) {
    const t = smoothstep(Math.max(0, Math.min(1, 1 - (distPad - 55) / 135)));
    h = h * (1 - t) + LANDING_PAD_CENTER.y * t;
  }

  // Smooth alpine lake basin west of the landing pad
  const dxLake = x - (LANDING_PAD_CENTER.x - 240);
  const dzLake = z - (LANDING_PAD_CENTER.z + 40);
  const distLake = Math.hypot(dxLake, dzLake);
  if (distLake < 260) {
    const t = smoothstep(Math.max(0, Math.min(1, 1 - (distLake - 90) / 170)));
    h = h * (1 - t) + (WATER_LEVEL - 10) * t;
  }

  return h;
}

/**
 * Finite-difference surface normal slope check (0 = flat, 1 = vertical cliff).
 */
export function getAlpsSlope(x: number, z: number): number {
  const eps = 4;
  const hL = getAlpsTerrainHeight(x - eps, z);
  const hR = getAlpsTerrainHeight(x + eps, z);
  const hD = getAlpsTerrainHeight(x, z - eps);
  const hU = getAlpsTerrainHeight(x, z + eps);
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  const grad = Math.hypot(dx, dz);
  return grad / Math.sqrt(1 + grad * grad);
}
