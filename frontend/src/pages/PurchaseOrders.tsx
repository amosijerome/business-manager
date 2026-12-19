import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Plus, Search, Eye, X, ShoppingBag, Send, Trash2 } from 'lucide-react';
import { productService } from '../services/product.service';
import { purchaseService } from '../services/purchase.service';
import { supplierService } from '../services/supplier.service';
import { formatCurrency as formatMoney } from '../utils/format';
import type { Product, PurchaseOrder, Supplier } from '../types';

type OrderStatus = 'draft' | 'sent' | 'partial' | 'received' | 'cancelled';

type ItemForm = {
  productId: number;
  quantity: number;
  unitPrice: number;
};

type PurchaseOrderForm = {
  supplierId: number;
  expectedDate: string;
  transportCost: number;
  notes: string;
  items: ItemForm[];
};

const statusStyle: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700',
  sent: 'bg-blue-100 text-blue-700',
  partial: 'bg-amber-100 text-amber-700',
  received: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

const EMPTY_FORM: PurchaseOrderForm = {
  supplierId: 0,
  expectedDate: '',
  transportCost: 0,
  notes: '',
  items: [{ productId: 0, quantity: 1, unitPrice: 0 }],
};

const formatCurrency = (amount: number | string | null | undefined, currency = 'TZS') =>
  formatMoney(Number(amount ?? 0) || 0, currency);

type AutoPurchaseState = {
  autoOrder?: {
    productId: number;
    quantity: number;
    notes?: string;
    productName?: string;
    supplierId?: number;
  };
};

