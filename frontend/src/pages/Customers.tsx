import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Edit, Trash2, Mail, Phone, MapPin, X, User, ShoppingBag, Upload } from 'lucide-react';
import { customerService } from '../services/customer.service';
import api from '../services/api';
import type { Customer } from '../types';
import type { ApiResponse } from '../types';
import { formatCurrency, getBusinessCurrency } from '../utils/format';

type CustomerForm = {
  customerCode: string;
  fullName: string;
  companyName: string;
  email: string;
  phone: string;
  city: string;
  category: string;
  status: 'active' | 'inactive';
  creditLimit: number;
  password: string;
};

type PurchaseRecord = {
  id: number;
  invoiceNumber?: string;
  saleNumber?: string;
  date: string;
  amount: number;
  status: string;
};

type CustomerHistory = {
  totalSpent: number;
  totalOrders: number;
  outstandingBalance: number;
  purchases: PurchaseRecord[];
};

const EMPTY: CustomerForm = {
  customerCode: '',
  fullName: '',
  companyName: '',
  email: '',
  phone: '',
  city: '',
  category: 'INDIVIDUAL',
  status: 'active',
  creditLimit: 0,
  password: '',
};

// CSV import types
type CustomerCSVRow = {
  customerCode?: string;
  fullName?: string;
  companyName?: string;
  email?: string;
  phone?: string;
  city?: string;
  category?: string;
  creditLimit?: string;
};

const parseCustomerCSV = (text: string): CustomerCSVRow[] => {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
  const rows: CustomerCSVRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => { row[h] = values[idx] || ''; });
    rows.push(row as CustomerCSVRow);
  }
  return rows;
};

const fmt = (value: number = 0) => formatCurrency(Number(value) || 0, getBusinessCurrency());

