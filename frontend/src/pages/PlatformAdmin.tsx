import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Activity, AlertTriangle, Building2, Check, ClipboardList, CreditCard,
  Gauge, KeyRound, Layers3, LogOut, Plus, Settings, Shield, ToggleLeft,
} from 'lucide-react';
import { getPlatformError, platformRequest } from '../services/platform.service';
import type {
  PlatformAdminIdentity, PlatformAuditEntry, PlatformBusiness, PlatformIncident,
  PlatformModule, PlatformOverview, PlatformPlan, PlatformSubscription,
} from '../services/platform.service';

type Section =
  | 'overview' | 'businesses' | 'modules' | 'plans' | 'subscriptions'
  | 'permissions' | 'audit' | 'settings' | 'integrations' | 'security';

const SECTIONS: Array<{ key: Section; label: string; permission: string; icon: typeof Building2 }> = [
  { key: 'overview', label: 'Overview', permission: 'dashboard.view', icon: Gauge },
  { key: 'businesses', label: 'Businesses', permission: 'businesses.manage', icon: Building2 },
  { key: 'modules', label: 'Modules', permission: 'modules.manage', icon: Layers3 },
  { key: 'plans', label: 'Subscription plans', permission: 'plans.manage', icon: CreditCard },
  { key: 'subscriptions', label: 'Subscriptions', permission: 'subscriptions.manage', icon: Activity },
  { key: 'permissions', label: 'Platform permissions', permission: 'permissions.manage', icon: KeyRound },
  { key: 'audit', label: 'Audit logs', permission: 'audit.view', icon: ClipboardList },
  { key: 'settings', label: 'System configuration', permission: 'settings.manage', icon: Settings },
  { key: 'integrations', label: 'Integrations', permission: 'integrations.manage', icon: ToggleLeft },
  { key: 'security', label: 'Security incidents', permission: 'security.manage', icon: Shield },
];

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const buttonClass = 'inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50';
const secondaryButtonClass = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50';
const cardClass = 'rounded-xl border border-slate-200 bg-white p-5 shadow-sm';

interface PlatformPermission { key: string; description: string }
interface PlatformSetting { key: string; value: unknown; description: string | null }
interface PlatformIntegration { id: number; key: string; name: string; provider: string; status: string; settings: unknown }
interface PlatformAdminRecord extends PlatformAdminIdentity { status: string; createdAt: string; lastLogin: string | null }
interface ApiBusinessModules { key: string; name: string; enabled: boolean; globalEnabled: boolean }

const PLAN_MODULE_OPTIONS = [
  'dashboard', 'customers', 'products', 'inventory', 'sales',
  'purchases', 'finance', 'hr', 'reports', 'storefront',
].map((key) => ({ key, name: key.charAt(0).toUpperCase() + key.slice(1) }));

function formatDate(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString() : '—';
}

function errorText(error: unknown) {
  return getPlatformError(error);
}

