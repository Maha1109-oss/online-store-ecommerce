import { Edit3, Plus, Shield, Trash2, User as UserIcon, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../lib/firebase';
import type { AppUser, Order, OrderStatus, Product, UserRole } from '../types';
import { formatMoney } from './ProductDetailModal';

interface AdminViewProps {
  currentUser: AppUser;
  onCatalogMutated: () => void;
}

type AdminTab = 'inventory' | 'orders' | 'users';

const CATEGORIES = ['Lighting', 'Furniture', 'Tableware', 'Desk', 'Textiles', 'Print'];

const STUDIO_IMAGE_PRESETS = [
  { label: 'None (Typographic Cover)', value: '' },
  {
    label: 'Stoneware Table Lamp',
    value: '/src/assets/images/prod_ceramic_lamp_1797256698008.jpg',
  },
  {
    label: 'White Oak Side Stool',
    value: '/src/assets/images/prod_oak_stool_1797256698296.jpg',
  },
  {
    label: 'Pour-Over Carafe Set',
    value: '/src/assets/images/prod_espresso_vessel_1797256699517.jpg',
  },
  {
    label: 'Brushed Brass Valet Tray',
    value: '/src/assets/images/prod_brass_tray_1797256699434.jpg',
  },
  {
    label: 'Belgian Linen Throw',
    value: '/src/assets/images/prod_linen_throw_1797256699733.jpg',
  },
];

const ORDER_STATUSES: OrderStatus[] = [
  'confirmed',
  'preparing',
  'shipped',
  'delivered',
  'cancelled',
];

export function AdminView({ currentUser, onCatalogMutated }: AdminViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('inventory');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Product Editor Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Lighting');
  const [priceUsd, setPriceUsd] = useState('');
  const [stockCount, setStockCount] = useState('');
  const [materials, setMaterials] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);

  // Per-order inline edit buffer
  const [orderEdits, setOrderEdits] = useState<
    Record<string, { status: OrderStatus; trackingCode: string }>
  >({});
  const [savingOrderNum, setSavingOrderNum] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(null), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [prodRes, ordRes, usrRes] = await Promise.all([
        authFetch('/api/admin/products'),
        authFetch('/api/admin/orders'),
        authFetch('/api/admin/users'),
      ]);

      const [prodData, ordData, usrData] = await Promise.all([
        prodRes.json(),
        ordRes.json(),
        usrRes.json(),
      ]);

      if (!prodRes.ok) throw new Error(prodData.error || 'Failed to load inventory.');
      if (!ordRes.ok) throw new Error(ordData.error || 'Failed to load orders.');
      if (!usrRes.ok) throw new Error(usrData.error || 'Failed to load users.');

      setProducts(prodData.products ?? []);
      const fetchedOrders: Order[] = ordData.orders ?? [];
      setOrders(fetchedOrders);
      const buffer: Record<string, { status: OrderStatus; trackingCode: string }> = {};
      for (const ord of fetchedOrders) {
        buffer[ord.orderNumber] = {
          status: ord.status,
          trackingCode: ord.trackingCode,
        };
      }
      setOrderEdits(buffer);
      setUsers(usrData.users ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openNewProductForm = () => {
    setEditingProduct(null);
    setSku('');
    setName('');
    setCategory('Lighting');
    setPriceUsd('');
    setStockCount('10');
    setMaterials('');
    setDimensions('');
    setDescription('');
    setImageUrl('');
    setIsActive(true);
    setIsProductFormOpen(true);
  };

  const openEditProductForm = (product: Product) => {
    setEditingProduct(product);
    setSku(product.sku);
    setName(product.name);
    setCategory(product.category);
    setPriceUsd((product.priceCents / 100).toFixed(2));
    setStockCount(String(product.stockCount));
    setMaterials(product.materials);
    setDimensions(product.dimensions);
    setDescription(product.description);
    setImageUrl(product.imageUrl);
    setIsActive(product.isActive);
    setIsProductFormOpen(true);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedPrice = Math.round(Number.parseFloat(priceUsd) * 100);
    const parsedStock = Number.parseInt(stockCount, 10);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorMsg('Please enter a valid positive price.');
      return;
    }
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      setErrorMsg('Stock must be zero or greater.');
      return;
    }

    setSavingProduct(true);
    try {
      const payload = {
        sku,
        name,
        category,
        priceCents: parsedPrice,
        stockCount: parsedStock,
        materials,
        dimensions,
        description,
        imageUrl,
        isActive,
      };

      const url = editingProduct
        ? `/api/admin/products/${editingProduct.id}`
        : '/api/admin/products';
      const method = editingProduct ? 'PATCH' : 'POST';

      const response = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to save product.');
      }

      setIsProductFormOpen(false);
      await loadData();
      onCatalogMutated();
      showNotice(editingProduct ? `Updated ${name}` : `Added ${name} to catalog`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickStockChange = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stockCount + delta);
    try {
      const response = await authFetch(`/api/admin/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stockCount: nextStock }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to update stock.');
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? data.product : p)),
      );
      onCatalogMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to adjust stock.');
    }
  };

  const handleDeleteOrArchive = async (product: Product) => {
    setErrorMsg(null);
    try {
      const response = await authFetch(`/api/admin/products/${product.id}`, {
        method: 'DELETE',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to remove product.');
      await loadData();
      onCatalogMutated();
      showNotice(
        data.action === 'archived'
          ? `${product.name} has existing orders and was archived.`
          : `${product.name} was deleted.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove product.');
    }
  };

  const handleUpdateOrder = async (orderNumber: string) => {
    const edit = orderEdits[orderNumber];
    if (!edit) return;
    setSavingOrderNum(orderNumber);
    setErrorMsg(null);
    try {
      const response = await authFetch(
        `/api/admin/orders/${encodeURIComponent(orderNumber)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(edit),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to update order.');
      setOrders((prev) =>
        prev.map((o) =>
          o.orderNumber === orderNumber
            ? { ...o, status: data.order.status, trackingCode: data.order.trackingCode }
            : o,
        ),
      );
      showNotice(`Order #${orderNumber} updated to ${edit.status}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setSavingOrderNum(null);
    }
  };

  const handleRoleChange = async (targetUser: AppUser, nextRole: UserRole) => {
    setErrorMsg(null);
    try {
      const response = await authFetch(`/api/admin/users/${targetUser.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to update role.');
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? data.user : u)),
      );
      showNotice(`Updated ${targetUser.email} to ${nextRole}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update user role.');
    }
  };

  const activeProductsCount = products.filter((p) => p.isActive).length;
  const totalUnitsInStock = products.reduce((sum, p) => sum + p.stockCount, 0);
  const totalRevenueCents = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalCents, 0);

  return (
    <section className="mx-auto max-w-[1240px] px-6 py-12">
      <div className="flex flex-col gap-6 border-b border-[#E5E2DC] pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#2B4C3B]">
            Administrator Workspace · {currentUser.email}
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-[#1C1B19]">
            Store Management
          </h1>
        </div>

        {/* Segmented Control Tabs */}
        <div className="inline-flex items-center gap-1 border border-[#E5E2DC] bg-[#F1EFEA] p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'inventory'
                ? 'bg-white text-[#1C1B19] shadow-xs'
                : 'text-[#66625B] hover:text-[#1C1B19]'
            }`}
          >
            Inventory ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-white text-[#1C1B19] shadow-xs'
                : 'text-[#66625B] hover:text-[#1C1B19]'
            }`}
          >
            Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'users'
                ? 'bg-white text-[#1C1B19] shadow-xs'
                : 'text-[#66625B] hover:text-[#1C1B19]'
            }`}
          >
            Accounts ({users.length})
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="border border-[#E5E2DC] bg-white p-5">
          <p className="text-xs text-[#66625B]">Active Catalog Objects</p>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#1C1B19]">
            {activeProductsCount}
          </p>
        </div>
        <div className="border border-[#E5E2DC] bg-white p-5">
          <p className="text-xs text-[#66625B]">Total Units Available</p>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#1C1B19]">
            {totalUnitsInStock}
          </p>
        </div>
        <div className="border border-[#E5E2DC] bg-white p-5">
          <p className="text-xs text-[#66625B]">Confirmed Order Volume</p>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#1C1B19]">
            {formatMoney(totalRevenueCents)}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="mt-6 border border-[#8C2F2B]/30 bg-[#FBF2F2] px-4 py-3 text-sm text-[#8C2F2B]">
          {errorMsg}
        </div>
      )}

      {noticeMsg && (
        <div className="mt-6 border border-[#2B4C3B]/30 bg-[#EEF4F0] px-4 py-3 text-sm text-[#2B4C3B]">
          {noticeMsg}
        </div>
      )}

      {loading && products.length === 0 ? (
        <div className="mt-8 border border-[#E5E2DC] bg-white p-12 text-center text-sm text-[#66625B]">
          Loading store management data...
        </div>
      ) : activeTab === 'inventory' ? (
        <div className="mt-8 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#66625B]">
              Product Catalog & Stock
            </h2>
            <button
              type="button"
              onClick={openNewProductForm}
              className="inline-flex items-center gap-2 bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Product</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-[#E5E2DC] bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#F1EFEA]/60 text-xs uppercase tracking-wider text-[#66625B]">
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium">Object</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium text-right">Price</th>
                  <th className="px-4 py-3 font-medium text-center">Stock</th>
                  <th className="px-4 py-3 font-medium">Visibility</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {products.map((product) => (
                  <tr key={product.id} className="hover:bg-[#FAF9F7]">
                    <td className="px-4 py-3.5 font-mono-tabular text-xs text-[#66625B] whitespace-nowrap">
                      {product.sku}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#1C1B19]">
                      {product.name}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#66625B]">
                      {product.category}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular text-[#1C1B19]">
                      {formatMoney(product.priceCents)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickStockChange(product, -1)}
                          aria-label={`Decrease stock for ${product.name}`}
                          className="h-6 w-6 border border-[#D8D4CC] text-xs hover:bg-[#F1EFEA] cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-8 text-center font-mono-tabular text-xs font-medium">
                          {product.stockCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickStockChange(product, 1)}
                          aria-label={`Increase stock for ${product.name}`}
                          className="h-6 w-6 border border-[#D8D4CC] text-xs hover:bg-[#F1EFEA] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span
                        className={
                          product.isActive
                            ? 'font-medium text-[#2B4C3B]'
                            : 'text-[#8A857C]'
                        }
                      >
                        {product.isActive ? 'Published' : 'Archived'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEditProductForm(product)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1C1B19] hover:text-[#2B4C3B] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOrArchive(product)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#8C2F2B] hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'orders' ? (
        <div className="mt-8 space-y-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#66625B]">
            Customer Orders & Fulfillment
          </h2>

          {orders.length === 0 ? (
            <div className="border border-[#E5E2DC] bg-white p-12 text-center text-sm text-[#66625B]">
              No customer orders have been placed yet.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const edit = orderEdits[order.orderNumber] ?? {
                  status: order.status,
                  trackingCode: order.trackingCode,
                };
                return (
                  <div
                    key={order.id}
                    className="border border-[#E5E2DC] bg-white p-6"
                  >
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#66625B]">
                          <span className="font-mono-tabular font-semibold text-[#1C1B19]">
                            #{order.orderNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{order.customerName || order.shippingName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.customerEmail}</span>
                        </div>
                        <p className="text-sm text-[#4B4741]">
                          {order.items
                            .map((i) => `${i.productName} × ${i.quantity}`)
                            .join(', ')}
                        </p>
                        <p className="text-xs text-[#66625B]">
                          Ship to: {order.shippingAddress}, {order.shippingCity}{' '}
                          {order.shippingPostal} ·{' '}
                          <span className="font-mono-tabular font-semibold text-[#1C1B19]">
                            {formatMoney(order.totalCents)}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Status for order ${order.orderNumber}`}
                          value={edit.status}
                          onChange={(e) =>
                            setOrderEdits((prev) => ({
                              ...prev,
                              [order.orderNumber]: {
                                ...edit,
                                status: e.target.value as OrderStatus,
                              },
                            }))
                          }
                          className="border border-[#D8D4CC] bg-white px-3 py-2 text-xs text-[#1C1B19] focus:border-[#2B4C3B] focus:outline-none"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st.charAt(0).toUpperCase() + st.slice(1)}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          value={edit.trackingCode}
                          onChange={(e) =>
                            setOrderEdits((prev) => ({
                              ...prev,
                              [order.orderNumber]: {
                                ...edit,
                                trackingCode: e.target.value,
                              },
                            }))
                          }
                          placeholder="Tracking code (optional)"
                          className="w-44 border border-[#D8D4CC] bg-white px-3 py-2 font-mono-tabular text-xs text-[#1C1B19] focus:border-[#2B4C3B] focus:outline-none"
                        />

                        <button
                          type="button"
                          disabled={savingOrderNum === order.orderNumber}
                          onClick={() => handleUpdateOrder(order.orderNumber)}
                          className="bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          {savingOrderNum === order.orderNumber ? 'Saving...' : 'Update'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-8 space-y-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#66625B]">
            Registered Accounts & Access Roles
          </h2>

          <div className="overflow-x-auto border border-[#E5E2DC] bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#F1EFEA]/60 text-xs uppercase tracking-wider text-[#66625B]">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium text-right">Access Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#FAF9F7]">
                      <td className="px-4 py-3.5 font-medium text-[#1C1B19]">
                        {u.displayName || 'Customer'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#4B4741]">{u.email}</td>
                      <td className="px-4 py-3.5 text-xs">
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${
                            u.role === 'admin' ? 'text-[#2B4C3B]' : 'text-[#66625B]'
                          }`}
                        >
                          {u.role === 'admin' ? (
                            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{u.role === 'admin' ? 'Administrator' : 'Customer'}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {isSelf ? (
                          <span className="text-xs text-[#8A857C]">Current Session</span>
                        ) : (
                          <select
                            aria-label={`Role for ${u.email}`}
                            value={u.role}
                            onChange={(e) =>
                              handleRoleChange(u, e.target.value as UserRole)
                            }
                            className="border border-[#D8D4CC] bg-white px-3 py-1.5 text-xs text-[#1C1B19] focus:border-[#2B4C3B] focus:outline-none"
                          >
                            <option value="user">Customer</option>
                            <option value="admin">Administrator</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Product Create / Edit Modal */}
      {isProductFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B19]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit Product' : 'Create Product'}
          onClick={() => setIsProductFormOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto border border-[#E5E2DC] bg-[#FAF9F7] p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-4">
              <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
                {editingProduct ? 'Edit Product' : 'New Catalog Object'}
              </h3>
              <button
                type="button"
                onClick={() => setIsProductFormOpen(false)}
                aria-label="Close product form"
                className="flex h-8 w-8 items-center justify-center border border-[#E5E2DC] bg-white text-[#1C1B19] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4B4741]">SKU</label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="KNS-CER-07"
                    className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 font-mono-tabular text-sm text-[#1C1B19]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B4741]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 text-sm text-[#1C1B19]"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B4741]">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Kyoto Hinoki Incense Dish"
                  className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 text-sm text-[#1C1B19]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4B4741]">
                    Price (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.50"
                    required
                    value={priceUsd}
                    onChange={(e) => setPriceUsd(e.target.value)}
                    placeholder="120.00"
                    className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 font-mono-tabular text-sm text-[#1C1B19]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B4741]">
                    Stock Count
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={stockCount}
                    onChange={(e) => setStockCount(e.target.value)}
                    className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 font-mono-tabular text-sm text-[#1C1B19]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4B4741]">
                    Materials
                  </label>
                  <input
                    type="text"
                    required
                    value={materials}
                    onChange={(e) => setMaterials(e.target.value)}
                    placeholder="Kiln stoneware, brushed brass"
                    className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 text-sm text-[#1C1B19]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B4741]">
                    Dimensions
                  </label>
                  <input
                    type="text"
                    required
                    value={dimensions}
                    onChange={(e) => setDimensions(e.target.value)}
                    placeholder="18 cm × 18 cm × 4 cm"
                    className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 text-sm text-[#1C1B19]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B4741]">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 text-sm text-[#1C1B19]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B4741]">
                  Studio Image Preset or URL
                </label>
                <select
                  value={
                    STUDIO_IMAGE_PRESETS.some((p) => p.value === imageUrl)
                      ? imageUrl
                      : 'custom'
                  }
                  onChange={(e) => {
                    if (e.target.value !== 'custom') setImageUrl(e.target.value);
                  }}
                  className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3 py-2 text-sm text-[#1C1B19]"
                >
                  {STUDIO_IMAGE_PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                  {!STUDIO_IMAGE_PRESETS.some((p) => p.value === imageUrl) && (
                    <option value="custom">Custom URL</option>
                  )}
                </select>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Optional image URL (/src/assets/... or https://...)"
                  className="mt-2 w-full border border-[#D8D4CC] bg-white px-3 py-2 font-mono-tabular text-xs text-[#1C1B19]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#4B4741]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-[#2B4C3B]"
                />
                <span>Published in storefront catalog</span>
              </label>

              <div className="flex justify-end gap-3 border-t border-[#E5E2DC] pt-4">
                <button
                  type="button"
                  onClick={() => setIsProductFormOpen(false)}
                  className="border border-[#D8D4CC] bg-white px-4 py-2 text-xs font-medium text-[#1C1B19] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="bg-[#1C1B19] px-5 py-2 text-xs font-medium text-[#FAF9F7] hover:bg-[#2B4C3B] disabled:opacity-60 cursor-pointer"
                >
                  {savingProduct
                    ? 'Saving...'
                    : editingProduct
                      ? 'Save Changes'
                      : 'Create Object'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
