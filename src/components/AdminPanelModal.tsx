import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  Flag,
  FolderKanban,
  Link2,
  Lock,
  LogOut,
  Megaphone,
  Palette,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
  Unlock,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { DEFAULT_COLOR_GRADING } from '../data/libraries';
import {
  AdminSiteConfig,
  AspectRatioId,
  ColorGradingConfig,
  FeatureFlags,
} from '../types/editor';
import {
  adminBanParticipant,
  AdminDashboardData,
  adminDeleteProject,
  adminRevokeAllSessions,
  adminRevokeInvite,
  adminRevokeSession,
  adminToggleProjectLock,
  adminUpdateReportStatus,
  clearAppCachesSafely,
  DEFAULT_ADMIN_SITE_CONFIG,
  fetchAdminDashboard,
  logoutAdminSession,
  runAdminMaintenance,
  updateAdminFeatureFlags,
  updateAdminSecurity,
  updateAdminSiteContent,
} from '../utils/collabClient';

interface AdminPanelModalProps {
  token: string;
  localDraftsCount: number;
  siteConfig: AdminSiteConfig;
  onSiteConfigChanged: (cfg: AdminSiteConfig) => void;
  onFlagsChanged: (flags: FeatureFlags) => void;
  onExitAdmMode: () => void;
}

type AdminSection =
  | 'command'
  | 'publish'
  | 'overview'
  | 'stats'
  | 'users'
  | 'projects'
  | 'features'
  | 'invites'
  | 'maintenance'
  | 'security';

