import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Crosshair,
  Diamond,
  Eye,
  Pipette,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  COLOR_FILTER_PRESETS,
  MASK_SHAPES,
  SPEED_CURVE_PRESETS,
} from '../data/libraries';
import {
  BlendMode,
  Clip,
  ColorGradingConfig,
  CustomPreset,
  MaskAnimPreset,
  SmartPresetSpec,
  SmartVideoAnalysis,
  SpeedConfig,
  SpeedPoint,
  SpeedPresetId,
} from '../types/editor';
import { SMART_PRESETS_LIBRARY } from '../utils/smartPresets';

interface SpeedAndEffectsPanelProps {
  mode: 'speed' | 'color' | 'chroma' | 'mask' | 'crop';
  clip: Clip;
  customPresets: CustomPreset[];
  smartPresetsEnabled?: boolean;
  animatedMasksEnabled?: boolean;
  activeSmartPreviewId?: string | null;
  onAnalyzeSmartVideo?: () => SmartVideoAnalysis;
  onPreviewSmartPreset?: (preset: SmartPresetSpec | null) => void;
  onApplySmartPreset?: (preset: SmartPresetSpec) => void;
  onAddMaskKeyframe?: () => void;
  onStartMaskTracking?: () => void;
  onUpdateClip: (patch: Partial<Clip>) => void;
  onUpdateSpeed: (patch: Partial<SpeedConfig>) => void;
  onUpdateColor: (patch: Partial<ColorGradingConfig>) => void;
  onActivateEyedropper: () => void;
  onSaveCustomPreset: (name: string) => void;
  onApplyCustomPreset: (preset: CustomPreset) => void;
}

const MASK_ANIM_PRESETS: { id: MaskAnimPreset; label: string }[] = [
  { id: 'none', label: 'Estática' },
  { id: 'reveal-circle', label: 'Zoom Revelar' },
  { id: 'wipe-curtain', label: 'Cortina' },
  { id: 'pulse-beat', label: 'Pulso Ritmo' },
  { id: 'diagonal-sweep', label: 'Varredura' },
];

const POLYGON_PRESETS: { label: string; sides: number; customPoints?: { x: number; y: number }[] }[] = [
  { label: 'Triângulo', sides: 3 },
  { label: 'Hexágono', sides: 6 },
  {
    label: 'Trapézio',
    sides: 4,
    customPoints: [
      { x: -28, y: -42 },
      { x: 28, y: -42 },
      { x: 48, y: 42 },
      { x: -48, y: 42 },
    ],
  },
  {
    label: 'Diamante',
    sides: 4,
    customPoints: [
      { x: 0, y: -48 },
      { x: 46, y: 0 },
      { x: 0, y: 48 },
      { x: -46, y: 0 },
    ],
  },
];

