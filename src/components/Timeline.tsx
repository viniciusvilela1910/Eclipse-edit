import React, { useEffect, useRef, useState } from 'react';
import {
  Diamond,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Clip, MediaAsset, Project } from '../types/editor';
import { getProjectDuration } from '../utils/projectHelpers';

interface TimelineProps {
  project: Project;
  assets: Map<string, MediaAsset>;
  currentTime: number;
  zoom: number;
  snapEnabled: boolean;
  selectedClipId: string | null;
  mainAudioMuted: boolean;
  onSeek: (time: number) => void;
  onChangeZoom: (z: number) => void;
  onSelectClip: (id: string | null) => void;
  onDeleteClip: (clipId: string) => void;
  onToggleMainAudioMute: () => void;
  onAddMoreMainMedia: () => void;
  onAddTextAtPlayhead: () => void;
  onAddLayerAtPlayhead: () => void;
  onAddEffectAtPlayhead: () => void;
  onOpenOrbitQuickMenu: () => void;
  onUpdateClipTiming: (clipId: string, newStart: number, newDuration: number) => void;
  onReorderMainClip: (clipId: string, newIndex: number) => void;
  onOpenTransition: (clipId: string) => void;
}

function formatMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Exact CapCut Bowtie Transition SVG inside white square
const BowtieIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" className="w-3 h-3 fill-current" aria-hidden="true">
    <path d="M2.5 3.5v9l5-4.5-5-4.5zm11 0l-5 4.5 5 4.5v-9z" />
  </svg>
);

// Exact CapCut Orbit/Atom Button Icon at Bottom-Left (theme-aware)
const CyanOrbitIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" style={{ stroke: 'var(--ed-accent, #00E5EE)' }} strokeWidth="1.8" aria-hidden="true">
    <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-35 12 12)" />
    <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(35 12 12)" />
    <circle cx="12" cy="12" r="2" style={{ fill: 'var(--ed-accent, #00E5EE)' }} stroke="none" />
  </svg>
);

