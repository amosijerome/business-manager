import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Package, ShoppingCart, FileText,
  DollarSign, Receipt, Briefcase, BarChart2, Truck, Building2,
  Boxes, Settings, Bell, LogOut, Menu, X, ChevronRight, ClipboardList, CreditCard, ShoppingBag, Sparkles, Camera, CalendarCheck
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import api from '../services/api';
import type { ApiResponse } from '../types';
import { AIAssistant } from './AIAssistant';

const NAV = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, module: 'dashboard' },
  { label: 'Customers', path: '/customers', icon: Users, module: 'customers' },
  { label: 'Products', path: '/products', icon: Package, module: 'products' },
  { label: 'Sales', path: '/sales', icon: ShoppingCart, module: 'sales' },
  { label: 'Quotations', path: '/quotations', icon: ClipboardList, module: 'sales' },
  { label: 'Invoices', path: '/invoices', icon: FileText, module: 'finance' },
  { label: 'Payments', path: '/payments', icon: DollarSign, module: 'finance' },
  { label: 'Expenses', path: '/expenses', icon: Receipt, module: 'finance' },
  { label: 'HR', path: '/hr', icon: Briefcase, module: 'hr' },
  { label: 'Attendance', path: '/attendance', icon: CalendarCheck, module: 'hr' },
  { label: 'Inventory', path: '/inventory', icon: Boxes, module: 'inventory' },
  { label: 'Purchase Orders', path: '/purchases', icon: Truck, module: 'purchases' },
  { label: 'Suppliers', path: '/suppliers', icon: Building2, module: 'purchases' },
  { label: 'Online Orders', path: '/store-orders', icon: ShoppingBag, module: 'sales', permissions: ['sales.view'] },
  { label: 'Reports', path: '/reports', icon: BarChart2, module: 'reports' },
  { label: 'Business Assistant', path: '/assistant', icon: Sparkles, module: 'reports', permissions: ['reports.view'] },
  { label: 'CCTV Cameras', path: '/cameras', icon: Camera, permissions: ['cameras.view'] },
  { label: 'Subscriptions', path: '/subscriptions', icon: CreditCard },
  { label: 'Notifications', path: '/notifications', icon: Bell },
  { label: 'Settings', path: '/settings', icon: Settings },
  { label: 'Audit Trail', path: '/audit-logs', icon: ClipboardList, permissions: ['audit.view', 'roles.view'] },
];

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, user } = useAuthStore();
  const [enabledModules, setEnabledModules] = useState<string[] | null>(null);
  const [moduleError, setModuleError] = useState('');
  const [lowStockCount, setLowStockCount] = useState(0);

  useEffect(() => {
    let active = true;
    api.get<ApiResponse<{ modules: string[] | null }>>('/business/modules')
      .then(({ data }) => {
        if (active) {
          setEnabledModules(data.data.modules);
          setModuleError('');
        }
      })
      .catch(() => {
        if (active) setModuleError('Module availability could not be loaded. Disabled modules are still blocked by the server.');
      });
    return () => { active = false; };
  }, [user?.businessId]);

  useEffect(() => {
    if (!user?.businessId) return;
    let active = true;
    api.get<ApiResponse<{ count: number } | number>>('/inventory/low-stock')
      .then(({ data }) => {
        if (!active) return;
        const count = typeof data.data === 'number' ? data.data : (data.data as { count: number })?.count ?? 0;
        setLowStockCount(count);
      })
      .catch(() => { /* badge is non-critical; ignore errors */ });
    return () => { active = false; };
  }, [user?.businessId]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visibleNav = NAV.filter(item =>
    (!('module' in item) || enabledModules === null || enabledModules.includes(item.module)) &&
    (!('permissions' in item) || item.permissions.some(permission => user?.permissions?.includes(permission)))
  );
  const currentPage = NAV.find(n => n.path === location.pathname)?.label || 'Dashboard';

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar */}
      <aside className={`${collapsed ? 'w-16' : 'w-60'} bg-gray-900 text-white flex flex-col transition-all duration-200 flex-shrink-0`}>
        {/* Logo */}
        <div className={`flex items-center ${collapsed ? 'justify-center px-2' : 'px-4'} py-4 border-b border-gray-700`}>
          {!collapsed && (
            <div className="flex items-center gap-2 flex-1">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center font-bold text-sm">B</div>
              <div>
                <p className="font-bold text-sm leading-none">BMOS</p>
                <p className="text-xs text-gray-400 leading-none mt-0.5">Business Manager</p>
              </div>
            </div>
          )}
          {collapsed && <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center font-bold text-sm">B</div>}
          <button onClick={() => setCollapsed(!collapsed)} className={`p-1 rounded hover:bg-gray-700 ${collapsed ? 'mt-0' : ''}`}>
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <X className="w-4 h-4 text-gray-400" />}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3 space-y-0.5 px-2">
          {visibleNav.map(item => {
            const active = location.pathname === item.path;
            const badge = item.path === '/inventory' && lowStockCount > 0 ? lowStockCount : null;
            return (
              <Link key={item.path} to={item.path}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all ${
                  active ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                } ${collapsed ? 'justify-center' : ''}`}
                title={collapsed ? item.label : ''}>
                <item.icon className="w-4 h-4 flex-shrink-0" />
                {!collapsed && <span className="font-medium flex-1">{item.label}</span>}
                {!collapsed && badge !== null && (
                  <span className="ml-auto rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User */}
        <div className={`p-3 border-t border-gray-700`}>
          {!collapsed ? (
            <div className="flex items-center gap-2 mb-2 px-1">
              <div className="w-7 h-7 rounded-full bg-indigo-500 flex items-center justify-center text-xs font-bold flex-shrink-0">
                {user?.firstName?.[0] || 'A'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white truncate">{user?.firstName || 'Admin'} {user?.lastName || ''}</p>
                <p className="text-xs text-gray-400 truncate">{user?.email || 'admin@demo.com'}</p>
              </div>
            </div>
          ) : null}
          <button onClick={handleLogout}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-gray-400 hover:bg-gray-800 hover:text-white text-sm transition ${collapsed ? 'justify-center' : ''}`}>
            <LogOut className="w-4 h-4" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => setCollapsed(!collapsed)} className="p-1.5 rounded-lg hover:bg-gray-100 lg:hidden">
              <Menu className="w-5 h-5 text-gray-500" />
            </button>
            <div>
              <h2 className="font-semibold text-gray-900">{currentPage}</h2>
              <p className="text-xs text-gray-400">
                {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/notifications" className="relative p-2 rounded-lg hover:bg-gray-100">
              <Bell className="w-5 h-5 text-gray-500" />
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
            </Link>
            <div className="flex items-center gap-2 pl-3 border-l border-gray-200">
              <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-sm">
                {user?.firstName?.[0] || 'A'}
              </div>
              {!collapsed && (
                <div className="hidden sm:block">
                  <p className="text-sm font-medium text-gray-900">{user?.firstName || 'Admin'}</p>
                  <p className="text-xs text-gray-400">Administrator</p>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6">
          {moduleError && <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{moduleError}</p>}
          {children}
        </main>
        <AIAssistant />
      </div>
    </div>
  );
}
