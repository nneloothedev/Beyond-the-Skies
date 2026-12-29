import React from 'react';
import { Home, Play, RotateCcw, Settings } from 'lucide-react';

interface PauseModalProps {
  challengeTitle: string;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onReturnMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  challengeTitle,
  onResume,
  onRestart,
  onOpenSettings,
  onReturnMenu,
}) => {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060d14]/75 p-4">
      <div className="w-full max-w-sm bg-[#0c1622] border border-white/15 rounded-lg p-7 shadow-2xl">
        <div className="text-xs font-medium tracking-widest text-amber-400 uppercase">
          Flight Paused
        </div>
        <h2 className="font-display text-4xl font-bold text-white tracking-tight mt-1 uppercase">
          {challengeTitle}
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          All flight velocity, altitude, and timers are suspended.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer uppercase tracking-wider"
          >
            <span className="flex items-center gap-2.5">
              <Play className="w-4 h-4 fill-current" />
              <span>Resume</span>
            </span>
            <span className="text-[11px] font-mono opacity-80">ESC</span>
          </button>

          <button
            onClick={onRestart}
            className="flex items-center justify-between px-4 py-3 text-sm font-medium text-slate-100 bg-[#122030] hover:bg-[#192b40] border border-white/12 rounded-md transition-colors cursor-pointer uppercase tracking-wider"
          >
            <span className="flex items-center gap-2.5">
              <RotateCcw className="w-4 h-4 text-sky-400" />
              <span>Restart</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400">R</span>
          </button>

          <button
            onClick={onOpenSettings}
            className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-slate-100 bg-[#122030] hover:bg-[#192b40] border border-white/12 rounded-md transition-colors cursor-pointer uppercase tracking-wider"
          >
            <Settings className="w-4 h-4 text-slate-300" />
            <span>Settings</span>
          </button>

          <button
            onClick={onReturnMenu}
            className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-slate-300 hover:text-white bg-transparent hover:bg-white/5 border border-white/10 rounded-md transition-colors cursor-pointer uppercase tracking-wider mt-1"
          >
            <Home className="w-4 h-4" />
            <span>Return to Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
