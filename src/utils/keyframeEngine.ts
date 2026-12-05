import { Clip, EasingType, Keyframe, KeyframeValue, SpeedConfig, SpeedPoint } from '../types/editor';

export function applyEasing(t: number, easing: EasingType): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'ease-in':
      return x * x * x;
    case 'ease-out':
      return 1 - Math.pow(1 - x, 3);
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (x < 1 / d1) return n1 * x * x;
      if (x < 2 / d1) {
        const y = x - 1.5 / d1;
        return n1 * y * y + 0.75;
      }
      if (x < 2.5 / d1) {
        const y = x - 2.25 / d1;
        return n1 * y * y + 0.9375;
      }
      const y = x - 2.625 / d1;
      return n1 * y * y + 0.984375;
    }
    case 'linear':
    default:
      return x;
  }
}

export interface EvaluatedClipValues {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  intensity: number;
  maskX: number;
  maskY: number;
  maskScale: number;
  maskRotation: number;
  maskFeather: number;
  maskOpacity: number;
}

export function evaluateKeyframes(clip: Clip, localTime: number): EvaluatedClipValues {
  const base: EvaluatedClipValues = {
    x: clip.x,
    y: clip.y,
    scale: clip.scale,
    rotation: clip.rotation,
    opacity: clip.opacity,
    intensity: clip.fx?.intensity ?? 100,
    maskX: clip.mask?.x ?? 0,
    maskY: clip.mask?.y ?? 0,
    maskScale: clip.mask?.scale ?? 1,
    maskRotation: clip.mask?.rotation ?? 0,
    maskFeather: clip.mask?.feather ?? 10,
    maskOpacity: clip.mask?.opacity ?? 100,
  };

  // Built-in animated mask preset curve when active
  const preset = clip.mask?.animPreset;
  if (preset && preset !== 'none' && clip.mask?.shape !== 'none') {
    const dur = Math.max(0.4, clip.duration || 4);
    const p = Math.max(0, Math.min(1, localTime / Math.min(1.6, dur * 0.55)));
    const ease = 1 - Math.pow(1 - p, 3);
    if (preset === 'reveal-circle') {
      base.maskScale = Math.max(0.08, base.maskScale * (0.1 + 0.9 * ease));
    } else if (preset === 'wipe-curtain') {
      base.maskX = -50 + (base.maskX + 50) * ease;
    } else if (preset === 'pulse-beat') {
      base.maskScale = base.maskScale * (0.88 + 0.24 * Math.abs(Math.sin(localTime * 4.2)));
    } else if (preset === 'diagonal-sweep') {
      base.maskX = -45 + 90 * Math.max(0, Math.min(1, localTime / dur));
      base.maskY = -20 + 40 * Math.max(0, Math.min(1, localTime / dur));
    }
  }

  if (!clip.keyframes || clip.keyframes.length === 0) return base;

  const sorted = [...clip.keyframes].sort((a, b) => a.time - b.time);
  const props: (keyof KeyframeValue)[] = [
    'x',
    'y',
    'scale',
    'rotation',
    'opacity',
    'intensity',
    'maskX',
    'maskY',
    'maskScale',
    'maskRotation',
    'maskFeather',
    'maskOpacity',
  ];

  for (const prop of props) {
    const withProp = sorted.filter((k) => k.values[prop] !== undefined);
    if (withProp.length === 0) continue;

    if (localTime <= withProp[0].time) {
      base[prop] = withProp[0].values[prop] as number;
      continue;
    }
    if (localTime >= withProp[withProp.length - 1].time) {
      base[prop] = withProp[withProp.length - 1].values[prop] as number;
      continue;
    }

    for (let i = 0; i < withProp.length - 1; i++) {
      const k1 = withProp[i];
      const k2 = withProp[i + 1];
      if (localTime >= k1.time && localTime <= k2.time) {
        const span = Math.max(0.0001, k2.time - k1.time);
        const rawT = (localTime - k1.time) / span;
        const eased = applyEasing(rawT, k2.easing);
        const v1 = k1.values[prop] as number;
        const v2 = k2.values[prop] as number;
        base[prop] = v1 + (v2 - v1) * eased;
        break;
      }
    }
  }

  return base;
}

export function sampleSpeedAtNormalized(points: SpeedPoint[], normT: number): number {
  if (!points || points.length === 0) return 1;
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const t = Math.max(0, Math.min(1, normT));
  if (t <= sorted[0].t) return sorted[0].speed;
  if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].speed;
  for (let i = 0; i < sorted.length - 1; i++) {
    const p1 = sorted[i];
    const p2 = sorted[i + 1];
    if (t >= p1.t && t <= p2.t) {
      const span = Math.max(0.0001, p2.t - p1.t);
      const frac = (t - p1.t) / span;
      // Smooth cosine interpolation between speed points
      const mu = (1 - Math.cos(frac * Math.PI)) / 2;
      return p1.speed + (p2.speed - p1.speed) * mu;
    }
  }
  return 1;
}

