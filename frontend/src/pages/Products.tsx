import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { AlertCircle, BarChart3, Edit, ImagePlus, Package, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { isAxiosError } from 'axios';
import { productService, type ProductInput } from '../services/product.service';
import api from '../services/api';
import type { Product } from '../types';
import { useAuthStore } from '../store/authStore';
import { productPerformanceService, type ProductPerformancePeriod, type ProductPerformanceResult } from '../services/productPerformance.service';
import { MAX_PRODUCT_IMAGE_SIZE, prepareProductImage } from '../utils/productImage';

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PAGE_SIZE = 100;

interface ProductForm {
  name: string;
  sku: string;
  categoryId: string;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  status: Product['status'];
}

interface StockForm {
  quantity: number;
  type: 'ADD' | 'SUBTRACT';
  reason: string;
}

const EMPTY_FORM: ProductForm = {
  name: '',
  sku: '',
  categoryId: '',
  buyPrice: 0,
  sellPrice: 0,
  stock: 0,
  minStock: 10,
  status: 'active',
};

// CSV import types
type CSVRow = {
  name: string;
  sku?: string;
  categoryId?: string;
  buyPrice?: string;
  sellPrice?: string;
  stock?: string;
  minStock?: string;
};

const parseCSV = (text: string): CSVRow[] => {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l);
  if (lines.length < 2) return [];
  
  const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
  const rows: CSVRow[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] || '';
    });
    rows.push(row as CSVRow);
  }
  return rows;
};

const getErrorMessage = (error: unknown) =>
  isAxiosError(error)
    ? error.response?.data?.message || 'The request could not be completed.'
    : error instanceof Error ? error.message : 'The request could not be completed.';

