import {
  AspectRatioSpec,
  ColorGradingConfig,
  FxType,
  MaskShape,
  SpeedConfig,
  SpeedPoint,
  SpeedPresetId,
  TextInAnim,
  TextLoopAnim,
  TextOutAnim,
  TransitionType,
} from '../types/editor';

export const ASPECT_RATIOS: AspectRatioSpec[] = [
  { id: '9:16', label: '9:16', subtitle: 'TikTok / Reels', width: 1080, height: 1920 },
  { id: '16:9', label: '16:9', subtitle: 'YouTube', width: 1920, height: 1080 },
  { id: '1:1', label: '1:1', subtitle: 'Quadrado', width: 1080, height: 1080 },
  { id: '4:5', label: '4:5', subtitle: 'Feed / Insta', width: 1080, height: 1350 },
  { id: '2.35:1', label: '2.35:1', subtitle: 'Cinema', width: 1920, height: 817 },
];

export interface FontSpec {
  id: string;
  name: string;
  category: 'Destaques' | 'Impacto' | 'Display' | 'Gamer' | 'Caligrafia' | 'Editorial';
  fontFamily: string;
  weight?: string;
  style?: string;
}

export const BUILTIN_FONTS: FontSpec[] = [
  // 5 Required Highlights
  { id: 'arial-narrow', name: 'Arial Narrow', category: 'Destaques', fontFamily: '"Barlow Condensed", "Arial Narrow", sans-serif', weight: '700' },
  { id: 'thisappeal', name: 'Thisappeal', category: 'Destaques', fontFamily: '"Montserrat", sans-serif', weight: '900' },
  { id: 'carloserr', name: 'Carloser', category: 'Destaques', fontFamily: '"Cinzel", serif', weight: '700' },
  { id: 'trilha-estelar', name: 'Trilha Estelar', category: 'Destaques', fontFamily: '"Great Vibes", cursive', weight: '400' },
  { id: 'italiano', name: 'Italiano / Italic', category: 'Destaques', fontFamily: '"Playfair Display", serif', weight: '700', style: 'italic' },

  // 30 CapCut Standard/Pro Fonts
  { id: 'montserrat-black', name: 'Montserrat Black', category: 'Impacto', fontFamily: '"Montserrat", sans-serif', weight: '900' },
  { id: 'anton', name: 'Anton', category: 'Impacto', fontFamily: '"Anton", sans-serif', weight: '400' },
  { id: 'bebas-neue', name: 'Bebas Neue', category: 'Impacto', fontFamily: '"Bebas Neue", sans-serif', weight: '400' },
  { id: 'oswald', name: 'Oswald', category: 'Impacto', fontFamily: '"Oswald", sans-serif', weight: '700' },
  { id: 'barlow-condensed', name: 'Barlow Condensed', category: 'Impacto', fontFamily: '"Barlow Condensed", sans-serif', weight: '700' },
  { id: 'archivo-black', name: 'Archivo Black', category: 'Impacto', fontFamily: '"Archivo Black", sans-serif', weight: '400' },
  { id: 'poppins-bold', name: 'Poppins Bold', category: 'Display', fontFamily: '"Poppins", sans-serif', weight: '800' },
  { id: 'rubik', name: 'Rubik', category: 'Display', fontFamily: '"Rubik", sans-serif', weight: '800' },
  { id: 'work-sans', name: 'Work Sans', category: 'Display', fontFamily: '"Work Sans", sans-serif', weight: '800' },
  { id: 'league-spartan', name: 'League Spartan', category: 'Display', fontFamily: '"League Spartan", sans-serif', weight: '800' },
  { id: 'cooper-black', name: 'Cooper Black', category: 'Display', fontFamily: '"Shrikhand", cursive', weight: '400' },
  { id: 'impact', name: 'Impact', category: 'Impacto', fontFamily: 'Impact, "Anton", sans-serif', weight: '400' },
  { id: 'bungee', name: 'Bungee', category: 'Display', fontFamily: '"Bungee", sans-serif', weight: '400' },
  { id: 'righteous', name: 'Righteous', category: 'Display', fontFamily: '"Righteous", sans-serif', weight: '400' },
  { id: 'press-start', name: 'Press Start 2P', category: 'Gamer', fontFamily: '"Press Start 2P", monospace', weight: '400' },
  { id: 'orbitron', name: 'Orbitron', category: 'Gamer', fontFamily: '"Orbitron", sans-serif', weight: '800' },
  { id: 'audiowide', name: 'Audiowide', category: 'Gamer', fontFamily: '"Audiowide", sans-serif', weight: '400' },
  { id: 'russo-one', name: 'Russo One', category: 'Gamer', fontFamily: '"Russo One", sans-serif', weight: '400' },
  { id: 'teko', name: 'Teko', category: 'Impacto', fontFamily: '"Teko", sans-serif', weight: '700' },
  { id: 'fjalla-one', name: 'Fjalla One', category: 'Impacto', fontFamily: '"Fjalla One", sans-serif', weight: '400' },
  { id: 'pacifico', name: 'Pacifico', category: 'Caligrafia', fontFamily: '"Pacifico", cursive', weight: '400' },
  { id: 'dancing-script', name: 'Dancing Script', category: 'Caligrafia', fontFamily: '"Dancing Script", cursive', weight: '700' },
  { id: 'lobster', name: 'Lobster', category: 'Caligrafia', fontFamily: '"Lobster", cursive', weight: '400' },
  { id: 'caveat', name: 'Caveat', category: 'Caligrafia', fontFamily: '"Caveat", cursive', weight: '700' },
  { id: 'permanent-marker', name: 'Permanent Marker', category: 'Caligrafia', fontFamily: '"Permanent Marker", cursive', weight: '400' },
  { id: 'satisfy', name: 'Satisfy', category: 'Caligrafia', fontFamily: '"Satisfy", cursive', weight: '400' },
  { id: 'sacramento', name: 'Sacramento', category: 'Caligrafia', fontFamily: '"Sacramento", cursive', weight: '400' },
  { id: 'cinzel', name: 'Cinzel', category: 'Editorial', fontFamily: '"Cinzel", serif', weight: '800' },
  { id: 'playfair', name: 'Playfair Display', category: 'Editorial', fontFamily: '"Playfair Display", serif', weight: '700' },
  { id: 'cormorant', name: 'Cormorant Garamond', category: 'Editorial', fontFamily: '"Cormorant Garamond", serif', weight: '700' },
];

