import { useCallback, useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { AlertCircle, Minus, Package, Plus, Scan, Search, ShoppingCart, X } from 'lucide-react';
import { saleService, type SaleBranch } from '../services/sale.service';
import { useAuthStore } from '../store/authStore';
import type { Product } from '../types';
import { productService } from '../services/product.service';

// ─── types ────────────────────────────────────────────────────────────────────

interface CartItem {
  product: Product;
  qty: number;
}

type PaymentMethod = 'Cash' | 'Card' | 'Mobile Money';

// ─── helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const getErr = (error: unknown) =>
  isAxiosError(error)
    ? (error.response?.data as { message?: string })?.message || 'Request failed.'
    : error instanceof Error
    ? error.message
    : 'Request failed.';

// ─── component ────────────────────────────────────────────────────────────────

export function POS() {
  const user = useAuthStore(state => state.user);

  const [products, setProducts] = useState<Product[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState<SaleBranch[]>([]);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  // Barcode scanner state
  const [barcodeBuffer, setBarcodeBuffer] = useState('');
  const [barcodeError, setBarcodeError] = useState('');
  const lastKeyTime = useRef(0);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');

  const [showReceipt, setShowReceipt] = useState(false);
  const [amountPaid, setAmountPaid] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [completedSaleData, setCompletedSaleData] = useState<{
    items: CartItem[];
    subtotal: number;
    discountAmt: number;
    total: number;
    paymentMethod: PaymentMethod;
    dateTime: string;
  } | null>(null);

  const printRef = useRef<HTMLDivElement>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await productService.getAll(1, 500);
      setProducts(result.data);
    } catch (err) {
      setLoadError(getErr(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    saleService
      .getCatalog()
      .then(catalog => setBranches(catalog.branches))
      .catch(() => { /* non-critical */ });
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  // ── derived ──────────────────────────────────────────────────────────────────

  const categories = [
    'All',
    ...Array.from(new Set(products.map(p => p.category?.name ?? 'Uncategorized'))),
  ];

  const visibleProducts = products.filter(p => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchCat =
      category === 'All' || (p.category?.name ?? 'Uncategorized') === category;
    return matchSearch && matchCat;
  });

  const subtotal = cart.reduce(
    (sum, item) => sum + Number(item.product.sellingPrice) * item.qty,
    0,
  );
  const discountAmt = (subtotal * Math.min(100, Math.max(0, discount))) / 100;
  const total = subtotal - discountAmt;
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  // ── cart helpers ──────────────────────────────────────────────────────────────

  const addToCart = (product: Product) => {
    if (product.currentStock === 0) return;
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id);
      if (existing) {
        const newQty = Math.min(existing.qty + 1, product.currentStock);
        return prev.map(item =>
          item.product.id === product.id ? { ...item, qty: newQty } : item,
        );
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const addToCartBySku = (sku: string) => {
    const product = products.find(p => p.sku?.toLowerCase() === sku.toLowerCase());
    if (!product) {
      setBarcodeError(`SKU not found: ${sku}`);
      setTimeout(() => setBarcodeError(''), 2000);
      return;
    }
    addToCart(product);
    setBarcodeBuffer('');
    setBarcodeError('');
    barcodeInputRef.current?.focus();
  };

  const handleBarcodeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const now = Date.now();
    const timeSinceLastKey = now - lastKeyTime.current;
    lastKeyTime.current = now;

    if (e.key === 'Enter') {
      e.preventDefault();
      if (!barcodeBuffer.trim()) return;

      // Calculate average time per character
      const avgTimePerChar = barcodeBuffer.length > 0 ? timeSinceLastKey / barcodeBuffer.length : 999;
      
      // If rapid input (< 100ms per char on average), treat as scanner
      if (avgTimePerChar < 100 && barcodeBuffer.length > 2) {
        addToCartBySku(barcodeBuffer.trim());
      } else {
        // Manual entry - search for SKU
        addToCartBySku(barcodeBuffer.trim());
      }
    }
  };

  const changeQty = (productId: number, delta: number) => {
    setCart(prev =>
      prev
        .map(item => {
          if (item.product.id !== productId) return item;
          const newQty = item.qty + delta;
          if (newQty <= 0) return null;
          if (newQty > item.product.currentStock) return item;
          return { ...item, qty: newQty };
        })
        .filter(Boolean) as CartItem[],
    );
  };

  const removeFromCart = (productId: number) =>
    setCart(prev => prev.filter(item => item.product.id !== productId));

  // ── checkout ──────────────────────────────────────────────────────────────────

  const openCheckout = () => {
    setAmountPaid(total.toFixed(2));
    setCheckoutError('');
    setShowReceipt(true);
  };

  const confirmCheckout = async () => {
    setCheckoutError('');
    setCheckingOut(true);
    const branchId = user?.branchId ?? branches[0]?.id;
    if (!branchId) {
      setCheckoutError('No branch found for this account. Please check your profile.');
      setCheckingOut(false);
      return;
    }
    try {
      await saleService.create({
        branchId,
        items: cart.map(item => ({
          productId: item.product.id,
          quantity: item.qty,
          unitPrice: Number(item.product.sellingPrice),
          totalPrice: Number(item.product.sellingPrice) * item.qty,
        })),
        discountPercent: discount > 0 ? discount : undefined,
        discountAmount: discountAmt > 0 ? discountAmt : undefined,
        paymentMethod,
        paidAmount: parseFloat(amountPaid) || total,
      });
      setCompletedSaleData({
        items: [...cart],
        subtotal,
        discountAmt,
        total,
        paymentMethod,
        dateTime: new Date().toLocaleString(),
      });
    } catch (err) {
      setCheckoutError(getErr(err));
    } finally {
      setCheckingOut(false);
    }
  };

  const newSale = () => {
    setCart([]);
    setDiscount(0);
    setPaymentMethod('Cash');
    setAmountPaid('');
    setShowReceipt(false);
    setCompletedSaleData(null);
    setCheckoutError('');
  };

  const handlePrint = () => window.print();

  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden bg-gray-100">
      {/* ═══════════════════════ LEFT PANEL ═══════════════════════ */}
      <div
        className="flex flex-col overflow-hidden p-4 gap-3"
        style={{ flex: '0 0 60%' }}
      >
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Point of Sale</h1>
        </div>

        {/* barcode scanner input */}
        <div className="relative">
          <Scan className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            ref={barcodeInputRef}
            type="text"
            placeholder="Barcode / SKU (press Enter)"
            value={barcodeBuffer}
            onChange={e => setBarcodeBuffer(e.target.value)}
            onKeyDown={handleBarcodeKeyDown}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm bg-white"
          />
          {barcodeError && (
            <p className="absolute left-0 -bottom-5 text-xs text-red-600">{barcodeError}</p>
          )}
        </div>

        {/* search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm bg-white"
          />
        </div>

        {/* category tabs */}
        <div className="flex gap-2 flex-wrap">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1 rounded-full text-sm font-medium transition ${
                category === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white border border-gray-300 text-gray-600 hover:border-indigo-400 hover:text-indigo-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* product grid */}
        <div className="flex-1 overflow-y-auto">
          {loadError && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 mb-3">
              <AlertCircle className="h-4 w-4" /> {loadError}
            </div>
          )}
          {loading ? (
            <p className="text-center text-gray-400 py-12">Loading products…</p>
          ) : visibleProducts.length === 0 ? (
            <p className="text-center text-gray-400 py-12">No products found.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 pb-4">
              {visibleProducts.map(product => {
                const outOfStock = product.currentStock === 0;
                return (
                  <button
                    key={product.id}
                    disabled={outOfStock}
                    onClick={() => addToCart(product)}
                    className={`relative bg-white rounded-lg shadow p-3 text-left transition border ${
                      outOfStock
                        ? 'opacity-50 cursor-not-allowed border-gray-200'
                        : 'border-gray-200 hover:shadow-md hover:border-indigo-300 hover:ring-1 hover:ring-indigo-300'
                    }`}
                  >
                    <span
                      className={`absolute top-2 right-2 text-xs font-medium px-1.5 py-0.5 rounded-full ${
                        outOfStock
                          ? 'bg-red-100 text-red-700'
                          : product.currentStock <= product.reorderLevel
                          ? 'bg-yellow-100 text-yellow-700'
                          : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {outOfStock ? 'Out' : product.currentStock}
                    </span>
                    <div className="w-8 h-8 rounded bg-indigo-50 flex items-center justify-center mb-2">
                      <Package className="w-4 h-4 text-indigo-500" />
                    </div>
                    <p className="text-sm font-semibold text-gray-900 leading-tight truncate pr-6">
                      {product.name}
                    </p>
                    <p className="text-sm font-bold text-green-600 mt-1">
                      {fmt(Number(product.sellingPrice))}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ═══════════════════════ RIGHT PANEL ══════════════════════ */}
      <div
        className="flex flex-col bg-white border-l border-gray-200 overflow-hidden"
        style={{ flex: '0 0 40%' }}
      >
        {/* cart header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-gray-600" />
            <span className="font-bold text-gray-900">Cart</span>
            {cartCount > 0 && (
              <span className="bg-indigo-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {cartCount}
              </span>
            )}
          </div>
        </div>

        {/* cart items */}
        <div className="flex-1 overflow-y-auto p-4">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <ShoppingCart className="w-10 h-10 mb-2 opacity-30" />
              <p className="text-sm">No items in cart</p>
            </div>
          ) : (
            <div className="space-y-3">
              {cart.map(item => (
                <div
                  key={item.product.id}
                  className="flex items-center gap-2 bg-gray-50 rounded-lg p-2"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {item.product.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {fmt(Number(item.product.sellingPrice))} each
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => changeQty(item.product.id, -1)}
                      className="w-6 h-6 rounded bg-gray-200 hover:bg-gray-300 flex items-center justify-center"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-7 text-center text-sm font-semibold">{item.qty}</span>
                    <button
                      onClick={() => changeQty(item.product.id, 1)}
                      disabled={item.qty >= item.product.currentStock}
                      className="w-6 h-6 rounded bg-gray-200 hover:bg-gray-300 flex items-center justify-center disabled:opacity-40"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="text-sm font-semibold text-gray-800 w-16 text-right">
                    {fmt(Number(item.product.sellingPrice) * item.qty)}
                  </span>
                  <button
                    onClick={() => removeFromCart(item.product.id)}
                    className="text-gray-400 hover:text-red-500 ml-1"
                    aria-label={`Remove ${item.product.name}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* order options + summary */}
        <div className="border-t border-gray-100 p-4 space-y-3">
          {/* discount */}
          <div className="flex items-center gap-3">
            <label className="text-sm font-medium text-gray-700 w-24 shrink-0">
              Discount %
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={discount}
              onChange={e =>
                setDiscount(Math.min(100, Math.max(0, Number(e.target.value))))
              }
              className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
            />
          </div>

          {/* payment method */}
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">Payment method</p>
            <div className="flex gap-2">
              {(['Cash', 'Card', 'Mobile Money'] as PaymentMethod[]).map(method => (
                <button
                  key={method}
                  onClick={() => setPaymentMethod(method)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition ${
                    paymentMethod === method
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          {/* summary */}
          <div className="bg-gray-50 rounded-lg p-3 space-y-1 text-sm">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>{fmt(subtotal)}</span>
            </div>
            {discountAmt > 0 && (
              <div className="flex justify-between text-red-600">
                <span>Discount ({discount}%)</span>
                <span>-{fmt(discountAmt)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-gray-900 text-base pt-1 border-t border-gray-200">
              <span>Total</span>
              <span>{fmt(total)}</span>
            </div>
          </div>

          {/* checkout button */}
          <button
            disabled={cart.length === 0}
            onClick={openCheckout}
            className="w-full py-3 rounded-lg bg-green-600 text-white font-semibold text-sm hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            Checkout
          </button>
        </div>
      </div>

      {/* ═══════════════════════ RECEIPT MODAL ════════════════════ */}
      {showReceipt && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div
            ref={printRef}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto mx-4"
          >
            <div className="p-6">
              {/* header */}
              <div className="text-center mb-4">
                <p className="font-bold text-lg tracking-widest">RECEIPT</p>
                <p className="text-sm font-semibold text-gray-700">Your Business</p>
                <p className="text-xs text-gray-500">
                  {completedSaleData?.dateTime ?? new Date().toLocaleString()}
                </p>
              </div>
              <hr className="my-3" />

              {/* items */}
              <table className="w-full text-sm mb-3">
                <thead>
                  <tr className="text-xs text-gray-500 border-b">
                    <th className="text-left pb-1">Item</th>
                    <th className="text-center pb-1">Qty</th>
                    <th className="text-right pb-1">Unit</th>
                    <th className="text-right pb-1">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(completedSaleData?.items ?? cart).map(item => (
                    <tr key={item.product.id}>
                      <td className="py-1 pr-2 font-medium text-gray-900">
                        {item.product.name}
                      </td>
                      <td className="py-1 text-center text-gray-700">{item.qty}</td>
                      <td className="py-1 text-right text-gray-700">
                        {fmt(Number(item.product.sellingPrice))}
                      </td>
                      <td className="py-1 text-right font-semibold">
                        {fmt(Number(item.product.sellingPrice) * item.qty)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <hr className="my-2" />

              {/* totals */}
              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span>{fmt(completedSaleData?.subtotal ?? subtotal)}</span>
                </div>
                {(completedSaleData?.discountAmt ?? discountAmt) > 0 && (
                  <div className="flex justify-between text-red-600">
                    <span>Discount</span>
                    <span>-{fmt(completedSaleData?.discountAmt ?? discountAmt)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-gray-900 text-base pt-1 border-t border-gray-200">
                  <span>TOTAL</span>
                  <span>{fmt(completedSaleData?.total ?? total)}</span>
                </div>
              </div>

              <hr className="my-3" />

              {/* payment */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Payment method</span>
                  <span className="font-medium">
                    {completedSaleData?.paymentMethod ?? paymentMethod}
                  </span>
                </div>
                {!completedSaleData && (
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-600 shrink-0">Amount paid</label>
                    <input
                      type="number"
                      min={total}
                      step="0.01"
                      value={amountPaid}
                      onChange={e => setAmountPaid(e.target.value)}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                )}
                {completedSaleData && (
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>Amount paid</span>
                    <span className="font-medium">
                      {fmt(parseFloat(amountPaid) || completedSaleData.total)}
                    </span>
                  </div>
                )}
                {parseFloat(amountPaid) >= (completedSaleData?.total ?? total) && (
                  <div className="flex justify-between text-sm font-semibold text-green-700">
                    <span>Change due</span>
                    <span>
                      {fmt(
                        (parseFloat(amountPaid) || 0) -
                          (completedSaleData?.total ?? total),
                      )}
                    </span>
                  </div>
                )}
              </div>

              {checkoutError && (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" /> {checkoutError}
                </div>
              )}
            </div>

            {/* modal actions */}
            <div className="flex gap-3 px-6 pb-6">
              {completedSaleData ? (
                <>
                  <button
                    onClick={handlePrint}
                    className="flex-1 py-2.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Print
                  </button>
                  <button
                    onClick={newSale}
                    className="flex-1 py-2.5 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700"
                  >
                    New Sale
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setShowReceipt(false);
                      setCheckoutError('');
                    }}
                    disabled={checkingOut}
                    className="flex-1 py-2.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => void confirmCheckout()}
                    disabled={checkingOut}
                    className="flex-1 py-2.5 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-50"
                  >
                    {checkingOut ? 'Processing…' : 'Confirm Sale'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
