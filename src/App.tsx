/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { AboutModal } from './components/AboutModal';
import { ChallengesModal } from './components/ChallengesModal';
import { GearModal } from './components/GearModal';
import { InGameHud } from './components/InGameHud';
import { MainMenu } from './components/MainMenu';
import { PauseModal } from './components/PauseModal';
import { ResultsModal } from './components/ResultsModal';
import { SettingsModal } from './components/SettingsModal';
import { GameEngine } from './game/GameEngine';
import {
  loadProgression,
  loadSettings,
  recordFlightCompletion,
  saveSettings,
  unlockAndEquipGear,
} from './game/settingsStore';
import {
  ChallengeId,
  FlightResultsSummary,
  GameScreen,
  GameSettings,
  HudSnapshot,
  ProgressionData,
  WORLDS,
  WorldId,
} from './game/types';

type ActiveModal = 'none' | 'challenges' | 'settings' | 'gear' | 'about';

const INITIAL_HUD: HudSnapshot = {
  screen: 'menu',
  mode: 'free_flight',
  challengeTitle: 'Free Flight — The Alps',
  altitudeAgl: 700,
  altitudeMsl: 760,
  airspeedKmh: 120,
  verticalSpeedMs: -10,
  headingDeg: 180,
  pitchDeg: 12,
  rollDeg: 0,
  flightState: 'wingsuit',
  cameraMode: 'third_person',
  score: 0,
  checkpointsCompleted: 0,
  totalCheckpoints: 6,
  collectiblesCollected: 0,
  totalCollectibles: 6,
  elapsedTimeSec: 0,
  windDirectionDeg: 295,
  windSpeedKts: 7,
  distanceToLanding: 1680,
  nextTargetAngleDeg: 0,
  nextTargetElevationDeg: -10,
  nextTargetDistance: 300,
  nextTargetLabel: 'GATE 1',
  parachuteAvailable: true,
  parachuteStatusText: 'SPACE: DEPLOY CANOPY',
  statusBanner: null,
  nearLandingZone: false,
  webglError: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [progression, setProgression] = useState<ProgressionData>(() => loadProgression());
  const [screen, setScreen] = useState<GameScreen>('menu');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [selectedWorld, setSelectedWorld] = useState<WorldId>('alps');
  const [resultsSummary, setResultsSummary] = useState<FlightResultsSummary | null>(null);
  const [showControlsGuide, setShowControlsGuide] = useState(true);
  const [worldNotice, setWorldNotice] = useState<string | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, settings, progression, {
      onHudUpdate: (snap) => setHud(snap),
      onScreenChange: (nextScreen) => setScreen(nextScreen),
      onFlightComplete: (summary) => {
        setResultsSummary(summary);
        const key = summary.challengeId ?? 'free_flight';
        const challengeCompleted =
          summary.mode === 'challenge' &&
          summary.checkpointsCompleted >= summary.totalCheckpoints &&
          !summary.landing.crashedWithoutChute;

        setProgression((prev) => {
          const updated = recordFlightCompletion(
            prev,
            key,
            summary.finalScore,
            summary.flightTimeSec,
            summary.challengeId,
            challengeCompleted
          );
          engineRef.current?.updateProgression(updated);
          return updated;
        });
      },
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount WebGL canvas exactly once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Enter shortcut on Main Menu to launch PLAY immediately
  useEffect(() => {
    const onMenuKey = (e: KeyboardEvent) => {
      if (screen === 'menu' && activeModal === 'none' && e.code === 'Enter') {
        e.preventDefault();
        setShowControlsGuide(true);
        engineRef.current?.startGame('challenge', 'mountain_passage');
      }
    };
    window.addEventListener('keydown', onMenuKey);
    return () => window.removeEventListener('keydown', onMenuKey);
  }, [screen, activeModal]);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleSelectWorld = (id: WorldId) => {
    engineRef.current?.playUiSound();
    setSelectedWorld(id);
    const w = WORLDS.find((item) => item.id === id);
    if (w && !w.unlocked) {
      setWorldNotice(`${w.name} is a planned expansion — launching in The Alps.`);
      window.setTimeout(() => setWorldNotice(null), 3200);
    } else {
      setWorldNotice(null);
    }
  };

  const handleQuickPlay = () => {
    setActiveModal('none');
    setResultsSummary(null);
    setShowControlsGuide(true);
    engineRef.current?.startGame('challenge', 'mountain_passage');
  };

  const handleFreeFlight = () => {
    setActiveModal('none');
    setResultsSummary(null);
    setShowControlsGuide(true);
    engineRef.current?.startGame('free_flight');
  };

  const handleLaunchChallenge = (id: ChallengeId) => {
    setActiveModal('none');
    setResultsSummary(null);
    setShowControlsGuide(true);
    engineRef.current?.startGame('challenge', id);
  };

  const handleUnlockOrEquipGear = (gearId: string) => {
    engineRef.current?.playUiSound();
    setProgression((prev) => {
      const updated = unlockAndEquipGear(prev, gearId);
      engineRef.current?.updateProgression(updated);
      return updated;
    });
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#081018]">
      {/* Dedicated isolated WebGL Canvas container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Graceful WebGL fallback if browser lacks WebGL */}
      {hud.webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#081018] p-6">
          <div className="max-w-md bg-[#0c1622] border border-white/15 rounded-lg p-6 text-center">
            <h2 className="font-display text-3xl font-bold text-white uppercase">
              3D Renderer Unavailable
            </h2>
            <p className="mt-2 text-sm text-slate-300">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Main Menu */}
      {screen === 'menu' && (
        <MainMenu
          progression={progression}
          selectedWorld={selectedWorld}
          onSelectWorld={handleSelectWorld}
          onQuickPlay={handleQuickPlay}
          onFreeFlight={handleFreeFlight}
          onOpenChallenges={() => {
            engineRef.current?.playUiSound();
            setActiveModal('challenges');
          }}
          onOpenGear={() => {
            engineRef.current?.playUiSound();
            setActiveModal('gear');
          }}
          onOpenSettings={() => {
            engineRef.current?.playUiSound();
            setActiveModal('settings');
          }}
          onOpenAbout={() => {
            engineRef.current?.playUiSound();
            setActiveModal('about');
          }}
        />
      )}

      {/* Upcoming World Toast Notice */}
      {worldNotice && screen === 'menu' && (
        <div className="absolute top-20 right-8 z-30 px-4 py-2.5 bg-[#0c1622]/92 border border-amber-400/40 rounded-md text-xs text-amber-200">
          {worldNotice}
        </div>
      )}

      {/* In-Game HUD */}
      {screen === 'playing' && (
        <InGameHud
          hud={hud}
          showHud={settings.showHud}
          showControlsGuide={showControlsGuide}
          onDismissControlsGuide={() => setShowControlsGuide(false)}
          onToggleCamera={() => engineRef.current?.toggleCameraPerspective()}
          onDeployParachute={() => engineRef.current?.deployParachuteAction()}
          onPause={() => engineRef.current?.pauseGame()}
          onRestart={() => engineRef.current?.restartFlight()}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && activeModal === 'none' && (
        <PauseModal
          challengeTitle={hud.challengeTitle}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.restartFlight()}
          onOpenSettings={() => {
            engineRef.current?.playUiSound();
            setActiveModal('settings');
          }}
          onReturnMenu={() => {
            setActiveModal('none');
            engineRef.current?.returnToMenu();
          }}
        />
      )}

      {/* Results Modal */}
      {screen === 'results' && resultsSummary && activeModal === 'none' && (
        <ResultsModal
          summary={resultsSummary}
          onRestart={() => {
            setResultsSummary(null);
            engineRef.current?.restartFlight();
          }}
          onReturnMenu={() => {
            setResultsSummary(null);
            engineRef.current?.returnToMenu();
          }}
          onOpenGear={() => {
            engineRef.current?.playUiSound();
            setActiveModal('gear');
          }}
        />
      )}

      {/* Overlay Modals */}
      {activeModal === 'challenges' && (
        <ChallengesModal
          progression={progression}
          onSelectChallenge={handleLaunchChallenge}
          onClose={() => {
            engineRef.current?.playUiSound();
            setActiveModal('none');
          }}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => {
            engineRef.current?.playUiSound();
            setActiveModal('none');
          }}
        />
      )}

      {activeModal === 'gear' && (
        <GearModal
          progression={progression}
          onUnlockOrEquip={handleUnlockOrEquipGear}
          onClose={() => {
            engineRef.current?.playUiSound();
            setActiveModal('none');
          }}
        />
      )}

      {activeModal === 'about' && (
        <AboutModal
          onClose={() => {
            engineRef.current?.playUiSound();
            setActiveModal('none');
          }}
        />
      )}
    </div>
  );
}