export const TEXT_IN_ANIMS: { id: TextInAnim; label: string }[] = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'typewriter', label: 'Máquina de Escrever' },
  { id: 'word-by-word', label: 'Palavra por Palavra' },
  { id: 'zoom-pop', label: 'Zoom Pop' },
  { id: 'slide-up', label: 'Deslizar Cima' },
  { id: 'slide-down', label: 'Deslizar Baixo' },
  { id: 'slide-left', label: 'Deslizar Esq.' },
  { id: 'slide-right', label: 'Deslizar Dir.' },
  { id: 'spin-expand', label: 'Girar e Expandir' },
  { id: 'bounce', label: 'Quicar (Bounce)' },
  { id: 'blur-in', label: 'Desfoque Nítido' },
  { id: 'glitch-neon', label: 'Glitch Neon' },
  { id: 'elastic-drop', label: 'Queda Elástica' },
  { id: 'wave', label: 'Onda' },
];

export const TEXT_OUT_ANIMS: { id: TextOutAnim; label: string }[] = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'fade-out', label: 'Desaparecer' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'slide-out', label: 'Deslizar' },
  { id: 'shrink', label: 'Encolher' },
  { id: 'glitch-out', label: 'Glitch Out' },
  { id: 'dissolve', label: 'Dissolver' },
];

export const TEXT_LOOP_ANIMS: { id: TextLoopAnim; label: string }[] = [
  { id: 'none', label: 'Nenhum' },
  { id: 'beat-pulse', label: 'Pulso no Ritmo' },
  { id: 'float', label: 'Flutuar' },
  { id: 'shake', label: 'Tremor (Shake)' },
  { id: 'neon-rainbow', label: 'Arco-íris Neon' },
  { id: 'continuous-wave', label: 'Onda Contínua' },
  { id: 'smooth-spin', label: 'Girar Suave' },
];

