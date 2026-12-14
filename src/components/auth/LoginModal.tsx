import React, { useState } from 'react';
import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import { Usuario } from '../../types/iot';
import { fetchCurrentUser, loginWithCredentials } from '../../services/authService';
import { ThemeToggle } from '../common/ThemeToggle';
import { SimoaLogo } from '../common/SimoaLogo';

interface LoginModalProps {
  isOpen: boolean;
  fullPage?: boolean;
  onClose?: () => void;
  onBackToLanding?: () => void;
  onLoginSuccess: (user: Usuario) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  fullPage = false,
  onClose,
  onBackToLanding,
  onLoginSuccess,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('El correo electrónico es obligatorio.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    if (!password) {
      setError('La contraseña es obligatoria.');
      return;
    }

    setLoading(true);
    try {
      const loginResult = await loginWithCredentials(cleanEmail, password);
      const verifiedProfile = (await fetchCurrentUser()) || loginResult.user;
      setPassword('');
      onLoginSuccess(verifiedProfile);
      if (onClose) onClose();
    } catch (err: any) {
      setError(err?.message || 'No pudimos conectar con SIMOA. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const containerClass = fullPage
    ? 'relative isolate min-h-dvh w-full flex items-center justify-center overflow-hidden p-3 sm:p-6 bg-garden-deep font-sans'
    : 'fixed inset-0 z-50 grid place-items-center overflow-y-auto overscroll-contain p-3 sm:p-4 bg-[#0A2E17]/65 backdrop-blur-md font-sans';

  return (
    <div className={containerClass}>
      {fullPage && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <img
            src="/assets/images/simoa-greenhouse.webp"
            alt=""
            className="size-full scale-105 object-cover object-center blur-[4px]"
          />
          <div className="absolute inset-0 bg-garden-deep/50" />
        </div>
      )}
      <div className="relative w-full max-w-md bg-white dark:bg-[#1D2B23] text-[#26332D] dark:text-[#EDF2E9] rounded-2xl overflow-hidden  border border-[#708476] dark:border-[#718C7B] shadow-[0_8px_30px_rgba(13,59,30,0.12)] transition-colors duration-200">
        <div className="p-5 sm:p-9">
          <SimoaLogo className="w-32 mb-7" />
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-lg sm:text-[22px] font-bold text-[#26332D] dark:text-[#EDF2E9] mt-1">
                {import.meta.env.MODE === "demo" ? "Elige un perfil" : "Iniciar sesión"}
              </h1>
              <div className="flex items-center gap-2">
                <ThemeToggle />
                {onBackToLanding && (
                  <button
                    type="button"
                    onClick={onBackToLanding}
                    className="text-[14px] text-[#4F5D56] dark:text-[#B4C5B9] hover:text-[#164734] dark:hover:text-[#A8C58F] inline-flex items-center gap-1.5 cursor-pointer font-medium"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Volver
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div role="alert" className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-red-950/50 border border-[#FCA5A5] dark:border-red-800/60 text-[#DC2626] dark:text-red-300 text-[14px] flex items-center gap-2.5 font-medium">
                <AlertCircle className="w-4 h-4 text-[#DC2626] dark:text-red-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {import.meta.env.MODE === "demo" ? (
              <div className="space-y-3">
                <p className="text-sm">Demostración de solo lectura con datos simulados.</p>
                <a className="block p-3 rounded-xl bg-[#164734] text-white font-semibold" href="/?perfil=admin#sistema"><span>Administrador</span><span className="block mt-1 text-xs font-normal">Ver mediciones, configurar sensores y gestionar equipos.</span></a>
                <a className="block p-3 rounded-xl border font-semibold" href="/?perfil=operador#sistema"><span>Operador</span><span className="block mt-1 text-xs font-normal">Consultar el clima y revisar los avisos de cada zona.</span></a>
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="simoa-login-email" className="block text-[14px] font-semibold text-[#26332D] dark:text-[#EDF2E9] mb-1.5">
                  Correo electrónico
                </label>
                <div className="relative flex items-center">
                  <Mail className="absolute left-4 w-4 h-4 text-[#4F5D56] dark:text-[#B4C5B9] pointer-events-none" />
                  <input
                    id="simoa-login-email" type="email" autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="h-11 w-full rounded-xl border border-[#708476] dark:border-[#718C7B] bg-white dark:bg-[#141D19] text-sm text-[#26332D] dark:text-[#EDF2E9] placeholder:text-[#4F5D56] dark:placeholder:text-[#B4C5B9]/70 focus:border-[#164734] dark:focus:border-[#A8C58F] focus-visible:outline-2 focus-visible:outline-[#164734] pl-11 pr-4"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="simoa-login-password" className="block text-[14px] font-semibold text-[#26332D] dark:text-[#EDF2E9] mb-1.5">
                  Contraseña
                </label>
                <div className="relative flex items-center">
                  <Lock className="absolute left-4 w-4 h-4 text-[#4F5D56] dark:text-[#B4C5B9] pointer-events-none" />
                  <input
                    id="simoa-login-password" autoComplete="current-password" type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 w-full rounded-xl border border-[#708476] dark:border-[#718C7B] bg-white dark:bg-[#141D19] text-sm text-[#26332D] dark:text-[#EDF2E9] placeholder:text-[#4F5D56] dark:placeholder:text-[#B4C5B9]/70 focus:border-[#164734] dark:focus:border-[#A8C58F] focus-visible:outline-2 focus-visible:outline-[#164734] pl-11 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 p-3 text-[#4F5D56] dark:text-[#B4C5B9] hover:text-[#26332D] dark:hover:text-[#EDF2E9] cursor-pointer"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="bg-[#164734] text-white dark:bg-[#d2f3ac] dark:text-[#143829] rounded-xl disabled:opacity-60 w-full py-3 cursor-pointer justify-center flex items-center gap-2 font-semibold"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mr-1" />
                    Iniciando sesión…
                  </>
                ) : (
                  <>
                    Ingresar
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </>
                )}
              </button>
            </form>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
