import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Film, Sparkles, X } from 'lucide-react';
import { ASPECT_RATIOS } from '../data/libraries';
import {
  ExportBitrateTier,
  ExportFps,
  ExportResolution,
  ExportSettings,
  MediaAsset,
  Project,
} from '../types/editor';
import { AudioPlaybackController } from '../utils/audioEngine';
import { getClipSourceTimeHelper, LoadedMediaMap, renderProjectFrame } from '../utils/canvasCompositor';
import { getProjectDuration } from '../utils/projectHelpers';

interface ExportModalProps {
  project: Project;
  assets: Map<string, MediaAsset>;
  media: LoadedMediaMap;
  settings: ExportSettings;
  export4KEnabled?: boolean;
  onExportCompleted?: () => void;
  onChangeSettings: (next: ExportSettings) => void;
  onClose: () => void;
}

const BITRATE_MBPS: Record<ExportBitrateTier, { label: string; bps: number; desc: string }> = {
  low: { label: 'Baixa', bps: 4_000_000, desc: '4 Mbps' },
  recommended: { label: 'Recomendada', bps: 12_000_000, desc: '12 Mbps' },
  high: { label: 'Alta', bps: 25_000_000, desc: '25 Mbps' },
  ultra: { label: 'Ultra (50M)', bps: 50_000_000, desc: '50 Mbps' },
};

