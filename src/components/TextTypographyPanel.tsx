import React, { useRef, useState } from 'react';
import { Crosshair, Plus, Sparkles, Type, Upload } from 'lucide-react';
import {
  BUILTIN_FONTS,
  TEXT_IN_ANIMS,
  TEXT_LOOP_ANIMS,
  TEXT_OUT_ANIMS,
} from '../data/libraries';
import { Clip, CustomFont, TextConfig } from '../types/editor';

interface TextTypographyPanelProps {
  clip: Clip;
  customFonts: CustomFont[];
  onUpdateText: (patch: Partial<TextConfig>) => void;
  onImportFont: (file: File) => Promise<void>;
  onStartMotionTracking: () => void;
}

export const TextTypographyPanel: React.FC<TextTypographyPanelProps> = ({
  clip,
  customFonts,
  onUpdateText,
  onImportFont,
  onStartMotionTracking,
}) => {
  const [subTab, setSubTab] = useState<'texto' | 'fontes' | 'estilo' | 'animacao'>('texto');
  const [fontCategory, setFontCategory] = useState<string>('Todas');
  const fontInputRef = useRef<HTMLInputElement>(null);

  const tc = clip.text;
  if (!tc) return null;

  const categories = ['Todas', 'Destaques', 'Impacto', 'Display', 'Gamer', 'Caligrafia', 'Editorial', 'Importadas'];

  const allFonts = [
    ...customFonts.map((cf) => ({
      id: cf.id,
      name: cf.name,
      category: 'Importadas',
      fontFamily: cf.fontFamily,
      weight: '700',
      style: 'normal',
    })),
    ...BUILTIN_FONTS,
  ];

  const filteredFonts =
    fontCategory === 'Todas' ? allFonts : allFonts.filter((f) => f.category === fontCategory);

  return (
    <div className="space-y-3">
      {/* Sub-tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#050508] border border-zinc-800">
        {(
          [
            ['texto', 'Texto'],
            ['fontes', 'Fontes (35+)'],
            ['estilo', 'Estilo'],
            ['animacao', 'Animação'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubTab(id)}
            className={`min-h-[34px] rounded-lg text-[11px] font-semibold transition cursor-pointer ${
              subTab === id ? 'bg-[var(--ed-accent)] text-[var(--ed-on-accent)]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'texto' && (
        <div className="space-y-3">
          <textarea
            value={tc.content}
            onChange={(e) => onUpdateText({ content: e.target.value })}
            rows={3}
            className="w-full rounded-xl border border-zinc-700 bg-[#050508] p-3 text-sm text-white focus:border-[var(--ed-accent)] focus:outline-none"
            placeholder="Digite seu texto ou legenda..."
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onUpdateText({ captionMode: !tc.captionMode })}
              className={`min-h-[40px] rounded-xl border px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                tc.captionMode
                  ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                  : 'border-zinc-700 bg-[#050508] text-zinc-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Legenda TikTok
            </button>
            <button
              onClick={onStartMotionTracking}
              className="min-h-[40px] rounded-xl border border-[var(--ed-accent-2)]/50 bg-[var(--ed-accent-2)]/15 px-3 text-xs font-semibold text-white flex items-center justify-center gap-1.5 hover:bg-[var(--ed-accent-2)]/25 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
              Rastrear Ponto
            </button>
          </div>

          {tc.captionMode && (
            <label className="flex items-center justify-between text-xs text-zinc-300 bg-[#050508] p-2.5 rounded-xl border border-zinc-800">
              <span>Cor de Destaque Palavra-por-Palavra</span>
              <input
                type="color"
                value={tc.captionHighlightColor}
                onChange={(e) => onUpdateText({ captionHighlightColor: e.target.value })}
                className="w-8 h-7 rounded bg-transparent cursor-pointer"
              />
            </label>
          )}

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Tamanho</span>
              <span className="font-mono-tabular text-zinc-200">{tc.fontSize}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={130}
              value={tc.fontSize}
              onChange={(e) => onUpdateText({ fontSize: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
        </div>
      )}

      {subTab === 'fontes' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <input
              ref={fontInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onImportFont(f);
              }}
            />
            <button
              onClick={() => fontInputRef.current?.click()}
              className="w-full min-h-[40px] rounded-xl border border-dashed border-[var(--ed-accent)]/60 bg-[var(--ed-accent)]/10 px-3 text-xs font-bold text-[var(--ed-accent)] flex items-center justify-center gap-2 hover:bg-[var(--ed-accent)]/20 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              + Importar Fonte (.ttf / .otf do DaFont)
            </button>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setFontCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  fontCategory === cat
                    ? 'bg-[var(--ed-accent)] text-[var(--ed-on-accent)]'
                    : 'bg-[#050508] text-zinc-400 border border-zinc-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
            {filteredFonts.map((f) => {
              const active = tc.fontId === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() =>
                    onUpdateText({
                      fontId: f.id,
                      fontFamily: f.fontFamily,
                      italic: f.style === 'italic',
                    })
                  }
                  className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer truncate ${
                    active
                      ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                      : 'border-zinc-800 bg-[#050508] text-zinc-200 hover:border-zinc-700'
                  }`}
                  style={{
                    fontFamily: f.fontFamily,
                    fontStyle: f.style || 'normal',
                  }}
                >
                  <div className="text-sm truncate">{f.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'estilo' && (
        <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
          <div className="grid grid-cols-3 gap-2">
            <label className="flex flex-col gap-1 text-[11px] text-zinc-400 bg-[#050508] p-2 rounded-xl border border-zinc-800">
              <span>Cor Texto</span>
              <input
                type="color"
                value={tc.color}
                onChange={(e) => onUpdateText({ color: e.target.value, useGradient: false })}
                className="w-full h-7 rounded bg-transparent cursor-pointer"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-zinc-400 bg-[#050508] p-2 rounded-xl border border-zinc-800">
              <span>Contorno</span>
              <input
                type="color"
                value={tc.strokeColor}
                onChange={(e) => onUpdateText({ strokeColor: e.target.value })}
                className="w-full h-7 rounded bg-transparent cursor-pointer"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-zinc-400 bg-[#050508] p-2 rounded-xl border border-zinc-800">
              <span>Brilho Neon</span>
              <input
                type="color"
                value={tc.glowColor}
                onChange={(e) => onUpdateText({ glowColor: e.target.value })}
                className="w-full h-7 rounded bg-transparent cursor-pointer"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#050508] p-2.5 rounded-xl border border-zinc-800">
            <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={tc.useGradient}
                onChange={(e) => onUpdateText({ useGradient: e.target.checked })}
                style={{ accentColor: 'var(--ed-accent)' }}
              />
              Gradiente no Texto
            </label>
            {tc.useGradient && (
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={tc.gradientFrom}
                  onChange={(e) => onUpdateText({ gradientFrom: e.target.value })}
                  className="w-7 h-6 rounded cursor-pointer"
                />
                <input
                  type="color"
                  value={tc.gradientTo}
                  onChange={(e) => onUpdateText({ gradientTo: e.target.value })}
                  className="w-7 h-6 rounded cursor-pointer"
                />
              </div>
            )}
          </div>

          {[
            { label: 'Espessura Contorno', val: tc.strokeWidth, min: 0, max: 16, key: 'strokeWidth' as const },
            { label: 'Brilho Neon', val: tc.glowIntensity, min: 0, max: 100, key: 'glowIntensity' as const },
            { label: 'Sombra', val: tc.shadowBlur, min: 0, max: 40, key: 'shadowBlur' as const },
            { label: 'Fundo Opacidade', val: tc.bgOpacity, min: 0, max: 100, key: 'bgOpacity' as const },
            { label: 'Curvatura (Arco)', val: tc.curvature, min: -100, max: 100, key: 'curvature' as const },
            { label: 'Espaçamento Letras', val: tc.letterSpacing, min: -4, max: 24, key: 'letterSpacing' as const },
          ].map((item) => (
            <div key={item.key} className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>{item.label}</span>
                <span className="font-mono-tabular text-zinc-200">{item.val}</span>
              </div>
              <input
                type="range"
                min={item.min}
                max={item.max}
                value={item.val}
                onChange={(e) => onUpdateText({ [item.key]: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          ))}
        </div>
      )}

      {subTab === 'animacao' && (
        <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-zinc-300 font-semibold">
              <span>Entrada (In)</span>
              <span className="font-mono-tabular text-[var(--ed-accent)]">{tc.animInDuration.toFixed(1)}s</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {TEXT_IN_ANIMS.map((a) => (
                <button
                  key={a.id}
                  onClick={() => onUpdateText({ animIn: a.id })}
                  className={`min-h-[32px] px-2 rounded-lg text-[11px] truncate border cursor-pointer ${
                    tc.animIn === a.id
                      ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                      : 'border-zinc-800 bg-[#050508] text-zinc-300'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0.1}
              max={5.0}
              step={0.1}
              value={tc.animInDuration}
              onChange={(e) => onUpdateText({ animInDuration: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-zinc-300 font-semibold">
              <span>Saída (Out)</span>
              <span className="font-mono-tabular text-[var(--ed-accent-2)]">{tc.animOutDuration.toFixed(1)}s</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {TEXT_OUT_ANIMS.map((a) => (
                <button
                  key={a.id}
                  onClick={() => onUpdateText({ animOut: a.id })}
                  className={`min-h-[32px] px-2 rounded-lg text-[11px] truncate border cursor-pointer ${
                    tc.animOut === a.id
                      ? 'border-[var(--ed-accent-2)] bg-[var(--ed-accent-2)]/20 text-white'
                      : 'border-zinc-800 bg-[#050508] text-zinc-300'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0.1}
              max={5.0}
              step={0.1}
              value={tc.animOutDuration}
              onChange={(e) => onUpdateText({ animOutDuration: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-zinc-300 font-semibold">
              <span>Loop Contínuo</span>
              <span className="font-mono-tabular text-zinc-200">{tc.animLoopSpeed.toFixed(1)}s</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {TEXT_LOOP_ANIMS.map((a) => (
                <button
                  key={a.id}
                  onClick={() => onUpdateText({ animLoop: a.id })}
                  className={`min-h-[32px] px-2 rounded-lg text-[11px] truncate border cursor-pointer ${
                    tc.animLoop === a.id
                      ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                      : 'border-zinc-800 bg-[#050508] text-zinc-300'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0.1}
              max={5.0}
              step={0.1}
              value={tc.animLoopSpeed}
              onChange={(e) => onUpdateText({ animLoopSpeed: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
        </div>
      )}
    </div>
  );
};
