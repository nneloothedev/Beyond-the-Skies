import React, { useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import { getAvailablePoints } from '../game/settingsStore';
import { GEAR_CATALOG, GearItem, ProgressionData } from '../game/types';

interface GearModalProps {
  progression: ProgressionData;
  onUnlockOrEquip: (gearId: string) => void;
  onClose: () => void;
}

const CATEGORIES: { id: GearItem['category']; label: string }[] = [
  { id: 'wingsuit', label: 'Wingsuits' },
  { id: 'parachute', label: 'Parachutes' },
  { id: 'helmet', label: 'Helmets' },
  { id: 'trail', label: 'Wingtip Trails' },
];

export const GearModal: React.FC<GearModalProps> = ({
  progression,
  onUnlockOrEquip,
  onClose,
}) => {
  const [activeCat, setActiveCat] = useState<GearItem['category']>('wingsuit');
  const availablePts = getAvailablePoints(progression);
  const items = GEAR_CATALOG.filter((g) => g.category === activeCat);

  const isEquipped = (item: GearItem) => {
    if (item.category === 'wingsuit') return progression.equippedWingsuit === item.id;
    if (item.category === 'parachute') return progression.equippedParachute === item.id;
    if (item.category === 'helmet') return progression.equippedHelmet === item.id;
    return progression.equippedTrail === item.id;
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060d14]/82 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#0c1622] border border-white/15 rounded-lg shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <div>
            <div className="text-xs font-medium tracking-widest text-amber-400 uppercase tabular-nums">
              Available Points · {availablePts.toLocaleString()} PTS
            </div>
            <h2 className="font-display text-3xl font-bold text-white uppercase tracking-tight">
              Gear Hangar
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 cursor-pointer"
            aria-label="Close gear hangar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 px-6 pt-4 pb-2 border-b border-white/10">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveCat(c.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                activeCat === c.id
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'bg-[#101c2b] text-slate-300 hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
          {items.map((item) => {
            const unlocked = progression.unlockedGearIds.includes(item.id);
            const equipped = isEquipped(item);
            const canAfford = availablePts >= item.cost;

            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-4 p-4 rounded-md border ${
                  equipped
                    ? 'bg-[#142436] border-amber-400/70'
                    : 'bg-[#101c2b] border-white/10'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 rounded overflow-hidden border border-white/20 shrink-0">
                    <div className="w-1/2 h-full" style={{ backgroundColor: item.primaryColor }} />
                    <div className="w-1/2 h-full" style={{ backgroundColor: item.accentColor }} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">{item.name}</div>
                    <div className="text-xs font-mono text-slate-400 tabular-nums">
                      {unlocked ? 'Unlocked' : `${item.cost.toLocaleString()} PTS`}
                    </div>
                  </div>
                </div>

                {equipped ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-amber-300 px-3 py-1.5">
                    <Check className="w-4 h-4" />
                    Equipped
                  </span>
                ) : unlocked ? (
                  <button
                    onClick={() => onUnlockOrEquip(item.id)}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded cursor-pointer whitespace-nowrap"
                  >
                    Equip
                  </button>
                ) : (
                  <button
                    onClick={() => onUnlockOrEquip(item.id)}
                    disabled={!canAfford}
                    className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded whitespace-nowrap ${
                      canAfford
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Unlock</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