export const SpeedAndEffectsPanel: React.FC<SpeedAndEffectsPanelProps> = ({
  mode,
  clip,
  customPresets,
  smartPresetsEnabled = true,
  animatedMasksEnabled = true,
  activeSmartPreviewId = null,
  onAnalyzeSmartVideo,
  onPreviewSmartPreset,
  onApplySmartPreset,
  onAddMaskKeyframe,
  onStartMaskTracking,
  onUpdateClip,
  onUpdateSpeed,
  onUpdateColor,
  onActivateEyedropper,
  onSaveCustomPreset,
  onApplyCustomPreset,
}) => {
  const [presetName, setPresetName] = useState('');
  const [draggingPointIdx, setDraggingPointIdx] = useState<number | null>(null);
  const [colorSubTab, setColorSubTab] = useState<'smart' | 'manual'>(smartPresetsEnabled ? 'smart' : 'manual');
  const [analysis, setAnalysis] = useState<SmartVideoAnalysis | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const handleSpeedCurvePointer = (e: React.PointerEvent<SVGSVGElement>, idx?: number) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const targetIdx = idx ?? draggingPointIdx;
    if (targetIdx === null) return;

    const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const speedVal = Number((8.0 - normY * 7.9).toFixed(2));
    const nextPts: SpeedPoint[] = clip.speed.curvePoints.map((pt, i) => {
      if (i !== targetIdx) return pt;
      let nextT = pt.t;
      if (i > 0 && i < clip.speed.curvePoints.length - 1) {
        const normX = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
        nextT = Number(normX.toFixed(2));
      }
      return { t: nextT, speed: Math.max(0.1, Math.min(8.0, speedVal)) };
    });
    nextPts.sort((a, b) => a.t - b.t);
    onUpdateSpeed({ mode: 'curve', curvePreset: 'custom', curvePoints: nextPts });
  };

  if (mode === 'speed') {
    const pts = clip.speed.curvePoints;
    const svgW = 280;
    const svgH = 120;
    const toX = (t: number) => t * svgW;
    const toY = (spd: number) => ((8.0 - spd) / 7.9) * (svgH - 16) + 8;
    const polyPts = pts.map((p) => `${toX(p.t)},${toY(p.speed)}`).join(' ');

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#050508] border border-zinc-800">
          <button
            onClick={() => onUpdateSpeed({ mode: 'normal' })}
            className={`min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
              clip.speed.mode === 'normal' ? 'bg-[var(--ed-accent)] text-[var(--ed-on-accent)]' : 'text-zinc-400'
            }`}
          >
            Velocidade Normal
          </button>
          <button
            onClick={() => onUpdateSpeed({ mode: 'curve' })}
            className={`min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
              clip.speed.mode === 'curve' ? 'bg-[var(--ed-accent)] text-[var(--ed-on-accent)]' : 'text-zinc-400'
            }`}
          >
            Curva TikTok
          </button>
        </div>

        {clip.speed.mode === 'normal' ? (
          <div className="space-y-3">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Multiplicador</span>
              <span className="font-mono-tabular font-bold text-[var(--ed-accent)]">{clip.speed.rate.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={10}
              step={0.1}
              value={clip.speed.rate}
              onChange={(e) => onUpdateSpeed({ rate: Number(e.target.value) })}
              className="studio-slider w-full"
            />
            <div className="flex gap-1.5">
              {[0.2, 0.5, 1, 2, 5, 10].map((v) => (
                <button
                  key={v}
                  onClick={() => onUpdateSpeed({ rate: v })}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-mono-tabular border cursor-pointer ${
                    Math.abs(clip.speed.rate - v) < 0.05
                      ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                      : 'border-zinc-800 bg-[#050508] text-zinc-300'
                  }`}
                >
                  {v}x
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(Object.keys(SPEED_CURVE_PRESETS) as SpeedPresetId[]).map((pid) => (
                <button
                  key={pid}
                  onClick={() =>
                    onUpdateSpeed({
                      mode: 'curve',
                      curvePreset: pid,
                      curvePoints: SPEED_CURVE_PRESETS[pid].points.map((p) => ({ ...p })),
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border cursor-pointer ${
                    clip.speed.curvePreset === pid
                      ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                      : 'border-zinc-800 bg-[#050508] text-zinc-400'
                  }`}
                >
                  {SPEED_CURVE_PRESETS[pid].label}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#050508] p-2">
              <div className="text-[10px] text-zinc-400 mb-1 flex justify-between">
                <span>Arraste os pontos (0.1x – 8.0x)</span>
                <span className="font-mono-tabular text-[var(--ed-accent)]">1.0x linha base</span>
              </div>
              <svg
                ref={svgRef}
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-28 touch-none select-none"
                onPointerMove={(e) => {
                  if (draggingPointIdx !== null) handleSpeedCurvePointer(e);
                }}
                onPointerUp={() => setDraggingPointIdx(null)}
                onPointerLeave={() => setDraggingPointIdx(null)}
              >
                <line
                  x1={0}
                  y1={toY(1)}
                  x2={svgW}
                  y2={toY(1)}
                  stroke="#27272A"
                  strokeDasharray="4 4"
                />
                <polyline
                  fill="none"
                  stroke="var(--ed-accent)"
                  strokeWidth={2.5}
                  points={polyPts}
                />
                {pts.map((pt, idx) => (
                  <g
                    key={idx}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDraggingPointIdx(idx);
                    }}
                    className="cursor-grab"
                  >
                    <circle
                      cx={toX(pt.t)}
                      cy={toY(pt.speed)}
                      r={7}
                      fill="var(--ed-accent-2)"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                  </g>
                ))}
              </svg>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="flex items-center justify-between bg-[#050508] border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 cursor-pointer">
            <span>Manter Tom da Voz</span>
            <input
              type="checkbox"
              checked={clip.speed.preservePitch}
              onChange={(e) => onUpdateSpeed({ preservePitch: e.target.checked })}
              style={{ accentColor: 'var(--ed-accent)' }}
            />
          </label>
          <label className="flex items-center justify-between bg-[#050508] border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 cursor-pointer">
            <span>Câmera Lenta Suave (Optical Flow)</span>
            <input
              type="checkbox"
              checked={clip.speed.smoothSlowMo}
              onChange={(e) => onUpdateSpeed({ smoothSlowMo: e.target.checked })}
              style={{ accentColor: 'var(--ed-accent)' }}
            />
          </label>
        </div>
      </div>
    );
  }

  if (mode === 'color') {
    const recommendedIds = analysis?.recommendedPresetIds || ['smart-eclipse-cinema', 'smart-night-boost'];
    const orderedSmartPresets = [
      ...SMART_PRESETS_LIBRARY.filter((p) => recommendedIds.includes(p.id)),
      ...SMART_PRESETS_LIBRARY.filter((p) => !recommendedIds.includes(p.id)),
    ];

    return (
      <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
        {smartPresetsEnabled && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#120B24] border border-[#9333EA]/40">
            <button
              onClick={() => setColorSubTab('smart')}
              className={`min-h-[32px] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                colorSubTab === 'smart'
                  ? 'bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white'
                  : 'text-zinc-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Presets Inteligentes
            </button>
            <button
              onClick={() => {
                onPreviewSmartPreset?.(null);
                setColorSubTab('manual');
              }}
              className={`min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer ${
                colorSubTab === 'manual' ? 'bg-[var(--ed-accent)] text-[var(--ed-on-accent)]' : 'text-zinc-300'
              }`}
            >
              Filtros &amp; Cor Pro
            </button>
          </div>
        )}

        {smartPresetsEnabled && colorSubTab === 'smart' ? (
          <div className="space-y-2.5">
            {/* Smart Video Analyzer */}
            <div className="rounded-xl border border-[#9333EA]/40 bg-[#120B24] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#F59E0B]">Analisador Inteligente de Estilo</div>
                  <div className="text-[10px] text-zinc-300">
                    Analisa luz, cor e movimento para recomendar CC + Iluminação + Efeitos
                  </div>
                </div>
                {onAnalyzeSmartVideo && (
                  <button
                    onClick={() => setAnalysis(onAnalyzeSmartVideo())}
                    className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Analisar Vídeo
                  </button>
                )}
              </div>

              {analysis && (
                <div className="rounded-lg bg-[#050508]/80 border border-[#F59E0B]/30 p-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#F59E0B]">{analysis.styleTag}</span>
                    <span className="text-[10px] font-mono-tabular text-zinc-400">
                      Luz {analysis.avgLuma} · Contr. {analysis.contrast}% · Sat. {analysis.saturation}%
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-300 leading-snug">{analysis.summary}</p>
                </div>
              )}
            </div>

            {activeSmartPreviewId && (
              <div className="flex items-center justify-between rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/40 px-2.5 py-1.5 text-[11px]">
                <span className="text-[#F59E0B] font-semibold">Pré-visualização ativa na tela</span>
                <button
                  onClick={() => onPreviewSmartPreset?.(null)}
                  className="text-white underline font-semibold cursor-pointer"
                >
                  Desativar prévia
                </button>
              </div>
            )}

            {/* Recommended & Adaptive Smart Presets */}
            <div className="space-y-2">
              {orderedSmartPresets.map((preset) => {
                const isRec = analysis?.recommendedPresetIds.includes(preset.id);
                const isPreviewing = activeSmartPreviewId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`rounded-xl border p-2.5 space-y-1.5 transition ${
                      isPreviewing
                        ? 'border-[#F59E0B] bg-[#1B1035]'
                        : isRec
                        ? 'border-[#9333EA]/60 bg-[#120B24]/85'
                        : 'border-zinc-800 bg-[#050508]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-white">{preset.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#9333EA]/25 text-[#FBBF24] text-[9px] font-bold">
                            {isRec ? '★ Recomendado' : preset.badge}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-0.5">{preset.description}</p>
                        <div className="text-[10px] text-[#F59E0B]/90 mt-1 font-medium">
                          {preset.lightingLabel} · FX: {preset.fxLabel}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <button
                        onClick={() => onPreviewSmartPreset?.(isPreviewing ? null : preset)}
                        className={`min-h-[32px] rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                          isPreviewing
                            ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#F59E0B]'
                            : 'border-zinc-700 bg-[#101016] text-zinc-200'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isPreviewing ? 'Vendo Prévia' : 'Pré-visualizar'}
                      </button>
                      <button
                        onClick={() => {
                          onPreviewSmartPreset?.(null);
                          if (onApplySmartPreset) {
                            onApplySmartPreset(preset);
                          } else {
                            onUpdateColor({ ...preset.color, preset: preset.name });
                          }
                        }}
                        className="min-h-[32px] rounded-lg bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Aplicar com 1 Toque
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Save & Apply Custom Presets */}
            <div className="bg-[#120B24]/70 border border-[#9333EA]/35 rounded-xl p-2.5 space-y-2">
              <div className="text-[11px] font-bold text-[#F59E0B]">Salvar Meu Preset Próprio</div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Ex: Meu Edit Dourado..."
                  className="flex-1 min-h-[34px] rounded-lg border border-zinc-700 bg-[#050508] px-2.5 text-xs text-white focus:outline-none"
                />
                <button
                  onClick={() => {
                    onSaveCustomPreset(presetName.trim() || `Preset ${customPresets.length + 1}`);
                    setPresetName('');
                  }}
                  className="min-h-[34px] px-3 rounded-lg bg-[#F59E0B] text-[#050508] text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Salvar
                </button>
              </div>
              {customPresets.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {customPresets.map((cp) => (
                    <button
                      key={cp.id}
                      onClick={() => onApplyCustomPreset(cp)}
                      className="px-2.5 py-1 rounded-lg bg-[#050508] border border-[#F59E0B]/40 text-[11px] text-[#F59E0B] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {cp.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Built-in Filters */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {COLOR_FILTER_PRESETS.map((fp) => (
                <button
                  key={fp.name}
                  onClick={() => onUpdateColor({ ...fp.patch, preset: fp.name })}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border cursor-pointer ${
                    clip.color.preset === fp.name
                      ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                      : 'border-zinc-800 bg-[#050508] text-zinc-300'
                  }`}
                >
                  {fp.name}
                </button>
              ))}
            </div>

            {/* Custom Saved Presets (1-tap apply + save) */}
            <div className="bg-[#050508] border border-zinc-800 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Nome do meu preset..."
                  className="flex-1 min-h-[34px] rounded-lg border border-zinc-700 bg-[#101016] px-2.5 text-xs text-white focus:outline-none"
                />
                <button
                  onClick={() => {
                    onSaveCustomPreset(presetName.trim() || `Preset ${customPresets.length + 1}`);
                    setPresetName('');
                  }}
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--ed-accent)] text-[var(--ed-on-accent)] text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Salvar
                </button>
              </div>
              {customPresets.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {customPresets.map((cp) => (
                    <button
                      key={cp.id}
                      onClick={() => onApplyCustomPreset(cp)}
                      className="px-2.5 py-1 rounded-lg bg-[#101016] border border-zinc-700 text-[11px] text-[var(--ed-accent)] whitespace-nowrap shrink-0 cursor-pointer hover:border-[var(--ed-accent)]"
                    >
                      {cp.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Pro Color Sliders */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {(
                [
                  ['Brilho', 'brightness', -100, 100],
                  ['Contraste', 'contrast', -100, 100],
                  ['Saturação', 'saturation', -100, 100],
                  ['Exposição', 'exposure', -100, 100],
                  ['Nitidez', 'sharpness', 0, 100],
                  ['Destaques', 'highlights', -100, 100],
                  ['Sombras', 'shadows', -100, 100],
                  ['Temperatura', 'temperature', -100, 100],
                  ['Matiz (Hue)', 'hue', -180, 180],
                  ['Vinheta', 'vignette', 0, 100],
                  ['Grão Filme', 'grain', 0, 100],
                ] as const
              ).map(([label, key, min, max]) => (
                <div key={key} className="space-y-0.5">
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>{label}</span>
                    <span className="font-mono-tabular text-zinc-200">{clip.color[key]}</span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={clip.color[key]}
                    onChange={(e) => onUpdateColor({ [key]: Number(e.target.value), preset: 'Personalizado' })}
                    className="studio-slider w-full"
                  />
                </div>
              ))}
            </div>

            {/* Roda de Cores HSL */}
            <div className="bg-[#050508] border border-zinc-800 rounded-xl p-2.5 space-y-2">
              <div className="text-[11px] font-semibold text-zinc-300">Roda de Cores HSL (Sombras &amp; Luzes)</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-zinc-400">Tom Sombras ({clip.color.hslShadowsHue}°)</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={clip.color.hslShadowsHue}
                    onChange={(e) => onUpdateColor({ hslShadowsHue: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                  <span className="text-[10px] text-zinc-400">Int. Sombras ({clip.color.hslShadowsSat}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={clip.color.hslShadowsSat}
                    onChange={(e) => onUpdateColor({ hslShadowsSat: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400">Tom Luzes ({clip.color.hslHighHue}°)</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={clip.color.hslHighHue}
                    onChange={(e) => onUpdateColor({ hslHighHue: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                  <span className="text-[10px] text-zinc-400">Int. Luzes ({clip.color.hslHighSat}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={clip.color.hslHighSat}
                    onChange={(e) => onUpdateColor({ hslHighSat: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  if (mode === 'chroma') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={clip.chromaKey.enabled}
              onChange={(e) =>
                onUpdateClip({ chromaKey: { ...clip.chromaKey, enabled: e.target.checked } })
              }
              style={{ accentColor: 'var(--ed-accent)' }}
            />
            Ativar Chroma Key
          </label>
          <button
            onClick={onActivateEyedropper}
            className="min-h-[34px] px-3 rounded-lg bg-[var(--ed-accent)]/15 border border-[var(--ed-accent)]/50 text-[var(--ed-accent)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Pipette className="w-3.5 h-3.5" />
            Conta-gotas
          </button>
        </div>

        <div className="flex items-center justify-between bg-[#050508] border border-zinc-800 rounded-xl p-2.5">
          <span className="text-xs text-zinc-300">Cor Alvo</span>
          <div className="flex items-center gap-2">
            <span className="font-mono-tabular text-xs text-zinc-400">{clip.chromaKey.color}</span>
            <input
              type="color"
              value={clip.chromaKey.color}
              onChange={(e) =>
                onUpdateClip({ chromaKey: { ...clip.chromaKey, color: e.target.value, enabled: true } })
              }
              className="w-8 h-7 rounded cursor-pointer"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-zinc-400">
            <span>Intensidade</span>
            <span className="font-mono-tabular text-zinc-200">{clip.chromaKey.intensity}%</span>
          </div>
          <input
            type="range"
            min={1}
            max={100}
            value={clip.chromaKey.intensity}
            onChange={(e) =>
              onUpdateClip({ chromaKey: { ...clip.chromaKey, intensity: Number(e.target.value) } })
            }
            className="studio-slider w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-zinc-400">
            <span>Suavização de Borda</span>
            <span className="font-mono-tabular text-zinc-200">{clip.chromaKey.feather}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={clip.chromaKey.feather}
            onChange={(e) =>
              onUpdateClip({ chromaKey: { ...clip.chromaKey, feather: Number(e.target.value) } })
            }
            className="studio-slider w-full"
          />
        </div>

        <button
          onClick={() =>
            onUpdateClip({
              chromaKey: { ...clip.chromaKey, autoRemoveBg: !clip.chromaKey.autoRemoveBg },
            })
          }
          className={`w-full min-h-[40px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
            clip.chromaKey.autoRemoveBg
              ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/20 text-white'
              : 'border-zinc-700 bg-[#050508] text-zinc-200'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5 text-[var(--ed-accent)]" />
          {clip.chromaKey.autoRemoveBg ? 'Fundo Removido Automaticamente ✓' : 'Remover Fundo Automático'}
        </button>

        {/* Overlay Blend Modes & Opacity */}
        <div className="pt-2 border-t border-zinc-800 space-y-2">
          <div className="text-[11px] font-semibold text-zinc-300">Mesclagem &amp; Opacidade</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['normal', 'Normal'],
                ['lighten', 'Clarear'],
                ['screen', 'Tela'],
                ['multiply', 'Multiplicar'],
                ['overlay', 'Sobrepor'],
                ['difference', 'Diferença'],
              ] as [BlendMode, string][]
            ).map(([bm, lbl]) => (
              <button
                key={bm}
                onClick={() => onUpdateClip({ blendMode: bm })}
                className={`py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                  clip.blendMode === bm
                    ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                    : 'border-zinc-800 bg-[#050508] text-zinc-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-[11px] text-zinc-400">
            <span>Opacidade</span>
            <span className="font-mono-tabular text-zinc-200">{clip.opacity}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={clip.opacity}
            onChange={(e) => onUpdateClip({ opacity: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>
      </div>
    );
  }

  if (mode === 'mask') {
    const maskOpacity = clip.mask.opacity ?? 100;
    const maskScaleY = clip.mask.scaleY ?? clip.mask.scale;
    const maskKfCount = clip.keyframes.filter(
      (k) =>
        k.values.maskX !== undefined ||
        k.values.maskY !== undefined ||
        k.values.maskScale !== undefined ||
        k.values.maskRotation !== undefined ||
        k.values.maskOpacity !== undefined
    ).length;

    return (
      <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
        <div className="grid grid-cols-4 gap-1.5">
          {MASK_SHAPES.map((ms) => (
            <button
              key={ms.id}
              onClick={() => onUpdateClip({ mask: { ...clip.mask, shape: ms.id } })}
              className={`min-h-[34px] px-1.5 rounded-lg text-[11px] border cursor-pointer truncate ${
                clip.mask.shape === ms.id
                  ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F59E0B] font-bold'
                  : 'border-zinc-800 bg-[#050508] text-zinc-300'
              }`}
            >
              {ms.label}
            </button>
          ))}
        </div>

        {clip.mask.shape === 'polygon' && (
          <div className="bg-[#120B24] border border-[#9333EA]/40 rounded-xl p-2.5 space-y-2">
            <div className="flex justify-between text-[10px] text-zinc-300">
              <span>Forma / Lados do Polígono</span>
              <span className="font-mono-tabular text-[#F59E0B]">{clip.mask.sides ?? 6} lados</span>
            </div>
            <input
              type="range"
              min={3}
              max={12}
              value={clip.mask.sides ?? 6}
              onChange={(e) =>
                onUpdateClip({
                  mask: { ...clip.mask, sides: Number(e.target.value), customPoints: undefined },
                })
              }
              className="studio-slider w-full"
            />
            <div className="grid grid-cols-4 gap-1">
              {POLYGON_PRESETS.map((pp) => (
                <button
                  key={pp.label}
                  onClick={() =>
                    onUpdateClip({
                      mask: { ...clip.mask, sides: pp.sides, customPoints: pp.customPoints },
                    })
                  }
                  className="py-1 rounded bg-[#050508] border border-zinc-700 text-[10px] text-zinc-200 cursor-pointer"
                >
                  {pp.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {clip.mask.shape !== 'none' && (
          <>
            {/* Invert + Keyframe + Object Tracking */}
            {animatedMasksEnabled && (
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => onUpdateClip({ mask: { ...clip.mask, invert: !clip.mask.invert } })}
                  className={`min-h-[34px] rounded-lg border text-[10px] font-bold cursor-pointer ${
                    clip.mask.invert
                      ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#F59E0B]'
                      : 'border-zinc-800 bg-[#050508] text-zinc-300'
                  }`}
                >
                  {clip.mask.invert ? 'Invertida ✓' : 'Inverter'}
                </button>
                {onAddMaskKeyframe && (
                  <button
                    onClick={onAddMaskKeyframe}
                    className="min-h-[34px] rounded-lg border border-[#F59E0B]/50 bg-[#120B24] text-[#F59E0B] text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Diamond className="w-3 h-3" />
                    KF Máscara ({maskKfCount})
                  </button>
                )}
                {onStartMaskTracking && (
                  <button
                    onClick={onStartMaskTracking}
                    className="min-h-[34px] rounded-lg bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Crosshair className="w-3 h-3" />
                    Rastrear Obj.
                  </button>
                )}
              </div>
            )}

            {/* Animation Presets */}
            {animatedMasksEnabled && (
              <div className="space-y-1">
                <div className="text-[10px] font-semibold text-zinc-400">Animação Automática da Máscara</div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {MASK_ANIM_PRESETS.map((ap) => (
                    <button
                      key={ap.id}
                      onClick={() => onUpdateClip({ mask: { ...clip.mask, animPreset: ap.id } })}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] whitespace-nowrap shrink-0 cursor-pointer ${
                        (clip.mask.animPreset || 'none') === ap.id
                          ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#F59E0B] font-bold'
                          : 'border-zinc-800 bg-[#050508] text-zinc-300'
                      }`}
                    >
                      {ap.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Size, Position, Rotation, Feather & Opacity Sliders */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Posição X</span>
                  <span className="font-mono-tabular">{clip.mask.x}</span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={clip.mask.x}
                  onChange={(e) => onUpdateClip({ mask: { ...clip.mask, x: Number(e.target.value) } })}
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Posição Y</span>
                  <span className="font-mono-tabular">{clip.mask.y}</span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={clip.mask.y}
                  onChange={(e) => onUpdateClip({ mask: { ...clip.mask, y: Number(e.target.value) } })}
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Largura (Escala X)</span>
                  <span className="font-mono-tabular">{clip.mask.scale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.0}
                  step={0.05}
                  value={clip.mask.scale}
                  onChange={(e) => onUpdateClip({ mask: { ...clip.mask, scale: Number(e.target.value) } })}
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Altura (Escala Y)</span>
                  <span className="font-mono-tabular">{maskScaleY.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.0}
                  step={0.05}
                  value={maskScaleY}
                  onChange={(e) => onUpdateClip({ mask: { ...clip.mask, scaleY: Number(e.target.value) } })}
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Rotação</span>
                  <span className="font-mono-tabular">{clip.mask.rotation}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={clip.mask.rotation}
                  onChange={(e) => onUpdateClip({ mask: { ...clip.mask, rotation: Number(e.target.value) } })}
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Difusão Borda</span>
                  <span className="font-mono-tabular">{clip.mask.feather}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={clip.mask.feather}
                  onChange={(e) => onUpdateClip({ mask: { ...clip.mask, feather: Number(e.target.value) } })}
                  className="studio-slider w-full"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>Opacidade da Máscara</span>
                <span className="font-mono-tabular text-[#F59E0B]">{maskOpacity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={maskOpacity}
                onChange={(e) => onUpdateClip({ mask: { ...clip.mask, opacity: Number(e.target.value) } })}
                className="studio-slider w-full"
              />
            </div>
          </>
        )}
      </div>
    );
  }

  // Crop & Stabilizer
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
          <div key={side}>
            <div className="flex justify-between text-[11px] text-zinc-400 capitalize">
              <span>Recorte {side === 'top' ? 'Topo' : side === 'bottom' ? 'Base' : side === 'left' ? 'Esq.' : 'Dir.'}</span>
              <span className="font-mono-tabular text-zinc-200">{clip.crop[side]}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              value={clip.crop[side]}
              onChange={(e) => onUpdateClip({ crop: { ...clip.crop, [side]: Number(e.target.value) } })}
              className="studio-slider w-full"
            />
          </div>
        ))}
      </div>
      <button
        onClick={() => onUpdateClip({ stabilized: !clip.stabilized })}
        className={`w-full min-h-[40px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
          clip.stabilized
            ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
            : 'border-zinc-700 bg-[#050508] text-zinc-200'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5" />
        {clip.stabilized ? 'Estabilizador de Vídeo Ativo ✓' : 'Ativar Estabilizador de Vídeo'}
      </button>
    </div>
  );
};
