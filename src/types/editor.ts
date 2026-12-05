export type AspectRatioId = '9:16' | '16:9' | '1:1' | '4:5' | '2.35:1';

export interface AspectRatioSpec {
  id: AspectRatioId;
  label: string;
  subtitle: string;
  width: number;
  height: number;
}

export type TrackType = 'main' | 'overlay' | 'text' | 'fx' | 'audio' | 'visualizer';

export type BlendMode = 'normal' | 'lighten' | 'screen' | 'multiply' | 'overlay' | 'difference';

export type EasingType = 'linear' | 'ease-in' | 'ease-out' | 'bounce';

export interface KeyframeValue {
  x?: number; // -100 to 100 (% of canvas)
  y?: number; // -100 to 100 (% of canvas)
  scale?: number; // 0.1 to 5
  rotation?: number; // -360 to 360 deg
  opacity?: number; // 0 to 100
  intensity?: number; // 0 to 100
  maskX?: number; // -50 to 50
  maskY?: number; // -50 to 50
  maskScale?: number; // 0.2 to 2.0
  maskRotation?: number; // -180 to 180
  maskFeather?: number; // 0 to 50
  maskOpacity?: number; // 0 to 100
}

export interface Keyframe {
  id: string;
  time: number; // local seconds inside clip (0 to clip.duration)
  easing: EasingType;
  values: KeyframeValue;
}

export interface SpeedPoint {
  t: number; // 0 to 1 normalized clip position
  speed: number; // 0.1 to 8.0
}

export type SpeedPresetId =
  | 'normal'
  | 'custom'
  | 'montage'
  | 'hero'
  | 'bullet'
  | 'jump-cut'
  | 'flash-in'
  | 'flash-out'
  | 'pulse';

export interface SpeedConfig {
  mode: 'normal' | 'curve';
  rate: number; // 0.1 to 10
  preservePitch: boolean;
  smoothSlowMo: boolean; // Optical flow / frame blending
  curvePreset: SpeedPresetId;
  curvePoints: SpeedPoint[];
}

export interface CropConfig {
  top: number; // 0 to 45 (%)
  bottom: number;
  left: number;
  right: number;
}

export type MaskShape =
  | 'none'
  | 'rectangle'
  | 'ellipse'
  | 'circle'
  | 'linear'
  | 'mirror'
  | 'split'
  | 'heart'
  | 'star'
  | 'polygon'
  | 'filmstrip';

export type MaskAnimPreset =
  | 'none'
  | 'reveal-circle'
  | 'wipe-curtain'
  | 'pulse-beat'
  | 'diagonal-sweep';

export interface MaskConfig {
  shape: MaskShape;
  feather: number; // 0 to 50
  scale: number; // 0.2 to 2.0
  scaleY?: number; // 0.2 to 2.0 (defaults to scale)
  x: number; // -50 to 50
  y: number; // -50 to 50
  rotation: number; // -180 to 180
  invert: boolean;
  opacity?: number; // 0 to 100 (defaults to 100)
  sides?: number; // 3 to 12 for polygon
  customPoints?: { x: number; y: number }[];
  animPreset?: MaskAnimPreset;
}

export interface ChromaKeyConfig {
  enabled: boolean;
  color: string; // hex #00ff00
  intensity: number; // 0 to 100
  feather: number; // 0 to 100
  autoRemoveBg: boolean;
}

export interface ColorGradingConfig {
  preset: string;
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  exposure: number; // -100 to 100
  sharpness: number; // 0 to 100
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  temperature: number; // -100 to 100
  hue: number; // -180 to 180
  vignette: number; // 0 to 100
  grain: number; // 0 to 100
  hslShadowsHue: number; // 0 to 360
  hslShadowsSat: number; // 0 to 100
  hslMidHue: number;
  hslMidSat: number;
  hslHighHue: number;
  hslHighSat: number;
}

export type TextInAnim =
  | 'none'
  | 'typewriter'
  | 'word-by-word'
  | 'zoom-pop'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'spin-expand'
  | 'bounce'
  | 'blur-in'
  | 'glitch-neon'
  | 'elastic-drop'
  | 'wave';

export type TextOutAnim =
  | 'none'
  | 'fade-out'
  | 'zoom-out'
  | 'slide-out'
  | 'shrink'
  | 'glitch-out'
  | 'dissolve';

