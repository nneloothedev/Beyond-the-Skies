import React from 'react';
import { Award, Home, RotateCcw } from 'lucide-react';
import { FlightResultsSummary } from '../game/types';

interface ResultsModalProps {
  summary: FlightResultsSummary;
  onRestart: () => void;
  onReturnMenu: () => void;
  onOpenGear: () => void;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({
  summary,
  onRestart,
  onReturnMenu,
  onOpenGear,
}) => {
  const { landing } = summary;
  const qualityColor =
    landing.quality === 'PERFECT LANDING'
      ? 'text-amber-300'
      : landing.quality === 'EXCELLENT LANDING'
      ? 'text-sky-300'
      : landing.quality === 'GOOD LANDING'
      ? 'text-emerald-300'
      : 'text-rose-300';

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060d14]/78 p-4">
      <div className="w-full max-w-lg bg-[#0c1622] border border-white/15 rounded-lg p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium tracking-widest text-sky-300 uppercase">
              {summary.challengeTitle}
            </div>
            <h2 className={`font-display text-4xl font-bold tracking-tight mt-1 uppercase ${qualityColor}`}>
              {landing.quality}
            </h2>
            {landing.crashedWithoutChute && (
              <p className="text-xs text-rose-300/90 mt-1">
                High-velocity touchdown without canopy deployment. Deploy with SPACE next run!
              </p>
            )}
          </div>

          <div className="flex flex-col items-center justify-center px-4 py-2 bg-[#122030] border border-amber-400/35 rounded-md">
            <span className="text-[10px] tracking-wider text-slate-400 uppercase">Rank</span>
            <span className="font-display text-4xl font-bold text-amber-400 leading-none">
              {summary.rating}
            </span>
          </div>
        </div>

        {/* Quantitative Metrics Grid */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="bg-[#111d2c] border border-white/8 rounded-md p-3">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">Final Score</div>
            <div className="font-mono text-xl font-semibold text-white tabular-nums mt-0.5">
              {summary.finalScore.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#111d2c] border border-white/8 rounded-md p-3">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">Flight Time</div>
            <div className="font-mono text-xl font-semibold text-sky-300 tabular-nums mt-0.5">
              {summary.flightTimeSec.toFixed(1)}s
            </div>
          </div>
          <div className="bg-[#111d2c] border border-white/8 rounded-md p-3">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">Target Dist</div>
            <div className="font-mono text-xl font-semibold text-amber-300 tabular-nums mt-0.5">
              {landing.distanceFromTarget}m
            </div>
          </div>
          <div className="bg-[#111d2c] border border-white/8 rounded-md p-3">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">Checkpoints</div>
            <div className="font-mono text-lg font-medium text-white tabular-nums mt-0.5">
              {summary.checkpointsCompleted}/{summary.totalCheckpoints}
            </div>
          </div>
          <div className="bg-[#111d2c] border border-white/8 rounded-md p-3">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">Crystals</div>
            <div className="font-mono text-lg font-medium text-white tabular-nums mt-0.5">
              {summary.collectiblesCollected}/{summary.totalCollectibles}
            </div>
          </div>
          <div className="bg-[#111d2c] border border-white/8 rounded-md p-3">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">Touchdown V/S</div>
            <div className="font-mono text-lg font-medium text-slate-200 tabular-nums mt-0.5">
              {landing.verticalSpeedMs} m/s
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5">
          <button
            onClick={onRestart}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer uppercase tracking-wider whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Fly Again</span>
          </button>

          <button
            onClick={onOpenGear}
            className="flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-slate-100 bg-[#122030] hover:bg-[#192b40] border border-white/12 rounded-md transition-colors cursor-pointer uppercase tracking-wider whitespace-nowrap"
          >
            <Award className="w-4 h-4 text-amber-400" />
            <span>Gear</span>
          </button>

          <button
            onClick={onReturnMenu}
            className="flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-slate-300 hover:text-white bg-transparent hover:bg-white/5 border border-white/10 rounded-md transition-colors cursor-pointer uppercase tracking-wider whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
