import { CheckCircle2, Package, Search, Truck, XCircle, Clock } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../lib/firebase';
import type { AppUser, Order, OrderStatus } from '../types';
import { formatMoney } from './ProductDetailModal';

interface OrdersViewProps {
  user: AppUser | null;
  onSignIn: () => void;
  initialOrderNumber?: string | null;
}

const PROGRESS_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
];

function getStatusStepIndex(status: OrderStatus): number {
  const idx = PROGRESS_STEPS.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

function StatusLabel({ status }: { status: OrderStatus }) {
  switch (status) {
    case 'confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2B4C3B]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Confirmed</span>
        </span>
      );
    case 'preparing':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C5821]">
          <Package className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Preparing Shipment</span>
        </span>
      );
    case 'shipped':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4E89]">
          <Truck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>In Transit</span>
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2B4C3B]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Delivered</span>
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C2F2B]">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cancelled</span>
        </span>
      );
  }
}

export function OrdersView({ user, onSignIn, initialOrderNumber }: OrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lookupInput, setLookupInput] = useState(initialOrderNumber ?? '');
  const [lookupResult, setLookupResult] = useState<Order | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const loadMyOrders = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await authFetch('/api/orders/mine');
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load orders.');
      }
      setOrders(data.orders ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load order history.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadMyOrders();
    } else {
      setOrders([]);
    }
  }, [user, loadMyOrders]);

  useEffect(() => {
    if (initialOrderNumber && user) {
      setLookupInput(initialOrderNumber);
      (async () => {
        setSearching(true);
        setLookupError(null);
        try {
          const response = await authFetch(
            `/api/orders/${encodeURIComponent(initialOrderNumber)}`,
          );
          const data = await response.json();
          if (response.ok && data.order) {
            setLookupResult(data.order);
          }
        } catch {
          // Silently ignore prefill lookup failure; user orders list will still load
        } finally {
          setSearching(false);
        }
      })();
    }
  }, [initialOrderNumber, user]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = lookupInput.trim().toUpperCase();
    if (!trimmed) return;
    setSearching(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const response = await authFetch(`/api/orders/${encodeURIComponent(trimmed)}`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Order not found.');
      }
      setLookupResult(data.order);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to locate order.');
    } finally {
      setSearching(false);
    }
  };

  if (!user) {
    return (
      <section className="mx-auto max-w-[1240px] px-6 py-20">
        <div className="mx-auto max-w-lg border border-[#E5E2DC] bg-white p-10 text-center">
          <h1 className="font-display text-3xl font-semibold text-[#1C1B19]">
            Order Tracking & History
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#66625B]">
            Sign in with your Google account to view past purchases, download itemized
            receipts, and follow live courier milestones.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 inline-flex items-center justify-center bg-[#1C1B19] px-6 py-3 text-xs font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] cursor-pointer"
          >
            Sign In with Google
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1240px] px-6 py-12">
      <div className="flex flex-col gap-6 border-b border-[#E5E2DC] pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#66625B]">
            Customer Account · {user.email}
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-[#1C1B19]">
            Orders & Shipment Tracking
          </h1>
        </div>

        <form onSubmit={handleLookup} className="flex w-full max-w-sm items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#66625B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Track order # (e.g. KNS-...)"
              className="w-full border border-[#D8D4CC] bg-white py-2 pr-3 pl-9 text-sm text-[#1C1B19] placeholder:text-[#8A857C] focus:border-[#2B4C3B] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {searching ? 'Checking...' : 'Track'}
          </button>
        </form>
      </div>

      {lookupError && (
        <div className="mt-6 border border-[#8C2F2B]/30 bg-[#FBF2F2] px-4 py-3 text-sm text-[#8C2F2B]">
          {lookupError}
        </div>
      )}

      {lookupResult && (
        <div className="mt-8 border border-[#2B4C3B]/30 bg-white p-6 md:p-8">
          <div className="flex items-center justify-between gap-4 border-b border-[#E5E2DC] pb-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#2B4C3B]">
                Tracking Result
              </p>
              <h2 className="font-mono-tabular text-lg font-semibold text-[#1C1B19]">
                Order #{lookupResult.orderNumber}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setLookupResult(null)}
              className="text-xs text-[#66625B] underline hover:text-[#1C1B19] cursor-pointer"
            >
              Clear search
            </button>
          </div>
          <OrderDetailCard order={lookupResult} />
        </div>
      )}

      <div className="mt-10">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#66625B]">
            Your Order History ({orders.length})
          </h2>
          <button
            type="button"
            onClick={loadMyOrders}
            disabled={loading}
            className="text-xs font-medium text-[#1C1B19] underline underline-offset-4 hover:text-[#2B4C3B] cursor-pointer"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {errorMsg && (
          <div className="mb-6 border border-[#8C2F2B]/30 bg-[#FBF2F2] px-4 py-3 text-sm text-[#8C2F2B]">
            {errorMsg}
          </div>
        )}

        {loading && orders.length === 0 ? (
          <div className="border border-[#E5E2DC] bg-white p-12 text-center text-sm text-[#66625B]">
            Loading your order history...
          </div>
        ) : orders.length === 0 ? (
          <div className="border border-[#E5E2DC] bg-white p-12 text-center">
            <p className="font-display text-2xl font-medium text-[#1C1B19]">
              No orders placed yet
            </p>
            <p className="mt-2 text-sm text-[#66625B]">
              Once you complete checkout, your order receipt and live shipment milestones
              will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => (
              <div key={order.id} className="border border-[#E5E2DC] bg-white p-6 md:p-8">
                <OrderDetailCard order={order} />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function OrderDetailCard({ order }: { order: Order }) {
  const stepIndex = getStatusStepIndex(order.status);
  const formattedDate = new Date(order.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E2DC] pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#66625B]">
            <span className="font-mono-tabular font-semibold text-[#1C1B19]">
              #{order.orderNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>Placed {formattedDate}</span>
            <span aria-hidden="true">·</span>
            <span>
              {order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Card Payment'}
            </span>
          </div>
          {order.trackingCode && (
            <p className="text-xs text-[#4B4741]">
              Courier Tracking:{' '}
              <span className="font-mono-tabular font-medium text-[#1C1B19]">
                {order.trackingCode}
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-col items-end gap-1">
          <StatusLabel status={order.status} />
          <p className="font-mono-tabular text-base font-semibold text-[#1C1B19]">
            {formatMoney(order.totalCents)}
          </p>
        </div>
      </div>

      {/* Progress Timeline */}
      {order.status !== 'cancelled' && (
        <div className="grid grid-cols-4 gap-2">
          {PROGRESS_STEPS.map((step, idx) => {
            const reached = idx <= stepIndex;
            return (
              <div key={step.key} className="space-y-2">
                <div
                  className={`h-1 w-full transition-colors ${
                    reached ? 'bg-[#2B4C3B]' : 'bg-[#E5E2DC]'
                  }`}
                />
                <p
                  className={`text-xs ${
                    reached ? 'font-medium text-[#1C1B19]' : 'text-[#8A857C]'
                  }`}
                >
                  {step.label}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 pt-2 md:grid-cols-3">
        <div className="md:col-span-2 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-[#66625B]">
            Items
          </p>
          <div className="divide-y divide-[#F1EFEA]">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <span className="font-medium text-[#1C1B19]">{item.productName}</span>
                  <span className="ml-2 font-mono-tabular text-xs text-[#66625B]">
                    {item.productSku} × {item.quantity}
                  </span>
                </div>
                <span className="font-mono-tabular text-[#1C1B19]">
                  {formatMoney(item.unitPriceCents * item.quantity)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-[#E5E2DC] pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
          <p className="text-xs font-medium uppercase tracking-wider text-[#66625B]">
            Delivery Destination
          </p>
          <div className="text-sm text-[#4B4741] space-y-0.5">
            <p className="font-medium text-[#1C1B19]">{order.shippingName}</p>
            <p>{order.shippingAddress}</p>
            <p>
              {order.shippingCity}, {order.shippingPostal}
            </p>
            <p className="font-mono-tabular text-xs text-[#66625B] pt-1">
              {order.shippingPhone}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
