import { useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { ArrowLeft, Building2, Check, Eye, EyeOff, Loader2, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';

function passwordScore(password: string) {
  let score = 0;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return score;
}

function errorMessage(error: unknown) {
  if (isAxiosError<{ message?: string; errors?: Record<string, string[]> }>(error)) {
    const validation = error.response?.data?.errors;
    if (validation) return Object.values(validation).flat().join(' ');
    return error.response?.data?.message || 'Registration could not be completed.';
  }
  return 'Registration could not be completed.';
}

export function Register() {
  const [form, setForm] = useState({
    businessName: '',
    fullName: '',
    email: '',
    phone: '',
    city: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const score = useMemo(() => passwordScore(form.password), [form.password]);

  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!form.businessName.trim() || !form.fullName.trim()) {
      setError('Business name and full name are required.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    if (form.password.length < 12 || !/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      setError('Use at least 12 characters with uppercase, lowercase, and a number.');
      return;
    }
    setLoading(true);
    try {
      const response = await api.post('/storefront/register-business', {
        businessName: form.businessName.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim() || undefined,
        city: form.city.trim() || undefined,
      });
      setSuccess(response.data.message);
      setForm({ businessName: '', fullName: '', email: '', phone: '', city: '', password: '', confirmPassword: '' });
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  const strengthLabel = ['Very weak', 'Weak', 'Fair', 'Strong', 'Excellent'][score];

  return (
    <main className="grid min-h-screen bg-slate-50 lg:grid-cols-[.88fr_1.12fr]">
      <section className="relative hidden overflow-hidden bg-[#07182d] p-12 lg:flex lg:flex-col">
        <div className="absolute inset-0 opacity-70" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, rgba(59,130,246,.28), transparent 28%), radial-gradient(circle at 80% 80%, rgba(14,165,233,.16), transparent 25%)' }} />
        <Brand />
        <div className="relative my-auto max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-300">Secure business account</p>
          <h1 className="mt-5 text-4xl font-bold leading-tight text-white">Create your retail control center.</h1>
          <p className="mt-5 text-base leading-7 text-slate-300">Register a business, verify your email, and then sign in to manage operations and risk.</p>
          <div className="mt-8 space-y-3">
            {['Protected by hashed passwords', 'Tenant and branch separation', 'Email verification required'].map((item) => (
              <div key={item} className="flex items-center gap-3 text-sm text-slate-200"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-500/15 text-blue-300"><Check className="h-3.5 w-3.5" /></span>{item}</div>
            ))}
          </div>
        </div>
        <Link to="/" className="relative inline-flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Back to website</Link>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[520px]">
          <div className="mb-7 lg:hidden"><Brand /></div>
          <p className="text-sm font-semibold text-blue-600">Create account</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Register your business</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">A verification link is required before this account can sign in.</p>

          {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {success && <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Business name" icon={<Building2 />} value={form.businessName} onChange={(value) => update('businessName', value)} placeholder="Example Retail" required />
              <Field label="Full name" icon={<UserRound />} value={form.fullName} onChange={(value) => update('fullName', value)} placeholder="Account owner" required />
            </div>
            <Field label="Email address" icon={<Mail />} type="email" value={form.email} onChange={(value) => update('email', value)} placeholder="owner@example.com" required />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone" icon={<Phone />} type="tel" value={form.phone} onChange={(value) => update('phone', value)} placeholder="+255..." />
              <Field label="City" icon={<Building2 />} value={form.city} onChange={(value) => update('city', value)} placeholder="City" />
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">Password</label>
              <div className="relative">
                <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.password}
                  onChange={(event) => update('password', event.target.value)} required minLength={12}
                  className="field-input py-3 pl-10 pr-11" placeholder="At least 12 characters" />
                <button type="button" onClick={() => setShowPassword((shown) => !shown)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1" aria-label={`Password strength: ${strengthLabel}`}>
                {[1, 2, 3, 4].map((level) => (
                  <span key={level} className={`h-1.5 rounded-full ${level <= score ? (score >= 3 ? 'bg-emerald-500' : 'bg-amber-500') : 'bg-slate-200'}`} />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{form.password ? `Strength: ${strengthLabel}` : 'Use 12+ characters with uppercase, lowercase, and a number.'}</p>
            </div>
            <Field label="Confirm password" icon={<LockKeyhole />} type={showPassword ? 'text' : 'password'} value={form.confirmPassword} onChange={(value) => update('confirmPassword', value)} placeholder="Repeat password" required autoComplete="new-password" />
            <button type="submit" disabled={loading} className="primary-button w-full py-3">
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" />Creating account...</> : 'Create secure account'}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-500">Already have an account? <Link to="/login" className="font-bold text-blue-700 hover:text-blue-800">Sign in</Link></p>
        </div>
      </section>
    </main>
  );
}

function Brand() {
  return (
    <div className="relative flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500 text-white"><Building2 className="h-5 w-5" /></span>
      <span><span className="block text-sm font-bold text-slate-950 lg:text-white">SMART RISK</span><span className="block text-xs text-slate-500 lg:text-slate-400">Retail intelligence platform</span></span>
    </div>
  );
}

function Field({ label, icon, type = 'text', value, onChange, placeholder, required = false, autoComplete }: {
  label: string;
  icon: React.ReactNode;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-slate-700">{label}</label>
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 [&>svg]:h-4 [&>svg]:w-4 text-slate-400">{icon}</span>
        <input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder}
          required={required} autoComplete={autoComplete} className="field-input py-3 pl-10" />
      </div>
    </div>
  );
}
