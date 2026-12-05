import React, { useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  FlipHorizontal,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  SplitSquareHorizontal,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS } from '../data/libraries';
import { Clip, Project } from '../types/editor';

interface CanvasPreviewProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  project: Project;
  selectedClip: Clip | null;
  beforeAfterMode: boolean;
  beforeAfterSplit: number;
  onChangeBeforeAfterSplit: (val: number) => void;
  eyedropperActive: boolean;
  onPickChromaColor: (hex: string) => void;
  trackingPickMode: boolean;
  trackingTargetMode?: 'clip' | 'mask';
  trackingTarget: { x: number; y: number };
  onChangeTrackingTarget: (pos: { x: number; y: number }) => void;
  onRunMotionTracking: () => void;
  isTrackingRunning: boolean;
  onCancelTrackingMode: () => void;
  onTransformSelectedLayer: (patch: { x?: number; y?: number; scale?: number; rotation?: number }) => void;
  forceShowTransformBox?: boolean;
  showTeleprompter: boolean;
  onCloseTeleprompter: () => void;
  onUpdateTeleprompterText: (text: string) => void;
}

export const CanvasPreview: React.FC<CanvasPreviewProps> = ({
  canvasRef,
  project,
  selectedClip,
  beforeAfterMode,
  beforeAfterSplit,
  onChangeBeforeAfterSplit,
  eyedropperActive,
  onPickChromaColor,
  trackingPickMode,
  trackingTargetMode = 'clip',
  trackingTarget,
  onChangeTrackingTarget,
  onRunMotionTracking,
  isTrackingRunning,
  onCancelTrackingMode,
  onTransformSelectedLayer,
  forceShowTransformBox = false,
  showTeleprompter,
  onCloseTeleprompter,
  onUpdateTeleprompterText,
}) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number } | null>(null);
  const [isTransforming, setIsTransforming] = useState(false);
  const [showHandles, setShowHandles] = useState(false);

  const draggingLayerRef = useRef<{
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const resizingHandleRef = useRef<{
    centerX: number;
    centerY: number;
    startDist: number;
    origScale: number;
  } | null>(null);

  // Two-finger pinch-to-zoom & rotate tracking
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    dist: number;
    angle: number;
    origScale: number;
    origRot: number;
  } | null>(null);

  const draggingSplitRef = useRef(false);

  // Floating Teleprompter state
  const [tpPlaying, setTpPlaying] = useState(false);
  const [tpSpeed, setTpSpeed] = useState(32); // px/sec
  const [tpFontSize, setTpFontSize] = useState(18);
  const [tpMirror, setTpMirror] = useState(false);
  const [tpEditing, setTpEditing] = useState(false);
  const tpScrollRef = useRef<HTMLDivElement>(null);

  const spec = ASPECT_RATIOS.find((r) => r.id === project.aspectRatio) || ASPECT_RATIOS[0];

  const isVisualLayerSelected = Boolean(
    selectedClip &&
      (selectedClip.trackType === 'main' ||
        selectedClip.trackType === 'overlay' ||
        selectedClip.trackType === 'text' ||
        selectedClip.trackType === 'visualizer')
  );

  React.useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const compute = () => {
      const availW = Math.max(120, el.clientWidth);
      const availH = Math.max(120, el.clientHeight);
      const ratio = spec.width / spec.height;
      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      setBoxSize({ w: Math.round(w), h: Math.round(h) });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spec.width, spec.height]);

  React.useEffect(() => {
    if (!tpPlaying || !showTeleprompter) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (tpScrollRef.current) {
        tpScrollRef.current.scrollTop += tpSpeed * dt;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [tpPlaying, tpSpeed, showTeleprompter]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    if (eyedropperActive) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const px = Math.max(0, Math.min(canvas.width - 1, Math.round(((e.clientX - rect.left) / rect.width) * canvas.width)));
        const py = Math.max(0, Math.min(canvas.height - 1, Math.round(((e.clientY - rect.top) / rect.height) * canvas.height)));
        const d = ctx.getImageData(px, py, 1, 1).data;
        const hex = `#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        onPickChromaColor(hex);
      }
      return;
    }

    if (trackingPickMode) {
      const nx = ((e.clientX - rect.left) / rect.width) * 200 - 100;
      const ny = ((e.clientY - rect.top) / rect.height) * 200 - 100;
      onChangeTrackingTarget({
        x: Math.max(-95, Math.min(95, Number(nx.toFixed(1)))),
        y: Math.max(-95, Math.min(95, Number(ny.toFixed(1)))),
      });
      return;
    }

    if (isVisualLayerSelected && selectedClip) {
      setShowHandles(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
        pinchStartRef.current = {
          dist: Math.max(10, dist),
          angle,
          origScale: selectedClip.scale,
          origRot: selectedClip.rotation,
        };
        draggingLayerRef.current = null;
        setIsTransforming(true);
      } else if (activePointersRef.current.size === 1) {
        draggingLayerRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          origX: selectedClip.x,
          origY: selectedClip.y,
        };
        setIsTransforming(true);
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
      const ratio = dist / pinchStartRef.current.dist;
      const nextScale = Math.max(0.15, Math.min(4, Number((pinchStartRef.current.origScale * ratio).toFixed(2))));
      const nextRot = Math.round(pinchStartRef.current.origRot + (angle - pinchStartRef.current.angle));
      onTransformSelectedLayer({ scale: nextScale, rotation: ((nextRot + 180) % 360) - 180 });
      return;
    }

    const drag = draggingLayerRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dxNorm = ((e.clientX - drag.startClientX) / rect.width) * 200;
    const dyNorm = ((e.clientY - drag.startClientY) / rect.height) * 200;
    onTransformSelectedLayer({
      x: Math.max(-100, Math.min(100, Number((drag.origX + dxNorm).toFixed(1)))),
      y: Math.max(-100, Math.min(100, Number((drag.origY + dyNorm).toFixed(1)))),
    });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      draggingLayerRef.current = null;
      setIsTransforming(false);
    }
  };

  const startCornerResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!selectedClip || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width * ((selectedClip.x + 100) / 200);
    const centerY = rect.top + rect.height * ((selectedClip.y + 100) / 200);
    const startDist = Math.max(18, Math.hypot(e.clientX - centerX, e.clientY - centerY));
    resizingHandleRef.current = {
      centerX,
      centerY,
      startDist,
      origScale: selectedClip.scale,
    };
    setIsTransforming(true);

    const onMove = (ev: PointerEvent) => {
      const rh = resizingHandleRef.current;
      if (!rh) return;
      const curDist = Math.max(10, Math.hypot(ev.clientX - rh.centerX, ev.clientY - rh.centerY));
      const nextScale = Math.max(0.15, Math.min(4, Number((rh.origScale * (curDist / rh.startDist)).toFixed(2))));
      onTransformSelectedLayer({ scale: nextScale });
    };
    const onUp = () => {
      resizingHandleRef.current = null;
      setIsTransforming(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    onChangeBeforeAfterSplit(Math.max(0.05, Math.min(0.95, ratio)));
  };

  // Interactive Selection Bounding Box dimensions for any selected layer
  const boxScale = selectedClip ? selectedClip.scale : 1;
  const selBoxW =
    selectedClip?.trackType === 'main'
      ? Math.min(96, Math.max(22, 92 * boxScale))
      : selectedClip?.trackType === 'text'
      ? Math.min(92, Math.max(26, 56 * boxScale))
      : Math.min(92, Math.max(20, 48 * boxScale));
  const selBoxH =
    selectedClip?.trackType === 'main'
      ? Math.min(96, Math.max(22, 92 * boxScale))
      : selectedClip?.trackType === 'text'
      ? Math.min(80, Math.max(16, 22 * boxScale))
      : Math.min(92, Math.max(20, 42 * boxScale));

  const shouldRenderResizeBox =
    isVisualLayerSelected &&
    selectedClip &&
    !beforeAfterMode &&
    !eyedropperActive &&
    !trackingPickMode &&
    (forceShowTransformBox || showHandles || isTransforming || selectedClip.trackType !== 'main');

  return (
    <div
      ref={outerRef}
      className="relative flex-1 min-h-0 flex items-center justify-center bg-transparent overflow-hidden select-none"
      onPointerMove={handleSplitPointerMove}
      onPointerUp={() => {
        draggingSplitRef.current = false;
      }}
    >
      <div
        ref={containerRef}
        className="relative flex items-center justify-center bg-black overflow-hidden"
        style={
          boxSize
            ? { width: `${boxSize.w}px`, height: `${boxSize.h}px` }
            : {
                aspectRatio: `${spec.width} / ${spec.height}`,
                maxHeight: '100%',
                maxWidth: '100%',
              }
        }
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          className={`w-full h-full object-contain touch-none ${
            eyedropperActive || trackingPickMode ? 'cursor-crosshair' : isVisualLayerSelected ? 'cursor-move' : 'cursor-default'
          }`}
        />

        {/* Interactive Corner Resize Frame for Selected Layer (Video, Overlay, Text, Sticker) */}
        {shouldRenderResizeBox && (
          <div
            className="absolute pointer-events-none z-10 border border-white/40 border-dashed rounded-[4px]"
            style={{
              left: `${((selectedClip.x + 100) / 200) * 100}%`,
              top: `${((selectedClip.y + 100) / 200) * 100}%`,
              width: `${selBoxW}%`,
              height: `${selBoxH}%`,
              transform: `translate(-50%, -50%) rotate(${selectedClip.rotation}deg)`,
            }}
          >
            {/* 4 Interactive Corner Resize Handles */}
            {(['top-0 left-0 -translate-x-1/2 -translate-y-1/2', 'top-0 right-0 translate-x-1/2 -translate-y-1/2', 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2', 'bottom-0 right-0 translate-x-1/2 translate-y-1/2'] as const).map(
              (pos, idx) => (
                <button
                  key={idx}
                  type="button"
                  onPointerDown={startCornerResize}
                  className={`pointer-events-auto absolute ${pos} w-5 h-5 rounded-full bg-white border-2 border-[var(--ed-accent)] shadow-md cursor-nwse-resize flex items-center justify-center`}
                  title="Arraste para redimensionar camada"
                  aria-label="Redimensionar camada"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#050708]" />
                </button>
              )
            )}

            {isTransforming && (
              <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/85 text-[10px] font-mono-tabular font-bold text-[var(--ed-accent)] whitespace-nowrap">
                {selectedClip.scale.toFixed(2)}x
              </div>
            )}
          </div>
        )}

        {/* Before / After Draggable Split Bar */}
        {beforeAfterMode && (
          <div
            className="absolute inset-y-0 z-20 flex items-center"
            style={{ left: `${beforeAfterSplit * 100}%`, transform: 'translateX(-50%)' }}
          >
            <div className="w-[2px] h-full bg-gradient-to-b from-[#F59E0B] via-white to-[#9333EA] shadow-[0_0_12px_#F59E0B]" />
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                draggingSplitRef.current = true;
              }}
              className="absolute top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#101016] border-2 border-[#F59E0B] text-[#F59E0B] flex items-center justify-center shadow-lg cursor-ew-resize"
              aria-label="Arrastar comparação Antes e Depois"
            >
              <SplitSquareHorizontal className="w-4 h-4" />
            </button>
            <span className="absolute top-2 right-3 text-[10px] font-bold bg-black/75 text-zinc-300 px-1.5 py-0.5 rounded pointer-events-none">
              ANTES
            </span>
            <span className="absolute top-2 left-3 text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/40 px-1.5 py-0.5 rounded pointer-events-none">
              DEPOIS
            </span>
          </div>
        )}

        {/* Eyedropper Helper Prompt */}
        {eyedropperActive && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-[#101016]/95 border border-[#F59E0B] text-[#F59E0B] text-xs font-semibold px-3 py-1.5 rounded-lg shadow-lg pointer-events-none">
            Toque na cor da tela para capturar no Chroma Key
          </div>
        )}

        {/* Motion Tracking Target Overlay */}
        {trackingPickMode && (
          <>
            <div
              className="absolute z-20 pointer-events-none -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${((trackingTarget.x + 100) / 200) * 100}%`,
                top: `${((trackingTarget.y + 100) / 200) * 100}%`,
              }}
            >
              <div className="w-12 h-12 rounded-full border-2 border-[#F59E0B] bg-[#F59E0B]/15 flex items-center justify-center shadow-[0_0_15px_#F59E0B]">
                <Crosshair className="w-6 h-6 text-[#F59E0B]" />
              </div>
            </div>
            <div className="absolute bottom-3 left-3 right-3 z-20 bg-[#101016]/95 border border-zinc-700 rounded-xl p-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-200">
                {trackingTargetMode === 'mask'
                  ? 'Toque no objeto para prender a máscara em movimento'
                  : 'Toque no ponto em movimento para prender a camada'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={onCancelTrackingMode}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={onRunMotionTracking}
                  disabled={isTrackingRunning}
                  className="px-3 py-1.5 rounded-lg bg-[#F59E0B] text-[#050508] text-xs font-bold hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  {isTrackingRunning ? 'Rastreando...' : 'Iniciar Rastreamento'}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Empty Project Hint */}
        {project.clips.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 pointer-events-none">
            <Eye className="w-8 h-8 text-zinc-600 mb-2" />
            <p className="text-xs text-zinc-400">Adicione vídeos, fotos, textos ou fundos na barra inferior</p>
          </div>
        )}
      </div>

      {/* Floating Teleprompter Window */}
      {showTeleprompter && (
        <div className="absolute top-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-30 rounded-2xl border border-zinc-700 bg-[#050508]/92 backdrop-blur-md shadow-2xl overflow-hidden flex flex-col max-h-[65%]">
          <div className="px-3 py-2 border-b border-zinc-800 flex items-center justify-between gap-2 bg-[#101016]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#F59E0B]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Teleprompter</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setTpPlaying((v) => !v)}
                className="p-1.5 rounded-lg bg-[#F59E0B] text-[#050508] cursor-pointer"
                title={tpPlaying ? 'Pausar rolagem' : 'Iniciar rolagem'}
              >
                {tpPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => {
                  if (tpScrollRef.current) tpScrollRef.current.scrollTop = 0;
                }}
                className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                title="Voltar ao início"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setTpMirror((m) => !m)}
                className={`p-1.5 rounded-lg cursor-pointer ${tpMirror ? 'text-[#F59E0B] bg-zinc-800' : 'text-zinc-300 hover:bg-zinc-800'}`}
                title="Espelhar texto"
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setTpEditing((ed) => !ed)}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer ${tpEditing ? 'bg-[#9333EA] text-white' : 'bg-zinc-800 text-zinc-200'}`}
              >
                {tpEditing ? 'Ler' : 'Editar'}
              </button>
              <button
                onClick={onCloseTeleprompter}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {tpEditing ? (
            <textarea
              value={project.teleprompterText}
              onChange={(e) => onUpdateTeleprompterText(e.target.value)}
              className="w-full h-44 bg-transparent p-3 text-sm text-zinc-100 focus:outline-none resize-none"
              placeholder="Cole seu roteiro aqui..."
            />
          ) : (
            <div
              ref={tpScrollRef}
              className={`p-3.5 h-44 overflow-y-auto leading-relaxed text-zinc-100 whitespace-pre-wrap ${
                tpMirror ? '-scale-x-100' : ''
              }`}
              style={{ fontSize: `${tpFontSize}px` }}
            >
              {project.teleprompterText}
            </div>
          )}

          <div className="px-3 py-2 border-t border-zinc-800 bg-[#101016] flex items-center justify-between gap-3 text-[11px] text-zinc-400">
            <label className="flex items-center gap-1.5 flex-1">
              <span>Vel.</span>
              <input
                type="range"
                min={10}
                max={90}
                value={tpSpeed}
                onChange={(e) => setTpSpeed(Number(e.target.value))}
                className="studio-slider flex-1"
              />
            </label>
            <label className="flex items-center gap-1.5 flex-1">
              <span>Tam.</span>
              <input
                type="range"
                min={14}
                max={30}
                value={tpFontSize}
                onChange={(e) => setTpFontSize(Number(e.target.value))}
                className="studio-slider flex-1"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
