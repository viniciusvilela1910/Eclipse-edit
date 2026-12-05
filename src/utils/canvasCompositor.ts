import {
  Clip,
  ColorGradingConfig,
  FxConfig,
  MaskConfig,
  MediaAsset,
  Project,
  TextConfig,
  TransitionType,
} from '../types/editor';
import { GAMER_STICKERS } from '../data/libraries';
import { computeClipSourceTime, evaluateKeyframes } from './keyframeEngine';

export interface LoadedMediaMap {
  videos: Map<string, HTMLVideoElement>;
  images: Map<string, HTMLImageElement>;
  audioBuffers: Map<string, AudioBuffer>;
}

const offscreenCache = {
  clipCanvas: null as HTMLCanvasElement | null,
  clipCtx: null as CanvasRenderingContext2D | null,
  fxCanvas: null as HTMLCanvasElement | null,
  fxCtx: null as CanvasRenderingContext2D | null,
  rawCanvas: null as HTMLCanvasElement | null,
  rawCtx: null as CanvasRenderingContext2D | null,
  chromaCanvas: null as HTMLCanvasElement | null,
  chromaCtx: null as CanvasRenderingContext2D | null,
};

function getOffscreen(key: 'clip' | 'fx' | 'raw' | 'chroma', w: number, h: number) {
  const cKey = `${key}Canvas` as keyof typeof offscreenCache;
  const ctxKey = `${key}Ctx` as keyof typeof offscreenCache;
  let canvas = offscreenCache[cKey] as HTMLCanvasElement | null;
  if (!canvas) {
    canvas = document.createElement('canvas');
    (offscreenCache[cKey] as HTMLCanvasElement | null) = canvas;
    (offscreenCache[ctxKey] as CanvasRenderingContext2D | null) = canvas.getContext('2d', {
      willReadFrequently: key === 'chroma',
    });
  }
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { canvas, ctx: offscreenCache[ctxKey] as CanvasRenderingContext2D };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 255,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function buildCssFilter(color: ColorGradingConfig, enhanceSharpness4K = false): string {
  const brightness = 100 + color.brightness + color.exposure * 0.5;
  const contrast = 100 + color.contrast + (color.highlights - color.shadows) * 0.15 + (enhanceSharpness4K ? 10 : 0) + color.sharpness * 0.2;
  const saturate = Math.max(0, 100 + color.saturation + (enhanceSharpness4K ? 6 : 0));
  const hue = color.hue;
  const sepia = color.temperature > 0 ? color.temperature * 0.28 : 0;
  return `brightness(${Math.max(10, brightness)}%) contrast(${Math.max(20, contrast)}%) saturate(${saturate}%) hue-rotate(${hue}deg) sepia(${sepia}%)`;
}

function traceMaskPath(ctx: CanvasRenderingContext2D, mask: MaskConfig, w: number, h: number) {
  const cx = w / 2 + (mask.x / 100) * (w / 2);
  const cy = h / 2 + (mask.y / 100) * (h / 2);
  const rx = (w * 0.42) * mask.scale;
  const ry = (h * 0.42) * (mask.scaleY ?? mask.scale);
  const r = Math.min(rx, ry);

  ctx.save();
  ctx.beginPath();
  if (mask.invert) {
    ctx.rect(-w * 2, -h * 2, w * 5, h * 5);
  }
  ctx.translate(cx, cy);
  ctx.rotate((mask.rotation * Math.PI) / 180);

  switch (mask.shape) {
    case 'circle':
      ctx.moveTo(r, 0);
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      break;
    case 'ellipse':
      ctx.ellipse(0, 0, Math.max(8, rx), Math.max(8, ry), 0, 0, Math.PI * 2);
      break;
    case 'rectangle':
      ctx.roundRect(-rx, -ry, rx * 2, ry * 2, Math.min(rx, ry) * 0.14);
      break;
    case 'linear':
      ctx.rect(-w * 2, -h * 2, w * 2, h * 4);
      break;
    case 'mirror':
      ctx.rect(-w * 2, -ry * 0.68, w * 4, ry * 1.36);
      break;
    case 'split':
      ctx.rect(-w, -h, w, h * 2);
      break;
    case 'filmstrip':
      ctx.rect(-w, -ry * 0.65, w * 2, ry * 1.3);
      break;
    case 'polygon': {
      if (mask.customPoints && mask.customPoints.length >= 3) {
        mask.customPoints.forEach((pt, idx) => {
          const px = (pt.x / 50) * rx;
          const py = (pt.y / 50) * ry;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
      } else {
        const sides = Math.max(3, Math.min(12, mask.sides || 6));
        for (let i = 0; i < sides; i++) {
          const ang = (i * Math.PI * 2) / sides - Math.PI / 2;
          const px = Math.cos(ang) * rx;
          const py = Math.sin(ang) * ry;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
      break;
    }
    case 'heart': {
      const s = r * 0.9;
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.6, -s * 1.25, 0, -s * 0.5);
      ctx.bezierCurveTo(s * 0.6, -s * 1.25, s * 1.1, -s * 0.35, 0, s * 0.35);
      ctx.closePath();
      break;
    }
    case 'star': {
      const spikes = 5;
      const outer = r;
      const inner = r * 0.45;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? outer : inner;
        const ang = (i * Math.PI) / spikes - Math.PI / 2;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    default:
      ctx.rect(-w, -h, w * 2, h * 2);
  }
  ctx.restore();
}

function drawGamerSticker(ctx: CanvasRenderingContext2D, stickerId: string, size: number) {
  const spec = GAMER_STICKERS.find((s) => s.id === stickerId) || GAMER_STICKERS[0];
  ctx.save();
  if (spec.badgeText) {
    const bw = size * 1.8;
    const bh = size * 0.85;
    const grad = ctx.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2);
    grad.addColorStop(0, spec.primary);
    grad.addColorStop(1, spec.secondary);
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(3, size * 0.06);
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh * 0.25);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${Math.round(bh * 0.52)}px "Orbitron", "Montserrat", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.badgeText, 0, 2);
  } else if (spec.id === 'crown') {
    ctx.fillStyle = spec.primary;
    ctx.shadowColor = spec.secondary;
    ctx.shadowBlur = 16;
    const s = size * 0.65;
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.5);
    ctx.lineTo(-s * 1.1, -s * 0.5);
    ctx.lineTo(-s * 0.45, 0);
    ctx.lineTo(0, -s * 0.8);
    ctx.lineTo(s * 0.45, 0);
    ctx.lineTo(s * 1.1, -s * 0.5);
    ctx.lineTo(s, s * 0.5);
    ctx.closePath();
    ctx.fill();
  } else if (spec.id === 'crosshair') {
    ctx.strokeStyle = spec.primary;
    ctx.lineWidth = Math.max(3, size * 0.06);
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 14;
    const r = size * 0.55;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.moveTo(-r * 1.3, 0);
    ctx.lineTo(-r * 0.4, 0);
    ctx.moveTo(r * 0.4, 0);
    ctx.lineTo(r * 1.3, 0);
    ctx.moveTo(0, -r * 1.3);
    ctx.lineTo(0, -r * 0.4);
    ctx.moveTo(0, r * 0.4);
    ctx.lineTo(0, r * 1.3);
    ctx.stroke();
    ctx.fillStyle = spec.secondary;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.id === 'bolt') {
    ctx.fillStyle = spec.primary;
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 18;
    const s = size * 0.65;
    ctx.beginPath();
    ctx.moveTo(s * 0.2, -s);
    ctx.lineTo(-s * 0.55, s * 0.1);
    ctx.lineTo(0, s * 0.1);
    ctx.lineTo(-s * 0.2, s);
    ctx.lineTo(s * 0.55, -s * 0.1);
    ctx.lineTo(0, -s * 0.1);
    ctx.closePath();
    ctx.fill();
  } else {
    // fire or star
    ctx.fillStyle = spec.primary;
    ctx.shadowColor = spec.secondary;
    ctx.shadowBlur = 18;
    const spikes = spec.id === 'star' ? 5 : 6;
    const outer = size * 0.65;
    const inner = size * 0.3;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? outer : inner;
      const ang = (i * Math.PI) / spikes - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawVisualClipContent(
  targetCtx: CanvasRenderingContext2D,
  clip: Clip,
  asset: MediaAsset | undefined,
  media: LoadedMediaMap,
  w: number,
  h: number,
  localTime: number,
  skipGrading = false,
  enhanceSharpness4K = false
) {
  const { canvas: bufCanvas, ctx: bufCtx } = getOffscreen('clip', w, h);
  bufCtx.clearRect(0, 0, w, h);

  let sourceDrawable: CanvasImageSource | null = null;
  let srcW = w;
  let srcH = h;

  if (asset?.kind === 'background') {
    if (asset.bgStyle?.startsWith('linear-gradient') || asset.bgStyle?.startsWith('radial-gradient')) {
      const grad = bufCtx.createLinearGradient(0, 0, w, h);
      if (asset.id === 'bg-cyan-purple') {
        grad.addColorStop(0, '#F59E0B');
        grad.addColorStop(1, '#9333EA');
      } else if (asset.id === 'bg-cyber-grid') {
        grad.addColorStop(0, '#1F1240');
        grad.addColorStop(1, '#050508');
      } else {
        grad.addColorStop(0, '#050508');
        grad.addColorStop(0.5, '#171236');
        grad.addColorStop(1, '#062834');
      }
      bufCtx.fillStyle = grad;
      bufCtx.fillRect(0, 0, w, h);
      if (asset.id === 'bg-cyber-grid') {
        bufCtx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
        bufCtx.lineWidth = 1;
        const step = Math.round(w / 14);
        for (let gx = 0; gx < w; gx += step) {
          bufCtx.beginPath();
          bufCtx.moveTo(gx, 0);
          bufCtx.lineTo(gx, h);
          bufCtx.stroke();
        }
        for (let gy = 0; gy < h; gy += step) {
          bufCtx.beginPath();
          bufCtx.moveTo(0, gy);
          bufCtx.lineTo(w, gy);
          bufCtx.stroke();
        }
      }
    } else {
      bufCtx.fillStyle = asset.bgStyle || '#000000';
      bufCtx.fillRect(0, 0, w, h);
    }
  } else if (asset?.kind === 'sticker' && asset.stickerSvgId) {
    bufCtx.save();
    bufCtx.translate(w / 2, h / 2);
    drawGamerSticker(bufCtx, asset.stickerSvgId, Math.min(w, h) * 0.25);
    bufCtx.restore();
  } else if (asset?.kind === 'video') {
    const vid = media.videos.get(asset.id);
    if (vid && vid.readyState >= 1 && vid.videoWidth > 0) {
      sourceDrawable = vid;
      srcW = vid.videoWidth || w;
      srcH = vid.videoHeight || h;
    }
  } else if (asset?.kind === 'image' || asset?.kind === 'sticker') {
    const img = media.images.get(asset.id);
    if (img && img.complete && img.naturalWidth > 0) {
      sourceDrawable = img;
      srcW = img.naturalWidth;
      srcH = img.naturalHeight;
    }
  }

  if (sourceDrawable) {
    // Apply crop & aspect-fit cover
    const cropL = (clip.crop.left / 100) * srcW;
    const cropT = (clip.crop.top / 100) * srcH;
    const cropW = Math.max(10, srcW * (1 - (clip.crop.left + clip.crop.right) / 100));
    const cropH = Math.max(10, srcH * (1 - (clip.crop.top + clip.crop.bottom) / 100));

    const scaleCover =
      clip.trackType === 'main'
        ? Math.max(w / cropW, h / cropH)
        : Math.min((w * 0.55) / cropW, (h * 0.55) / cropH);
    const drawW = cropW * scaleCover;
    const drawH = cropH * scaleCover;

    bufCtx.save();
    if (!skipGrading) {
      bufCtx.filter = buildCssFilter(clip.color, enhanceSharpness4K);
    }
    bufCtx.translate(w / 2, h / 2);
    if (clip.stabilized) {
      // Subtle stabilization crop scale
      bufCtx.scale(1.06, 1.06);
    }
    bufCtx.drawImage(sourceDrawable, cropL, cropT, cropW, cropH, -drawW / 2, -drawH / 2, drawW, drawH);
    bufCtx.restore();
  }

  // Smooth Slow-Mo (Optical Flow Frame Blending simulation)
  if (!skipGrading && clip.speed.smoothSlowMo && clip.speed.rate < 0.9 && sourceDrawable) {
    bufCtx.save();
    bufCtx.globalAlpha = 0.28;
    bufCtx.translate(w / 2, h / 2);
    bufCtx.scale(1.003, 1.003);
    bufCtx.drawImage(bufCanvas, -w / 2, -h / 2);
    bufCtx.restore();
  }

  // Chroma Key / Auto Remove Background
  if (clip.chromaKey.enabled || clip.chromaKey.autoRemoveBg) {
    const scaleFactor = Math.min(1, 360 / Math.max(w, h));
    const cw = Math.max(32, Math.round(w * scaleFactor));
    const ch = Math.max(32, Math.round(h * scaleFactor));
    const { canvas: cCanv, ctx: cCtx } = getOffscreen('chroma', cw, ch);
    cCtx.clearRect(0, 0, cw, ch);
    cCtx.drawImage(bufCanvas, 0, 0, cw, ch);
    const imgData = cCtx.getImageData(0, 0, cw, ch);
    const data = imgData.data;

    let [kr, kg, kb] = hexToRgb(clip.chromaKey.color);
    if (clip.chromaKey.autoRemoveBg) {
      // Sample top-left corner average as auto-background key
      kr = data[0];
      kg = data[1];
      kb = data[2];
    }
    const thresh = (clip.chromaKey.autoRemoveBg ? 48 : clip.chromaKey.intensity) * 2.6;
    const feather = Math.max(8, clip.chromaKey.feather * 1.8);

    for (let i = 0; i < data.length; i += 4) {
      const dr = data[i] - kr;
      const dg = data[i + 1] - kg;
      const db = data[i + 2] - kb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < thresh) {
        data[i + 3] = 0;
      } else if (dist < thresh + feather) {
        const alpha = ((dist - thresh) / feather) * data[i + 3];
        data[i + 3] = Math.round(alpha);
      }
    }
    cCtx.putImageData(imgData, 0, 0);
    bufCtx.clearRect(0, 0, w, h);
    bufCtx.drawImage(cCanv, 0, 0, w, h);
  }

  // Color Grading overlays (Temperature tint, HSL tint, Vignette, Grain)
  if (!skipGrading) {
    if (clip.color.temperature !== 0) {
      bufCtx.save();
      bufCtx.globalCompositeOperation = 'soft-light';
      bufCtx.fillStyle =
        clip.color.temperature > 0
          ? `rgba(255, 160, 60, ${Math.min(0.4, clip.color.temperature / 200)})`
          : `rgba(60, 165, 255, ${Math.min(0.4, Math.abs(clip.color.temperature) / 200)})`;
      bufCtx.fillRect(0, 0, w, h);
      bufCtx.restore();
    }
    if (clip.color.hslShadowsSat > 0 || clip.color.hslHighSat > 0) {
      bufCtx.save();
      bufCtx.globalCompositeOperation = 'color';
      if (clip.color.hslShadowsSat > 0) {
        bufCtx.fillStyle = `hsla(${clip.color.hslShadowsHue}, 85%, 45%, ${clip.color.hslShadowsSat / 320})`;
        bufCtx.fillRect(0, 0, w, h);
      }
      if (clip.color.hslHighSat > 0) {
        bufCtx.fillStyle = `hsla(${clip.color.hslHighHue}, 90%, 60%, ${clip.color.hslHighSat / 340})`;
        bufCtx.fillRect(0, 0, w, h);
      }
      bufCtx.restore();
    }
    if (clip.color.vignette > 0) {
      const vg = bufCtx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, clip.color.vignette / 105)})`);
      bufCtx.fillStyle = vg;
      bufCtx.fillRect(0, 0, w, h);
    }
    if (clip.color.grain > 0) {
      bufCtx.save();
      bufCtx.globalAlpha = Math.min(0.28, clip.color.grain / 320);
      bufCtx.fillStyle = '#FFFFFF';
      const count = 240;
      const seed = Math.floor(localTime * 30);
      for (let i = 0; i < count; i++) {
        const rx = ((Math.sin(i * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1;
        const ry = ((Math.sin(i * 78.233 + seed) * 43758.5453) % 1 + 1) % 1;
        bufCtx.fillRect(rx * w, ry * h, 2, 2);
      }
      bufCtx.restore();
    }
  }

  // Keyframe Transform + Animated Mask + Flip + Rotate90 + Blend Mode
  const kf = evaluateKeyframes(clip, localTime);
  const clipAlpha = Math.max(0, Math.min(1, kf.opacity / 100));
  targetCtx.save();
  targetCtx.globalAlpha = clipAlpha;
  targetCtx.globalCompositeOperation = clip.blendMode === 'normal' ? 'source-over' : clip.blendMode;

  targetCtx.translate(w / 2 + (kf.x / 100) * (w / 2), h / 2 + (kf.y / 100) * (h / 2));
  targetCtx.rotate(((kf.rotation + clip.rotate90) * Math.PI) / 180);
  targetCtx.scale(kf.scale * (clip.flipH ? -1 : 1), kf.scale * (clip.flipV ? -1 : 1));
  targetCtx.translate(-w / 2, -h / 2);

  if (clip.mask.shape !== 'none') {
    const effectiveMask: MaskConfig = {
      ...clip.mask,
      x: kf.maskX,
      y: kf.maskY,
      scale: kf.maskScale,
      rotation: kf.maskRotation,
      feather: kf.maskFeather,
      opacity: kf.maskOpacity,
    };
    const maskAlpha = Math.max(0, Math.min(1, (effectiveMask.opacity ?? 100) / 100));

    // When mask opacity < 100%, render subtle unmasked remainder underneath
    if (maskAlpha < 0.99) {
      targetCtx.save();
      targetCtx.globalAlpha = clipAlpha * (1 - maskAlpha);
      targetCtx.drawImage(bufCanvas, 0, 0, w, h);
      targetCtx.restore();
    }

    traceMaskPath(targetCtx, effectiveMask, w, h);
    if (effectiveMask.feather > 0) {
      targetCtx.shadowColor = 'rgba(0,0,0,0)';
      targetCtx.filter = `blur(${Math.round(effectiveMask.feather * 0.25)}px)`;
    }
    targetCtx.clip(effectiveMask.invert ? 'evenodd' : 'nonzero');
  }

  targetCtx.drawImage(bufCanvas, 0, 0, w, h);
  targetCtx.restore();
}

function drawTransitionBetween(
  ctx: CanvasRenderingContext2D,
  prevCanvas: HTMLCanvasElement,
  nextCanvas: HTMLCanvasElement,
  type: TransitionType,
  p: number, // 0..1 progress
  w: number,
  h: number
) {
  ctx.save();
  if (type === 'dissolve' || type === 'none') {
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    ctx.globalAlpha = p;
    ctx.drawImage(nextCanvas, 0, 0, w, h);
  } else if (type === 'fade-black') {
    if (p < 0.5) {
      ctx.drawImage(prevCanvas, 0, 0, w, h);
      ctx.fillStyle = `rgba(0,0,0,${p * 2})`;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.drawImage(nextCanvas, 0, 0, w, h);
      ctx.fillStyle = `rgba(0,0,0,${(1 - p) * 2})`;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (type === 'flash-white' || type === 'star-flash') {
    ctx.drawImage(p < 0.5 ? prevCanvas : nextCanvas, 0, 0, w, h);
    const intensity = Math.sin(p * Math.PI);
    ctx.fillStyle = `rgba(255,255,255,${intensity * 0.95})`;
    ctx.fillRect(0, 0, w, h);
    if (type === 'star-flash') {
      ctx.translate(w / 2, h / 2);
      ctx.fillStyle = `rgba(245, 158, 11, ${intensity * 0.5})`;
      ctx.rotate(p * Math.PI);
      ctx.fillRect(-w, -10 * intensity, w * 2, 20 * intensity);
      ctx.fillRect(-10 * intensity, -h, 20 * intensity, h * 2);
    }
  } else if (type.startsWith('wipe-')) {
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    ctx.beginPath();
    if (type === 'wipe-left') ctx.rect(w * (1 - p), 0, w * p, h);
    else if (type === 'wipe-right') ctx.rect(0, 0, w * p, h);
    else if (type === 'wipe-up') ctx.rect(0, h * (1 - p), w, h * p);
    else ctx.rect(0, 0, w, h * p);
    ctx.clip();
    ctx.drawImage(nextCanvas, 0, 0, w, h);
  } else if (type.startsWith('slide-')) {
    const dx = type === 'slide-left' ? -w * p : type === 'slide-right' ? w * p : 0;
    const dy = type === 'slide-up' ? -h * p : type === 'slide-down' ? h * p : 0;
    ctx.drawImage(prevCanvas, dx, dy, w, h);
    const nx = type === 'slide-left' ? w * (1 - p) : type === 'slide-right' ? -w * (1 - p) : 0;
    const ny = type === 'slide-up' ? h * (1 - p) : type === 'slide-down' ? -h * (1 - p) : 0;
    ctx.drawImage(nextCanvas, nx, ny, w, h);
  } else if (type === 'split-h' || type === 'split-v') {
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    ctx.beginPath();
    if (type === 'split-h') {
      ctx.rect(w / 2 - (w / 2) * p, 0, w * p, h);
    } else {
      ctx.rect(0, h / 2 - (h / 2) * p, w, h * p);
    }
    ctx.clip();
    ctx.drawImage(nextCanvas, 0, 0, w, h);
  } else if (type === 'zoom-in' || type === 'zoom-out') {
    const s = type === 'zoom-in' ? 1 + p * 0.6 : 1.6 - p * 0.6;
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    ctx.globalAlpha = p;
    ctx.translate(w / 2, h / 2);
    ctx.scale(s, s);
    ctx.drawImage(nextCanvas, -w / 2, -h / 2, w, h);
  } else if (type === 'whip-pan') {
    ctx.filter = `blur(${Math.round(Math.sin(p * Math.PI) * 18)}px)`;
    ctx.drawImage(prevCanvas, -w * p, 0, w, h);
    ctx.drawImage(nextCanvas, w * (1 - p), 0, w, h);
  } else if (type === 'spin-3d' || type === 'tilt') {
    const angle = type === 'spin-3d' ? p * Math.PI * 2 : Math.sin(p * Math.PI) * 0.25;
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    ctx.globalAlpha = p;
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle);
    const sc = type === 'spin-3d' ? 0.5 + 0.5 * p : 1 + Math.sin(p * Math.PI) * 0.15;
    ctx.scale(sc, sc);
    ctx.drawImage(nextCanvas, -w / 2, -h / 2, w, h);
  } else if (type === 'shake') {
    const mag = Math.sin(p * Math.PI) * 28;
    const ox = Math.sin(p * 42) * mag;
    const oy = Math.cos(p * 37) * mag;
    ctx.drawImage(p < 0.5 ? prevCanvas : nextCanvas, ox, oy, w, h);
  } else if (type === 'rgb-split' || type === 'glitch') {
    ctx.drawImage(p < 0.5 ? prevCanvas : nextCanvas, 0, 0, w, h);
    const shift = Math.sin(p * Math.PI) * 24;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.45;
    ctx.drawImage(nextCanvas, shift, 0, w, h);
    ctx.drawImage(prevCanvas, -shift, 0, w, h);
  } else if (type === 'pixelate') {
    const blk = Math.max(4, Math.round(Math.sin(p * Math.PI) * 32));
    ctx.imageSmoothingEnabled = false;
    const sw = Math.max(8, Math.round(w / blk));
    const sh = Math.max(8, Math.round(h / blk));
    const { canvas: tmp, ctx: tCtx } = getOffscreen('fx', sw, sh);
    tCtx.drawImage(p < 0.5 ? prevCanvas : nextCanvas, 0, 0, sw, sh);
    ctx.drawImage(tmp, 0, 0, w, h);
  } else if (type === 'blinds') {
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    const stripes = 8;
    const sw = w / stripes;
    ctx.beginPath();
    for (let i = 0; i < stripes; i++) {
      ctx.rect(i * sw, 0, sw * p, h);
    }
    ctx.clip();
    ctx.drawImage(nextCanvas, 0, 0, w, h);
  } else if (type === 'circle' || type === 'diamond' || type === 'heart') {
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    ctx.beginPath();
    const rad = Math.hypot(w, h) * 0.6 * p;
    if (type === 'circle') {
      ctx.arc(w / 2, h / 2, rad, 0, Math.PI * 2);
    } else if (type === 'diamond') {
      ctx.moveTo(w / 2, h / 2 - rad);
      ctx.lineTo(w / 2 + rad, h / 2);
      ctx.lineTo(w / 2, h / 2 + rad);
      ctx.lineTo(w / 2 - rad, h / 2);
      ctx.closePath();
    } else {
      ctx.translate(w / 2, h / 2);
      ctx.moveTo(0, rad * 0.35);
      ctx.bezierCurveTo(-rad * 1.1, -rad * 0.35, -rad * 0.6, -rad * 1.25, 0, -rad * 0.5);
      ctx.bezierCurveTo(rad * 0.6, -rad * 1.25, rad * 1.1, -rad * 0.35, 0, rad * 0.35);
      ctx.closePath();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.clip();
    ctx.drawImage(nextCanvas, 0, 0, w, h);
  } else if (type === 'light-leak' || type === 'film-burn') {
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    ctx.globalAlpha = p;
    ctx.drawImage(nextCanvas, 0, 0, w, h);
    ctx.globalAlpha = 1;
    const intensity = Math.sin(p * Math.PI);
    const lg = ctx.createRadialGradient(w * p, h * 0.4, 10, w * p, h * 0.4, w * 0.7);
    lg.addColorStop(0, type === 'film-burn' ? `rgba(255, 110, 20, ${intensity * 0.9})` : `rgba(245, 158, 11, ${intensity * 0.85})`);
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, w, h);
  } else {
    // liquid-wave / paper-tear fallback smooth diagonal reveal
    ctx.drawImage(prevCanvas, 0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let y = 0; y <= h; y += 24) {
      const wave = Math.sin(y * 0.04 + p * 12) * 28 * Math.sin(p * Math.PI);
      ctx.lineTo(w * p + wave, y);
    }
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(nextCanvas, 0, 0, w, h);
  }
  ctx.restore();
}

function drawTimelineFx(ctx: CanvasRenderingContext2D, fx: FxConfig, time: number, w: number, h: number) {
  const intensity = fx.intensity / 100;
  const spd = 0.4 + (fx.speed / 100) * 3.0;
  const t = time * spd;

  ctx.save();
  switch (fx.fxType) {
    case 'camera-shake': {
      const mag = 16 * intensity;
      const dx = Math.sin(t * 28) * mag;
      const dy = Math.cos(t * 33) * mag;
      const { canvas: tmp, ctx: tCtx } = getOffscreen('fx', w, h);
      tCtx.drawImage(ctx.canvas, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(tmp, dx, dy, w, h);
      break;
    }
    case 'flash-beat': {
      const pulse = Math.pow(Math.max(0, Math.sin(t * 8)), 6) * intensity;
      ctx.fillStyle = `rgba(255,255,255,${pulse * 0.65})`;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'zoom-pulse': {
      const s = 1 + Math.abs(Math.sin(t * 6)) * 0.14 * intensity;
      const { canvas: tmp, ctx: tCtx } = getOffscreen('fx', w, h);
      tCtx.drawImage(ctx.canvas, 0, 0);
      ctx.translate(w / 2, h / 2);
      ctx.scale(s, s);
      ctx.drawImage(tmp, -w / 2, -h / 2);
      break;
    }
    case 'rgb-split': {
      const shift = 16 * intensity * (0.6 + 0.4 * Math.sin(t * 10));
      const { canvas: tmp, ctx: tCtx } = getOffscreen('fx', w, h);
      tCtx.drawImage(ctx.canvas, 0, 0);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.4 * intensity;
      ctx.drawImage(tmp, shift, 0);
      ctx.drawImage(tmp, -shift, 0);
      break;
    }
    case 'glitch': {
      const { canvas: tmp, ctx: tCtx } = getOffscreen('fx', w, h);
      tCtx.drawImage(ctx.canvas, 0, 0);
      const slices = 7;
      for (let i = 0; i < slices; i++) {
        const sy = ((Math.sin(t * 19 + i * 3) + 1) / 2) * h;
        const sh = 12 + (i % 3) * 14;
        const dx = Math.sin(t * 41 + i) * 28 * intensity;
        ctx.drawImage(tmp, 0, sy, w, sh, dx, sy, w, sh);
      }
      break;
    }
    case 'vhs-retro':
    case 'old-tv': {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.06 * intensity})`;
      for (let y = 0; y < h; y += 6) {
        ctx.fillRect(0, y, w, 2);
      }
      const barY = ((t * 140) % (h + 80)) - 40;
      ctx.fillStyle = `rgba(245, 158, 11, ${0.14 * intensity})`;
      ctx.fillRect(0, barY, w, 26);
      break;
    }
    case 'neon-rays':
    case 'body-glow': {
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.7);
      grad.addColorStop(0, 'rgba(245, 158, 11, 0)');
      grad.addColorStop(0.7, `rgba(147, 51, 234, ${0.28 * intensity})`);
      grad.addColorStop(1, `rgba(245, 158, 11, ${0.5 * intensity})`);
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'halo-blur':
    case 'motion-blur': {
      const { canvas: tmp, ctx: tCtx } = getOffscreen('fx', w, h);
      tCtx.drawImage(ctx.canvas, 0, 0);
      ctx.globalAlpha = 0.45 * intensity;
      ctx.filter = `blur(${Math.round(12 * intensity)}px)`;
      ctx.drawImage(tmp, 0, 0);
      break;
    }
    case 'dramatic-vignette': {
      const vg = ctx.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, Math.max(w, h) * 0.68);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${0.88 * intensity})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'light-leak': {
      const lx = w * (0.2 + 0.6 * ((Math.sin(t * 1.5) + 1) / 2));
      const lg = ctx.createRadialGradient(lx, h * 0.25, 10, lx, h * 0.25, w * 0.65);
      lg.addColorStop(0, `rgba(255, 120, 40, ${0.65 * intensity})`);
      lg.addColorStop(0.5, `rgba(147, 51, 234, ${0.3 * intensity})`);
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'sparkle': {
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * intensity})`;
      for (let i = 0; i < 16; i++) {
        const sx = (((Math.sin(i * 45.2 + Math.floor(t * 4)) * 43758) % 1) + 1) % 1 * w;
        const sy = (((Math.cos(i * 91.7 + Math.floor(t * 4)) * 21345) % 1) + 1) % 1 * h;
        const r = 4 + (i % 4) * 3;
        ctx.fillRect(sx - r, sy - 1, r * 2, 2);
        ctx.fillRect(sx - 1, sy - r, 2, r * 2);
      }
      break;
    }
    case 'kaleidoscope': {
      const { canvas: tmp, ctx: tCtx } = getOffscreen('fx', w, h);
      tCtx.drawImage(ctx.canvas, 0, 0);
      ctx.globalAlpha = 0.5 * intensity;
      ctx.translate(w / 2, h / 2);
      ctx.scale(-1, 1);
      ctx.drawImage(tmp, -w / 2, -h / 2);
      break;
    }
    default: {
      // film-grain
      ctx.globalAlpha = 0.2 * intensity;
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 180; i++) {
        const rx = (((Math.sin(i * 19 + t * 20) * 9999) % 1) + 1) % 1 * w;
        const ry = (((Math.cos(i * 31 + t * 20) * 9999) % 1) + 1) % 1 * h;
        ctx.fillRect(rx, ry, 2, 2);
      }
    }
  }
  ctx.restore();
}

function drawAudioVisualizer(
  ctx: CanvasRenderingContext2D,
  clip: Clip,
  localTime: number,
  w: number,
  h: number,
  freqData: Uint8Array | null
) {
  const vis = clip.visualizer;
  if (!vis) return;
  const kf = evaluateKeyframes(clip, localTime);
  ctx.save();
  ctx.globalAlpha = kf.opacity / 100;
  ctx.translate(w / 2 + (kf.x / 100) * (w / 2), h / 2 + (kf.y / 100) * (h / 2));
  ctx.scale(kf.scale, kf.scale);
  ctx.rotate((kf.rotation * Math.PI) / 180);

  const count = Math.max(12, Math.min(64, vis.barCount));
  const grad = ctx.createLinearGradient(-w * 0.35, 0, w * 0.35, 0);
  grad.addColorStop(0, vis.colorPrimary);
  grad.addColorStop(1, vis.colorSecondary);
  ctx.fillStyle = grad;
  ctx.strokeStyle = grad;
  ctx.shadowColor = vis.colorPrimary;
  ctx.shadowBlur = 14;

  const getVal = (i: number) => {
    if (freqData && freqData.length > 0) {
      const idx = Math.min(freqData.length - 1, Math.floor((i / count) * (freqData.length * 0.75)));
      const raw = freqData[idx] / 255;
      if (raw > 0.02) return Math.min(1, raw * vis.sensitivity);
    }
    // Smooth rhythmic fallback when paused/scrubbing
    return Math.min(1, (0.25 + 0.55 * Math.abs(Math.sin(localTime * 6 + i * 0.45))) * vis.sensitivity * 0.75);
  };

  if (vis.style === 'circular') {
    const baseR = Math.min(w, h) * 0.16;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const barH = 10 + getVal(i) * (Math.min(w, h) * 0.16);
      const x1 = Math.cos(angle) * baseR;
      const y1 = Math.sin(angle) * baseR;
      const x2 = Math.cos(angle) * (baseR + barH);
      const y2 = Math.sin(angle) * (baseR + barH);
      ctx.lineWidth = Math.max(3, (baseR * 3) / count);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  } else if (vis.style === 'wave') {
    const totalW = w * 0.75;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const px = -totalW / 2 + (i / count) * totalW;
      const py = Math.sin(i * 0.7 + localTime * 8) * getVal(i) * (h * 0.1);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else {
    // bars
    const totalW = w * 0.78;
    const gap = totalW / count;
    const bw = Math.max(3, gap * 0.62);
    for (let i = 0; i < count; i++) {
      const bh = 8 + getVal(i) * (h * 0.18);
      const bx = -totalW / 2 + i * gap;
      ctx.beginPath();
      ctx.roundRect(bx, -bh / 2, bw, bh, bw / 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawAnimatedText(ctx: CanvasRenderingContext2D, clip: Clip, localTime: number, w: number, h: number) {
  const tc: TextConfig | undefined = clip.text;
  if (!tc || !tc.content) return;

  const kf = evaluateKeyframes(clip, localTime);
  let alpha = kf.opacity / 100;
  let offsetX = 0;
  let offsetY = 0;
  let scaleMod = 1;
  let rotMod = 0;
  let blurPx = 0;
  let displayText = tc.content;

  // In Animation
  const inDur = Math.max(0.1, Math.min(clip.duration, tc.animInDuration));
  if (tc.animIn !== 'none' && localTime < inDur) {
    const p = localTime / inDur;
    const easeOut = 1 - Math.pow(1 - p, 3);
    switch (tc.animIn) {
      case 'typewriter': {
        const count = Math.max(1, Math.round(tc.content.length * p));
        displayText = tc.content.slice(0, count);
        break;
      }
      case 'word-by-word': {
        const words = tc.content.split(/\s+/);
        const count = Math.max(1, Math.ceil(words.length * p));
        displayText = words.slice(0, count).join(' ');
        break;
      }
      case 'zoom-pop':
        scaleMod *= p < 0.7 ? (p / 0.7) * 1.18 : 1.18 - ((p - 0.7) / 0.3) * 0.18;
        alpha *= Math.min(1, p * 2.5);
        break;
      case 'slide-up':
        offsetY += (1 - easeOut) * 120;
        alpha *= easeOut;
        break;
      case 'slide-down':
        offsetY -= (1 - easeOut) * 120;
        alpha *= easeOut;
        break;
      case 'slide-left':
        offsetX += (1 - easeOut) * 160;
        alpha *= easeOut;
        break;
      case 'slide-right':
        offsetX -= (1 - easeOut) * 160;
        alpha *= easeOut;
        break;
      case 'spin-expand':
        rotMod += (1 - easeOut) * -360;
        scaleMod *= easeOut;
        alpha *= easeOut;
        break;
      case 'bounce':
      case 'elastic-drop': {
        const n = Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p);
        offsetY -= n * 90 + (1 - p) * 40;
        alpha *= Math.min(1, p * 3);
        break;
      }
      case 'blur-in':
        blurPx = (1 - easeOut) * 16;
        alpha *= easeOut;
        break;
      case 'glitch-neon':
        offsetX += Math.sin(p * 60) * (1 - p) * 24;
        alpha *= p > 0.15 ? 1 : 0.4;
        break;
      case 'wave':
        offsetY += Math.sin(p * Math.PI * 4) * (1 - p) * 35;
        alpha *= easeOut;
        break;
    }
  }

  // Out Animation
  const outDur = Math.max(0.1, Math.min(clip.duration, tc.animOutDuration));
  const timeLeft = clip.duration - localTime;
  if (tc.animOut !== 'none' && timeLeft < outDur) {
    const p = 1 - Math.max(0, timeLeft) / outDur; // 0 -> 1 leaving
    switch (tc.animOut) {
      case 'fade-out':
      case 'dissolve':
        alpha *= 1 - p;
        break;
      case 'zoom-out':
        scaleMod *= 1 + p * 0.6;
        alpha *= 1 - p;
        break;
      case 'shrink':
        scaleMod *= Math.max(0.05, 1 - p);
        alpha *= 1 - p;
        break;
      case 'slide-out':
        offsetY += p * 140;
        alpha *= 1 - p;
        break;
      case 'glitch-out':
        offsetX += Math.sin(p * 75) * p * 32;
        alpha *= 1 - p;
        break;
    }
  }

  // Loop Animation
  let rainbowHue = 0;
  if (tc.animLoop !== 'none') {
    const lt = localTime * (0.5 + tc.animLoopSpeed * 1.1);
    switch (tc.animLoop) {
      case 'beat-pulse':
        scaleMod *= 1 + Math.abs(Math.sin(lt * 5)) * 0.12;
        break;
      case 'float':
        offsetY += Math.sin(lt * 3.2) * 14;
        break;
      case 'shake':
        offsetX += Math.sin(lt * 34) * 6;
        offsetY += Math.cos(lt * 29) * 6;
        break;
      case 'neon-rainbow':
        rainbowHue = (lt * 120) % 360;
        break;
      case 'continuous-wave':
        rotMod += Math.sin(lt * 3.5) * 6;
        offsetY += Math.cos(lt * 3.5) * 8;
        break;
      case 'smooth-spin':
        rotMod += (lt * 60) % 360;
        break;
    }
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  if (blurPx > 0.4) ctx.filter = `blur(${blurPx}px)`;

  ctx.translate(w / 2 + (kf.x / 100) * (w / 2) + offsetX, h / 2 + (kf.y / 100) * (h / 2) + offsetY);
  ctx.rotate(((kf.rotation + rotMod) * Math.PI) / 180);
  ctx.scale(kf.scale * scaleMod, kf.scale * scaleMod);

  const scaledFontSize = Math.round((tc.fontSize / 1080) * Math.min(w, h) * 1.45);
  const weightStr = tc.bold ? '800' : '500';
  const styleStr = tc.italic ? 'italic' : 'normal';
  ctx.font = `${styleStr} ${weightStr} ${scaledFontSize}px ${tc.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = displayText.split('\n');
  const lineH = scaledFontSize * tc.lineHeight;
  const totalH = lines.length * lineH;

  // Background box behind text
  if (tc.bgOpacity > 0) {
    let maxW = 0;
    for (const line of lines) {
      maxW = Math.max(maxW, ctx.measureText(line).width + line.length * tc.letterSpacing);
    }
    const padX = scaledFontSize * 0.45;
    const padY = scaledFontSize * 0.28;
    ctx.save();
    ctx.globalAlpha *= tc.bgOpacity / 100;
    ctx.fillStyle = tc.bgColor;
    ctx.beginPath();
    ctx.roundRect(-maxW / 2 - padX, -totalH / 2 - padY, maxW + padX * 2, totalH + padY * 2, tc.bgRadius);
    ctx.fill();
    ctx.restore();
  }

  // TikTok word-by-word highlight mode
  if (tc.captionMode) {
    const words = displayText.split(/\s+/).filter(Boolean);
    const activeIdx = Math.min(
      words.length - 1,
      Math.floor((localTime / Math.max(0.2, clip.duration)) * words.length)
    );
    const fullStr = words.join(' ');
    const fullWidth = ctx.measureText(fullStr).width;
    let cursorX = -fullWidth / 2;
    for (let i = 0; i < words.length; i++) {
      const word = words[i] + (i < words.length - 1 ? ' ' : '');
      const ww = ctx.measureText(word).width;
      const isAct = i === activeIdx;
      ctx.save();
      if (isAct) {
        ctx.fillStyle = tc.captionHighlightColor || '#F59E0B';
        ctx.shadowColor = tc.captionHighlightColor || '#F59E0B';
        ctx.shadowBlur = 16;
        ctx.translate(cursorX + ww / 2, 0);
        ctx.scale(1.14, 1.14);
        ctx.translate(-(cursorX + ww / 2), 0);
      } else {
        ctx.fillStyle = tc.color;
      }
      if (tc.strokeWidth > 0) {
        ctx.strokeStyle = tc.strokeColor;
        ctx.lineWidth = tc.strokeWidth * (w / 1080);
        ctx.lineJoin = 'round';
        ctx.strokeText(word, cursorX + ww / 2, 0);
      }
      ctx.fillText(word, cursorX + ww / 2, 0);
      ctx.restore();
      cursorX += ww;
    }
    ctx.restore();
    return;
  }

  // Fill style
  if (tc.animLoop === 'neon-rainbow') {
    ctx.fillStyle = `hsl(${rainbowHue}, 95%, 65%)`;
  } else if (tc.useGradient) {
    const tg = ctx.createLinearGradient(-w * 0.25, -scaledFontSize / 2, w * 0.25, scaledFontSize / 2);
    tg.addColorStop(0, tc.gradientFrom);
    tg.addColorStop(1, tc.gradientTo);
    ctx.fillStyle = tg;
  } else {
    ctx.fillStyle = tc.color;
  }

  // Shadow & Glow
  if (tc.glowIntensity > 0) {
    ctx.shadowColor = tc.animLoop === 'neon-rainbow' ? `hsl(${rainbowHue}, 95%, 60%)` : tc.glowColor;
    ctx.shadowBlur = (tc.glowIntensity / 100) * 32;
  } else if (tc.shadowBlur > 0) {
    ctx.shadowColor = tc.shadowColor;
    ctx.shadowBlur = tc.shadowBlur;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 4;
  }

  lines.forEach((line, idx) => {
    const ly = -totalH / 2 + (idx + 0.5) * lineH;
    if (Math.abs(tc.curvature) > 4) {
      // Curved Arc Text
      const chars = Array.from(line);
      const radius = 650 / (Math.abs(tc.curvature) / 35);
      const sign = tc.curvature > 0 ? 1 : -1;
      const totalAngle = (chars.length * (scaledFontSize * 0.58 + tc.letterSpacing)) / radius;
      let curAng = -totalAngle / 2;
      for (const ch of chars) {
        const chW = ctx.measureText(ch).width + tc.letterSpacing;
        const chAng = chW / radius;
        ctx.save();
        ctx.translate(0, ly + sign * radius);
        ctx.rotate(sign * (curAng + chAng / 2));
        ctx.translate(0, -sign * radius);
        if (tc.strokeWidth > 0) {
          ctx.strokeStyle = tc.strokeColor;
          ctx.lineWidth = tc.strokeWidth * (w / 1080);
          ctx.lineJoin = 'round';
          ctx.strokeText(ch, 0, 0);
        }
        ctx.fillText(ch, 0, 0);
        ctx.restore();
        curAng += chAng;
      }
    } else if (tc.letterSpacing !== 0) {
      const chars = Array.from(line);
      const widths = chars.map((c) => ctx.measureText(c).width + tc.letterSpacing);
      const sumW = widths.reduce((a, b) => a + b, 0) - tc.letterSpacing;
      let cx = -sumW / 2;
      chars.forEach((ch, ci) => {
        const midX = cx + widths[ci] / 2;
        if (tc.strokeWidth > 0) {
          ctx.strokeStyle = tc.strokeColor;
          ctx.lineWidth = tc.strokeWidth * (w / 1080);
          ctx.lineJoin = 'round';
          ctx.strokeText(ch, midX, ly);
        }
        ctx.fillText(ch, midX, ly);
        cx += widths[ci];
      });
    } else {
      if (tc.strokeWidth > 0) {
        ctx.strokeStyle = tc.strokeColor;
        ctx.lineWidth = tc.strokeWidth * (w / 1080);
        ctx.lineJoin = 'round';
        ctx.strokeText(line, 0, ly);
      }
      ctx.fillText(line, 0, ly);
    }
  });

  ctx.restore();
}

