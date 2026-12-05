import React, { useRef, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  Disc,
  FileAudio,
  Headphones,
  Layers,
  Mic,
  Plus,
  Scissors,
  Sliders,
  Square,
  Trash2,
  Volume2,
  Waves,
} from 'lucide-react';
import { BUILTIN_SFX } from '../data/libraries';
import { AudioConfig, Clip, VisualizerConfig, VoiceEffectId, VolumeSegment } from '../types/editor';
import { uid } from '../utils/projectHelpers';

interface AudioPanelProps {
  selectedClip: Clip | null;
  currentTime?: number;
  audioLayerCount?: number;
  advancedAudioEnabled?: boolean;
  onExtractAudioFromFile: (file: File) => Promise<void>;
  onExtractAudioFromSelectedVideo: () => Promise<void>;
  onSeparateAudioAndVideo?: () => Promise<void>;
  onAutoSyncAudio?: () => Promise<void>;
  onAlignClipToPlayhead?: () => void;
  onRunAutoBeat: () => Promise<void>;
  onInsertSfx: (sfxId: string, label: string) => Promise<void>;
  onInsertVoiceoverBlob: (blob: Blob, duration: number) => Promise<void>;
  onUpdateAudioConfig: (patch: Partial<AudioConfig>) => void;
  onAddVisualizer: () => void;
  onUpdateVisualizer: (patch: Partial<VisualizerConfig>) => void;
  onOpenTeleprompter: () => void;
}

