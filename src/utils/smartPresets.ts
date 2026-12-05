import { SmartPresetSpec, SmartVideoAnalysis } from '../types/editor';

export const SMART_PRESETS_LIBRARY: SmartPresetSpec[] = [
  {
    id: 'smart-night-boost',
    name: 'Noturno Boost 4K',
    category: 'Iluminação',
    badge: 'Recomendado p/ Escuro',
    description: 'Recupera detalhes em sombras escuras sem estourar luzes neon e adiciona nitidez 4K.',
    targetStyles: ['dark', 'low-contrast'],
    lightingLabel: 'Exposição +24 · Sombras +38',
    fxLabel: 'Halo Blur Suave',
    color: {
      preset: 'Noturno Boost 4K',
      brightness: 14,
      contrast: 18,
      saturation: 16,
      exposure: 24,
      shadows: 38,
      highlights: -10,
      sharpness: 32,
      vignette: 18,
    },
    fx: {
      fxType: 'halo-blur',
      intensity: 28,
      speed: 35,
      range: 55,
    },
  },
  {
    id: 'smart-eclipse-cinema',
    name: 'Eclipse Roxo & Ouro',
    category: 'Cinema',
    badge: 'Assinatura Eclipse',
    description: 'Look cinematográfico em roxo profundo nas sombras e dourado metálico nos destaques.',
    targetStyles: ['cinematic', 'dark', 'neutral'],
    lightingLabel: 'Contraste +30 · Vinheta 42',
    fxLabel: 'Vazamento de Luz',
    color: {
      preset: 'Eclipse Roxo & Ouro',
      brightness: 2,
      contrast: 30,
      saturation: 18,
      highlights: 12,
      shadows: -16,
      temperature: 12,
      sharpness: 28,
      vignette: 42,
      hslShadowsHue: 268,
      hslShadowsSat: 44,
      hslHighHue: 38,
      hslHighSat: 46,
    },
    fx: {
      fxType: 'light-leak',
      intensity: 34,
      speed: 45,
      range: 65,
    },
  },
  {
    id: 'smart-sun-recovery',
    name: 'Controle de Luz Solar',
    category: 'Iluminação',
    badge: 'Anti-Estouro',
    description: 'Equilibra vídeos muito claros ou sob sol forte trazendo contraste e cor natural.',
    targetStyles: ['overexposed', 'bright'],
    lightingLabel: 'Exposição -18 · Luzes -38',
    fxLabel: 'Vinheta Dramática',
    color: {
      preset: 'Controle de Luz Solar',
      brightness: -8,
      contrast: 22,
      saturation: 18,
      exposure: -18,
      highlights: -38,
      shadows: 14,
      sharpness: 26,
      vignette: 22,
    },
  },
  {
    id: 'smart-golden-portrait',
    name: 'Retrato Pele Dourada',
    category: 'Retrato',
    badge: 'Tom de Pele Natural',
    description: 'Iluminação suave com brilho quente equilibrado ideal para vlogs e rostos.',
    targetStyles: ['warm', 'portrait', 'neutral'],
    lightingLabel: 'Luzes -12 · Sombras +18',
    fxLabel: 'Contorno Suave',
    color: {
      preset: 'Retrato Pele Dourada',
      brightness: 8,
      contrast: 12,
      saturation: 14,
      highlights: -12,
      shadows: 18,
      temperature: 18,
      sharpness: 18,
      hslHighHue: 36,
      hslHighSat: 24,
    },
    fx: {
      fxType: 'body-glow',
      intensity: 24,
      speed: 40,
      range: 50,
    },
  },
  {
    id: 'smart-cyber-neon',
    name: 'Cyber Neon Urbano',
    category: 'Estilizado',
    badge: 'Edits & Games',
    description: 'Realça luzes frias, contraste alto e raios neon para edits noturnos e highlights.',
    targetStyles: ['cool', 'dark', 'action'],
    lightingLabel: 'Contraste +34 · Saturação +38',
    fxLabel: 'Raios Neon',
    color: {
      preset: 'Cyber Neon Urbano',
      brightness: 0,
      contrast: 34,
      saturation: 38,
      hue: -12,
      temperature: -22,
      sharpness: 38,
      vignette: 32,
      hslShadowsHue: 205,
      hslShadowsSat: 48,
      hslHighHue: 280,
      hslHighSat: 36,
    },
    fx: {
      fxType: 'neon-rays',
      intensity: 42,
      speed: 60,
      range: 70,
    },
  },
  {
    id: 'smart-action-hdr',
    name: 'Esporte & Ação HDR',
    category: 'Dinâmico',
    badge: 'Alta Definição',
    description: 'Máxima nitidez, micro-contraste e impacto visual para cenas de movimento rápido.',
    targetStyles: ['action', 'low-contrast', 'neutral'],
    lightingLabel: 'Nitidez +55 · Contraste +36',
    fxLabel: 'Zoom Pulsante',
    color: {
      preset: 'Esporte & Ação HDR',
      brightness: 4,
      contrast: 36,
      saturation: 28,
      highlights: -14,
      shadows: 24,
      sharpness: 55,
      vignette: 24,
    },
    fx: {
      fxType: 'zoom-pulse',
      intensity: 32,
      speed: 65,
      range: 60,
    },
  },
  {
    id: 'smart-vibrant-pop',
    name: 'Vibrante Anime Pop',
    category: 'Cor & Brilho',
    badge: 'Cores Vivas',
    description: 'Cores intensas e luminosas para edits de anime, viagens e clipes musicais.',
    targetStyles: ['vibrant', 'bright', 'neutral'],
    lightingLabel: 'Saturação +46 · Brilho +10',
    fxLabel: 'Brilho Estrela',
    color: {
      preset: 'Vibrante Anime Pop',
      brightness: 10,
      contrast: 24,
      saturation: 46,
      highlights: 16,
      shadows: 14,
      sharpness: 36,
    },
    fx: {
      fxType: 'sparkle',
      intensity: 35,
      speed: 50,
      range: 55,
    },
  },
  {
    id: 'smart-retro-film',
    name: 'Película Retrô 90s',
    category: 'Vintage',
    badge: 'Estilo Filme',
    description: 'Textura orgânica de filme analógico com grão suave e tons quentes nostálgicos.',
    targetStyles: ['retro', 'warm', 'overexposed'],
    lightingLabel: 'Grão 32 · Temperatura +20',
    fxLabel: 'VHS Retro',
    color: {
      preset: 'Película Retrô 90s',
      brightness: 4,
      contrast: 16,
      saturation: -12,
      temperature: 20,
      vignette: 34,
      grain: 32,
      hslShadowsHue: 45,
      hslShadowsSat: 20,
    },
    fx: {
      fxType: 'vhs-retro',
      intensity: 36,
      speed: 45,
      range: 50,
    },
  },
];

