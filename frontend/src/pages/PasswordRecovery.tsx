import { useState } from 'react';
import { isAxiosError } from 'axios';
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Mail } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { authService } from '../services/auth.service';

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }
  return fallback;
};

function PasswordStrength({ password }: { password: string }) {
  let score = 0;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const label = ['Very weak', 'Weak', 'Fair', 'Strong', 'Excellent'][score];
  return (
    <div className="mt-2">
      <div className="grid grid-cols-4 gap-1" aria-label={`Password strength: ${label}`}>
        {[1, 2, 3, 4].map((level) => (
          <span key={level} className={`h-1.5 rounded-full ${level <= score ? (score >= 3 ? 'bg-emerald-500' : 'bg-amber-500') : 'bg-slate-200'}`} />
        ))}
      </div>
      {password && <p className="mt-1.5 text-xs text-slate-500">Strength: {label}</p>}
    </div>
  );
}

function RecoveryCard({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-900 via-indigo-800 to-purple-900 p-4">
      <section className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-2xl font-bold text-white">B</div>
          <h1 className="text-2xl font-bold text-gray-900">BMOS</h1>
          <p className="mt-1 text-sm text-gray-500">Business Management Operating System</p>
        </div>
        {children}
      </section>
    </main>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setError('');
    setMessage('');

    try {
      await authService.requestPasswordReset(email);
      setMessage('If an account exists for this email, password reset instructions will be sent.');
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to send reset instructions. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <RecoveryCard>
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600"><Mail className="h-5 w-5" /></div>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Forgot your password?</h2>
          <p className="text-sm text-gray-500">We’ll email a secure reset link if the account exists.</p>
        </div>
      </div>

      {message && <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{message}</div>}
      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="recovery-email" className="mb-1 block text-sm font-medium text-gray-700">Email address</label>
          <input
            id="recovery-email"
            type="email"
            autoComplete="email"
            maxLength={100}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:border-transparent focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <button type="submit" disabled={isLoading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60">
          {isLoading ? <><Loader2 className="h-4 w-4 animate-spin" />Sending...</> : 'Send reset link'}
        </button>
      </form>

      <Link to="/login" className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-800">
        <ArrowLeft className="h-4 w-4" /> Back to sign in
      </Link>
    </RecoveryCard>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const { hash } = useLocation();
  const token = searchParams.get('token') || new URLSearchParams(hash.slice(1)).get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    if (password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Use at least 12 characters with uppercase, lowercase, and a number.');
      return;
    }

    setIsLoading(true);
    try {
      await authService.resetPassword(token, password);
      setIsComplete(true);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'This reset link is invalid or expired. Request a new one.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <RecoveryCard>
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600"><KeyRound className="h-5 w-5" /></div>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Set a new password</h2>
          <p className="text-sm text-gray-500">Choose a strong password for your account.</p>
        </div>
      </div>

      {isComplete ? (
        <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          Your password has been reset. You can now sign in with your new password.
        </div>
      ) : !token ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          This reset link is invalid or incomplete. Request a new password reset link.
        </div>
      ) : (
        <>
          {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="new-password" className="mb-1 block text-sm font-medium text-gray-700">New password</label>
              <div className="relative">
                <input id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={12} required value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 pr-11 text-sm focus:border-transparent focus:ring-2 focus:ring-indigo-500" />
                <button type="button" onClick={() => setShowPassword((shown) => !shown)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <PasswordStrength password={password} />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1 block text-sm font-medium text-gray-700">Confirm new password</label>
              <input id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={12} required value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:border-transparent focus:ring-2 focus:ring-indigo-500" />
            </div>
            <button type="submit" disabled={isLoading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60">
              {isLoading ? <><Loader2 className="h-4 w-4 animate-spin" />Updating...</> : 'Reset password'}
            </button>
          </form>
        </>
      )}

      <Link to="/login" className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-800">
        <ArrowLeft className="h-4 w-4" /> Back to sign in
      </Link>
    </RecoveryCard>
  );
}