const RES_SHORT_SIDE: Record<ExportResolution, number> = {
  '480p': 480,
  '720p': 720,
  '1080p': 1080,
  '1440p': 1440,
  '2160p': 2160,
};

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  assets,
  media,
  settings,
  export4KEnabled = true,
  onExportCompleted,
  onChangeSettings,
  onClose,
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportExt, setExportExt] = useState<string>('webm');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const duration = getProjectDuration(project);

  const targetDims = useMemo(() => {
    const ratio = ASPECT_RATIOS.find((r) => r.id === project.aspectRatio) || ASPECT_RATIOS[0];
    const shortSide = RES_SHORT_SIDE[settings.resolution];
    const aspect = ratio.width / ratio.height;
    let w: number;
    let h: number;
    if (ratio.width >= ratio.height) {
      h = shortSide;
      w = Math.round(shortSide * aspect);
    } else {
      w = shortSide;
      h = Math.round(shortSide / aspect);
    }
    return {
      width: w % 2 === 0 ? w : w + 1,
      height: h % 2 === 0 ? h : h + 1,
    };
  }, [project.aspectRatio, settings.resolution]);

  const estimatedMb = useMemo(() => {
    const vBps = BITRATE_MBPS[settings.bitrateTier].bps;
    const aBps = 192_000;
    const bytes = ((vBps + aBps) * duration) / 8;
    return Math.max(0.2, bytes / (1024 * 1024)).toFixed(1);
  }, [settings.bitrateTier, duration]);

  const startRealExport = async () => {
    setErrorMsg(null);
    setExportUrl(null);
    setIsExporting(true);
    setProgress(0);

    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = targetDims.width;
      exportCanvas.height = targetDims.height;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) throw new Error('Contexto Canvas 2D indisponível.');

      const canvasStream = exportCanvas.captureStream(settings.fps);
      const audioCtrl = new AudioPlaybackController();
      const audioDestStream = audioCtrl.enableExportStream();

      for (const clip of project.clips) {
        if (!clip.assetId || clip.audio.muted) continue;
        const buf = media.audioBuffers.get(clip.assetId);
        if (buf) {
          audioCtrl.scheduleBuffer(
            buf,
            clip.sourceStart,
            clip.duration,
            clip.speed.rate,
            clip.audio,
            clip.startTime
          );
        }
      }

      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioDestStream.getAudioTracks(),
      ]);

      const preferredMimes = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const chosenMime = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
      setExportExt(ext);

      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(combinedStream, {
        mimeType: chosenMime,
        videoBitsPerSecond: BITRATE_MBPS[settings.bitrateTier].bps,
        audioBitsPerSecond: 192_000,
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: chosenMime }));
        };
      });

      recorder.start(100);

      const frameDt = 1 / settings.fps;
      const totalFrames = Math.max(1, Math.ceil(duration * settings.fps));
      const freqBuf = new Uint8Array(64);
      const exportStartPerf = performance.now();

      for (let f = 0; f <= totalFrames; f++) {
        const t = Math.min(duration, f * frameDt);

        for (const clip of project.clips) {
          if ((clip.trackType === 'main' || clip.trackType === 'overlay') && clip.assetId) {
            const asset = assets.get(clip.assetId);
            if (asset?.kind === 'video' && t >= clip.startTime && t <= clip.startTime + clip.duration) {
              const vid = media.videos.get(asset.id);
              if (vid) {
                const { sourceTime } = getClipSourceTimeHelper(clip, t);
                if (Math.abs(vid.currentTime - sourceTime) > 0.04) {
                  await new Promise<void>((res) => {
                    const onSeeked = () => {
                      vid.removeEventListener('seeked', onSeeked);
                      res();
                    };
                    vid.addEventListener('seeked', onSeeked);
                    vid.currentTime = sourceTime;
                    setTimeout(res, 60);
                  });
                }
              }
            }
          }
        }

        audioCtrl.getFrequencyData(freqBuf);
        renderProjectFrame(ctx, {
          project,
          assets,
          media,
          time: t,
          width: targetDims.width,
          height: targetDims.height,
          freqData: freqBuf,
          enhanceSharpness4K: settings.enhanceSharpness4K,
        });

        setProgress(Math.min(99, Math.round((f / totalFrames) * 100)));

        const targetWall = exportStartPerf + t * 1000;
        const waitMs = Math.max(4, targetWall - performance.now());
        await new Promise((r) => setTimeout(r, Math.min(waitMs, 40)));
      }

      recorder.stop();
      audioCtrl.stopAll();
      const outBlob = await donePromise;
      const url = URL.createObjectURL(outBlob);
      setExportUrl(url);
      setProgress(100);
      onExportCompleted?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao renderizar vídeo.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-zinc-800 bg-[#101016] p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Qualidade e Exportação</h2>
            <p className="text-xs text-zinc-400">480p até 4K 60 FPS — 100% gratuito e sem marca d&apos;água</p>
          </div>
          <button
            onClick={onClose}
            disabled={isExporting}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Resolution */}
        <div className="space-y-2">
          <div className="flex justify-between text-xs font-semibold text-zinc-300">
            <span>Resolução</span>
            <span className="font-mono-tabular text-[var(--ed-accent)]">
              {targetDims.width} × {targetDims.height}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {(
              [
                ['480p', '480p'],
                ['720p', '720p HD'],
                ['1080p', '1080p FHD'],
                ['1440p', '2K 1440p'],
                ['2160p', '4K 2160p'],
              ] as [ExportResolution, string][]
            ).map(([res, lbl]) => {
              const blockedByFlag = res === '2160p' && !export4KEnabled;
              return (
                <button
                  key={res}
                  disabled={isExporting || blockedByFlag}
                  onClick={() => onChangeSettings({ ...settings, resolution: res })}
                  className={`min-h-[44px] px-1 rounded-xl border text-[11px] font-bold cursor-pointer disabled:opacity-40 ${
                    settings.resolution === res
                      ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                      : 'border-zinc-800 bg-[#050508] text-zinc-300'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        </div>

        {/* FPS */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-zinc-300">Taxa de Quadros (FPS)</span>
          <div className="grid grid-cols-4 gap-2">
            {([24, 30, 50, 60] as ExportFps[]).map((fps) => (
              <button
                key={fps}
                disabled={isExporting}
                onClick={() => onChangeSettings({ ...settings, fps })}
                className={`min-h-[40px] rounded-xl border text-xs font-mono-tabular font-bold cursor-pointer ${
                  settings.fps === fps
                    ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                    : 'border-zinc-800 bg-[#050508] text-zinc-300'
                }`}
              >
                {fps} FPS
              </button>
            ))}
          </div>
        </div>

        {/* Bitrate */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-zinc-300">Taxa de Bits (Bitrate)</span>
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(BITRATE_MBPS) as ExportBitrateTier[]).map((tier) => (
              <button
                key={tier}
                disabled={isExporting}
                onClick={() => onChangeSettings({ ...settings, bitrateTier: tier })}
                className={`min-h-[48px] p-1.5 rounded-xl border text-center cursor-pointer ${
                  settings.bitrateTier === tier
                    ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/20 text-white'
                    : 'border-zinc-800 bg-[#050508] text-zinc-300'
                }`}
              >
                <div className="text-[11px] font-bold">{BITRATE_MBPS[tier].label}</div>
                <div className="text-[10px] font-mono-tabular text-zinc-400">{BITRATE_MBPS[tier].desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Enhance 4K Sharpness + File Size Estimate */}
        <div className="space-y-2.5">
          <label className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#050508] px-3.5 py-3 text-xs font-semibold text-zinc-200 cursor-pointer">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--ed-accent)]" />
              Aprimorar Nitidez 4K
            </span>
            <input
              type="checkbox"
              disabled={isExporting}
              checked={settings.enhanceSharpness4K}
              onChange={(e) => onChangeSettings({ ...settings, enhanceSharpness4K: e.target.checked })}
              className="accent-[var(--ed-accent)]"
            />
          </label>

          <div className="flex items-center justify-between rounded-xl bg-[#050508] border border-zinc-800 px-3.5 py-2.5 text-xs">
            <span className="text-zinc-400">Tamanho estimado do arquivo</span>
            <span className="font-mono-tabular font-bold text-white">~{estimatedMb} MB · {duration.toFixed(1)}s</span>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {isExporting && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-mono-tabular">
              <span className="text-[var(--ed-accent)]">Renderizando sem marca d&apos;água...</span>
              <span className="text-white font-bold">{progress}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{ width: `${progress}%`, backgroundColor: 'var(--ed-accent)' }}
              />
            </div>
          </div>
        )}

        {exportUrl ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              Vídeo exportado com sucesso!
            </div>
            <video src={exportUrl} controls className="w-full max-h-44 rounded-xl bg-black border border-zinc-800" />
            <a
              href={exportUrl}
              download={`${project.name.replace(/\s+/g, '_')}_${settings.resolution}.${exportExt}`}
              style={{ backgroundColor: 'var(--ed-accent)', color: 'var(--ed-on-accent)' }}
              className="w-full min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110"
            >
              <Download className="w-4 h-4" />
              Baixar Vídeo (.{exportExt})
            </a>
          </div>
        ) : (
          <button
            onClick={() => void startRealExport()}
            disabled={isExporting}
            style={{ backgroundColor: 'var(--ed-accent)', color: 'var(--ed-on-accent)' }}
            className="w-full min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 transition disabled:opacity-50 cursor-pointer shadow-lg"
          >
            <Film className="w-4 h-4" />
            {isExporting ? `Exportando (${progress}%)...` : 'Exportar Agora (Sem Marca d’Água)'}
          </button>
        )}
      </div>
    </div>
  );
};