export function PlatformAdmin() {
  const [admin, setAdmin] = useState<PlatformAdminIdentity | null>(null);
  const [section, setSection] = useState<Section>('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [businesses, setBusinesses] = useState<PlatformBusiness[]>([]);
  const [modules, setModules] = useState<PlatformModule[]>([]);
  const [plans, setPlans] = useState<PlatformPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<PlatformSubscription[]>([]);
  const [permissions, setPermissions] = useState<PlatformPermission[]>([]);
  const [admins, setAdmins] = useState<PlatformAdminRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditEntry[]>([]);
  const [settings, setSettings] = useState<PlatformSetting[]>([]);
  const [integrations, setIntegrations] = useState<PlatformIntegration[]>([]);
  const [incidents, setIncidents] = useState<PlatformIncident[]>([]);
  const [selectedBusinessModules, setSelectedBusinessModules] = useState<Record<number, ApiBusinessModules[]>>({});

  const allowedSections = useMemo(
    () => SECTIONS.filter((item) =>
      admin?.permissions.includes(item.permission) ||
      (item.key === 'overview' && (admin?.permissions.includes('usage.view') || admin?.permissions.includes('performance.view'))) ||
      (item.key === 'permissions' && admin?.permissions.includes('platform_admins.manage'))
    ),
    [admin]
  );

  const loadSection = useCallback(async () => {
    if (!admin) return;
    setError('');
    try {
      switch (section) {
        case 'overview':
          setOverview(await platformRequest<PlatformOverview>('get', '/overview'));
          break;
        case 'businesses':
          setBusinesses(await platformRequest<PlatformBusiness[]>('get', '/businesses'));
          break;
        case 'modules':
          setModules(await platformRequest<PlatformModule[]>('get', '/modules'));
          break;
        case 'plans': {
          const [allPlans, allModules] = await Promise.all([
            platformRequest<PlatformPlan[]>('get', '/plans'),
            platformRequest<PlatformModule[]>('get', '/modules'),
          ]);
          setPlans(allPlans);
          setModules(allModules);
          break;
        }
        case 'subscriptions': {
          const [allSubscriptions, allBusinesses, allPlans] = await Promise.all([
            platformRequest<PlatformSubscription[]>('get', '/subscriptions'),
            platformRequest<PlatformBusiness[]>('get', '/businesses'),
            platformRequest<PlatformPlan[]>('get', '/plans'),
          ]);
          setSubscriptions(allSubscriptions);
          setBusinesses(allBusinesses);
          setPlans(allPlans);
          break;
        }
        case 'permissions': {
          const [allPermissions, allAdmins] = await Promise.all([
            platformRequest<PlatformPermission[]>('get', '/permissions'),
            platformRequest<PlatformAdminRecord[]>('get', '/admins'),
          ]);
          setPermissions(allPermissions);
          setAdmins(allAdmins);
          break;
        }
        case 'audit':
          setAuditLogs(await platformRequest<PlatformAuditEntry[]>('get', '/audit-logs'));
          break;
        case 'settings':
          setSettings(await platformRequest<PlatformSetting[]>('get', '/settings'));
          break;
        case 'integrations':
          setIntegrations(await platformRequest<PlatformIntegration[]>('get', '/integrations'));
          break;
        case 'security':
          setIncidents(await platformRequest<PlatformIncident[]>('get', '/security/incidents'));
          break;
      }
    } catch (requestError) {
      setError(errorText(requestError));
    }
  }, [admin, section]);

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    try {
      const currentAdmin = await platformRequest<PlatformAdminIdentity>('get', '/auth/me');
      setAdmin(currentAdmin);
      const firstAllowed = SECTIONS.find((item) => currentAdmin.permissions.includes(item.permission));
      if (firstAllowed) setSection(firstAllowed.key);
    } catch (requestError) {
      setError(errorText(requestError));
      localStorage.removeItem('platformAccessToken');
      window.location.replace('/platform-admin/login');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAdmin(); }, [loadAdmin]);
  useEffect(() => { void loadSection(); }, [loadSection]);

  const refresh = async () => { await loadSection(); };
  const signOut = () => {
    localStorage.removeItem('platformAccessToken');
    window.location.assign('/platform-admin/login');
  };
  const runAction = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError('');
    try {
      await action();
      await refresh();
      return true;
    } catch (actionError) {
      setError(errorText(actionError));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="min-h-screen bg-slate-100 p-8 text-slate-600">Loading platform administration…</div>;

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-950 text-white md:flex">
        <div className="border-b border-slate-800 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-indigo-600 p-2"><Building2 className="h-5 w-5" /></div>
            <div><p className="font-bold">BMOS Platform</p><p className="text-xs text-slate-400">Administration</p></div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {allowedSections.map((item) => (
            <button key={item.key} onClick={() => setSection(item.key)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${section === item.key ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}>
              <item.icon className="h-4 w-4" />{item.label}
            </button>
          ))}
        </nav>
        <div className="border-t border-slate-800 p-4">
          <p className="truncate text-sm font-medium">{admin?.fullName}</p>
          <p className="mb-3 truncate text-xs text-slate-400">{admin?.email}</p>
          <button onClick={signOut} className="flex items-center gap-2 text-sm text-slate-300 hover:text-white"><LogOut className="h-4 w-4" />Sign out</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 md:px-8">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Platform control room</p>
            <h1 className="text-xl font-bold">{SECTIONS.find((item) => item.key === section)?.label ?? 'Administration'}</h1></div>
          <button onClick={signOut} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden" aria-label="Sign out"><LogOut className="h-5 w-5" /></button>
        </header>
        <div className="border-b border-slate-200 bg-white px-3 py-2 md:hidden">
          <select aria-label="Platform section" className={inputClass} value={section} onChange={(event) => setSection(event.target.value as Section)}>
            {allowedSections.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </div>
        <div className="space-y-5 p-4 md:p-8">
          {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {section === 'overview' && <OverviewSection overview={overview} />}
          {section === 'businesses' && <BusinessesSection businesses={businesses} busy={busy} runAction={runAction}
            selectedModules={selectedBusinessModules} setSelectedModules={setSelectedBusinessModules} onError={setError} />}
          {section === 'modules' && <ModulesSection modules={modules} busy={busy} runAction={runAction} />}
          {section === 'plans' && <PlansSection plans={plans} modules={modules} busy={busy} runAction={runAction} />}
          {section === 'subscriptions' && <SubscriptionsSection businesses={businesses} plans={plans} subscriptions={subscriptions} busy={busy} runAction={runAction} />}
          {section === 'permissions' && <PermissionsSection permissions={permissions} admins={admins} busy={busy} runAction={runAction} admin={admin} />}
          {section === 'audit' && <AuditSection logs={auditLogs} />}
          {section === 'settings' && <SettingsSection settings={settings} busy={busy} runAction={runAction} />}
          {section === 'integrations' && <IntegrationsSection integrations={integrations} busy={busy} runAction={runAction} />}
          {section === 'security' && <SecuritySection incidents={incidents} busy={busy} runAction={runAction} />}
        </div>
      </main>
    </div>
  );
}

function OverviewSection({ overview }: { overview: PlatformOverview | null }) {
  if (!overview) return <p className="text-sm text-slate-500">Loading platform metrics…</p>;
  const metricNames: Record<string, string> = {
    businesses: 'Businesses', activeBusinesses: 'Active businesses', users: 'Users',
    products: 'Products', sales: 'Sales', orders: 'Orders',
    activeSubscriptions: 'Active subscriptions', openSecurityIncidents: 'Open incidents',
  };
  return <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Object.entries(overview.metrics).map(([key, value]) => <div key={key} className={cardClass}>
        <p className="text-sm text-slate-500">{metricNames[key] ?? key}</p><p className="mt-2 text-3xl font-bold">{value.toLocaleString()}</p>
      </div>)}
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <div className={cardClass}>
        <h2 className="mb-4 font-semibold">System performance</h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <Metric label="Database response" value={`${overview.performance.databaseLatencyMs} ms`} />
          <Metric label="Process uptime" value={`${Math.floor(overview.performance.uptimeSeconds / 3600)}h ${Math.floor((overview.performance.uptimeSeconds % 3600) / 60)}m`} />
          <Metric label="Memory in use" value={`${(overview.performance.memoryUsageBytes / 1024 / 1024).toFixed(1)} MB`} />
          <Metric label="Heap in use" value={`${(overview.performance.heapUsedBytes / 1024 / 1024).toFixed(1)} / ${(overview.performance.heapTotalBytes / 1024 / 1024).toFixed(1)} MB`} />
          <Metric label="Node runtime" value={overview.performance.nodeVersion} />
          <Metric label="Environment" value={overview.performance.environment} />
        </div>
        <p className="mt-4 text-xs text-slate-400">Sampled {formatDate(overview.sampledAt)}</p>
      </div>
      <div className={cardClass}>
        <h2 className="mb-4 font-semibold">Recently registered businesses</h2>
        <div className="divide-y divide-slate-100">
          {overview.recentBusinesses.map((business) => <div key={business.id} className="flex items-center justify-between py-3 text-sm">
            <span className="font-medium">{business.name}</span><span className="text-slate-500">{formatDate(business.createdAt)}</span>
          </div>)}
          {!overview.recentBusinesses.length && <p className="text-sm text-slate-500">No businesses registered yet.</p>}
        </div>
      </div>
    </div>
  </>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><p className="text-slate-500">{label}</p><p className="mt-1 font-semibold">{value}</p></div>;
}

function BusinessesSection({ businesses, busy, runAction, selectedModules, setSelectedModules, onError }: {
  businesses: PlatformBusiness[]; busy: boolean; runAction: (action: () => Promise<unknown>) => Promise<boolean>;
  selectedModules: Record<number, ApiBusinessModules[]>; setSelectedModules: (value: Record<number, ApiBusinessModules[]>) => void;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [expandedBusiness, setExpandedBusiness] = useState<number | null>(null);
  const create = (event: FormEvent) => {
    event.preventDefault();
    void runAction(() => platformRequest('post', '/businesses', { name, email: email || undefined, phone: phone || undefined }))
      .then((success) => { if (success) { setName(''); setEmail(''); setPhone(''); } });
  };
  const loadModules = async (businessId: number) => {
    if (expandedBusiness === businessId) { setExpandedBusiness(null); return; }
    setExpandedBusiness(businessId);
    try {
      const data = await platformRequest<ApiBusinessModules[]>('get', `/businesses/${businessId}/modules`);
      setSelectedModules({ ...selectedModules, [businessId]: data });
    } catch (requestError) { onError(errorText(requestError)); }
  };
  return <>
    <form onSubmit={create} className={cardClass}>
      <h2 className="mb-4 font-semibold">Register a business</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Business name"><input className={inputClass} required minLength={2} value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Contact email"><input className={inputClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
        <Field label="Phone"><input className={inputClass} value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
      </div>
      <button disabled={busy} className={`${buttonClass} mt-4`}><Plus className="h-4 w-4" />Register business</button>
    </form>
    <div className={`${cardClass} overflow-x-auto`}>
      <h2 className="mb-4 font-semibold">Business accounts</h2>
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="text-xs uppercase text-slate-500"><tr><th className="pb-3">Business</th><th>Users</th><th>Branches</th><th>Products</th><th>Status</th><th /></tr></thead>
        <tbody className="divide-y divide-slate-100">{businesses.map((business) => <tr key={business.id}>
          <td className="py-3"><p className="font-medium">{business.name}</p><p className="text-xs text-slate-500">{business.email || 'No contact email'}</p></td>
          <td>{business._count.users}</td><td>{business._count.branches}</td><td>{business._count.products}</td>
          <td><select className="rounded border border-slate-300 px-2 py-1" value={business.status}
            onChange={(event) => void runAction(() => platformRequest('patch', `/businesses/${business.id}`, { status: event.target.value }))}>
            {['active', 'inactive', 'suspended'].map((status) => <option key={status}>{status}</option>)}
          </select></td>
          <td><button className={secondaryButtonClass} onClick={() => void loadModules(business.id)}>Modules</button></td>
        </tr>)}</tbody>
      </table>
    </div>
    {expandedBusiness !== null && <BusinessModulesPanel businessId={expandedBusiness} modules={selectedModules[expandedBusiness] ?? []} busy={busy} runAction={runAction}
      onSaved={(updated) => setSelectedModules({ ...selectedModules, [expandedBusiness]: updated })} onError={onError} />}
  </>;
}

function BusinessModulesPanel({ businessId, modules, busy, runAction, onSaved, onError }: {
  businessId: number; modules: ApiBusinessModules[]; busy: boolean; runAction: (action: () => Promise<unknown>) => Promise<boolean>;
  onSaved: (modules: ApiBusinessModules[]) => void; onError: (message: string) => void;
}) {
  const [values, setValues] = useState<Record<string, boolean>>({});
  useEffect(() => setValues(Object.fromEntries(modules.map((module) => [module.key, module.enabled]))), [modules]);
  return <div className={cardClass}>
    <h3 className="mb-3 font-semibold">Business module access</h3>
    {modules.map((module) => <label key={module.key} className="flex items-center gap-3 border-b border-slate-100 py-2 text-sm">
      <input type="checkbox" disabled={!module.globalEnabled} checked={values[module.key] ?? module.enabled} onChange={(event) => setValues({ ...values, [module.key]: event.target.checked })} />
      {module.name}{!module.globalEnabled && <span className="text-xs text-slate-400">disabled platform-wide</span>}
    </label>)}
    <button disabled={busy || !modules.length} className={`${buttonClass} mt-4`}
      onClick={() => void runAction(() => platformRequest('put', `/businesses/${businessId}/modules`, { modules: Object.entries(values).map(([key, enabled]) => ({ key, enabled })) }))
        .then(async (success) => {
          if (!success) return;
          try {
            onSaved(await platformRequest<ApiBusinessModules[]>('get', `/businesses/${businessId}/modules`));
          } catch (requestError) {
            onError(errorText(requestError));
          }
        })}>
      Save module access
    </button>
  </div>;
}

function ModulesSection({ modules, busy, runAction }: { modules: PlatformModule[]; busy: boolean; runAction: (action: () => Promise<unknown>) => Promise<boolean> }) {
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{modules.map((module) => <div key={module.key} className={cardClass}>
    <div className="flex items-start justify-between gap-4"><div><h2 className="font-semibold">{module.name}</h2><p className="mt-1 text-sm text-slate-500">{module.description}</p></div>
      <input aria-label={`Enable ${module.name}`} type="checkbox" className="mt-1 h-5 w-5 accent-indigo-600" checked={module.enabled} disabled={busy}
        onChange={(event) => void runAction(() => platformRequest('patch', `/modules/${module.key}`, { enabled: event.target.checked }))} /></div>
    <p className="mt-4 text-xs text-slate-400">{module._count.businessModules} business-specific settings</p>
  </div>)}</div>;
}

function PlansSection({ plans, modules, busy, runAction }: {
  plans: PlatformPlan[]; modules: PlatformModule[]; busy: boolean; runAction: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [interval, setInterval] = useState('monthly');
  const [selected, setSelected] = useState<string[]>([]);
  const create = (event: FormEvent) => {
    event.preventDefault();
    void runAction(() => platformRequest('post', '/plans', { code, name, price: Number(price), currency: 'USD', billingInterval: interval, modules: selected }))
      .then((success) => { if (success) { setCode(''); setName(''); setPrice(''); } });
  };
  return <>
    <form onSubmit={create} className={cardClass}>
      <h2 className="mb-4 font-semibold">Create a subscription plan</h2>
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Plan code"><input className={inputClass} required value={code} onChange={(event) => setCode(event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-'))} /></Field>
        <Field label="Plan name"><input className={inputClass} required value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Price (USD)"><input className={inputClass} type="number" min="0" step="0.01" required value={price} onChange={(event) => setPrice(event.target.value)} /></Field>
        <Field label="Billing interval"><select className={inputClass} value={interval} onChange={(event) => setInterval(event.target.value)}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></Field>
      </div>
      <div className="my-4 flex flex-wrap gap-3">{(modules.length ? modules.filter((module) => module.enabled) : PLAN_MODULE_OPTIONS).map((module) => <label key={module.key} className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={selected.includes(module.key)} onChange={(event) => setSelected(event.target.checked ? [...selected, module.key] : selected.filter((key) => key !== module.key))} />{module.name}
      </label>)}</div>
      <button disabled={busy || !selected.length} className={buttonClass}><Plus className="h-4 w-4" />Create plan</button>
    </form>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{plans.map((plan) => <div key={plan.id} className={cardClass}>
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs uppercase text-slate-500">{plan.code}</p><h3 className="font-semibold">{plan.name}</h3></div>
        <select aria-label={`Status for ${plan.name}`} className="rounded border border-slate-300 px-2 py-1 text-sm" value={String(plan.isActive)}
          onChange={(event) => void runAction(() => platformRequest('patch', `/plans/${plan.id}`, { isActive: event.target.value === 'true' }))}>
          <option value="true">Active</option><option value="false">Inactive</option>
        </select></div>
      <p className="my-3 text-2xl font-bold">{plan.currency} {Number(plan.price).toFixed(2)}<span className="text-sm font-normal text-slate-500"> / {plan.billingInterval}</span></p>
      <p className="text-sm text-slate-500">{plan._count.subscriptions} subscriptions</p>
      <p className="mt-3 text-sm text-slate-600">{plan.modules.join(', ')}</p>
      <details className="mt-4 border-t border-slate-100 pt-3">
        <summary className="cursor-pointer text-sm font-medium text-indigo-700">Edit plan details</summary>
        <form className="mt-3 space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const formData = new FormData(form);
          const updatedModules = formData.getAll('modules').map(String);
          void runAction(() => platformRequest('patch', `/plans/${plan.id}`, {
            name: String(formData.get('name')),
            description: String(formData.get('description')) || null,
            price: Number(formData.get('price')),
            currency: String(formData.get('currency')),
            billingInterval: String(formData.get('billingInterval')),
            modules: updatedModules,
          }));
        }}>
          <label className="block text-xs font-medium text-slate-600">Name<input className={inputClass} name="name" defaultValue={plan.name} required /></label>
          <label className="block text-xs font-medium text-slate-600">Description<input className={inputClass} name="description" defaultValue={plan.description ?? ''} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-medium text-slate-600">Price<input className={inputClass} name="price" type="number" min="0" step="0.01" defaultValue={Number(plan.price)} required /></label>
            <label className="block text-xs font-medium text-slate-600">Currency<input className={inputClass} name="currency" defaultValue={plan.currency} required /></label>
          </div>
          <label className="block text-xs font-medium text-slate-600">Billing interval<select className={inputClass} name="billingInterval" defaultValue={plan.billingInterval}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label>
          <div className="flex flex-wrap gap-3">{(modules.length ? modules.filter((module) => module.enabled) : PLAN_MODULE_OPTIONS).map((module) =>
            <label key={module.key} className="flex items-center gap-1 text-xs"><input type="checkbox" name="modules" value={module.key} defaultChecked={plan.modules.includes(module.key)} />{module.name}</label>
          )}</div>
          <button disabled={busy} className={buttonClass}>Save changes</button>
        </form>
      </details>
    </div>)}</div>
  </>;
}

function SubscriptionsSection({ businesses, plans, subscriptions, busy, runAction }: {
  businesses: PlatformBusiness[]; plans: PlatformPlan[]; subscriptions: PlatformSubscription[]; busy: boolean;
  runAction: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [businessId, setBusinessId] = useState('');
  const [planId, setPlanId] = useState('');
  const create = (event: FormEvent) => {
    event.preventDefault();
    void runAction(() => platformRequest('post', '/subscriptions', { businessId: Number(businessId), planId: Number(planId), status: 'active' }));
  };
  return <>
    <form onSubmit={create} className={`${cardClass} flex flex-wrap items-end gap-3`}>
      <Field label="Business"><select required className={inputClass} value={businessId} onChange={(event) => setBusinessId(event.target.value)}><option value="">Select a business</option>{businesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}</select></Field>
      <Field label="Plan"><select required className={inputClass} value={planId} onChange={(event) => setPlanId(event.target.value)}><option value="">Select a plan</option>{plans.filter((plan) => plan.isActive).map((plan) => <option key={plan.id} value={plan.id}>{plan.name} ({plan.currency} {Number(plan.price).toFixed(2)})</option>)}</select></Field>
      <button disabled={busy || !businessId || !planId} className={buttonClass}><Plus className="h-4 w-4" />Assign plan</button>
    </form>
    <div className={`${cardClass} overflow-x-auto`}><table className="w-full min-w-[760px] text-left text-sm">
      <thead className="text-xs uppercase text-slate-500"><tr><th className="pb-3">Business</th><th>Plan</th><th>Billing</th><th>Provider</th><th>Next due</th><th>Status</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{subscriptions.map((subscription) => <tr key={subscription.id}>
        <td className="py-3 font-medium">{subscription.business.name}</td><td>{subscription.plan.name}</td>
        <td>{subscription.plan.currency} {Number(subscription.plan.price).toFixed(2)} / {subscription.plan.billingInterval}</td><td>{subscription.provider || '—'}</td>
        <td>{formatDate(subscription.nextBillingAt)}</td>
        <td><select className="rounded border border-slate-300 px-2 py-1" value={subscription.status}
          onChange={(event) => void runAction(() => platformRequest('patch', `/subscriptions/${subscription.id}`, { status: event.target.value }))}>
          {['active', 'trialing', 'past_due', 'canceled', 'suspended'].map((status) => <option key={status}>{status}</option>)}
        </select></td>
      </tr>)}</tbody>
    </table>{!subscriptions.length && <p className="text-sm text-slate-500">No platform subscriptions recorded.</p>}</div>
  </>;
}

function PermissionsSection({ permissions, admins, busy, runAction, admin }: {
  permissions: PlatformPermission[]; admins: PlatformAdminRecord[]; busy: boolean;
  runAction: (action: () => Promise<unknown>) => Promise<boolean>;
  admin: PlatformAdminIdentity | null;
}) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [drafts, setDrafts] = useState<Record<number, string[]>>({});
  const create = (event: FormEvent) => {
    event.preventDefault();
    void runAction(() => platformRequest('post', '/admins', { email, fullName, password }))
      .then((success) => { if (success) { setEmail(''); setFullName(''); setPassword(''); } });
  };
  const permissionsFor = (admin: PlatformAdminRecord) => drafts[admin.id] ?? admin.permissions;
  return <>
    {admin?.permissions.includes('platform_admins.manage') && <form onSubmit={create} className={cardClass}>
      <h2 className="mb-4 font-semibold">Create a platform administrator</h2>
      <p className="mb-3 text-sm text-slate-500">New administrators start with no permissions. Assign only the access they need.</p>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Full name"><input className={inputClass} required value={fullName} onChange={(event) => setFullName(event.target.value)} /></Field>
        <Field label="Email"><input className={inputClass} type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
        <Field label="Initial password (12+ characters)"><input className={inputClass} type="password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
      </div>
      <button disabled={busy} className={`${buttonClass} mt-4`}><Plus className="h-4 w-4" />Create administrator</button>
    </form>}
    <div className="space-y-4">{admins.map((platformAdmin) => <div key={platformAdmin.id} className={cardClass}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{platformAdmin.fullName}</h3><p className="text-sm text-slate-500">{platformAdmin.email}</p></div>
        <div className="flex items-center gap-3"><p className="text-xs text-slate-500">Last sign-in: {formatDate(platformAdmin.lastLogin)}</p>
          {admin?.permissions.includes('platform_admins.manage') && <select aria-label={`Status for ${platformAdmin.email}`} className="rounded border border-slate-300 px-2 py-1 text-sm" value={platformAdmin.status}
            onChange={(event) => void runAction(() => platformRequest('patch', `/admins/${platformAdmin.id}`, { status: event.target.value }))}>
            {['active', 'inactive', 'suspended'].map((status) => <option key={status}>{status}</option>)}
          </select>}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{permissions.map((permission) => {
        const selected = permissionsFor(platformAdmin).includes(permission.key);
        return <label key={permission.key} title={permission.description} className="flex items-center gap-2 rounded border border-slate-100 p-2 text-sm">
          <input type="checkbox" checked={selected} onChange={(event) => setDrafts({
            ...drafts,
            [platformAdmin.id]: event.target.checked
              ? [...permissionsFor(platformAdmin), permission.key]
              : permissionsFor(platformAdmin).filter((key) => key !== permission.key),
          })} />
          {permission.key}
        </label>;
      })}</div>
      {(admin?.permissions.includes('permissions.manage') || admin?.permissions.includes('platform_admins.manage')) && <button disabled={busy} className={`${buttonClass} mt-4`} onClick={() => void runAction(() => platformRequest('put', `/admins/${platformAdmin.id}/permissions`, { permissions: permissionsFor(platformAdmin) }))}>
        <Check className="h-4 w-4" />Save permissions
      </button>}
    </div>)}</div>
  </>;
}

function AuditSection({ logs }: { logs: PlatformAuditEntry[] }) {
  return <div className={`${cardClass} overflow-x-auto`}>
    <p className="mb-4 text-sm text-slate-500">Read-only platform actions and business audit events.</p>
    <table className="w-full min-w-[760px] text-left text-sm">
      <thead className="text-xs uppercase text-slate-500"><tr><th className="pb-3">Time</th><th>Source</th><th>Actor</th><th>Action</th><th>Resource</th><th>Business</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{logs.map((entry) => <tr key={entry.id}>
        <td className="py-3">{formatDate(entry.createdAt)}</td><td>{entry.source}</td><td>{entry.actor}</td>
        <td className="font-medium">{entry.action}</td><td>{entry.resourceType} {entry.resourceId ?? ''}</td><td>{entry.business ?? '—'}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function SettingsSection({ settings, busy, runAction }: {
  settings: PlatformSetting[]; busy: boolean; runAction: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [value, setValue] = useState('""');
  const [parseError, setParseError] = useState('');
  const save = (event: FormEvent) => {
    event.preventDefault();
    try {
      const parsed = JSON.parse(value) as unknown;
      setParseError('');
      void runAction(() => platformRequest('put', `/settings/${encodeURIComponent(key)}`, { value: parsed, description: description || undefined }))
        .then((success) => { if (success) { setKey(''); setDescription(''); setValue('""'); } });
    } catch {
      setParseError('Enter valid JSON for the setting value.');
    }
  };
  return <>
    <form onSubmit={save} className={cardClass}>
      <h2 className="mb-4 font-semibold">Set system-wide configuration</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Key"><input className={inputClass} required pattern="[a-zA-Z0-9._-]{1,100}" value={key} onChange={(event) => setKey(event.target.value)} /></Field>
        <Field label="Description"><input className={inputClass} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
      </div>
      <Field label="Value (JSON)"><textarea className={`${inputClass} min-h-24 font-mono`} value={value} onChange={(event) => setValue(event.target.value)} /></Field>
      {parseError && <p role="alert" className="mt-2 text-sm text-red-600">{parseError}</p>}
      <button disabled={busy} className={`${buttonClass} mt-3`}>Save configuration</button>
    </form>
    <div className="space-y-3">{settings.map((setting) => <div key={setting.key} className={cardClass}>
      <p className="font-semibold">{setting.key}</p><p className="text-sm text-slate-500">{setting.description || 'No description'}</p>
      <pre className="mt-2 overflow-auto rounded bg-slate-50 p-3 text-xs">{JSON.stringify(setting.value, null, 2)}</pre>
    </div>)}</div>
  </>;
}

function IntegrationsSection({ integrations, busy, runAction }: {
  integrations: PlatformIntegration[]; busy: boolean; runAction: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [status, setStatus] = useState('inactive');
  const save = (event: FormEvent) => {
    event.preventDefault();
    void runAction(() => platformRequest('put', '/integrations', { key, name, provider, status }))
      .then((success) => { if (success) { setKey(''); setName(''); setProvider(''); } });
  };
  return <>
    <form onSubmit={save} className={cardClass}>
      <h2 className="mb-2 font-semibold">Register or update an integration</h2>
      <p className="mb-4 text-sm text-amber-700">Credentials are intentionally not stored in this catalog. Configure secrets in the deployment environment.</p>
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Key"><input className={inputClass} required pattern="[a-z0-9_-]{2,50}" value={key} onChange={(event) => setKey(event.target.value.toLowerCase())} /></Field>
        <Field label="Name"><input className={inputClass} required value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Provider"><input className={inputClass} required value={provider} onChange={(event) => setProvider(event.target.value)} /></Field>
        <Field label="Status"><select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)}><option value="inactive">Inactive</option><option value="active">Active</option><option value="error">Error</option></select></Field>
      </div>
      <button disabled={busy} className={`${buttonClass} mt-4`}><Plus className="h-4 w-4" />Save integration</button>
    </form>
    <div className="grid gap-4 md:grid-cols-2">{integrations.map((integration) => <div key={integration.id} className={cardClass}>
      <div className="flex justify-between"><h3 className="font-semibold">{integration.name}</h3><span className="text-sm capitalize text-slate-500">{integration.status}</span></div>
      <p className="text-sm text-slate-500">{integration.provider} · {integration.key}</p>
    </div>)}</div>
  </>;
}

function SecuritySection({ incidents, busy, runAction }: {
  incidents: PlatformIncident[]; busy: boolean; runAction: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [category, setCategory] = useState('security');
  const [summary, setSummary] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [details, setDetails] = useState('');
  const create = (event: FormEvent) => {
    event.preventDefault();
    void runAction(() => platformRequest('post', '/security/incidents', { category, summary, severity, details: details || undefined }))
      .then((success) => { if (success) { setSummary(''); setDetails(''); } });
  };
  return <>
    <form onSubmit={create} className={cardClass}>
      <h2 className="mb-4 font-semibold">Record a security incident</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Category"><input className={inputClass} required value={category} onChange={(event) => setCategory(event.target.value)} /></Field>
        <Field label="Severity"><select className={inputClass} value={severity} onChange={(event) => setSeverity(event.target.value)}>{['low', 'medium', 'high', 'critical'].map((item) => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Summary"><input className={inputClass} required value={summary} onChange={(event) => setSummary(event.target.value)} /></Field>
      </div>
      <Field label="Details"><textarea className={inputClass} value={details} onChange={(event) => setDetails(event.target.value)} /></Field>
      <button disabled={busy} className={`${buttonClass} mt-3`}><AlertTriangle className="h-4 w-4" />Record incident</button>
    </form>
    <div className="space-y-3">{incidents.map((incident) => <div key={incident.id} className={cardClass}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><div className="flex items-center gap-2"><span className="font-semibold">{incident.summary}</span><span className="rounded bg-amber-50 px-2 py-0.5 text-xs uppercase text-amber-700">{incident.severity}</span></div>
          <p className="mt-1 text-sm text-slate-500">{incident.category} · {formatDate(incident.createdAt)} {incident.ipAddress ? `· ${incident.ipAddress}` : ''}</p>
          {incident.details && <p className="mt-2 text-sm">{incident.details}</p>}</div>
        <select aria-label={`Status for incident ${incident.id}`} className="rounded border border-slate-300 px-2 py-1 text-sm" value={incident.status}
          onChange={(event) => void runAction(() => platformRequest('patch', `/security/incidents/${incident.id}`, { status: event.target.value }))}>
          {['open', 'investigating', 'resolved'].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
    </div>)}
    {!incidents.length && <div className={`${cardClass} text-sm text-slate-500`}>No security incidents recorded.</div>}</div>
  </>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}
