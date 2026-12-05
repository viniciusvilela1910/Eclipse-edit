import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  ChevronRight,
  Copy,
  Film,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS, BUILTIN_BACKGROUNDS } from '../data/libraries';
import {
  AdminExclusivePreset,
  AdminSiteConfig,
  AspectRatioId,
  Project,
} from '../types/editor';
import { formatTimecode, getProjectDuration } from '../utils/projectHelpers';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeStudioProps {
  drafts: Project[];
  maintenanceMode?: boolean;
  siteConfig?: AdminSiteConfig;
  onTriggerSecretAdmin?: () => void;
  onLaunchExclusivePreset?: (preset: AdminExclusivePreset) => void;
  onCreateProject: (
    name: string,
    aspectRatio: AspectRatioId,
    files: File[],
    starterBgId?: string
  ) => Promise<void>;
  onOpenProject: (project: Project) => void;
  onDuplicateProject: (project: Project) => void;
  onDeleteProject: (id: string) => void;
}

type HomeTab = 'editar' | 'modelos' | 'recursos' | 'biblioteca' | 'perfil';

const HERO_SLIDES = [
  {
    kicker: 'Estúdio Eclipse · Recursos Pro Liberados',
    title: 'Crie o próximo hit viral',
    ratio: '9:16' as AspectRatioId,
  },
  {
    kicker: '35+ Fontes & Animações TikTok Grátis',
    title: 'Edits com ritmo e estilo único',
    ratio: '9:16' as AspectRatioId,
  },
  {
    kicker: 'Exportação 4K 60 FPS Sem Marca d’Água',
    title: 'Qualidade de cinema no celular',
    ratio: '16:9' as AspectRatioId,
  },
];

// Custom clean SVGs matching the CapCut Home screenshot icons
const CyanGemSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="#00E5EE" aria-hidden="true">
    <path d="M6 3h12l4 6-10 12L2 9l4-6zm1.1 2L4.6 8.8 12 17.7l7.4-8.9L16.9 5H7.1z" />
    <path d="M7.5 6h9l2.4 3.2L12 17.4 5.1 9.2 7.5 6z" opacity="0.85" />
  </svg>
);

const AutoCutSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="5" width="14" height="12" rx="2.5" />
    <polygon points="8.5,9 13,11 8.5,13" fill="currentColor" stroke="none" />
    <path d="M19 10l-2 4h3l-2 4" stroke="#0891B2" />
  </svg>
);

const RetouchSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 14a5 5 0 0010 0v-2a5 5 0 00-10 0v2z" />
    <path d="M6 12c0-4 2.5-6.5 6-6.5 1.8 0 3.2.6 4.2 1.6" />
    <path d="M18 4l.6 1.4L20 6l-1.4.6L18 8l-.6-1.4L16 6l1.4-.6L18 4z" fill="#0891B2" stroke="none" />
  </svg>
);

const TextAiSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="16" height="13" rx="2.5" />
    <path d="M8 8.5h6M11 8.5v5" />
    <circle cx="18" cy="17.5" r="3.2" fill="currentColor" stroke="none" />
    <path d="M16.8 17.8l1.2-1.3 1.2 1.3" stroke="#fff" strokeWidth="1.4" />
  </svg>
);

const PhotoToolsSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="5" width="15" height="13" rx="2.5" />
    <path d="M4.5 15l3.5-3.5 3 3 2-2 2.5 2.5" />
    <circle cx="8" cy="9" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="18" cy="17.5" r="3.2" fill="currentColor" stroke="none" />
    <path d="M16.8 17.8l1.2-1.3 1.2 1.3" stroke="#fff" strokeWidth="1.4" />
  </svg>
);

const CaptureRecordSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11.5" cy="12" r="7.5" />
    <circle cx="11.5" cy="12" r="2.2" fill="currentColor" stroke="none" />
    <circle cx="17.5" cy="16.5" r="3.2" fill="currentColor" stroke="none" />
    <path d="M16.3 16.8l1.2-1.3 1.2 1.3" stroke="#fff" strokeWidth="1.4" />
  </svg>
);

const EnhanceWandSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20L15 9l2.5 2.5L6.5 22 4 20z" />
    <path d="M13 5l.8 1.6L15.4 7.4l-1.6.8L13 9.8l-.8-1.6-1.6-.8 1.6-.8L13 5z" fill="#0891B2" stroke="none" />
    <path d="M19 12l.6 1.2 1.2.6-1.2.6-.6 1.2-.6-1.2-1.2-.6 1.2-.6L19 12z" fill="currentColor" stroke="none" />
  </svg>
);

const CoverMakerSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="4" width="12" height="16" rx="2.5" />
    <path d="M19 7v10" opacity="0.65" />
    <path d="M8.5 13.5l3-3 1.5 1.5-3 3H8.5v-1.5z" />
  </svg>
);

const AutoCaptionsSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2" />
    <path d="M10.5 10.2a2.2 2.2 0 00-2.5 2c0 1.3 1 2 2.5 2M15.8 10.2a2.2 2.2 0 00-2.5 2c0 1.3 1 2 2.5 2" />
  </svg>
);

const SmartCutSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="17" r="2.2" />
    <circle cx="16" cy="17" r="2.2" />
    <path d="M9.5 15.3L16 6M14.5 15.3L8 6" />
    <path d="M5 6l.6 1.2L6.8 7.8l-1.2.6L5 9.6l-.6-1.2L3.2 7.8l1.2-.6L5 6z" fill="#0891B2" stroke="none" />
  </svg>
);

const RemoveBgSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="5" width="14" height="14" rx="2.5" strokeDasharray="2.5 2" opacity="0.65" />
    <circle cx="11" cy="10" r="2.3" />
    <path d="M7.2 16.5c.8-2 2.2-2.8 3.8-2.8s3 .8 3.8 2.8" />
    <path d="M18.5 4l.6 1.3 1.3.6-1.3.6-.6 1.3-.6-1.3-1.3-.6 1.3-.6.6-1.3z" fill="#0891B2" stroke="none" />
  </svg>
);

const LayersGridSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="4" width="14" height="14" rx="2.5" />
    <path d="M8 18v1.5A1.5 1.5 0 009.5 21h9a1.5 1.5 0 001.5-1.5v-9A1.5 1.5 0 0018.5 9H18" />
    <path d="M6 14.5l3-3 2.5 2.5 2-2 3.5 3.5" />
  </svg>
);

const OrbitCyanTabSvg: React.FC<{ active?: boolean }> = ({ active }) => (
  <svg
    viewBox="0 0 24 24"
    className="w-5 h-5"
    fill="none"
    stroke={active ? '#0891B2' : 'currentColor'}
    strokeWidth="1.8"
    aria-hidden="true"
  >
    <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-35 12 12)" />
    <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(35 12 12)" />
    <circle cx="12" cy="12" r="2" fill={active ? '#00E5EE' : 'currentColor'} stroke="none" />
  </svg>
);

const TemplatesTabSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="4" y="4" width="11" height="16" rx="2" />
    <path d="M18 7v10" strokeLinecap="round" />
  </svg>
);

