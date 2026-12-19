import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Edit, Trash2, X, Mail, Phone, MapPin } from 'lucide-react';
import { supplierService } from '../services/supplier.service';
import type { Supplier } from '../types';
import { formatCurrency, getBusinessCurrency } from '../utils/format';

type SupplierForm = {
  supplierCode: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  status: 'active' | 'inactive';
};

const EMPTY: SupplierForm = {
  supplierCode: '',
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  city: '',
  country: '',
  status: 'active',
};

const fmt = (amount = 0) => formatCurrency(Number(amount) || 0, getBusinessCurrency());

export function Suppliers() {
  const [list, setList] = useState<Supplier[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<SupplierForm>(EMPTY);

  const loadSuppliers = useCallback(async (query = search) => {
    setLoading(true);
    try {
      const result = await supplierService.getAll(1, 100, query.trim(), statusFilter);
      setList(result.data ?? []);
    } catch (error) {
      console.error('Error loading suppliers:', error);
      setList([]);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      void loadSuppliers();
    }, 200);

    return () => clearTimeout(timeout);
  }, [search, statusFilter, loadSuppliers]);

  const shown = list.filter((supplier) => {
    const matchesStatus = statusFilter === 'all' || supplier.status === statusFilter;
    const searchable = [supplier.name, supplier.contactPerson ?? '', supplier.email ?? '', supplier.phone ?? '', supplier.supplierCode].join(' ').toLowerCase();
    return matchesStatus && searchable.includes(search.toLowerCase());
  });

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY);
    setModal(true);
  };

  const openEdit = (supplier: Supplier) => {
    setEditing(supplier);
    setForm({
      supplierCode: supplier.supplierCode,
      name: supplier.name,
      contactPerson: supplier.contactPerson ?? '',
      email: supplier.email ?? '',
      phone: supplier.phone ?? '',
      city: supplier.city ?? '',
      country: supplier.country ?? '',
      status: supplier.status,
    });
    setModal(true);
  };

  const save = async () => {
    if (!form.name.trim()) {
      return;
    }

    try {
      const payload: Partial<Supplier> = {
        supplierCode: form.supplierCode || `SUP-${Date.now()}`,
        name: form.name,
        contactPerson: form.contactPerson || null,
        email: form.email || null,
        phone: form.phone || null,
        city: form.city || null,
        country: form.country || null,
        status: form.status,
      };

      if (editing) {
        await supplierService.update(editing.id, payload);
      } else {
        await supplierService.create(payload);
      }

      setModal(false);
      await loadSuppliers();
    } catch (error) {
      console.error('Error saving supplier:', error);
      window.alert('Unable to save supplier. Please check the form and try again.');
    }
  };

  const del = async (id: number) => {
    if (!window.confirm('Delete this supplier?')) {
      return;
    }

    try {
      await supplierService.delete(id);
      await loadSuppliers();
    } catch (error) {
      console.error('Error deleting supplier:', error);
      window.alert('Unable to delete the supplier. It may have linked purchase orders or products.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Suppliers</h1>
          <p className="text-sm text-gray-500">{list.length} suppliers</p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium">
          <Plus className="w-4 h-4" /> Add Supplier
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { label: 'Total Suppliers', value: list.length, color: 'text-gray-900' },
          { label: 'Active', value: list.filter((supplier) => supplier.status === 'active').length, color: 'text-green-600' },
          { label: 'Total Payable', value: fmt(list.reduce((sum, supplier) => sum + Number(supplier.balance || 0), 0)), color: 'text-red-600' },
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
          <input type="text" placeholder="Search suppliers..." value={search} onChange={(event) => setSearch(event.target.value)} className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | 'active' | 'inactive')} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full text-center py-12 text-gray-400">Loading suppliers...</div>
        ) : shown.length === 0 ? (
          <div className="col-span-full text-center py-12 text-gray-400">No suppliers found</div>
        ) : (
          shown.map((supplier) => (
            <div key={supplier.id} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:shadow-md transition">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{supplier.name}</h3>
                  <p className="text-xs text-indigo-500 font-mono">{supplier.supplierCode}</p>
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${supplier.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{supplier.status}</span>
              </div>
              <div className="space-y-1.5 mb-3 text-sm text-gray-600">
                {supplier.email && <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" />{supplier.email}</div>}
                {supplier.phone && <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" />{supplier.phone}</div>}
                {supplier.city && <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" />{supplier.city}</div>}
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                <div>
                  <p className="text-xs text-gray-400">Contact</p>
                  <span className="text-sm font-medium text-gray-700">{supplier.contactPerson || '—'}</span>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-400">Balance Due</p>
                  <p className="font-bold text-red-600">{fmt(Number(supplier.balance || 0))}</p>
                </div>
              </div>
              <div className="flex gap-2 mt-3 pt-3 border-t border-gray-100">
                <button onClick={() => openEdit(supplier)} className="flex-1 flex items-center justify-center gap-1 py-1.5 border border-gray-200 rounded-lg hover:bg-indigo-50 hover:text-indigo-600 text-sm"><Edit className="w-3.5 h-3.5" />Edit</button>
                <button onClick={() => void del(supplier.id)} className="flex items-center justify-center px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-red-50 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4">
            <div className="flex items-center justify-between p-6 border-b">
              <h2 className="text-lg font-bold">{editing ? 'Edit Supplier' : 'Add Supplier'}</h2>
              <button onClick={() => setModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="p-6 grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Supplier Code</label>
                <input value={form.supplierCode} onChange={(event) => setForm({ ...form, supplierCode: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="SUP-001" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as 'active' | 'inactive' })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Company Name *</label>
                <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Supplier name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Contact Person</label>
                <input value={form.contactPerson} onChange={(event) => setForm({ ...form, contactPerson: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="John Doe" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="+254 700 000 000" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="supplier@example.com" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                <input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Nairobi" />
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                <input value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" placeholder="Tanzania" />
              </div>
            </div>
            <div className="flex gap-3 p-6 border-t">
              <button onClick={() => setModal(false)} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
              <button onClick={() => void save()} className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 font-medium">Save Supplier</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
