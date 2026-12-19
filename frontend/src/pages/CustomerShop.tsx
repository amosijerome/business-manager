import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Image, PackageCheck, Printer, RefreshCw, ShoppingBag } from 'lucide-react';
import { storefrontService, type StoreOrder, type StoreProduct } from '@/services/storefront.service';
import { productService } from '@/services/product.service';
import { useAuthStore } from '@/store/authStore';

const money = (value: number | string) => `TSh ${Number(value).toLocaleString('en-TZ', { maximumFractionDigits: 2 })}`;

export function CustomerShop() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const isCustomer = user?.roles?.some((role) => role.name === 'customer') ?? false;
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentReferences, setPaymentReferences] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    try {
      setLoading(true);
      const [catalog, customerOrders] = await Promise.all([
        storefrontService.getCatalog(),
        storefrontService.getCustomerOrders(),
      ]);
      setProducts(catalog);
      setOrders(customerOrders);
      setError('');
    } catch {
      setError('Could not load the shop. Please retry or sign in again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isCustomer) {
      navigate('/login', { replace: true });
      return;
    }
    void refresh();
  }, [isCustomer, navigate]);

  const cartItems = useMemo(
    () => Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([productId, quantity]) => {
        const product = products.find((item) => item.id === Number(productId));
        return product ? { product, quantity, total: Number(product.sellingPrice) * quantity } : null;
      })
      .filter((item): item is { product: StoreProduct; quantity: number; total: number } => item !== null),
    [products, quantities],
  );
  const cartTotal = cartItems.reduce((sum, item) => sum + item.total * (1 + Number(item.product.taxRate) / 100), 0);

  const placeOrder = async () => {
    if (!shippingAddress.trim() || cartItems.length === 0) return;
    try {
      setBusy(true);
      const order = await storefrontService.createOrder({
        items: cartItems.map(({ product, quantity }) => ({ productId: product.id, quantity })),
        shippingAddress,
      });
      setNotice(`Order ${order.orderNumber} was submitted. The seller will review it and enable payment when ready.`);
      setQuantities({});
      await refresh();
    } catch {
      setError('Unable to place the order. Check available stock and try again.');
    } finally {
      setBusy(false);
    }
  };

  const submitPayment = async (order: StoreOrder) => {
    const reference = paymentReferences[order.id]?.trim();
    if (!reference) {
      setError('Enter your MPESA transaction reference before submitting.');
      return;
    }
    try {
      setBusy(true);
      await storefrontService.submitPayment(order.id, reference);
      setNotice('Payment reference sent to the seller for verification. The order is not marked paid until confirmed.');
      setPaymentReferences((current) => ({ ...current, [order.id]: '' }));
      await refresh();
    } catch {
      setError('Unable to submit this payment reference. Please check the reference and order status.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await logout();
    navigate('/login');
  };

  if (!isCustomer) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`@media print { body * { visibility: hidden !important; } .receipt-print, .receipt-print * { visibility: visible !important; } .receipt-print { position: absolute; inset: 0; width: 100%; } }`}</style>
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white"><ShoppingBag className="h-5 w-5" /></div>
            <div>
              <p className="font-bold text-slate-900">BMOS Shop</p>
              <p className="text-xs text-slate-500">Welcome, {user?.fullName || user?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
            <button onClick={() => void signOut()} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Sign out</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {error && <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><AlertCircle className="h-5 w-5 shrink-0" />{error}</div>}
        {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}

        <section>
          <div className="mb-5 flex items-end justify-between">
            <div><p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">Store</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Available products</h1></div>
            <p className="text-sm text-slate-500">Prices and stock are live from the seller catalog.</p>
          </div>
          {loading ? <div className="rounded-xl bg-white p-8 text-center text-slate-500">Loading products...</div> : products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">No in-stock products are available right now.</div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <article key={product.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex h-48 items-center justify-center bg-slate-100">
                    {product.image ? <img src={productService.resolveImage(product.image)} alt={product.name} className="h-full w-full object-cover" /> : <Image className="h-10 w-10 text-slate-300" />}
                  </div>
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3"><h2 className="font-semibold text-slate-900">{product.name}</h2><span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700">{product.currentStock} in stock</span></div>
                    <p className="line-clamp-2 min-h-10 text-sm text-slate-500">{product.description || product.category?.name || 'Quality product'}</p>
                    <p className="text-lg font-bold text-indigo-700">{money(product.sellingPrice)} <span className="text-xs font-normal text-slate-500">/ {product.unit}</span></p>
                    {Number(product.taxRate) > 0 && <p className="text-xs text-slate-500">Tax {Number(product.taxRate)}% applied at checkout</p>}
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                      <label className="text-sm text-slate-600" htmlFor={`quantity-${product.id}`}>Quantity</label>
                      <input id={`quantity-${product.id}`} type="number" min="0" max={product.currentStock} value={quantities[product.id] ?? 0}
                        onChange={(e) => setQuantities((current) => ({ ...current, [product.id]: Math.min(product.currentStock, Math.max(0, Number(e.target.value) || 0)) }))}
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-center text-sm" />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Your order</h2>
            {cartItems.length === 0 ? <p className="mt-3 text-sm text-slate-500">Choose quantities above to build your order.</p> : (
              <div className="mt-4 space-y-3">
                {cartItems.map(({ product, quantity, total }) => <div key={product.id} className="flex justify-between gap-3 text-sm"><span>{product.name} × {quantity}</span><span>{money(total)}</span></div>)}
                <div className="border-t pt-3 text-sm text-slate-600">Estimated total including product tax <strong className="float-right text-slate-900">{money(cartTotal)}</strong></div>
                <p className="text-xs text-slate-500">The final total is confirmed by the system when the order is submitted.</p>
              </div>
            )}
            <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="shippingAddress">Delivery address</label>
            <textarea id="shippingAddress" rows={3} value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm" placeholder="Enter your delivery address" />
            <button onClick={() => void placeOrder()} disabled={busy || cartItems.length === 0 || !shippingAddress.trim()}
              className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? 'Please wait...' : 'Place order'}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-900">My orders</h2><PackageCheck className="h-5 w-5 text-indigo-600" /></div>
            {loading ? <p className="py-6 text-center text-sm text-slate-500">Loading orders...</p> : orders.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">Your orders will appear here.</p> : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const pendingPayment = order.payments.find((payment) => payment.status === 'pending');
                  const paid = order.paymentStatus === 'paid';
                  const delivered = order.orderStatus === 'completed';
                  return (
                    <article key={order.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div><p className="font-semibold text-slate-900">{order.orderNumber}</p><p className="text-xs text-slate-500">{new Date(order.orderDate).toLocaleString()}</p></div>
                        <div className="flex gap-2"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs capitalize text-slate-700">{order.orderStatus}</span><span className={`rounded-full px-2.5 py-1 text-xs ${paid ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{paid ? 'Paid' : 'Payment unpaid'}</span></div>
                      </div>
                      <div className="mt-3 space-y-1 text-sm text-slate-600">
                        {order.items.map((item) => <p key={item.id}>{item.product.name} × {item.quantity} <span className="float-right">{money(item.totalPrice)}</span></p>)}
                        <p className="border-t pt-2 font-semibold text-slate-900">Total <span className="float-right">{money(order.totalAmount)}</span></p>
                      </div>
                      {order.orderStatus === 'confirmed' && order.paymentRequestedAt && !paid && !pendingPayment && (
                        <div className="mt-4 rounded-lg bg-indigo-50 p-3">
                          <p className="text-sm font-medium text-indigo-900">Payment enabled by seller</p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-indigo-900">{order.paymentInstructions}</p>
                          <p className="mt-1 text-xs text-indigo-800">Submit the transaction reference. The seller must verify it before the order is marked paid.</p>
                          <div className="mt-2 flex gap-2">
                            <input value={paymentReferences[order.id] ?? ''} onChange={(e) => setPaymentReferences((current) => ({ ...current, [order.id]: e.target.value }))}
                              className="min-w-0 flex-1 rounded-lg border border-indigo-200 px-3 py-2 text-sm" placeholder="MPESA reference" />
                            <button onClick={() => void submitPayment(order)} disabled={busy} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-60">Submit</button>
                          </div>
                        </div>
                      )}
                      {pendingPayment && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Payment reference {pendingPayment.reference} is waiting for seller verification.</p>}
                      {delivered && (
                        <div className="receipt-print mt-4 rounded-lg border border-slate-300 p-4">
                          <div className="flex items-center justify-between">
                            <div><p className="font-bold">BMOS Payment Receipt</p><p className="text-xs">Order {order.orderNumber}</p></div>
                            <button onClick={() => window.print()} className="print:hidden inline-flex items-center gap-1 rounded border px-2 py-1 text-xs"><Printer className="h-3 w-3" />Print receipt</button>
                          </div>
                          <p className="mt-2 text-xs">Customer: {user?.fullName} · Delivered: {order.deliveredAt ? new Date(order.deliveredAt).toLocaleString() : 'Confirmed'}</p>
                          <p className="text-xs">Payment reference: {order.payments.find((payment) => payment.status === 'successful')?.reference || 'Seller confirmed'}</p>
                          <p className="mt-2 border-t pt-2 text-right text-sm font-bold">Total paid: {money(order.totalAmount)}</p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
