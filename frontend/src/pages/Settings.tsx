import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, Building2, Check, ChevronDown, Loader2, MapPin, SlidersHorizontal, Wallet } from 'lucide-react';
import { api } from '../services/api';

type BusinessProfile = {
  id: number;
  name: string;
  category: string | null;
  registrationNumber: string | null;
  businessType: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  openingDate: string | null;
  currency: string;
  taxRate: number;
  openingCapital: number;
  revenueTarget: number;
  profitTarget: number;
  timezone: string;
  weekStartsOn: 'monday' | 'sunday';
  defaultPaymentMethod: string;
  financialYearStartMonth: number;
  status: string;
};

type ApiEnvelope<T> = { data: T };

type ProfileForm = Omit<BusinessProfile, 'id' | 'status' | 'taxRate' | 'openingCapital' | 'revenueTarget' | 'profitTarget' | 'financialYearStartMonth'> & {
  taxRate: string;
  openingCapital: string;
  revenueTarget: string;
  profitTarget: string;
  financialYearStartMonth: string;
};

const emptyForm: ProfileForm = {
  name: '',
  category: '',
  registrationNumber: '',
  businessType: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  country: '',
  openingDate: '',
  currency: '',
  taxRate: '0',
  openingCapital: '0',
  revenueTarget: '0',
  profitTarget: '0',
  timezone: 'Africa/Dar_es_Salaam',
  weekStartsOn: 'monday',
  defaultPaymentMethod: 'cash',
  financialYearStartMonth: '1',
};

const categories = ['Apparel', 'Automotive', 'Beauty & Personal Care', 'Electronics', 'Food & Beverage', 'General Retail', 'Grocery', 'Health & Pharmacy', 'Home & Furniture', 'Hospitality', 'Wholesale'];
const currencies = ['KES', 'NGN', 'TZS', 'UGX', 'USD', 'ZAR', 'EUR', 'GBP', 'INR', 'GHS', 'RWF'];
const timezones = ['Africa/Dar_es_Salaam', 'Africa/Nairobi', 'Africa/Kampala', 'Africa/Lagos', 'Africa/Johannesburg', 'UTC', 'Europe/London', 'America/New_York'];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function toForm(profile: BusinessProfile): ProfileForm {
  return {
    name: profile.name ?? '',
    category: profile.category ?? '',
    registrationNumber: profile.registrationNumber ?? '',
    businessType: profile.businessType ?? '',
    email: profile.email ?? '',
    phone: profile.phone ?? '',
    address: profile.address ?? '',
    city: profile.city ?? '',
    country: profile.country ?? '',
    openingDate: profile.openingDate ?? '',
    currency: profile.currency ?? '',
    taxRate: String(profile.taxRate ?? 0),
    openingCapital: String(profile.openingCapital ?? 0),
    revenueTarget: String(profile.revenueTarget ?? 0),
    profitTarget: String(profile.profitTarget ?? 0),
    timezone: profile.timezone || 'Africa/Dar_es_Salaam',
    weekStartsOn: profile.weekStartsOn || 'monday',
    defaultPaymentMethod: profile.defaultPaymentMethod || 'cash',
    financialYearStartMonth: String(profile.financialYearStartMonth || 1),
  };
}

function errorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } }).response;
    const firstValidationError = response?.data?.errors && Object.values(response.data.errors)[0]?.[0];
    return firstValidationError || response?.data?.message || 'Unable to save the business profile. Please try again.';
  }
  return error instanceof Error ? error.message : 'Unable to save the business profile. Please try again.';
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10';

