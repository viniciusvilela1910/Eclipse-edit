import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Database,
  Flag,
  FolderKanban,
  Link2,
  Lock,
  LogOut,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  Unlock,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { FeatureFlags } from '../types/editor';
import {
  adminBanParticipant,
  AdminDashboardData,
  adminDeleteProject,
  adminRevokeAllSessions,
  adminRevokeInvite,
  adminRevokeSession,
  adminToggleProjectLock,
  adminUpdateReportStatus,
  fetchAdminDashboard,
  logoutAdminSession,
  runAdminMaintenance,
  updateAdminFeatureFlags,
  updateAdminSecurity,
} from '../utils/collabClient';

interface AdminPanelModalProps {
  token: string;
  onFlagsChanged: (flags: FeatureFlags) => void;
  onSessionInvalid: () => void;
  onClose: () => void;
}

type AdminSection =
  | 'overview'
  | 'stats'
  | 'users'
  | 'projects'
  | 'features'
  | 'invites'
  | 'maintenance'
  | 'security';

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  token,
  onFlagsChanged,
  onSessionInvalid,
  onClose,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Security settings form
  const [newPasscode, setNewPasscode] = useState('');
  const [maxAttempts, setMaxAttempts] = useState(5);
  const [lockoutMinutes, setLockoutMinutes] = useState(15);

  const loadDashboard = useCallback(async () => {
    setErrorMsg(null);
    try {
      const d = await fetchAdminDashboard(token);
      setData(d);
      setMaxAttempts(d.securitySettings.maxAttempts);
      setLockoutMinutes(d.securitySettings.lockoutMinutes);
      onFlagsChanged(d.featureFlags);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        onSessionInvalid();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar painel.');
    } finally {
      setLoading(false);
    }
  }, [token, onFlagsChanged, onSessionInvalid]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleToggleFlag = async (key: keyof FeatureFlags) => {
    if (!data) return;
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

  const handleLogout = async () => {
    try {
      await logoutAdminSession(token);
    } finally {
      onSessionInvalid();
    }
  };

  const formatUptime = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const hrs = Math.floor(mins / 60);
    return hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins}m`;
  };

  const SECTIONS: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Visão Geral', icon: Activity },
    { id: 'stats', label: 'Estatísticas', icon: BarChart3 },
    { id: 'users', label: 'Usuários', icon: Users },
    { id: 'projects', label: 'Projetos & Denúncias', icon: FolderKanban },
    { id: 'features', label: 'Recursos', icon: Sliders },
    { id: 'invites', label: 'Convites', icon: Link2 },
    { id: 'maintenance', label: 'Manutenção', icon: Wrench },
    { id: 'security', label: 'Segurança', icon: Shield },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-5">
      <div className="w-full max-w-5xl h-[92dvh] rounded-3xl border border-[#F59E0B]/40 bg-[#120B24] text-white shadow-[0_0_70px_rgba(147,51,234,0.35)] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="px-5 py-3.5 bg-gradient-to-r from-[#1B1035] to-[#120B24] border-b border-[#9333EA]/35 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#9333EA] flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-display text-base sm:text-lg font-extrabold text-[#FBBF24]">
                Painel Administrativo · Eclipse Edit
              </h1>
              <p className="text-[11px] text-zinc-400">
                Controle centralizado de colaboração, recursos e segurança
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => void loadDashboard()}
              className="min-h-[36px] px-3 rounded-xl bg-[#1B1035] border border-[#9333EA]/40 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#F59E0B]" />
              Atualizar
            </button>
            <button
              onClick={() => void handleLogout()}
              className="min-h-[36px] px-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-bold text-rose-200 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
            <button
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1B1035] text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Body Layout */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Sidebar / Horizontal mobile pills */}
          <aside className="md:w-56 bg-[#0D071B] border-b md:border-b-0 md:border-r border-[#9333EA]/30 p-2.5 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-y-auto shrink-0">
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              const active = section === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSection(s.id)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
                    active
                      ? 'bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white'
                      : 'text-zinc-300 hover:bg-[#1B1035]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Main Content */}
          <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {notice && (
              <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3.5 py-2 text-xs text-[#FBBF24] flex items-center justify-between">
                <span>{notice}</span>
                <button onClick={() => setNotice(null)} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            {loading || !data ? (
              <div className="py-12 text-center text-xs text-zinc-400">Carregando dados do servidor...</div>
            ) : (
              <>
                {/* 1. OVERVIEW */}
                {section === 'overview' && (
                  <div className="space-y-4">
                    <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider">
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
                        <div
                          key={card.label}
                          className="rounded-2xl border border-[#9333EA]/35 bg-[#1B1035] p-4 space-y-1"
                        >
                          <div className="text-[11px] text-zinc-400">{card.label}</div>
                          <div className="font-mono-tabular text-2xl font-extrabold text-[#F59E0B]">
                            {card.val}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. STATS */}
                {section === 'stats' && (
                  <div className="space-y-4">
                    <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider">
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
                        <div key={s.label} className="rounded-2xl border border-[#9333EA]/35 bg-[#1B1035] p-4">
                          <div className="text-[11px] text-zinc-400">{s.label}</div>
                          <div className="font-mono-tabular text-2xl font-extrabold text-white mt-1">
                            {s.val}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-2xl border border-[#9333EA]/35 bg-[#1B1035] p-4 space-y-2">
                      <div className="text-xs font-bold text-[#F59E0B]">Atividade por Dia</div>
                      {Object.keys(data.telemetry.dailyActivity).length === 0 ? (
                        <p className="text-xs text-zinc-400">Nenhuma métrica registrada hoje ainda.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {Object.entries(data.telemetry.dailyActivity)
                            .slice(-7)
                            .map(([day, count]) => (
                              <div key={day} className="flex items-center gap-3 text-xs">
                                <span className="font-mono-tabular text-zinc-300 w-24">{day}</span>
                                <div className="flex-1 h-2.5 rounded-full bg-[#0D071B] overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#F59E0B] to-[#9333EA]"
                                    style={{ width: `${Math.min(100, count * 8)}%` }}
                                  />
                                </div>
                                <span className="font-mono-tabular text-[#FBBF24] font-bold">{count}</span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 3. USERS */}
                {section === 'users' && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider">
                      Gerenciamento de Usuários ({data.users.length})
                    </h2>
                    {data.users.length === 0 ? (
                      <p className="text-xs text-zinc-400">Nenhum usuário colaborativo registrado ainda.</p>
                    ) : (
                      data.users.map((u) => (
                        <div
                          key={u.id}
                          className="rounded-xl border border-[#9333EA]/35 bg-[#1B1035] p-3 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-bold text-white flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full ${u.online ? 'bg-emerald-400' : 'bg-zinc-500'}`}
                              />
                              {u.name}
                              {u.banned && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px]">
                                  Suspenso
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-zinc-400">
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
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {u.banned ? 'Reativar' : 'Suspender'}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* 4. PROJECTS & REPORTS */}
                {section === 'projects' && (
                  <div className="space-y-5">
                    <div className="space-y-2.5">
                      <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider">
                        Projetos Compartilhados ({data.projects.length})
                      </h2>
                      {data.projects.length === 0 ? (
                        <p className="text-xs text-zinc-400">Nenhum projeto compartilhado ativo.</p>
                      ) : (
                        data.projects.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-xl border border-[#9333EA]/35 bg-[#1B1035] p-3 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-xs font-bold text-white flex items-center gap-2">
                                {p.name}
                                <span className="text-[10px] text-[#F59E0B]">{p.aspectRatio}</span>
                                {p.locked && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px]">
                                    Bloqueado
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-zinc-400">
                                Dono: {p.ownerName} · {p.onlineCount}/{p.participantsCount} online ·{' '}
                                {p.clipsCount} camadas
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() =>
                                  void adminToggleProjectLock(token, p.id, !p.locked).then(loadDashboard)
                                }
                                className="p-2 rounded-lg bg-[#0D071B] text-[#F59E0B] cursor-pointer"
                                title={p.locked ? 'Desbloquear' : 'Bloquear'}
                              >
                                {p.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                onClick={() => void adminDeleteProject(token, p.id).then(loadDashboard)}
                                className="p-2 rounded-lg bg-rose-500/20 text-rose-300 cursor-pointer"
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
                      <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider flex items-center gap-1.5">
                        <Flag className="w-4 h-4" />
                        Denúncias ({data.reports.length})
                      </h2>
                      {data.reports.length === 0 ? (
                        <p className="text-xs text-zinc-400">Nenhuma denúncia recebida.</p>
                      ) : (
                        data.reports.map((rep) => (
                          <div
                            key={rep.id}
                            className="rounded-xl border border-[#9333EA]/35 bg-[#1B1035] p-3 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-xs font-bold text-white">
                                {rep.projectName}{' '}
                                <span className="text-[10px] text-zinc-400">por {rep.reporterName}</span>
                              </div>
                              <p className="text-[11px] text-zinc-300 mt-0.5">{rep.reason}</p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="px-2 py-0.5 rounded text-[10px] bg-[#0D071B] text-[#FBBF24]">
                                {rep.status}
                              </span>
                              {rep.status === 'open' && (
                                <button
                                  onClick={() =>
                                    void adminUpdateReportStatus(token, rep.id, 'resolved').then(loadDashboard)
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold cursor-pointer"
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

                {/* 5. FEATURE FLAGS */}
                {section === 'features' && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider">
                      Controle de Recursos (Em Tempo Real)
                    </h2>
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
                        className="rounded-xl border border-[#9333EA]/35 bg-[#1B1035] px-4 py-3 flex items-center justify-between text-xs font-semibold cursor-pointer"
                      >
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={data.featureFlags[k]}
                          onChange={() => void handleToggleFlag(k)}
                          className="accent-[#F59E0B] w-4 h-4"
                        />
                      </label>
                    ))}
                  </div>
                )}

                {/* 6. INVITES */}
                {section === 'invites' && (
                  <div className="space-y-2.5">
                    <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider">
                      Gerenciamento de Convites ({data.invites.length})
                    </h2>
                    {data.invites.length === 0 ? (
                      <p className="text-xs text-zinc-400">Nenhum link de convite emitido ainda.</p>
                    ) : (
                      data.invites.map((inv) => (
                        <div
                          key={inv.token}
                          className="rounded-xl border border-[#9333EA]/35 bg-[#1B1035] p-3 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-bold text-white">
                              {inv.guestLabel} · <span className="text-[#F59E0B]">{inv.projectName}</span>
                            </div>
                            <div className="text-[10px] text-zinc-400">
                              {inv.role} · {inv.usesCount} uso(s) · Status: {inv.status}
                            </div>
                          </div>
                          {inv.status === 'active' && (
                            <button
                              onClick={() => void adminRevokeInvite(token, inv.token).then(loadDashboard)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-[11px] font-bold cursor-pointer"
                            >
                              Revogar
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* 7. MAINTENANCE */}
                {section === 'maintenance' && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider">
                      Ferramentas de Manutenção
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        onClick={() => void handleMaintenance('purge-revoked-invites')}
                        className="rounded-2xl border border-[#9333EA]/40 bg-[#1B1035] hover:border-[#F59E0B] p-4 text-left space-y-1 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#FBBF24]">Limpar Convites Revogados</div>
                        <p className="text-[11px] text-zinc-400">
                          Remove links revogados antigos do armazenamento.
                        </p>
                      </button>
                      <button
                        onClick={() => void handleMaintenance('prune-expired-sessions')}
                        className="rounded-2xl border border-[#9333EA]/40 bg-[#1B1035] hover:border-[#F59E0B] p-4 text-left space-y-1 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#FBBF24]">Limpar Sessões Expiradas</div>
                        <p className="text-[11px] text-zinc-400">
                          Remove tokens administrativos vencidos da memória.
                        </p>
                      </button>
                      <button
                        onClick={() => void handleMaintenance('clean-orphan-media')}
                        className="rounded-2xl border border-[#9333EA]/40 bg-[#1B1035] hover:border-[#F59E0B] p-4 text-left space-y-1 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#FBBF24]">Limpar Mídias Órfãs</div>
                        <p className="text-[11px] text-zinc-400">
                          Apaga arquivos temporários de projetos encerrados.
                        </p>
                      </button>
                      <button
                        onClick={() => void handleMaintenance('export-backup')}
                        className="rounded-2xl border border-[#F59E0B]/40 bg-[#1B1035] hover:bg-[#27174B] p-4 text-left space-y-1 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#F59E0B] flex items-center gap-1.5">
                          <Database className="w-3.5 h-3.5" />
                          Exportar Backup JSON
                        </div>
                        <p className="text-[11px] text-zinc-400">
                          Baixa um resumo seguro de métricas, flags e denúncias.
                        </p>
                      </button>
                    </div>
                  </div>
                )}

                {/* 8. SECURITY & SESSIONS */}
                {section === 'security' && (
                  <div className="space-y-4">
                    <h2 className="text-sm font-bold text-[#FBBF24] uppercase tracking-wider">
                      Configurações de Segurança &amp; Sessões
                    </h2>

                    <div className="rounded-2xl border border-[#9333EA]/40 bg-[#1B1035] p-4 space-y-3">
                      <div className="text-xs font-bold text-white">Proteção Contra Tentativas Inválidas</div>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="space-y-1 text-[11px] text-zinc-300">
                          <span>Máx. tentativas</span>
                          <input
                            type="number"
                            min={3}
                            max={20}
                            value={maxAttempts}
                            onChange={(e) => setMaxAttempts(Number(e.target.value))}
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D071B] px-2.5 py-1.5 text-xs text-white"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-zinc-300">
                          <span>Bloqueio (minutos)</span>
                          <input
                            type="number"
                            min={1}
                            max={120}
                            value={lockoutMinutes}
                            onChange={(e) => setLockoutMinutes(Number(e.target.value))}
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D071B] px-2.5 py-1.5 text-xs text-white"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1 text-[11px] text-zinc-300">
                        <span>Alterar senha administrativa (opcional)</span>
                        <input
                          type="password"
                          value={newPasscode}
                          onChange={(e) => setNewPasscode(e.target.value)}
                          placeholder="Nova senha (mín. 4 caracteres)"
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D071B] px-2.5 py-1.5 text-xs text-white"
                        />
                      </label>
                      <button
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
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Salvar Segurança
                      </button>
                    </div>

                    <div className="rounded-2xl border border-[#9333EA]/40 bg-[#1B1035] p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#FBBF24]">
                          Sessões Ativas ({data.sessions.length})
                        </span>
                        <button
                          onClick={() =>
                            void adminRevokeAllSessions(token).then(() => onSessionInvalid())
                          }
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[10px] font-bold cursor-pointer"
                        >
                          Encerrar Todas
                        </button>
                      </div>
                      {data.sessions.map((s) => (
                        <div
                          key={s.id}
                          className="rounded-xl bg-[#0D071B] border border-zinc-800 px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {s.userAgent}{' '}
                              {s.isCurrent && <span className="text-[#F59E0B]">(Esta sessão)</span>}
                            </div>
                            <div className="text-[10px] text-zinc-400">
                              Criada em {new Date(s.createdAt).toLocaleString('pt-BR')}
                            </div>
                          </div>
                          <button
                            onClick={() =>
                              void adminRevokeSession(token, s.id).then(() => {
                                if (s.isCurrent) onSessionInvalid();
                                else void loadDashboard();
                              })
                            }
                            className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold cursor-pointer shrink-0"
                          >
                            Encerrar
                          </button>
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
    </div>
  );
};
