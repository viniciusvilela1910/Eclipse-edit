import React, { useMemo, useState } from 'react';
import { Search, Sparkles, Type, Wand2, X } from 'lucide-react';
import {
  BUILTIN_FONTS,
  COLOR_FILTER_PRESETS,
  FX_LIBRARY,
  TRANSITIONS_LIBRARY,
} from '../data/libraries';
import { FxType } from '../types/editor';

interface SearchToolsModalProps {
  onClose: () => void;
  onSelectToolTab: (tab: 'edit' | 'audio' | 'text' | 'fx' | 'layer' | 'captions' | 'filters' | 'adjust') => void;
  onAddFx: (fxType: FxType, label: string) => void;
  onAddTextWithFont: (fontId: string, fontFamily: string, label: string) => void;
  onApplyFilter: (presetName: string) => void;
}

export const SearchToolsModal: React.FC<SearchToolsModalProps> = ({
  onClose,
  onSelectToolTab,
  onAddFx,
  onAddTextWithFont,
  onApplyFilter,
}) => {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tools = [
      { kind: 'Ferramenta', label: 'Editar / Dividir / Velocidade / Chroma', action: () => onSelectToolTab('edit') },
      { kind: 'Ferramenta', label: 'Áudio / Extrair / 8D / Voz / Beats', action: () => onSelectToolTab('audio') },
      { kind: 'Ferramenta', label: 'Texto / 35+ Fontes / Animações', action: () => onSelectToolTab('text') },
      { kind: 'Ferramenta', label: 'Camada / PiP / Chroma Key / Adesivos', action: () => onSelectToolTab('layer') },
      { kind: 'Ferramenta', label: 'Legendas Automáticas TikTok', action: () => onSelectToolTab('captions') },
      { kind: 'Ferramenta', label: 'Filtros Cinematográficos & Presets', action: () => onSelectToolTab('filters') },
      { kind: 'Ferramenta', label: 'Ajustar Cor / HSL / Máscaras / Crop', action: () => onSelectToolTab('adjust') },
    ];

    const fxs = FX_LIBRARY.map((fx) => ({
      kind: 'Efeito FX',
      label: fx.label,
      action: () => onAddFx(fx.id, fx.label),
    }));

    const fonts = BUILTIN_FONTS.map((f) => ({
      kind: 'Fonte',
      label: f.name,
      action: () => onAddTextWithFont(f.id, f.fontFamily, f.name),
    }));

    const filters = COLOR_FILTER_PRESETS.map((fp) => ({
      kind: 'Filtro',
      label: fp.name,
      action: () => onApplyFilter(fp.name),
    }));

    const transitions = TRANSITIONS_LIBRARY.map((t) => ({
      kind: 'Transição',
      label: t.label,
      action: () => onSelectToolTab('edit'),
    }));

    const all = [...tools, ...fxs, ...filters, ...fonts, ...transitions];
    if (!q) return all.slice(0, 18);
    return all.filter((item) => item.label.toLowerCase().includes(q) || item.kind.toLowerCase().includes(q)).slice(0, 24);
  }, [query, onSelectToolTab, onAddFx, onAddTextWithFont, onApplyFilter]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 backdrop-blur-sm p-4 pt-12">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#101016] p-4 space-y-3 shadow-2xl">
        <div className="flex items-center gap-2 border border-zinc-700 bg-[#050508] rounded-xl px-3">
          <Search className="w-4 h-4 text-[var(--ed-accent)] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar efeito, fonte, filtro ou ferramenta..."
            className="w-full min-h-[42px] bg-transparent text-sm text-white focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Fechar busca"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto space-y-1 pr-1">
          {results.map((r, i) => (
            <button
              key={`${r.kind}_${r.label}_${i}`}
              onClick={() => {
                r.action();
                onClose();
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#050508] border border-zinc-800/80 hover:border-[var(--ed-accent)] flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                {r.kind === 'Efeito FX' ? (
                  <Sparkles className="w-3.5 h-3.5 text-[var(--ed-accent)] shrink-0" />
                ) : r.kind === 'Fonte' ? (
                  <Type className="w-3.5 h-3.5 text-[var(--ed-accent)] shrink-0" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                )}
                <span className="text-xs font-medium text-zinc-100 truncate">{r.label}</span>
              </div>
              <span className="text-[10px] text-zinc-500 shrink-0">{r.kind}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