export type TextLoopAnim =
  | 'none'
  | 'beat-pulse'
  | 'float'
  | 'shake'
  | 'neon-rainbow'
  | 'continuous-wave'
  | 'smooth-spin';

export interface TextConfig {
  content: string;
  fontId: string;
  fontFamily: string;
  fontSize: number; // 14 to 140
  bold: boolean;
  italic: boolean;
  color: string;
  useGradient: boolean;
  gradientFrom: string;
  gradientTo: string;
  strokeColor: string;
  strokeWidth: number; // 0 to 16
  shadowColor: string;
  shadowBlur: number; // 0 to 40
  glowColor: string;
  glowIntensity: number; // 0 to 100
  bgColor: string;
  bgOpacity: number; // 0 to 100
  bgRadius: number; // 0 to 30
  curvature: number; // -100 to 100
  letterSpacing: number; // -5 to 30
  lineHeight: number; // 0.8 to 2.2
  captionMode: boolean; // TikTok word-by-word highlight
  captionHighlightColor: string;
  animIn: TextInAnim;
  animInDuration: number; // 0.1 to 5.0
  animOut: TextOutAnim;
  animOutDuration: number; // 0.1 to 5.0
  animLoop: TextLoopAnim;
  animLoopSpeed: number; // 0.1 to 5.0
}

export type VoiceEffectId =
  | 'normal'
  | 'deep'
  | 'chipmunk'
  | 'robot'
  | 'echo'
  | 'megaphone'
  | 'reverb'
  | 'bass-boost';

export interface VolumeSegment {
  id: string;
  startTime: number; // local seconds inside clip
  endTime: number; // local seconds inside clip
  volume: number; // 0 to 200 (%)
}

export interface AudioConfig {
  volume: number; // 0 to 200
  fadeIn: number; // 0 to 5s
  fadeOut: number; // 0 to 5s
  noiseReducer: boolean;
  noiseThreshold?: number; // 0 to 100
  voiceEffect: VoiceEffectId;
  surround8D: boolean;
  muted: boolean;
  syncOffset?: number; // -5 to 5s
  volumeSegments?: VolumeSegment[];
}

export type TransitionType =
  | 'none'
  | 'dissolve'
  | 'fade-black'
  | 'flash-white'
  | 'wipe-left'
  | 'wipe-right'
  | 'wipe-up'
  | 'wipe-down'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'split-h'
  | 'split-v'
  | 'zoom-in'
  | 'zoom-out'
  | 'whip-pan'
  | 'spin-3d'
  | 'shake'
  | 'tilt'
  | 'rgb-split'
  | 'glitch'
  | 'pixelate'
  | 'liquid-wave'
  | 'paper-tear'
  | 'star-flash'
  | 'circle'
  | 'heart'
  | 'diamond'
  | 'blinds'
  | 'light-leak'
  | 'film-burn';

export interface TransitionConfig {
  type: TransitionType;
  duration: number; // 0.1 to 3.0
}

export type FxType =
  | 'camera-shake'
  | 'flash-beat'
  | 'zoom-pulse'
  | 'rgb-split'
  | 'glitch'
  | 'vhs-retro'
  | 'old-tv'
  | 'neon-rays'
  | 'body-glow'
  | 'halo-blur'
  | 'motion-blur'
  | 'dramatic-vignette'
  | 'light-leak'
  | 'film-grain'
  | 'sparkle'
  | 'kaleidoscope';

export interface FxConfig {
  fxType: FxType;
  intensity: number; // 0 to 100
  speed: number; // 0 to 100
  range: number; // 0 to 100
}

export interface VisualizerConfig {
  style: 'bars' | 'circular' | 'wave';
  colorPrimary: string;
  colorSecondary: string;
  barCount: number;
  sensitivity: number; // 0.5 to 2.5
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'audio' | 'sticker' | 'background';
  mimeType: string;
  duration: number; // seconds (images default to 5s)
  width?: number;
  height?: number;
  thumbnailUrl?: string;
  waveform?: number[]; // normalized 0..1 peaks
  beats?: number[]; // timestamps in seconds relative to audio start
  bgStyle?: string; // for built-in backgrounds
  stickerSvgId?: string; // for built-in gamer stickers
}

