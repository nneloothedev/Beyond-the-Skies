import React from 'react';
import { X } from 'lucide-react';

interface AboutModalProps {
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060d14]/82 p-4">
      <div className="w-full max-w-lg bg-[#0c1622] border border-white/15 rounded-lg p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium tracking-widest text-sky-400 uppercase">
              Flight Briefing & Controls
            </div>
            <h2 className="font-display text-3xl font-bold text-white uppercase tracking-tight mt-0.5">
              Beyond The Clouds
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 cursor-pointer"
            aria-label="Close about"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-300 leading-relaxed">
          Beyond The Clouds is an open-world 3D wingsuit and canopy flight adventure set across
          the towering ridges and glacial river valleys of The Alps. Dive for airspeed, carve
          between granite peaks, thread aerial gates, and flare your ram-air parachute for a
          bullseye meadow touchdown.
        </p>

        <div className="mt-5 bg-[#101c2b] border border-white/10 rounded-md p-4">
          <div className="text-xs font-semibold tracking-wider text-amber-300 uppercase mb-2.5">
            Flight Controls (Arrow Keys)
          </div>
          <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs text-slate-200">
            <div><span className="font-mono text-amber-300">ARROW UP</span> — Dive & Accelerate</div>
            <div><span className="font-mono text-amber-300">ARROW DOWN</span> — Pull Up / Flare</div>
            <div><span className="font-mono text-amber-300">ARROW LEFT</span> — Bank & Steer Left</div>
            <div><span className="font-mono text-amber-300">ARROW RIGHT</span> — Bank & Steer Right</div>
            <div><span className="font-mono text-sky-300">SPACE</span> — Deploy Parachute</div>
            <div><span className="font-mono text-sky-300">V</span> — Toggle 3rd / 1st Person</div>
            <div><span className="font-mono text-slate-300">ESC</span> — Pause / Resume</div>
            <div><span className="font-mono text-slate-300">R</span> — Restart Flight</div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold tracking-wider text-slate-950 bg-amber-400 hover:bg-amber-300 rounded uppercase cursor-pointer"
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
};
