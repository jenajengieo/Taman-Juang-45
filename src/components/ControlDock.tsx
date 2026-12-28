import {
  ChevronDown,
  ChevronUp,
  Moon,
  Pause,
  Play,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import { CAMERA_PRESETS, type LightingMode } from '../scene/buildScene';

interface ControlDockProps {
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  lightingMode: LightingMode;
  onChangeLighting: (mode: LightingMode) => void;
  animateScene: boolean;
  onToggleAnimate: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  stats: { trees: number; bushes: number; pillars: number; visitors: number };
}

const LIGHTING_OPTIONS: { id: LightingMode; label: string; icon: typeof Sun }[] = [
  { id: 'pagi', label: 'Pagi', icon: Sunrise },
  { id: 'siang', label: 'Siang', icon: Sun },
  { id: 'sore', label: 'Sore', icon: Sunset },
  { id: 'malam', label: 'Malam', icon: Moon },
];

export default function ControlDock({
  activePresetId,
  onSelectPreset,
  lightingMode,
  onChangeLighting,
  animateScene,
  onToggleAnimate,
  collapsed,
  onToggleCollapse,
  stats,
}: ControlDockProps) {
  const isDarkSurface = lightingMode === 'malam';
  const panelBg = isDarkSurface ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.92)';
  const panelBorder = isDarkSurface ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.12)';
  const textMain = isDarkSurface ? 'text-slate-100' : 'text-slate-900';
  const textMuted = isDarkSurface ? 'text-slate-400' : 'text-slate-500';
  const groupBg = isDarkSurface ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)';
  const inactiveBtn = isDarkSurface
    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
    : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900';

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
      style={{ maxWidth: 'min(1120px, 96vw)', width: 'max-content' }}
    >
      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Tampilkan kontrol' : 'Sembunyikan kontrol'}
        className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-t-lg border border-b-0 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${textMain}`}
        style={{ backgroundColor: panelBg, borderColor: panelBorder }}
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Tampilkan Kontrol' : 'Sembunyikan'}</span>
        <span className={`font-mono text-[11px] ${textMuted}`}>H</span>
      </button>

      {/* Main Dock Container */}
      <div
        className={`pointer-events-auto rounded-xl border shadow-lg transition-all duration-200 overflow-hidden ${
          collapsed ? 'opacity-0 translate-y-4 pointer-events-none h-0 border-0' : 'opacity-100 translate-y-0'
        }`}
        style={{
          backgroundColor: panelBg,
          borderColor: panelBorder,
        }}
      >
        <div className="flex flex-col md:flex-row items-center gap-2 p-1.5 px-2">
          {/* Pagi - Malam Time of Day Switcher (always visible at bottom) */}
          <div
            className="flex items-center gap-0.5 p-1 rounded-lg shrink-0"
            style={{ backgroundColor: groupBg }}
            role="group"
            aria-label="Waktu suasana"
          >
            {LIGHTING_OPTIONS.map(({ id, label, icon: Icon }) => {
              const active = lightingMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeLighting(id)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-rose-600 text-white' : inactiveBtn
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div
            className="hidden md:block w-px h-6 shrink-0"
            style={{ backgroundColor: panelBorder }}
          />

          {/* Camera Preset Selector */}
          <div className="flex items-center flex-wrap md:flex-nowrap justify-center gap-0.5">
            {CAMERA_PRESETS.map((preset) => {
              const isActive = preset.id === activePresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? isDarkSurface
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-900 text-white'
                      : inactiveBtn
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] ${
                      isActive ? (isDarkSurface ? 'text-slate-200' : 'text-slate-300') : textMuted
                    }`}
                  >
                    {preset.keyHint}
                  </span>
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className="hidden md:block w-px h-6 shrink-0"
            style={{ backgroundColor: panelBorder }}
          />

          {/* Play/Pause + Quiet Unboxed Scene Info */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleAnimate}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${inactiveBtn}`}
              title={animateScene ? 'Jeda gerakan' : 'Mulai gerakan'}
            >
              {animateScene ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{animateScene ? 'Jeda' : 'Gerak'}</span>
            </button>

            <span className={`hidden lg:inline text-[11px] whitespace-nowrap tabular-nums pr-1 ${textMuted}`}>
              {stats.visitors} pengunjung · {stats.trees} pohon
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
