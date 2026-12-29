import React from 'react';
import { Camera, Compass, Pause, RotateCcw, Wind } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface InGameHudProps {
  hud: HudSnapshot;
  showHud: boolean;
  showControlsGuide: boolean;
  onDismissControlsGuide: () => void;
  onToggleCamera: () => void;
  onDeployParachute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

function formatTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export const InGameHud: React.FC<InGameHudProps> = ({
  hud,
  showHud,
  showControlsGuide,
  onDismissControlsGuide,
  onToggleCamera,
  onDeployParachute,
  onPause,
  onRestart,
}) => {
  // Clamp waypoint indicator angle inside compass bar (-55..55 deg)
  const clampedAngle = Math.max(-55, Math.min(55, hud.nextTargetAngleDeg));
  const markerLeftPct = 50 + (clampedAngle / 55) * 44;

  if (!showHud) {
    return (
      <div className="absolute inset-0 z-10 pointer-events-none flex items-start justify-end p-5">
        <button
          onClick={onPause}
          className="pointer-events-auto flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-[#0b1420]/85 border border-white/15 rounded-md hover:border-amber-400/60 cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5" />
          <span>Pause</span>
        </button>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* Top Row: Score/Objective (Left) · Compass & Waypoint (Center) · Quick Actions (Right) */}
      <div className="grid grid-cols-3 items-start gap-4">
        {/* Top-Left: Mission, Score, Checkpoints */}
        <div className="flex flex-col gap-1.5 bg-[#0a131e]/82 border border-white/12 rounded-md px-4 py-3 max-w-xs">
          <div className="text-[11px] font-medium tracking-wider text-sky-300 uppercase truncate">
            {hud.challengeTitle}
          </div>
          <div className="flex items-baseline gap-4">
            <div>
              <div className="text-[10px] tracking-wider text-slate-400 uppercase">Score</div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums">
                {hud.score.toLocaleString()}
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[10px] tracking-wider text-slate-400 uppercase">Gates</div>
              <div className="font-mono text-lg font-medium text-amber-300 tabular-nums">
                {hud.checkpointsCompleted}/{hud.totalCheckpoints}
              </div>
            </div>
            <div>
              <div className="text-[10px] tracking-wider text-slate-400 uppercase">Crystals</div>
              <div className="font-mono text-lg font-medium text-sky-300 tabular-nums">
                {hud.collectiblesCollected}/{hud.totalCollectibles}
              </div>
            </div>
          </div>
        </div>

        {/* Top-Center: Heading Compass & Next Waypoint Bearing */}
        <div className="flex flex-col items-center">
          <div className="w-full max-w-xs bg-[#0a131e]/82 border border-white/12 rounded-md px-4 py-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 tabular-nums mb-1.5">
              <span>HDG {String(hud.headingDeg).padStart(3, '0')}°</span>
              <span className="text-amber-300 font-semibold">
                {hud.nextTargetLabel} · {hud.nextTargetDistance}m
              </span>
              <span>
                {formatTime(hud.elapsedTimeSec)}
                {hud.targetTimeSec ? ` / ${formatTime(hud.targetTimeSec)}` : ''}
              </span>
            </div>
            <div className="relative h-2 bg-slate-800/90 rounded-full overflow-hidden">
              <div className="absolute left-1/2 top-0 bottom-0 w-0.5 -translate-x-1/2 bg-white/40" />
              <div
                className="absolute top-0 bottom-0 w-2.5 -translate-x-1/2 bg-amber-400 rounded-full transition-transform duration-75"
                style={{ left: `${markerLeftPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Top-Right: Interactive Quick Buttons */}
        <div className="flex items-center justify-end gap-2 pointer-events-auto">
          <button
            onClick={onToggleCamera}
            title="Switch Camera (V)"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#0a131e]/85 border border-white/12 hover:border-sky-400/60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            <span>{hud.cameraMode === 'third_person' ? '3rd Person' : '1st Person'}</span>
            <span className="text-[10px] font-mono text-slate-400">[V]</span>
          </button>
          <button
            onClick={onRestart}
            title="Restart Flight (R)"
            className="p-2 text-slate-200 bg-[#0a131e]/85 border border-white/12 hover:border-amber-400/60 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={onPause}
            title="Pause Game (ESC)"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#0a131e]/85 border border-white/12 hover:border-amber-400/60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Pause</span>
          </button>
        </div>
      </div>

      {/* Center Status Banner (Transient Feedback) */}
      <div className="flex flex-col items-center justify-center gap-2">
        {hud.statusBanner && (
          <div className="px-5 py-2 bg-[#0a131e]/88 border border-amber-400/45 rounded-md text-xs md:text-sm font-semibold tracking-[0.18em] text-amber-300 uppercase">
            {hud.statusBanner}
          </div>
        )}
        {hud.nearLandingZone && (
          <div className="px-4 py-1.5 bg-amber-500/90 text-slate-950 rounded-md text-xs font-bold tracking-wider uppercase">
            Approaching Landing Zone — Press SPACE to Deploy Parachute
          </div>
        )}
      </div>

      {/* Bottom Row: Flight Instruments (Left) · Control Guide (Center) · Canopy & Wind (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Altitude, Airspeed, Vertical Speed */}
        <div className="flex items-center gap-5 bg-[#0a131e]/82 border border-white/12 rounded-md px-4 py-3">
          <div>
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">Altitude AGL</div>
            <div className="font-mono text-2xl font-semibold text-white tabular-nums">
              {hud.altitudeAgl}
              <span className="text-xs text-slate-400 ml-1">m</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 tabular-nums">
              MSL {hud.altitudeMsl}m
            </div>
          </div>

          <div className="h-9 w-px bg-white/10" />

          <div>
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">Airspeed</div>
            <div className="font-mono text-2xl font-semibold text-sky-300 tabular-nums">
              {hud.airspeedKmh}
              <span className="text-xs text-slate-400 ml-1">km/h</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 tabular-nums">
              V/S {hud.verticalSpeedMs > 0 ? `+${hud.verticalSpeedMs}` : hud.verticalSpeedMs} m/s
            </div>
          </div>
        </div>

        {/* Bottom-Center: Initial Controls Guide (Clean 1-line strip) */}
        {showControlsGuide && (
          <div className="hidden lg:flex items-center gap-3 px-4 py-2 bg-[#0a131e]/86 border border-white/12 rounded-md text-xs text-slate-200 pointer-events-auto">
            <span className="font-mono text-[11px]">
              <strong className="text-amber-300">↑</strong> Dive
              <span className="mx-2 text-slate-500">·</span>
              <strong className="text-amber-300">↓</strong> Pull Up
              <span className="mx-2 text-slate-500">·</span>
              <strong className="text-amber-300">← →</strong> Steer
              <span className="mx-2 text-slate-500">·</span>
              <strong className="text-sky-300">SPACE</strong> Parachute
              <span className="mx-2 text-slate-500">·</span>
              <strong className="text-sky-300">V</strong> Camera
            </span>
            <button
              onClick={onDismissControlsGuide}
              className="text-[11px] text-slate-400 hover:text-white ml-1 cursor-pointer"
            >
              Hide
            </button>
          </div>
        )}

        {/* Bottom-Right: Flight State, Parachute Deployment & Wind */}
        <div className="flex items-center gap-4 bg-[#0a131e]/82 border border-white/12 rounded-md px-4 py-3">
          <div className="flex flex-col items-end">
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-300 tabular-nums">
              <Wind className="w-3.5 h-3.5 text-sky-400" />
              <span>
                {hud.windDirectionDeg}° · {hud.windSpeedKts} kts
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
              <Compass className="w-3.5 h-3.5 text-amber-400" />
              <span>PAD {hud.distanceToLanding}m</span>
            </div>
          </div>

          <div className="h-9 w-px bg-white/10" />

          <div className="flex flex-col items-end gap-1 pointer-events-auto">
            <span className="text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
              {hud.flightState === 'wingsuit'
                ? 'WINGSUIT FLIGHT'
                : hud.flightState === 'deploying'
                ? 'OPENING CANOPY'
                : hud.flightState === 'parachute'
                ? 'PARACHUTE GLIDE'
                : 'LANDED'}
            </span>
            <button
              onClick={onDeployParachute}
              disabled={!hud.parachuteAvailable}
              className={`px-3 py-1.5 text-[11px] font-mono font-semibold rounded border transition-colors whitespace-nowrap ${
                hud.parachuteAvailable
                  ? 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-300 cursor-pointer'
                  : 'bg-slate-800/80 text-slate-400 border-white/10 cursor-default'
              }`}
            >
              {hud.parachuteStatusText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
