import {
  BUILTIN_FONTS,
  DEFAULT_COLOR_GRADING,
  DEFAULT_SPEED_CONFIG,
} from '../data/libraries';
import {
  AspectRatioId,
  Clip,
  FxType,
  MediaAsset,
  Project,
  TrackType,
} from '../types/editor';
import { cacheMediaInMemory, getCachedMediaUrl } from './storage';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export function createBaseClip(partial: Partial<Clip> & { trackType: TrackType; name: string; startTime: number; duration: number }): Clip {
  return {
    id: uid('clip'),
    sourceStart: 0,
    sourceDuration: partial.duration,
    reversed: false,
    stabilized: false,
    flipH: false,
    flipV: false,
    rotate90: 0,
    crop: { top: 0, bottom: 0, left: 0, right: 0 },
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 100,
    blendMode: 'normal',
    keyframes: [],
    speed: {
      ...DEFAULT_SPEED_CONFIG,
      curvePoints: DEFAULT_SPEED_CONFIG.curvePoints.map((p) => ({ ...p })),
    },
    chromaKey: {
      enabled: false,
      color: '#00ff00',
      intensity: 35,
      feather: 15,
      autoRemoveBg: false,
    },
    mask: {
      shape: 'none',
      feather: 10,
      scale: 1,
      x: 0,
      y: 0,
      rotation: 0,
      invert: false,
    },
    color: { ...DEFAULT_COLOR_GRADING },
    audio: {
      volume: 100,
      fadeIn: 0,
      fadeOut: 0,
      noiseReducer: false,
      voiceEffect: 'normal',
      surround8D: false,
      muted: false,
    },
    beatMarkers: [],
    ...partial,
  };
}

export function createTextClip(startTime: number, duration = 3.5, content = 'Eclipse Edit'): Clip {
  const defaultFont = BUILTIN_FONTS[1]; // Thisappeal
  return createBaseClip({
    trackType: 'text',
    name: content.slice(0, 18) || 'Texto',
    startTime,
    duration,
    text: {
      content,
      fontId: defaultFont.id,
      fontFamily: defaultFont.fontFamily,
      fontSize: 54,
      bold: true,
      italic: false,
      color: '#FFFFFF',
      useGradient: false,
      gradientFrom: '#F59E0B',
      gradientTo: '#9333EA',
      strokeColor: '#000000',
      strokeWidth: 4,
      shadowColor: 'rgba(0,0,0,0.85)',
      shadowBlur: 10,
      glowColor: '#F59E0B',
      glowIntensity: 0,
      bgColor: '#050508',
      bgOpacity: 0,
      bgRadius: 12,
      curvature: 0,
      letterSpacing: 0,
      lineHeight: 1.2,
      captionMode: false,
      captionHighlightColor: '#F59E0B',
      animIn: 'zoom-pop',
      animInDuration: 0.5,
      animOut: 'fade-out',
      animOutDuration: 0.4,
      animLoop: 'none',
      animLoopSpeed: 1,
    },
  });
}

export function createFxClip(fxType: FxType, label: string, startTime: number, duration = 2.5): Clip {
  return createBaseClip({
    trackType: 'fx',
    name: label,
    startTime,
    duration,
    fx: {
      fxType,
      intensity: 75,
      speed: 55,
      range: 60,
    },
  });
}

export function createVisualizerClip(startTime: number, duration = 5): Clip {
  return createBaseClip({
    trackType: 'visualizer',
    name: 'Espectro Musical',
    startTime,
    duration,
    y: 45,
    visualizer: {
      style: 'bars',
      colorPrimary: '#F59E0B',
      colorSecondary: '#9333EA',
      barCount: 32,
      sensitivity: 1.3,
    },
  });
}

export function createEmptyProject(name: string, aspectRatio: AspectRatioId): Project {
  return {
    id: uid('proj'),
    name,
    aspectRatio,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    clips: [],
    globalBeatMarkers: [],
    teleprompterText:
      'Bem-vindo ao Eclipse Edit!\n\nCole seu roteiro aqui para ler enquanto grava sua locução com o microfone.\n\nVocê pode ajustar a velocidade de rolagem e o tamanho da fonte em tempo real.',
  };
}

export function getProjectDuration(project: Project): number {
  if (project.clips.length === 0) return 5;
  return Math.max(2, ...project.clips.map((c) => c.startTime + c.duration));
}

export function recalculateMainTrackSequential(clips: Clip[]): Clip[] {
  const main = clips.filter((c) => c.trackType === 'main').sort((a, b) => a.startTime - b.startTime);
  const others = clips.filter((c) => c.trackType !== 'main');
  let cursor = 0;
  const packedMain = main.map((c) => {
    const next = { ...c, startTime: Number(cursor.toFixed(3)) };
    cursor += c.duration;
    return next;
  });
  return [...packedMain, ...others];
}