const PRESET_COLOR_TEMPLATES: {
  id: string;
  label: string;
  swatch: string;
  color: ColorGradingConfig;
}[] = [
  {
    id: 'carmesim67',
    label: 'Carmesim 67',
    swatch: 'from-[#EF4444] to-[#7F1D1D]',
    color: {
      ...DEFAULT_COLOR_GRADING,
      preset: 'Carmesim 67',
      brightness: 6,
      contrast: 28,
      saturation: 30,
      temperature: 14,
      sharpness: 32,
      vignette: 28,
      exposure: 4,
      highlights: -10,
      shadows: 12,
      hslHighHue: 8,
      hslHighSat: 35,
    },
  },
  {
    id: 'cianoViral',
    label: 'Ciano Viral',
    swatch: 'from-[#00E5EE] to-[#0E7490]',
    color: {
      ...DEFAULT_COLOR_GRADING,
      preset: 'Ciano Viral',
      brightness: 8,
      contrast: 20,
      saturation: 34,
      temperature: -18,
      sharpness: 30,
      vignette: 14,
      exposure: 6,
      highlights: -6,
      shadows: 12,
      hslShadowsHue: 195,
      hslShadowsSat: 38,
    },
  },
  {
    id: 'douradoCinema',
    label: 'Ouro Cinema',
    swatch: 'from-[#F59E0B] to-[#92400E]',
    color: {
      ...DEFAULT_COLOR_GRADING,
      preset: 'Ouro Cinema',
      brightness: 4,
      contrast: 24,
      saturation: 18,
      temperature: 20,
      sharpness: 24,
      vignette: 24,
      exposure: 2,
      highlights: -12,
      shadows: 8,
      hslHighHue: 36,
      hslHighSat: 40,
    },
  },
  {
    id: 'noiteNeon',
    label: 'Noite Neon',
    swatch: 'from-[#A855F7] to-[#4C1D95]',
    color: {
      ...DEFAULT_COLOR_GRADING,
      preset: 'Noite Neon',
      brightness: 0,
      contrast: 34,
      saturation: 42,
      temperature: -14,
      sharpness: 36,
      vignette: 32,
      exposure: 0,
      highlights: -8,
      shadows: 14,
      hslShadowsHue: 270,
      hslShadowsSat: 45,
    },
  },
];

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  token,
  localDraftsCount,
  siteConfig,
  onSiteConfigChanged,
  onFlagsChanged,
  onExitAdmMode,
}) => {
  const [section, setSection] = useState<AdminSection>('command');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  // Announcement composer
  const [annKind, setAnnKind] = useState<'aviso' | 'novidade'>('novidade');
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [publishingAnn, setPublishingAnn] = useState(false);

  // Exclusive Preset composer
  const [presetName, setPresetName] = useState('');
  const [presetDesc, setPresetDesc] = useState('');
  const [presetBadge, setPresetBadge] = useState('ADM 67');
  const [presetRatio, setPresetRatio] = useState<AspectRatioId>('9:16');
  const [presetTemplateId, setPresetTemplateId] = useState<string>('carmesim67');
  const [publishingPreset, setPublishingPreset] = useState(false);

  // Security settings form
  const [newPasscode, setNewPasscode] = useState('');
  const [maxAttempts, setMaxAttempts] = useState(5);
  const [lockoutMinutes, setLockoutMinutes] = useState(15);

  const isStaticMode = token === 'static-adm-session';
  const activeSiteConfig = data?.siteConfig || siteConfig || DEFAULT_ADMIN_SITE_CONFIG;

  const loadDashboard = useCallback(async () => {
    setErrorMsg(null);
    try {
      const d = await fetchAdminDashboard(token);
      setData(d);
      setMaxAttempts(d.securitySettings.maxAttempts);
      setLockoutMinutes(d.securitySettings.lockoutMinutes);
      onFlagsChanged(d.featureFlags);
      if (d.siteConfig) {
        onSiteConfigChanged(d.siteConfig);
      }
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        onExitAdmMode();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar Central de Comando.');
    } finally {
      setLoading(false);
    }
  }, [token, onFlagsChanged, onSiteConfigChanged, onExitAdmMode]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const syncSiteConfig = (nextCfg: AdminSiteConfig) => {
    onSiteConfigChanged(nextCfg);
    setData((prev) => (prev ? { ...prev, siteConfig: nextCfg } : prev));
  };

  const handleToggleOfficialBadge = async () => {
    setErrorMsg(null);
    try {
      const res = await updateAdminSiteContent(token, {
        officialAdmBadge: !activeSiteConfig.officialAdmBadge,
      });
      syncSiteConfig(res.siteConfig);
      setNotice(
        res.siteConfig.officialAdmBadge
          ? 'Selo "Criador / ADM Oficial" ativado no perfil Eu.'
          : 'Selo "Criador / ADM Oficial" desativado do perfil Eu.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao atualizar selo oficial.');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!annTitle.trim() || !annMessage.trim()) {
      setErrorMsg('Preencha título e mensagem para publicar.');
      return;
    }
    setPublishingAnn(true);
    try {
      const res = await updateAdminSiteContent(token, {
        action: 'add-announcement',
        announcement: {
          title: annTitle.trim(),
          message: annMessage.trim(),
          kind: annKind,
        },
      });
      syncSiteConfig(res.siteConfig);
      setAnnTitle('');
      setAnnMessage('');
      setNotice('Aviso / Novidade publicado na tela inicial.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao publicar aviso.');
    } finally {
      setPublishingAnn(false);
    }
  };

  const handlePublishPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!presetName.trim()) {
      setErrorMsg('Informe um nome para o Preset Exclusivo.');
      return;
    }
    const template =
      PRESET_COLOR_TEMPLATES.find((t) => t.id === presetTemplateId) || PRESET_COLOR_TEMPLATES[0];
    setPublishingPreset(true);
    try {
      const res = await updateAdminSiteContent(token, {
        action: 'add-preset',
        preset: {
          name: presetName.trim(),
          description:
            presetDesc.trim() || `Preset exclusivo ${template.label} publicado pela Central ADM 67.`,
          badge: presetBadge.trim() || 'ADM 67',
          ratio: presetRatio,
          color: template.color,
        },
      });
      syncSiteConfig(res.siteConfig);
      setPresetName('');
      setPresetDesc('');
      setNotice('Preset Exclusivo publicado na tela inicial.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao publicar preset.');
    } finally {
      setPublishingPreset(false);
    }
  };

  const handleClearAppCache = async () => {
    setClearingCache(true);
    setErrorMsg(null);
    try {
      const { clearedCaches } = await clearAppCachesSafely();
      let serverMsg = '';
      if (!isStaticMode) {
        try {
          const srv = await runAdminMaintenance(token, 'clean-orphan-media');
          if (srv.message) serverMsg = ` · ${srv.message}`;
        } catch {
          // ignore if server unreachable
        }
      }
      setNotice(
        `Cache limpo com sucesso (${clearedCaches} ${
          clearedCaches === 1 ? 'cache removido' : 'caches removidos'
        }${serverMsg}). Projetos salvos preservados.`
      );
    } finally {
      setClearingCache(false);
    }
  };

  const handleToggleFlag = async (key: keyof FeatureFlags) => {
    if (!data || isStaticMode) return;
    const nextVal = !data.featureFlags[key];
    try {
      const res = await updateAdminFeatureFlags(token, { [key]: nextVal });
      setData({ ...data, featureFlags: res.featureFlags });
      onFlagsChanged(res.featureFlags);
      setNotice('Recurso atualizado em tempo real.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao atualizar recurso.');
    }
  };

  const handleMaintenance = async (
    action: 'purge-revoked-invites' | 'prune-expired-sessions' | 'clean-orphan-media' | 'export-backup'
  ) => {
    if (isStaticMode) {
      setErrorMsg('Ações de banco de servidor estão indisponíveis no modo estático.');
      return;
    }
    try {
      const res = await runAdminMaintenance(token, action);
      if (action === 'export-backup' && res.backup) {
        const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `eclipse_backup_${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setNotice('Backup exportado em JSON.');
      } else {
        setNotice(res.message || 'Manutenção concluída.');
      }
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro na manutenção.');
    }
  };

  const handleExitAdm = async () => {
    try {
      await logoutAdminSession(token);
    } finally {
      onExitAdmMode();
    }
  };

  const formatUptime = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const hrs = Math.floor(mins / 60);
    return hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins}m`;
  };

  const SECTIONS: {
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'command', label: 'Central 67', icon: Terminal },
    { id: 'publish', label: 'Avisos & Presets', icon: Megaphone },
    { id: 'overview', label: 'Visão Geral', icon: Activity },
    { id: 'stats', label: 'Estatísticas', icon: BarChart3 },
    { id: 'users', label: 'Usuários', icon: Users },
    { id: 'projects', label: 'Projetos & Denúncias', icon: FolderKanban },
    { id: 'features', label: 'Recursos', icon: Sliders },
    { id: 'invites', label: 'Convites', icon: Link2 },
    { id: 'maintenance', label: 'Manutenção', icon: Wrench },
    { id: 'security', label: 'Segurança', icon: Shield },
  ];

  const cardCls =
    'rounded-2xl border border-[#EF4444]/35 bg-[#2A060A]/75 backdrop-blur-md text-white shadow-[0_8px_30px_rgba(0,0,0,0.35)]';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col text-white overflow-hidden"
      style={{
        backgroundColor: '#1A0305',
        backgroundImage:
          'radial-gradient(circle at 50% 25%, #3B070C 0%, #1A0305 64%, #0E0103 100%)',
      }}
    >
      {/* Giant stylized "67" watermark centered behind the entire ADM Command Center */}
      <div
        className="fixed inset-0 z-0 pointer-events-none select-none flex items-center justify-center overflow-hidden"
        aria-hidden="true"
      >
        <span
          className="font-display font-black leading-none tracking-tighter text-[#EF4444]/[0.10]"
          style={{
            fontSize: 'clamp(220px, 44vw, 520px)',
            textShadow: '0 0 65px rgba(239, 68, 68, 0.48), 0 0 130px rgba(239, 68, 68, 0.25)',
          }}
        >
          67
        </span>
      </div>

      {/* Subtle crimson ambient glow rings */}
      <div
        className="fixed -top-28 -left-24 w-80 h-80 rounded-full bg-[#EF4444]/15 blur-3xl pointer-events-none z-0"
        aria-hidden="true"
      />
      <div
        className="fixed -bottom-28 -right-24 w-96 h-96 rounded-full bg-[#EF4444]/10 blur-3xl pointer-events-none z-0"
        aria-hidden="true"
      />

      {/* TOP COMMAND BAR */}
      <header className="relative z-10 px-4 sm:px-6 py-3.5 bg-[#220407]/85 backdrop-blur-md border-b border-[#EF4444]/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#EF4444] to-[#991B1B] border border-[#FCA5A5]/40 flex items-center justify-center shadow-[0_0_24px_rgba(239,68,68,0.45)]">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[#EF4444] bg-[#EF4444]/20 text-[11px] font-black tracking-widest text-white shadow-[0_0_16px_rgba(239,68,68,0.35)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] animate-pulse" />
                MODO ADM • 67 ATIVO
              </span>
              {isStaticMode && (
                <span className="px-2 py-0.5 rounded-md border border-white/20 bg-white/10 text-[10px] font-semibold text-red-100">
                  Modo Local PWA
                </span>
              )}
            </div>
            <h1 className="font-display text-sm sm:text-base font-extrabold text-white mt-0.5">
              Central de Comando · Eclipse Edit
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void loadDashboard()}
            className="min-h-[38px] px-3 rounded-xl bg-[#2E070B]/90 hover:bg-[#3F0A10] border border-[#EF4444]/40 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#EF4444]" />
            <span className="hidden sm:inline">Atualizar</span>
          </button>
          <button
            onClick={() => void handleExitAdm()}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-[0_0_22px_rgba(239,68,68,0.45)] cursor-pointer transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair do Modo ADM
          </button>
        </div>
      </header>

      {/* BODY LAYOUT */}
      <div className="relative z-10 flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* Sidebar / Mobile horizontal bar */}
        <aside className="md:w-60 bg-[#160204]/85 backdrop-blur-md border-b md:border-b-0 md:border-r border-[#EF4444]/30 p-2.5 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-y-auto shrink-0">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = section === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition border ${
                  active
                    ? 'bg-[#EF4444]/25 border-[#EF4444] text-white shadow-[0_0_18px_rgba(239,68,68,0.25)]'
                    : 'border-transparent text-red-100/80 hover:bg-[#2E070B]/80 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#EF4444]' : 'text-red-300/75'}`} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {notice && (
            <div className="rounded-xl border border-[#EF4444]/60 bg-[#EF4444]/20 backdrop-blur-md px-3.5 py-2.5 text-xs text-white flex items-center justify-between gap-2">
              <span className="font-medium">{notice}</span>
              <button onClick={() => setNotice(null)} className="cursor-pointer text-red-200 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl border border-red-400/60 bg-red-950/80 backdrop-blur-md px-3.5 py-2.5 text-xs text-red-100 flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button onClick={() => setErrorMsg(null)} className="cursor-pointer text-red-200 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-red-200/80">
              Inicializando Central de Comando 67...
            </div>
          ) : (
            <>
              {/* 1. CENTRAL 67: PROFILE BADGE + SYSTEM TECH INFO + CACHE CLEAR */}
              {section === 'command' && (
                <div className="space-y-5 max-w-4xl">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-extrabold text-white">
                        Central de Comando · Controles Principais
                      </h2>
                      <p className="text-xs text-red-200/75">
                        Gerencie selo oficial do criador, diagnósticos técnicos e cache local do Eclipse Edit.
                      </p>
                    </div>
                  </div>

                  {/* Official Creator / ADM Badge Toggle */}
                  <div className={`${cardCls} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-[#EF4444]/20 border border-[#EF4444]/60 flex items-center justify-center shrink-0">
                        <Award className="w-5 h-5 text-[#EF4444]" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-extrabold text-white">
                            Selo &ldquo;Criador / ADM Oficial&rdquo; no Perfil Eu
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              activeSiteConfig.officialAdmBadge
                                ? 'bg-[#EF4444]/25 border-[#EF4444] text-white'
                                : 'bg-black/30 border-white/15 text-red-200/70'
                            }`}
                          >
                            {activeSiteConfig.officialAdmBadge ? 'ATIVO NO PERFIL' : 'DESATIVADO'}
                          </span>
                        </div>
                        <p className="text-xs text-red-100/75 mt-1">
                          Exibe o distintivo oficial de Criador / ADM diretamente na aba &ldquo;Eu&rdquo; do aplicativo.
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => void handleToggleOfficialBadge()}
                      className={`min-h-[42px] px-4 rounded-xl text-xs font-extrabold cursor-pointer transition shrink-0 border ${
                        activeSiteConfig.officialAdmBadge
                          ? 'bg-black/40 border-[#EF4444] text-white hover:bg-[#3B070C]'
                          : 'bg-[#EF4444] border-[#EF4444] text-white hover:bg-[#DC2626] shadow-[0_0_20px_rgba(239,68,68,0.4)]'
                      }`}
                    >
                      {activeSiteConfig.officialAdmBadge ? 'Desativar Selo Oficial' : 'Ativar Selo Oficial'}
                    </button>
                  </div>

                  {/* Technical System Info Grid */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#EF4444] flex items-center gap-1.5">
                      <Cpu className="w-4 h-4" />
                      Informações Técnicas do Sistema
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className={`${cardCls} p-4 space-y-1`}>
                        <div className="text-[11px] text-red-200/70">Versão do Aplicativo</div>
                        <div className="font-mono-tabular text-lg font-extrabold text-white">
                          Eclipse Edit v2.6.7
                        </div>
                        <div className="text-[11px] text-[#EF4444] font-semibold">PWA · Motor Híbrido</div>
                      </div>
                      <div className={`${cardCls} p-4 space-y-1`}>
                        <div className="text-[11px] text-red-200/70">Resolução Máxima</div>
                        <div className="font-mono-tabular text-lg font-extrabold text-white">
                          4K UHD · 2160p
                        </div>
                        <div className="text-[11px] text-[#EF4444] font-semibold">Até 60 FPS sem marca d&apos;água</div>
                      </div>
                      <div className={`${cardCls} p-4 space-y-1`}>
                        <div className="text-[11px] text-red-200/70">Projetos Salvos</div>
                        <div className="font-mono-tabular text-2xl font-extrabold text-white">
                          {localDraftsCount}
                        </div>
                        <div className="text-[11px] text-red-200/75">
                          + {data?.overview.totalSharedProjects ?? 0} em nuvem/collab
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Cache Clean & Quick Actions */}
                  <div className={`${cardCls} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                    <div>
                      <h3 className="text-sm font-extrabold text-white">
                        Limpeza de Cache do Aplicativo
                      </h3>
                      <p className="text-xs text-red-100/75 mt-1">
                        Remove caches antigos de interface e mídias órfãs sem apagar nenhum projeto salvo no seu aparelho.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => void handleClearAppCache()}
                        disabled={clearingCache}
                        className="min-h-[42px] px-4 rounded-xl bg-[#EF4444]/20 hover:bg-[#EF4444] border border-[#EF4444] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
                      >
                        <Trash2 className="w-4 h-4" />
                        {clearingCache ? 'Limpando...' : 'Limpar Cache'}
                      </button>
                      <button
                        onClick={() => setSection('publish')}
                        className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Megaphone className="w-4 h-4 text-[#EF4444]" />
                        Publicar na Inicial
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. PUBLISH ANNOUNCEMENTS & EXCLUSIVE PRESETS */}
              {section === 'publish' && (
                <div className="space-y-6 max-w-4xl">
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-white">
                      Publicar na Tela Inicial
                    </h2>
                    <p className="text-xs text-red-200/75">
                      Crie Avisos, Novidades e Presets Exclusivos visíveis imediatamente na aba Editar.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Announcements Form */}
                    <form onSubmit={(e) => void handlePublishAnnouncement(e)} className={`${cardCls} p-5 space-y-3.5`}>
                      <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                        <Megaphone className="w-4 h-4 text-[#EF4444]" />
                        <span>Novo Aviso / Novidade</span>
                      </div>

                      <div className="flex gap-2">
                        {(['novidade', 'aviso'] as const).map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setAnnKind(k)}
                            className={`flex-1 min-h-[36px] rounded-xl text-xs font-bold border cursor-pointer transition ${
                              annKind === k
                                ? 'bg-[#EF4444] border-[#EF4444] text-white'
                                : 'bg-black/30 border-white/15 text-red-100/75'
                            }`}
                          >
                            {k === 'novidade' ? 'Novidade' : 'Aviso Importante'}
                          </button>
                        ))}
                      </div>

                      <input
                        type="text"
                        value={annTitle}
                        onChange={(e) => setAnnTitle(e.target.value)}
                        placeholder="Título do aviso ou novidade"
                        className="w-full min-h-[40px] rounded-xl border border-[#EF4444]/40 bg-black/40 px-3 text-xs text-white placeholder:text-red-200/45 focus:border-[#EF4444] focus:outline-none"
                      />

                      <textarea
                        rows={3}
                        value={annMessage}
                        onChange={(e) => setAnnMessage(e.target.value)}
                        placeholder="Mensagem exibida para todos os editores na tela inicial..."
                        className="w-full rounded-xl border border-[#EF4444]/40 bg-black/40 p-3 text-xs text-white placeholder:text-red-200/45 focus:border-[#EF4444] focus:outline-none resize-none"
                      />

                      <button
                        type="submit"
                        disabled={publishingAnn}
                        className="w-full min-h-[42px] rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                      >
                        <Plus className="w-4 h-4" />
                        {publishingAnn ? 'Publicando...' : 'Publicar na Tela Inicial'}
                      </button>
                    </form>

                    {/* Exclusive Preset Form */}
                    <form onSubmit={(e) => void handlePublishPreset(e)} className={`${cardCls} p-5 space-y-3.5`}>
                      <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                        <Palette className="w-4 h-4 text-[#EF4444]" />
                        <span>Novo Preset Exclusivo</span>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={presetName}
                          onChange={(e) => setPresetName(e.target.value)}
                          placeholder="Nome (ex: Yamal CC 67)"
                          className="col-span-2 min-h-[40px] rounded-xl border border-[#EF4444]/40 bg-black/40 px-3 text-xs text-white placeholder:text-red-200/45 focus:border-[#EF4444] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={presetBadge}
                          onChange={(e) => setPresetBadge(e.target.value)}
                          placeholder="Selo"
                          className="min-h-[40px] rounded-xl border border-[#EF4444]/40 bg-black/40 px-2.5 text-xs text-white placeholder:text-red-200/45 focus:border-[#EF4444] focus:outline-none"
                        />
                      </div>

                      <input
                        type="text"
                        value={presetDesc}
                        onChange={(e) => setPresetDesc(e.target.value)}
                        placeholder="Descrição curta do preset (opcional)"
                        className="w-full min-h-[40px] rounded-xl border border-[#EF4444]/40 bg-black/40 px-3 text-xs text-white placeholder:text-red-200/45 focus:border-[#EF4444] focus:outline-none"
                      />

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {PRESET_COLOR_TEMPLATES.map((tpl) => {
                          const selected = presetTemplateId === tpl.id;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => setPresetTemplateId(tpl.id)}
                              className={`p-2 rounded-xl border text-left cursor-pointer transition ${
                                selected
                                  ? 'border-[#EF4444] bg-[#EF4444]/20'
                                  : 'border-white/15 bg-black/30 hover:border-white/30'
                              }`}
                            >
                              <div className={`h-2.5 w-full rounded bg-gradient-to-r ${tpl.swatch} mb-1.5`} />
                              <div className="text-[11px] font-bold text-white truncate">{tpl.label}</div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-red-100/75 font-semibold shrink-0">Proporção:</span>
                        {(['9:16', '16:9', '1:1', '4:5'] as AspectRatioId[]).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setPresetRatio(r)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              presetRatio === r
                                ? 'bg-[#EF4444] border-[#EF4444] text-white'
                                : 'bg-black/30 border-white/15 text-red-100/80'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>

                      <button
                        type="submit"
                        disabled={publishingPreset}
                        className="w-full min-h-[42px] rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                      >
                        <Sparkles className="w-4 h-4" />
                        {publishingPreset ? 'Publicando...' : 'Publicar Preset Exclusivo'}
                      </button>
                    </form>
                  </div>

                  {/* Published List */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className={`${cardCls} p-4 space-y-2.5`}>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#EF4444]">
                        Avisos Publicados ({activeSiteConfig.announcements.length})
                      </div>
                      {activeSiteConfig.announcements.length === 0 ? (
                        <p className="text-xs text-red-200/70">Nenhum aviso publicado ainda.</p>
                      ) : (
                        activeSiteConfig.announcements.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl border border-[#EF4444]/25 bg-black/35 p-3 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-[#EF4444]/25 text-[9px] font-bold uppercase text-white">
                                  {a.kind}
                                </span>
                                <span className="text-xs font-bold text-white truncate">{a.title}</span>
                              </div>
                              <p className="text-[11px] text-red-100/80 mt-1">{a.message}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() =>
                                  void updateAdminSiteContent(token, {
                                    action: 'toggle-announcement',
                                    announcementId: a.id,
                                    active: !a.active,
                                  }).then((r) => syncSiteConfig(r.siteConfig))
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  a.active
                                    ? 'bg-emerald-500/20 text-emerald-200'
                                    : 'bg-white/10 text-red-200/70'
                                }`}
                              >
                                {a.active ? 'Visível' : 'Oculto'}
                              </button>
                              <button
                                onClick={() =>
                                  void updateAdminSiteContent(token, {
                                    action: 'delete-announcement',
                                    announcementId: a.id,
                                  }).then((r) => syncSiteConfig(r.siteConfig))
                                }
                                className="p-1.5 rounded-lg bg-[#EF4444]/20 text-red-200 hover:text-white cursor-pointer"
                                title="Excluir aviso"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className={`${cardCls} p-4 space-y-2.5`}>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#EF4444]">
                        Presets Exclusivos ({activeSiteConfig.exclusivePresets.length})
                      </div>
                      {activeSiteConfig.exclusivePresets.length === 0 ? (
                        <p className="text-xs text-red-200/70">Nenhum preset exclusivo publicado ainda.</p>
                      ) : (
                        activeSiteConfig.exclusivePresets.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-xl border border-[#EF4444]/25 bg-black/35 p-3 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-[#EF4444] text-[9px] font-extrabold text-white">
                                  {p.badge}
                                </span>
                                <span className="text-xs font-bold text-white truncate">{p.name}</span>
                                <span className="text-[10px] text-red-200/75 font-mono-tabular">{p.ratio}</span>
                              </div>
                              <p className="text-[11px] text-red-100/80 mt-1">{p.description}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() =>
                                  void updateAdminSiteContent(token, {
                                    action: 'toggle-preset',
                                    presetId: p.id,
                                    active: !p.active,
                                  }).then((r) => syncSiteConfig(r.siteConfig))
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  p.active
                                    ? 'bg-emerald-500/20 text-emerald-200'
                                    : 'bg-white/10 text-red-200/70'
                                }`}
                              >
                                {p.active ? 'Ativo' : 'Oculto'}
                              </button>
                              <button
                                onClick={() =>
                                  void updateAdminSiteContent(token, {
                                    action: 'delete-preset',
                                    presetId: p.id,
                                  }).then((r) => syncSiteConfig(r.siteConfig))
                                }
                                className="p-1.5 rounded-lg bg-[#EF4444]/20 text-red-200 hover:text-white cursor-pointer"
                                title="Excluir preset"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. OVERVIEW */}
              {section === 'overview' && data && (
                <div className="space-y-4 max-w-4xl">
                  <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider">
                    Visão Geral do Sistema
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      { label: 'Tempo Online', val: formatUptime(data.overview.uptimeMs) },
                      { label: 'Conexões Ao Vivo', val: data.overview.activeWsConnections },
                      { label: 'Salas Ativas', val: data.overview.activeRooms },
                      { label: 'Projetos Compartilhados', val: data.overview.totalSharedProjects },
                      { label: 'Convites Ativos', val: data.overview.activeInvites },
                      { label: 'Denúncias Abertas', val: data.overview.openReports },
                    ].map((card) => (
                      <div key={card.label} className={`${cardCls} p-4 space-y-1`}>
                        <div className="text-[11px] text-red-200/75">{card.label}</div>
                        <div className="font-mono-tabular text-2xl font-extrabold text-white">
                          {card.val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. STATS */}
              {section === 'stats' && data && (
                <div className="space-y-4 max-w-4xl">
                  <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider">
                    Estatísticas de Uso
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      { label: 'Projetos Criados', val: data.telemetry.projectsCreated },
                      { label: 'Exportações Concluídas', val: data.telemetry.exportsCompleted },
                      { label: 'Presets Inteligentes', val: data.telemetry.smartPresetsApplied },
                      { label: 'Máscaras Animadas', val: data.telemetry.masksAnimated },
                      { label: 'Edições de Áudio Pro', val: data.telemetry.audioEdits },
                      { label: 'Entradas em Collab', val: data.telemetry.collabJoins },
                    ].map((s) => (
                      <div key={s.label} className={`${cardCls} p-4`}>
                        <div className="text-[11px] text-red-200/75">{s.label}</div>
                        <div className="font-mono-tabular text-2xl font-extrabold text-white mt-1">
                          {s.val}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className={`${cardCls} p-4 space-y-2`}>
                    <div className="text-xs font-bold text-[#EF4444]">Atividade por Dia</div>
                    {Object.keys(data.telemetry.dailyActivity).length === 0 ? (
                      <p className="text-xs text-red-200/70">Nenhuma métrica registrada hoje ainda.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {Object.entries(data.telemetry.dailyActivity)
                          .slice(-7)
                          .map(([day, count]) => (
                            <div key={day} className="flex items-center gap-3 text-xs">
                              <span className="font-mono-tabular text-red-100 w-24">{day}</span>
                              <div className="flex-1 h-2.5 rounded-full bg-black/50 overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-[#EF4444] to-[#FB7185]"
                                  style={{ width: `${Math.min(100, count * 8)}%` }}
                                />
                              </div>
                              <span className="font-mono-tabular text-white font-bold">{count}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 5. USERS */}
              {section === 'users' && data && (
                <div className="space-y-3 max-w-4xl">
                  <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider">
                    Gerenciamento de Usuários ({data.users.length})
                  </h2>
                  {data.users.length === 0 ? (
                    <p className="text-xs text-red-200/70">Nenhum usuário colaborativo registrado ainda.</p>
                  ) : (
                    data.users.map((u) => (
                      <div
                        key={u.id}
                        className={`${cardCls} p-3 flex items-center justify-between gap-2`}
                      >
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${u.online ? 'bg-emerald-400' : 'bg-zinc-500'}`}
                            />
                            {u.name}
                            {u.banned && (
                              <span className="px-1.5 py-0.5 rounded bg-[#EF4444]/25 text-red-200 text-[9px]">
                                Suspenso
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-red-200/70">
                            {u.projectsCount} projeto(s) · Visto em{' '}
                            {new Date(u.lastSeenAt).toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            void adminBanParticipant(token, u.id, !u.banned, u.name).then(loadDashboard)
                          }
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            u.banned
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-[#EF4444]/25 text-red-100'
                          }`}
                        >
                          {u.banned ? 'Reativar' : 'Suspender'}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 6. PROJECTS & REPORTS */}
              {section === 'projects' && data && (
                <div className="space-y-5 max-w-4xl">
                  <div className="space-y-2.5">
                    <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider">
                      Projetos Compartilhados ({data.projects.length})
                    </h2>
                    {data.projects.length === 0 ? (
                      <p className="text-xs text-red-200/70">Nenhum projeto compartilhado ativo.</p>
                    ) : (
                      data.projects.map((p) => (
                        <div
                          key={p.id}
                          className={`${cardCls} p-3 flex items-center justify-between gap-2`}
                        >
                          <div>
                            <div className="text-xs font-bold text-white flex items-center gap-2">
                              {p.name}
                              <span className="text-[10px] text-[#EF4444]">{p.aspectRatio}</span>
                              {p.locked && (
                                <span className="px-1.5 py-0.5 rounded bg-[#EF4444]/25 text-red-200 text-[9px]">
                                  Bloqueado
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-red-200/70">
                              Dono: {p.ownerName} · {p.onlineCount}/{p.participantsCount} online ·{' '}
                              {p.clipsCount} camadas
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                void adminToggleProjectLock(token, p.id, !p.locked).then(loadDashboard)
                              }
                              className="p-2 rounded-lg bg-black/40 text-[#EF4444] cursor-pointer"
                              title={p.locked ? 'Desbloquear' : 'Bloquear'}
                            >
                              {p.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              onClick={() => void adminDeleteProject(token, p.id).then(loadDashboard)}
                              className="p-2 rounded-lg bg-[#EF4444]/20 text-red-200 cursor-pointer"
                              title="Excluir projeto do servidor"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider flex items-center gap-1.5">
                      <Flag className="w-4 h-4" />
                      Denúncias ({data.reports.length})
                    </h2>
                    {data.reports.length === 0 ? (
                      <p className="text-xs text-red-200/70">Nenhuma denúncia recebida.</p>
                    ) : (
                      data.reports.map((rep) => (
                        <div
                          key={rep.id}
                          className={`${cardCls} p-3 flex items-center justify-between gap-2`}
                        >
                          <div>
                            <div className="text-xs font-bold text-white">
                              {rep.projectName}{' '}
                              <span className="text-[10px] text-red-200/70">por {rep.reporterName}</span>
                            </div>
                            <p className="text-[11px] text-red-100/85 mt-0.5">{rep.reason}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-2 py-0.5 rounded text-[10px] bg-black/40 text-[#EF4444]">
                              {rep.status}
                            </span>
                            {rep.status === 'open' && (
                              <button
                                onClick={() =>
                                  void adminUpdateReportStatus(token, rep.id, 'resolved').then(loadDashboard)
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[10px] font-bold cursor-pointer"
                              >
                                Resolver
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* 7. FEATURE FLAGS */}
              {section === 'features' && data && (
                <div className="space-y-3 max-w-4xl">
                  <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider">
                    Controle de Recursos (Em Tempo Real)
                  </h2>
                  {isStaticMode && (
                    <div className="rounded-xl border border-[#EF4444]/40 bg-black/40 px-3 py-2 text-xs text-red-200">
                      Flags em tempo real requerem servidor Node ativo. No GitHub Pages todos os recursos permanecem habilitados.
                    </div>
                  )}
                  {(
                    [
                      ['smartPresetsEnabled', 'Presets Inteligentes & Analisador de Vídeo'],
                      ['animatedMasksEnabled', 'Máscaras Animadas & Rastreamento'],
                      ['advancedAudioEnabled', 'Áudio Avançado (Trechos, Separação, Sync)'],
                      ['collaborationEnabled', 'Colaboração em Tempo Real & Convites'],
                      ['export4KEnabled', 'Exportação em Alta Resolução 4K'],
                      ['maintenanceMode', 'Aviso de Manutenção na Tela Inicial'],
                    ] as [keyof FeatureFlags, string][]
                  ).map(([k, label]) => (
                    <label
                      key={k}
                      className={`${cardCls} px-4 py-3 flex items-center justify-between text-xs font-semibold cursor-pointer`}
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        disabled={isStaticMode}
                        checked={data.featureFlags[k]}
                        onChange={() => void handleToggleFlag(k)}
                        className="accent-[#EF4444] w-4 h-4"
                      />
                    </label>
                  ))}
                </div>
              )}

              {/* 8. INVITES */}
              {section === 'invites' && data && (
                <div className="space-y-2.5 max-w-4xl">
                  <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider">
                    Gerenciamento de Convites ({data.invites.length})
                  </h2>
                  {data.invites.length === 0 ? (
                    <p className="text-xs text-red-200/70">Nenhum link de convite emitido ainda.</p>
                  ) : (
                    data.invites.map((inv) => (
                      <div
                        key={inv.token}
                        className={`${cardCls} p-3 flex items-center justify-between gap-2`}
                      >
                        <div>
                          <div className="text-xs font-bold text-white">
                            {inv.guestLabel} · <span className="text-[#EF4444]">{inv.projectName}</span>
                          </div>
                          <div className="text-[10px] text-red-200/70">
                            {inv.role} · {inv.usesCount} uso(s) · Status: {inv.status}
                          </div>
                        </div>
                        {inv.status === 'active' && (
                          <button
                            onClick={() => void adminRevokeInvite(token, inv.token).then(loadDashboard)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#EF4444]/25 text-red-100 text-[11px] font-bold cursor-pointer"
                          >
                            Revogar
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 9. MAINTENANCE */}
              {section === 'maintenance' && (
                <div className="space-y-3 max-w-4xl">
                  <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider">
                    Ferramentas de Manutenção
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      onClick={() => void handleClearAppCache()}
                      className={`${cardCls} hover:border-[#EF4444] p-4 text-left space-y-1 cursor-pointer transition`}
                    >
                      <div className="text-xs font-bold text-white">Limpar Cache Local &amp; Órfãos</div>
                      <p className="text-[11px] text-red-200/75">
                        Limpa caches do PWA preservando projetos salvos.
                      </p>
                    </button>
                    <button
                      onClick={() => void handleMaintenance('purge-revoked-invites')}
                      className={`${cardCls} hover:border-[#EF4444] p-4 text-left space-y-1 cursor-pointer transition`}
                    >
                      <div className="text-xs font-bold text-white">Limpar Convites Revogados</div>
                      <p className="text-[11px] text-red-200/75">
                        Remove links revogados antigos do armazenamento.
                      </p>
                    </button>
                    <button
                      onClick={() => void handleMaintenance('prune-expired-sessions')}
                      className={`${cardCls} hover:border-[#EF4444] p-4 text-left space-y-1 cursor-pointer transition`}
                    >
                      <div className="text-xs font-bold text-white">Limpar Sessões Expiradas</div>
                      <p className="text-[11px] text-red-200/75">
                        Remove tokens administrativos vencidos da memória.
                      </p>
                    </button>
                    <button
                      onClick={() => void handleMaintenance('export-backup')}
                      className={`${cardCls} hover:border-[#EF4444] p-4 text-left space-y-1 cursor-pointer transition`}
                    >
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5 text-[#EF4444]" />
                        Exportar Backup JSON
                      </div>
                      <p className="text-[11px] text-red-200/75">
                        Baixa um resumo seguro de métricas, flags e denúncias.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* 10. SECURITY & SESSIONS */}
              {section === 'security' && data && (
                <div className="space-y-4 max-w-4xl">
                  <h2 className="text-sm font-extrabold text-[#EF4444] uppercase tracking-wider">
                    Configurações de Segurança &amp; Sessões
                  </h2>

                  <div className={`${cardCls} p-4 space-y-3`}>
                    <div className="text-xs font-bold text-white">Proteção Contra Tentativas Inválidas</div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 text-[11px] text-red-100/80">
                        <span>Máx. tentativas</span>
                        <input
                          type="number"
                          min={3}
                          max={20}
                          value={maxAttempts}
                          onChange={(e) => setMaxAttempts(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#EF4444]/40 bg-black/40 px-2.5 py-1.5 text-xs text-white"
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-red-100/80">
                        <span>Bloqueio (minutos)</span>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={lockoutMinutes}
                          onChange={(e) => setLockoutMinutes(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#EF4444]/40 bg-black/40 px-2.5 py-1.5 text-xs text-white"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1 text-[11px] text-red-100/80">
                      <span>Alterar senha administrativa (opcional)</span>
                      <input
                        type="password"
                        value={newPasscode}
                        onChange={(e) => setNewPasscode(e.target.value)}
                        placeholder="Nova senha (mín. 4 caracteres)"
                        className="w-full rounded-lg border border-[#EF4444]/40 bg-black/40 px-2.5 py-1.5 text-xs text-white"
                      />
                    </label>
                    <button
                      disabled={isStaticMode}
                      onClick={() =>
                        void updateAdminSecurity(token, {
                          maxAttempts,
                          lockoutMinutes,
                          newPasscode: newPasscode.trim() || undefined,
                        })
                          .then(() => {
                            setNewPasscode('');
                            setNotice('Configurações de segurança salvas.');
                            return loadDashboard();
                          })
                          .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Erro'))
                      }
                      className="px-4 py-2 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Salvar Segurança
                    </button>
                  </div>

                  <div className={`${cardCls} p-4 space-y-2.5`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#EF4444]">
                        Sessões Ativas ({data.sessions.length})
                      </span>
                      {!isStaticMode && (
                        <button
                          onClick={() =>
                            void adminRevokeAllSessions(token).then(() => onExitAdmMode())
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#EF4444]/25 text-red-100 text-[10px] font-bold cursor-pointer"
                        >
                          Encerrar Todas
                        </button>
                      )}
                    </div>
                    {data.sessions.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl bg-black/40 border border-[#EF4444]/25 px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {s.userAgent}{' '}
                            {s.isCurrent && <span className="text-[#EF4444]">(Esta sessão)</span>}
                          </div>
                          <div className="text-[10px] text-red-200/70">
                            Criada em {new Date(s.createdAt).toLocaleString('pt-BR')}
                          </div>
                        </div>
                        {!isStaticMode && (
                          <button
                            onClick={() =>
                              void adminRevokeSession(token, s.id).then(() => {
                                if (s.isCurrent) onExitAdmMode();
                                else void loadDashboard();
                              })
                            }
                            className="px-2 py-1 rounded bg-[#EF4444]/25 text-red-100 text-[10px] font-bold cursor-pointer shrink-0"
                          >
                            Encerrar
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
