/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import MonumentViewport from './components/MonumentViewport';
import ControlDock from './components/ControlDock';
import { CAMERA_PRESETS, type LightingMode } from './scene/buildScene';

export default function App() {
  const [activePresetId, setActivePresetId] = useState<string>('overview');
  const [presetTrigger, setPresetTrigger] = useState<number>(0);
  const [lightingMode, setLightingMode] = useState<LightingMode>('siang');
  const [animateScene, setAnimateScene] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [stats, setStats] = useState<{ trees: number; bushes: number; pillars: number; visitors: number }>({
    trees: 0,
    bushes: 0,
    pillars: 0,
    visitors: 5,
  });

  const handleSelectPreset = useCallback((id: string) => {
    setActivePresetId(id);
    setPresetTrigger((n) => n + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        handleSelectPreset('overview');
        return;
      }
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < CAMERA_PRESETS.length) {
        handleSelectPreset(CAMERA_PRESETS[idx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectPreset]);

  const isNight = lightingMode === 'malam';

  return (
    <main className="relative w-screen h-screen overflow-hidden select-none">
      {/* Unobstructed full-viewport 3D canvas */}
      <MonumentViewport
        activePresetId={activePresetId}
        presetTrigger={presetTrigger}
        lightingMode={lightingMode}
        animateScene={animateScene}
        onStatsReady={setStats}
      />

      {/* Minimal top-left title badge */}
      <header
        className="fixed top-4 left-4 z-10 pointer-events-none px-3.5 py-2 rounded-lg border"
        style={{
          backgroundColor: isNight ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.86)',
          borderColor: isNight ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.12)',
        }}
      >
        <h1
          className={`text-sm font-semibold tracking-tight leading-tight whitespace-nowrap ${
            isNight ? 'text-white' : 'text-slate-900'
          }`}
        >
          Monumen Juang 45
        </h1>
        <p
          className={`text-xs leading-snug whitespace-nowrap ${
            isNight ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          Simulasi Taman 3D · Patung Ir. Soekarno
        </p>
      </header>

      {/* Collapsible bottom control dock */}
      <ControlDock
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        lightingMode={lightingMode}
        onChangeLighting={setLightingMode}
        animateScene={animateScene}
        onToggleAnimate={() => setAnimateScene((a) => !a)}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        stats={stats}
      />
    </main>
  );
}