export function fastPrepareMediaFile(file: File): { asset: MediaAsset; blob: Blob } {
  const id = uid('media');
  const isVideo = file.type.startsWith('video/');
  const isAudio = file.type.startsWith('audio/');
  const kind: MediaAsset['kind'] = isVideo ? 'video' : isAudio ? 'audio' : 'image';

  const asset: MediaAsset = {
    id,
    name: file.name,
    kind,
    mimeType: file.type || (isVideo ? 'video/mp4' : isAudio ? 'audio/mpeg' : 'image/png'),
    duration: isVideo ? 8 : 5,
    width: 1080,
    height: isVideo ? 1920 : 1080,
  };

  cacheMediaInMemory(asset, file);
  return { asset, blob: file };
}

export async function enrichMediaMetadata(
  file: File,
  assetId: string
): Promise<Partial<MediaAsset>> {
  const cachedUrl = getCachedMediaUrl(assetId);
  const url = cachedUrl || URL.createObjectURL(file);
  const shouldRevoke = !cachedUrl;
  const isVideo = file.type.startsWith('video/');
  const isAudio = file.type.startsWith('audio/');

  try {
    if (isVideo) {
      return await new Promise<Partial<MediaAsset>>((resolve) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;
        let settled = false;

        const finish = (patch: Partial<MediaAsset>) => {
          if (settled) return;
          settled = true;
          video.removeAttribute('src');
          resolve(patch);
        };

        const timer = window.setTimeout(() => {
          finish({
            duration: video.duration && isFinite(video.duration) ? Math.max(0.5, Number(video.duration.toFixed(2))) : 8,
            width: video.videoWidth || 1080,
            height: video.videoHeight || 1920,
          });
        }, 1600);

        video.onloadeddata = () => {
          clearTimeout(timer);
          let thumb = '';
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 160;
            canvas.height = Math.max(90, Math.round(160 * ((video.videoHeight || 9) / (video.videoWidth || 16))));
            const ctx = canvas.getContext('2d');
            ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
            thumb = canvas.toDataURL('image/jpeg', 0.68);
          } catch {
            // ignore tainted frame
          }
          finish({
            duration: video.duration && isFinite(video.duration) ? Math.max(0.5, Number(video.duration.toFixed(2))) : 8,
            width: video.videoWidth || 1080,
            height: video.videoHeight || 1920,
            thumbnailUrl: thumb || undefined,
          });
        };

        video.onerror = () => {
          clearTimeout(timer);
          finish({});
        };
        video.src = url;
      });
    }

    if (isAudio) {
      const dur = await new Promise<number>((resolve) => {
        const audio = document.createElement('audio');
        const timer = window.setTimeout(() => resolve(5), 1200);
        audio.onloadedmetadata = () => {
          clearTimeout(timer);
          resolve(audio.duration && isFinite(audio.duration) ? audio.duration : 5);
        };
        audio.onerror = () => {
          clearTimeout(timer);
          resolve(5);
        };
        audio.src = url;
      });
      return { duration: Math.max(0.5, Number(dur.toFixed(2))) };
    }

    // Image / GIF fast bitmap thumbnail
    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(file);
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = Math.max(90, Math.round(160 * ((bmp.height || 9) / (bmp.width || 16))));
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const w = bmp.width || 1080;
        const h = bmp.height || 1080;
        bmp.close();
        return {
          width: w,
          height: h,
          thumbnailUrl: canvas.toDataURL('image/jpeg', 0.72),
        };
      } catch {
        // fallback below
      }
    }

    return await new Promise<Partial<MediaAsset>>((resolve) => {
      const img = new Image();
      const timer = window.setTimeout(() => resolve({}), 1200);
      img.onload = () => {
        clearTimeout(timer);
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = Math.max(90, Math.round(160 * ((img.naturalHeight || 9) / (img.naturalWidth || 16))));
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({
          width: img.naturalWidth || 1080,
          height: img.naturalHeight || 1080,
          thumbnailUrl: canvas.toDataURL('image/jpeg', 0.72),
        });
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve({});
      };
      img.src = url;
    });
  } finally {
    if (shouldRevoke) URL.revokeObjectURL(url);
  }
}

export async function ingestMediaFile(file: File): Promise<{ asset: MediaAsset; blob: Blob }> {
  const { asset } = fastPrepareMediaFile(file);
  const patch = await enrichMediaMetadata(file, asset.id);
  const enriched = { ...asset, ...patch };
  cacheMediaInMemory(enriched, file);
  return { asset: enriched, blob: file };
}