export const AudioPanel: React.FC<AudioPanelProps> = ({
  selectedClip,
  currentTime = 0,
  audioLayerCount = 0,
  advancedAudioEnabled = true,
  onExtractAudioFromFile,
  onExtractAudioFromSelectedVideo,
  onSeparateAudioAndVideo,
  onAutoSyncAudio,
  onAlignClipToPlayhead,
  onRunAutoBeat,
  onInsertSfx,
  onInsertVoiceoverBlob,
  onUpdateAudioConfig,
  onAddVisualizer,
  onUpdateVisualizer,
  onOpenTeleprompter,
}) => {
  const extractInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recError, setRecError] = useState<string | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const startTsRef = useRef<number>(0);

  const startRecording = async () => {
    setRecError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream);
      recorderRef.current = mr;
      startTsRef.current = Date.now();
      setRecSeconds(0);

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mr.onstop = async () => {
        const dur = Math.max(0.4, (Date.now() - startTsRef.current) / 1000);
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        stream.getTracks().forEach((t) => t.stop());
        await onInsertVoiceoverBlob(blob, Number(dur.toFixed(2)));
      };

      mr.start(100);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecSeconds(Math.floor((Date.now() - startTsRef.current) / 1000));
      }, 250);
    } catch {
      setRecError('Permissão do microfone não concedida neste navegador.');
    }
  };

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    recorderRef.current?.stop();
    setIsRecording(false);
  };

  const voiceEffects: { id: VoiceEffectId; label: string }[] = [
    { id: 'normal', label: 'Normal' },
    { id: 'deep', label: 'Grave' },
    { id: 'chipmunk', label: 'Esquilo' },
    { id: 'robot', label: 'Robô' },
    { id: 'echo', label: 'Eco' },
    { id: 'megaphone', label: 'Megafone' },
    { id: 'reverb', label: 'Reverb Pro' },
    { id: 'bass-boost', label: 'Bass Boost' },
  ];

  const isAudioOrVideo =
    selectedClip && (selectedClip.trackType === 'audio' || selectedClip.trackType === 'main' || selectedClip.trackType === 'overlay');

  const volumeSegments = selectedClip?.audio.volumeSegments || [];

  const handleAddVolumeSegment = () => {
    if (!selectedClip) return;
    const localPlayhead = Math.max(0, Math.min(selectedClip.duration - 0.3, currentTime - selectedClip.startTime));
    const seg: VolumeSegment = {
      id: uid('vseg'),
      startTime: Number(localPlayhead.toFixed(2)),
      endTime: Number(Math.min(selectedClip.duration, localPlayhead + Math.min(2.0, selectedClip.duration * 0.4)).toFixed(2)),
      volume: 40,
    };
    onUpdateAudioConfig({ volumeSegments: [...volumeSegments, seg] });
  };

  const handleUpdateVolumeSegment = (segId: string, patch: Partial<VolumeSegment>) => {
    onUpdateAudioConfig({
      volumeSegments: volumeSegments.map((s) => (s.id === segId ? { ...s, ...patch } : s)),
    });
  };

  const handleDeleteVolumeSegment = (segId: string) => {
    onUpdateAudioConfig({
      volumeSegments: volumeSegments.filter((s) => s.id !== segId),
    });
  };

  return (
    <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
      {busyMsg && (
        <div className="text-xs text-[var(--ed-accent)] bg-[var(--ed-accent)]/10 border border-[var(--ed-accent)]/30 rounded-xl px-3 py-2">
          {busyMsg}
        </div>
      )}

      {/* Extract Audio + Import Audio Layer */}
      <div className="grid grid-cols-2 gap-2">
        <input
          ref={extractInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusyMsg('Extraindo áudio do vídeo via Web Audio API...');
            await onExtractAudioFromFile(f);
            setBusyMsg(null);
            e.target.value = '';
          }}
        />
        <input
          ref={audioFileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusyMsg('Adicionando camada de áudio...');
            await onExtractAudioFromFile(f);
            setBusyMsg(null);
            e.target.value = '';
          }}
        />
        <button
          onClick={() => extractInputRef.current?.click()}
          className="min-h-[42px] rounded-xl border border-[var(--ed-accent)]/40 bg-[var(--ed-accent)]/10 px-3 text-xs font-semibold text-[var(--ed-accent)] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <FileAudio className="w-4 h-4 shrink-0" />
          <span>Extrair Áudio de Vídeo</span>
        </button>

        <button
          onClick={() => audioFileInputRef.current?.click()}
          className="min-h-[42px] rounded-xl border border-zinc-700 bg-[#050508] px-3 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 hover:border-zinc-500 cursor-pointer"
        >
          <AudioWaveform className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>+ Camada de Áudio</span>
        </button>
      </div>

      {/* Audio Layers Header + Separate Audio & Video */}
      <div className="flex items-center justify-between gap-2 bg-[#120B24]/60 border border-[#9333EA]/30 rounded-xl px-3 py-2">
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-200">
          <Layers className="w-3.5 h-3.5 text-[#F59E0B]" />
          <span>Camadas de Áudio ativas: <strong className="text-[#F59E0B]">{audioLayerCount}</strong></span>
        </div>
        <button
          onClick={() => audioFileInputRef.current?.click()}
          className="px-2 py-1 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#F59E0B] text-[10px] font-bold cursor-pointer"
        >
          + Nova Faixa
        </button>
      </div>

      {(selectedClip?.trackType === 'main' || selectedClip?.trackType === 'overlay') && (
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={async () => {
              setBusyMsg('Extraindo cópia do áudio...');
              await onExtractAudioFromSelectedVideo();
              setBusyMsg(null);
            }}
            className="min-h-[38px] rounded-xl border border-zinc-700 bg-[#050508] px-2 text-[11px] font-medium text-zinc-200 hover:border-[var(--ed-accent)]/50 cursor-pointer"
          >
            Extrair Áudio do Clipe
          </button>
          {advancedAudioEnabled && onSeparateAudioAndVideo && (
            <button
              onClick={async () => {
                setBusyMsg('Separando áudio e vídeo em pistas distintas...');
                await onSeparateAudioAndVideo();
                setBusyMsg(null);
              }}
              className="min-h-[38px] rounded-xl border border-[#F59E0B]/50 bg-[#120B24] px-2 text-[11px] font-bold text-[#F59E0B] flex items-center justify-center gap-1.5 hover:bg-[#1B1035] cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Separar Áudio e Vídeo</span>
            </button>
          )}
        </div>
      )}

      {/* Voiceover Recorder + Teleprompter + Auto-Beat */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={isRecording ? stopRecording : () => void startRecording()}
          className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
            isRecording
              ? 'border-rose-500 bg-rose-500/20 text-rose-300'
              : 'border-zinc-700 bg-[#050508] text-zinc-200 hover:border-rose-400/50'
          }`}
        >
          {isRecording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-rose-400" />}
          <span>{isRecording ? `Parar (${recSeconds}s)` : 'Gravar Voz'}</span>
        </button>

        <button
          onClick={onOpenTeleprompter}
          className="min-h-[42px] rounded-xl border border-zinc-700 bg-[#050508] px-2 text-xs font-semibold text-zinc-200 hover:border-[var(--ed-accent)]/50 cursor-pointer"
        >
          Teleprompter
        </button>

        <button
          onClick={async () => {
            setBusyMsg('Detectando batidas (Auto-Beat)...');
            await onRunAutoBeat();
            setBusyMsg(null);
          }}
          className="min-h-[42px] rounded-xl border border-[var(--ed-accent)]/40 bg-[var(--ed-accent)]/10 px-2 text-xs font-semibold text-[var(--ed-accent)] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Disc className="w-3.5 h-3.5" />
          <span>Auto-Beat</span>
        </button>
      </div>

      {recError && <p className="text-xs text-rose-400">{recError}</p>}

      {/* Audio Visualizer (Espectro Musical) */}
      <div className="bg-[#050508] border border-zinc-800 rounded-xl p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ed-accent)]">
            <Activity className="w-4 h-4" />
            <span>Espectro Musical (Audio Visualizer)</span>
          </div>
          <button
            onClick={onAddVisualizer}
            className="px-2.5 py-1 rounded-lg bg-[var(--ed-accent)] text-[var(--ed-on-accent)] text-[11px] font-bold cursor-pointer"
          >
            + Adicionar
          </button>
        </div>

        {selectedClip?.trackType === 'visualizer' && selectedClip.visualizer && (
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {(['bars', 'circular', 'wave'] as const).map((st) => (
              <button
                key={st}
                onClick={() => onUpdateVisualizer({ style: st })}
                className={`py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                  selectedClip.visualizer?.style === st
                    ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                    : 'border-zinc-800 text-zinc-400'
                }`}
              >
                {st === 'bars' ? 'Barras' : st === 'circular' ? 'Circular' : 'Onda'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Selected Audio / Video Clip FX, Volume Segments, Sync & Noise Reduction */}
      {isAudioOrVideo && selectedClip && (
        <div className="bg-[#050508] border border-zinc-800 rounded-xl p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              Volume Base ({selectedClip.name})
            </span>
            <span className="font-mono-tabular text-xs text-[var(--ed-accent)]">{selectedClip.audio.volume}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={200}
            value={selectedClip.audio.volume}
            onChange={(e) => onUpdateAudioConfig({ volume: Number(e.target.value) })}
            className="studio-slider w-full"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>Fade In</span>
                <span className="font-mono-tabular">{selectedClip.audio.fadeIn.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={selectedClip.audio.fadeIn}
                onChange={(e) => onUpdateAudioConfig({ fadeIn: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>Fade Out</span>
                <span className="font-mono-tabular">{selectedClip.audio.fadeOut.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={selectedClip.audio.fadeOut}
                onChange={(e) => onUpdateAudioConfig({ fadeOut: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          </div>

          {/* Per-Segment Volume Control */}
          {advancedAudioEnabled && (
            <div className="bg-[#120B24]/70 border border-[#9333EA]/35 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#F59E0B] flex items-center gap-1">
                  <Sliders className="w-3.5 h-3.5" />
                  Volume por Trecho
                </span>
                <button
                  onClick={handleAddVolumeSegment}
                  className="px-2 py-1 rounded-lg bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Trecho Aqui
                </button>
              </div>
              {volumeSegments.length === 0 ? (
                <p className="text-[10px] text-zinc-400">
                  Ajuste o volume apenas em partes específicas do clipe (ex: abaixar música durante voz).
                </p>
              ) : (
                <div className="space-y-2">
                  {volumeSegments.map((seg, idx) => (
                    <div key={seg.id} className="rounded-lg bg-[#050508] border border-zinc-800 p-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-zinc-300 font-semibold">
                          Trecho #{idx + 1} ({seg.startTime.toFixed(1)}s – {seg.endTime.toFixed(1)}s)
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-[#F59E0B] font-bold">{seg.volume}%</span>
                          <button
                            onClick={() => handleDeleteVolumeSegment(seg.id)}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                            title="Remover trecho"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        value={seg.volume}
                        onChange={(e) => handleUpdateVolumeSegment(seg.id, { volume: Number(e.target.value) })}
                        className="studio-slider w-full"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[9px] text-zinc-400 flex items-center justify-between gap-1">
                          <span>Início</span>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0.1, seg.endTime - 0.1)}
                            step={0.1}
                            value={seg.startTime}
                            onChange={(e) =>
                              handleUpdateVolumeSegment(seg.id, {
                                startTime: Math.max(0, Math.min(seg.endTime - 0.1, Number(e.target.value))),
                              })
                            }
                            className="w-14 rounded bg-[#101016] border border-zinc-700 px-1 py-0.5 text-zinc-200 font-mono-tabular"
                          />
                        </label>
                        <label className="text-[9px] text-zinc-400 flex items-center justify-between gap-1">
                          <span>Fim</span>
                          <input
                            type="number"
                            min={seg.startTime + 0.1}
                            max={selectedClip.duration}
                            step={0.1}
                            value={seg.endTime}
                            onChange={(e) =>
                              handleUpdateVolumeSegment(seg.id, {
                                endTime: Math.min(selectedClip.duration, Math.max(seg.startTime + 0.1, Number(e.target.value))),
                              })
                            }
                            className="w-14 rounded bg-[#101016] border border-zinc-700 px-1 py-0.5 text-zinc-200 font-mono-tabular"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Audio Synchronization Controls */}
          {advancedAudioEnabled && (
            <div className="bg-[#120B24]/70 border border-[#9333EA]/35 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#F59E0B]">Sincronização de Áudio</span>
                <span className="font-mono-tabular text-zinc-200">
                  {(selectedClip.audio.syncOffset ?? 0) >= 0 ? '+' : ''}
                  {(selectedClip.audio.syncOffset ?? 0).toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={-3}
                max={3}
                step={0.05}
                value={selectedClip.audio.syncOffset ?? 0}
                onChange={(e) => onUpdateAudioConfig({ syncOffset: Number(e.target.value) })}
                className="studio-slider w-full"
              />
              <div className="grid grid-cols-4 gap-1">
                <button
                  onClick={() =>
                    onUpdateAudioConfig({
                      syncOffset: Number(Math.max(-5, (selectedClip.audio.syncOffset ?? 0) - 0.05).toFixed(2)),
                    })
                  }
                  className="py-1 rounded bg-[#050508] border border-zinc-800 text-[10px] text-zinc-200 cursor-pointer"
                >
                  -50ms
                </button>
                <button
                  onClick={() =>
                    onUpdateAudioConfig({
                      syncOffset: Number(Math.min(5, (selectedClip.audio.syncOffset ?? 0) + 0.05).toFixed(2)),
                    })
                  }
                  className="py-1 rounded bg-[#050508] border border-zinc-800 text-[10px] text-zinc-200 cursor-pointer"
                >
                  +50ms
                </button>
                {onAlignClipToPlayhead && (
                  <button
                    onClick={onAlignClipToPlayhead}
                    className="py-1 rounded bg-[#050508] border border-zinc-800 text-[10px] text-zinc-200 cursor-pointer"
                  >
                    Alinhar
                  </button>
                )}
                {onAutoSyncAudio && (
                  <button
                    onClick={async () => {
                      setBusyMsg('Sincronizando áudio pelas batidas...');
                      await onAutoSyncAudio();
                      setBusyMsg(null);
                    }}
                    className="py-1 rounded bg-[#F59E0B] text-[#050508] text-[10px] font-bold cursor-pointer"
                  >
                    Auto-Sync
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Noise Reduction + 8D Surround */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onUpdateAudioConfig({ noiseReducer: !selectedClip.audio.noiseReducer })}
                className={`min-h-[36px] rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  selectedClip.audio.noiseReducer
                    ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F59E0B]'
                    : 'border-zinc-800 text-zinc-300'
                }`}
              >
                Redução de Ruído
              </button>
              <button
                onClick={() => onUpdateAudioConfig({ surround8D: !selectedClip.audio.surround8D })}
                className={`min-h-[36px] rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  selectedClip.audio.surround8D
                    ? 'border-[#9333EA] bg-[#9333EA]/25 text-white'
                    : 'border-zinc-800 text-zinc-300'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                Áudio 8D Surround
              </button>
            </div>

            {selectedClip.audio.noiseReducer && (
              <div className="bg-[#101016] border border-zinc-800 rounded-lg px-2.5 py-2 space-y-1">
                <div className="flex justify-between text-[10px] text-zinc-300">
                  <span>Intensidade da Redução de Ruído</span>
                  <span className="font-mono-tabular text-[#F59E0B]">{selectedClip.audio.noiseThreshold ?? 60}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={selectedClip.audio.noiseThreshold ?? 60}
                  onChange={(e) => onUpdateAudioConfig({ noiseThreshold: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
            )}
          </div>

          <div>
            <div className="text-[11px] text-zinc-400 mb-1.5">Efeitos de Áudio &amp; Voz</div>
            <div className="grid grid-cols-4 gap-1.5">
              {voiceEffects.map((ve) => (
                <button
                  key={ve.id}
                  onClick={() => onUpdateAudioConfig({ voiceEffect: ve.id })}
                  className={`py-1.5 px-1 rounded-lg text-[10px] border cursor-pointer truncate ${
                    selectedClip.audio.voiceEffect === ve.id
                      ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)] font-bold'
                      : 'border-zinc-800 text-zinc-300'
                  }`}
                >
                  {ve.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Built-in SFX Library */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
          <Waves className="w-3.5 h-3.5 text-[var(--ed-accent)]" />
          Efeitos Sonoros Integrados (SFX)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {BUILTIN_SFX.map((sfx) => (
            <button
              key={sfx.id}
              onClick={() => void onInsertSfx(sfx.id, sfx.name)}
              className="min-h-[36px] px-2.5 rounded-lg border border-zinc-800 bg-[#050508] text-[11px] text-zinc-200 hover:border-[var(--ed-accent)]/60 truncate cursor-pointer text-left"
            >
              + {sfx.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