export const Timeline: React.FC<TimelineProps> = ({
  project,
  assets,
  currentTime,
  zoom,
  snapEnabled,
  selectedClipId,
  mainAudioMuted,
  onSeek,
  onChangeZoom,
  onSelectClip,
  onDeleteClip,
  onToggleMainAudioMute,
  onAddMoreMainMedia,
  onAddTextAtPlayhead,
  onAddEffectAtPlayhead,
  onOpenOrbitQuickMenu,
  onUpdateClipTiming,
  onReorderMainClip,
  onOpenTransition,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(360);
  const [isScrubbing, setIsScrubbing] = useState(false);

  // Main clip Drag & Drop reorder state
  const [dragReorder, setDragReorder] = useState<{
    clipId: string;
    deltaX: number;
    targetIndex: number;
  } | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setViewportWidth(el.clientWidth);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const projectDur = getProjectDuration(project);
  const totalDuration = Math.max(15, projectDur + 4);
  const selectedClipObj = project.clips.find((c) => c.id === selectedClipId) || null;

  const snapTime = (rawTime: number, excludeClipId?: string): number => {
    if (!snapEnabled) return Math.max(0, Number(rawTime.toFixed(2)));
    const threshold = 10 / zoom;
    const candidates: number[] = [0, currentTime, ...project.globalBeatMarkers];
    for (const c of project.clips) {
      if (c.id === excludeClipId) continue;
      candidates.push(c.startTime, c.startTime + c.duration);
    }
    for (const cand of candidates) {
      if (Math.abs(rawTime - cand) <= threshold) {
        return Math.max(0, Number(cand.toFixed(2)));
      }
    }
    return Math.max(0, Number(rawTime.toFixed(2)));
  };

  // Finger/mouse horizontal drag anywhere on timeline to scrub under center needle
  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const startX = e.clientX;
    const origTime = currentTime;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (!moved && Math.abs(dx) < 3) return;
      if (!moved) {
        moved = true;
        setIsScrubbing(true);
      }
      const nextTime = Math.max(0, Math.min(projectDur, origTime - dx / zoom));
      onSeek(Number(nextTime.toFixed(2)));
    };
    const onUp = () => {
      setIsScrubbing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      onChangeZoom(Math.max(30, Math.min(180, zoom - e.deltaY * 0.2)));
      return;
    }
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const nextTime = Math.max(0, Math.min(projectDur, currentTime + delta / zoom));
    onSeek(Number(nextTime.toFixed(2)));
  };

  const mainClips = project.clips
    .filter((c) => c.trackType === 'main')
    .sort((a, b) => a.startTime - b.startTime);
  const overlayClips = project.clips
    .filter((c) => c.trackType === 'overlay')
    .sort((a, b) => a.startTime - b.startTime);
  const audioClips = project.clips
    .filter((c) => c.trackType === 'audio')
    .sort((a, b) => a.startTime - b.startTime);
  const textClips = project.clips
    .filter((c) => c.trackType === 'text')
    .sort((a, b) => a.startTime - b.startTime);
  const fxClips = project.clips
    .filter((c) => c.trackType === 'fx' || c.trackType === 'visualizer')
    .sort((a, b) => a.startTime - b.startTime);

  const startClipDrag = (
    e: React.PointerEvent,
    clip: Clip,
    mode: 'move' | 'trim-left' | 'trim-right',
    mainIdx = 0
  ) => {
    e.stopPropagation();
    onSelectClip(clip.id);
    const startX = e.clientX;
    const origStart = clip.startTime;
    const origDur = clip.duration;
    let draggingReorderStarted = false;
    let latestTargetIdx = mainIdx;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dt = dx / zoom;

      if (mode === 'move') {
        if (clip.trackType === 'main') {
          if (Math.abs(dx) > 8 || draggingReorderStarted) {
            draggingReorderStarted = true;
            const draggedCenterTime = origStart + origDur / 2 + dt;
            let tIdx = mainClips.length - 1;
            for (let i = 0; i < mainClips.length; i++) {
              const mc = mainClips[i];
              const mcMid = mc.startTime + mc.duration / 2;
              if (draggedCenterTime < mcMid) {
                tIdx = i;
                break;
              }
            }
            latestTargetIdx = Math.max(0, Math.min(mainClips.length - 1, tIdx));
            setDragReorder({
              clipId: clip.id,
              deltaX: dx,
              targetIndex: latestTargetIdx,
            });
          }
          return;
        }
        const snapped = snapTime(Math.max(0, origStart + dt), clip.id);
        onUpdateClipTiming(clip.id, snapped, origDur);
      } else if (mode === 'trim-left') {
        const maxShift = origDur - 0.25;
        const delta = Math.min(maxShift, Math.max(-origStart, dt));
        const nextStart = snapTime(origStart + delta, clip.id);
        const nextDur = Math.max(0.25, origDur - (nextStart - origStart));
        onUpdateClipTiming(clip.id, nextStart, nextDur);
      } else {
        const rawEnd = Math.max(origStart + 0.25, origStart + origDur + dt);
        const snappedEnd = snapTime(rawEnd, clip.id);
        onUpdateClipTiming(clip.id, origStart, Math.max(0.25, snappedEnd - origStart));
      }
    };

    const onUp = () => {
      if (draggingReorderStarted) {
        onReorderMainClip(clip.id, latestTargetIdx);
        setDragReorder(null);
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const mainTrackEndPx = mainClips.reduce((acc, c) => Math.max(acc, (c.startTime + c.duration) * zoom), 0);

  const stepSec = zoom >= 110 ? 1 : 3;
  const ticks: number[] = [];
  for (let t = 0; t <= totalDuration; t += stepSec) ticks.push(t);

  const trackTranslateX = viewportWidth / 2 - currentTime * zoom;

  return (
    <div className="bg-transparent flex flex-col select-none shrink-0 relative z-10">
      {/* Main Stacked Viewport with CapCut Fixed White Center Needle */}
      <div
        ref={viewportRef}
        onPointerDown={handleScrubPointerDown}
        onWheel={handleWheel}
        className={`relative overflow-hidden pt-1 pb-2 touch-none ${isScrubbing ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {/* CapCut Timecode Pinned Top-Left: 00:07 / 00:15 */}
        <div className="absolute top-1 left-3 z-30 bg-[#0B0C0E]/90 pr-2 font-mono-tabular text-[11px] leading-5 flex items-center gap-0.5 pointer-events-none">
          <span className="text-white font-medium">{formatMMSS(currentTime)}</span>
          <span className="text-zinc-500">/</span>
          <span className="text-zinc-500">{formatMMSS(projectDur)}</span>
        </div>

        {/* Quick 1-Tap Delete Selected Clip Button (Top-Right of Ruler) */}
        {selectedClipObj && (
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteClip(selectedClipObj.id);
            }}
            className="absolute top-0.5 right-2 z-30 h-6 px-2 rounded bg-[#1A1B1E]/95 border border-rose-500/40 text-rose-400 hover:bg-rose-600 hover:text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition"
            title={`Apagar clipe selecionado (${selectedClipObj.name})`}
          >
            <Trash2 className="w-3 h-3" />
            <span>Apagar</span>
          </button>
        )}

        {/* Sliding Tracks Container */}
        <div
          style={{
            transform: `translate3d(${trackTranslateX}px, 0, 0)`,
            width: `${Math.max(1400, totalDuration * zoom + 500)}px`,
          }}
          className="relative space-y-1.5 will-change-transform"
        >
          {/* Time Ruler Ticks (00:03  •  00:06  •  00:09  •  00:12  •  00:15) */}
          <div className="relative h-5">
            {ticks.map((t) => (
              <div
                key={t}
                style={{ left: `${t * zoom}px` }}
                className="absolute top-0 bottom-0 flex items-center text-[10px] font-mono-tabular text-zinc-500 -translate-x-1/2 pointer-events-none"
              >
                <span>{formatMMSS(t)}</span>
              </div>
            ))}
            {ticks.slice(0, -1).map((t) => (
              <div
                key={`dot_${t}`}
                style={{ left: `${(t + stepSec / 2) * zoom}px` }}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[3px] h-[3px] rounded-full bg-zinc-600 pointer-events-none"
              />
            ))}
            {project.globalBeatMarkers.map((bt, idx) => (
              <div
                key={`${bt}_${idx}`}
                style={{ left: `${bt * zoom}px` }}
                className="absolute bottom-0 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#00E5EE] shadow-[0_0_5px_#00E5EE] pointer-events-none"
              />
            ))}
          </div>

          {/* PISTA 1: Vídeo Principal (Thumbnails, Bowtie White Squares, 1.6x Badge, Mute Icon, White + Square) */}
          <div className="relative h-12 flex items-center">
            {mainClips.map((clip, idx) => {
              const isSelected = clip.id === selectedClipId;
              const isDraggingThis = dragReorder?.clipId === clip.id;
              const asset = clip.assetId ? assets.get(clip.assetId) : undefined;
              const leftPx = clip.startTime * zoom + (isDraggingThis ? dragReorder.deltaX : 0);
              const widthPx = Math.max(36, clip.duration * zoom);
              const thumbCount = Math.max(1, Math.ceil(widthPx / 44));
              const speedLabel =
                clip.speed.mode === 'curve'
                  ? 'Curva'
                  : Math.abs(clip.speed.rate - 1) > 0.05
                  ? `${clip.speed.rate.toFixed(1)}x`
                  : null;

              return (
                <React.Fragment key={clip.id}>
                  <div
                    onPointerDown={(e) => startClipDrag(e, clip, 'move', idx)}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={`absolute top-0 bottom-0 rounded-[4px] overflow-hidden transition-shadow ${
                      isDraggingThis
                        ? 'ring-2 ring-[#00E5EE] z-40 opacity-85 scale-[1.03] shadow-2xl cursor-grabbing'
                        : isSelected
                        ? 'ring-2 ring-white z-10 cursor-grab'
                        : 'border border-zinc-800/70 cursor-grab'
                    }`}
                  >
                    {/* Real Frame Thumbnails Filmstrip */}
                    <div className="absolute inset-0 flex bg-[#16171A]">
                      {Array.from({ length: thumbCount }).map((_, ti) =>
                        asset?.thumbnailUrl ? (
                          <img
                            key={ti}
                            src={asset.thumbnailUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-full flex-1 object-cover pointer-events-none"
                          />
                        ) : (
                          <div
                            key={ti}
                            className="h-full flex-1 border-r border-zinc-800/50"
                            style={{ background: asset?.bgStyle || '#1D1E24' }}
                          />
                        )
                      )}
                    </div>

                    {/* CapCut Top-Left Mute / Speed Indicators inside Thumbnail */}
                    <div className="absolute top-1 left-1.5 z-10 flex items-center gap-1 pointer-events-none">
                      {(clip.audio.muted || mainAudioMuted) && (
                        <span className="px-1 py-0.5 rounded bg-black/55 text-white flex items-center">
                          <VolumeX className="w-2.5 h-2.5" />
                        </span>
                      )}
                      {speedLabel && (
                        <span className="px-1 py-0.5 rounded bg-black/65 text-[9px] font-mono-tabular font-semibold text-white">
                          {speedLabel}
                        </span>
                      )}
                    </div>

                    {/* Quick 1-tap Trash icon on selected clip */}
                    {isSelected && widthPx >= 52 && (
                      <button
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteClip(clip.id);
                        }}
                        className="absolute bottom-1 right-3.5 z-30 w-5 h-5 rounded bg-black/80 text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer"
                        title="Apagar este clipe"
                        aria-label="Apagar este clipe"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}

                    {clip.keyframes.map((kf) => (
                      <div
                        key={kf.id}
                        style={{ left: `${Math.max(8, Math.min(widthPx - 8, kf.time * zoom))}px` }}
                        className="absolute bottom-1 -translate-x-1/2 z-10 pointer-events-none"
                      >
                        <Diamond className="w-2.5 h-2.5 text-[#00E5EE] fill-[#00E5EE]" />
                      </div>
                    ))}

                    {/* White CapCut Left/Right Trim Handles */}
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-left', idx)}
                      className={`absolute left-0 top-0 bottom-0 w-3 cursor-ew-resize z-20 flex items-center justify-center ${
                        isSelected ? 'bg-white' : 'bg-transparent hover:bg-white/40'
                      }`}
                    >
                      {isSelected && <div className="w-[1.5px] h-4 bg-black rounded" />}
                    </div>
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-right', idx)}
                      className={`absolute right-0 top-0 bottom-0 w-3 cursor-ew-resize z-20 flex items-center justify-center ${
                        isSelected ? 'bg-white' : 'bg-transparent hover:bg-white/40'
                      }`}
                    >
                      {isSelected && <div className="w-[1.5px] h-4 bg-black rounded" />}
                    </div>
                  </div>

                  {/* Exact CapCut White Square Bowtie Transition Button between cuts */}
                  {idx > 0 && !dragReorder && (
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTransition(clip.id);
                      }}
                      style={{ left: `${clip.startTime * zoom}px` }}
                      className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-5 h-5 rounded-[4px] flex items-center justify-center shadow-md cursor-pointer transition ${
                        clip.transitionIn && clip.transitionIn.type !== 'none'
                          ? 'bg-[#00E5EE] text-[#050708]'
                          : 'bg-white text-[#0B0C0E] hover:scale-110'
                      }`}
                      title="Abrir Transições"
                    >
                      <BowtieIcon />
                    </button>
                  )}
                </React.Fragment>
              );
            })}

            {/* Insertion indicator during Drag & Drop Reorder */}
            {dragReorder && mainClips[dragReorder.targetIndex] && (
              <div
                style={{
                  left: `${
                    dragReorder.targetIndex > mainClips.findIndex((c) => c.id === dragReorder.clipId)
                      ? (mainClips[dragReorder.targetIndex].startTime + mainClips[dragReorder.targetIndex].duration) * zoom
                      : mainClips[dragReorder.targetIndex].startTime * zoom
                  }px`,
                }}
                className="absolute top-0 bottom-0 w-1 bg-[#00E5EE] shadow-[0_0_12px_#00E5EE] z-50 pointer-events-none"
              />
            )}

            {/* CapCut End Cap + White Rounded-Square "+" Button */}
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onAddMoreMainMedia();
              }}
              style={{ left: `${mainTrackEndPx + 12}px` }}
              className="absolute top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-white text-[#0B0C0E] hover:bg-[#00E5EE] flex items-center justify-center shadow-md cursor-pointer z-20 transition"
              title="Adicionar mais vídeos ou fotos da galeria"
              aria-label="Adicionar clipe"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>

          {/* PISTA 2: Camada / Overlay (Thumbnails filmstrip just like photo) */}
          {overlayClips.length > 0 && (
            <div className="relative h-9 flex items-center">
              {overlayClips.map((clip) => {
                const isSelected = clip.id === selectedClipId;
                const asset = clip.assetId ? assets.get(clip.assetId) : undefined;
                const leftPx = clip.startTime * zoom;
                const widthPx = Math.max(32, clip.duration * zoom);
                const thumbCount = Math.max(1, Math.ceil(widthPx / 40));
                return (
                  <div
                    key={clip.id}
                    onPointerDown={(e) => startClipDrag(e, clip, 'move')}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={`absolute top-0 bottom-0 rounded-[4px] overflow-hidden cursor-pointer flex items-center ${
                      isSelected ? 'ring-2 ring-white z-10' : 'border border-zinc-700/70'
                    }`}
                  >
                    <div className="absolute inset-0 flex bg-[#16171A]">
                      {Array.from({ length: thumbCount }).map((_, ti) =>
                        asset?.thumbnailUrl ? (
                          <img
                            key={ti}
                            src={asset.thumbnailUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-full flex-1 object-cover pointer-events-none"
                          />
                        ) : (
                          <div key={ti} className="h-full flex-1 bg-zinc-800/80" />
                        )
                      )}
                    </div>
                    <span className="relative z-10 px-1.5 text-[10px] font-semibold text-white drop-shadow truncate pointer-events-none">
                      {clip.name}
                    </span>
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-left')}
                      className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-white/30 hover:bg-white z-20"
                    />
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-right')}
                      className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-white/30 hover:bg-white z-20"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* PISTA 3: Áudio Extraído / Música (Exact CapCut Teal Bar with Cyan Center Waveform) */}
          {audioClips.length > 0 && (
            <div className="relative h-8 flex items-center">
              {audioClips.map((clip) => {
                const isSelected = clip.id === selectedClipId;
                const asset = clip.assetId ? assets.get(clip.assetId) : undefined;
                const leftPx = clip.startTime * zoom;
                const widthPx = Math.max(36, clip.duration * zoom);
                return (
                  <div
                    key={clip.id}
                    onPointerDown={(e) => startClipDrag(e, clip, 'move')}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={`absolute top-0 bottom-0 rounded-md overflow-hidden cursor-pointer bg-[#154E54] ${
                      isSelected ? 'ring-2 ring-white z-10' : 'border border-[#2DD4BF]/25'
                    }`}
                  >
                    {asset?.waveform && (
                      <div className="absolute inset-x-1 inset-y-1 flex items-center gap-[1px] pointer-events-none opacity-90">
                        {asset.waveform.slice(0, Math.max(18, Math.floor(widthPx / 3))).map((pk, wi) => (
                          <div
                            key={wi}
                            className="flex-1 bg-[#22D3EE] rounded-full"
                            style={{ height: `${Math.max(12, Math.round(pk * 85))}%` }}
                          />
                        ))}
                      </div>
                    )}

                    {(asset?.beats || clip.beatMarkers || []).map((bt, bi) => {
                      if (bt < 0 || bt > clip.duration) return null;
                      return (
                        <div
                          key={`${bt}_${bi}`}
                          style={{ left: `${bt * zoom}px` }}
                          className="absolute bottom-1 w-1.5 h-1.5 -translate-x-1/2 rounded-full bg-white shadow pointer-events-none z-10"
                        />
                      );
                    })}

                    <div className="relative z-10 px-2 h-full flex items-center text-[11px] font-medium text-white drop-shadow truncate pointer-events-none">
                      {clip.name}
                    </div>
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-left')}
                      className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-white/15 hover:bg-white z-20"
                    />
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-right')}
                      className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-white/15 hover:bg-white z-20"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* PISTA 4: Texto (+ Adicionar texto bar matching photo) */}
          <div className="relative h-7 flex items-center">
            {textClips.length === 0 ? (
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onAddTextAtPlayhead();
                }}
                style={{ left: `0px`, width: `${Math.max(260, mainTrackEndPx)}px` }}
                className="absolute top-0 bottom-0 rounded-md bg-[#17181C]/95 hover:bg-[#1E2026] text-[11px] font-medium text-zinc-500 hover:text-zinc-200 px-3 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar texto</span>
              </button>
            ) : (
              textClips.map((clip) => {
                const isSelected = clip.id === selectedClipId;
                const leftPx = clip.startTime * zoom;
                const widthPx = Math.max(36, clip.duration * zoom);
                return (
                  <div
                    key={clip.id}
                    onPointerDown={(e) => startClipDrag(e, clip, 'move')}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={`absolute top-0 bottom-0 rounded-md px-2 flex items-center cursor-pointer bg-[#B45309]/80 text-white ${
                      isSelected ? 'ring-2 ring-white z-10' : 'border border-amber-400/35'
                    }`}
                  >
                    <span className="text-[11px] font-medium truncate pointer-events-none">
                      {clip.text?.content || clip.name}
                    </span>
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-left')}
                      className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-white/20 hover:bg-white z-20"
                    />
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-right')}
                      className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-white/20 hover:bg-white z-20"
                    />
                  </div>
                );
              })
            )}
          </div>

          {/* PISTA 5: Efeitos (Exact CapCut Violet/Purple Bar) */}
          <div className="relative h-7 flex items-center">
            {fxClips.length === 0 ? (
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onAddEffectAtPlayhead();
                }}
                style={{ left: `${Math.max(0, currentTime * zoom)}px` }}
                className="absolute px-3 h-7 rounded-md bg-[#17181C]/95 hover:bg-[#7C5CFC]/25 text-[11px] font-medium text-zinc-500 hover:text-purple-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#8B5CF6]" />
                <span>Adicionar efeito</span>
              </button>
            ) : (
              fxClips.map((clip) => {
                const isSelected = clip.id === selectedClipId;
                const leftPx = clip.startTime * zoom;
                const widthPx = Math.max(36, clip.duration * zoom);
                return (
                  <div
                    key={clip.id}
                    onPointerDown={(e) => startClipDrag(e, clip, 'move')}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={`absolute top-0 bottom-0 rounded-md px-2.5 flex items-center cursor-pointer bg-[#7C5CFC] text-white ${
                      isSelected ? 'ring-2 ring-white z-10' : ''
                    }`}
                  >
                    <span className="text-[11px] font-medium truncate pointer-events-none">
                      {clip.name}
                    </span>
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-left')}
                      className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-white/25 hover:bg-white z-20"
                    />
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-right')}
                      className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-white/25 hover:bg-white z-20"
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Left Docked CapCut Mute Audio Icon */}
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleMainAudioMute();
          }}
          className={`absolute left-1.5 top-8 z-30 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition ${
            mainAudioMuted ? 'text-white bg-black/60' : 'text-zinc-200 bg-black/45 hover:text-white'
          }`}
          title={mainAudioMuted ? 'Ativar áudio do clipe' : 'Silenciar áudio do clipe'}
          aria-label="Silenciar áudio"
        >
          {mainAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* Bottom-Left Floating Cyan Orbit Quick Button (Exact match to screenshot) */}
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onOpenOrbitQuickMenu();
          }}
          className="absolute left-2.5 bottom-2 z-30 w-10 h-10 rounded-full bg-[#1C1E24]/95 border border-white/10 shadow-xl flex items-center justify-center cursor-pointer hover:scale-105 transition"
          title="Atalhos Rápidos & Tamanho da Camada"
          aria-label="Atalhos Rápidos"
        >
          <CyanOrbitIcon />
        </button>

        {/* Fixed White Vertical Center Needle (Playhead) */}
        <div
          className="absolute top-5 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-white z-40 pointer-events-none shadow-[0_0_6px_rgba(255,255,255,0.8)]"
        />
      </div>
    </div>
  );
};