export function Products() {
  const user = useAuthStore(state => state.user);
  const [list, setList] = useState<Product[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [stockForm, setStockForm] = useState<StockForm>({ quantity: 0, type: 'ADD', reason: '' });
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | undefined>();
  const [removeImage, setRemoveImage] = useState(false);
  const [imageError, setImageError] = useState('');
  const [imageInfo, setImageInfo] = useState('');
  const [imageProcessing, setImageProcessing] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  // CSV import state
  const [importModal, setImportModal] = useState(false);
  const [, setImportFile] = useState<File | null>(null);
  const [importData, setImportData] = useState<CSVRow[]>([]);
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [performancePeriod, setPerformancePeriod] = useState<ProductPerformancePeriod>('monthly');
  const [performance, setPerformance] = useState<ProductPerformanceResult | null>(null);
  const [performanceLoading, setPerformanceLoading] = useState(false);
  const [classifications, setClassifications] = useState<Awaited<ReturnType<typeof productPerformanceService.getClassifications>> | null>(null);
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof productPerformanceService.getProfile>> | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await productService.getAll(page, PAGE_SIZE, search.trim() || undefined);
      setList(result.data);
      setTotal(result.pagination.total);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    let active = true;
    setPerformanceLoading(true);
    Promise.all([
      productPerformanceService.getAll(performancePeriod),
      productPerformanceService.getClassifications(performancePeriod),
    ])
      .then(([performanceResult, classificationResult]) => {
        if (active) {
          setPerformance(performanceResult);
          setClassifications(classificationResult);
        }
      })
      .catch(() => {
        if (active) {
          setPerformance(null);
          setClassifications(null);
        }
      })
      .finally(() => {
        if (active) setPerformanceLoading(false);
      });
    return () => { active = false; };
  }, [performancePeriod]);

  useEffect(() => {
    if (!user?.businessId) return;
    productService.getCategories(user.businessId)
      .then(items => setCategories(items.filter(item => item.status === 'active')))
      .catch(categoryError => setError(getErrorMessage(categoryError)));
  }, [user?.businessId]);

  const shown = list.filter(product => catFilter === 'all' || String(product.categoryId ?? '') === catFilter);
  const profileForecast = profile?.demandForecast;
  const projectedDemand = profileForecast?.weeks.reduce((total, week) => total + week.sales, 0) ?? 0;
  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setStockForm({ quantity: 0, type: 'ADD', reason: '' });
    setSelectedImage(null);
    setImagePreview(undefined);
    setRemoveImage(false);
    setImageError('');
    setImageInfo('');
    setSaveError('');
    setModal(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setForm({
      name: product.name,
      sku: product.sku ?? '',
      categoryId: product.categoryId ? String(product.categoryId) : '',
      buyPrice: Number(product.costPrice),
      sellPrice: Number(product.sellingPrice),
      stock: product.currentStock,
      minStock: product.reorderLevel,
      status: product.status,
    });
    setStockForm({ quantity: 0, type: 'ADD', reason: '' });
    setSelectedImage(null);
    setImagePreview(productService.resolveImage(product.image));
    setRemoveImage(false);
    setImageError('');
    setImageInfo('');
    setSaveError('');
    setModal(true);
  };

  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setImageError('Choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_PRODUCT_IMAGE_SIZE) {
      setImageError('Image must be 5 MB or smaller.');
      return;
    }
    setImageError('');
    setImageInfo('');
    setImageProcessing(true);
    try {
      const result = await prepareProductImage(file);
      setSelectedImage(result.file);
      setRemoveImage(false);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImagePreview(reader.result);
          setImageInfo(result.upscaled
            ? `Upscaled and lightly sharpened: ${result.sourceWidth} × ${result.sourceHeight} → ${result.outputWidth} × ${result.outputHeight} px`
            : `Original image kept: ${result.outputWidth} × ${result.outputHeight} px`);
        } else {
          setImageError('Could not read this image. Please try another file.');
        }
      };
      reader.onerror = () => setImageError('Could not read this image. Please try another file.');
      reader.readAsDataURL(result.file);
    } catch (processingError) {
      setImageError(getErrorMessage(processingError));
    } finally {
      setImageProcessing(false);
    }
  };

  const save = async () => {
    if (form.name.trim().length < 2) {
      setSaveError('Enter a product name with at least two characters.');
      return;
    }
    if (form.sellPrice < 0 || form.buyPrice < 0 || form.stock < 0 || form.minStock < 0 || stockForm.quantity < 0) {
      setSaveError('Prices and stock values cannot be negative.');
      return;
    }
    if (!Number.isInteger(form.stock) || !Number.isInteger(form.minStock) || !Number.isInteger(stockForm.quantity)) {
      setSaveError('Stock quantities and thresholds must be whole numbers.');
      return;
    }
    if (stockForm.quantity > 0 && !stockForm.reason.trim()) {
      setSaveError('Enter a reason for the stock adjustment.');
      return;
    }
    if (!user?.businessId) {
      setSaveError('Your account is not associated with a business.');
      return;
    }

    setSaving(true);
    setSaveError('');
    try {
      const productInput: ProductInput = {
        name: form.name.trim(),
        sku: form.sku.trim() || null,
        productCode: editing?.productCode || `PRD-${Date.now()}`,
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        costPrice: Number(form.buyPrice),
        sellingPrice: Number(form.sellPrice),
        reorderLevel: form.minStock,
        unit: editing?.unit || 'PCS',
        status: form.status,
        ...(!editing ? { currentStock: form.stock } : {}),
      };

      let savedProduct = editing
        ? await productService.update(editing.id, productInput)
        : await productService.create(productInput);
      setEditing(savedProduct);

      if (editing && stockForm.quantity > 0) {
        savedProduct = await productService.updateStock(editing.id, {
          quantity: stockForm.quantity,
          type: stockForm.type,
          reason: stockForm.reason.trim(),
        });
        setStockForm({ quantity: 0, type: 'ADD', reason: '' });
      }

      if (selectedImage) {
        savedProduct = await productService.uploadImage(savedProduct.id, selectedImage);
        setSelectedImage(null);
      } else if (removeImage && savedProduct.image) {
        savedProduct = await productService.removeImage(savedProduct.id);
        setRemoveImage(false);
      }

      setEditing(savedProduct);
      setModal(false);
      await loadProducts();
    } catch (saveErrorValue) {
      setSaveError(getErrorMessage(saveErrorValue));
      await loadProducts();
    } finally {
      setSaving(false);
    }
  };

  const del = async (id: number) => {
    if (!window.confirm('Delete this product? Products with stock or transaction history must be marked inactive instead.')) return;
    setError('');
    try {
      await productService.delete(id);
      await loadProducts();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    }
  };

  const downloadProductTemplate = () => {
    const csv = 'name,sku,categoryId,buyPrice,sellPrice,stock,minStock\nExample Product,SKU-001,,10.00,15.00,100,10\n';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'products-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const parsed = parseCSV(text);
      if (parsed.length === 0) {
        setImportError('No valid data found. Make sure the file has headers and data rows.');
        setImportData([]);
      } else {
        setImportData(parsed);
        setImportFile(file);
      }
    };
    reader.readAsText(file);
  };

  const runImport = async () => {
    if (importData.length === 0) return;
    setImporting(true);
    setImportError('');
    try {
      const products = importData.map(row => ({
        name: row.name,
        sku: row.sku || undefined,
        categoryId: row.categoryId ? Number(row.categoryId) : undefined,
        costPrice: row.buyPrice ? Number(row.buyPrice) : 0,
        sellingPrice: row.sellPrice ? Number(row.sellPrice) : 0,
        currentStock: row.stock ? Number(row.stock) : 0,
        reorderLevel: row.minStock ? Number(row.minStock) : 10,
      }));
      const resp = await api.post('/products/import', { products });
      const count = resp.data?.data?.count ?? resp.data?.count ?? products.length;
      setImportError(`Successfully imported ${count} products.`);
      await loadProducts();
      setTimeout(() => { setImportModal(false); setImportData([]); setImportFile(null); setImportError(''); }, 2000);
    } catch (importErr) {
      setImportError(getErrorMessage(importErr));
    } finally {
      setImporting(false);
    }
  };

  const stockClass = (product: Product) => {
    if (product.currentStock === 0) return 'bg-red-100 text-red-700';
    if (product.currentStock <= product.reorderLevel) return 'bg-yellow-100 text-yellow-700';
    return 'bg-green-100 text-green-700';
  };
  const stockLabel = (product: Product) =>
    product.currentStock === 0 ? 'Out of Stock' : product.currentStock <= product.reorderLevel ? 'Low Stock' : 'In Stock';
  const openProfile = async (productId: number) => {
    setProfileLoading(true);
    setProfile(null);
    try {
      setProfile(await productPerformanceService.getProfile(productId, performancePeriod));
    } finally {
      setProfileLoading(false);
    }
  };
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-sm text-gray-500">{total} total products</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setImportModal(true)} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium">
            <Upload className="w-4 h-4" /> Import
          </button>
          <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium">
            <Plus className="w-4 h-4" /> Add Product
          </button>
        </div>
      </div>

      {error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Products', value: total, color: 'text-gray-900' },
          { label: 'Active', value: list.filter(product => product.status === 'active').length, color: 'text-green-600' },
          { label: 'Low Stock', value: list.filter(product => product.currentStock <= product.reorderLevel && product.currentStock > 0).length, color: 'text-yellow-600' },
          { label: 'Out of Stock', value: list.filter(product => product.currentStock === 0).length, color: 'text-red-600' },
        ].map(stat => (
          <div key={stat.label} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      <section className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-4" aria-labelledby="performance-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="performance-title" className="flex items-center gap-2 font-semibold text-gray-900">
              <BarChart3 className="h-4 w-4 text-indigo-600" /> Product performance analysis
            </h2>
            <p className="text-xs text-gray-500">Purchases, sales, profitability, turnover, movement and capital-locking signals.</p>
          </div>
          <select
            value={performancePeriod}
            onChange={(event) => setPerformancePeriod(event.target.value as ProductPerformancePeriod)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
            aria-label="Performance period"
          >
            <option value="daily">Daily / 7 days</option>
            <option value="weekly">Weekly / 30 days</option>
            <option value="monthly">Monthly / 30 days</option>
            <option value="quarterly">Quarterly / 90 days</option>
            <option value="yearly">Yearly / 365 days</option>
          </select>
        </div>
        {performanceLoading ? (
          <p className="text-sm text-gray-500">Analyzing recorded product transactions...</p>
        ) : !performance ? (
          <p className="text-sm text-amber-700">Product performance could not be calculated.</p>
        ) : (
          <div className="overflow-x-auto">
            {performance.products.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">No active products are available for analysis.</p>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="border-b bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2 text-right">Purchased</th>
                    <th className="px-3 py-2 text-right">Sold</th>
                    <th className="px-3 py-2 text-right">Revenue</th>
                    <th className="px-3 py-2 text-right">Gross profit</th>
                    <th className="px-3 py-2 text-right">Margin</th>
                    <th className="px-3 py-2 text-right">Turnover</th>
                    <th className="px-3 py-2">Movement</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {performance.products.slice(0, 20).map((row) => (
                    <tr key={row.productId} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-gray-900">{row.name}</td>
                      <td className="px-3 py-2 text-right">{row.quantityPurchased}</td>
                      <td className="px-3 py-2 text-right">{row.quantitySold}</td>
                      <td className="px-3 py-2 text-right">{row.revenue.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">{row.grossProfit === null ? 'Unavailable' : row.grossProfit.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">{row.grossMarginPercent === null ? '—' : `${row.grossMarginPercent.toFixed(1)}%`}</td>
                      <td className="px-3 py-2 text-right">{row.inventoryTurnover === null ? '—' : row.inventoryTurnover.toFixed(2)}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-1 text-xs ${row.capitalLocked ? 'bg-red-100 text-red-700' : row.fastMoving ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                          {row.capitalLocked ? 'Capital locked' : row.movementLabel.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {performance.limitations.length > 0 && (
              <p className="mt-3 text-xs text-gray-500">{performance.limitations.join(' ')}</p>
            )}
          </div>
        )}
      </section>

      {classifications && (
        <section className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-4" aria-labelledby="classification-title">
          <div>
            <h2 id="classification-title" className="font-semibold text-gray-900">Product classification</h2>
            <p className="text-xs text-gray-500">Evidence-based decisions using demand, profit, margin, growth and stock holding.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ['high_performing', 'High-performing', 'text-green-700 bg-green-50'],
              ['stable_performing', 'Stable', 'text-blue-700 bg-blue-50'],
              ['low_performing', 'Low-performing', 'text-amber-700 bg-amber-50'],
              ['high_risk', 'High-risk', 'text-red-700 bg-red-50'],
            ].map(([key, label, style]) => (
              <div key={key} className={`rounded-lg p-3 ${style}`}>
                <p className="text-xs font-medium">{label}</p>
                <p className="mt-1 text-xl font-bold">{classifications.counts[key] ?? 0}</p>
              </div>
            ))}
          </div>
          {classifications.products.length > 0 && (
            <div className="grid gap-3 lg:grid-cols-2">
              {classifications.products.slice(0, 12).map((row) => (
                <div key={row.productId} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-gray-900">{row.name}</p>
                      <p className="mt-1 text-xs text-gray-500">{row.classificationReasons.join(' ')}</p>
                    </div>
                    <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium capitalize text-gray-700">
                      {row.classification.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-medium text-indigo-700">{row.recommendation}</p>
                  <p className="mt-1 text-[11px] text-gray-500">Confidence: {row.confidence}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input type="text" placeholder="Search products..." value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        <select value={catFilter} onChange={event => setCatFilter(event.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All Categories</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              {['Product', 'SKU', 'Category', 'Buy Price', 'Sell Price', 'Stock', 'Stock Status', 'Status', 'Actions'].map(heading => (
                <th key={heading} className="text-left px-4 py-3 font-semibold text-gray-600">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan={9} className="text-center py-12 text-gray-400">Loading products...</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={9} className="text-center py-12 text-gray-400">{error ? 'Products could not be loaded.' : 'No products found'}</td></tr>
            ) : shown.map(product => (
              <tr key={product.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {product.image ? (
                      <img src={productService.resolveImage(product.image)} alt={product.name} className="w-9 h-9 rounded-lg object-cover" />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-green-100 flex items-center justify-center"><Package className="w-4 h-4 text-green-600" /></div>
                    )}
                    <p className="font-medium text-gray-900">{product.name}</p>
                  </div>
                </td>
                <td className="px-4 py-3 text-indigo-600 font-mono text-xs">{product.sku || product.productCode}</td>
                <td className="px-4 py-3"><span className="px-2 py-1 bg-blue-50 text-blue-600 rounded text-xs font-medium">{product.category?.name || 'Uncategorized'}</span></td>
                <td className="px-4 py-3 font-medium">{Number(product.costPrice).toFixed(2)}</td>
                <td className="px-4 py-3 font-medium text-green-700">{Number(product.sellingPrice).toFixed(2)}</td>
                <td className="px-4 py-3 font-bold">{product.currentStock}</td>
                <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-medium ${stockClass(product)}`}>{stockLabel(product)}</span></td>
                <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-medium ${product.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{product.status}</span></td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button aria-label={`View ${product.name} analytics`} onClick={() => void openProfile(product.id)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-indigo-50 hover:text-indigo-600"><BarChart3 className="w-4 h-4" /></button>
                    <button aria-label={`Edit ${product.name}`} onClick={() => openEdit(product)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-indigo-50 hover:text-indigo-600"><Edit className="w-4 h-4" /></button>
                    <button aria-label={`Delete ${product.name}`} onClick={() => void del(product.id)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-red-50 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && <div className="flex items-center justify-end gap-3 text-sm">
        <span className="text-gray-500">Page {page} of {pageCount}</span>
        <button disabled={page <= 1} onClick={() => setPage(current => current - 1)} className="px-3 py-1 border rounded disabled:opacity-40">Previous</button>
        <button disabled={page >= pageCount} onClick={() => setPage(current => current + 1)} className="px-3 py-1 border rounded disabled:opacity-40">Next</button>
      </div>}

      {(profileLoading || profile) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b p-5">
              <h2 className="font-bold text-gray-900">Product analytical profile</h2>
              <button onClick={() => setProfile(null)} aria-label="Close product profile" className="text-gray-400 hover:text-gray-700"><X className="h-5 w-5" /></button>
            </div>
            {profileLoading ? (
              <p className="p-8 text-center text-sm text-gray-500">Analyzing product records...</p>
            ) : profile ? (
              <div className="space-y-5 p-5">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ['Revenue', profile.performance.revenue],
                    ['Gross profit', profile.performance.grossProfit],
                    ['Gross margin', profile.performance.grossMarginPercent === null ? null : `${profile.performance.grossMarginPercent.toFixed(1)}%`],
                    ['Current stock', profile.performance.currentStock],
                    ['Inventory turnover', profile.performance.inventoryTurnover],
                    ['Stock holding days', profile.performance.averageStockHoldingDays],
                    ['Units sold', profile.performance.quantitySold],
                    ['Movement', profile.performance.movementLabel.replace('_', ' ')],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-lg border border-gray-200 p-3">
                      <p className="text-xs text-gray-500">{label}</p>
                      <p className="mt-1 font-semibold text-gray-900">{typeof value === 'number' ? value : String(value ?? 'Unavailable')}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-indigo-100 bg-indigo-50 p-4">
                  <p className="font-semibold capitalize text-indigo-950">{profile.classification.classification.replace('_', ' ')}</p>
                  <p className="mt-1 text-sm text-indigo-900">{profile.classification.reasons.join(' ')}</p>
                  <p className="mt-2 text-sm font-medium text-indigo-800">{profile.classification.recommendation}</p>
                  <p className="mt-1 text-xs text-indigo-700">Confidence: {profile.classification.confidence}</p>
                </div>
                {profileForecast && (
                  <section className="rounded-lg border border-sky-200 bg-sky-50/60 p-4" aria-labelledby="product-demand-title">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 id="product-demand-title" className="font-semibold text-slate-900">Product demand outlook</h3>
                        <p className="mt-1 text-xs text-slate-600">Advisory weekly trend from recorded sales quantities; not a validated machine-learning prediction.</p>
                      </div>
                      {profileForecast.available && profileForecast.trendPercent !== null && (
                        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                          Recent trend {profileForecast.trendPercent > 0 ? '+' : ''}{profileForecast.trendPercent}%
                        </span>
                      )}
                    </div>
                    {!profileForecast.available ? (
                      <p className="mt-3 rounded-md bg-white p-3 text-sm text-slate-600">{profileForecast.reason || 'Not enough recorded weekly sales to estimate demand.'}</p>
                    ) : (
                      <>
                        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                          {profileForecast.weeks.map((week, index) => (
                            <div key={week.weekStart} className="rounded-md border border-sky-100 bg-white p-3">
                              <p className="text-xs text-slate-500">Week of {new Date(`${week.weekStart}T00:00:00`).toLocaleDateString()}</p>
                              <p className="mt-1 text-lg font-semibold text-slate-900">{week.sales} {profile.product.unit || 'units'}</p>
                              <p className="text-xs text-slate-500">Advisory demand · week {index + 1}</p>
                            </div>
                          ))}
                        </div>
                        <p className={`mt-3 rounded-md px-3 py-2 text-sm ${projectedDemand > profile.product.currentStock ? 'bg-amber-100 text-amber-900' : 'bg-white text-slate-600'}`}>
                          {projectedDemand > profile.product.currentStock
                            ? `Projected demand (${projectedDemand} ${profile.product.unit || 'units'}) exceeds current stock (${profile.product.currentStock}); this comparison assumes no replenishment.`
                            : `Current stock (${profile.product.currentStock} ${profile.product.unit || 'units'}) covers the advisory four-week projection if sales follow the recent trend.`}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">{profileForecast.method} {profileForecast.activeWeeks} of 12 historical weeks had sales.</p>
                      </>
                    )}
                  </section>
                )}
                <div>
                  <h3 className="font-semibold text-gray-900">Recent sales history</h3>
                  {profile.salesHistory.length === 0 ? (
                    <p className="mt-2 text-sm text-gray-500">No completed sales recorded for this product.</p>
                  ) : (
                    <p className="mt-2 text-sm text-gray-600">{profile.salesHistory.length} recent sale lines available.</p>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">Recent purchase history</h3>
                  {profile.purchaseHistory.length === 0 ? (
                    <p className="mt-2 text-sm text-gray-500">No purchase orders recorded for this product.</p>
                  ) : (
                    <p className="mt-2 text-sm text-gray-600">{profile.purchaseHistory.length} recent purchase lines available.</p>
                  )}
                </div>
                <p className="text-xs text-gray-500">{profile.limitations.join(' ')}</p>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto mx-4">
            <div className="flex items-center justify-between p-6 border-b">
              <h2 className="text-lg font-bold flex items-center gap-2"><Package className="w-5 h-5 text-green-600" />{editing ? 'Edit Product' : 'Add Product'}</h2>
              <button onClick={() => setModal(false)} aria-label="Close dialog"><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">Product image</label>
                <div className="space-y-3">
                  {imagePreview ? (
                    <a href={imagePreview} target="_blank" rel="noreferrer" aria-label="Open full-size product image">
                      <img src={imagePreview} alt="Product preview" className="max-h-64 w-full rounded-lg border border-gray-200 bg-gray-50 object-contain" />
                    </a>
                  ) : (
                    <div className="flex h-48 w-full items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50"><ImagePlus className="h-8 w-8 text-gray-400" /></div>
                  )}
                  <div className="space-y-2">
                    <label className="inline-flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer">
                      <Upload className="w-4 h-4" />{imagePreview ? 'Change image' : 'Upload image'}
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} disabled={imageProcessing} className="sr-only" />
                    </label>
                    <p className="text-xs text-gray-500">JPG, PNG, or WebP · up to 5 MB</p>
                    <p className="text-xs text-gray-500">Images smaller than 4K are upscaled to a 3840 px long edge and lightly sharpened. This improves display size but cannot restore details missing from the original.</p>
                    {imageProcessing && <p role="status" className="text-xs font-medium text-indigo-700">Preparing 4K image…</p>}
                    {imageInfo && <p className="text-xs font-medium text-indigo-700">{imageInfo}</p>}
                    {imagePreview && <button type="button" onClick={() => { setSelectedImage(null); setImagePreview(undefined); setImageInfo(''); setRemoveImage(true); }} className="block text-xs text-red-600 hover:text-red-700">Remove image</button>}
                  </div>
                </div>
                {imageError && <p role="alert" className="mt-2 text-sm text-red-600">{imageError}</p>}
              </div>

              <label className="text-sm font-medium text-gray-700">Product name *
                <input value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
              </label>
              <label className="text-sm font-medium text-gray-700">SKU
                <input value={form.sku} onChange={event => setForm(current => ({ ...current, sku: event.target.value }))} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
              </label>
              <label className="text-sm font-medium text-gray-700">Category
                <select value={form.categoryId} onChange={event => setForm(current => ({ ...current, categoryId: event.target.value }))} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                  <option value="">Uncategorized</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-gray-700">Buy price
                <input type="number" min="0" step="0.01" value={form.buyPrice} onChange={event => setForm(current => ({ ...current, buyPrice: Number(event.target.value) }))} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
              </label>
              <label className="text-sm font-medium text-gray-700">Sell price
                <input type="number" min="0" step="0.01" value={form.sellPrice} onChange={event => setForm(current => ({ ...current, sellPrice: Number(event.target.value) }))} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
              </label>
              {!editing && <label className="text-sm font-medium text-gray-700">Opening stock
                <input type="number" min="0" step="1" value={form.stock} onChange={event => setForm(current => ({ ...current, stock: Number(event.target.value) }))} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
              </label>}
              <label className="text-sm font-medium text-gray-700">Low stock threshold
                <input type="number" min="0" step="1" value={form.minStock} onChange={event => setForm(current => ({ ...current, minStock: Number(event.target.value) }))} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
              </label>
              {editing && <div className="sm:col-span-2 rounded-lg border border-gray-200 p-3">
                <p className="text-sm font-medium text-gray-700">Stock adjustment (current total: {editing.currentStock})</p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <select value={stockForm.type} onChange={event => setStockForm(current => ({ ...current, type: event.target.value as StockForm['type'] }))} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
                    <option value="ADD">Add stock</option><option value="SUBTRACT">Remove stock</option>
                  </select>
                  <input type="number" min="0" step="1" value={stockForm.quantity} onChange={event => setStockForm(current => ({ ...current, quantity: Number(event.target.value) }))} className="px-3 py-2 border border-gray-300 rounded-lg text-sm" aria-label="Stock adjustment quantity" />
                  <input value={stockForm.reason} onChange={event => setStockForm(current => ({ ...current, reason: event.target.value }))} placeholder="Reason for adjustment" className="col-span-2 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
                <p className="mt-2 text-xs text-gray-500">This adjustment is recorded in stock movement history at your assigned branch.</p>
              </div>}
              <label className="text-sm font-medium text-gray-700">Status
                <select value={form.status} onChange={event => setForm(current => ({ ...current, status: event.target.value as Product['status'] }))} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                  <option value="active">Active</option><option value="inactive">Inactive</option><option value="discontinued">Discontinued</option>
                </select>
              </label>
              {saveError && <p role="alert" className="sm:col-span-2 text-sm text-red-600">{saveError}</p>}
            </div>
            <div className="flex gap-3 p-6 border-t">
              <button onClick={() => setModal(false)} disabled={saving} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm disabled:opacity-50">Cancel</button>
              <button onClick={() => void save()} disabled={saving || imageProcessing} className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : imageProcessing ? 'Preparing image...' : 'Save Product'}</button>
            </div>
          </div>
        </div>
      )}
      {importModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b">
              <h2 className="text-lg font-bold flex items-center gap-2"><Upload className="w-5 h-5 text-indigo-600" />Import Products</h2>
              <button onClick={() => { setImportModal(false); setImportData([]); setImportFile(null); setImportError(''); }}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <span className="text-sm text-gray-600">Need a template? Download the CSV format.</span>
                <button onClick={downloadProductTemplate} className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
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
              <button onClick={() => { setImportModal(false); setImportData([]); setImportFile(null); setImportError(''); }} disabled={importing} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm disabled:opacity-50">Cancel</button>
              <button onClick={() => void runImport()} disabled={importing || importData.length === 0} className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50">
                {importing ? 'Importing...' : `Import ${importData.length} Products`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