export function analyzeVisualDrawable(
  drawable: HTMLVideoElement | HTMLImageElement | null | undefined,
  fallbackLabel = ''
): SmartVideoAnalysis {
  let avgLuma = 115;
  let contrast = 42;
  let saturation = 44;
  let warmth = 4;
  let motionScore = 38;

  try {
    if (drawable) {
      const hasPixels =
        drawable instanceof HTMLVideoElement
          ? drawable.readyState >= 2 && drawable.videoWidth > 0
          : drawable.complete && drawable.naturalWidth > 0;

      if (hasPixels) {
        const w = 64;
        const h = 64;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(drawable, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h).data;
          let sumLuma = 0;
          let sumSat = 0;
          let sumWarm = 0;
          let sumEdge = 0;
          const lumas: number[] = [];

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const l = 0.299 * r + 0.587 * g + 0.114 * b;
            lumas.push(l);
            sumLuma += l;
            const mx = Math.max(r, g, b);
            const mn = Math.min(r, g, b);
            sumSat += mx === 0 ? 0 : ((mx - mn) / mx) * 100;
            sumWarm += (r - b) / 2.55;
            if (i >= 4) {
              sumEdge += Math.abs(l - lumas[lumas.length - 2]);
            }
          }

          const n = Math.max(1, lumas.length);
          avgLuma = Math.round(sumLuma / n);
          saturation = Math.round(sumSat / n);
          warmth = Math.round(sumWarm / n);
          motionScore = Math.min(100, Math.round((sumEdge / n) * 2.2));

          let variance = 0;
          for (const l of lumas) {
            variance += (l - avgLuma) * (l - avgLuma);
          }
          const stdDev = Math.sqrt(variance / n);
          contrast = Math.min(100, Math.round((stdDev / 78) * 100));
        }
      }
    }
  } catch {
    // fallback defaults
  }

  let styleTag = 'Equilibrado / Cinema';
  let summary = 'Exposição balanceada — ideal para looks cinematográficos com contraste rico.';
  const recs: string[] = [];

  if (avgLuma < 80) {
    styleTag = 'Cena Escura / Noturna';
    summary = 'Baixa luminosidade detectada. Recomendamos levantar sombras e aplicar realce neon ou nitidez 4K.';
    recs.push('smart-night-boost', 'smart-cyber-neon', 'smart-eclipse-cinema');
  } else if (avgLuma > 175) {
    styleTag = 'Alta Luz / Superexposto';
    summary = 'Cena muito clara detectada. Recomendamos recuperar destaques e equilibrar exposição.';
    recs.push('smart-sun-recovery', 'smart-golden-portrait', 'smart-retro-film');
  } else if (warmth > 14) {
    styleTag = 'Tom Quente / Retrato';
    summary = 'Iluminação quente detectada. Realces dourados e pele suave combinam com esta cena.';
    recs.push('smart-golden-portrait', 'smart-eclipse-cinema', 'smart-retro-film');
  } else if (warmth < -12) {
    styleTag = 'Tom Frio / Urbano';
    summary = 'Atmosfera fria detectada. Ideal para estética Cyber Neon ou Cinema Roxo & Ouro.';
    recs.push('smart-cyber-neon', 'smart-eclipse-cinema', 'smart-action-hdr');
  } else if (saturation > 55) {
    styleTag = 'Cores Vibrantes';
    summary = 'Cena rica em cor! Recomendamos realçar vivacidade ou contraste cinematográfico.';
    recs.push('smart-vibrant-pop', 'smart-action-hdr', 'smart-eclipse-cinema');
  } else if (motionScore > 46 || contrast < 32) {
    styleTag = 'Ação / Dinâmico';
    summary = `Detalhe de textura alto (${fallbackLabel || 'clipe'}). Ideal para HDR nítido e impacto visual.`;
    recs.push('smart-action-hdr', 'smart-eclipse-cinema', 'smart-vibrant-pop');
  } else {
    recs.push('smart-eclipse-cinema', 'smart-golden-portrait', 'smart-action-hdr');
  }

  return {
    styleTag,
    summary,
    avgLuma,
    contrast,
    saturation,
    warmth,
    motionScore,
    recommendedPresetIds: recs,
  };
}