export const TRANSITIONS_LIBRARY: { id: TransitionType; label: string; category: string }[] = [
  { id: 'none', label: 'Corte Seco', category: 'Básico' },
  { id: 'dissolve', label: 'Dissolver (Mix)', category: 'Básico' },
  { id: 'fade-black', label: 'Fade Preto', category: 'Básico' },
  { id: 'flash-white', label: 'Flash Branco', category: 'Luz' },
  { id: 'wipe-left', label: 'Limpar Esq.', category: 'Limpar' },
  { id: 'wipe-right', label: 'Limpar Dir.', category: 'Limpar' },
  { id: 'wipe-up', label: 'Limpar Cima', category: 'Limpar' },
  { id: 'wipe-down', label: 'Limpar Baixo', category: 'Limpar' },
  { id: 'slide-left', label: 'Empurrar Esq.', category: 'Movimento' },
  { id: 'slide-right', label: 'Empurrar Dir.', category: 'Movimento' },
  { id: 'slide-up', label: 'Empurrar Cima', category: 'Movimento' },
  { id: 'slide-down', label: 'Empurrar Baixo', category: 'Movimento' },
  { id: 'split-h', label: 'Dividir Horiz.', category: 'Limpar' },
  { id: 'split-v', label: 'Dividir Vert.', category: 'Limpar' },
  { id: 'zoom-in', label: 'Zoom In', category: 'Câmera' },
  { id: 'zoom-out', label: 'Zoom Out', category: 'Câmera' },
  { id: 'whip-pan', label: 'Whip Pan (Desfoque)', category: 'Câmera' },
  { id: 'spin-3d', label: 'Giro 3D (Spin)', category: 'Câmera' },
  { id: 'shake', label: 'Terremoto (Shake)', category: 'Câmera' },
  { id: 'tilt', label: 'Inclinação', category: 'Câmera' },
  { id: 'rgb-split', label: 'Aberração Cromática', category: 'Glitch' },
  { id: 'glitch', label: 'Glitch Digital', category: 'Glitch' },
  { id: 'pixelate', label: 'Pixelar', category: 'Glitch' },
  { id: 'liquid-wave', label: 'Onda Líquida', category: 'Glitch' },
  { id: 'paper-tear', label: 'Rasgo de Papel', category: 'Forma' },
  { id: 'star-flash', label: 'Flash Estrela', category: 'Luz' },
  { id: 'circle', label: 'Círculo', category: 'Forma' },
  { id: 'heart', label: 'Coração', category: 'Forma' },
  { id: 'diamond', label: 'Diamante', category: 'Forma' },
  { id: 'blinds', label: 'Persiana', category: 'Forma' },
  { id: 'light-leak', label: 'Vazamento de Luz', category: 'Luz' },
  { id: 'film-burn', label: 'Queima de Filme', category: 'Luz' },
];

export const FX_LIBRARY: { id: FxType; label: string; category: string }[] = [
  { id: 'camera-shake', label: 'Camera Shake (Terremoto)', category: 'Movimento' },
  { id: 'flash-beat', label: 'Flash Batida', category: 'Luz' },
  { id: 'zoom-pulse', label: 'Zoom Pulsante', category: 'Movimento' },
  { id: 'rgb-split', label: 'Aberração Cromática', category: 'Glitch' },
  { id: 'glitch', label: 'Glitch Digital', category: 'Glitch' },
  { id: 'vhs-retro', label: 'VHS Retro', category: 'Retro' },
  { id: 'old-tv', label: 'TV Antiga', category: 'Retro' },
  { id: 'neon-rays', label: 'Raios Neon', category: 'Luz' },
  { id: 'body-glow', label: 'Contorno Brilhante', category: 'Corpo' },
  { id: 'halo-blur', label: 'Halo Blur', category: 'Luz' },
  { id: 'motion-blur', label: 'Desfoque Movimento', category: 'Movimento' },
  { id: 'dramatic-vignette', label: 'Vinheta Dramática', category: 'Cinema' },
  { id: 'light-leak', label: 'Vazamento de Luz', category: 'Luz' },
  { id: 'film-grain', label: 'Poeira / Grão Filme', category: 'Retro' },
  { id: 'sparkle', label: 'Brilho Estrela', category: 'Luz' },
  { id: 'kaleidoscope', label: 'Caleidoscópio', category: 'Distorção' },
];