export function Settings() {
  const [form, setForm] = useState<ProfileForm>(emptyForm);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    api.get<ApiEnvelope<BusinessProfile>>('/business/profile')
      .then(({ data: response }) => {
        if (!active) return;
        setForm(toForm(response.data));
        setProfileId(response.data.id);
        setStatus(response.data.status);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load your business profile. Please refresh to try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const update = (key: keyof ProfileForm, value: string) => {
    setForm(current => ({ ...current, [key]: value }));
    setSuccess('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        registrationNumber: form.registrationNumber || null,
        businessType: form.businessType || null,
        category: form.category || null,
        email: form.email || null,
        phone: form.phone || null,
        address: form.address || null,
        city: form.city || null,
        country: form.country || null,
        openingDate: form.openingDate || null,
        taxRate: Number(form.taxRate),
        openingCapital: Number(form.openingCapital),
        revenueTarget: Number(form.revenueTarget),
        profitTarget: Number(form.profitTarget),
        financialYearStartMonth: Number(form.financialYearStartMonth),
      };
      const { data: response } = await api.put<ApiEnvelope<BusinessProfile>>('/business/profile', payload);
      setForm(toForm(response.data));
      setProfileId(response.data.id);
      setStatus(response.data.status);
      setSuccess('Business profile updated successfully.');
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    api.get<ApiEnvelope<BusinessProfile>>('/business/profile').then(({ data: response }) => {
      setForm(toForm(response.data));
      setError('');
      setSuccess('');
    }).catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Could not reload your saved profile.'));
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700"><SlidersHorizontal size={16} /> Business configuration</div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950">Business profile</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Manage your business identity, operating preferences, and financial defaults in one place.</p>
        </div>
        {profileId !== null && (
          <div className="flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 sm:self-auto">
            <span className={`h-2 w-2 rounded-full ${status === 'active' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Business'} <span className="text-slate-300">·</span> Profile #{profileId}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle size={18} className="mt-0.5 shrink-0" /><span>{error}</span>
        </div>
      )}
      {success && (
        <div role="status" className="mb-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <Check size={18} className="shrink-0" />{success}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500"><Loader2 className="animate-spin" size={20} />Loading saved business profile…</div>
      ) : (
        <>
          <div className="mb-5 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-sm leading-6 text-blue-900">
            This workspace is connected to one business profile. Your account does not currently support creating or switching between multiple businesses.
          </div>
          <form onSubmit={submit} className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-start gap-3 border-b border-slate-100 p-5 sm:p-6">
                <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><Building2 size={20} /></div>
                <div><h2 className="font-semibold text-slate-900">Business identity</h2><p className="mt-1 text-sm text-slate-500">The legal and commercial details displayed across your workspace.</p></div>
              </div>
              <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
                <Field label="Business name"><input className={inputClass} required minLength={2} maxLength={200} value={form.name} onChange={event => update('name', event.target.value)} placeholder="e.g. Northstar Retail" /></Field>
                <Field label="Business category"><input className={inputClass} list="business-categories" value={form.category ?? ''} onChange={event => update('category', event.target.value)} placeholder="Search or enter a category" /><datalist id="business-categories">{categories.map(item => <option key={item} value={item} />)}</datalist></Field>
                <Field label="Business type"><input className={inputClass} list="business-types" value={form.businessType ?? ''} onChange={event => update('businessType', event.target.value)} placeholder="Choose or enter a type" /><datalist id="business-types">{['Sole proprietorship', 'Partnership', 'Limited liability company', 'Corporation', 'Cooperative', 'Non-profit'].map(item => <option key={item} value={item} />)}</datalist></Field>
                <Field label="Registration number" hint="Optional business or tax registration reference."><input className={inputClass} maxLength={100} value={form.registrationNumber ?? ''} onChange={event => update('registrationNumber', event.target.value)} placeholder="Enter registration number" /></Field>
                <Field label="Business email"><input className={inputClass} type="email" maxLength={200} value={form.email ?? ''} onChange={event => update('email', event.target.value)} placeholder="you@business.com" /></Field>
                <Field label="Business phone"><input className={inputClass} type="tel" maxLength={50} value={form.phone ?? ''} onChange={event => update('phone', event.target.value)} placeholder="+255…" /></Field>
                <Field label="Opening date"><input className={inputClass} type="date" max={new Date().toISOString().slice(0, 10)} value={form.openingDate ?? ''} onChange={event => update('openingDate', event.target.value)} /></Field>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-start gap-3 border-b border-slate-100 p-5 sm:p-6">
                <div className="rounded-xl bg-violet-50 p-2.5 text-violet-700"><MapPin size={20} /></div>
                <div><h2 className="font-semibold text-slate-900">Location</h2><p className="mt-1 text-sm text-slate-500">Set the business address and reporting time zone.</p></div>
              </div>
              <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
                <Field label="Street address"><input className={inputClass} maxLength={500} value={form.address ?? ''} onChange={event => update('address', event.target.value)} placeholder="Street and building" /></Field>
                <Field label="City"><input className={inputClass} maxLength={100} value={form.city ?? ''} onChange={event => update('city', event.target.value)} placeholder="City or town" /></Field>
                <Field label="Country"><input className={inputClass} list="business-countries" maxLength={100} value={form.country ?? ''} onChange={event => update('country', event.target.value)} placeholder="Search or enter a country" /><datalist id="business-countries">{['Ghana', 'India', 'Kenya', 'Nigeria', 'Rwanda', 'South Africa', 'Tanzania', 'Uganda', 'United Kingdom', 'United States'].map(item => <option key={item} value={item} />)}</datalist></Field>
                <Field label="Business time zone"><input className={inputClass} list="business-timezones" required value={form.timezone} onChange={event => update('timezone', event.target.value)} placeholder="Search time zones" /><datalist id="business-timezones">{timezones.map(item => <option key={item} value={item} />)}</datalist></Field>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-start gap-3 border-b border-slate-100 p-5 sm:p-6">
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700"><Wallet size={20} /></div>
                <div><h2 className="font-semibold text-slate-900">Operating & financial preferences</h2><p className="mt-1 text-sm text-slate-500">Set defaults used by business reports and transaction workflows.</p></div>
              </div>
              <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
                <Field label="Reporting currency" hint="Use a three-letter ISO 4217 currency code."><input className={inputClass} list="business-currencies" required pattern="[A-Za-z]{3}" maxLength={3} value={form.currency} onChange={event => update('currency', event.target.value.toUpperCase())} placeholder="e.g. TZS" /><datalist id="business-currencies">{currencies.map(item => <option key={item} value={item} />)}</datalist></Field>
                <Field label="Default tax rate (%)"><input className={inputClass} type="number" min="0" max="100" step="0.01" required value={form.taxRate} onChange={event => update('taxRate', event.target.value)} /></Field>
                <Field label="Opening capital"><input className={inputClass} type="number" min="0" step="0.01" required value={form.openingCapital} onChange={event => update('openingCapital', event.target.value)} /></Field>
                <Field label="Revenue target"><input className={inputClass} type="number" min="0" step="0.01" required value={form.revenueTarget} onChange={event => update('revenueTarget', event.target.value)} /></Field>
                <Field label="Profit target"><input className={inputClass} type="number" min="0" step="0.01" required value={form.profitTarget} onChange={event => update('profitTarget', event.target.value)} /></Field>
                <Field label="Default payment method"><span className="relative block"><select className={`${inputClass} appearance-none pr-10`} value={form.defaultPaymentMethod} onChange={event => update('defaultPaymentMethod', event.target.value)}><option value="cash">Cash</option><option value="mobile_money">Mobile money</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="cheque">Cheque</option></select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" /></span></Field>
                <Field label="Week starts on"><span className="relative block"><select className={`${inputClass} appearance-none pr-10`} value={form.weekStartsOn} onChange={event => update('weekStartsOn', event.target.value)}><option value="monday">Monday</option><option value="sunday">Sunday</option></select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" /></span></Field>
                <Field label="Financial year starts"><span className="relative block"><select className={`${inputClass} appearance-none pr-10`} value={form.financialYearStartMonth} onChange={event => update('financialYearStartMonth', event.target.value)}>{months.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" /></span></Field>
              </div>
            </section>

            <div className="sticky bottom-3 flex flex-col-reverse gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
              <p className="px-2 text-xs text-slate-500">Changes are saved to your business profile and used as business defaults.</p>
              <div className="flex gap-3">
                <button type="button" onClick={reset} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50">Discard changes</button>
                <button type="submit" disabled={saving || loading} className="inline-flex min-w-36 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">{saving ? <><Loader2 size={16} className="animate-spin" />Saving…</> : <><Check size={16} />Save profile</>}</button>
              </div>
            </div>
          </form>
        </>
      )}
    </main>
  );
}

export default Settings;
