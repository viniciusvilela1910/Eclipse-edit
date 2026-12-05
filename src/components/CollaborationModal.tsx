import React, { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Flag,
  History,
  Link2,
  MessageCircle,
  Share2,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  CollabAccessRequest,
  CollabHistoryEntry,
  CollabInvite,
  CollabParticipant,
  CollabRole,
  MediaAsset,
  Project,
} from '../types/editor';
import {
  ActiveCollabSession,
  createCollabInvite,
  resolveAccessRequest,
  revokeCollabInvite,
  removeParticipant,
  saveClientDisplayName,
  submitCollabReport,
  updateParticipantRole,
} from '../utils/collabClient';

interface CollaborationModalProps {
  project: Project;
  assets: Map<string, MediaAsset>;
  session: ActiveCollabSession | null;
  participants: CollabParticipant[];
  invites: CollabInvite[];
  requests: CollabAccessRequest[];
  history: CollabHistoryEntry[];
  isStartingSession: boolean;
  onStartOrSyncCollab: (ownerName: string) => Promise<void>;
  onRefreshRoom: () => Promise<void>;
  onClose: () => void;
}

type CollabTab = 'invite' | 'participants' | 'requests' | 'history' | 'report';

export const CollaborationModal: React.FC<CollaborationModalProps> = ({
  project,
  session,
  participants,
  invites,
  requests,
  history,
  isStartingSession,
  onStartOrSyncCollab,
  onRefreshRoom,
  onClose,
}) => {
  const [tab, setTab] = useState<CollabTab>('invite');
  const [ownerName, setOwnerName] = useState(session?.participantName || 'Criador Eclipse');
  const [guestLabel, setGuestLabel] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<CollabInvite | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isOwner = !session || session.role === 'owner';
  const myRole: CollabRole = session?.role || 'owner';

  const buildInviteUrl = (token: string) => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?invite=${encodeURIComponent(token)}`;
  };

  const handleCopy = async (token: string) => {
    const link = buildInviteUrl(token);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedToken(token);
      setTimeout(() => setCopiedToken(null), 2000);
    } catch {
      setStatusMsg(`Link gerado: ${link}`);
    }
  };

  const handleNativeShare = async (inv: CollabInvite) => {
    const url = buildInviteUrl(inv.token);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Eclipse Edit · ${project.name}`,
          text: `Entre comigo no projeto "${project.name}" no Eclipse Edit (${inv.role === 'editor' ? 'Editor' : 'Visualizador'}).`,
          url,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopy(inv.token);
  };

  const handleCreateInvite = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!session?.ownerKey) {
      setErrorMsg('Ative a sala colaborativa antes de criar links.');
      return;
    }
    setBusy(true);
    try {
      const res = await createCollabInvite({
        projectId: project.id,
        ownerKey: session.ownerKey,
        guestLabel: guestLabel.trim() || `Convidado ${invites.length + 1}`,
        role: inviteRole,
        requiresApproval,
      });
      setCreatedInvite(res.invite);
      setGuestLabel('');
      setStatusMsg('Link individual gerado! Envie no WhatsApp ou copie abaixo.');
      await onRefreshRoom();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar convite.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeInvite = async (token: string) => {
    if (!session?.ownerKey) return;
    setBusy(true);
    try {
      await revokeCollabInvite(token, session.ownerKey);
      await onRefreshRoom();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao revogar.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveReq = async (requestId: string, approved: boolean) => {
    if (!session?.ownerKey) return;
    setBusy(true);
    try {
      await resolveAccessRequest(requestId, session.ownerKey, approved);
      await onRefreshRoom();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao responder solicitação.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeRole = async (pid: string, nextRole: 'editor' | 'viewer') => {
    if (!session?.ownerKey) return;
    setBusy(true);
    try {
      await updateParticipantRole(project.id, pid, session.ownerKey, nextRole);
      await onRefreshRoom();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar permissão.');
    } finally {
      setBusy(false);
    }
  };

  const handleKick = async (pid: string) => {
    if (!session?.ownerKey) return;
    setBusy(true);
    try {
      await removeParticipant(project.id, pid, session.ownerKey);
      await onRefreshRoom();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover participante.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReport = async () => {
    if (!reportReason.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await submitCollabReport(project.id, ownerName || 'Participante', reportReason.trim());
      setReportReason('');
      setStatusMsg('Denúncia enviada para análise da moderação.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao enviar denúncia.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl border border-[#9333EA]/50 bg-[#120B24] text-white shadow-[0_0_50px_rgba(147,51,234,0.3)] flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#1B1035] to-[#120B24] border-b border-[#9333EA]/35 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#9333EA] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#FBBF24] truncate">
                Colaboração em Tempo Real
              </h2>
              <p className="text-[11px] text-zinc-300 truncate">
                {project.name} · Seu cargo:{' '}
                <strong className="text-[#F59E0B]">
                  {myRole === 'owner' ? 'Proprietário' : myRole === 'editor' ? 'Editor' : 'Visualizador'}
                </strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[#1B1035] hover:bg-[#27174B] text-zinc-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 py-2 bg-[#0D071B] border-b border-[#9333EA]/25 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'invite', label: 'Convidar', icon: Link2 },
              { id: 'participants', label: `Equipe (${participants.length})`, icon: Users },
              { id: 'requests', label: `Pedidos (${requests.length})`, icon: UserCheck },
              { id: 'history', label: 'Histórico', icon: History },
              { id: 'report', label: 'Denunciar', icon: Flag },
            ] as { id: CollabTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  active
                    ? 'bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white'
                    : 'bg-[#1B1035]/70 text-zinc-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-2 text-xs text-[#FBBF24]">
              {statusMsg}
            </div>
          )}

          {/* Activate Collab Session Banner if not started yet */}
          {!session && (
            <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#1B1035] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#FBBF24]">
                <ShieldCheck className="w-4 h-4" />
                Ativar Sala Colaborativa do Projeto
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Crie uma sala sincronizada para gerar links individuais, compartilhar com amigos pelo
                WhatsApp e editar o vídeo juntos em tempo real.
              </p>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-zinc-300">Seu nome na sala</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => {
                    setOwnerName(e.target.value);
                    saveClientDisplayName(e.target.value);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-[#9333EA]/40 bg-[#0D071B] px-3 text-sm text-white focus:border-[#F59E0B] focus:outline-none"
                  placeholder="Seu apelido..."
                />
              </div>
              <button
                onClick={() => void onStartOrSyncCollab(ownerName)}
                disabled={isStartingSession}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                {isStartingSession ? 'Sincronizando mídias e abrindo sala...' : 'Iniciar Colaboração Agora'}
              </button>
            </div>
          )}

          {/* TAB: CONVIDAR */}
          {tab === 'invite' && session && (
            <div className="space-y-4">
              {isOwner ? (
                <div className="rounded-2xl border border-[#9333EA]/40 bg-[#1B1035] p-4 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#F59E0B]">
                    Gerar Link Individual de Convite
                  </div>
                  <input
                    type="text"
                    value={guestLabel}
                    onChange={(e) => setGuestLabel(e.target.value)}
                    placeholder="Nome do convidado (ex: João Editor)"
                    className="w-full min-h-[40px] rounded-xl border border-[#9333EA]/40 bg-[#0D071B] px-3 text-xs text-white focus:border-[#F59E0B] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setInviteRole('editor')}
                      className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
                        inviteRole === 'editor'
                          ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FBBF24]'
                          : 'border-zinc-700 bg-[#0D071B] text-zinc-300'
                      }`}
                    >
                      Pode Editar
                    </button>
                    <button
                      onClick={() => setInviteRole('viewer')}
                      className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
                        inviteRole === 'viewer'
                          ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FBBF24]'
                          : 'border-zinc-700 bg-[#0D071B] text-zinc-300'
                      }`}
                    >
                      Apenas Visualizar
                    </button>
                  </div>

                  <label className="flex items-center justify-between rounded-xl bg-[#0D071B] border border-[#9333EA]/30 px-3 py-2.5 text-xs text-zinc-200 cursor-pointer">
                    <span>Exigir minha aprovação para entrar</span>
                    <input
                      type="checkbox"
                      checked={requiresApproval}
                      onChange={(e) => setRequiresApproval(e.target.checked)}
                      className="accent-[#F59E0B]"
                    />
                  </label>

                  <button
                    onClick={() => void handleCreateInvite()}
                    disabled={busy}
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Link2 className="w-4 h-4" />
                    Criar Link Individual
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-[#1B1035] border border-[#9333EA]/40 p-3 text-xs text-zinc-300">
                  Apenas o proprietário do projeto pode gerar ou revogar links de convite.
                </div>
              )}

              {/* Newly Created Invite Quick Share */}
              {createdInvite && (
                <div className="rounded-2xl border border-[#F59E0B]/60 bg-[#1B1035] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#FBBF24]">
                      Link pronto para {createdInvite.guestLabel}
                    </span>
                    <span className="text-[10px] text-zinc-300">
                      {createdInvite.role === 'editor' ? 'Editor' : 'Visualizador'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#0D071B] border border-zinc-800 px-2.5 py-2 text-[11px] font-mono text-zinc-300 break-all">
                    {buildInviteUrl(createdInvite.token)}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => void handleCopy(createdInvite.token)}
                      className="min-h-[38px] rounded-xl bg-[#F59E0B] text-[#050508] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {copiedToken === createdInvite.token ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedToken === createdInvite.token ? 'Copiado!' : 'Copiar'}
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Edite comigo o projeto "${project.name}" no Eclipse Edit! Acesse aqui: ${buildInviteUrl(createdInvite.token)}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    <button
                      onClick={() => void handleNativeShare(createdInvite)}
                      className="min-h-[38px] rounded-xl bg-[#9333EA] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Enviar
                    </button>
                  </div>
                </div>
              )}

              {/* Active Invites List */}
              {invites.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-zinc-300">Links Criados</div>
                  {invites.map((inv) => (
                    <div
                      key={inv.token}
                      className="rounded-xl border border-[#9333EA]/30 bg-[#1B1035]/70 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white truncate">{inv.guestLabel}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              inv.status === 'active'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {inv.status === 'active' ? 'Ativo' : 'Revogado'}
                          </span>
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {inv.role === 'editor' ? 'Editor' : 'Visualizador'} ·{' '}
                          {inv.requiresApproval ? 'Com aprovação' : 'Acesso direto'} · {inv.usesCount} uso(s)
                        </div>
                      </div>
                      {inv.status === 'active' && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => void handleCopy(inv.token)}
                            className="p-2 rounded-lg bg-[#0D071B] text-[#F59E0B] cursor-pointer"
                            title="Copiar link"
                          >
                            {copiedToken === inv.token ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          {isOwner && (
                            <button
                              onClick={() => void handleRevokeInvite(inv.token)}
                              className="p-2 rounded-lg bg-rose-500/15 text-rose-300 cursor-pointer"
                              title="Revogar link"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: PARTICIPANTES */}
          {tab === 'participants' && (
            <div className="space-y-2.5">
              {participants.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-4">
                  Inicie a sala colaborativa para ver os participantes em tempo real.
                </p>
              ) : (
                participants.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[#9333EA]/35 bg-[#1B1035] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: p.online ? '#10B981' : '#71717A' }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                          <span style={{ color: p.color }}>●</span>
                          {p.name}
                          {p.id === session?.participantId && (
                            <span className="text-[10px] text-[#F59E0B]">(Você)</span>
                          )}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {p.online ? 'Online agora' : 'Offline'}
                          {typeof p.cursorTime === 'number' ? ` · Agulha em ${p.cursorTime.toFixed(1)}s` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {p.role === 'owner' ? (
                        <span className="px-2 py-1 rounded-lg bg-[#F59E0B]/20 text-[#FBBF24] text-[10px] font-bold">
                          Proprietário
                        </span>
                      ) : isOwner ? (
                        <>
                          <select
                            value={p.role}
                            onChange={(e) =>
                              void handleChangeRole(p.id, e.target.value === 'viewer' ? 'viewer' : 'editor')
                            }
                            className="rounded-lg border border-[#9333EA]/40 bg-[#0D071B] px-2 py-1 text-[10px] text-white"
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Visualizador</option>
                          </select>
                          <button
                            onClick={() => void handleKick(p.id)}
                            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 cursor-pointer"
                            title="Remover participante"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="px-2 py-1 rounded-lg bg-[#0D071B] text-zinc-300 text-[10px]">
                          {p.role === 'editor' ? 'Editor' : 'Visualizador'}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: SOLICITAÇÕES DE ACESSO */}
          {tab === 'requests' && (
            <div className="space-y-2.5">
              {requests.length === 0 ? (
                <div className="rounded-xl border border-zinc-800 bg-[#1B1035]/60 p-6 text-center text-xs text-zinc-400">
                  Nenhuma solicitação pendente de aprovação.
                </div>
              ) : (
                requests.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-[#F59E0B]/40 bg-[#1B1035] p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{r.participantName}</div>
                      <div className="text-[10px] text-zinc-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Aguardando aprovação para entrar
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => void handleResolveReq(r.id, false)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-[11px] font-bold cursor-pointer"
                      >
                        Recusar
                      </button>
                      <button
                        onClick={() => void handleResolveReq(r.id, true)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F59E0B] text-[#050508] text-[11px] font-bold cursor-pointer"
                      >
                        Aprovar
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: HISTÓRICO DE ALTERAÇÕES */}
          {tab === 'history' && (
            <div className="space-y-2">
              {history.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-4">Nenhuma alteração registrada ainda.</p>
              ) : (
                [...history].reverse().map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl border border-[#9333EA]/25 bg-[#1B1035]/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-[#FBBF24]">{h.actorName}: </span>
                      <span className="text-zinc-200">{h.action}</span>
                    </div>
                    <span className="text-[10px] text-zinc-400 shrink-0 font-mono-tabular">
                      {new Date(h.timestamp).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: DENUNCIAR PROJETO */}
          {tab === 'report' && (
            <div className="rounded-2xl border border-[#9333EA]/40 bg-[#1B1035] p-4 space-y-3">
              <div className="text-xs font-bold text-[#FBBF24]">Reportar Projeto ou Abuso</div>
              <p className="text-[11px] text-zinc-300">
                Caso identifique conteúdo inadequado nesta sala colaborativa, envie uma denúncia para
                revisão administrativa.
              </p>
              <textarea
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                rows={3}
                placeholder="Descreva o motivo da denúncia..."
                className="w-full rounded-xl border border-[#9333EA]/40 bg-[#0D071B] p-3 text-xs text-white focus:border-[#F59E0B] focus:outline-none resize-none"
              />
              <button
                onClick={() => void handleSendReport()}
                disabled={busy || !session || !reportReason.trim()}
                className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Enviar Denúncia
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
