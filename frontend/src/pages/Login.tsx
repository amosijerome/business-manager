import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { BarChart3, Eye, EyeOff, Lock, Mail, Loader2, ShieldCheck, TrendingUp, Boxes } from 'lucide-react';
import { isAxiosError } from 'axios';
import api from '../services/api';

export function Login() {
  const navigate = useNavigate();
  const { login, isLoading, error, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resendMessage, setResendMessage] = useState('');

  const resendVerification = async () => {
    setResendMessage('');
    try {
      const response = await api.post('/auth/resend-verification', { email: unverifiedEmail });
      setResendMessage(response.data.message);
    } catch {
      setResendMessage('The verification email could not be sent. Try again later.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (requestError) {
      if (isAxiosError<{ code?: string }>(requestError) && requestError.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(email);
      }
    }
  };

  return (
    <main className="grid min-h-screen bg-slate-50 lg:grid-cols-[1.08fr_0.92fr]">
      <section className="relative hidden overflow-hidden bg-[#0b1f3a] px-12 py-10 lg:flex lg:flex-col xl:px-16">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, rgba(59,130,246,.45), transparent 28%), radial-gradient(circle at 85% 80%, rgba(14,165,233,.22), transparent 24%)' }} />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500 text-white shadow-[0_12px_30px_rgba(59,130,246,.30)]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[15px] font-bold text-white">SMART RISK</p>
            <p className="text-xs text-slate-400">Retail intelligence platform</p>
          </div>
        </div>

        <div className="relative my-auto max-w-xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-blue-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Decision-support for retail businesses
          </div>
          <h1 className="text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-5xl">
            Make every retail decision with confidence.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-slate-300">
            Monitor sales, inventory, margins and risk from one professional control center built for modern retail operations.
          </p>
          <div className="mt-9 grid gap-3 sm:grid-cols-3">
            {[
              { icon: TrendingUp, label: 'Sales intelligence', value: 'Live trends' },
              { icon: Boxes, label: 'Stock control', value: 'Reorder signals' },
              { icon: ShieldCheck, label: 'Risk visibility', value: 'Clear factors' },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
                <item.icon className="h-5 w-5 text-blue-400" />
                <p className="mt-4 text-xs text-slate-400">{item.label}</p>
                <p className="mt-1 text-sm font-semibold text-white">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-slate-500">© 2026 Smart Business Risk Assessment</p>
      </section>

      <section className="relative flex min-h-screen items-start justify-center overflow-hidden bg-[#f3f6fc] px-5 py-8 sm:px-10 sm:py-10 lg:items-center lg:px-12">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-200/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-indigo-100/70 blur-3xl" />
        <div className="relative z-10 w-full max-w-[460px]">
          <div className="rounded-[28px] border border-white/80 bg-white/95 p-6 shadow-[0_28px_90px_-40px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/5 backdrop-blur sm:p-9">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-700 text-white shadow-lg shadow-blue-900/20">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold tracking-tight text-slate-950">SMART RISK</p>
                <p className="text-xs text-slate-500">Retail intelligence platform</p>
              </div>
            </div>

            <div className="mb-7">
              <p className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-blue-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Secure sign in
              </p>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-[2.1rem]">Welcome back</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">Sign in to manage your retail operations and risk insights.</p>
            </div>

            {error && (
              <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                {error}
              </div>
            )}
            {unverifiedEmail && (
              <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                <p>Email verification is required for this account.</p>
                <button type="button" onClick={() => void resendVerification()} className="mt-2 font-bold text-blue-700 hover:text-blue-900">Resend verification email</button>
                {resendMessage && <p className="mt-2 text-xs" role="status">{resendMessage}</p>}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="login-email" className="mb-2 block text-sm font-semibold text-slate-700">Email address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input id="login-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required
                    placeholder="you@business.com" autoComplete="email"
                    className="field-input py-3 pl-10" />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="login-password" className="text-sm font-semibold text-slate-700">Password</label>
                  <Link to="/forgot-password" className="text-xs font-semibold text-blue-600 hover:text-blue-700">Forgot password?</Link>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input id="login-password" type={showPass ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required
                    placeholder="••••••••" autoComplete="current-password"
                    className="field-input py-3 pl-10 pr-11" />
                  <button type="button" onClick={() => setShowPass(!showPass)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    aria-pressed={showPass}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700">
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={isLoading}
                className="primary-button w-full justify-center rounded-xl py-3.5 text-sm font-bold shadow-lg shadow-blue-600/20 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70">
                {isLoading ? <><Loader2 className="w-4 h-4 animate-spin" />Signing in...</> : 'Sign In'}
              </button>
            </form>

            <div className="my-6 h-px bg-slate-100" />
            <p className="text-center text-sm text-slate-500">
              New to Smart Risk? <Link to="/register" className="font-bold text-blue-700 hover:text-blue-800">Create an account</Link>
            </p>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />
            Your account details are protected.
          </p>
        </div>
      </section>
    </main>
  );
}
