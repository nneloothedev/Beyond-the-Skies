import React from 'react';
import { Award, Compass, Mountain, Play, Settings, Shield, Sliders, Wind } from 'lucide-react';
import { getAvailablePoints } from '../game/settingsStore';
import { ProgressionData, WORLDS, WorldId } from '../game/types';

interface MainMenuProps {
  progression: ProgressionData;
  selectedWorld: WorldId;
  onSelectWorld: (id: WorldId) => void;
  onQuickPlay: () => void;
  onFreeFlight: () => void;
  onOpenChallenges: () => void;
  onOpenGear: () => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  progression,
  selectedWorld,
  onSelectWorld,
  onQuickPlay,
  onFreeFlight,
  onOpenChallenges,
  onOpenGear,
  onOpenSettings,
  onOpenAbout,
}) => {
  const availablePts = getAvailablePoints(progression);
  const currentWorld = WORLDS.find((w) => w.id === selectedWorld) ?? WORLDS[0];

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Measured atmospheric left scrim so live 3D Alps shine on right */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#070f18]/88 via-[#070f18]/45 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#070f18]/85 to-transparent pointer-events-none" />

      {/* Top Strip: Subtle career summary */}
      <div className="relative z-10 flex items-center justify-between px-8 pt-7 pointer-events-auto">
        <div className="flex items-center gap-3 text-xs font-medium tracking-wider text-slate-300">
          <Mountain className="w-4 h-4 text-amber-400" />
          <span>THE ALPS EDITION</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="tabular-nums text-slate-200">{progression.flightsCompleted} FLIGHTS</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="tabular-nums text-amber-400">{availablePts.toLocaleString()} PTS</span>
        </div>

        <button
          onClick={onOpenSettings}
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0b1420]/85 border border-white/15 rounded-md hover:border-amber-400/60 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Settings</span>
        </button>
      </div>

      {/* Main Left Hero & Navigation Column */}
      <div className="relative z-10 flex flex-col items-start px-8 md:px-14 max-w-2xl pointer-events-auto">
        {/* Bespoke inline SVG wingsuit emblem */}
        <svg
          width="54"
          height="26"
          viewBox="0 0 54 26"
          fill="none"
          aria-hidden="true"
          className="mb-3 text-amber-400"
        >
          <path
            d="M27 4L51 15L35 17L27 23L19 17L3 15L27 4Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M27 4V23" stroke="#38BDF8" strokeWidth="1.5" />
        </svg>

        <h1
          className="font-display text-6xl md:text-7xl font-bold tracking-tight text-white leading-[0.95] uppercase"
          style={{ textWrap: 'balance' }}
        >
          BEYOND THE CLOUDS
        </h1>
        <p className="mt-2.5 text-sm md:text-base font-medium tracking-[0.22em] text-sky-200/90 uppercase">
          FIND YOUR FREEDOM ABOVE THE WORLD.
        </p>

        {/* Primary Menu Actions */}
        <div className="mt-8 flex flex-col gap-2.5 w-full max-w-xs">
          <button
            onClick={onQuickPlay}
            className="flex items-center justify-between px-5 py-3.5 text-sm font-semibold tracking-wider text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer uppercase"
          >
            <span className="flex items-center gap-2.5">
              <Play className="w-4 h-4 fill-current" />
              <span>Play</span>
            </span>
            <span className="text-[11px] font-mono opacity-80">ENTER</span>
          </button>

          <button
            onClick={onFreeFlight}
            className="flex items-center justify-between px-5 py-3 text-sm font-medium tracking-wider text-slate-100 bg-[#0d1826]/90 hover:bg-[#142438] border border-white/15 hover:border-sky-400/50 rounded-md transition-colors cursor-pointer uppercase"
          >
            <span className="flex items-center gap-2.5">
              <Wind className="w-4 h-4 text-sky-400" />
              <span>Free Flight</span>
            </span>
            <span className="text-[11px] text-slate-400">Open Alps</span>
          </button>

          <button
            onClick={onOpenChallenges}
            className="flex items-center justify-between px-5 py-3 text-sm font-medium tracking-wider text-slate-100 bg-[#0d1826]/90 hover:bg-[#142438] border border-white/15 hover:border-amber-400/50 rounded-md transition-colors cursor-pointer uppercase"
          >
            <span className="flex items-center gap-2.5">
              <Compass className="w-4 h-4 text-amber-400" />
              <span>Challenges</span>
            </span>
            <span className="text-[11px] tabular-nums text-slate-400">
              {progression.completedChallenges.length}/5 Cleared
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={onOpenGear}
              className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium tracking-wider text-slate-200 bg-[#0b1420]/85 hover:bg-[#132032] border border-white/12 rounded-md transition-colors cursor-pointer uppercase"
            >
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>Gear</span>
            </button>
            <button
              onClick={onOpenAbout}
              className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium tracking-wider text-slate-200 bg-[#0b1420]/85 hover:bg-[#132032] border border-white/12 rounded-md transition-colors cursor-pointer uppercase"
            >
              <Shield className="w-3.5 h-3.5 text-sky-400" />
              <span>About</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Strip: World Selector + Single Control Hint Line */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4 px-8 pb-6 pointer-events-auto">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {WORLDS.map((world) => {
              const active = world.id === selectedWorld;
              return (
                <button
                  key={world.id}
                  onClick={() => onSelectWorld(world.id)}
                  className={`px-3 py-1.5 text-xs font-medium tracking-wide rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                      : world.unlocked
                      ? 'bg-[#0b1420]/80 border-white/12 text-slate-300 hover:border-white/30'
                      : 'bg-[#0b1420]/65 border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  {world.name}
                  {!world.unlocked && ' (Soon)'}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-300/90 max-w-xl">
            <span className="font-semibold text-white">{currentWorld.name}</span>
            <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
            <span>{currentWorld.elevationRange}</span>
            <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
            <span className="text-slate-300">{currentWorld.description}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-300/90 whitespace-nowrap">
          <Sliders className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>ARROWS FLY · SPACE PARACHUTE · V CAMERA · ESC PAUSE · R RESTART</span>
        </div>
      </div>
    </div>
  );
};
