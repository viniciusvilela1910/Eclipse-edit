import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import { TRANSITIONS_LIBRARY } from '../data/libraries';
import { TransitionConfig, TransitionType } from '../types/editor';

interface TransitionsModalProps {
  current: TransitionConfig;
  onApply: (cfg: TransitionConfig, applyToAll: boolean) => void;
  onClose: () => void;
}

export const TransitionsModal: React.FC<TransitionsModalProps> = ({
  current,
  onApply,
  onClose,
}) => {
  const [selectedType, setSelectedType] = useState<TransitionType>(current.type || 'dissolve');
  const [duration, setDuration] = useState<number>(current.duration || 0.7);
  const [category, setCategory] = useState<string>('Todas');

  const categories = ['Todas', 'Básico', 'Câmera', 'Movimento', 'Limpar', 'Glitch', 'Luz', 'Forma'];
  const items =
    category === 'Todas'
      ? TRANSITIONS_LIBRARY
      : TRANSITIONS_LIBRARY.filter((t) => t.category === category);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-zinc-800 bg-[#101016] p-5 space-y-4 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-white">Transições Entre Clipes</h3>
            <p className="text-xs text-zinc-400">30+ transições estilo CapCut 100% liberadas</p>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              style={category === cat ? { backgroundColor: 'var(--ed-accent)', color: 'var(--ed-on-accent)' } : undefined}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat ? '' : 'bg-[#050508] text-zinc-400 border border-zinc-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 overflow-y-auto pr-1 flex-1">
          {items.map((tr) => {
            const active = selectedType === tr.id;
            return (
              <button
                key={tr.id}
                onClick={() => setSelectedType(tr.id)}
                className={`min-h-[46px] p-2 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                    : 'border-zinc-800 bg-[#050508] text-zinc-200 hover:border-zinc-700'
                }`}
              >
                <div className="text-xs font-semibold truncate">{tr.label}</div>
                <div className="text-[10px] text-zinc-500">{tr.category}</div>
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5 pt-2 border-t border-zinc-800">
          <div className="flex justify-between text-xs text-zinc-300">
            <span>Duração da Transição</span>
            <span className="font-mono-tabular text-[var(--ed-accent)] font-bold">{duration.toFixed(1)}s</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={3.0}
            step={0.1}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="studio-slider w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => onApply({ type: selectedType, duration }, true)}
            className="min-h-[44px] rounded-xl border border-zinc-700 bg-[#050508] text-xs font-semibold text-zinc-200 hover:border-[var(--ed-accent)] cursor-pointer"
          >
            Aplicar a todos
          </button>
          <button
            onClick={() => onApply({ type: selectedType, duration }, false)}
            style={{ backgroundColor: 'var(--ed-accent)', color: 'var(--ed-on-accent)' }}
            className="min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Aplicar Transição
          </button>
        </div>
      </div>
    </div>
  );
};