export interface RenderPreviewOverride {
  targetClipId?: string;
  colorPatch?: Partial<ColorGradingConfig>;
  fx?: FxConfig;
}

export interface RenderOptions {
  project: Project;
  assets: Map<string, MediaAsset>;
  media: LoadedMediaMap;
  time: number;
  width: number;
  height: number;
  freqData?: Uint8Array | null;
  beforeAfterSplit?: number | null; // 0..1 normalized X position
  enhanceSharpness4K?: boolean;
  previewOverride?: RenderPreviewOverride | null;
}

export function renderProjectFrame(ctx: CanvasRenderingContext2D, opts: RenderOptions) {
  const {
    project,
    assets,
    media,
    time,
    width,
    height,
    freqData,
    beforeAfterSplit,
    enhanceSharpness4K,
    previewOverride,
  } = opts;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, width, height);

  const effectiveClips = previewOverride?.colorPatch
    ? project.clips.map((c) => {
        const matches =
          previewOverride.targetClipId ? c.id === previewOverride.targetClipId : c.trackType === 'main';
        if (!matches) return c;
        return { ...c, color: { ...c.color, ...previewOverride.colorPatch } };
      })
    : project.clips;

  const mainClips = effectiveClips
    .filter((c) => c.trackType === 'main')
    .sort((a, b) => a.startTime - b.startTime);

  const activeMainIdx = mainClips.findIndex(
    (c) => time >= c.startTime && time < c.startTime + c.duration
  );

  // Render Raw (Before) if Before/After split is active
  if (beforeAfterSplit !== null && beforeAfterSplit !== undefined && activeMainIdx !== -1) {
    const { canvas: rawCanv, ctx: rawCtx } = getOffscreen('raw', width, height);
    rawCtx.clearRect(0, 0, width, height);
    const activeMain = mainClips[activeMainIdx];
    drawVisualClipContent(
      rawCtx,
      activeMain,
      activeMain.assetId ? assets.get(activeMain.assetId) : undefined,
      media,
      width,
      height,
      time - activeMain.startTime,
      true,
      false
    );
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width * beforeAfterSplit, height);
    ctx.clip();
    ctx.drawImage(rawCanv, 0, 0, width, height);
    ctx.restore();
  }

  // Render Edited Main + Overlays + FX + Visualizer + Text into main/right side
  ctx.save();
  if (beforeAfterSplit !== null && beforeAfterSplit !== undefined) {
    ctx.beginPath();
    ctx.rect(width * beforeAfterSplit, 0, width * (1 - beforeAfterSplit), height);
    ctx.clip();
  }

  if (activeMainIdx !== -1) {
    const cur = mainClips[activeMainIdx];
    const localTime = time - cur.startTime;
    const prev = activeMainIdx > 0 ? mainClips[activeMainIdx - 1] : null;
    const tr = cur.transitionIn;

    if (prev && tr && tr.type !== 'none' && localTime < tr.duration && Math.abs(cur.startTime - (prev.startTime + prev.duration)) < 0.08) {
      const prevCanvas = document.createElement('canvas');
      prevCanvas.width = width;
      prevCanvas.height = height;
      const pCtx = prevCanvas.getContext('2d')!;
      drawVisualClipContent(
        pCtx,
        prev,
        prev.assetId ? assets.get(prev.assetId) : undefined,
        media,
        width,
        height,
        prev.duration - 0.02,
        false,
        enhanceSharpness4K
      );

      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = width;
      nextCanvas.height = height;
      const nCtx = nextCanvas.getContext('2d')!;
      drawVisualClipContent(
        nCtx,
        cur,
        cur.assetId ? assets.get(cur.assetId) : undefined,
        media,
        width,
        height,
        localTime,
        false,
        enhanceSharpness4K
      );

      drawTransitionBetween(ctx, prevCanvas, nextCanvas, tr.type, Math.min(1, localTime / tr.duration), width, height);
    } else {
      drawVisualClipContent(
        ctx,
        cur,
        cur.assetId ? assets.get(cur.assetId) : undefined,
        media,
        width,
        height,
        localTime,
        false,
        enhanceSharpness4K
      );
    }
  }

  // Overlays (PiP / Stickers / Blend Modes)
  const overlayClips = effectiveClips
    .filter((c) => c.trackType === 'overlay' && time >= c.startTime && time < c.startTime + c.duration)
    .sort((a, b) => a.startTime - b.startTime);

  for (const ov of overlayClips) {
    drawVisualClipContent(
      ctx,
      ov,
      ov.assetId ? assets.get(ov.assetId) : undefined,
      media,
      width,
      height,
      time - ov.startTime,
      false,
      enhanceSharpness4K
    );
  }

  // Timeline Visual FX
  const fxClips = effectiveClips.filter(
    (c) => c.trackType === 'fx' && time >= c.startTime && time < c.startTime + c.duration
  );
  for (const fxClip of fxClips) {
    if (fxClip.fx) {
      const kf = evaluateKeyframes(fxClip, time - fxClip.startTime);
      drawTimelineFx(ctx, { ...fxClip.fx, intensity: kf.intensity }, time - fxClip.startTime, width, height);
    }
  }

  // Smart Preset live FX preview overlay (when previewing before applying)
  if (previewOverride?.fx) {
    drawTimelineFx(ctx, previewOverride.fx, time, width, height);
  }

  // Audio Visualizers (Espectro Musical)
  const visClips = effectiveClips.filter(
    (c) => c.trackType === 'visualizer' && time >= c.startTime && time < c.startTime + c.duration
  );
  for (const vc of visClips) {
    drawAudioVisualizer(ctx, vc, time - vc.startTime, width, height, freqData || null);
  }

  // Text / Captions / Animated Typography
  const textClips = effectiveClips.filter(
    (c) => c.trackType === 'text' && time >= c.startTime && time < c.startTime + c.duration
  );
  for (const tc of textClips) {
    drawAnimatedText(ctx, tc, time - tc.startTime, width, height);
  }

  ctx.restore();
}

export function getClipSourceTimeHelper(clip: Clip, timelineTime: number) {
  return computeClipSourceTime(clip, Math.max(0, timelineTime - clip.startTime));
}