export const SPEED_CURVE_PRESETS: Record<SpeedPresetId, { label: string; points: SpeedPoint[] }> = {
  normal: {
    label: 'Normal',
    points: [
      { t: 0, speed: 1 },
      { t: 0.25, speed: 1 },
      { t: 0.5, speed: 1 },
      { t: 0.75, speed: 1 },
      { t: 1, speed: 1 },
    ],
  },
  custom: {
    label: 'Personalizada',
    points: [
      { t: 0, speed: 1 },
      { t: 0.25, speed: 2.2 },
      { t: 0.5, speed: 0.5 },
      { t: 0.75, speed: 2.5 },
      { t: 1, speed: 1 },
    ],
  },
  montage: {
    label: 'Montagem',
    points: [
      { t: 0, speed: 0.6 },
      { t: 0.2, speed: 3.5 },
      { t: 0.5, speed: 0.45 },
      { t: 0.8, speed: 3.2 },
      { t: 1, speed: 0.8 },
    ],
  },
  hero: {
    label: 'Herói',
    points: [
      { t: 0, speed: 2.4 },
      { t: 0.3, speed: 2.4 },
      { t: 0.5, speed: 0.3 },
      { t: 0.7, speed: 2.4 },
      { t: 1, speed: 2.4 },
    ],
  },
  bullet: {
    label: 'Bullet',
    points: [
      { t: 0, speed: 4.5 },
      { t: 0.25, speed: 4.5 },
      { t: 0.45, speed: 0.25 },
      { t: 0.75, speed: 0.25 },
      { t: 1, speed: 4.0 },
    ],
  },
  'jump-cut': {
    label: 'Jump Cut',
    points: [
      { t: 0, speed: 0.8 },
      { t: 0.24, speed: 0.8 },
      { t: 0.32, speed: 4.5 },
      { t: 0.66, speed: 4.5 },
      { t: 0.75, speed: 0.7 },
      { t: 1, speed: 0.7 },
    ],
  },
  'flash-in': {
    label: 'Flash In',
    points: [
      { t: 0, speed: 4.8 },
      { t: 0.35, speed: 1.0 },
      { t: 1, speed: 1.0 },
    ],
  },
  'flash-out': {
    label: 'Flash Out',
    points: [
      { t: 0, speed: 1.0 },
      { t: 0.65, speed: 1.0 },
      { t: 1, speed: 4.8 },
    ],
  },
  pulse: {
    label: 'Pulso',
    points: [
      { t: 0, speed: 0.6 },
      { t: 0.2, speed: 3.2 },
      { t: 0.4, speed: 0.5 },
      { t: 0.6, speed: 3.2 },
      { t: 0.8, speed: 0.5 },
      { t: 1, speed: 3.2 },
    ],
  },
};

export const MASK_SHAPES: { id: MaskShape; label: string }[] = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'rectangle', label: 'Retângulo' },
  { id: 'ellipse', label: 'Elipse' },
  { id: 'circle', label: 'Círculo' },
  { id: 'linear', label: 'Linear' },
  { id: 'mirror', label: 'Espelho' },
  { id: 'split', label: 'Dividir Tela' },
  { id: 'heart', label: 'Coração' },
  { id: 'star', label: 'Estrela' },
  { id: 'polygon', label: 'Polígono' },
  { id: 'filmstrip', label: 'Película' },
];

export const DEFAULT_COLOR_GRADING: ColorGradingConfig = {
  preset: 'Normal',
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  sharpness: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  hue: 0,
  vignette: 0,
  grain: 0,
  hslShadowsHue: 200,
  hslShadowsSat: 0,
  hslMidHue: 180,
  hslMidSat: 0,
  hslHighHue: 40,
  hslHighSat: 0,
};

