import { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle, X, DollarSign, FileText, AlertTriangle } from 'lucide-react';
import { notificationService } from '../services/notification.service';
import type { Notification } from '../types';

const typeStyle: Record<string, { bg: string; icon: string; badge: string }> = {
  warning: { bg: 'bg-yellow-50 border-yellow-200', icon: 'text-yellow-600', badge: 'bg-yellow-100 text-yellow-700' },
  success: { bg: 'bg-green-50 border-green-200', icon: 'text-green-600', badge: 'bg-green-100 text-green-700' },
  info: { bg: 'bg-blue-50 border-blue-200', icon: 'text-blue-600', badge: 'bg-blue-100 text-blue-700' },
};

const typeLabel: Record<string, string> = {
  low_stock: 'warning',
  out_of_stock: 'warning',
  invoice_overdue: 'warning',
  invoice_due_soon: 'info',
  expense_pending: 'info',
  payment_received: 'success',
  order_status: 'info',
  purchase_order: 'info',
  leave_request: 'info',
  system: 'info',
  general: 'info',
};

const getNotificationMeta = (notification: Notification) => {
  const bucket = typeLabel[notification.type] ?? 'info';
  const iconMap = {
    warning: AlertTriangle,
    success: DollarSign,
    info: FileText,
  }[bucket];

  return {
    bucket,
    icon: iconMap,
    kind: notification.type.replace(/_/g, ' '),
  };
};

const formatRelativeTime = (value?: string) => {
  if (!value) return 'Recently';

  const then = new Date(value).getTime();
  const now = Date.now();
  const diffMinutes = Math.max(0, Math.round((now - then) / 60000));

  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes} min ago`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;

  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
};

export function Notifications() {
  const [list, setList] = useState<Notification[]>([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = async () => {
    setLoading(true);
    setError('');

    try {
      const result = await notificationService.getAll();
      setList(result.data);
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, []);

  const shown = useMemo(() => list.filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !n.isRead;
    if (filter === 'warning' || filter === 'success' || filter === 'info') {
      return (typeLabel[n.type] ?? 'info') === filter;
    }

    return false;
  }), [filter, list]);

  const unreadCount = list.filter((n) => !n.isRead).length;

  const markRead = async (id: number) => {
    try {
      await notificationService.markAsRead(id);
      setList((current) => current.map((item) => item.id === id ? { ...item, isRead: true } : item));
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update notification.');
    }
  };

  const markAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setList((current) => current.map((item) => ({ ...item, isRead: true })));
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to mark notifications as read.');
    }
  };

  const dismiss = async (id: number) => {
    try {
      await notificationService.delete(id);
      setList((current) => current.filter((item) => item.id !== id));
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to dismiss notification.');
    }
  };

  const counts = useMemo(() => ({
    total: list.length,
    unread: unreadCount,
    warning: list.filter((n) => (typeLabel[n.type] ?? 'info') === 'warning').length,
    success: list.filter((n) => (typeLabel[n.type] ?? 'info') === 'success').length,
  }), [list, unreadCount]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Bell className="h-6 w-6" /> Notifications
            {unreadCount > 0 && (
              <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">{unreadCount}</span>
            )}
          </h1>
          <p className="text-sm text-gray-500">{unreadCount} unread notifications</p>
        </div>
        {unreadCount > 0 && (
          <button onClick={() => void markAllRead()} className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            <CheckCircle className="h-4 w-4" /> Mark All Read
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Total', value: counts.total, color: 'text-gray-900' },
          { label: 'Unread', value: counts.unread, color: 'text-red-600' },
          { label: 'Warnings', value: counts.warning, color: 'text-yellow-600' },
          { label: 'Success', value: counts.success, color: 'text-green-600' },
        ].map((stat, index) => (
          <div key={index} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className={`mt-2 text-2xl font-bold ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        {[
          { value: 'all', label: 'All' },
          { value: 'unread', label: 'Unread' },
          { value: 'warning', label: '⚠️ Warnings' },
          { value: 'success', label: '✅ Success' },
          { value: 'info', label: 'ℹ️ Info' },
        ].map((button) => (
          <button
            key={button.value}
            onClick={() => setFilter(button.value)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${filter === button.value ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            {button.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="rounded-xl border border-gray-200 bg-white p-12 text-center text-sm text-gray-500">
            Loading notifications...
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-12 text-center">
            <Bell className="mx-auto mb-3 h-12 w-12 text-gray-300" />
            <p className="text-gray-400">No notifications</p>
          </div>
        ) : shown.map((notification) => {
          const style = typeStyle[typeLabel[notification.type] ?? 'info'];
          const meta = getNotificationMeta(notification);
          const IconComponent = meta.icon ?? FileText;

          return (
            <div
              key={notification.id}
              className={`flex items-start gap-4 rounded-xl border p-4 transition ${!notification.isRead ? style.bg : 'border-gray-200 bg-white'}`}
            >
              <div className={`rounded-lg p-2 ${!notification.isRead ? '' : 'bg-gray-100'}`}>
                <IconComponent className={`h-5 w-5 ${!notification.isRead ? style.icon : 'text-gray-400'}`} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="mb-0.5 flex items-center gap-2">
                  <p className={`text-sm font-semibold ${!notification.isRead ? 'text-gray-900' : 'text-gray-700'}`}>{notification.title}</p>
                  <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${style.badge}`}>{meta.kind}</span>
                  {!notification.isRead && <span className="h-2 w-2 flex-shrink-0 rounded-full bg-indigo-500" />}
                </div>
                <p className="text-sm text-gray-600">{notification.message}</p>
                <p className="mt-1 text-xs text-gray-400">{formatRelativeTime(notification.createdAt)}</p>
              </div>

              <div className="flex flex-shrink-0 gap-2">
                {!notification.isRead && (
                  <button onClick={() => void markRead(notification.id)} className="rounded-lg p-1.5 hover:bg-white hover:shadow-sm" title="Mark as read">
                    <CheckCircle className="h-4 w-4 text-green-500" />
                  </button>
                )}
                <button onClick={() => void dismiss(notification.id)} className="rounded-lg p-1.5 hover:bg-white hover:shadow-sm" title="Dismiss">
                  <X className="h-4 w-4 text-gray-400" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
