import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import {
  AdminAuthStatus,
  bootstrapAdminPasscode,
  fetchAdminAuthStatus,
  loginAdminPasscode,
} from '../utils/collabClient';

interface AdminAuthModalProps {
  onSuccess: (token: string) => void;
  onClose: () => void;
}

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({ onSuccess, onClose }) => {
  const [status, setStatus] = useState<AdminAuthStatus | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAdminAuthStatus()
      .then((s) => {
        if (active) setStatus(s);
      })
      .catch(() => {
        if (active) setErrorMsg('Não foi possível conectar ao servidor administrativo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!passcode.trim()) {
      setErrorMsg('Digite a senha administrativa.');
      return;
    }

    if (status?.mode === 'bootstrap') {
      if (passcode.trim().length < 4) {
        setErrorMsg('A senha precisa ter pelo menos 4 caracteres.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setErrorMsg('As senhas digitadas não conferem.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await bootstrapAdminPasscode(passcode);
        onSuccess(res.token);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao configurar senha.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginAdminPasscode(passcode);
      onSuccess(res.token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Credencial inválida.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
      <div className="w-full max-w-sm rounded-3xl border border-[#F59E0B]/50 bg-[#120B24] p-6 space-y-5 shadow-[0_0_55px_rgba(245,158,11,0.22)] text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#9333EA] flex items-center justify-center">
              <Lock className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#FBBF24]">
                Acesso Administrativo
              </h2>
              <p className="text-[11px] text-zinc-400">Área restrita Eclipse Edit</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-[#1B1035] text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-zinc-400">Verificando segurança no servidor...</div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {status?.mode === 'bootstrap' && (
              <div className="rounded-xl border border-[#F59E0B]/40 bg-[#1B1035] p-3 text-xs text-zinc-200 space-y-1">
                <div className="font-bold text-[#FBBF24] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Primeiro Acesso — Definir Senha Mestre
                </div>
                <p className="text-[11px] text-zinc-300">
                  Cadastre sua senha administrativa pessoal para proteger este painel no servidor.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300">
                {status?.mode === 'bootstrap' ? 'Nova senha administrativa' : 'Senha de administrador'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#F59E0B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="••••••••"
                  autoFocus
                  className="w-full min-h-[44px] rounded-xl border border-[#9333EA]/50 bg-[#0D071B] pl-9 pr-3 text-sm text-white focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            </div>

            {status?.mode === 'bootstrap' && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Confirmar senha</label>
                <input
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] rounded-xl border border-[#9333EA]/50 bg-[#0D071B] px-3 text-sm text-white focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || status?.lockedOut}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#9333EA] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50"
            >
              {submitting
                ? 'Validando...'
                : status?.mode === 'bootstrap'
                ? 'Registrar Senha e Entrar'
                : 'Entrar no Painel'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
