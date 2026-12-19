import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, PackageCheck, RefreshCw, ShieldCheck, Truck, X } from 'lucide-react';
import { storefrontService, type StoreOrder } from '@/services/storefront.service';
import { productService } from '@/services/product.service';
import { useAuthStore } from '@/store/authStore';

const money = (value: number | string) => `TSh ${Number(value).toLocaleString('en-TZ', { maximumFractionDigits: 2 })}`;

export function StoreOrders() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const isSeller = user?.roles?.some((role) =>
    ['super_admin', 'business_owner', 'business_manager', 'sales_officer'].includes(role.name)
    || role.name.startsWith('business_owner_')
  ) ?? false;
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [instructions, setInstructions] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyOrder, setBusyOrder] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    try {
      setLoading(true);
      setOrders(await storefrontService.getSellerOrders());
      setError('');
    } catch {
      setError('Unable to load online customer orders. Confirm that your account has seller access.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isSeller) {
      navigate('/shop', { replace: true });
      return;
    }
    void refresh();
  }, [isSeller, navigate]);

  const act = async (orderId: number, action: () => Promise<void>, successMessage: string) => {
    try {
      setBusyOrder(orderId);
      await action();
      setNotice(successMessage);
      await refresh();
    } catch {
      setError('The order action could not be completed. Refresh and verify the current order status.');
    } finally {
      setBusyOrder(null);
    }
  };

  const signOut = async () => {
    await logout();
    navigate('/login');
  };

  if (!isSeller) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white"><Truck className="h-5 w-5" /></div>
            <div><p className="font-bold text-slate-900">Seller dashboard</p><p className="text-xs text-slate-500">Online orders and payment verification</p></div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><RefreshCw className="h-4 w-4" />Refresh</button>
            <button onClick={() => navigate('/dashboard')} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Business system</button>
            <button onClick={() => void signOut()} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Sign out</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div><p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">Sales operations</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Customer orders</h1><p className="mt-1 text-sm text-slate-500">Review customer requests, enable payment, verify references, then record delivery.</p></div>
        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}

        {loading ? <div className="rounded-xl bg-white p-10 text-center text-slate-500">Loading orders...</div> : orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <PackageCheck className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3 font-medium text-slate-700">No online orders yet</p><p className="mt-1 text-sm text-slate-500">Customer orders will appear here after customers submit them from the shop.</p>
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map((order) => {
              const pendingPayment = order.payments.find((payment) => payment.status === 'pending');
              return (
                <article key={order.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div><p className="text-lg font-bold text-slate-900">{order.orderNumber}</p><p className="mt-1 text-sm text-slate-500">{order.customer?.fullName} · {order.customer?.email} {order.customer?.phone ? `· ${order.customer.phone}` : ''}</p><p className="text-xs text-slate-400">{new Date(order.orderDate).toLocaleString()}</p></div>
                    <div className="flex gap-2"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs capitalize text-slate-700">{order.orderStatus}</span><span className={`rounded-full px-3 py-1 text-xs ${order.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{order.paymentStatus}</span></div>
                  </div>

                  <div className="grid gap-5 py-4 md:grid-cols-[1fr_0.8fr]">
                    <div className="space-y-3">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex items-center gap-3">
                          {item.product.image ? <img src={productService.resolveImage(item.product.image)} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <div className="h-12 w-12 rounded-lg bg-slate-100" />}
                          <div className="flex-1"><p className="text-sm font-medium text-slate-800">{item.product.name}</p><p className="text-xs text-slate-500">{item.quantity} × {money(item.unitPrice)}</p></div>
                          <p className="text-sm font-medium">{money(item.totalPrice)}</p>
                        </div>
                      ))}
                      <div className="border-t pt-3 text-right text-sm text-slate-500">Subtotal {money(order.subtotal)} · Tax {money(order.taxAmount)} <strong className="ml-2 text-base text-slate-900">Total {money(order.totalAmount)}</strong></div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 text-sm">
                      <p className="font-semibold text-slate-800">Delivery address</p><p className="mt-1 whitespace-pre-wrap text-slate-600">{order.shippingAddress || 'Not provided'}</p>
                      {order.paymentInstructions && <><p className="mt-3 font-semibold text-slate-800">Payment instructions sent</p><p className="mt-1 whitespace-pre-wrap text-slate-600">{order.paymentInstructions}</p></>}
                    </div>
                  </div>

                  {pendingPayment && (
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <div><p className="font-semibold text-amber-900">MPESA reference requires verification</p><p className="mt-1 text-sm text-amber-800">{pendingPayment.reference} · {money(pendingPayment.amount)}</p><p className="text-xs text-amber-700">Verify the payment in your M-PESA account before approving.</p></div>
                      <div className="flex gap-2">
                        <button disabled={busyOrder === order.id} onClick={() => void act(order.id, () => storefrontService.verifyPayment(order.id, pendingPayment.id, false), 'Payment reference rejected.')} className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-3 py-2 text-sm text-red-700 disabled:opacity-50"><X className="h-4 w-4" />Reject</button>
                        <button disabled={busyOrder === order.id} onClick={() => void act(order.id, () => storefrontService.verifyPayment(order.id, pendingPayment.id, true), 'Payment verified; order is now processing.')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"><ShieldCheck className="h-4 w-4" />Verify payment</button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <div className="text-xs text-slate-500">{order.payments.map((payment) => <p key={payment.id}>Reference {payment.reference}: <span className="capitalize">{payment.status}</span></p>)}</div>
                    <div className="flex gap-2">
                      {order.orderStatus === 'pending' && (
                        <div className="flex flex-wrap justify-end gap-2">
                          <input value={instructions[order.id] ?? ''} onChange={(e) => setInstructions((current) => ({ ...current, [order.id]: e.target.value }))}
                            className="min-w-60 rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Payment method and account details" />
                          <button disabled={busyOrder === order.id || !(instructions[order.id] ?? '').trim()} onClick={() => void act(order.id, () => storefrontService.requestPayment(order.id, instructions[order.id]), 'Order approved; payment is enabled for the customer.')} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Approve & enable payment</button>
                        </div>
                      )}
                      {order.orderStatus === 'processing' && order.paymentStatus === 'paid' && (
                        <button disabled={busyOrder === order.id} onClick={() => void act(order.id, () => storefrontService.markShipped(order.id), 'Order marked shipped.')} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"><Truck className="h-4 w-4" />Mark shipped</button>
                      )}
                      {order.orderStatus === 'shipped' && order.paymentStatus === 'paid' && (
                        <button disabled={busyOrder === order.id} onClick={() => void act(order.id, () => storefrontService.markDelivered(order.id), 'Order marked delivered. Customer can now print the receipt.')} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"><Check className="h-4 w-4" />Mark delivered</button>
                      )}
                      {['pending', 'confirmed'].includes(order.orderStatus) && (
                        <button disabled={busyOrder === order.id} onClick={() => void act(order.id, () => storefrontService.cancelOrder(order.id), 'Order cancelled and reserved stock released.')} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-700 disabled:opacity-50">Cancel order</button>
                      )}
                      {order.orderStatus === 'completed' && <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700"><PackageCheck className="h-4 w-4" />Delivered {order.deliveredAt ? new Date(order.deliveredAt).toLocaleDateString() : ''}</span>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