export interface Clip {
  id: string;
  trackType: TrackType;
  assetId?: string;
  name: string;
  startTime: number; // timeline start in seconds
  duration: number; // timeline duration in seconds
  sourceStart: number; // trim in-point inside source media (seconds)
  sourceDuration: number; // total source media duration
  reversed: boolean;
  stabilized: boolean;
  flipH: boolean;
  flipV: boolean;
  rotate90: number; // 0, 90, 180, 270
  crop: CropConfig;
  x: number; // -100 to 100 (%)
  y: number; // -100 to 100 (%)
  scale: number; // 0.1 to 5
  rotation: number; // -360 to 360
  opacity: number; // 0 to 100
  blendMode: BlendMode;
  keyframes: Keyframe[];
  speed: SpeedConfig;
  chromaKey: ChromaKeyConfig;
  mask: MaskConfig;
  color: ColorGradingConfig;
  audio: AudioConfig;
  transitionIn?: TransitionConfig;
  text?: TextConfig;
  fx?: FxConfig;
  visualizer?: VisualizerConfig;
  beatMarkers: number[]; // local seconds
}

export interface Project {
  id: string;
  name: string;
  aspectRatio: AspectRatioId;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl?: string;
  clips: Clip[];
  globalBeatMarkers: number[]; // timeline seconds
  teleprompterText: string;
}

export interface CustomFont {
  id: string;
  name: string;
  fontFamily: string;
  dataUrl: string;
}

export interface CustomPreset {
  id: string;
  name: string;
  createdAt: number;
  color: ColorGradingConfig;
  fx?: FxConfig;
  textFontId?: string;
  textColor?: string;
  textGlowColor?: string;
  description?: string;
  lightingSummary?: string;
}

export interface SmartVideoAnalysis {
  styleTag: string;
  summary: string;
  avgLuma: number;
  contrast: number;
  saturation: number;
  warmth: number;
  motionScore: number;
  recommendedPresetIds: string[];
}

export interface SmartPresetSpec {
  id: string;
  name: string;
  category: string;
  description: string;
  badge: string;
  targetStyles: string[];
  color: Partial<ColorGradingConfig>;
  fx?: FxConfig;
  lightingLabel: string;
  fxLabel: string;
}

export type CollabRole = 'owner' | 'editor' | 'viewer';

export interface CollabParticipant {
  id: string;
  name: string;
  role: CollabRole;
  color: string;
  online: boolean;
  joinedAt: number;
  lastSeenAt: number;
  cursorTime?: number;
}

export interface CollabInvite {
  token: string;
  projectId: string;
  projectName: string;
  guestLabel: string;
  role: 'editor' | 'viewer';
  requiresApproval: boolean;
  status: 'active' | 'revoked';
  createdAt: number;
  createdBy: string;
  usesCount: number;
}

export interface CollabAccessRequest {
  id: string;
  token: string;
  projectId: string;
  participantId: string;
  participantName: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: number;
}

export interface CollabHistoryEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  timestamp: number;
}

export interface CollabReport {
  id: string;
  projectId: string;
  projectName: string;
  reporterName: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: number;
}

export interface FeatureFlags {
  smartPresetsEnabled: boolean;
  animatedMasksEnabled: boolean;
  advancedAudioEnabled: boolean;
  collaborationEnabled: boolean;
  export4KEnabled: boolean;
  maintenanceMode: boolean;
}

export type ExportResolution = '480p' | '720p' | '1080p' | '1440p' | '2160p';
export type ExportFps = 24 | 30 | 50 | 60;
export type ExportBitrateTier = 'low' | 'recommended' | 'high' | 'ultra';

export interface ExportSettings {
  resolution: ExportResolution;
  fps: ExportFps;
  bitrateTier: ExportBitrateTier;
  enhanceSharpness4K: boolean;
}

export interface AdminAnnouncement {
  id: string;
  title: string;
  message: string;
  kind: 'aviso' | 'novidade';
  createdAt: number;
  active: boolean;
}

export interface AdminExclusivePreset {
  id: string;
  name: string;
  description: string;
  badge: string;
  ratio: AspectRatioId;
  color: ColorGradingConfig;
  createdAt: number;
  active: boolean;
}

export interface AdminSiteConfig {
  officialAdmBadge: boolean;
  announcements: AdminAnnouncement[];
  exclusivePresets: AdminExclusivePreset[];
}