export const HomeStudio: React.FC<HomeStudioProps> = ({
  drafts,
  maintenanceMode = false,
  siteConfig,
  onTriggerSecretAdmin,
  onLaunchExclusivePreset,
  onCreateProject,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
}) => {
  const [activeTab, setActiveTab] = useState<HomeTab>('editar');
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showProInfoModal, setShowProInfoModal] = useState(false);
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);

  const [projectName, setProjectName] = useState('Meu Edit Pro');
  const [selectedRatio, setSelectedRatio] = useState<AspectRatioId>('9:16');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectedBgId, setSelectedBgId] = useState<string | undefined>(undefined);
  const [isCreating, setIsCreating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const quickVideoInputRef = useRef<HTMLInputElement>(null);
  const quickPhotoInputRef = useRef<HTMLInputElement>(null);
  const draftsStripRef = useRef<HTMLDivElement>(null);

  // Discrete 5-consecutive-taps in 3s on empty background space of the "Eu" tab
  const secretTapRef = useRef<{ count: number; lastTs: number }>({ count: 0, lastTs: 0 });
  const handleProfileEmptyBgTap = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, select, label, [data-profile-card]')) {
      return;
    }
    const now = Date.now();
    if (now - secretTapRef.current.lastTs > 3000) {
      secretTapRef.current = { count: 1, lastTs: now };
      return;
    }
    const nextCount = secretTapRef.current.count + 1;
    if (nextCount >= 5) {
      secretTapRef.current = { count: 0, lastTs: 0 };
      onTriggerSecretAdmin?.();
    } else {
      secretTapRef.current = { count: nextCount, lastTs: now };
    }
  };

  const activeAnnouncements = useMemo(
    () =>
      (siteConfig?.announcements || []).filter(
        (a) => a.active && !dismissedAnnIds.includes(a.id)
      ),
    [siteConfig?.announcements, dismissedAnnIds]
  );

  const activeExclusivePresets = useMemo(
    () => (siteConfig?.exclusivePresets || []).filter((p) => p.active),
    [siteConfig?.exclusivePresets]
  );

  const handleOpenNewProject = (ratio: AspectRatioId = '9:16') => {
    setProjectName(`Edit ${drafts.length + 1}`);
    setSelectedRatio(ratio);
    setSelectedFiles([]);
    setSelectedBgId(undefined);
    setShowNewModal(true);
  };

  const handleFilesChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      setShowNewModal(false);
      void onCreateProject(projectName.trim() || `Edit ${drafts.length + 1}`, selectedRatio, files);
      e.target.value = '';
    }
  };

  const handleQuickVideoFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    void onCreateProject(`Edit ${drafts.length + 1}`, '9:16', files);
    e.target.value = '';
  };

  const handleQuickPhotoFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    void onCreateProject(`Foto ${drafts.length + 1}`, '4:5', files);
    e.target.value = '';
  };

  const handleConfirmCreate = async () => {
    setIsCreating(true);
    try {
      await onCreateProject(
        projectName.trim() || 'Novo Projeto',
        selectedRatio,
        selectedFiles,
        selectedFiles.length === 0 ? selectedBgId || 'bg-eclipse' : undefined
      );
      setShowNewModal(false);
    } finally {
      setIsCreating(false);
    }
  };

  const handleToolShortcut = (ratio: AspectRatioId = '9:16', label?: string) => {
    if (drafts.length > 0) {
      onOpenProject(drafts[0]);
      return;
    }
    setProjectName(label || `Edit ${drafts.length + 1}`);
    setSelectedRatio(ratio);
    setSelectedFiles([]);
    setShowNewModal(true);
  };

  const filteredDrafts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return drafts;
    return drafts.filter((d) => d.name.toLowerCase().includes(q) || d.aspectRatio.includes(q));
  }, [drafts, searchQuery]);

  const currentHero = HERO_SLIDES[heroSlideIdx];

  const STUDIO_TOOLS = [
    { label: 'AutoCut', icon: AutoCutSvg, onClick: () => handleOpenNewProject('9:16') },
    { label: 'Retoque', icon: RetouchSvg, onClick: () => handleToolShortcut('9:16', 'Retoque Pro') },
    { label: 'Texto & Fontes', icon: TextAiSvg, onClick: () => handleToolShortcut('9:16', 'Tipografia') },
    { label: 'Ferramentas de foto', icon: PhotoToolsSvg, onClick: () => quickPhotoInputRef.current?.click() },
    { label: 'Capturar e gravar', icon: CaptureRecordSvg, onClick: () => handleToolShortcut('9:16', 'Gravação') },
    { label: 'Aprimorar 4K', icon: EnhanceWandSvg, onClick: () => handleToolShortcut('9:16', 'Edit 4K') },
    { label: 'Criador de capas', icon: CoverMakerSvg, onClick: () => handleOpenNewProject('16:9') },
    { label: 'Legendas rápidas', icon: AutoCaptionsSvg, onClick: () => handleToolShortcut('9:16', 'Legendas TikTok') },
    { label: 'Cortes & Ritmo', icon: SmartCutSvg, onClick: () => handleToolShortcut('9:16', 'Edit Ritmo') },
    { label: 'Remover fundo', icon: RemoveBgSvg, onClick: () => handleToolShortcut('9:16', 'Chroma Key') },
    { label: 'Camadas & PiP', icon: LayersGridSvg, onClick: () => handleToolShortcut('9:16', 'Camadas Pro') },
    { label: 'Espaço', icon: Folder, onClick: () => setActiveTab('biblioteca') },
  ];

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return STUDIO_TOOLS;
    return STUDIO_TOOLS.filter((t) => t.label.toLowerCase().includes(q));
  }, [searchQuery, drafts]);

  return (
    <div className="relative min-h-[100dvh] bg-[#F4FDFF] text-[#091418] flex flex-col overflow-x-hidden pb-20">
      {/* Hidden instant gallery pickers (1-tap direct launch) */}
      <input
        ref={quickVideoInputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        onChange={handleQuickVideoFiles}
        className="hidden"
      />
      <input
        ref={quickPhotoInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleQuickPhotoFiles}
        className="hidden"
      />

      {/* Clearly visible "67" watermark in Cyan behind the Home Studio */}
      <div
        className="fixed inset-0 z-0 pointer-events-none select-none flex items-center justify-center overflow-hidden"
        aria-hidden="true"
      >
        <span className="font-display font-black text-[230px] sm:text-[350px] lg:text-[430px] leading-none tracking-tighter text-[#06B6D4]/[0.15]">
          67
        </span>
      </div>

      {/* Corner Credits: @devid yamal, @neymel melhores editores */}
      <div className="fixed bottom-16 right-3 sm:right-5 z-20 select-none text-right pointer-events-none">
        <p className="text-[11px] sm:text-xs font-semibold tracking-wide text-[#0E7490]/85 bg-[#F4FDFF]/75 backdrop-blur-xs px-2 py-0.5 rounded-md">
          <span className="text-[#0891B2] font-bold">@devid yamal</span>
          <span className="text-slate-400">, </span>
          <span className="text-[#06B6D4] font-bold">@neymel</span>
          <span className="text-slate-600"> melhores editores</span>
        </p>
      </div>

      {maintenanceMode && (
        <div className="relative z-20 bg-[#120B24] text-[#FBBF24] border-b border-[#F59E0B]/40 px-4 py-2 text-center text-xs font-semibold">
          Estúdio em atualização programada — seus projetos salvos e edição local continuam funcionando normalmente.
        </div>
      )}

      {/* MAIN TAB: EDITAR (Literally matching the CapCut Home Screenshot in Cyan!) */}
      {activeTab === 'editar' && (
        <main className="relative z-10 flex-1 w-full">
          {/* 1. CYAN HERO BANNER TOP */}
          <section className="relative w-full overflow-hidden bg-gradient-to-b from-[#03232E] via-[#087E99] via-72% to-[#E6FBFF] pt-3 pb-14 sm:pt-4 sm:pb-16">
            {/* Cyan Bokeh & Studio Light Glows */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
              <div className="absolute -top-10 -left-10 w-56 h-56 rounded-full bg-[#00E5EE]/30 blur-2xl" />
              <div className="absolute top-6 right-8 w-44 h-44 rounded-full bg-[#22D3EE]/35 blur-xl" />
              <div className="absolute top-12 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-[#67E8F9]/25 blur-3xl" />
              <div className="absolute top-8 left-12 w-12 h-12 rounded-full bg-[#A5F3FC]/35 blur-md" />
              <div className="absolute top-20 right-24 w-16 h-16 rounded-full bg-[#00E5EE]/30 blur-md" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#E6FBFF] from-5% via-[#053B4C]/45 via-38% to-[#02171F]/65" />
            </div>

            <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 space-y-12 sm:space-y-16">
              {/* Hero Top Floating Bar */}
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => setShowProInfoModal(true)}
                  className="min-h-[38px] max-w-[82%] inline-flex items-center gap-2 rounded-full bg-[#051B24]/45 backdrop-blur-md border border-white/20 px-3.5 py-1.5 text-left text-xs font-medium text-white hover:bg-[#051B24]/60 transition cursor-pointer"
                >
                  <CyanGemSvg />
                  <span className="truncate">
                    Eclipse Edit · Todas as funções Pro R$0
                  </span>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="hidden sm:block">
                    <PWAInstallButton />
                  </div>
                  <button
                    onClick={() => setShowSearchBar((s) => !s)}
                    className="w-10 h-10 rounded-full bg-[#051B24]/40 backdrop-blur-md border border-white/20 text-white flex items-center justify-center hover:bg-[#051B24]/60 transition cursor-pointer"
                    aria-label="Buscar ferramentas e rascunhos"
                    title="Buscar"
                  >
                    <Search className="w-[18px] h-[18px]" />
                  </button>
                </div>
              </div>

              {/* Optional expandable inline search bar */}
              {showSearchBar && (
                <div className="flex items-center gap-2 bg-white/95 backdrop-blur-md rounded-2xl px-3.5 py-2 shadow-lg border border-[#A5F3FC]">
                  <Search className="w-4 h-4 text-[#0891B2] shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar ferramentas ou projetos salvos..."
                    className="flex-1 bg-transparent text-sm text-[#091418] placeholder:text-slate-400 focus:outline-none"
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}

              {/* Hero Bottom Headlines + Slide Indicators */}
              <div className="flex items-end justify-between gap-4 pt-2">
                <button
                  onClick={() => handleOpenNewProject(currentHero.ratio)}
                  className="text-left group cursor-pointer"
                >
                  <p className="text-xs sm:text-sm font-medium text-cyan-50/95 drop-shadow-[0_1px_6px_rgba(2,23,31,0.75)]">
                    {currentHero.kicker}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(2,23,31,0.75)]">
                      {currentHero.title}
                    </h1>
                    <span className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center text-white group-hover:translate-x-0.5 transition">
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 pb-1.5 shrink-0">
                  {HERO_SLIDES.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setHeroSlideIdx(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className={`h-1 rounded-full transition-all cursor-pointer ${
                        idx === heroSlideIdx ? 'w-5 bg-white' : 'w-2 bg-white/45'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* CONTENT CONTAINER BELOW HERO */}
          <div className="max-w-5xl mx-auto px-3.5 sm:px-6 -mt-9 relative z-20 space-y-5">
            {/* 2. TWO BIG ICE-CYAN ACTION CARDS SIDE-BY-SIDE ("Novo vídeo" & "Editar foto") */}
            <div className="grid grid-cols-12 gap-2.5 sm:gap-4">
              <button
                onClick={() => quickVideoInputRef.current?.click()}
                className="col-span-7 min-h-[110px] sm:min-h-[126px] rounded-2xl bg-gradient-to-b from-[#DDF9FD] to-[#CCF4FA] hover:from-[#CEF6FC] hover:to-[#BCEEF8] border border-[#9FE8F5] shadow-[0_6px_20px_rgba(8,145,178,0.10)] flex flex-col items-center justify-center gap-2.5 transition active:scale-[0.99] cursor-pointer"
              >
                <span className="w-8 h-8 rounded-lg bg-[#091418] text-white flex items-center justify-center shadow-sm">
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </span>
                <span className="text-[15px] sm:text-base font-bold text-[#091418]">
                  Novo vídeo
                </span>
              </button>

              <button
                onClick={() => quickPhotoInputRef.current?.click()}
                className="relative col-span-5 min-h-[110px] sm:min-h-[126px] rounded-2xl bg-gradient-to-b from-[#DDF9FD] to-[#CCF4FA] hover:from-[#CEF6FC] hover:to-[#BCEEF8] border border-[#9FE8F5] shadow-[0_6px_20px_rgba(8,145,178,0.10)] flex flex-col items-center justify-center gap-2.5 transition active:scale-[0.99] cursor-pointer"
              >
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-white/90 text-[10px] font-semibold text-[#0891B2] shadow-xs">
                  4K Grátis
                </span>
                <span className="w-8 h-8 rounded-lg bg-[#091418] text-white flex items-center justify-center shadow-sm">
                  <ImageIcon className="w-4 h-4" />
                </span>
                <span className="text-[15px] sm:text-base font-bold text-[#091418]">
                  Editar foto
                </span>
              </button>
            </div>

            {/* 3. HORIZONTAL SAVED DRAFTS ROW (Exact match to CapCut 1202-05 strip) */}
            <div className="relative">
              <div
                ref={draftsStripRef}
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pr-12"
              >
                {filteredDrafts.length > 0 ? (
                  filteredDrafts.map((draft) => (
                    <button
                      key={draft.id}
                      onClick={() => onOpenProject(draft)}
                      className="relative w-[74px] h-[74px] sm:w-[88px] sm:h-[88px] rounded-xl overflow-hidden bg-[#07181E] border border-[#A5F3FC]/70 shrink-0 group cursor-pointer text-left"
                      title={`Abrir ${draft.name}`}
                    >
                      {draft.thumbnailDataUrl ? (
                        <img
                          src={draft.thumbnailDataUrl}
                          alt={draft.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#083344] to-[#0E7490]">
                          <Film className="w-5 h-5 text-[#67E8F9]" />
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
                      <div className="absolute bottom-1 left-1.5 right-1 flex items-center gap-1 text-[10px] font-medium text-white font-mono-tabular truncate">
                        <Scissors className="w-2.5 h-2.5 shrink-0 text-[#67E8F9]" />
                        <span className="truncate">{draft.name}</span>
                      </div>
                    </button>
                  ))
                ) : (
                  ASPECT_RATIOS.slice(0, 4).map((ratio) => (
                    <button
                      key={ratio.id}
                      onClick={() => handleOpenNewProject(ratio.id)}
                      className="relative w-[74px] h-[74px] sm:w-[88px] sm:h-[88px] rounded-xl overflow-hidden bg-[#071D26] border border-[#67E8F9]/50 shrink-0 flex flex-col items-center justify-center gap-1 text-white hover:bg-[#0B2D3A] transition cursor-pointer"
                    >
                      <span className="text-xs font-bold font-mono-tabular text-[#00E5EE]">
                        {ratio.label}
                      </span>
                      <div className="flex items-center gap-1 text-[10px] text-cyan-100/90">
                        <Scissors className="w-2.5 h-2.5" />
                        <span>{ratio.subtitle.split('/')[0]}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Frosted right ">" arrow button matching CapCut screenshot */}
              <button
                onClick={() => setActiveTab('biblioteca')}
                className="absolute right-0 top-0 bottom-0 w-10 sm:w-12 rounded-xl bg-[#CFEAF0]/90 hover:bg-[#BAE2EB] backdrop-blur-sm border border-[#A5F3FC] text-[#0E7490] flex items-center justify-center shadow-sm cursor-pointer"
                title="Ver todos os rascunhos salvos"
                aria-label="Ver todos os projetos"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* PUBLISHED ADM ANNOUNCEMENTS & EXCLUSIVE PRESETS */}
            {(activeAnnouncements.length > 0 || activeExclusivePresets.length > 0) && (
              <section className="space-y-3">
                {activeAnnouncements.map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-2xl border border-[#67E8F9] bg-white/95 backdrop-blur-sm p-3.5 shadow-sm flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#0891B2]/15 text-[#0891B2] flex items-center justify-center shrink-0">
                        <Megaphone className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-[#0891B2] text-white text-[10px] font-extrabold uppercase">
                            {ann.kind}
                          </span>
                          <span className="text-xs font-extrabold text-[#042430] truncate">
                            {ann.title}
                          </span>
                        </div>
                        <p className="text-xs text-[#0E7490] mt-1 leading-relaxed">{ann.message}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setDismissedAnnIds((prev) => [...prev, ann.id])}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                      aria-label="Dispensar aviso"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}

                {activeExclusivePresets.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#083344] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#0891B2]" />
                        Presets Exclusivos Oficiais
                      </h2>
                    </div>
                    <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                      {activeExclusivePresets.map((preset) => (
                        <button
                          key={preset.id}
                          onClick={() => {
                            if (onLaunchExclusivePreset) {
                              onLaunchExclusivePreset(preset);
                            } else {
                              handleOpenNewProject(preset.ratio);
                            }
                          }}
                          className="min-w-[200px] max-w-[230px] rounded-2xl border border-[#67E8F9] bg-gradient-to-br from-[#062836] to-[#0891B2] p-3.5 text-left text-white shrink-0 hover:brightness-110 transition cursor-pointer shadow-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#00E5EE] text-[#042430] text-[10px] font-black">
                              {preset.badge}
                            </span>
                            <span className="text-[10px] font-mono-tabular text-cyan-100">
                              {preset.ratio}
                            </span>
                          </div>
                          <div className="text-sm font-extrabold mt-2 truncate">{preset.name}</div>
                          <p className="text-[11px] text-cyan-100/90 mt-0.5 line-clamp-2">
                            {preset.description}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 4. 3-COLUMN STUDIO TOOLS SHORTCUT GRID (Clean Dark Icons + Centered Labels on Cyan-White) */}
            <section className="pt-2 pb-4">
              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-y-6 gap-x-2">
                {filteredTools.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.label}
                      onClick={tool.onClick}
                      className="min-h-[64px] flex flex-col items-center justify-start gap-2 px-1 py-1.5 rounded-xl hover:bg-[#CCF4FA]/50 transition cursor-pointer text-[#091418]"
                    >
                      <div className="w-9 h-9 flex items-center justify-center text-[#0F172A]">
                        <Icon />
                      </div>
                      <span className="text-[12px] font-medium text-center leading-tight text-[#0F172A]">
                        {tool.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </main>
      )}

      {/* TAB: MODELOS (Proporções Prontas & Fundos) */}
      {activeTab === 'modelos' && (
        <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-2xl font-extrabold text-[#042430]">
                Modelos &amp; Proporções
              </h1>
              <p className="text-xs text-[#0E7490] mt-0.5">
                Escolha um formato pronto ou fundo gradiente para começar no estúdio
              </p>
            </div>
            <button
              onClick={() => handleOpenNewProject('9:16')}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#00E5EE] text-[#05181E] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Novo Projeto
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {ASPECT_RATIOS.map((ratio) => (
              <button
                key={ratio.id}
                onClick={() => handleOpenNewProject(ratio.id)}
                className="rounded-2xl border border-[#A5F3FC] bg-white/85 hover:bg-[#E0FAFE] p-4 flex flex-col items-center justify-center gap-3 text-center transition cursor-pointer shadow-xs"
              >
                <div className="w-12 h-12 rounded-xl bg-[#E0FAFE] border border-[#67E8F9] flex items-center justify-center">
                  <div
                    className="border-2 border-[#0891B2] bg-[#00E5EE]/25 rounded-[3px]"
                    style={{
                      width:
                        ratio.width >= ratio.height
                          ? '26px'
                          : `${Math.max(12, Math.round(26 * (ratio.width / ratio.height)))}px`,
                      height:
                        ratio.height >= ratio.width
                          ? '26px'
                          : `${Math.max(10, Math.round(26 * (ratio.height / ratio.width)))}px`,
                    }}
                  />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#091418] font-mono-tabular">
                    {ratio.label}
                  </div>
                  <div className="text-[11px] text-[#0E7490]">{ratio.subtitle}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-[#042430]">
              Fundos Prontos para Edits
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {BUILTIN_BACKGROUNDS.map((bg) => (
                <button
                  key={bg.id}
                  onClick={() => {
                    setSelectedBgId(bg.id);
                    setSelectedFiles([]);
                    setShowNewModal(true);
                  }}
                  className="h-24 rounded-2xl border border-[#67E8F9] overflow-hidden relative group cursor-pointer shadow-xs"
                  style={{ background: bg.style }}
                >
                  <span className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent text-xs font-semibold text-white text-left">
                    {bg.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </main>
      )}

      {/* TAB: RECURSOS (100% Free Pro Overview) */}
      {activeTab === 'recursos' && (
        <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          <div className="rounded-2xl bg-gradient-to-r from-[#042F3D] to-[#0891B2] text-white p-5 sm:p-6 shadow-md">
            <div className="flex items-center gap-2 text-[#00E5EE] text-xs font-bold uppercase tracking-wider mb-1">
              <CyanGemSvg />
              <span>Eclipse Edit · 100% Gratuito</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold">
              Todas as funções Pro liberadas sem marca d&apos;água
            </h1>
            <p className="text-xs sm:text-sm text-cyan-100 mt-1">
              Nenhum plano pago, nenhum cadeado e nenhuma marca d&apos;água na exportação.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { title: 'Timeline Multipista & PiP', desc: 'Camadas de vídeo, overlays, modos de mesclagem e opacidade.' },
              { title: 'Keyframes & Rastreamento', desc: 'Animação suave (Linear, Ease-In/Out, Elástico) e Motion Tracking.' },
              { title: '35+ Fontes & DaFont (.ttf/.otf)', desc: 'Arial Narrow, Thisappeal, Carloser, Trilha Estelar, Italiano e mais.' },
              { title: 'Áudio Pro, Auto-Beat & 8D', desc: 'Extração de áudio, marcador de batida, voz robô e espacial 8D.' },
              { title: 'Chroma Key & Máscaras', desc: 'Conta-gotas, remoção de fundo e recortes geométricos.' },
              { title: 'Exportação até 4K 60 FPS', desc: 'Qualidade máxima sem marca d’água direto para o dispositivo.' },
            ].map((item) => (
              <button
                key={item.title}
                onClick={() => handleOpenNewProject('9:16')}
                className="rounded-2xl border border-[#A5F3FC] bg-white/90 hover:bg-[#E0FAFE] p-4 text-left transition cursor-pointer"
              >
                <div className="text-sm font-bold text-[#091418]">{item.title}</div>
                <p className="text-xs text-[#0E7490] mt-1">{item.desc}</p>
              </button>
            ))}
          </div>
        </main>
      )}

      {/* TAB: BIBLIOTECA (Full Drafts Manager with Open / Duplicate / Delete) */}
      {activeTab === 'biblioteca' && (
        <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-extrabold text-[#042430]">
                Biblioteca &amp; Rascunhos
              </h1>
              <p className="text-xs text-[#0E7490] mt-0.5">
                Salvos automaticamente no aparelho ({drafts.length}{' '}
                {drafts.length === 1 ? 'projeto' : 'projetos'})
              </p>
            </div>
            <button
              onClick={() => handleOpenNewProject('9:16')}
              className="min-h-[42px] px-4 rounded-xl bg-[#00E5EE] text-[#05181E] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              Novo Projeto
            </button>
          </div>

          {drafts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#67E8F9] bg-white/80 p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#E0FAFE] text-[#0891B2] flex items-center justify-center mx-auto">
                <Film className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#091418]">Nenhum rascunho ainda</h3>
              <p className="text-xs text-[#0E7490] max-w-sm mx-auto">
                Crie um novo projeto para editar vídeos e fotos da sua galeria sem limites.
              </p>
              <button
                onClick={() => handleOpenNewProject('9:16')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0891B2] px-5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Criar Primeiro Projeto
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {drafts.map((draft) => {
                const dur = getProjectDuration(draft);
                const dateStr = new Date(draft.updatedAt).toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={draft.id}
                    className="group rounded-2xl border border-[#A5F3FC] bg-white/90 overflow-hidden shadow-xs hover:border-[#0891B2] transition flex flex-col"
                  >
                    <button
                      onClick={() => onOpenProject(draft)}
                      className="relative aspect-video w-full bg-[#06181F] flex items-center justify-center overflow-hidden cursor-pointer text-left"
                    >
                      {draft.thumbnailDataUrl ? (
                        <img
                          src={draft.thumbnailDataUrl}
                          alt={draft.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-[#67E8F9]">
                          <Layers className="w-7 h-7" />
                          <span className="text-xs">{draft.aspectRatio}</span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-white font-mono-tabular">
                        <span>{draft.aspectRatio}</span>
                        <span>{formatTimecode(dur)}</span>
                      </div>
                    </button>

                    <div className="p-3.5 flex items-center justify-between gap-2">
                      <button
                        onClick={() => onOpenProject(draft)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <h3 className="text-sm font-bold text-[#091418] truncate">
                          {draft.name}
                        </h3>
                        <p className="text-xs text-[#0E7490] mt-0.5 truncate">
                          {draft.clips.length} {draft.clips.length === 1 ? 'camada' : 'camadas'} ·{' '}
                          {dateStr}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => onOpenProject(draft)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#0891B2] hover:bg-[#E0FAFE] transition cursor-pointer"
                          title="Abrir"
                          aria-label="Abrir projeto"
                        >
                          <FolderOpen className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDuplicateProject(draft)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#091418] hover:bg-[#E0FAFE] transition cursor-pointer"
                          title="Duplicar"
                          aria-label="Duplicar projeto"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteProject(draft.id)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Excluir"
                          aria-label="Excluir projeto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      )}

      {/* TAB: PERFIL / APP PWA ("Eu") */}
      {activeTab === 'perfil' && (
        <main
          onClick={handleProfileEmptyBgTap}
          className="relative z-10 flex-1 min-h-[calc(100dvh-56px)] max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5"
        >
          <div
            data-profile-card
            className="rounded-2xl border border-[#A5F3FC] bg-white/90 p-5 flex items-center justify-between gap-4 flex-wrap"
          >
            <div className="flex items-center gap-3.5">
              <img src="./icon-192.png" alt="Eclipse Edit" className="w-14 h-14 rounded-2xl shadow-sm" />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-xl font-extrabold text-[#042430]">
                    Eclipse Edit
                  </h1>
                  {siteConfig?.officialAdmBadge && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-gradient-to-r from-[#7F1D1D] to-[#EF4444] text-white text-[10px] font-extrabold tracking-wide shadow-sm">
                      <Award className="w-3 h-3" />
                      Criador / ADM Oficial
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#0891B2] font-semibold mt-0.5">
                  100% Gratuito · Sem marca d&apos;água
                </p>
              </div>
            </div>
            <PWAInstallButton />
          </div>

          <div
            data-profile-card
            className="rounded-2xl border border-[#A5F3FC] bg-white/90 p-5 space-y-2"
          >
            <h2 className="text-sm font-bold text-[#091418]">Créditos do Estúdio</h2>
            <p className="text-sm font-semibold text-[#0891B2]">
              @devid yamal, @neymel melhores editores
            </p>
            <p className="text-xs text-slate-600">
              Todos os projetos ficam salvos localmente no seu aparelho (funciona offline como PWA).
            </p>
          </div>
        </main>
      )}

      {/* 5. FIXED CAPCUT-STYLE BOTTOM NAVIGATION BAR */}
      <nav className="fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-[#CBEFF5] px-2 flex items-center justify-around">
        {(
          [
            {
              id: 'editar',
              label: 'Editar',
              renderIcon: (active: boolean) => (
                <Scissors
                  className={`w-5 h-5 ${active ? 'text-[#091418] stroke-[2.2]' : 'text-slate-400'}`}
                />
              ),
            },
            {
              id: 'modelos',
              label: 'Modelos',
              renderIcon: () => <TemplatesTabSvg />,
            },
            {
              id: 'recursos',
              label: 'Estúdio Pro',
              renderIcon: (active: boolean) => <OrbitCyanTabSvg active={active} />,
            },
            {
              id: 'biblioteca',
              label: 'Biblioteca',
              badge: drafts.length > 0 ? drafts.length : undefined,
              renderIcon: () => <Folder className="w-5 h-5" />,
            },
            {
              id: 'perfil',
              label: 'Eu',
              renderIcon: () => <User className="w-5 h-5" />,
            },
          ] as {
            id: HomeTab;
            label: string;
            badge?: number;
            renderIcon: (active: boolean) => React.ReactNode;
          }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative min-h-[44px] min-w-[54px] flex flex-col items-center justify-center gap-0.5 px-2 cursor-pointer transition ${
                active ? 'text-[#091418] font-bold' : 'text-slate-400 hover:text-[#0891B2]'
              }`}
            >
              <div className="relative">
                {tab.renderIcon(active)}
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#00E5EE] text-[#05181E] text-[9px] font-bold flex items-center justify-center">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] leading-none">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Free Pro Guarantee Info Modal */}
      {showProInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#A5F3FC] bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CyanGemSvg />
                <h2 className="font-display text-lg font-extrabold text-[#042430]">
                  Eclipse Edit 100% Grátis
                </h2>
              </div>
              <button
                onClick={() => setShowProInfoModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Todas as ferramentas profissionais — exportação 4K 60 FPS, 35+ fontes + DaFont,
              Keyframes, Chroma Key, Áudio 8D e transições — já estão liberadas gratuitamente e sem
              marca d&apos;água.
            </p>
            <button
              onClick={() => {
                setShowProInfoModal(false);
                handleOpenNewProject('9:16');
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#00E5EE] text-[#05181E] text-sm font-bold cursor-pointer hover:brightness-105 transition"
            >
              Criar Novo Projeto Agora
            </button>
          </div>
        </div>
      )}

      {/* New Project Modal (Cyan Theme) */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#A5F3FC] bg-white text-[#091418] p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-extrabold text-[#042430]">Novo Projeto</h2>
              <button
                onClick={() => setShowNewModal(false)}
                className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-cyan-50 cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#083344]">Nome do Projeto</label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Ex: Edit Viral Ciano 4K"
                className="w-full min-h-[44px] rounded-xl border border-[#A5F3FC] bg-[#F4FDFF] px-3.5 text-sm text-[#091418] focus:border-[#0891B2] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#083344]">Proporção da Tela</label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {ASPECT_RATIOS.map((r) => {
                  const active = selectedRatio === r.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setSelectedRatio(r.id)}
                      className={`min-h-[52px] rounded-xl border px-2 py-2 text-center transition cursor-pointer ${
                        active
                          ? 'border-[#0891B2] bg-[#CFFAFE] text-[#042430]'
                          : 'border-[#E0F2FE] bg-[#F8FEFF] text-slate-600 hover:border-[#67E8F9]'
                      }`}
                    >
                      <div className="text-xs font-bold font-mono-tabular">{r.label}</div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        {r.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#083344]">
                Mídias da Galeria (múltiplos vídeos e fotos)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,image/*"
                multiple
                onChange={handleFilesChosen}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[84px] rounded-xl border-2 border-dashed border-[#67E8F9] bg-[#F4FDFF] p-4 flex flex-col items-center justify-center gap-1.5 hover:bg-[#E0FAFE] transition cursor-pointer"
              >
                <div className="flex items-center gap-2 text-[#0891B2] text-sm font-bold">
                  <ImageIcon className="w-4 h-4" />
                  <span>Selecionar Vídeos e Fotos</span>
                </div>
                <span className="text-xs text-slate-500">
                  {selectedFiles.length > 0
                    ? `${selectedFiles.length} arquivo(s) selecionado(s): ${selectedFiles
                        .map((f) => f.name)
                        .slice(0, 2)
                        .join(', ')}`
                    : 'Toque para escolher múltiplos arquivos do celular ou PC'}
                </span>
              </button>
            </div>

            {selectedFiles.length === 0 && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#083344]">
                  Ou iniciar com Fundo Pronto
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {BUILTIN_BACKGROUNDS.map((bg) => {
                    const active = (selectedBgId || 'bg-eclipse') === bg.id;
                    return (
                      <button
                        key={bg.id}
                        onClick={() => setSelectedBgId(bg.id)}
                        className={`relative h-12 rounded-xl border overflow-hidden cursor-pointer ${
                          active
                            ? 'border-[#0891B2] ring-2 ring-[#00E5EE]'
                            : 'border-slate-300'
                        }`}
                        style={{ background: bg.style }}
                        title={bg.label}
                      >
                        {active && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <Check className="w-4 h-4 text-[#00E5EE]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              onClick={() => void handleConfirmCreate()}
              disabled={isCreating}
              className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#00E5EE] to-[#0891B2] text-[#042430] text-sm font-extrabold flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60 cursor-pointer shadow-md"
            >
              <Sparkles className="w-4 h-4" />
              {isCreating ? 'Carregando mídia...' : 'Abrir no Estúdio'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