export function Customers() {
  const [list, setList] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerForm>(EMPTY);
  const [drawerCustomer, setDrawerCustomer] = useState<Customer | null>(null);
  const [history, setHistory] = useState<CustomerHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  // CSV import state
  const [importModal, setImportModal] = useState(false);
  const [importData, setImportData] = useState<CustomerCSVRow[]>([]);
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);

  const loadCustomers = useCallback(async (query = search) => {
    setLoading(true);
    try {
      const result = await customerService.getAll(1, 100, query.trim());
      setList(result.data ?? []);
    } catch (error) {
      console.error('Error loading customers:', error);
      setList([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  const openDrawer = async (customer: Customer) => {
    setDrawerCustomer(customer);
    setHistory(null);
    setHistoryLoading(true);
    try {
      const [invoicesRes, salesRes] = await Promise.allSettled([
        api.get<ApiResponse<{ data: Array<{ id: number; invoiceNumber: string; invoiceDate: string; totalAmount: number; status: string }> }>>(`/invoices?customerId=${customer.id}&limit=50`),
        api.get<ApiResponse<{ data: Array<{ id: number; saleNumber?: string; createdAt: string; totalAmount: number; status: string }> }>>(`/sales?customerId=${customer.id}&limit=50`),
      ]);

      const invoices: PurchaseRecord[] = invoicesRes.status === 'fulfilled'
        ? (invoicesRes.value.data.data?.data ?? []).map(inv => ({
            id: inv.id,
            invoiceNumber: inv.invoiceNumber,
            date: inv.invoiceDate,
            amount: Number(inv.totalAmount ?? 0),
            status: inv.status,
          }))
        : [];

      const sales: PurchaseRecord[] = salesRes.status === 'fulfilled'
        ? (salesRes.value.data.data?.data ?? []).map(sale => ({
            id: sale.id,
            saleNumber: sale.saleNumber,
            date: sale.createdAt,
            amount: Number(sale.totalAmount ?? 0),
            status: sale.status ?? 'completed',
          }))
        : [];

      const purchases = [...invoices, ...sales].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      );

      const totalSpent = purchases.reduce((sum, p) => sum + p.amount, 0);
      const outstandingBalance = Number(customer.balance ?? 0);

      setHistory({
        totalSpent,
        totalOrders: purchases.length,
        outstandingBalance,
        purchases,
      });
    } catch (error) {
      console.error('Error loading purchase history:', error);
      setHistory({ totalSpent: 0, totalOrders: 0, outstandingBalance: Number(customer.balance ?? 0), purchases: [] });
    } finally {
      setHistoryLoading(false);
    }
  };

  const closeDrawer = () => {
    setDrawerCustomer(null);
    setHistory(null);
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      void loadCustomers();
    }, 200);

    return () => clearTimeout(timeout);
  }, [search, loadCustomers]);

  const shown = list.filter((customer) => {
    const matchesStatus = filter === 'all' || customer.status === filter;
    const searchable = [
      customer.fullName,
      customer.companyName ?? '',
      customer.email ?? '',
      customer.phone ?? '',
      customer.customerCode,
    ]
      .join(' ')
      .toLowerCase();

    return matchesStatus && searchable.includes(search.toLowerCase());
  });

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY);
    setModal(true);
  };

  const openEdit = (customer: Customer) => {
    setEditing(customer);
    setForm({
      customerCode: customer.customerCode,
      fullName: customer.fullName,
      companyName: customer.companyName ?? '',
      email: customer.email ?? '',
      phone: customer.phone ?? '',
      city: customer.city ?? '',
      category: customer.category ?? 'INDIVIDUAL',
      status: customer.status,
      creditLimit: Number(customer.creditLimit ?? 0),
      password: '',
    });
    setModal(true);
  };

  const save = async () => {
    if (!form.fullName.trim()) {
      return;
    }

    try {
      const payload: Partial<Customer> & { password?: string } = {
        ...form,
        customerCode: form.customerCode || `CUST-${Date.now()}`,
        companyName: form.companyName || null,
        email: form.email || null,
        phone: form.phone || null,
        city: form.city || null,
        category: form.category || 'INDIVIDUAL',
        creditLimit: Number(form.creditLimit) || 0,
        status: form.status,
        password: form.password || undefined,
      };

      if (editing) {
        await customerService.update(editing.id, payload);
      } else {
        const created = await customerService.create(payload);
        if ((created as Customer & { portalPassword?: string })?.portalPassword) {
          window.alert(`Customer portal account created. Temporary password: ${String((created as Customer & { portalPassword?: string }).portalPassword)}`);
        }
      }

      setModal(false);
      await loadCustomers();
    } catch (error) {
      console.error('Error saving customer:', error);
      window.alert('Unable to save customer. Please check the form and try again.');
    }
  };

  const del = async (id: number) => {
    if (!window.confirm('Delete this customer?')) {
      return;
    }

    try {
      await customerService.delete(id);
      await loadCustomers();
    } catch (error) {
      console.error('Error deleting customer:', error);
      window.alert('Unable to delete the customer. It may have sales or invoice history.');
    }
  };

  const downloadCustomerTemplate = () => {
    const csv = 'customerCode,fullName,companyName,email,phone,city,category,creditLimit\nCUST-001,John Doe,Acme Corp,john@example.com,+1234567890,Nairobi,BUSINESS,50000\n';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'customers-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const parsed = parseCustomerCSV(text);
      if (parsed.length === 0) {
        setImportError('No valid data found. Make sure the file has headers and data rows.');
        setImportData([]);
      } else {
        setImportData(parsed);
      }
    };
    reader.readAsText(file);
  };

  const runImport = async () => {
    if (importData.length === 0) return;
    setImporting(true);
    setImportError('');
    try {
      const customers = importData.map(row => ({
        customerCode: row.customerCode || `CUST-${Date.now()}-${Math.random()}`,
        fullName: row.fullName || '',
        companyName: row.companyName || undefined,
        email: row.email || undefined,
        phone: row.phone || undefined,
        city: row.city || undefined,
        category: row.category || 'INDIVIDUAL',
        creditLimit: row.creditLimit ? Number(row.creditLimit) : 0,
      }));
      const resp = await api.post('/customers/import', { customers });
      const count = resp.data?.data?.count ?? resp.data?.count ?? customers.length;
      setImportError(`Successfully imported ${count} customers.`);
      await loadCustomers();
      setTimeout(() => { setImportModal(false); setImportData([]); setImportError(''); }, 2000);
    } catch (importErr) {
      setImportError(importErr instanceof Error ? importErr.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
          <p className="text-sm text-gray-500">{list.length} total customers</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setImportModal(true)} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium">
            <Upload className="w-4 h-4" /> Import
          </button>
          <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium">
            <Plus className="w-4 h-4" /> Add Customer
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { label: 'Total Customers', value: list.length, color: 'text-gray-900' },
          { label: 'Active', value: list.filter((customer) => customer.status === 'active').length, color: 'text-green-600' },
          { label: 'Total Balance', value: fmt(list.reduce((sum, customer) => sum + Number(customer.balance || 0), 0)), color: 'text-indigo-600' },
        ].map((metric, index) => (
          <div key={index} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <p className="text-sm text-gray-500">{metric.label}</p>
            <p className={`text-2xl font-bold ${metric.color}`}>{metric.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search customers..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select value={filter} onChange={(event) => setFilter(event.target.value as 'all' | 'active' | 'inactive')} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              {['Customer', 'Contact', 'Location', 'Credit Limit', 'Balance', 'Status', 'Actions'].map((header) => (
                <th key={header} className="text-left px-5 py-3 font-semibold text-gray-600">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="text-center py-12 text-gray-400">
                  Loading customers...
                </td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-12 text-gray-400">
                  No customers found
                </td>
              </tr>
            ) : (
              shown.map((customer) => (
                <tr key={customer.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => void openDrawer(customer)}>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold">
                        {customer.fullName?.[0] || 'C'}
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{customer.fullName}</p>
                        {customer.companyName && <p className="text-xs text-gray-400">{customer.companyName}</p>}
                        <p className="text-xs text-indigo-500">{customer.customerCode}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 space-y-1">
                    {customer.email && (
                      <div className="flex items-center gap-1 text-gray-600"><Mail className="w-3 h-3" />{customer.email}</div>
                    )}
                    {customer.phone && (
                      <div className="flex items-center gap-1 text-gray-600"><Phone className="w-3 h-3" />{customer.phone}</div>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    {customer.city ? (
                      <div className="flex items-center gap-1 text-gray-600"><MapPin className="w-3 h-3" />{customer.city}</div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-5 py-3 font-medium">{fmt(Number(customer.creditLimit ?? 0))}</td>
                  <td className="px-5 py-3 font-medium">{fmt(Number(customer.balance ?? 0))}</td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${customer.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                      {customer.status}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => openEdit(customer)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-indigo-50 hover:text-indigo-600"><Edit className="w-4 h-4" /></button>
                      <button onClick={() => void del(customer.id)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-red-50 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4">
            <div className="flex items-center justify-between p-6 border-b">
              <h2 className="text-lg font-bold flex items-center gap-2"><User className="w-5 h-5 text-indigo-600" />{editing ? 'Edit Customer' : 'Add Customer'}</h2>
              <button onClick={() => setModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Customer Code</label>
                  <input value={form.customerCode} onChange={(event) => setForm({ ...form, customerCode: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="CUST-001" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as 'active' | 'inactive' })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
                  <input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Full name" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Company</label>
                  <input value={form.companyName} onChange={(event) => setForm({ ...form, companyName: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Optional" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                  <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                    <option value="INDIVIDUAL">Individual</option>
                    <option value="BUSINESS">Business</option>
                    <option value="GOVERNMENT">Government</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="email@example.com" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                  <input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="+254 700 000 000" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                  <input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Nairobi" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Portal Password</label>
                  <input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Optional; leave blank to auto-generate" />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Credit Limit</label>
                  <input type="number" value={form.creditLimit} onChange={(event) => setForm({ ...form, creditLimit: Number(event.target.value) })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              </div>
            </div>
            <div className="flex gap-3 p-6 border-t">
              <button onClick={() => setModal(false)} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
              <button onClick={() => void save()} className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 font-medium">Save Customer</button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase History Drawer */}
      {drawerCustomer && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/40 z-40 transition-opacity"
            onClick={closeDrawer}
          />
          {/* Drawer panel */}
          <div
            className="fixed top-0 right-0 h-full w-full max-w-[420px] bg-white shadow-2xl z-50 flex flex-col"
            style={{ transform: 'translateX(0)', transition: 'transform 0.3s ease' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-sm">
                  {drawerCustomer.fullName?.[0] || 'C'}
                </div>
                <div>
                  <p className="font-semibold text-gray-900">{drawerCustomer.fullName}</p>
                  {drawerCustomer.companyName && <p className="text-xs text-gray-500">{drawerCustomer.companyName}</p>}
                </div>
              </div>
              <button onClick={closeDrawer} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Contact */}
            <div className="border-b border-gray-100 px-5 py-3 space-y-1 text-sm text-gray-600">
              {drawerCustomer.email && (
                <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" />{drawerCustomer.email}</div>
              )}
              {drawerCustomer.phone && (
                <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" />{drawerCustomer.phone}</div>
              )}
              {drawerCustomer.city && (
                <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" />{drawerCustomer.city}</div>
              )}
            </div>

            {/* Summary cards */}
            {history && (
              <div className="grid grid-cols-2 gap-3 px-5 py-4 border-b border-gray-100">
                <div className="rounded-lg bg-indigo-50 p-3">
                  <p className="text-xs text-indigo-600 font-medium">Total Spent</p>
                  <p className="text-lg font-bold text-indigo-700">{fmt(history.totalSpent)}</p>
                </div>
                <div className="rounded-lg bg-green-50 p-3">
                  <p className="text-xs text-green-600 font-medium">Total Orders</p>
                  <p className="text-lg font-bold text-green-700">{history.totalOrders}</p>
                </div>
                <div className="rounded-lg bg-amber-50 p-3">
                  <p className="text-xs text-amber-600 font-medium">Outstanding</p>
                  <p className="text-lg font-bold text-amber-700">{fmt(history.outstandingBalance)}</p>
                </div>
                <div className={`rounded-lg p-3 ${history.outstandingBalance > 0 ? 'bg-red-50' : 'bg-emerald-50'}`}>
                  <p className={`text-xs font-medium ${history.outstandingBalance > 0 ? 'text-red-600' : 'text-emerald-600'}`}>Credit Status</p>
                  <p className={`text-lg font-bold ${history.outstandingBalance > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {history.outstandingBalance > 0 ? 'At Risk' : 'Good'}
                  </p>
                </div>
              </div>
            )}

            {/* Purchase history table */}
            <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-100">
              <ShoppingBag className="w-4 h-4 text-gray-500" />
              <h3 className="font-semibold text-gray-900 text-sm">Purchase History</h3>
            </div>

            <div className="flex-1 overflow-y-auto">
              {historyLoading ? (
                <p className="px-5 py-6 text-sm text-gray-500">Loading history...</p>
              ) : !history || history.purchases.length === 0 ? (
                <p className="px-5 py-6 text-sm text-gray-500">No purchase records found.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="px-5 py-2 text-left text-xs font-semibold text-gray-500">Date</th>
                      <th className="px-5 py-2 text-left text-xs font-semibold text-gray-500">Reference</th>
                      <th className="px-5 py-2 text-right text-xs font-semibold text-gray-500">Amount</th>
                      <th className="px-5 py-2 text-left text-xs font-semibold text-gray-500">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {history.purchases.map((purchase) => (
                      <tr key={`${purchase.invoiceNumber ?? purchase.saleNumber ?? ''}${purchase.id}`} className="hover:bg-gray-50">
                        <td className="px-5 py-2.5 text-xs text-gray-500 whitespace-nowrap">
                          {new Date(purchase.date).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-2.5 font-mono text-xs text-indigo-600">
                          {purchase.invoiceNumber ?? purchase.saleNumber ?? `#${purchase.id}`}
                        </td>
                        <td className="px-5 py-2.5 text-right font-semibold text-gray-900">{fmt(purchase.amount)}</td>
                        <td className="px-5 py-2.5">
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{purchase.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
      {/* Customer Import Modal */}
      {importModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b">
              <h2 className="text-lg font-bold flex items-center gap-2"><Upload className="w-5 h-5 text-indigo-600" />Import Customers</h2>
              <button onClick={() => { setImportModal(false); setImportData([]); setImportError(''); }}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <span className="text-sm text-gray-600">Need a template? Download the CSV format.</span>
                <button onClick={downloadCustomerTemplate} className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                  <Upload className="w-3.5 h-3.5" />Download Template
                </button>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Select CSV File</label>
                <input type="file" accept=".csv" onChange={handleImportFile} className="block w-full text-sm text-gray-700 border border-gray-300 rounded-lg p-2" />
              </div>
              {importData.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Preview (first 5 rows of {importData.length})</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border border-gray-200 rounded-lg">
                      <thead className="bg-gray-50">
                        <tr>{Object.keys(importData[0]).map(h => <th key={h} className="px-2 py-1.5 text-left font-semibold text-gray-600 border-b">{h}</th>)}</tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {importData.slice(0, 5).map((row, i) => (
                          <tr key={i}>{Object.values(row).map((v, j) => <td key={j} className="px-2 py-1.5 text-gray-700">{v as string}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {importError && (
                <p className={`text-sm ${importError.startsWith('Successfully') ? 'text-green-600' : 'text-red-600'}`}>{importError}</p>
              )}
            </div>
            <div className="flex gap-3 p-6 border-t">
              <button onClick={() => { setImportModal(false); setImportData([]); setImportError(''); }} disabled={importing} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm disabled:opacity-50">Cancel</button>
              <button onClick={() => void runImport()} disabled={importing || importData.length === 0} className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50">
                {importing ? 'Importing...' : `Import ${importData.length} Customers`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
