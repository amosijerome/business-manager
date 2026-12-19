import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { ArrowRight, CheckCircle2, Loader2, MailWarning } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../services/api';

export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    if (!token || token.length !== 64) {
      setStatus('error');
      setMessage('This verification link is invalid or incomplete.');
      return;
    }
    let active = true;
    api.post('/auth/verify-email', { token })
      .then((response) => {
        if (!active) return;
        setStatus('success');
        setMessage(response.data.message);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatus('error');
        setMessage(isAxiosError<{ message?: string }>(error)
          ? error.response?.data?.message || 'This verification link is invalid or expired.'
          : 'This verification link could not be validated.');
      });
    return () => { active = false; };
  }, [token]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f7fb] px-5 py-10">
      <section className="w-full max-w-md rounded-[24px] border border-slate-200 bg-white p-8 text-center shadow-[0_24px_60px_rgba(15,23,42,.10)]">
        <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${status === 'success' ? 'bg-emerald-50 text-emerald-600' : status === 'error' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}>
          {status === 'loading' ? <Loader2 className="h-6 w-6 animate-spin" /> : status === 'success' ? <CheckCircle2 className="h-6 w-6" /> : <MailWarning className="h-6 w-6" />}
        </span>
        <h1 className="mt-5 text-2xl font-bold text-slate-950">{status === 'success' ? 'Email verified' : status === 'error' ? 'Verification unavailable' : 'Verifying email'}</h1>
        <p role={status === 'error' ? 'alert' : 'status'} className="mt-3 text-sm leading-6 text-slate-500">{message}</p>
        <Link to="/login" className="primary-button mt-6 w-full">Continue to sign in <ArrowRight className="h-4 w-4" /></Link>
      </section>
    </main>
  );
}
