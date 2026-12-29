import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_SETTINGS } from '../game/settingsStore';
import { CameraMode, GameSettings, GraphicsQuality, ShadowQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

const GRAPHICS_LEVELS: GraphicsQuality[] = ['low', 'medium', 'high', 'epic'];
const SHADOW_LEVELS: ShadowQuality[] = ['off', 'low', 'medium', 'high'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060d14]/82 p-4">
      <div className="w-full max-w-xl max-h-[88vh] flex flex-col bg-[#0c1622] border border-white/15 rounded-lg shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <div>
            <div className="text-xs font-medium tracking-widest text-sky-400 uppercase">
              Audio, Visuals & Flight Camera
            </div>
            <h2 className="font-display text-3xl font-bold text-white uppercase tracking-tight">
              Settings
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex flex-col gap-6">
          {/* Audio Section */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase mb-3">
              Audio Levels
            </h3>
            <div className="flex flex-col gap-3.5">
              {(
                [
                  ['masterVolume', 'Master Volume'],
                  ['musicVolume', 'Music Volume'],
                  ['sfxVolume', 'Wind & SFX Volume'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-4 text-xs">
                  <span className="text-slate-200 w-40">{label}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings[key]}
                    onChange={(e) => update(key, Number(e.target.value))}
                    className="flex-1 cursor-pointer"
                  />
                  <span className="font-mono text-amber-300 w-10 text-right tabular-nums">
                    {Math.round(settings[key] * 100)}%
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="h-px bg-white/10" />

          {/* Graphics & Shadows */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase mb-3">
              Graphics & Terrain Detail
            </h3>
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-slate-200">Graphics Quality</span>
                <div className="flex items-center gap-1 bg-[#101c2b] p-1 rounded border border-white/10">
                  {GRAPHICS_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => update('graphicsQuality', lvl)}
                      className={`px-3 py-1 text-xs font-medium rounded uppercase transition-colors cursor-pointer ${
                        settings.graphicsQuality === lvl
                          ? 'bg-amber-400 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-slate-200">Shadow Quality</span>
                <div className="flex items-center gap-1 bg-[#101c2b] p-1 rounded border border-white/10">
                  {SHADOW_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => update('shadowQuality', lvl)}
                      className={`px-3 py-1 text-xs font-medium rounded uppercase transition-colors cursor-pointer ${
                        settings.shadowQuality === lvl
                          ? 'bg-sky-400 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="h-px bg-white/10" />

          {/* Camera & HUD */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase mb-3">
              Camera & Interface
            </h3>
            <div className="flex flex-col gap-4">
              <label className="flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-200 w-40">Camera Follow Responsiveness</span>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={settings.cameraSensitivity}
                  onChange={(e) => update('cameraSensitivity', Number(e.target.value))}
                  className="flex-1 cursor-pointer"
                />
                <span className="font-mono text-sky-300 w-10 text-right tabular-nums">
                  {settings.cameraSensitivity.toFixed(1)}x
                </span>
              </label>

              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-slate-200">Default Camera Perspective</span>
                <div className="flex items-center gap-1 bg-[#101c2b] p-1 rounded border border-white/10">
                  {(
                    [
                      ['third_person', '3rd Person'],
                      ['first_person', '1st Person'],
                    ] as [CameraMode, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => update('preferredCameraMode', val)}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        settings.preferredCameraMode === val
                          ? 'bg-amber-400 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-slate-200">In-Flight HUD Visibility</span>
                <button
                  onClick={() => update('showHud', !settings.showHud)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
                    settings.showHud
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                      : 'bg-slate-800 border-white/10 text-slate-300'
                  }`}
                >
                  {settings.showHud ? 'Visible' : 'Minimal'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-white/10 flex items-center justify-between bg-[#0a131e]">
          <button
            onClick={() => onChange({ ...DEFAULT_SETTINGS })}
            className="flex items-center gap-1.5 px-3 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold tracking-wider text-slate-950 bg-amber-400 hover:bg-amber-300 rounded uppercase cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
