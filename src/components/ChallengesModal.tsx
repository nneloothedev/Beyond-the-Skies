import React from 'react';
import { Check, Play, X } from 'lucide-react';
import { CHALLENGES, ChallengeId, ProgressionData } from '../game/types';

interface ChallengesModalProps {
  progression: ProgressionData;
  onSelectChallenge: (id: ChallengeId) => void;
  onClose: () => void;
}

export const ChallengesModal: React.FC<ChallengesModalProps> = ({
  progression,
  onSelectChallenge,
  onClose,
}) => {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060d14]/82 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#0c1622] border border-white/15 rounded-lg shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <div>
            <div className="text-xs font-medium tracking-widest text-amber-400 uppercase">
              The Alps — Flight Events
            </div>
            <h2 className="font-display text-3xl font-bold text-white uppercase tracking-tight">
              Alpine Challenges
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 cursor-pointer"
            aria-label="Close challenges"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {CHALLENGES.map((ch) => {
            const bestScore = progression.bestScores[ch.id];
            const bestTime = progression.bestTimes[ch.id];
            const completed = progression.completedChallenges.includes(ch.id);

            return (
              <div
                key={ch.id}
                className="flex flex-col justify-between bg-[#101c2b] border border-white/10 hover:border-amber-400/45 rounded-md p-5 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1.5">
                    <span>{ch.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ch.checkpointCount} Gates</span>
                    <span aria-hidden="true">·</span>
                    <span>Target {ch.targetTimeSec}s</span>
                    {completed && (
                      <span className="ml-auto flex items-center gap-1 text-emerald-400 font-medium">
                        <Check className="w-3.5 h-3.5" />
                        Cleared
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-2xl font-bold text-white uppercase">
                    {ch.title}
                  </h3>
                  <div className="text-xs font-medium text-sky-300 mt-0.5">{ch.subtitle}</div>
                  <p className="text-xs text-slate-300/90 leading-relaxed mt-2.5">
                    {ch.description}
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-white/10 flex items-center justify-between gap-3">
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {bestScore !== undefined ? (
                      <span>
                        BEST {bestScore.toLocaleString()}
                        {bestTime !== undefined ? ` · ${bestTime.toFixed(1)}s` : ''}
                      </span>
                    ) : (
                      <span>Not Attempted</span>
                    )}
                  </div>

                  <button
                    onClick={() => onSelectChallenge(ch.id)}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold tracking-wider text-slate-950 bg-amber-400 hover:bg-amber-300 rounded transition-colors cursor-pointer uppercase whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Launch</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