export function PurchaseOrders() {
  const location = useLocation();
  const autoOrder = (location.state as AutoPurchaseState | null)?.autoOrder;
  const [list, setList] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(false);
  const [viewing, setViewing] = useState<PurchaseOrder | null>(null);
  const [receiving, setReceiving] = useState<PurchaseOrder | null>(null);
  const [receiveQuantities, setReceiveQuantities] = useState<Record<number, number>>({});
  const [currency, setCurrency] = useState('TZS');
  const [form, setForm] = useState<PurchaseOrderForm>(EMPTY_FORM);

  const loadSuppliers = async () => {
    const result = await supplierService.getAll(1, 200, undefined, 'active');
    setSuppliers(result.data ?? []);
  };

  const loadProducts = async () => {
    const result = await productService.getAll(1, 200);
    setProducts(result.data ?? []);
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      const result = await purchaseService.getAll(1, 200);
      setList(result.data ?? []);
      if (result.currency) setCurrency(result.currency);
    } catch (error) {
      console.error('Failed to load purchase orders:', error);
      setList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSuppliers();
    void loadProducts();
    void loadOrders();
  }, []);

  useEffect(() => {
    if (!autoOrder || suppliers.length === 0 || products.length === 0) {
      return;
    }

    const selectedSupplier = suppliers.find((supplier) => supplier.id === autoOrder.supplierId) ?? suppliers[0];
    const selectedProduct = products.find((product) => product.id === autoOrder.productId);
    const price = selectedProduct?.costPrice ?? 0;

    setForm({
      supplierId: selectedSupplier?.id ?? 0,
      expectedDate: '',
      transportCost: 0,
      notes: autoOrder.notes ?? `Auto-generated replenishment for ${selectedProduct?.name ?? autoOrder.productName ?? 'product'} (${autoOrder.quantity} units)`,
      items: [{ productId: autoOrder.productId, quantity: autoOrder.quantity, unitPrice: price }],
    });
    setModal(true);
  }, [autoOrder, suppliers, products]);

  const filteredList = useMemo(() => {
    return list.filter((order) => {
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
      const matchesSearch = !search ||
        [order.poNumber, order.supplier?.name ?? '', order.notes ?? '']
          .join(' ')
          .toLowerCase()
          .includes(search.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [list, search, statusFilter]);

  const addItemRow = () => {
    setForm((current) => ({
      ...current,
      items: [...current.items, { productId: 0, quantity: 1, unitPrice: 0 }],
    }));
  };

  const updateItem = (index: number, field: keyof ItemForm, value: number) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const removeItemRow = (index: number) => {
    setForm((current) => ({
      ...current,
      items: current.items.length > 1 ? current.items.filter((_, itemIndex) => itemIndex !== index) : current.items,
    }));
  };

  const saveOrder = async () => {
    if (!form.supplierId) {
      window.alert('Select a supplier before saving the purchase order.');
      return;
    }

    const validItems = form.items.filter((item) => item.productId > 0 && item.quantity > 0 && item.unitPrice >= 0);
    if (validItems.length === 0) {
      window.alert('Add at least one valid product item to the order.');
      return;
    }

    try {
      await purchaseService.create({
        supplierId: form.supplierId,
        expectedDate: form.expectedDate || undefined,
        transportCost: Number(form.transportCost),
        notes: form.notes || undefined,
        items: validItems.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
        })),
      });

      setModal(false);
      setForm(EMPTY_FORM);
      await loadOrders();
    } catch (error) {
      console.error('Error saving purchase order:', error);
      window.alert('Unable to save the purchase order. Please verify the supplier and product prices.');
    }
  };

  const sendOrder = async (id: number) => {
    try {
      await purchaseService.send(id);
      await loadOrders();
    } catch (error) {
      console.error('Error sending purchase order:', error);
      window.alert('Unable to send this purchase order.');
    }
  };

  const cancelOrder = async (id: number) => {
    if (!window.confirm('Cancel this purchase order?')) {
      return;
    }

    try {
      await purchaseService.cancel(id, 'Cancelled from UI');
      await loadOrders();
    } catch (error) {
      console.error('Error cancelling purchase order:', error);
      window.alert('Unable to cancel this purchase order.');
    }
  };

  const openReceive = (order: PurchaseOrder) => {
    setReceiving(order);
    setReceiveQuantities(Object.fromEntries((order.items ?? []).map((item) => [
      item.id ?? 0,
      Math.max(0, Number(item.quantity) - Number(item.receivedQty ?? 0)),
    ])));
  };

  const confirmReceive = async () => {
    if (!receiving) return;
    const items = (receiving.items ?? [])
      .filter((item) => item.id && Number(receiveQuantities[item.id] ?? 0) > 0)
      .map((item) => ({ itemId: item.id as number, receivedQty: Number(receiveQuantities[item.id as number]) }));
    if (items.length === 0) {
      window.alert('Enter at least one quantity that was actually received.');
      return;
    }

    try {
      await purchaseService.receive(receiving.id, items);
      setReceiving(null);
      await loadOrders();
    } catch (error) {
      console.error('Error receiving purchase order:', error);
      window.alert('Unable to receive these quantities. Check the outstanding quantity for each item.');
    }
  };

  const totalValue = list.reduce((sum, order) => sum + Number(order.totalAmount ?? 0), 0);
  const pending = list.filter((order) => ['draft', 'sent', 'partial'].includes(order.status)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Purchase Orders</h1>
          <p className="text-sm text-gray-500">{list.length} orders</p>
        </div>
        <button
          onClick={() => setModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
        >
          <Plus className="w-4 h-4" /> New Order
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {[
          { label: 'Total Orders', value: list.length, color: 'text-gray-900' },
          { label: 'Open', value: pending, color: 'text-yellow-600' },
          { label: 'Received', value: list.filter((order) => order.status === 'received').length, color: 'text-green-600' },
          { label: 'Total Value', value: formatCurrency(totalValue, currency), color: 'text-indigo-600' },
        ].map((metric, index) => (
          <div key={index} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <p className="text-sm text-gray-500">{metric.label}</p>
            <p className={`text-2xl font-bold ${metric.color}`}>{metric.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col gap-3 md:flex-row">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search orders..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as 'all' | OrderStatus)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
        >
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="partial">Partial</option>
          <option value="received">Received</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-gray-400">Loading purchase orders...</div>
        ) : filteredList.length === 0 ? (
          <div className="py-12 text-center text-gray-400">No purchase orders found</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['PO Number', 'Supplier', 'Items', 'Total', 'Order Date', 'Expected', 'Status', 'Actions'].map((header) => (
                  <th key={header} className="text-left px-4 py-3 font-semibold text-gray-600">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredList.map((order) => {
                const itemCount = order.items?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) ?? 0;
                return (
                  <tr key={order.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-indigo-600 text-xs font-medium">{order.poNumber}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{order.supplier?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{itemCount} items</td>
                    <td className="px-4 py-3 font-bold text-gray-900">{formatCurrency(order.totalAmount, currency)}</td>
                    <td className="px-4 py-3 text-gray-500">{order.orderDate ? new Date(order.orderDate).toLocaleDateString() : '—'}</td>
                    <td className="px-4 py-3 text-gray-500">{order.expectedDate ? new Date(order.expectedDate).toLocaleDateString() : '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusStyle[order.status] || 'bg-gray-100 text-gray-700'}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => setViewing(order)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-indigo-50 hover:text-indigo-600" title="View order">
                          <Eye className="w-4 h-4" />
                        </button>
                        {order.status === 'draft' && (
                          <button onClick={() => void sendOrder(order.id)} className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                            <Send className="w-3.5 h-3.5" /> Send
                          </button>
                        )}
                        {['sent', 'partial'].includes(order.status) && (
                          <button onClick={() => openReceive(order)} className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100">
                            Receive stock
                          </button>
                        )}
                        {order.status !== 'cancelled' && order.status !== 'received' && (
                          <button onClick={() => void cancelOrder(order.id)} className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100">
                            <Trash2 className="w-3.5 h-3.5" /> Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-indigo-600" /> Create Purchase Order
              </h2>
              <button onClick={() => setModal(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Supplier *</label>
                  <select
                    value={form.supplierId}
                    onChange={(event) => setForm((current) => ({ ...current, supplierId: Number(event.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  >
                    <option value={0}>Select supplier</option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Expected Date</label>
                  <input
                    type="date"
                    value={form.expectedDate}
                    onChange={(event) => setForm((current) => ({ ...current, expectedDate: event.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Transport / delivery cost</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.transportCost}
                    onChange={(event) => setForm((current) => ({ ...current, transportCost: Number(event.target.value || 0) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                    placeholder="Urgent delivery, bulk order..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Order items</h3>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100"
                  >
                    + Add item
                  </button>
                </div>

                {form.items.map((item, index) => (
                  <div key={index} className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 p-3 md:grid-cols-[2fr_110px_120px_auto]">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Product</label>
                      <select
                        value={item.productId}
                        onChange={(event) => updateItem(index, 'productId', Number(event.target.value))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      >
                        <option value={0}>Select product</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>{product.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Qty</label>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(event) => updateItem(index, 'quantity', Number(event.target.value || 0))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Unit Price</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(event) => updateItem(index, 'unitPrice', Number(event.target.value || 0))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => removeItemRow(index)}
                        className="px-3 py-2 border border-red-200 text-red-700 rounded-lg text-xs hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 p-6 border-t">
              <button onClick={() => setModal(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                Cancel
              </button>
              <button onClick={() => void saveOrder()} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700">
                Save Order
              </button>
            </div>
          </div>
        </div>
      )}

      {viewing && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl">
            <div className="flex items-center justify-between p-6 border-b">
              <div>
                <p className="text-sm text-gray-500">Purchase Order</p>
                <h2 className="text-xl font-bold text-gray-900">{viewing.poNumber}</h2>
              </div>
              <button onClick={() => setViewing(null)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">Supplier</span>
                  <div className="font-semibold text-gray-900">{viewing.supplier?.name ?? '—'}</div>
                </div>
                <div>
                  <span className="text-gray-500">Status</span>
                  <div>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusStyle[viewing.status] || 'bg-gray-100 text-gray-700'}`}>
                      {viewing.status}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-gray-500">Order Date</span>
                  <div className="font-semibold text-gray-900">{viewing.orderDate ? new Date(viewing.orderDate).toLocaleDateString() : '—'}</div>
                </div>
                <div>
                  <span className="text-gray-500">Expected</span>
                  <div className="font-semibold text-gray-900">{viewing.expectedDate ? new Date(viewing.expectedDate).toLocaleDateString() : '—'}</div>
                </div>
              </div>

              <div className="rounded-xl bg-gray-50 p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="font-semibold text-gray-900">Items</p>
                  <p className="font-semibold text-gray-900">{formatCurrency(viewing.totalAmount, currency)}</p>
                </div>
                <div className="space-y-2 text-sm">
                  {(viewing.items ?? []).map((item, index) => (
                    <div key={index} className="flex items-center justify-between border-b border-gray-200 pb-2 last:border-0 last:pb-0">
                      <div>
                        <p className="font-medium text-gray-900">{item.product?.name ?? 'Product'}</p>
                        <p className="text-gray-500">{item.quantity} × {formatCurrency(item.unitPrice, currency)}</p>
                      </div>
                      <p className="font-medium text-gray-700">{formatCurrency((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), currency)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-gray-50 p-4">
                <p className="font-semibold text-gray-900 mb-2">Notes</p>
                <p className="text-sm text-gray-600">{viewing.notes || 'No notes provided for this purchase order.'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {receiving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b p-6">
              <div>
                <p className="text-sm text-gray-500">Record quantities physically received</p>
                <h2 className="text-lg font-bold text-gray-900">{receiving.poNumber}</h2>
              </div>
              <button onClick={() => setReceiving(null)} aria-label="Close receiving dialog"><X className="h-5 w-5 text-gray-400" /></button>
            </div>
            <div className="space-y-3 p-6">
              {(receiving.items ?? []).map((item) => {
                const remaining = Number(item.quantity) - Number(item.receivedQty ?? 0);
                return (
                  <label key={item.id} className="grid grid-cols-[1fr_100px_110px] items-center gap-3 text-sm">
                    <span className="font-medium text-gray-800">{item.product?.name ?? 'Product'}</span>
                    <span className="text-right text-gray-500">{remaining} outstanding</span>
                    <input
                      type="number"
                      min="0"
                      max={remaining}
                      value={receiveQuantities[item.id ?? 0] ?? 0}
                      onChange={(event) => setReceiveQuantities((current) => ({ ...current, [item.id ?? 0]: Number(event.target.value || 0) }))}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2"
                      aria-label={`Quantity received for ${item.product?.name ?? 'product'}`}
                    />
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-3 border-t p-6">
              <button onClick={() => setReceiving(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">Cancel</button>
              <button onClick={() => void confirmReceive()} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">Save received stock</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}