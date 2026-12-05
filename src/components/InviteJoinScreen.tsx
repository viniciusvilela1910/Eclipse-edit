import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Film, ShieldAlert, Users, X } from 'lucide-react';
import { CollabInvite, CollabParticipant, CollabRole, MediaAsset, Project } from '../types/editor';
import {
  ActiveCollabSession,
  downloadCollabMedia,
  getOrCreateClientIdentity,
  joinByInviteToken,
  pollRequestStatus,
  resolveInviteToken,
  saveClientDisplayName,
} from '../utils/collabClient';
import { saveMediaRecord } from '../utils/storage';

interface InviteJoinScreenProps {
  inviteToken: string;
  onCancel: () => void;
  onJoined: (payload: {
    project: Project;
    assets: Map<string, MediaAsset>;
    session: ActiveCollabSession;
    participants: CollabParticipant[];
  }) => void;
}

export const InviteJoinScreen: React.FC<InviteJoinScreenProps> = ({
  inviteToken,
  onCancel,
  onJoined,
}) => {
  const identity = getOrCreateClientIdentity();
  const [participantName, setParticipantName] = useState(identity.clientName);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inviteInfo, setInviteInfo] = useState<{
    invite: CollabInvite;
    projectName: string;
    aspectRatio: string;
    ownerName: string;
    participantCount: number;
  } | null>(null);
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    resolveInviteToken(inviteToken)
      .then((res) => {
        if (active) setInviteInfo(res);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Convite inválido.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [inviteToken]);

  const completeJoin = async (data: {
    project: Project;
    assetsMeta: Record<string, MediaAsset>;
    participants: CollabParticipant[];
    role: CollabRole;
    participantId: string;
    participantToken: string;
  }) => {
    const assetMap = new Map<string, MediaAsset>();
    const metaValues = Object.values(data.assetsMeta || {});
    await Promise.all(
      metaValues.map(async (asset) => {
        assetMap.set(asset.id, asset);
        if (asset.kind === 'video' || asset.kind === 'image' || asset.kind === 'audio' || (asset.kind === 'sticker' && !asset.stickerSvgId)) {
          const blob = await downloadCollabMedia(data.project.id, asset.id);
          if (blob) {
            await saveMediaRecord(asset, blob);
          }
        }
      })
    );

    onJoined({
      project: data.project,
      assets: assetMap,
      participants: data.participants,
      session: {
        projectId: data.project.id,
        role: data.role,
        participantId: data.participantId,
        participantName: participantName.trim() || 'Convidado',
        participantToken: data.participantToken,
      },
    });
  };

  const handleJoinClick = async () => {
    setJoining(true);
    setErrorMsg(null);
    saveClientDisplayName(participantName);
    try {
      const resp = await joinByInviteToken({
        token: inviteToken,
        participantId: identity.clientId,
        participantName: participantName.trim() || 'Convidado',
      });
      if (resp.status === 'pending') {
        setPendingRequestId(resp.requestId);
        return;
      }
      await completeJoin(resp);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao entrar no projeto.');
    } finally {
      setJoining(false);
    }
  };

  // Poll owner approval when waiting
  useEffect(() => {
    if (!pendingRequestId) return;
    const timer = window.setInterval(async () => {
      try {
        const st = await pollRequestStatus(pendingRequestId);
        if (st.status === 'approved') {
          window.clearInterval(timer);
          setPendingRequestId(null);
          await handleJoinClick();
        } else if (st.status === 'rejected') {
          window.clearInterval(timer);
          setPendingRequestId(null);
          setErrorMsg('Sua solicitação foi recusada pelo proprietário do projeto.');
        }
      } catch {
        // retry next tick
      }
    }, 2000);
    return () => window.clearInterval(timer);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07040F]/95 backdrop-blur-md p-4">
      <div className="w-full max-w-md rounded-3xl border border-[#9333EA]/50 bg-[#120B24] p-6 space-y-5 shadow-[0_0_60px_rgba(147,51,234,0.35)] text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#9333EA] flex items-center justify-center">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-display text-lg font-extrabold text-[#FBBF24]">
                Convite de Colaboração
              </h1>
              <p className="text-[11px] text-zinc-300">Eclipse Edit · Edição Compartilhada</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="p-2 rounded-xl bg-[#1B1035] text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-zinc-300">Validando link de convite...</div>
        ) : errorMsg ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4 flex items-start gap-2.5 text-xs text-rose-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button
              onClick={onCancel}
              className="w-full min-h-[44px] rounded-xl bg-[#1B1035] border border-[#9333EA]/40 text-xs font-bold cursor-pointer"
            >
              Voltar ao Início
            </button>
          </div>
        ) : pendingRequestId ? (
          <div className="rounded-2xl border border-[#F59E0B]/50 bg-[#1B1035] p-5 text-center space-y-3">
            <Clock className="w-8 h-8 text-[#F59E0B] mx-auto animate-pulse" />
            <div className="text-sm font-bold text-[#FBBF24]">Aguardando Aprovação</div>
            <p className="text-xs text-zinc-300">
              O proprietário <strong>{inviteInfo?.ownerName}</strong> recebeu seu pedido. Assim que ele
              aprovar, o editor abrirá automaticamente!
            </p>
          </div>
        ) : (
          inviteInfo && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#9333EA]/40 bg-[#1B1035] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-400 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-[#F59E0B]" />
                    Projeto
                  </span>
                  <span className="text-xs font-mono-tabular text-[#FBBF24]">{inviteInfo.aspectRatio}</span>
                </div>
                <div className="text-base font-extrabold text-white">{inviteInfo.projectName}</div>
                <div className="text-xs text-zinc-300">
                  Convidado por <strong className="text-[#F59E0B]">{inviteInfo.ownerName}</strong> ·{' '}
                  {inviteInfo.invite.role === 'editor' ? 'Permissão: Pode Editar' : 'Permissão: Apenas Visualizar'}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Seu nome para aparecer na equipe</label>
                <input
                  type="text"
                  value={participantName}
                  onChange={(e) => setParticipantName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#9333EA]/45 bg-[#0D071B] px-3.5 text-sm text-white focus:border-[#F59E0B] focus:outline-none"
                  placeholder="Digite seu nome..."
                />
              </div>

              <button
                onClick={() => void handleJoinClick()}
                disabled={joining}
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {joining ? 'Baixando projeto e mídias...' : 'Entrar no Projeto Agora'}
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
};
