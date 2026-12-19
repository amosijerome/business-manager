import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, LockKeyhole, Mail } from 'lucide-react';
import { getPlatformError, platformRequest } from '../services/platform.service';

interface LoginResponse {
  token: string;
  admin: { id: number; email: string; fullName: string; permissions: string[] };
}

export function PlatformLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await platformRequest<LoginResponse>('post', '/auth/login', { email, password });
      localStorage.setItem('platformAccessToken', result.token);
      navigate('/platform-admin', { replace: true });
    } catch (requestError) {
      setError(getPlatformError(requestError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-indigo-600 p-3 text-white"><Building2 className="h-6 w-6" /></div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">BMOS Platform</p>
            <h1 className="text-2xl font-bold text-slate-900">Administrator sign in</h1>
          </div>
        </div>
        <p className="mb-6 text-sm text-slate-500">This control room is separate from business accounts.</p>
        {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <label className="mb-4 block text-sm font-medium text-slate-700">
          Email
          <span className="mt-1 flex items-center gap-2 rounded-lg border border-slate-300 px-3">
            <Mail className="h-4 w-4 text-slate-400" />
            <input className="w-full py-2.5 outline-none" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </span>
        </label>
        <label className="mb-6 block text-sm font-medium text-slate-700">
          Password
          <span className="mt-1 flex items-center gap-2 rounded-lg border border-slate-300 px-3">
            <LockKeyhole className="h-4 w-4 text-slate-400" />
            <input className="w-full py-2.5 outline-none" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          </span>
        </label>
        <button disabled={loading} className="w-full rounded-lg bg-indigo-600 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
          {loading ? 'Signing in…' : 'Sign in to platform administration'}
        </button>
      </form>
    </main>
  );
}