export function computeClipSourceTime(clip: Clip, localTime: number): { sourceTime: number; instantSpeed: number } {
  const clamped = Math.max(0, Math.min(clip.duration, localTime));
  const speedCfg: SpeedConfig = clip.speed;
  let elapsedSource = 0;
  let instantSpeed = 1;

  if (speedCfg.mode === 'normal') {
    instantSpeed = speedCfg.rate;
    elapsedSource = clamped * speedCfg.rate;
  } else {
    const steps = 40;
    const dt = clamped / steps;
    for (let i = 0; i < steps; i++) {
      const tMid = ((i + 0.5) * dt) / Math.max(0.05, clip.duration);
      const s = sampleSpeedAtNormalized(speedCfg.curvePoints, tMid);
      elapsedSource += s * dt;
    }
    instantSpeed = sampleSpeedAtNormalized(speedCfg.curvePoints, clamped / Math.max(0.05, clip.duration));
  }

  const maxSrc = Math.max(0.1, clip.sourceDuration || clip.duration);
  let sourceTime = clip.sourceStart + elapsedSource;
  if (clip.reversed) {
    sourceTime = Math.max(0, Math.min(maxSrc, clip.sourceStart + clip.duration * instantSpeed - elapsedSource));
  }
  sourceTime = Math.max(0, Math.min(maxSrc - 0.02, sourceTime));
  return { sourceTime, instantSpeed };
}

/**
 * Optical block-matching Motion Tracker:
 * Samples frames from the main video element around a normalized target point (targetX, targetY in -100..100)
 * and computes Position (X, Y) keyframes for the attached Text/Sticker clip.
 */
export async function runMotionTracking(
  videoEl: HTMLVideoElement,
  targetStartX: number, // -100 to 100
  targetStartY: number, // -100 to 100
  clipStartTime: number,
  clipDuration: number,
  sourceStart: number,
  sampleCount = 12
): Promise<Keyframe[]> {
  const w = 160;
  const h = 90;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  const toPxX = (nx: number) => Math.round(((nx + 100) / 200) * w);
  const toPxY = (ny: number) => Math.round(((ny + 100) / 200) * h);
  const toNormX = (px: number) => Number((((px / w) * 200) - 100).toFixed(1));
  const toNormY = (py: number) => Number((((py / h) * 200) - 100).toFixed(1));

  let curX = Math.max(10, Math.min(w - 10, toPxX(targetStartX)));
  let curY = Math.max(10, Math.min(h - 10, toPxY(targetStartY)));

  const patchRadius = 6;
  const searchRadius = 14;
  let prevPatch: Uint8ClampedArray | null = null;
  const keyframes: Keyframe[] = [];

  const seekTo = (t: number) =>
    new Promise<void>((resolve) => {
      const onSeeked = () => {
        videoEl.removeEventListener('seeked', onSeeked);
        resolve();
      };
      videoEl.addEventListener('seeked', onSeeked);
      videoEl.currentTime = Math.max(0, Math.min(videoEl.duration || 10, t));
      setTimeout(resolve, 180);
    });

  const originalTime = videoEl.currentTime;

  for (let i = 0; i <= sampleCount; i++) {
    const localTime = (i / sampleCount) * clipDuration;
    await seekTo(sourceStart + localTime);
    ctx.drawImage(videoEl, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h).data;

    if (prevPatch) {
      let bestDx = 0;
      let bestDy = 0;
      let bestSad = Infinity;

      for (let dy = -searchRadius; dy <= searchRadius; dy += 2) {
        for (let dx = -searchRadius; dx <= searchRadius; dx += 2) {
          const cx = curX + dx;
          const cy = curY + dy;
          if (cx - patchRadius < 0 || cx + patchRadius >= w || cy - patchRadius < 0 || cy + patchRadius >= h) {
            continue;
          }
          let sad = 0;
          let pIdx = 0;
          for (let py = -patchRadius; py <= patchRadius; py += 2) {
            for (let px = -patchRadius; px <= patchRadius; px += 2) {
              const idx = ((cy + py) * w + (cx + px)) * 4;
              sad +=
                Math.abs(frame[idx] - prevPatch[pIdx]) +
                Math.abs(frame[idx + 1] - prevPatch[pIdx + 1]) +
                Math.abs(frame[idx + 2] - prevPatch[pIdx + 2]);
              pIdx += 3;
            }
          }
          if (sad < bestSad) {
            bestSad = sad;
            bestDx = dx;
            bestDy = dy;
          }
        }
      }

      curX = Math.max(patchRadius, Math.min(w - patchRadius - 1, curX + bestDx));
      curY = Math.max(patchRadius, Math.min(h - patchRadius - 1, curY + bestDy));
    }

    // Store current patch for next iteration
    const patchBytes: number[] = [];
    for (let py = -patchRadius; py <= patchRadius; py += 2) {
      for (let px = -patchRadius; px <= patchRadius; px += 2) {
        const idx = ((curY + py) * w + (curX + px)) * 4;
        patchBytes.push(frame[idx], frame[idx + 1], frame[idx + 2]);
      }
    }
    prevPatch = new Uint8ClampedArray(patchBytes);

    keyframes.push({
      id: `track_${i}_${Date.now()}`,
      time: Number(localTime.toFixed(2)),
      easing: 'linear',
      values: {
        x: toNormX(curX),
        y: toNormY(curY),
      },
    });
  }

  videoEl.currentTime = originalTime;
  return keyframes;
}
