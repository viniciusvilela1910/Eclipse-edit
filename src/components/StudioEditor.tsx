import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  ChevronDown,
  ChevronLeft,
  Copy,
  Crop,
  Diamond,
  FlipHorizontal,
  FlipVertical,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Plus,
  Redo2,
  RefreshCw,
  Rewind,
  RotateCw,
  Scissors,
  Search,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
  Type,
  Undo2,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  BUILTIN_BACKGROUNDS,
  COLOR_FILTER_PRESETS,
  FX_LIBRARY,
  GAMER_STICKERS,
} from '../data/libraries';
import {
  AspectRatioId,
  AudioConfig,
  Clip,
  CollabAccessRequest,
  CollabHistoryEntry,
  CollabInvite,
  CollabParticipant,
  ColorGradingConfig,
  CustomFont,
  CustomPreset,
  EasingType,
  ExportSettings,
  FeatureFlags,
  FxType,
  MediaAsset,
  Project,
  SmartPresetSpec,
  SpeedConfig,
  TransitionConfig,
  VisualizerConfig,
} from '../types/editor';
import {
  AudioPlaybackController,
  computeBestAudioSyncOffset,
  detectAutoBeats,
  extractAudioFromBlob,
  synthesizeSfxWav,
} from '../utils/audioEngine';
import {
  getClipSourceTimeHelper,
  LoadedMediaMap,
  renderProjectFrame,
  RenderPreviewOverride,
} from '../utils/canvasCompositor';
import {
  ActiveCollabSession,
  CollabSocketClient,
  DEFAULT_FEATURE_FLAGS,
  downloadCollabMedia,
  fetchProjectRoom,
  getOrCreateClientIdentity,
  getStoredOwnerKey,
  publishOrSyncProject,
  sendTelemetryEvent,
  uploadCollabMedia,
} from '../utils/collabClient';
import { runMotionTracking } from '../utils/keyframeEngine';
import {
  createBaseClip,
  createFxClip,
  createTextClip,
  createVisualizerClip,
  enrichMediaMetadata,
  fastPrepareMediaFile,
  getProjectDuration,
  ingestMediaFile,
  recalculateMainTrackSequential,
  uid,
} from '../utils/projectHelpers';
import { analyzeVisualDrawable } from '../utils/smartPresets';
import {
  getCachedMediaRecord,
  getMediaRecord,
  saveMediaRecord,
} from '../utils/storage';
import { AudioPanel } from './AudioPanel';
import { CanvasPreview } from './CanvasPreview';
import { CollaborationModal } from './CollaborationModal';
import { ExportModal } from './ExportModal';
import { SearchToolsModal } from './SearchToolsModal';
import { SpeedAndEffectsPanel } from './SpeedAndEffectsPanel';
import { TextTypographyPanel } from './TextTypographyPanel';
import { Timeline } from './Timeline';
import { TransitionsModal } from './TransitionsModal';

interface StudioEditorProps {
  project: Project;
  initialAssets: Map<string, MediaAsset>;
  customFonts: CustomFont[];
  customPresets: CustomPreset[];
  featureFlags?: FeatureFlags;
  initialCollabSession?: ActiveCollabSession | null;
  onNotifyFlagsUpdated?: (flags: FeatureFlags) => void;
  onChangeProject: (next: Project, recordHistory?: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onBackHome: () => void;
  onRegisterAsset: (asset: MediaAsset, blob?: Blob) => void;
  onImportFont: (file: File) => Promise<void>;
  onSaveCustomPreset: (preset: CustomPreset) => Promise<void>;
}

type BottomToolTab =
  | 'edit'
  | 'audio'
  | 'text'
  | 'fx'
  | 'layer'
  | 'captions'
  | 'filters'
  | 'adjust';

type EditorThemeKey = 'cyan' | 'blue' | 'purple' | 'emerald' | 'rose' | 'gold';

const EDITOR_THEMES: Record<
  EditorThemeKey,
  { label: string; accent: string; accent2: string; onAccent: string }
> = {
  cyan: { label: 'Ciano', accent: '#00E5EE', accent2: '#06B6D4', onAccent: '#04161B' },
  blue: { label: 'Azul', accent: '#38BDF8', accent2: '#2563EB', onAccent: '#031525' },
  purple: { label: 'Roxo', accent: '#A855F7', accent2: '#7C3AED', onAccent: '#FFFFFF' },
  emerald: { label: 'Verde', accent: '#10B981', accent2: '#059669', onAccent: '#031A12' },
  rose: { label: 'Rosa', accent: '#FB7185', accent2: '#E11D48', onAccent: '#FFFFFF' },
  gold: { label: 'Dourado', accent: '#F59E0B', accent2: '#D97706', onAccent: '#09090B' },
};

// Exact CapCut-matching SVG icons
const CapCutGemIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" style={{ fill: 'var(--ed-accent, #00E5EE)' }} aria-hidden="true">
    <path d="M6 3h12l4 6-10 12L2 9l4-6zm1.1 2L4.6 8.8 12 17.7l7.4-8.9L16.9 5H7.1z" />
    <path d="M7.5 6h9l2.4 3.2L12 17.4 5.1 9.2 7.5 6z" opacity="0.85" />
  </svg>
);

const CapCutExpandIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" />
    <path d="M4 9V5a1 1 0 011-1h4M20 15v4a1 1 0 01-1 1h-4" opacity="0.65" />
  </svg>
);

const CapCutPlayOutlineIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
    <polygon points="7,4 20,12 7,20" />
  </svg>
);

