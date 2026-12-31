// src/pages/Login.jsx
import React, { useState } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import {
  Command, Mail, Lock, Loader2, CheckCircle2, Eye, EyeOff,
  Wallet, Target, Dumbbell, Sparkles
} from 'lucide-react';

export default function Login() {
  const { signIn, signUp } = useAuthStore();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (isLogin) {
        await signIn(email, password);
      } else {
        await signUp(email, password);
        setSuccess('Conta criada com sucesso! Faça login para continuar.');
        setIsLogin(true);
        setPassword('');
      }
    } catch (err) {
      setError(
        err.message === 'Invalid login credentials'
          ? 'Email ou senha incorretos'
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Grade atmosférica e brilho HUD do Bastian */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#06b6d40a_1px,transparent_1px),linear-gradient(to_bottom,#06b6d40a_1px,transparent_1px)] bg-[size:3.5rem_3.5rem]" />
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-cyan-500/10 blur-3xl" />

      <div className="relative z-10 w-full max-w-md surface-primary rounded-3xl p-6 sm:p-8 backdrop-blur-2xl">
        {/* Identidade Bastian */}
        <div className="flex flex-col items-center mb-7">
          <div className="relative flex items-center justify-center w-16 h-16 mb-4">
            <div className="absolute inset-0 rounded-full border border-cyan-500/30 border-t-cyan-400 animate-[spin_10s_linear_infinite]" />
            <div className="absolute inset-1.5 rounded-full border border-indigo-500/25 border-b-indigo-400 animate-[spin_14s_linear_reverse_infinite]" />
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500/25 to-indigo-600/25 border border-cyan-400/35 flex items-center justify-center shadow-[0_0_25px_rgba(6,182,212,0.28)]">
              <Command className="w-5 h-5 text-cyan-300" />
            </div>
          </div>

          <span className="text-[10px] font-mono font-bold uppercase tracking-[0.3em] text-cyan-400/90 mb-1">
            BASTIAN OS
          </span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            {isLogin ? 'Centro de Comando' : 'Criar Conta'}
          </h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-1.5 text-center max-w-xs">
            Seu assistente pessoal com Finanças, Agenda, Treino, Hábitos e IA por voz e texto.
          </p>

          {/* Pilares discretos */}
          <div className="flex items-center justify-center gap-2 mt-4 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
              <Wallet className="w-3 h-3" /> Finanças
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-full">
              <Target className="w-3 h-3" /> Agenda
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-full">
              <Dumbbell className="w-3 h-3" /> Treino
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-300 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-full">
              <Sparkles className="w-3 h-3" /> Bastian IA
            </span>
          </div>
        </div>

        {/* Alerta de Erro */}
        {error && (
          <div role="alert" className="mb-5 p-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs sm:text-sm rounded-xl text-center">
            {error}
          </div>
        )}

        {/* Alerta de Sucesso */}
        {success && (
          <div role="status" className="mb-5 p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs sm:text-sm rounded-xl text-center flex items-center justify-center gap-2">
            <CheckCircle2 size={17} className="shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Email
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Mail className="h-4 w-4 text-slate-500" />
              </div>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-black/35 border border-white/10 rounded-xl py-3 pl-10 pr-3.5 text-base sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 transition-all"
                placeholder="seu@email.com"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Senha
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Lock className="h-4 w-4 text-slate-500" />
              </div>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-black/35 border border-white/10 rounded-xl py-3 pl-10 pr-10 text-base sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 transition-all"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-slate-200 transition-colors"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold py-3 rounded-xl shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed mt-2"
          >
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              isLogin ? 'Inicializar Sessão' : 'Criar Conta'
            )}
          </button>
        </form>

        {/* Rodapé de Troca */}
        <div className="mt-6 pt-4 border-t border-white/10 text-center">
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setError('');
              setSuccess('');
            }}
            className="text-xs sm:text-sm text-slate-400 hover:text-cyan-300 transition-colors"
          >
            {isLogin ? 'Não tem uma conta? Registre-se' : 'Já tem uma conta? Faça login'}
          </button>
        </div>
      </div>
    </div>
  );
}