export const COLOR_FILTER_PRESETS: { name: string; patch: Partial<ColorGradingConfig> }[] = [
  { name: 'Normal', patch: { ...DEFAULT_COLOR_GRADING } },
  {
    name: 'Cyberpunk',
    patch: { contrast: 28, saturation: 35, hue: -18, temperature: -25, vignette: 35, hslShadowsHue: 270, hslShadowsSat: 45, hslHighHue: 185, hslHighSat: 40 },
  },
  {
    name: 'Anime Vibrante',
    patch: { brightness: 10, contrast: 22, saturation: 48, sharpness: 35, highlights: 20, shadows: 15 },
  },
  {
    name: 'Sombrio 4K',
    patch: { brightness: -12, contrast: 36, saturation: -18, shadows: -25, sharpness: 40, vignette: 55, grain: 18 },
  },
  {
    name: 'Teal & Orange',
    patch: { contrast: 20, saturation: 18, temperature: 16, hslShadowsHue: 190, hslShadowsSat: 50, hslHighHue: 30, hslHighSat: 45 },
  },
  {
    name: 'P&B Alto Contraste',
    patch: { saturation: -100, contrast: 45, highlights: 20, shadows: -20, vignette: 30, grain: 22 },
  },
  {
    name: 'HDR',
    patch: { contrast: 30, saturation: 28, sharpness: 55, shadows: 28, highlights: -15 },
  },
];

export const DEFAULT_SPEED_CONFIG: SpeedConfig = {
  mode: 'normal',
  rate: 1,
  preservePitch: true,
  smoothSlowMo: false,
  curvePreset: 'normal',
  curvePoints: SPEED_CURVE_PRESETS.normal.points.map((p) => ({ ...p })),
};

export interface GamerStickerSpec {
  id: string;
  label: string;
  primary: string;
  secondary: string;
  badgeText?: string;
}

export const GAMER_STICKERS: GamerStickerSpec[] = [
  { id: 'gg', label: 'GG Neon', primary: '#F59E0B', secondary: '#9333EA', badgeText: 'GG' },
  { id: 'headshot', label: 'Headshot', primary: '#FF2A5F', secondary: '#FFB800', badgeText: 'HEADSHOT' },
  { id: 'live', label: 'AO VIVO', primary: '#FF2A5F', secondary: '#FFFFFF', badgeText: 'LIVE' },
  { id: 'subscribe', label: 'INSCREVA-SE', primary: '#FF0044', secondary: '#FFFFFF', badgeText: 'INSCREVA-SE' },
  { id: 'crown', label: 'Coroa Rei', primary: '#FFD700', secondary: '#FF8A00' },
  { id: 'fire', label: 'Fogo Edit', primary: '#FF5500', secondary: '#FFD000' },
  { id: 'bolt', label: 'Raio Turbo', primary: '#F59E0B', secondary: '#FFFFFF' },
  { id: 'crosshair', label: 'Mira Pro', primary: '#F59E0B', secondary: '#FF2A5F' },
  { id: 'trophy', label: 'Troféu MVP', primary: '#FFD700', secondary: '#F59E0B', badgeText: 'MVP' },
  { id: 'star', label: 'Estrela Neon', primary: '#9333EA', secondary: '#F59E0B' },
];

export const BUILTIN_BACKGROUNDS: { id: string; label: string; style: string }[] = [
  { id: 'bg-black', label: 'Tela Preta', style: '#000000' },
  { id: 'bg-white', label: 'Tela Branca', style: '#FFFFFF' },
  { id: 'bg-eclipse', label: 'Eclipse Neon', style: 'linear-gradient(135deg, #050508 0%, #171236 50%, #062834 100%)' },
  { id: 'bg-cyber-grid', label: 'Grade Cyber', style: 'radial-gradient(circle at 50% 35%, #1F1240 0%, #050508 75%)' },
  { id: 'bg-cyan-purple', label: 'Gradiente Pro', style: 'linear-gradient(135deg, #F59E0B 0%, #9333EA 100%)' },
];

export const BUILTIN_SFX: { id: string; name: string; duration: number }[] = [
  { id: 'whoosh', name: 'Whoosh Transição', duration: 0.65 },
  { id: 'bass-drop', name: 'Bass Drop 808', duration: 1.4 },
  { id: 'hit', name: 'Impacto / Hit', duration: 0.45 },
  { id: 'pop', name: 'Pop Bolha', duration: 0.25 },
  { id: 'glitch', name: 'Glitch Digital', duration: 0.55 },
  { id: 'riser', name: 'Subida Riser', duration: 1.8 },
  { id: 'click', name: 'Click Mecânico', duration: 0.15 },
  { id: 'snap', name: 'Estalo / Snap', duration: 0.3 },
];
