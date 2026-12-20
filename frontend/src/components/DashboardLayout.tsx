import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Boxes,
  Bot,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  DollarSign,
  FileText,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
  WalletCards,
  Camera,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import api, { getCached } from '../services/api';
import type { ApiResponse } from '../types';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, module: 'dashboard' },
      { label: 'Business overview', path: '/business-overview', icon: DollarSign, module: 'dashboard', permissions: ['reports.view'] },
      { label: 'Sample analysis', path: '/sample-analysis', icon: FlaskConical },
    ],
  },
  {
    label: 'Products & Inventory',
    items: [
      { label: 'Products', path: '/products', icon: Package, module: 'products', permissions: ['products.view'] },
      { label: 'Inventory', path: '/inventory', icon: Boxes, module: 'inventory', permissions: ['inventory.view'] },
      { label: 'Product intelligence', path: '/product-intelligence', icon: BarChart3, module: 'products', permissions: ['products.view'] },
      { label: 'Inventory intelligence', path: '/inventory-intelligence', icon: Bell, module: 'inventory', permissions: ['inventory.view'] },
    ],
  },
  {
    label: 'Sales & Customers',
    items: [
      { label: 'Sales', path: '/sales', icon: ShoppingCart, module: 'sales', permissions: ['sales.view'] },
      { label: 'Point of Sale', path: '/pos', icon: CreditCard, module: 'sales', permissions: ['sales.create'] },
      { label: 'Quotations', path: '/quotations', icon: ClipboardList, module: 'sales', permissions: ['sales.view'] },
      { label: 'Customers', path: '/customers', icon: Users, module: 'customers', permissions: ['customers.view'] },
      { label: 'Online Orders', path: '/store-orders', icon: ShoppingBag, module: 'sales', permissions: ['sales.view'] },
    ],
  },
  {
    label: 'Purchasing',
    items: [
      { label: 'Purchase Requisitions', path: '/purchase-requisitions', icon: ClipboardList, module: 'purchases', permissions: ['purchase.read', 'purchase.create'] },
      { label: 'Purchase Orders', path: '/purchases', icon: Receipt, module: 'purchases', permissions: ['purchase.read'] },
      { label: 'Suppliers', path: '/suppliers', icon: Truck, module: 'suppliers', permissions: ['purchase.read'] },
    ],
  },
  {
    label: 'Finance & Reporting',
    items: [
      { label: 'Invoices', path: '/invoices', icon: FileText, permissions: ['invoices.view', 'financial.view'] },
      { label: 'Payments', path: '/payments', icon: CreditCard, permissions: ['payments.view', 'financial.view'] },
      { label: 'Expenses', path: '/expenses', icon: WalletCards, module: 'expenses', permissions: ['expenses.view'] },
      { label: 'Reports', path: '/reports', icon: BarChart3, module: 'reports', permissions: ['reports.view'] },
    ],
  },
  {
    label: 'People',
    items: [
      { label: 'Human Resources', path: '/hr', icon: Briefcase, permissions: ['hr.view', 'employees.view'] },
      { label: 'Attendance', path: '/attendance', icon: CalendarCheck, permissions: ['attendance.view', 'hr.view'] },
    ],
  },
  {
    label: 'Intelligence & Administration',
    items: [
      { label: 'AI Business Advisor', path: '/assistant', icon: Bot, permissions: ['reports.view'] },
      { label: 'AI risk prediction', path: '/ai-prediction', icon: ShieldAlert, permissions: ['reports.view'] },
      { label: 'Cameras', path: '/cameras', icon: Camera, permissions: ['cameras.view'] },
      { label: 'Notifications', path: '/notifications', icon: Bell, module: 'notifications', permissions: ['notifications.view', 'reports.view'] },
      { label: 'Audit Trail', path: '/audit-logs', icon: Shield, permissions: ['audit.view'] },
      { label: 'Subscriptions', path: '/subscriptions', icon: CreditCard },
      { label: 'Settings', path: '/settings', icon: Settings, permissions: ['settings.view'] },
      { label: 'Help center', path: '/help', icon: BookOpen },
    ],
  },
];

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [enabledModules, setEnabledModules] = useState<string[] | null>(null);
  const [moduleError, setModuleError] = useState('');
  const [lowStockCount, setLowStockCount] = useState(0);
  const [search, setSearch] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, user } = useAuthStore();

  useEffect(() => {
    let active = true;
    getCached('/business/modules', () => api.get<ApiResponse<{ modules: string[] | null }>>('/business/modules'), 30000)
      .then(({ data }) => {
        if (active) {
          setEnabledModules(data.data.modules);
          setModuleError('');
        }
      })
      .catch(() => {
        if (active) {
          setEnabledModules(null);
          setModuleError('Module availability could not be loaded. Retrying...');
          window.setTimeout(() => {
            if (!active) return;
            getCached('/business/modules:retry', () => api.get<ApiResponse<{ modules: string[] | null }>>('/business/modules'), 30000)
              .then(({ data }) => {
                if (!active) return;
                setEnabledModules(data.data.modules);
                setModuleError('');
              })
              .catch(() => {
                if (active) setModuleError('Module availability could not be loaded. Some navigation items may be unavailable.');
              });
          }, 1500);
        }
      });
    return () => { active = false; };
  }, [user?.businessId]);

  useEffect(() => {
    if (!user?.businessId) return;
    let active = true;
    getCached('/inventory/low-stock', () => api.get<ApiResponse<{ count: number } | number>>('/inventory/low-stock'), 30000)
      .then(({ data }) => {
        if (!active) return;
        setLowStockCount(typeof data.data === 'number' ? data.data : (data.data as { count: number })?.count ?? 0);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [user?.businessId]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const canSeeItem = (item: (typeof NAV_GROUPS)[number]['items'][number]) =>
    (!('module' in item) || enabledModules === null || enabledModules.includes(item.module)) &&
    (!('permissions' in item) || item.permissions.some(permission => user?.permissions?.includes(permission)));
  const visibleGroups = NAV_GROUPS
    .map(group => ({ ...group, items: group.items.filter(canSeeItem) }))
    .filter(group => group.items.length > 0);
  const visibleNav = visibleGroups.flatMap(group => group.items);
  const searchMatches = search.trim()
    ? visibleNav.filter(item => item.label.toLowerCase().includes(search.trim().toLowerCase()))
    : [];
  const currentGroup = visibleGroups.find(group => group.items.some(item => item.path === location.pathname));
  const currentPage = currentGroup?.items.find(item => item.path === location.pathname)?.label || 'Dashboard';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebar = (
    <aside className={`flex h-full flex-col border-r border-slate-200/80 bg-white transition-[width] duration-200 ${collapsed ? 'w-[76px]' : 'w-[248px]'}`}>
      <div className={`flex h-[72px] items-center border-b border-slate-100 ${collapsed ? 'justify-center px-3' : 'px-5'}`}>
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-[0_8px_20px_rgba(37,99,235,.20)]">
            <BarChart3 className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-950">SMART RISK</p>
              <p className="truncate text-[11px] text-slate-400">Retail intelligence</p>
            </div>
          )}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {visibleGroups.map(group => (
          <section key={group.label} className="mb-5 last:mb-0">
            <h2 className={`mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 ${collapsed ? 'sr-only' : ''}`}>
              {group.label}
            </h2>
            <div className="space-y-1">
              {group.items.map(item => {
                const active = location.pathname === item.path;
                const badge = item.path === '/inventory' && lowStockCount > 0 ? lowStockCount : null;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`group flex h-11 items-center gap-3 rounded-xl px-3 text-sm transition ${
                      active
                        ? 'bg-blue-50 font-semibold text-blue-700'
                        : 'font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                    } ${collapsed ? 'justify-center' : ''}`}
                  >
                    <item.icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-700'}`} />
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                    {!collapsed && badge !== null && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{badge}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <div className="border-t border-slate-100 p-3">
        {!collapsed && (
          <div className="mb-2 flex items-center gap-3 rounded-xl px-2 py-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
              {(user?.fullName || 'Shop user')[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{user?.fullName || 'Shop user'}</p>
              <p className="truncate text-[11px] text-slate-400">{user?.email || ''}</p>
            </div>
          </div>
        )}
        <button
          onClick={handleLogout}
          title={collapsed ? 'Logout' : undefined}
          className={`flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 ${collapsed ? 'justify-center' : ''}`}
        >
          <LogOut className="h-[18px] w-[18px]" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#f4f7fb]">
      <div className="hidden md:block">{sidebar}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button aria-label="Close navigation" className="absolute inset-0 bg-slate-950/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[248px] shadow-2xl">{sidebar}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-slate-200/80 bg-white px-4 md:px-6">
          <div className="flex items-center gap-3">
            <button
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCollapsed(!collapsed)}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 md:flex"
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <button aria-label="Open navigation" onClick={() => setMobileOpen(true)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 md:hidden">
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                {currentGroup?.label || 'Retail workspace'}
              </p>
              <h1 className="mt-0.5 text-lg font-bold text-slate-950">{currentPage}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative hidden lg:block">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setSearch('');
                    if (event.key === 'Enter' && searchMatches[0]) {
                      navigate(searchMatches[0].path);
                      setSearch('');
                    }
                  }}
                  aria-label="Find a workspace module"
                  aria-autocomplete="list"
                  aria-expanded={search.trim().length > 0}
                  placeholder="Find a module"
                  className="w-44 bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
              </label>
              {search.trim() && (
                <div role="listbox" className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                  {searchMatches.length ? searchMatches.map(item => (
                    <Link
                      key={item.path}
                      to={item.path}
                      role="option"
                      aria-selected={false}
                      onClick={() => setSearch('')}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <item.icon className="h-4 w-4 text-slate-400" />
                      {item.label}
                    </Link>
                  )) : (
                    <p className="px-3 py-2 text-sm text-slate-500">No matching modules.</p>
                  )}
                </div>
              )}
            </div>
            <Link to="/notifications" aria-label="Notifications" className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50">
              <Bell className="h-4 w-4" />
            </Link>
            <div className="ml-1 hidden h-9 items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                {(user?.fullName || 'Shop user')[0]}
              </div>
              <div className="hidden leading-tight xl:block">
                <p className="max-w-32 truncate text-xs font-semibold text-slate-800">{user?.fullName || 'Shop user'}</p>
                <p className="text-[10px] text-slate-400">Retail team</p>
              </div>
            </div>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-6 2xl:px-8">
            {moduleError && (
              <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{moduleError}</p>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