const CapCutFilterCirclesIcon: React.FC<{ className?: string }> = ({ className = 'w-[19px] h-[19px]' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
    <circle cx="12" cy="8.5" r="4.5" />
    <circle cx="8.5" cy="14.5" r="4.5" />
    <circle cx="15.5" cy="14.5" r="4.5" />
  </svg>
);

const CapCutStarOutlineIcon: React.FC<{ className?: string }> = ({ className = 'w-[19px] h-[19px]' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true">
    <polygon points="12,3 14.9,8.9 21.4,9.8 16.7,14.4 17.8,20.8 12,17.8 6.2,20.8 7.3,14.4 2.6,9.8 9.1,8.9" />
  </svg>
);

const CapCutLayerPictureIcon: React.FC<{ className?: string }> = ({ className = 'w-[19px] h-[19px]' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="4" width="14" height="14" rx="2.5" />
    <path d="M8 18v1.5A1.5 1.5 0 009.5 21h9a1.5 1.5 0 001.5-1.5v-9A1.5 1.5 0 0018.5 9H18" />
    <path d="M5 15l3.5-3.5 3 3 2-2 4.5 4.5" />
    <circle cx="9.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

const CapCutCaptionsIcon: React.FC<{ className?: string }> = ({ className = 'w-[19px] h-[19px]' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <line x1="7" y1="13" x2="17" y2="13" />
    <line x1="7" y1="16" x2="13" y2="16" />
  </svg>
);

const CapCutTextIcon: React.FC<{ className?: string }> = ({ className = 'w-[19px] h-[19px]' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
    <path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6" />
  </svg>
);

export const StudioEditor: React.FC<StudioEditorProps> = ({
  project,
  initialAssets,
  customFonts,
  customPresets,
  featureFlags = DEFAULT_FEATURE_FLAGS,
  initialCollabSession = null,
  onNotifyFlagsUpdated,
  onChangeProject,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onBackHome,
  onRegisterAsset,
  onImportFont,
  onSaveCustomPreset,
}) => {
  const [assets, setAssets] = useState<Map<string, MediaAsset>>(initialAssets);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [zoom, setZoom] = useState(72);
  const [snapEnabled] = useState(true);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id || null
  );
  const [activeTab, setActiveTab] = useState<BottomToolTab>('edit');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileEditStripOpen, setMobileEditStripOpen] = useState(false);
  const [editSubMode, setEditSubMode] = useState<'actions' | 'speed' | 'transform'>('actions');
  const [adjustSubMode, setAdjustSubMode] = useState<'color' | 'mask' | 'crop'>('color');
  const [keyframeEasing, setKeyframeEasing] = useState<EasingType>('ease-out');

  // Preview states
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
  const [beforeAfterMode, setBeforeAfterMode] = useState(false);
  const [beforeAfterSplit, setBeforeAfterSplit] = useState(0.5);
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [trackingPickMode, setTrackingPickMode] = useState(false);
  const [trackingTargetMode, setTrackingTargetMode] = useState<'clip' | 'mask'>('clip');
  const [trackingTarget, setTrackingTarget] = useState({ x: 0, y: 0 });
  const [isTrackingRunning, setIsTrackingRunning] = useState(false);
  const [showTeleprompter, setShowTeleprompter] = useState(false);

  // Smart Presets live preview state (non-destructive before applying)
  const [smartPreviewSpec, setSmartPreviewSpec] = useState<SmartPresetSpec | null>(null);

  // Real-time Collaboration State
  const [collabSession, setCollabSession] = useState<ActiveCollabSession | null>(initialCollabSession);
  const [showCollabModal, setShowCollabModal] = useState(false);
  const [isStartingCollab, setIsStartingCollab] = useState(false);
  const [collabParticipants, setCollabParticipants] = useState<CollabParticipant[]>([]);
  const [collabInvites, setCollabInvites] = useState<CollabInvite[]>([]);
  const [collabRequests, setCollabRequests] = useState<CollabAccessRequest[]>([]);
  const [collabHistory, setCollabHistory] = useState<CollabHistoryEntry[]>([]);
  const collabSocketRef = useRef<CollabSocketClient | null>(null);
  const isRemoteUpdateRef = useRef(false);

  const [editorTheme, setEditorTheme] = useState<EditorThemeKey>(() => {
    try {
      const saved = localStorage.getItem('eclipse_editor_theme') as EditorThemeKey | null;
      return saved && EDITOR_THEMES[saved] ? saved : 'cyan';
    } catch {
      return 'cyan';
    }
  });
  const activeThemeSpec = EDITOR_THEMES[editorTheme];

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ed-accent', activeThemeSpec.accent);
    root.style.setProperty('--ed-accent-2', activeThemeSpec.accent2);
    root.style.setProperty('--ed-on-accent', activeThemeSpec.onAccent);
    try {
      localStorage.setItem('eclipse_editor_theme', editorTheme);
    } catch {
      // ignore storage error
    }
  }, [editorTheme, activeThemeSpec]);

  // Modals & Quick Menus
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showOrbitMenu, setShowOrbitMenu] = useState(false);
  const [transitionClipId, setTransitionClipId] = useState<string | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    resolution: '1080p',
    fps: 30,
    bitrateTier: 'recommended',
    enhanceSharpness4K: false,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hiddenMediaHostRef = useRef<HTMLDivElement | null>(null);
  const mediaMapRef = useRef<LoadedMediaMap>({
    videos: new Map(),
    images: new Map(),
    audioBuffers: new Map(),
  });
  const audioCtrlRef = useRef<AudioPlaybackController>(new AudioPlaybackController());

  // Live refs for zero-lag requestAnimationFrame playback & async decode redraws
  const projectRef = useRef(project);
  projectRef.current = project;
  const assetsRef = useRef(assets);
  assetsRef.current = assets;
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const addMediaInputRef = useRef<HTMLInputElement>(null);
  const addOverlayInputRef = useRef<HTMLInputElement>(null);
  const addStickerInputRef = useRef<HTMLInputElement>(null);
  const replaceMediaInputRef = useRef<HTMLInputElement>(null);

  const mainClips = useMemo(
    () => project.clips.filter((c) => c.trackType === 'main').sort((a, b) => a.startTime - b.startTime),
    [project.clips]
  );

  const selectedClip = useMemo(() => {
    const found = project.clips.find((c) => c.id === selectedClipId);
    if (found) return found;
    const atPlayhead = mainClips.find(
      (c) => currentTime >= c.startTime && currentTime <= c.startTime + c.duration
    );
    return atPlayhead || mainClips[0] || project.clips[0] || null;
  }, [project.clips, selectedClipId, mainClips, currentTime]);

  const visualFallbackClip = useMemo(() => {
    if (selectedClip && (selectedClip.trackType === 'main' || selectedClip.trackType === 'overlay')) {
      return selectedClip;
    }
    const atPlayhead = mainClips.find(
      (c) => currentTime >= c.startTime && currentTime <= c.startTime + c.duration
    );
    return atPlayhead || mainClips[0] || null;
  }, [selectedClip, mainClips, currentTime]);

  const mainAudioMuted = mainClips.length > 0 && mainClips.every((c) => c.audio.muted);

  const previewOverrideRef = useRef<RenderPreviewOverride | null>(null);
  previewOverrideRef.current = smartPreviewSpec
    ? {
        targetClipId: visualFallbackClip?.id,
        colorPatch: smartPreviewSpec.color,
        fx: smartPreviewSpec.fx,
      }
    : null;

  // Core Canvas Frame Renderer
  const drawFrameAt = useCallback(
    (timeVal: number, syncSeekWhenPaused = true) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const curProj = projectRef.current;
      const curAssets = assetsRef.current;
      const spec = ASPECT_RATIOS.find((r) => r.id === curProj.aspectRatio) || ASPECT_RATIOS[0];
      const scale = Math.min(1, 720 / Math.min(spec.width, spec.height));
      const pw = Math.round(spec.width * scale);
      const ph = Math.round(spec.height * scale);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      for (const clip of curProj.clips) {
        if ((clip.trackType === 'main' || clip.trackType === 'overlay') && clip.assetId) {
          const asset = curAssets.get(clip.assetId);
          if (asset?.kind === 'video') {
            const vid = mediaMapRef.current.videos.get(asset.id);
            if (!vid) continue;
            const isActive = timeVal >= clip.startTime && timeVal <= clip.startTime + clip.duration;
            if (isActive) {
              const { sourceTime, instantSpeed } = getClipSourceTimeHelper(clip, timeVal);
              if (isPlayingRef.current) {
                try {
                  vid.preservesPitch = clip.speed.preservePitch;
                  vid.playbackRate = Math.max(0.25, Math.min(4, instantSpeed));
                } catch {
                  // ignore rate bounds
                }
                if (clip.reversed) {
                  if (!vid.paused) vid.pause();
                  if (Math.abs(vid.currentTime - sourceTime) > 0.04) {
                    vid.currentTime = sourceTime;
                  }
                } else {
                  if (vid.paused) {
                    void vid.play().catch(() => {});
                  }
                  if (Math.abs(vid.currentTime - sourceTime) > 0.35) {
                    vid.currentTime = sourceTime;
                  }
                }
              } else {
                if (!vid.paused) vid.pause();
                if (syncSeekWhenPaused && Math.abs(vid.currentTime - sourceTime) > 0.03) {
                  vid.currentTime = sourceTime;
                }
              }
            } else if (!vid.paused) {
              vid.pause();
            }
          }
        }
      }

      const freqBuf = new Uint8Array(64);
      audioCtrlRef.current.getFrequencyData(freqBuf);

      renderProjectFrame(ctx, {
        project: curProj,
        assets: curAssets,
        media: mediaMapRef.current,
        time: timeVal,
        width: pw,
        height: ph,
        freqData: freqBuf,
        beforeAfterSplit: beforeAfterMode ? beforeAfterSplit : null,
        previewOverride: previewOverrideRef.current,
      });
    },
    [beforeAfterMode, beforeAfterSplit]
  );

  const drawFrameRef = useRef(drawFrameAt);
  drawFrameRef.current = drawFrameAt;

  // Hydrate media elements & mount videos in hidden DOM host so mobile browsers decode frames reliably
  useEffect(() => {
    let cancelled = false;
    const loadMissing = async () => {
      const nextAssets = new Map(assets);
      let changed = false;

      for (const clip of project.clips) {
        if (!clip.assetId) continue;
        const aid = clip.assetId;

        if (!nextAssets.has(aid)) {
          const builtBg = BUILTIN_BACKGROUNDS.find((b) => b.id === aid);
          if (builtBg) {
            nextAssets.set(aid, {
              id: builtBg.id,
              name: builtBg.label,
              kind: 'background',
              mimeType: 'text/plain',
              duration: 5,
              bgStyle: builtBg.style,
            });
            changed = true;
            continue;
          }
          const gamerSt = GAMER_STICKERS.find((s) => `sticker_${s.id}` === aid);
          if (gamerSt) {
            nextAssets.set(aid, {
              id: aid,
              name: gamerSt.label,
              kind: 'sticker',
              mimeType: 'image/svg+xml',
              duration: 4,
              stickerSvgId: gamerSt.id,
            });
            changed = true;
            continue;
          }
          const rec = await getMediaRecord(aid);
          if (rec && !cancelled) {
            nextAssets.set(aid, rec.asset);
            changed = true;
          }
        }

        const asset = nextAssets.get(aid);
        if (!asset) continue;

        if (asset.kind === 'video' && !mediaMapRef.current.videos.has(aid)) {
          const cached = getCachedMediaRecord(aid);
          const rec = cached ? { id: aid, blob: cached.blob, asset: cached.asset } : await getMediaRecord(aid);
          if (rec && !cancelled && !mediaMapRef.current.videos.has(aid)) {
            const url = cached?.objectUrl || URL.createObjectURL(rec.blob);
            const v = document.createElement('video');
            v.src = url;
            v.muted = true;
            v.playsInline = true;
            v.setAttribute('playsinline', '');
            v.setAttribute('webkit-playsinline', '');
            v.preload = 'auto';

            const redrawOnFrameReady = () => {
              if (!isPlayingRef.current) {
                drawFrameRef.current(currentTimeRef.current, false);
              }
            };
            v.addEventListener('loadeddata', redrawOnFrameReady);
            v.addEventListener('canplay', redrawOnFrameReady);
            v.addEventListener('seeked', redrawOnFrameReady);

            if (hiddenMediaHostRef.current) {
              hiddenMediaHostRef.current.appendChild(v);
            }
            v.load();
            mediaMapRef.current.videos.set(aid, v);

            if (!mediaMapRef.current.audioBuffers.has(aid) && rec.blob.size < 45 * 1024 * 1024) {
              extractAudioFromBlob(rec.blob)
                .then((ex) => {
                  mediaMapRef.current.audioBuffers.set(aid, ex.audioBuffer);
                })
                .catch(() => {
                  // no audio stream
                });
            }
          }
        } else if ((asset.kind === 'image' || asset.kind === 'sticker') && !asset.stickerSvgId && !mediaMapRef.current.images.has(aid)) {
          const cached = getCachedMediaRecord(aid);
          const rec = cached ? { id: aid, blob: cached.blob, asset: cached.asset } : await getMediaRecord(aid);
          if (rec && !cancelled && !mediaMapRef.current.images.has(aid)) {
            const url = cached?.objectUrl || URL.createObjectURL(rec.blob);
            const img = new Image();
            img.onload = () => {
              drawFrameRef.current(currentTimeRef.current, false);
            };
            img.src = url;
            mediaMapRef.current.images.set(aid, img);
          }
        } else if (asset.kind === 'audio' && !mediaMapRef.current.audioBuffers.has(aid)) {
          const cached = getCachedMediaRecord(aid);
          const rec = cached ? { id: aid, blob: cached.blob, asset: cached.asset } : await getMediaRecord(aid);
          if (rec && !cancelled) {
            try {
              const ctx = new AudioContext();
              const arr = await rec.blob.arrayBuffer();
              const ab = await ctx.decodeAudioData(arr);
              mediaMapRef.current.audioBuffers.set(aid, ab);
              await ctx.close();
            } catch {
              // ignore decode error
            }
          }
        }
      }

      if (changed && !cancelled) setAssets(nextAssets);
    };

    void loadMissing();
    return () => {
      cancelled = true;
    };
  }, [project.clips, assets]);

  // Draw on scrub / project edits / Smart Preset live preview when paused
  useEffect(() => {
    if (!isPlaying) {
      drawFrameAt(currentTime, true);
    }
  }, [currentTime, project, assets, isPlaying, smartPreviewSpec, drawFrameAt]);

  // Auto-detect stored ownerKey if user reopens a previously shared project
  useEffect(() => {
    if (collabSession) return;
    const storedKey = getStoredOwnerKey(project.id);
    if (storedKey && featureFlags.collaborationEnabled) {
      const id = getOrCreateClientIdentity();
      setCollabSession({
        projectId: project.id,
        role: 'owner',
        ownerKey: storedKey,
        participantId: id.clientId,
        participantName: id.clientName,
      });
    }
  }, [project.id, collabSession, featureFlags.collaborationEnabled]);

  // Real-Time Collaboration WebSocket Connection
  useEffect(() => {
    if (!collabSession) return;
    const client = new CollabSocketClient(collabSession, (ev) => {
      if (ev.featureFlags && onNotifyFlagsUpdated) {
        onNotifyFlagsUpdated(ev.featureFlags);
      }
      if (ev.participants) setCollabParticipants(ev.participants);
      if (ev.history) setCollabHistory(ev.history);
      if (ev.invites) setCollabInvites(ev.invites);
      if (ev.requests) setCollabRequests(ev.requests);

      if (ev.type === 'init' && ev.role) {
        setCollabSession((prev) => (prev ? { ...prev, role: ev.role! } : prev));
        if (ev.assetsMeta) {
          void Promise.all(
            Object.values(ev.assetsMeta).map(async (asset) => {
              if (!assetsRef.current.has(asset.id)) {
                const blob = await downloadCollabMedia(collabSession.projectId, asset.id);
                if (blob) {
                  await saveMediaRecord(asset, blob);
                  onRegisterAsset(asset, blob);
                  setAssets((prev) => new Map(prev).set(asset.id, asset));
                }
              }
            })
          );
        }
      }

      if ((ev.type === 'project:updated' || ev.type === 'init') && ev.project) {
        isRemoteUpdateRef.current = true;
        onChangeProject(ev.project, false);
        window.setTimeout(() => {
          isRemoteUpdateRef.current = false;
        }, 40);
      }

      if (ev.type === 'participant:updated' && ev.participantId === collabSession.participantId && ev.role) {
        setCollabSession((prev) => (prev ? { ...prev, role: ev.role! } : prev));
      }

      if (ev.type === 'participant:kicked' && ev.participantId === collabSession.participantId) {
        setCollabSession(null);
        setShowCollabModal(false);
        onBackHome();
      }
    });

    collabSocketRef.current = client;
    void fetchProjectRoom(collabSession)
      .then((snap) => {
        setCollabParticipants(snap.participants);
        setCollabInvites(snap.invites);
        setCollabRequests(snap.requests);
        setCollabHistory(snap.history);
      })
      .catch(() => {
        // fallback cleanly if room not yet published
      });

    return () => {
      client.close();
      collabSocketRef.current = null;
    };
  }, [collabSession?.projectId, collabSession?.participantId, collabSession?.ownerKey, collabSession?.participantToken]);

  const emitCollabProject = useCallback(
    (nextProj: Project, recordHistory = true, actionLabel?: string) => {
      if (collabSession?.role === 'viewer' && !isRemoteUpdateRef.current) {
        return;
      }
      onChangeProject(nextProj, recordHistory);
      if (collabSocketRef.current && !isRemoteUpdateRef.current && collabSession?.role !== 'viewer') {
        collabSocketRef.current.syncProject(nextProj, actionLabel);
      }
    },
    [collabSession?.role, onChangeProject]
  );

  // Sync playhead position to collaborators
  useEffect(() => {
    if (!collabSession || !collabSocketRef.current) return;
    const t = window.setTimeout(() => {
      collabSocketRef.current?.moveCursor(currentTime);
    }, 220);
    return () => clearTimeout(t);
  }, [currentTime, collabSession]);

  // Playback loop (requestAnimationFrame + video.play() + Web Audio)
  useEffect(() => {
    if (!isPlaying) {
      audioCtrlRef.current.stopAll();
      for (const v of mediaMapRef.current.videos.values()) {
        if (!v.paused) v.pause();
      }
      return;
    }

    const curProj = projectRef.current;
    const dur = getProjectDuration(curProj);
    const audioCtrl = audioCtrlRef.current;
    audioCtrl.stopAll();

    const startTimeVal = currentTimeRef.current >= dur - 0.05 ? 0 : currentTimeRef.current;

    for (const clip of curProj.clips) {
      if (!clip.assetId || clip.audio.muted) continue;
      const buf = mediaMapRef.current.audioBuffers.get(clip.assetId);
      if (!buf) continue;
      const clipEnd = clip.startTime + clip.duration;
      if (clipEnd <= startTimeVal) continue;

      const delay = Math.max(0, clip.startTime - startTimeVal);
      const alreadyElapsed = Math.max(0, startTimeVal - clip.startTime);
      const remainingDur = clip.duration - alreadyElapsed;
      audioCtrl.scheduleBuffer(
        buf,
        clip.sourceStart + alreadyElapsed * clip.speed.rate,
        remainingDur,
        clip.speed.rate,
        clip.audio,
        delay
      );
    }

    let rafId = 0;
    let lastPerf = performance.now();
    let tCursor = startTimeVal;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastPerf) / 1000);
      lastPerf = now;
      tCursor += dt;
      const liveDur = getProjectDuration(projectRef.current);
      if (tCursor >= liveDur) {
        currentTimeRef.current = 0;
        setCurrentTime(0);
        setIsPlaying(false);
        return;
      }
      currentTimeRef.current = tCursor;
      setCurrentTime(tCursor);
      drawFrameRef.current(tCursor, false);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      audioCtrl.stopAll();
    };
  }, [isPlaying]);

  const handleSelectClip = (id: string | null) => {
    setSelectedClipId(id);
    if (!id) return;
    const c = project.clips.find((cl) => cl.id === id);
    if (!c) return;
    if (c.trackType === 'text') setActiveTab('text');
    else if (c.trackType === 'audio') setActiveTab('audio');
    else if (c.trackType === 'fx') setActiveTab('fx');
    else if (c.trackType === 'overlay') setActiveTab('layer');
  };

  const isReadOnlyCollab = collabSession?.role === 'viewer';

  const commitProject = useCallback(
    (nextProj: Project, recordHistory = true, actionLabel?: string) => {
      if (isReadOnlyCollab) return;
      emitCollabProject(nextProj, recordHistory, actionLabel);
    },
    [isReadOnlyCollab, emitCollabProject]
  );

  const updateTargetClip = useCallback(
    (clipId: string | undefined, patch: Partial<Clip>, recordHistory = true) => {
      if (!clipId || isReadOnlyCollab) return;
      const nextClips = project.clips.map((c) =>
        c.id === clipId ? { ...c, ...patch } : c
      );
      commitProject({ ...project, clips: nextClips }, recordHistory, 'Editou propriedades do clipe');
    },
    [project, isReadOnlyCollab, commitProject]
  );

  const updateSelectedClip = useCallback(
    (patch: Partial<Clip>, recordHistory = true) => {
      updateTargetClip(selectedClip?.id, patch, recordHistory);
    },
    [selectedClip?.id, updateTargetClip]
  );

  // Reorder Main Track Clips (Drag & Drop OR Move ◀ / Move ▶)
  const handleReorderMainClip = (clipId: string, newIndex: number) => {
    const orderedMain = [...mainClips];
    const oldIndex = orderedMain.findIndex((c) => c.id === clipId);
    if (oldIndex === -1 || oldIndex === newIndex) return;
    const [moved] = orderedMain.splice(oldIndex, 1);
    const clampedIdx = Math.max(0, Math.min(orderedMain.length, newIndex));
    orderedMain.splice(clampedIdx, 0, moved);

    let cursor = 0;
    const packedMain = orderedMain.map((c) => {
      const next = { ...c, startTime: Number(cursor.toFixed(3)) };
      cursor += c.duration;
      return next;
    });
    const others = project.clips.filter((c) => c.trackType !== 'main');
    commitProject({ ...project, clips: [...packedMain, ...others] }, true, 'Reordenou clipe');
    setSelectedClipId(clipId);
  };

  const handleMoveSelectedClip = (direction: -1 | 1) => {
    if (!selectedClip) return;
    if (selectedClip.trackType === 'main') {
      const idx = mainClips.findIndex((c) => c.id === selectedClip.id);
      if (idx === -1) return;
      const nextIdx = Math.max(0, Math.min(mainClips.length - 1, idx + direction));
      if (nextIdx !== idx) {
        handleReorderMainClip(selectedClip.id, nextIdx);
      }
    } else {
      const nextStart = Math.max(0, Number((selectedClip.startTime + direction * 0.5).toFixed(2)));
      updateSelectedClip({ startTime: nextStart });
    }
  };

  // Clip tools
  const handleSplitClip = () => {
    if (!selectedClip) return;
    if (currentTime <= selectedClip.startTime + 0.1 || currentTime >= selectedClip.startTime + selectedClip.duration - 0.1) {
      return;
    }
    const splitOffset = Number((currentTime - selectedClip.startTime).toFixed(2));
    const firstPart: Clip = { ...selectedClip, duration: splitOffset };
    const secondPart: Clip = {
      ...selectedClip,
      id: uid('clip'),
      startTime: Number(currentTime.toFixed(2)),
      duration: Number((selectedClip.duration - splitOffset).toFixed(2)),
      sourceStart: selectedClip.sourceStart + splitOffset * selectedClip.speed.rate,
      keyframes: [],
    };
    const nextClips = project.clips.flatMap((c) => (c.id === selectedClip.id ? [firstPart, secondPart] : [c]));
    commitProject(
      {
        ...project,
        clips: selectedClip.trackType === 'main' ? recalculateMainTrackSequential(nextClips) : nextClips,
      },
      true,
      'Dividiu clipe'
    );
    setSelectedClipId(secondPart.id);
  };

  const handleDeleteClipById = useCallback(
    (clipId: string) => {
      const target = project.clips.find((c) => c.id === clipId);
      if (!target) return;
      const filtered = project.clips.filter((c) => c.id !== clipId);
      const nextClips = target.trackType === 'main' ? recalculateMainTrackSequential(filtered) : filtered;
      commitProject({ ...project, clips: nextClips }, true, `Excluiu ${target.name}`);
      setSelectedClipId(nextClips[0]?.id || null);
    },
    [project, commitProject]
  );

  const handleDeleteClip = () => {
    if (!selectedClip) return;
    handleDeleteClipById(selectedClip.id);
  };

  const handleDuplicateClip = () => {
    if (!selectedClip) return;
    const dup: Clip = {
      ...selectedClip,
      id: uid('clip'),
      name: `${selectedClip.name} (Cópia)`,
      startTime: Number((selectedClip.startTime + selectedClip.duration).toFixed(2)),
      keyframes: selectedClip.keyframes.map((k) => ({ ...k, id: uid('kf') })),
    };
    const nextClips = [...project.clips, dup];
    commitProject(
      {
        ...project,
        clips: selectedClip.trackType === 'main' ? recalculateMainTrackSequential(nextClips) : nextClips,
      },
      true,
      `Duplicou ${selectedClip.name}`
    );
    setSelectedClipId(dup.id);
  };

  const handleFreezeFrame = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) return;
    const file = new File([blob], `freeze_${Date.now()}.png`, { type: 'image/png' });
    const { asset } = await ingestMediaFile(file);
    await saveMediaRecord(asset, blob);
    onRegisterAsset(asset, blob);
    setAssets((prev) => new Map(prev).set(asset.id, asset));

    const freezeClip = createBaseClip({
      trackType: 'main',
      assetId: asset.id,
      name: 'Congelar',
      startTime: Number(currentTime.toFixed(2)),
      duration: 3.0,
      sourceDuration: 3.0,
    });
    const nextClips = recalculateMainTrackSequential([...project.clips, freezeClip]);
    commitProject({ ...project, clips: nextClips }, true, 'Congelou quadro');
    setSelectedClipId(freezeClip.id);
  };

  const handleReplaceMedia = async (file: File) => {
    if (!selectedClip) return;
    const { asset, blob } = fastPrepareMediaFile(file);
    onRegisterAsset(asset, blob);
    setAssets((prev) => new Map(prev).set(asset.id, asset));
    updateSelectedClip({
      assetId: asset.id,
      name: asset.name,
      sourceStart: 0,
      sourceDuration: asset.duration,
    });
    void (async () => {
      const patch = await enrichMediaMetadata(file, asset.id);
      const enriched = { ...asset, ...patch };
      await saveMediaRecord(enriched, blob);
      setAssets((prev) => new Map(prev).set(asset.id, enriched));
    })();
  };

  const handleAddMediaFiles = async (files: FileList | null, targetTrack: 'main' | 'overlay' | 'sticker') => {
    if (!files || files.length === 0) return;
    const nextClips = [...project.clips];
    const nextAssets = new Map(assets);
    let lastId: string | null = null;
    const jobs: { file: File; asset: MediaAsset }[] = [];

    for (const file of Array.from(files)) {
      const { asset, blob } = fastPrepareMediaFile(file);
      if (targetTrack === 'sticker') asset.kind = 'sticker';
      onRegisterAsset(asset, blob);
      nextAssets.set(asset.id, asset);
      jobs.push({ file, asset });

      const mainEnd = nextClips
        .filter((c) => c.trackType === 'main')
        .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);

      const clip = createBaseClip({
        trackType: targetTrack === 'main' ? 'main' : 'overlay',
        assetId: asset.id,
        name: asset.name,
        startTime: targetTrack === 'main' ? mainEnd : Number(currentTime.toFixed(2)),
        duration: Math.min(12, asset.duration),
        sourceDuration: asset.duration,
        scale: targetTrack === 'main' ? 1 : 0.65,
      });
      nextClips.push(clip);
      lastId = clip.id;
    }

    setAssets(nextAssets);
    commitProject(
      {
        ...project,
        clips: targetTrack === 'main' ? recalculateMainTrackSequential(nextClips) : nextClips,
      },
      true,
      'Adicionou mídia à timeline'
    );
    if (lastId) setSelectedClipId(lastId);

    void Promise.all(
      jobs.map(async ({ file, asset }) => {
        const patch = await enrichMediaMetadata(file, asset.id);
        const enriched = { ...asset, ...patch };
        await saveMediaRecord(enriched, file);
        setAssets((prev) => new Map(prev).set(asset.id, enriched));
        if (collabSession) {
          void uploadCollabMedia(project.id, enriched, file);
        }
      })
    );
  };

  const handleAddGamerSticker = (stickerId: string, label: string) => {
    const aid = `sticker_${stickerId}`;
    const asset: MediaAsset = {
      id: aid,
      name: label,
      kind: 'sticker',
      mimeType: 'image/svg+xml',
      duration: 4,
      stickerSvgId: stickerId,
    };
    setAssets((prev) => new Map(prev).set(aid, asset));
    const clip = createBaseClip({
      trackType: 'overlay',
      assetId: aid,
      name: label,
      startTime: Number(currentTime.toFixed(2)),
      duration: 4,
      scale: 0.75,
    });
    commitProject({ ...project, clips: [...project.clips, clip] }, true, `Adicionou adesivo ${label}`);
    setSelectedClipId(clip.id);
  };

  const handleAddText = (presetContent = 'Eclipse Edit', captionMode = false) => {
    const tc = createTextClip(Number(currentTime.toFixed(2)), 3.5, presetContent);
    if (tc.text && captionMode) {
      tc.text.captionMode = true;
      tc.text.content = 'Legenda automática estilo TikTok';
    }
    commitProject({ ...project, clips: [...project.clips, tc] }, true, 'Adicionou texto/legenda');
    setSelectedClipId(tc.id);
  };

  const handleAddFx = (fxType: FxType, label: string) => {
    const fc = createFxClip(fxType, label, Number(currentTime.toFixed(2)), 2.5);
    commitProject({ ...project, clips: [...project.clips, fc] }, true, `Aplicou efeito ${label}`);
    setSelectedClipId(fc.id);
  };

  // Keyframe Toggle ◆+ (supports standard clip properties + animated mask properties)
  const handleToggleKeyframe = () => {
    if (!selectedClip) return;
    const localT = Math.max(0, Math.min(selectedClip.duration, Number((currentTime - selectedClip.startTime).toFixed(2))));
    const existingIdx = selectedClip.keyframes.findIndex((k) => Math.abs(k.time - localT) < 0.12);
    if (existingIdx !== -1) {
      const nextKfs = selectedClip.keyframes.filter((_, i) => i !== existingIdx);
      updateSelectedClip({ keyframes: nextKfs });
    } else {
      const nextKf = {
        id: uid('kf'),
        time: localT,
        easing: keyframeEasing,
        values: {
          x: selectedClip.x,
          y: selectedClip.y,
          scale: selectedClip.scale,
          rotation: selectedClip.rotation,
          opacity: selectedClip.opacity,
          intensity: selectedClip.fx?.intensity ?? 100,
          ...(selectedClip.mask.shape !== 'none'
            ? {
                maskX: selectedClip.mask.x,
                maskY: selectedClip.mask.y,
                maskScale: selectedClip.mask.scale,
                maskRotation: selectedClip.mask.rotation,
                maskFeather: selectedClip.mask.feather,
                maskOpacity: selectedClip.mask.opacity ?? 100,
              }
            : {}),
        },
      };
      updateSelectedClip({ keyframes: [...selectedClip.keyframes, nextKf] });
    }
  };

  const handleAddMaskKeyframe = () => {
    if (!visualFallbackClip) return;
    const localT = Math.max(
      0,
      Math.min(visualFallbackClip.duration, Number((currentTime - visualFallbackClip.startTime).toFixed(2)))
    );
    const nextKf = {
      id: uid('mkf'),
      time: localT,
      easing: keyframeEasing,
      values: {
        maskX: visualFallbackClip.mask.x,
        maskY: visualFallbackClip.mask.y,
        maskScale: visualFallbackClip.mask.scale,
        maskRotation: visualFallbackClip.mask.rotation,
        maskFeather: visualFallbackClip.mask.feather,
        maskOpacity: visualFallbackClip.mask.opacity ?? 100,
      },
    };
    const filtered = visualFallbackClip.keyframes.filter((k) => Math.abs(k.time - localT) >= 0.1);
    updateTargetClip(visualFallbackClip.id, { keyframes: [...filtered, nextKf] });
    void sendTelemetryEvent('masksAnimated');
  };

  const handleRunMotionTracking = async () => {
    if (!selectedClip) return;
    const mainClip = project.clips.find(
      (c) => c.trackType === 'main' && currentTime >= c.startTime && currentTime <= c.startTime + c.duration
    );
    const vid = mainClip?.assetId ? mediaMapRef.current.videos.get(mainClip.assetId) : undefined;
    setIsTrackingRunning(true);
    try {
      const targetClip = trackingTargetMode === 'mask' && visualFallbackClip ? visualFallbackClip : selectedClip;
      if (trackingTargetMode === 'mask') {
        const rawKfs =
          vid && vid.readyState >= 1
            ? await runMotionTracking(
                vid,
                trackingTarget.x,
                trackingTarget.y,
                targetClip.startTime,
                targetClip.duration,
                mainClip?.sourceStart || 0,
                10
              )
            : [
                {
                  id: uid('mtrack_0'),
                  time: 0,
                  easing: 'ease-out' as EasingType,
                  values: { x: trackingTarget.x, y: trackingTarget.y },
                },
              ];
        const maskKfs = rawKfs.map((kf) => ({
          ...kf,
          values: {
            maskX: Number(((kf.values.x ?? 0) * 0.5).toFixed(1)),
            maskY: Number(((kf.values.y ?? 0) * 0.5).toFixed(1)),
          },
        }));
        updateTargetClip(targetClip.id, {
          mask: {
            ...targetClip.mask,
            x: Number((trackingTarget.x * 0.5).toFixed(1)),
            y: Number((trackingTarget.y * 0.5).toFixed(1)),
          },
          keyframes: [...targetClip.keyframes.filter((k) => k.values.maskX === undefined), ...maskKfs],
        });
        void sendTelemetryEvent('masksAnimated');
      } else if (vid && vid.readyState >= 1) {
        const kfs = await runMotionTracking(
          vid,
          trackingTarget.x,
          trackingTarget.y,
          selectedClip.startTime,
          selectedClip.duration,
          mainClip?.sourceStart || 0,
          10
        );
        updateSelectedClip({ keyframes: kfs, x: trackingTarget.x, y: trackingTarget.y });
      } else {
        updateSelectedClip({
          x: trackingTarget.x,
          y: trackingTarget.y,
          keyframes: [
            {
              id: uid('track_0'),
              time: 0,
              easing: 'ease-out',
              values: { x: trackingTarget.x, y: trackingTarget.y },
            },
          ],
        });
      }
      setTrackingPickMode(false);
    } finally {
      setIsTrackingRunning(false);
    }
  };

  // Audio handlers
  const handleExtractAudioFromFile = async (file: File) => {
    const ex = await extractAudioFromBlob(file);
    const id = uid('audio');
    const asset: MediaAsset = {
      id,
      name: `Extraído_${file.name.replace(/\.[^/.]+$/, '')}`,
      kind: 'audio',
      mimeType: 'audio/wav',
      duration: Number(ex.duration.toFixed(2)),
      waveform: ex.waveform,
      beats: ex.beats,
    };
    await saveMediaRecord(asset, ex.wavBlob);
    onRegisterAsset(asset, ex.wavBlob);
    mediaMapRef.current.audioBuffers.set(id, ex.audioBuffer);
    setAssets((prev) => new Map(prev).set(id, asset));

    const audioClip = createBaseClip({
      trackType: 'audio',
      assetId: id,
      name: asset.name,
      startTime: Number(currentTime.toFixed(2)),
      duration: asset.duration,
      sourceDuration: asset.duration,
      beatMarkers: ex.beats,
    });
    commitProject(
      {
        ...project,
        clips: [...project.clips, audioClip],
        globalBeatMarkers: Array.from(new Set([...project.globalBeatMarkers, ...ex.beats.map((b) => Number((currentTime + b).toFixed(2)))])),
      },
      true,
      'Extraiu áudio'
    );
    setSelectedClipId(audioClip.id);
  };

  const handleExtractAudioFromSelectedVideo = async () => {
    if (!selectedClip?.assetId) return;
    const rec = await getMediaRecord(selectedClip.assetId);
    if (!rec) return;
    const file = new File([rec.blob], selectedClip.name, { type: rec.blob.type });
    await handleExtractAudioFromFile(file);
  };

  const handleRunAutoBeat = async () => {
    const audioClips = project.clips.filter((c) => c.trackType === 'audio' || c.trackType === 'main');
    const target = selectedClip && selectedClip.assetId ? selectedClip : audioClips[0];
    if (!target?.assetId) return;

    let buf = mediaMapRef.current.audioBuffers.get(target.assetId);
    if (!buf) {
      const rec = await getMediaRecord(target.assetId);
      if (rec) {
        const ex = await extractAudioFromBlob(rec.blob);
        buf = ex.audioBuffer;
        mediaMapRef.current.audioBuffers.set(target.assetId, buf);
      }
    }
    if (!buf) return;
    const beats = detectAutoBeats(buf);
    const asset = assets.get(target.assetId);
    if (asset) {
      setAssets((prev) => new Map(prev).set(asset.id, { ...asset, beats }));
    }
    const nextClips = project.clips.map((c) => (c.id === target.id ? { ...c, beatMarkers: beats } : c));
    const globalBeats = beats.map((b) => Number((target.startTime + b).toFixed(2)));
    commitProject(
      {
        ...project,
        clips: nextClips,
        globalBeatMarkers: Array.from(new Set([...project.globalBeatMarkers, ...globalBeats])),
      },
      true,
      'Detectou batidas'
    );
  };

  const handleInsertSfx = async (sfxId: string, label: string) => {
    const sfx = await synthesizeSfxWav(sfxId);
    const id = uid('sfx');
    const asset: MediaAsset = {
      id,
      name: label,
      kind: 'audio',
      mimeType: 'audio/wav',
      duration: sfx.duration,
      waveform: sfx.waveform,
      beats: sfx.beats,
    };
    await saveMediaRecord(asset, sfx.wavBlob);
    onRegisterAsset(asset, sfx.wavBlob);
    const ctx = new AudioContext();
    const ab = await ctx.decodeAudioData(await sfx.wavBlob.arrayBuffer());
    await ctx.close();
    mediaMapRef.current.audioBuffers.set(id, ab);
    setAssets((prev) => new Map(prev).set(id, asset));

    const clip = createBaseClip({
      trackType: 'audio',
      assetId: id,
      name: label,
      startTime: Number(currentTime.toFixed(2)),
      duration: sfx.duration,
      sourceDuration: sfx.duration,
    });
    commitProject({ ...project, clips: [...project.clips, clip] }, true, `Adicionou efeito sonoro ${label}`);
    setSelectedClipId(clip.id);
  };

  const handleInsertVoiceoverBlob = async (blob: Blob, duration: number) => {
    const id = uid('voice');
    let waveform: number[] = [];
    let beats: number[] = [];
    try {
      const ex = await extractAudioFromBlob(blob);
      waveform = ex.waveform;
      beats = ex.beats;
      mediaMapRef.current.audioBuffers.set(id, ex.audioBuffer);
    } catch {
      waveform = Array.from({ length: 48 }, () => 0.35 + Math.random() * 0.5);
    }
    const asset: MediaAsset = {
      id,
      name: 'Locução',
      kind: 'audio',
      mimeType: blob.type || 'audio/webm',
      duration,
      waveform,
      beats,
    };
    await saveMediaRecord(asset, blob);
    onRegisterAsset(asset, blob);
    setAssets((prev) => new Map(prev).set(id, asset));

    const clip = createBaseClip({
      trackType: 'audio',
      assetId: id,
      name: 'Locução',
      startTime: Number(currentTime.toFixed(2)),
      duration,
      sourceDuration: duration,
      beatMarkers: beats,
    });
    commitProject({ ...project, clips: [...project.clips, clip] }, true, 'Gravou locução');
    setSelectedClipId(clip.id);
  };

  const handleMarkManualBeat = () => {
    const bt = Number(currentTime.toFixed(2));
    commitProject(
      {
        ...project,
        globalBeatMarkers: Array.from(new Set([...project.globalBeatMarkers, bt])),
      },
      true,
      'Marcou ritmo'
    );
  };

  const handleToggleMainAudioMute = () => {
    const nextMute = !mainAudioMuted;
    const nextClips = project.clips.map((c) =>
      c.trackType === 'main' ? { ...c, audio: { ...c.audio, muted: nextMute } } : c
    );
    commitProject({ ...project, clips: nextClips }, true, nextMute ? 'Silenciou áudio principal' : 'Ativou áudio principal');
  };

  const handleSeparateAudioAndVideo = async () => {
    if (!selectedClip?.assetId) return;
    const rec = await getMediaRecord(selectedClip.assetId);
    if (!rec) return;
    try {
      const ex = await extractAudioFromBlob(rec.blob);
      const id = uid('sep_audio');
      const asset: MediaAsset = {
        id,
        name: `Áudio_${selectedClip.name}`,
        kind: 'audio',
        mimeType: 'audio/wav',
        duration: Number(ex.duration.toFixed(2)),
        waveform: ex.waveform,
        beats: ex.beats,
      };
      await saveMediaRecord(asset, ex.wavBlob);
      onRegisterAsset(asset, ex.wavBlob);
      mediaMapRef.current.audioBuffers.set(id, ex.audioBuffer);
      setAssets((prev) => new Map(prev).set(id, asset));

      const detachedAudioClip = createBaseClip({
        trackType: 'audio',
        assetId: id,
        name: asset.name,
        startTime: selectedClip.startTime,
        duration: selectedClip.duration,
        sourceStart: selectedClip.sourceStart,
        sourceDuration: asset.duration,
        beatMarkers: ex.beats,
      });

      const nextClips = project.clips.map((c) =>
        c.id === selectedClip.id ? { ...c, audio: { ...c.audio, muted: true } } : c
      );
      commitProject(
        { ...project, clips: [...nextClips, detachedAudioClip] },
        true,
        'Separou áudio do vídeo'
      );
      setSelectedClipId(detachedAudioClip.id);
      void sendTelemetryEvent('audioEdits');
    } catch {
      // ignore if video has no audio stream
    }
  };

  const handleAutoSyncAudio = async () => {
    if (!selectedClip?.assetId) return;
    const targetBuf = mediaMapRef.current.audioBuffers.get(selectedClip.assetId);
    if (!targetBuf) return;
    const refClip = project.clips.find(
      (c) => c.id !== selectedClip.id && c.assetId && mediaMapRef.current.audioBuffers.has(c.assetId)
    );
    const refBuf = refClip?.assetId ? mediaMapRef.current.audioBuffers.get(refClip.assetId) : undefined;
    if (!refBuf) return;
    const offset = computeBestAudioSyncOffset(refBuf, targetBuf);
    updateSelectedClip({ audio: { ...selectedClip.audio, syncOffset: offset } });
    void sendTelemetryEvent('audioEdits');
  };

  const handleStartOrSyncCollab = async (ownerName: string) => {
    setIsStartingCollab(true);
    try {
      const identity = getOrCreateClientIdentity();
      const assetsMeta: Record<string, MediaAsset> = {};
      assets.forEach((v, k) => {
        assetsMeta[k] = v;
      });
      const existingOwnerKey = collabSession?.ownerKey || getStoredOwnerKey(project.id);
      const snap = await publishOrSyncProject({
        project,
        ownerId: identity.clientId,
        ownerName: ownerName.trim() || identity.clientName,
        ownerKey: existingOwnerKey,
        assetsMeta,
      });
      const resolvedKey = snap.ownerKey || existingOwnerKey;
      setCollabParticipants(snap.participants);
      setCollabInvites(snap.invites);
      setCollabRequests(snap.requests);
      setCollabHistory(snap.history);
      setCollabSession({
        projectId: project.id,
        role: 'owner',
        ownerKey: resolvedKey,
        participantId: snap.ownerId || identity.clientId,
        participantName: ownerName.trim() || identity.clientName,
      });

      // Upload project media files to server in background so invited friends get full video/photo/audio
      for (const asset of assets.values()) {
        if (asset.kind === 'video' || asset.kind === 'image' || asset.kind === 'audio' || (asset.kind === 'sticker' && !asset.stickerSvgId)) {
          const rec = await getMediaRecord(asset.id);
          if (rec) {
            void uploadCollabMedia(project.id, rec.asset, rec.blob);
          }
        }
      }
    } finally {
      setIsStartingCollab(false);
    }
  };

  const handleAnalyzeSmartVideo = () => {
    const target = visualFallbackClip;
    const aid = target?.assetId;
    const drawable = aid
      ? mediaMapRef.current.videos.get(aid) || mediaMapRef.current.images.get(aid) || null
      : null;
    return analyzeVisualDrawable(drawable, target?.name || project.name);
  };

  const handleApplySmartPreset = (preset: SmartPresetSpec) => {
    const target = visualFallbackClip;
    if (!target) return;
    let nextClips = project.clips.map((c) =>
      c.id === target.id ? { ...c, color: { ...c.color, ...preset.color, preset: preset.name } } : c
    );
    if (preset.fx) {
      const fxClip = createFxClip(
        preset.fx.fxType,
        `Preset: ${preset.name}`,
        target.startTime,
        target.duration
      );
      fxClip.fx = { ...preset.fx };
      nextClips = [...nextClips, fxClip];
    }
    commitProject({ ...project, clips: nextClips }, true, `Aplicou preset inteligente ${preset.name}`);
    void sendTelemetryEvent('smartPresetsApplied');
  };

  const audioLayerCount = project.clips.filter((c) => c.trackType === 'audio').length;
  const transitionTargetClip = project.clips.find((c) => c.id === transitionClipId) || null;
  const isSelectedAtKeyframe = Boolean(
    selectedClip &&
      selectedClip.keyframes.some(
        (k) => Math.abs(k.time - (currentTime - selectedClip.startTime)) < 0.12
      )
  );
  const resolutionLabel = exportSettings.resolution;
  const activeTextClip =
    selectedClip?.trackType === 'text'
      ? selectedClip
      : project.clips.find(
          (c) =>
            c.trackType === 'text' &&
            currentTime >= c.startTime &&
            currentTime <= c.startTime + c.duration
        ) ||
        project.clips.find((c) => c.trackType === 'text') ||
        null;

  const renderToolContent = () => {
    if (activeTab === 'audio') {
      return (
        <AudioPanel
          selectedClip={selectedClip}
          currentTime={currentTime}
          audioLayerCount={audioLayerCount}
          advancedAudioEnabled={featureFlags.advancedAudioEnabled}
          onExtractAudioFromFile={handleExtractAudioFromFile}
          onExtractAudioFromSelectedVideo={handleExtractAudioFromSelectedVideo}
          onSeparateAudioAndVideo={handleSeparateAudioAndVideo}
          onAutoSyncAudio={handleAutoSyncAudio}
          onAlignClipToPlayhead={() => {
            if (!selectedClip) return;
            updateSelectedClip({ startTime: Number(currentTime.toFixed(2)) });
          }}
          onRunAutoBeat={handleRunAutoBeat}
          onInsertSfx={handleInsertSfx}
          onInsertVoiceoverBlob={handleInsertVoiceoverBlob}
          onUpdateAudioConfig={(patch: Partial<AudioConfig>) => {
            if (!selectedClip) return;
            updateSelectedClip({ audio: { ...selectedClip.audio, ...patch } });
            void sendTelemetryEvent('audioEdits');
          }}
          onAddVisualizer={() => {
            const vc = createVisualizerClip(Number(currentTime.toFixed(2)), 5);
            commitProject({ ...project, clips: [...project.clips, vc] }, true, 'Adicionou espectro musical');
            setSelectedClipId(vc.id);
          }}
          onUpdateVisualizer={(patch: Partial<VisualizerConfig>) => {
            if (!selectedClip?.visualizer) return;
            updateSelectedClip({ visualizer: { ...selectedClip.visualizer, ...patch } });
          }}
          onOpenTeleprompter={() => setShowTeleprompter(true)}
        />
      );
    }

    if (activeTab === 'text' || activeTab === 'captions') {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleAddText('Eclipse Edit', false)}
              style={{ backgroundColor: activeThemeSpec.accent, color: activeThemeSpec.onAccent }}
              className="min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Type className="w-4 h-4" />
              + Adicionar Texto Aqui
            </button>
            <button
              onClick={() => handleAddText('Legenda estilo TikTok', true)}
              className="min-h-[42px] rounded-xl border border-[var(--ed-accent)]/50 bg-[var(--ed-accent)]/12 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Captions className="w-4 h-4 text-[var(--ed-accent)]" />
              + Legendas TikTok
            </button>
          </div>

          {activeTextClip ? (
            <TextTypographyPanel
              clip={activeTextClip}
              customFonts={customFonts}
              onUpdateText={(patch) => {
                if (!activeTextClip.text) return;
                updateTargetClip(activeTextClip.id, { text: { ...activeTextClip.text, ...patch } });
              }}
              onImportFont={onImportFont}
              onStartMotionTracking={() => {
                setSelectedClipId(activeTextClip.id);
                setTrackingPickMode(true);
              }}
            />
          ) : (
            <p className="text-xs text-zinc-400 text-center py-2">
              Toque acima para adicionar um texto ou legenda exatamente na posição atual da agulha ({currentTime.toFixed(1)}s).
            </p>
          )}
        </div>
      );
    }

    if (activeTab === 'fx') {
      return (
        <div className="space-y-3">
          {selectedClip?.trackType === 'fx' && selectedClip.fx && (
            <div className="bg-[#050508] border border-zinc-800 rounded-xl p-2.5 space-y-2">
              <div className="text-xs font-semibold text-[var(--ed-accent)]">{selectedClip.name}</div>
              {(['intensity', 'speed', 'range'] as const).map((k) => (
                <div key={k} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>{k === 'intensity' ? 'Intensidade' : k === 'speed' ? 'Velocidade' : 'Alcance'}</span>
                    <span className="font-mono-tabular text-zinc-200">{selectedClip.fx![k]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={selectedClip.fx![k]}
                    onChange={(e) =>
                      updateSelectedClip({
                        fx: { ...selectedClip.fx!, [k]: Number(e.target.value) },
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
            {FX_LIBRARY.map((fx) => (
              <button
                key={fx.id}
                onClick={() => handleAddFx(fx.id, fx.label)}
                className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-zinc-800 bg-[#050508] hover:border-[var(--ed-accent)] text-left cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-zinc-200 truncate">{fx.label}</div>
                <div className="text-[10px] text-zinc-500">{fx.category}</div>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (activeTab === 'layer') {
      return (
        <div className="space-y-3">
          <button
            onClick={() => addOverlayInputRef.current?.click()}
            style={{ backgroundColor: activeThemeSpec.accent, color: activeThemeSpec.onAccent }}
            className="w-full min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            + Adicionar camada (Foto / Vídeo Chroma Key / PNG)
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => addStickerInputRef.current?.click()}
              className="min-h-[40px] rounded-xl border border-zinc-700 bg-[#050508] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 hover:border-[var(--ed-accent)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--ed-accent)]" />
              Adesivo / GIF
            </button>
            <button
              onClick={() => handleAddText('Camada de Texto')}
              className="min-h-[40px] rounded-xl border border-zinc-700 bg-[#050508] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 hover:border-[var(--ed-accent)] cursor-pointer"
            >
              <Type className="w-3.5 h-3.5 text-[var(--ed-accent)]" />
              Texto Sobreposto
            </button>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-zinc-400">Adesivos Gamer Integrados</div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {GAMER_STICKERS.map((st) => (
                <button
                  key={st.id}
                  onClick={() => handleAddGamerSticker(st.id, st.label)}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-[#050508] hover:border-[var(--ed-accent)] text-[11px] text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  + {st.label}
                </button>
              ))}
            </div>
          </div>

          {visualFallbackClip && (
            <SpeedAndEffectsPanel
              mode="chroma"
              clip={visualFallbackClip}
              customPresets={customPresets}
              onUpdateClip={(p) => updateTargetClip(visualFallbackClip.id, p)}
              onUpdateSpeed={(patch: Partial<SpeedConfig>) =>
                updateTargetClip(visualFallbackClip.id, { speed: { ...visualFallbackClip.speed, ...patch } })
              }
              onUpdateColor={(patch: Partial<ColorGradingConfig>) =>
                updateTargetClip(visualFallbackClip.id, { color: { ...visualFallbackClip.color, ...patch } })
              }
              onActivateEyedropper={() => setEyedropperActive(true)}
              onSaveCustomPreset={(name) => {
                void onSaveCustomPreset({
                  id: uid('preset'),
                  name,
                  createdAt: Date.now(),
                  color: { ...visualFallbackClip.color },
                });
              }}
              onApplyCustomPreset={(preset) =>
                updateTargetClip(visualFallbackClip.id, { color: { ...preset.color } })
              }
            />
          )}
        </div>
      );
    }

    if (activeTab === 'filters' || activeTab === 'adjust') {
      const target = visualFallbackClip;
      if (!target) {
        return (
          <div className="text-xs text-zinc-400 text-center py-5">
            Adicione um vídeo ou foto na pista principal para aplicar filtros e ajustes.
          </div>
        );
      }
      return (
        <div className="space-y-3">
          {activeTab === 'adjust' && (
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#050508] border border-zinc-800">
              {(
                [
                  ['color', 'Cor & HSL'],
                  ['mask', 'Máscaras'],
                  ['crop', 'Recortar / Estab.'],
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  onClick={() => setAdjustSubMode(m)}
                  style={adjustSubMode === m ? { backgroundColor: activeThemeSpec.accent, color: activeThemeSpec.onAccent } : undefined}
                  className={`min-h-[32px] rounded-lg text-[11px] font-semibold cursor-pointer ${
                    adjustSubMode === m ? '' : 'text-zinc-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          <SpeedAndEffectsPanel
            mode={activeTab === 'filters' ? 'color' : adjustSubMode}
            clip={target}
            customPresets={customPresets}
            smartPresetsEnabled={featureFlags.smartPresetsEnabled}
            animatedMasksEnabled={featureFlags.animatedMasksEnabled}
            activeSmartPreviewId={smartPreviewSpec?.id || null}
            onAnalyzeSmartVideo={handleAnalyzeSmartVideo}
            onPreviewSmartPreset={setSmartPreviewSpec}
            onApplySmartPreset={handleApplySmartPreset}
            onAddMaskKeyframe={handleAddMaskKeyframe}
            onStartMaskTracking={() => {
              setTrackingTargetMode('mask');
              setTrackingPickMode(true);
            }}
            onUpdateClip={(p) => updateTargetClip(target.id, p)}
            onUpdateSpeed={(patch: Partial<SpeedConfig>) =>
              updateTargetClip(target.id, { speed: { ...target.speed, ...patch } })
            }
            onUpdateColor={(patch: Partial<ColorGradingConfig>) =>
              updateTargetClip(target.id, { color: { ...target.color, ...patch } })
            }
            onActivateEyedropper={() => setEyedropperActive(true)}
            onSaveCustomPreset={(name) => {
              void onSaveCustomPreset({
                id: uid('preset'),
                name,
                createdAt: Date.now(),
                color: { ...target.color },
                lightingSummary: `Brilho ${target.color.brightness} · Contr. ${target.color.contrast}`,
              });
            }}
            onApplyCustomPreset={(preset) => {
              updateTargetClip(target.id, { color: { ...preset.color } });
              if (preset.fx) {
                const fc = createFxClip(preset.fx.fxType, preset.name, target.startTime, target.duration);
                fc.fx = { ...preset.fx };
                commitProject({ ...project, clips: [...project.clips, fc] }, true, `Aplicou ${preset.name}`);
              }
            }}
          />
        </div>
      );
    }

    // 'edit' tab
    if (!selectedClip) {
      return (
        <div className="space-y-3 text-center py-4">
          <p className="text-xs text-zinc-400">Nenhum clipe selecionado. Adicione um clipe da galeria:</p>
          <button
            onClick={() => addMediaInputRef.current?.click()}
            style={{ backgroundColor: activeThemeSpec.accent, color: activeThemeSpec.onAccent }}
            className="min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Adicionar Clipe
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#050508] border border-zinc-800">
          <button
            onClick={() => setEditSubMode('actions')}
            style={editSubMode === 'actions' ? { backgroundColor: activeThemeSpec.accent, color: activeThemeSpec.onAccent } : undefined}
            className={`min-h-[32px] rounded-lg text-[11px] font-semibold cursor-pointer ${
              editSubMode === 'actions' ? '' : 'text-zinc-400'
            }`}
          >
            Ferramentas
          </button>
          <button
            onClick={() => setEditSubMode('speed')}
            style={editSubMode === 'speed' ? { backgroundColor: activeThemeSpec.accent, color: activeThemeSpec.onAccent } : undefined}
            className={`min-h-[32px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
              editSubMode === 'speed' ? '' : 'text-zinc-400'
            }`}
          >
            <Zap className="w-3 h-3" />
            Velocidade
          </button>
          <button
            onClick={() => setEditSubMode('transform')}
            style={editSubMode === 'transform' ? { backgroundColor: activeThemeSpec.accent, color: activeThemeSpec.onAccent } : undefined}
            className={`min-h-[32px] rounded-lg text-[11px] font-semibold cursor-pointer ${
              editSubMode === 'transform' ? '' : 'text-zinc-400'
            }`}
          >
            Zoom &amp; Tela
          </button>
        </div>

        {editSubMode === 'speed' ? (
          <SpeedAndEffectsPanel
            mode="speed"
            clip={selectedClip}
            customPresets={customPresets}
            onUpdateClip={(p) => updateSelectedClip(p)}
            onUpdateSpeed={(patch: Partial<SpeedConfig>) =>
              updateSelectedClip({ speed: { ...selectedClip.speed, ...patch } })
            }
            onUpdateColor={(patch: Partial<ColorGradingConfig>) =>
              updateSelectedClip({ color: { ...selectedClip.color, ...patch } })
            }
            onActivateEyedropper={() => setEyedropperActive(true)}
            onSaveCustomPreset={() => {}}
            onApplyCustomPreset={() => {}}
          />
        ) : editSubMode === 'transform' ? (
          <div className="space-y-3">
            <div className="bg-[#0B0C0E] border border-zinc-800 rounded-xl p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Tamanho &amp; Posição ({selectedClip.name})
                </span>
                <button
                  onClick={() => updateSelectedClip({ x: 0, y: 0, scale: 1, rotation: 0 })}
                  className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold text-[#00E5EE] cursor-pointer"
                >
                  Restaurar 100%
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-300">
                  <span>Tamanho da Camada (Escala)</span>
                  <span className="font-mono-tabular text-[#00E5EE] font-bold">
                    {Math.round(selectedClip.scale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={4}
                  step={0.05}
                  value={selectedClip.scale}
                  onChange={(e) => updateSelectedClip({ scale: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
                <div className="flex items-center gap-1 pt-1">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((sc) => (
                    <button
                      key={sc}
                      onClick={() => updateSelectedClip({ scale: sc })}
                      className={`flex-1 py-1 rounded text-[10px] font-mono-tabular font-semibold cursor-pointer ${
                        Math.abs(selectedClip.scale - sc) < 0.04
                          ? 'bg-[#00E5EE] text-[#050708]'
                          : 'bg-[#1A1B1E] text-zinc-300 hover:text-white'
                      }`}
                    >
                      {Math.round(sc * 100)}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Posição X</span>
                    <span className="font-mono-tabular">{selectedClip.x.toFixed(0)}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={1}
                    value={selectedClip.x}
                    onChange={(e) => updateSelectedClip({ x: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Posição Y</span>
                    <span className="font-mono-tabular">{selectedClip.y.toFixed(0)}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={1}
                    value={selectedClip.y}
                    onChange={(e) => updateSelectedClip({ y: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Rotação</span>
                    <span className="font-mono-tabular">{selectedClip.rotation}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={selectedClip.rotation}
                    onChange={(e) => updateSelectedClip({ rotation: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Opacidade</span>
                    <span className="font-mono-tabular">{selectedClip.opacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={selectedClip.opacity}
                    onChange={(e) => updateSelectedClip({ opacity: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-1 border-t border-zinc-800/80">
                <span>Dica: arraste os cantos ou faça pinça direto no vídeo</span>
                <select
                  value={keyframeEasing}
                  onChange={(e) => setKeyframeEasing(e.target.value as EasingType)}
                  className="rounded border border-zinc-700 bg-[#1A1B1E] px-1.5 py-0.5 text-[10px] text-zinc-200"
                >
                  <option value="linear">Linear</option>
                  <option value="ease-in">Ease-In</option>
                  <option value="ease-out">Ease-Out</option>
                  <option value="bounce">Elástico</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-400">Proporção do Vídeo</span>
              <select
                value={project.aspectRatio}
                onChange={(e) =>
                  commitProject({ ...project, aspectRatio: e.target.value as AspectRatioId }, true, 'Alterou proporção')
                }
                className="min-h-[38px] rounded-xl border border-zinc-800 bg-[#0B0C0E] px-3 text-xs font-mono-tabular text-zinc-200 cursor-pointer"
              >
                {ASPECT_RATIOS.map((r) => (
                  <option key={r.id} value={r.id}>
                    Tela {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <>
            {/* Quick Reorder Buttons + Clip Tools */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => handleMoveSelectedClip(-1)}
                className="min-h-[38px] rounded-xl border border-[var(--ed-accent)]/40 bg-[var(--ed-accent)]/10 text-[var(--ed-accent)] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[var(--ed-accent)]/20 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Mover ◀
              </button>
              <button
                onClick={() => handleMoveSelectedClip(1)}
                className="min-h-[38px] rounded-xl border border-[var(--ed-accent)]/40 bg-[var(--ed-accent)]/10 text-[var(--ed-accent)] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[var(--ed-accent)]/20 cursor-pointer"
              >
                Mover ▶
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {[
                { label: 'Dividir', icon: Scissors, onClick: handleSplitClip },
                { label: 'Velocidade', icon: Zap, onClick: () => setEditSubMode('speed') },
                { label: 'Congelar', icon: Snowflake, onClick: () => void handleFreezeFrame() },
                {
                  label: selectedClip.reversed ? 'Normal' : 'Reverter',
                  icon: Rewind,
                  active: selectedClip.reversed,
                  onClick: () => updateSelectedClip({ reversed: !selectedClip.reversed }),
                },
                { label: 'Duplicar', icon: Copy, onClick: handleDuplicateClip },
                {
                  label: 'Espelhar H',
                  icon: FlipHorizontal,
                  active: selectedClip.flipH,
                  onClick: () => updateSelectedClip({ flipH: !selectedClip.flipH }),
                },
                {
                  label: 'Espelhar V',
                  icon: FlipVertical,
                  active: selectedClip.flipV,
                  onClick: () => updateSelectedClip({ flipV: !selectedClip.flipV }),
                },
                {
                  label: 'Girar 90°',
                  icon: RotateCw,
                  onClick: () => updateSelectedClip({ rotate90: (selectedClip.rotate90 + 90) % 360 }),
                },
                {
                  label: 'Recortar',
                  icon: Crop,
                  onClick: () => {
                    setAdjustSubMode('crop');
                    setActiveTab('adjust');
                  },
                },
                {
                  label: 'Substituir',
                  icon: RefreshCw,
                  onClick: () => replaceMediaInputRef.current?.click(),
                },
              ].map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.label}
                    onClick={btn.onClick}
                    className={`min-h-[46px] px-1 py-1 rounded-xl border flex flex-col items-center justify-center gap-1 text-[10px] font-medium cursor-pointer transition ${
                      btn.active
                        ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]'
                        : 'border-zinc-800 bg-[#050508] text-zinc-200 hover:border-zinc-600'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="truncate max-w-full">{btn.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                onClick={() => setBeforeAfterMode((v) => !v)}
                className={`flex-1 min-h-[38px] rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  beforeAfterMode
                    ? 'border-[var(--ed-accent)] bg-[var(--ed-accent)]/20 text-[var(--ed-accent)]'
                    : 'border-zinc-800 bg-[#050508] text-zinc-300'
                }`}
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                Antes / Depois
              </button>
              <select
                value={project.aspectRatio}
                onChange={(e) =>
                  commitProject({ ...project, aspectRatio: e.target.value as AspectRatioId }, true, 'Alterou proporção')
                }
                className="min-h-[38px] rounded-xl border border-zinc-800 bg-[#050508] px-2.5 text-[11px] font-mono-tabular text-zinc-200 cursor-pointer"
              >
                {ASPECT_RATIOS.map((r) => (
                  <option key={r.id} value={r.id}>
                    Tela {r.label}
                  </option>
                ))}
              </select>
              <button
                onClick={handleDeleteClip}
                className="min-h-[38px] px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir
              </button>
            </div>

            <div className="bg-[#050508] border border-zinc-800 rounded-xl p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-300">
                  Transformar &amp; Keyframes ({selectedClip.keyframes.length} ◆)
                </span>
                <select
                  value={keyframeEasing}
                  onChange={(e) => setKeyframeEasing(e.target.value as EasingType)}
                  className="rounded-lg border border-zinc-700 bg-[#101016] px-2 py-0.5 text-[10px] text-zinc-200"
                >
                  <option value="linear">Linear</option>
                  <option value="ease-in">Ease-In</option>
                  <option value="ease-out">Ease-Out</option>
                  <option value="bounce">Elástico</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Zoom</span>
                    <span className="font-mono-tabular">{selectedClip.scale.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={3.5}
                    step={0.05}
                    value={selectedClip.scale}
                    onChange={(e) => updateSelectedClip({ scale: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Rotação</span>
                    <span className="font-mono-tabular">{selectedClip.rotation}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={selectedClip.rotation}
                    onChange={(e) => updateSelectedClip({ rotation: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="relative h-[100dvh] w-full bg-[#0B0C0E] text-zinc-100 flex flex-col overflow-hidden">
      {/* Nearly Invisible "67" in the Editor Background (UI only, never exported) */}
      <div
        className="fixed inset-0 z-0 pointer-events-none select-none flex items-center justify-center overflow-hidden"
        aria-hidden="true"
      >
        <span className="font-display font-black text-[220px] sm:text-[340px] lg:text-[420px] leading-none tracking-tighter text-white/[0.03]">
          67
        </span>
      </div>

      {/* Hidden DOM container for hardware video decoding on mobile */}
      <div
        ref={hiddenMediaHostRef}
        className="fixed w-0 h-0 overflow-hidden opacity-0 pointer-events-none"
        aria-hidden="true"
      />

      {/* Hidden File Inputs */}
      <input
        ref={addMediaInputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => void handleAddMediaFiles(e.target.files, 'main')}
      />
      <input
        ref={addOverlayInputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => void handleAddMediaFiles(e.target.files, 'overlay')}
      />
      <input
        ref={addStickerInputRef}
        type="file"
        accept="image/*,.gif"
        className="hidden"
        onChange={(e) => void handleAddMediaFiles(e.target.files, 'sticker')}
      />
      <input
        ref={replaceMediaInputRef}
        type="file"
        accept="video/*,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleReplaceMedia(f);
        }}
      />

      {/* 1. BARRA SUPERIOR (LITERALMENTE IGUAL AO CAPCUT DA FOTO) */}
      <header className="relative z-10 h-12 bg-[#0B0C0E] px-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onBackHome}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-200 hover:bg-[#1A1B1E] cursor-pointer"
            title="Fechar e voltar ao início"
            aria-label="Fechar"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
          <button
            onClick={() => setShowSearchModal(true)}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-200 hover:bg-[#1A1B1E] cursor-pointer"
            title="Buscar ferramenta, efeito ou fonte"
            aria-label="Buscar"
          >
            <Search className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {featureFlags.collaborationEnabled && (
            <button
              onClick={() => setShowCollabModal(true)}
              className="h-8 px-2.5 rounded-lg border border-[#F59E0B]/50 bg-[#120B24] hover:bg-[#1B1035] text-[#FBBF24] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
              title="Colaboração em tempo real"
            >
              <Users className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span className="hidden sm:inline">Colaboração</span>
              {collabParticipants.filter((p) => p.online).length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#F59E0B] text-[#050508] text-[9px] font-extrabold">
                  {collabParticipants.filter((p) => p.online).length}
                </span>
              )}
            </button>
          )}

          {isReadOnlyCollab && (
            <span className="px-2 py-1 rounded-lg bg-[#9333EA]/25 border border-[#9333EA]/50 text-[10px] font-bold text-[#FBBF24]">
              Modo Leitura
            </span>
          )}

          {/* CapCut Pro Diamond Button (100% Free Unlocked Tools) */}
          <button
            onClick={() => {
              setIsPlaying(false);
              setShowExportModal(true);
            }}
            className="w-8 h-8 rounded-lg bg-[#1A1B1E] hover:bg-[#24262B] flex items-center justify-center cursor-pointer"
            title="Funções Pro 100% Gratuitas & Qualidade 4K"
            aria-label="Funções Pro Gratuitas"
          >
            <CapCutGemIcon />
          </button>

          {/* Resolution Dropdown Pill (480p até UHD 4K com IA) */}
          <button
            onClick={() => {
              setIsPlaying(false);
              setShowExportModal(true);
            }}
            className="h-8 px-2.5 rounded-lg bg-[#1A1B1E] hover:bg-[#24262B] text-xs font-medium text-white flex items-center gap-1 cursor-pointer"
            title="Configurar Resolução, FPS e Bitrate (480p até 4K)"
          >
            <span>{exportSettings.resolution === '2160p' ? 'UHD 4K' : resolutionLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
          </button>

          {/* CapCut Theme-Colored Exportar CTA */}
          <button
            onClick={() => {
              setIsPlaying(false);
              setShowExportModal(true);
            }}
            style={{ backgroundColor: activeThemeSpec.accent, color: activeThemeSpec.onAccent }}
            className="h-8 px-3.5 rounded-lg text-[13px] font-bold hover:brightness-110 transition cursor-pointer"
          >
            Exportar
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="relative z-10 flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* 2. ÁREA DE PREVIEW CENTRAL (Grande, borda a borda, com redimensionamento de todas as camadas) */}
          <div
            className={`${
              isFullscreenPreview
                ? 'fixed inset-0 z-50 bg-[#0B0C0E] flex flex-col'
                : mobileDrawerOpen
                ? 'h-[40dvh] sm:h-[43dvh] lg:flex-1 flex flex-col min-h-[205px]'
                : 'flex-1 min-h-[44dvh] lg:flex-1 flex flex-col'
            }`}
          >
            {isFullscreenPreview && (
              <div className="p-3 flex justify-end bg-[#0B0C0E]">
                <button
                  onClick={() => setIsFullscreenPreview(false)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#1A1B1E] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4 text-[#00E5EE]" />
                  Sair da Tela Cheia
                </button>
              </div>
            )}
            <CanvasPreview
              canvasRef={canvasRef}
              project={project}
              selectedClip={selectedClip}
              beforeAfterMode={beforeAfterMode}
              beforeAfterSplit={beforeAfterSplit}
              onChangeBeforeAfterSplit={setBeforeAfterSplit}
              eyedropperActive={eyedropperActive}
              onPickChromaColor={(hex) => {
                updateSelectedClip({
                  chromaKey: {
                    ...(selectedClip?.chromaKey || { enabled: true, color: hex, intensity: 35, feather: 15, autoRemoveBg: false }),
                    enabled: true,
                    color: hex,
                  },
                });
                setEyedropperActive(false);
              }}
              trackingPickMode={trackingPickMode}
              trackingTargetMode={trackingTargetMode}
              trackingTarget={trackingTarget}
              onChangeTrackingTarget={setTrackingTarget}
              onRunMotionTracking={() => void handleRunMotionTracking()}
              isTrackingRunning={isTrackingRunning}
              onCancelTrackingMode={() => {
                setTrackingPickMode(false);
                setTrackingTargetMode('clip');
              }}
              onTransformSelectedLayer={(patch) => updateSelectedClip(patch, false)}
              forceShowTransformBox={mobileDrawerOpen && activeTab === 'edit' && editSubMode === 'transform'}
              showTeleprompter={showTeleprompter}
              onCloseTeleprompter={() => setShowTeleprompter(false)}
              onUpdateTeleprompterText={(txt) =>
                commitProject({ ...project, teleprompterText: txt }, false)
              }
            />
          </div>

          {/* CONTROLES DE REPRODUÇÃO LOGO ABAIXO DO VÍDEO (LITERALMENTE IGUAL À FOTO) */}
          <div className="h-10 bg-[#0B0C0E]/90 px-3.5 flex items-center justify-between shrink-0">
            <button
              onClick={() => setIsFullscreenPreview((f) => !f)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-200 hover:text-white cursor-pointer"
              title="Tela Cheia"
              aria-label="Tela Cheia"
            >
              <CapCutExpandIcon />
            </button>

            <button
              onClick={() => setIsPlaying((p) => !p)}
              className="min-h-[36px] min-w-[44px] flex items-center justify-center rounded-lg text-white hover:scale-110 transition cursor-pointer"
              title={isPlaying ? 'Pausar' : 'Reproduzir'}
              aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <CapCutPlayOutlineIcon />}
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleKeyframe}
                disabled={!selectedClip}
                style={isSelectedAtKeyframe ? { color: activeThemeSpec.accent, backgroundColor: `${activeThemeSpec.accent}22` } : undefined}
                className={`min-h-[36px] px-1.5 flex items-center justify-center rounded-lg cursor-pointer transition disabled:opacity-30 ${
                  isSelectedAtKeyframe
                    ? ''
                    : 'text-zinc-300 hover:text-[var(--ed-accent)]'
                }`}
                title="Marcar Keyframe (Quadro-chave)"
                aria-label="Keyframe"
              >
                <div className="flex items-center">
                  <Diamond
                    className="w-4 h-4"
                    style={isSelectedAtKeyframe ? { fill: activeThemeSpec.accent } : undefined}
                  />
                  <span className="text-[9px] font-bold ml-0.5">+</span>
                </div>
              </button>
              <button
                onClick={onUndo}
                disabled={!canUndo}
                className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-200 disabled:opacity-30 cursor-pointer"
                title="Desfazer"
                aria-label="Desfazer"
              >
                <Undo2 className="w-[18px] h-[18px] stroke-[1.75]" />
              </button>
              <button
                onClick={onRedo}
                disabled={!canRedo}
                className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-200 disabled:opacity-30 cursor-pointer"
                title="Refazer"
                aria-label="Refazer"
              >
                <Redo2 className="w-[18px] h-[18px] stroke-[1.75]" />
              </button>
            </div>
          </div>

          {/* 3. TIMELINE MULTIPISTA EMPILHADA CAPCUT */}
          {!mobileDrawerOpen && (
            <div className="relative">
              <Timeline
                project={project}
                assets={assets}
                currentTime={currentTime}
                zoom={zoom}
                snapEnabled={snapEnabled}
                selectedClipId={selectedClipId}
                mainAudioMuted={mainAudioMuted}
                onSeek={(t) => {
                  setIsPlaying(false);
                  currentTimeRef.current = t;
                  setCurrentTime(t);
                }}
                onChangeZoom={setZoom}
                onSelectClip={handleSelectClip}
                onDeleteClip={handleDeleteClipById}
                onToggleMainAudioMute={handleToggleMainAudioMute}
                onAddMoreMainMedia={() => addMediaInputRef.current?.click()}
                onAddTextAtPlayhead={() => {
                  handleAddText('Eclipse Edit', false);
                  setActiveTab('text');
                  setMobileDrawerOpen(true);
                }}
                onAddLayerAtPlayhead={() => {
                  setActiveTab('layer');
                  setMobileDrawerOpen(true);
                }}
                onAddEffectAtPlayhead={() => {
                  setActiveTab('fx');
                  setMobileDrawerOpen(true);
                }}
                onOpenOrbitQuickMenu={() => setShowOrbitMenu((v) => !v)}
                onUpdateClipTiming={(clipId, newStart, newDuration) => {
                  const next = project.clips.map((c) =>
                    c.id === clipId ? { ...c, startTime: newStart, duration: newDuration } : c
                  );
                  commitProject({ ...project, clips: next }, false, 'Ajustou tempo na timeline');
                }}
                onReorderMainClip={handleReorderMainClip}
                onOpenTransition={(clipId) => setTransitionClipId(clipId)}
              />

              {/* Quick Floating Menu triggered by Orbit Button (Incl. 1-Tap Editor Theme Color) */}
              {showOrbitMenu && (
                <div className="absolute left-2 bottom-14 z-50 w-56 rounded-xl border border-zinc-800 bg-[#1A1B1E]/95 backdrop-blur-md p-2.5 shadow-2xl space-y-1.5">
                  <div className="px-1 pb-1.5 border-b border-zinc-800/90 space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Cor da Interface
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      {(Object.keys(EDITOR_THEMES) as EditorThemeKey[]).map((key) => {
                        const th = EDITOR_THEMES[key];
                        const isAct = editorTheme === key;
                        return (
                          <button
                            key={key}
                            onClick={() => setEditorTheme(key)}
                            title={th.label}
                            aria-label={`Tema ${th.label}`}
                            style={{ backgroundColor: th.accent }}
                            className={`w-6 h-6 rounded-full cursor-pointer transition ${
                              isAct ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setShowOrbitMenu(false);
                      setActiveTab('edit');
                      setEditSubMode('transform');
                      setMobileDrawerOpen(true);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" style={{ color: activeThemeSpec.accent }} />
                    Tamanho da Camada
                  </button>
                  <button
                    onClick={() => {
                      setShowOrbitMenu(false);
                      addMediaInputRef.current?.click();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-white hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" style={{ color: activeThemeSpec.accent }} />
                    Adicionar Clipe
                  </button>
                  <button
                    onClick={() => {
                      setShowOrbitMenu(false);
                      handleMarkManualBeat();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-white hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" style={{ color: activeThemeSpec.accent }} />
                    Marcar Ritmo Aqui
                  </button>
                  {selectedClip && (
                    <button
                      onClick={() => {
                        setShowOrbitMenu(false);
                        handleDeleteClip();
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-rose-400 hover:bg-rose-500/15 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Apagar Selecionado
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Mobile Expanded Tool Panel (Sempre EMBAIXO do preview de vídeo, nunca sobre o vídeo) */}
          {mobileDrawerOpen && (
            <div className="lg:hidden flex-1 min-h-0 flex flex-col border-t border-zinc-800 bg-[#121316]">
              <div className="px-3 py-2 border-b border-zinc-800/80 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    onClick={() => setMobileDrawerOpen(false)}
                    className="min-h-[30px] px-2 rounded-lg bg-[#1A1B1E] text-zinc-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Timeline
                  </button>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ed-accent)] truncate">
                    {activeTab === 'edit'
                      ? editSubMode === 'transform'
                        ? 'Tamanho & Posição'
                        : 'Editar Clipe'
                      : activeTab === 'audio'
                      ? 'Áudio Pro'
                      : activeTab === 'text'
                      ? 'Texto & Fontes'
                      : activeTab === 'fx'
                      ? 'Efeitos Visuais'
                      : activeTab === 'layer'
                      ? 'Camada / Chroma'
                      : activeTab === 'captions'
                      ? 'Legendas'
                      : activeTab === 'filters'
                      ? 'Filtros'
                      : 'Ajustar Cor & Máscara'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedClip && (
                    <button
                      onClick={handleDeleteClip}
                      className="min-h-[30px] px-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      title="Apagar clipe selecionado"
                    >
                      <Trash2 className="w-3 h-3" />
                      Excluir
                    </button>
                  )}
                  <button
                    onClick={() => setMobileDrawerOpen(false)}
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#1A1B1E] text-zinc-300 text-[11px] font-medium cursor-pointer"
                  >
                    Fechar ▾
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-2.5">{renderToolContent()}</div>
            </div>
          )}

          {/* Desktop keeps Timeline always visible */}
          {mobileDrawerOpen && (
            <div className="hidden lg:block">
              <Timeline
                project={project}
                assets={assets}
                currentTime={currentTime}
                zoom={zoom}
                snapEnabled={snapEnabled}
                selectedClipId={selectedClipId}
                mainAudioMuted={mainAudioMuted}
                onSeek={(t) => {
                  setIsPlaying(false);
                  currentTimeRef.current = t;
                  setCurrentTime(t);
                }}
                onChangeZoom={setZoom}
                onSelectClip={handleSelectClip}
                onDeleteClip={handleDeleteClipById}
                onToggleMainAudioMute={handleToggleMainAudioMute}
                onAddMoreMainMedia={() => addMediaInputRef.current?.click()}
                onAddTextAtPlayhead={() => {
                  handleAddText('Eclipse Edit', false);
                  setActiveTab('text');
                }}
                onAddLayerAtPlayhead={() => setActiveTab('layer')}
                onAddEffectAtPlayhead={() => setActiveTab('fx')}
                onOpenOrbitQuickMenu={() => {
                  setActiveTab('edit');
                  setEditSubMode('transform');
                }}
                onUpdateClipTiming={(clipId, newStart, newDuration) => {
                  const next = project.clips.map((c) =>
                    c.id === clipId ? { ...c, startTime: newStart, duration: newDuration } : c
                  );
                  commitProject({ ...project, clips: next }, false, 'Ajustou tempo na timeline');
                }}
                onReorderMainClip={handleReorderMainClip}
                onOpenTransition={(clipId) => setTransitionClipId(clipId)}
              />
            </div>
          )}
        </div>

        {/* Desktop Side Inspector Panel */}
        <aside className="hidden lg:flex w-[360px] border-l border-zinc-800 bg-[#121316] flex-col shrink-0">
          <div className="p-3 border-b border-zinc-800 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#00E5EE] uppercase tracking-wider">
              Painel de Ferramentas
            </span>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] text-zinc-400 truncate max-w-[110px]">
                {selectedClip ? selectedClip.name : 'Sem seleção'}
              </span>
              {selectedClip && (
                <button
                  onClick={handleDeleteClip}
                  className="px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer hover:bg-rose-500/25 shrink-0"
                  title="Apagar clipe selecionado"
                >
                  <Trash2 className="w-3 h-3" />
                  Excluir
                </button>
              )}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3.5">{renderToolContent()}</div>
        </aside>
      </div>

      {/* 4. BARRA DE FERRAMENTAS INFERIOR (LITERALMENTE IGUAL AO CAPCUT DA FOTO) */}
      {mobileEditStripOpen && !mobileDrawerOpen ? (
        <nav className="relative z-20 bg-[#0B0C0E] border-t border-zinc-900 px-1.5 py-1 flex items-center gap-1 shrink-0">
          <button
            onClick={() => setMobileEditStripOpen(false)}
            className="min-h-[48px] w-9 rounded-lg bg-[#1A1B1E] text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer"
            title="Voltar"
            aria-label="Voltar"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {[
              { label: 'Dividir', icon: Scissors, onClick: handleSplitClip },
              {
                label: 'Tamanho',
                icon: Maximize2,
                accent: true,
                onClick: () => {
                  setActiveTab('edit');
                  setEditSubMode('transform');
                  setMobileDrawerOpen(true);
                },
              },
              {
                label: 'Velocidade',
                icon: Zap,
                onClick: () => {
                  setActiveTab('edit');
                  setEditSubMode('speed');
                  setMobileDrawerOpen(true);
                },
              },
              {
                label: 'Excluir',
                icon: Trash2,
                danger: true,
                onClick: handleDeleteClip,
              },
              { label: 'Mover ◀', icon: ArrowLeft, onClick: () => handleMoveSelectedClip(-1) },
              { label: 'Mover ▶', icon: ArrowRight, onClick: () => handleMoveSelectedClip(1) },
              { label: 'Duplicar', icon: Copy, onClick: handleDuplicateClip },
              { label: 'Congelar', icon: Snowflake, onClick: () => void handleFreezeFrame() },
              {
                label: selectedClip?.reversed ? 'Normal' : 'Reverter',
                icon: Rewind,
                active: selectedClip?.reversed,
                onClick: () => updateSelectedClip({ reversed: !selectedClip?.reversed }),
              },
              {
                label: 'Espelhar H',
                icon: FlipHorizontal,
                active: selectedClip?.flipH,
                onClick: () => updateSelectedClip({ flipH: !selectedClip?.flipH }),
              },
              {
                label: 'Espelhar V',
                icon: FlipVertical,
                active: selectedClip?.flipV,
                onClick: () => updateSelectedClip({ flipV: !selectedClip?.flipV }),
              },
              {
                label: 'Girar',
                icon: RotateCw,
                onClick: () => updateSelectedClip({ rotate90: ((selectedClip?.rotate90 || 0) + 90) % 360 }),
              },
              {
                label: 'Recortar',
                icon: Crop,
                onClick: () => {
                  setActiveTab('adjust');
                  setAdjustSubMode('crop');
                  setMobileDrawerOpen(true);
                },
              },
              {
                label: 'Substituir',
                icon: RefreshCw,
                onClick: () => replaceMediaInputRef.current?.click(),
              },
              {
                label: 'Antes/Depois',
                icon: SplitSquareHorizontal,
                active: beforeAfterMode,
                onClick: () => setBeforeAfterMode((v) => !v),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  onClick={item.onClick}
                  disabled={!selectedClip && item.label !== 'Antes/Depois'}
                  style={
                    !item.danger && (item.active || item.accent)
                      ? { color: activeThemeSpec.accent }
                      : undefined
                  }
                  className={`min-h-[48px] min-w-[56px] px-1.5 py-1 rounded-lg flex flex-col items-center justify-center gap-1 shrink-0 cursor-pointer transition disabled:opacity-35 ${
                    item.danger
                      ? 'text-rose-400'
                      : item.active || item.accent
                      ? ''
                      : 'text-zinc-200 hover:text-white'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] stroke-[1.75]" />
                  <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      ) : (
        <nav className="relative z-20 bg-[#0B0C0E] px-1 py-1.5 flex items-center gap-0.5 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'edit', label: 'Editar', renderIcon: () => <Scissors className="w-[19px] h-[19px] stroke-[1.75]" /> },
              { id: 'audio', label: 'Áudio', renderIcon: () => <Music className="w-[19px] h-[19px] stroke-[1.75]" /> },
              { id: 'text', label: 'Texto', renderIcon: () => <CapCutTextIcon /> },
              { id: 'fx', label: 'Efeitos', renderIcon: () => <CapCutStarOutlineIcon /> },
              { id: 'layer', label: 'Camada', renderIcon: () => <CapCutLayerPictureIcon /> },
              { id: 'captions', label: 'Legendas', renderIcon: () => <CapCutCaptionsIcon /> },
              { id: 'filters', label: 'Filtros', renderIcon: () => <CapCutFilterCirclesIcon /> },
              { id: 'adjust', label: 'Ajustar', renderIcon: () => <SlidersHorizontal className="w-[19px] h-[19px] stroke-[1.75]" /> },
            ] as { id: BottomToolTab; label: string; renderIcon: () => React.ReactNode }[]
          ).map((tab) => {
            const active =
              (tab.id === 'edit' && (mobileEditStripOpen || (activeTab === 'edit' && mobileDrawerOpen))) ||
              (activeTab === tab.id && mobileDrawerOpen);
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'edit' && window.innerWidth < 1024) {
                    setMobileDrawerOpen(false);
                    setMobileEditStripOpen(true);
                  } else {
                    setMobileEditStripOpen(false);
                    setMobileDrawerOpen(true);
                  }
                }}
                style={active ? { color: activeThemeSpec.accent } : undefined}
                className={`min-h-[48px] min-w-[52px] flex-1 px-1 py-1 rounded-lg flex flex-col items-center justify-center gap-1 transition cursor-pointer shrink-0 ${
                  active ? '' : 'text-zinc-200 hover:text-white'
                }`}
              >
                {tab.renderIcon()}
                <span className="text-[10px] font-medium whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Search Tools/Effects Modal */}
      {showSearchModal && (
        <SearchToolsModal
          onClose={() => setShowSearchModal(false)}
          onSelectToolTab={(tab) => {
            setActiveTab(tab);
            setMobileDrawerOpen(true);
          }}
          onAddFx={(fxType, label) => {
            handleAddFx(fxType, label);
            setActiveTab('fx');
            setMobileDrawerOpen(true);
          }}
          onAddTextWithFont={(fontId, fontFamily, label) => {
            const tc = createTextClip(Number(currentTime.toFixed(2)), 3.5, label);
            if (tc.text) {
              tc.text.fontId = fontId;
              tc.text.fontFamily = fontFamily;
            }
            commitProject({ ...project, clips: [...project.clips, tc] }, true, `Adicionou texto ${label}`);
            setSelectedClipId(tc.id);
            setActiveTab('text');
            setMobileDrawerOpen(true);
          }}
          onApplyFilter={(presetName) => {
            const preset = COLOR_FILTER_PRESETS.find((p) => p.name === presetName);
            const target = visualFallbackClip;
            if (preset && target) {
              updateTargetClip(target.id, { color: { ...target.color, ...preset.patch, preset: preset.name } });
              setActiveTab('filters');
              setMobileDrawerOpen(true);
            }
          }}
        />
      )}

      {/* Transitions Modal */}
      {transitionClipId && transitionTargetClip && (
        <TransitionsModal
          current={transitionTargetClip.transitionIn || { type: 'dissolve', duration: 0.7 }}
          onClose={() => setTransitionClipId(null)}
          onApply={(cfg: TransitionConfig, applyToAll: boolean) => {
            const nextClips = project.clips.map((c, idx) => {
              if (applyToAll && c.trackType === 'main' && idx > 0) {
                return { ...c, transitionIn: cfg };
              }
              if (c.id === transitionClipId) {
                return { ...c, transitionIn: cfg };
              }
              return c;
            });
            commitProject({ ...project, clips: nextClips }, true, 'Aplicou transição');
            setTransitionClipId(null);
          }}
        />
      )}

      {/* Export Quality Panel Modal */}
      {showExportModal && (
        <ExportModal
          project={project}
          assets={assets}
          media={mediaMapRef.current}
          settings={exportSettings}
          export4KEnabled={featureFlags.export4KEnabled}
          onExportCompleted={() => void sendTelemetryEvent('exportsCompleted')}
          onChangeSettings={setExportSettings}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {/* Real-Time Collaboration Modal */}
      {showCollabModal && (
        <CollaborationModal
          project={project}
          assets={assets}
          session={collabSession}
          participants={collabParticipants}
          invites={collabInvites}
          requests={collabRequests}
          history={collabHistory}
          isStartingSession={isStartingCollab}
          onStartOrSyncCollab={handleStartOrSyncCollab}
          onRefreshRoom={async () => {
            if (!collabSession) return;
            const snap = await fetchProjectRoom(collabSession);
            setCollabParticipants(snap.participants);
            setCollabInvites(snap.invites);
            setCollabRequests(snap.requests);
            setCollabHistory(snap.history);
          }}
          onClose={() => setShowCollabModal(false)}
        />
      )}
    </div>
  );
};
