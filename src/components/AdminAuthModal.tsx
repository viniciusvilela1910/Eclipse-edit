import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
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
  const [showPass, setShowPass] = useState(false);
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
        if (active) setErrorMsg('Não foi possível verificar o acesso administrativo.');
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
    const trimmed = passcode.trim();
    if (!trimmed) {
      setErrorMsg('Digite a senha para continuar.');
      return;
    }

    if (status?.mode === 'bootstrap') {
      if (trimmed.length < 4) {
        setErrorMsg('A senha precisa ter pelo menos 4 caracteres.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setErrorMsg('As senhas digitadas não conferem.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await bootstrapAdminPasscode(trimmed);
        onSuccess(res.token);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao registrar senha.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginAdminPasscode(trimmed);
      onSuccess(res.token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Senha incorreta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xs rounded-2xl border border-white/15 bg-[#120D1D] p-5 space-y-4 shadow-2xl text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center">
              <Lock className="w-4 h-4 text-zinc-200" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                Verificação Restrita
              </h2>
              <p className="text-[11px] text-zinc-400">Digite a credencial de acesso</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-5 text-center text-xs text-zinc-400">Verificando...</div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {status?.mode === 'bootstrap' && (
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-[11px] text-zinc-300 space-y-1">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Configurar Senha Mestre
                </div>
                <p>Defina a senha inicial do modo administrativo.</p>
              </div>
            )}

            <div className="space-y-1">
              <div className="relative">
                <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Senha"
                  autoFocus
                  autoComplete="off"
                  className="w-full min-h-[42px] rounded-xl border border-white/15 bg-black/40 pl-9 pr-10 text-sm text-white placeholder:text-zinc-500 focus:border-[#EF4444] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {status?.mode === 'bootstrap' && (
              <div>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Confirmar senha"
                  autoComplete="off"
                  className="w-full min-h-[42px] rounded-xl border border-white/15 bg-black/40 px-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#EF4444] focus:outline-none"
                />
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-2 text-xs text-red-200">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || status?.lockedOut}
              className="w-full min-h-[42px] rounded-xl bg-white/15 hover:bg-white/25 border border-white/15 text-white text-xs font-bold tracking-wide cursor-pointer disabled:opacity-50 transition"
            >
              {submitting
                ? 'Validando...'
                : status?.mode === 'bootstrap'
                ? 'Salvar e Entrar'
                : 'Confirmar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
