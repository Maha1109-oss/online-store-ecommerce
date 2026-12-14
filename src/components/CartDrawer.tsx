import { ArrowRight, CheckCircle2, Minus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../lib/firebase';
import type { AppUser, CartItem, Order } from '../types';
import { formatMoney } from './ProductDetailModal';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: number, quantity: number) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  user: AppUser | null;
  authError?: string | null;
  onSignIn: () => Promise<void>;
  onOrderCreated: (order: Order) => void;
  onViewOrderTracking: (orderNumber: string) => void;
}

type DrawerStep = 'bag' | 'checkout' | 'confirmed';

export function CartDrawer({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  user,
  authError,
  onSignIn,
  onOrderCreated,
  onViewOrderTracking,
}: CartDrawerProps) {
  const [step, setStep] = useState<DrawerStep>('bag');
  const [shippingName, setShippingName] = useState('');
  const [shippingPhone, setShippingPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostal, setShippingPostal] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cod'>('card');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (user?.displayName && !shippingName) {
      setShippingName(user.displayName);
    }
  }, [user, shippingName]);

  useEffect(() => {
    if (isOpen && items.length > 0 && step === 'confirmed') {
      setStep('bag');
      setConfirmedOrder(null);
    }
  }, [isOpen, items.length, step]);

  if (!isOpen) return null;

  const subtotalCents = items.reduce(
    (sum, item) => sum + item.product.priceCents * item.quantity,
    0,
  );
  const shippingCents = items.length === 0 ? 0 : subtotalCents >= 25000 ? 0 : 1800;
  const totalCents = subtotalCents + shippingCents;
  const freeShippingRemaining = Math.max(0, 25000 - subtotalCents);

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const response = await authFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
          })),
          shippingName,
          shippingPhone,
          shippingAddress,
          shippingCity,
          shippingPostal,
          paymentMethod,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to place order.');
      }
      const order: Order = data.order;
      setConfirmedOrder(order);
      onClearCart();
      onOrderCreated(order);
      setStep('confirmed');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1C1B19]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-[#E5E2DC] bg-[#FAF9F7] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E5E2DC] px-6 py-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#1C1B19]">
              {step === 'bag'
                ? 'Shopping Bag'
                : step === 'checkout'
                  ? 'Checkout'
                  : 'Order Confirmed'}
            </h2>
            {step === 'bag' && items.length > 0 && (
              <p className="mt-0.5 text-xs text-[#66625B]">
                {freeShippingRemaining > 0
                  ? `Add ${formatMoney(freeShippingRemaining)} more for complimentary courier shipping`
                  : 'Complimentary insured courier delivery unlocked'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="flex h-9 w-9 items-center justify-center border border-[#E5E2DC] text-[#1C1B19] transition-colors hover:bg-[#F1EFEA] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="space-y-6">
              <div className="border border-[#2B4C3B]/25 bg-[#F1EFEA] p-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2B4C3B]" />
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[#2B4C3B]">
                      Order Confirmed
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-[#1C1B19]">
                      Order #{confirmedOrder.orderNumber}
                    </h3>
                    <p className="mt-1 text-sm text-[#4B4741]">
                      Your pieces are queued for atelier inspection and careful packaging.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-[#E5E2DC] pt-5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#66625B]">Recipient</span>
                  <span className="font-medium text-[#1C1B19]">{confirmedOrder.shippingName}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#66625B]">Destination</span>
                  <span className="text-right text-[#1C1B19]">
                    {confirmedOrder.shippingAddress}, {confirmedOrder.shippingCity}{' '}
                    {confirmedOrder.shippingPostal}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#66625B]">Payment Method</span>
                  <span className="text-[#1C1B19]">
                    {confirmedOrder.paymentMethod === 'cod'
                      ? 'Cash on Delivery (COD)'
                      : 'Card Payment'}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#E5E2DC] pt-3 font-medium">
                  <span className="text-[#1C1B19]">Total Paid</span>
                  <span className="font-mono-tabular text-[#1C1B19]">
                    {formatMoney(confirmedOrder.totalCents)}
                  </span>
                </div>
              </div>

              <div className="space-y-3 border-t border-[#E5E2DC] pt-5">
                <p className="text-xs font-medium uppercase tracking-wider text-[#66625B]">
                  Items Ordered
                </p>
                {confirmedOrder.items.map((item) => (
                  <div key={item.id} className="flex justify-between text-sm">
                    <span className="text-[#1C1B19]">
                      {item.productName} × {item.quantity}
                    </span>
                    <span className="font-mono-tabular text-[#4B4741]">
                      {formatMoney(item.unitPriceCents * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewOrderTracking(confirmedOrder.orderNumber);
                }}
                className="flex w-full items-center justify-center gap-2 bg-[#1C1B19] px-5 py-3 text-sm font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] cursor-pointer"
              >
                <span>Track Order Status</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-display text-2xl font-medium text-[#1C1B19]">
                Your bag is empty
              </p>
              <p className="mt-2 max-w-xs text-sm text-[#66625B]">
                Explore our architectural lighting, timber furniture, and stoneware essentials.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 border border-[#1C1B19] px-5 py-2.5 text-xs font-medium text-[#1C1B19] transition-colors hover:bg-[#1C1B19] hover:text-[#FAF9F7] cursor-pointer"
              >
                Continue Browsing
              </button>
            </div>
          ) : step === 'bag' ? (
            <div className="divide-y divide-[#E5E2DC]">
              {items.map(({ product, quantity }) => (
                <div key={product.id} className="flex gap-4 py-5 first:pt-0">
                  <ProductVisual
                    product={product}
                    className="h-24 w-24 shrink-0 border border-[#E5E2DC]"
                  />
                  <div className="flex flex-1 flex-col justify-between min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-[#66625B]">
                          {product.category}
                        </p>
                        <h3 className="truncate text-sm font-semibold text-[#1C1B19]">
                          {product.name}
                        </h3>
                      </div>
                      <p className="font-mono-tabular text-sm font-medium text-[#1C1B19] shrink-0">
                        {formatMoney(product.priceCents * quantity)}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center border border-[#D8D4CC] bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            quantity <= 1
                              ? onRemoveItem(product.id)
                              : onUpdateQuantity(product.id, quantity - 1)
                          }
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="flex h-8 w-8 items-center justify-center text-[#1C1B19] hover:bg-[#F1EFEA] cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-8 text-center font-mono-tabular text-xs text-[#1C1B19]">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          disabled={quantity >= product.stockCount}
                          onClick={() => onUpdateQuantity(product.id, quantity + 1)}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="flex h-8 w-8 items-center justify-center text-[#1C1B19] hover:bg-[#F1EFEA] disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        aria-label={`Remove ${product.name}`}
                        className="inline-flex items-center gap-1 text-xs text-[#66625B] hover:text-[#8C2F2B] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-6">
              {!user ? (
                <div className="border border-[#E5E2DC] bg-[#F1EFEA] p-6 text-center">
                  <p className="font-display text-xl font-semibold text-[#1C1B19]">
                    Sign in to complete checkout
                  </p>
                  <p className="mt-2 text-sm text-[#66625B]">
                    Sign in with Google to save your order receipt and access live courier tracking.
                  </p>
                  {authError && (
                    <div className="mt-4 border border-[#8C2F2B]/30 bg-[#FBF2F2] px-3 py-2 text-left text-xs text-[#8C2F2B]">
                      {authError}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="mt-5 inline-flex items-center justify-center bg-[#1C1B19] px-6 py-2.5 text-sm font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] cursor-pointer"
                  >
                    Sign In with Google
                  </button>
                </div>
              ) : (
                <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
                  <div className="border-b border-[#E5E2DC] pb-4 text-xs text-[#66625B]">
                    Ordering as <span className="font-medium text-[#1C1B19]">{user.email}</span>
                  </div>

                  {errorMsg && (
                    <div className="border border-[#8C2F2B]/30 bg-[#FBF2F2] px-4 py-3 text-xs text-[#8C2F2B]">
                      {errorMsg}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#4B4741]">
                      Recipient Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={shippingName}
                      onChange={(e) => setShippingName(e.target.value)}
                      placeholder="Alex Mercer"
                      className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3.5 py-2.5 text-sm text-[#1C1B19] focus:border-[#2B4C3B] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4B4741]">
                      Contact Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={shippingPhone}
                      onChange={(e) => setShippingPhone(e.target.value)}
                      placeholder="+1 (555) 234-8910"
                      className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3.5 py-2.5 text-sm text-[#1C1B19] focus:border-[#2B4C3B] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4B4741]">
                      Street Address
                    </label>
                    <input
                      type="text"
                      required
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="742 Evergreen Terrace, Apt 4B"
                      className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3.5 py-2.5 text-sm text-[#1C1B19] focus:border-[#2B4C3B] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#4B4741]">City</label>
                      <input
                        type="text"
                        required
                        value={shippingCity}
                        onChange={(e) => setShippingCity(e.target.value)}
                        placeholder="Portland"
                        className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3.5 py-2.5 text-sm text-[#1C1B19] focus:border-[#2B4C3B] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B4741]">
                        Postal Code
                      </label>
                      <input
                        type="text"
                        required
                        value={shippingPostal}
                        onChange={(e) => setShippingPostal(e.target.value)}
                        placeholder="97205"
                        className="mt-1.5 w-full border border-[#D8D4CC] bg-white px-3.5 py-2.5 text-sm text-[#1C1B19] focus:border-[#2B4C3B] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <span className="block text-xs font-medium text-[#4B4741]">
                      Payment Method
                    </span>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('card')}
                        className={`border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                          paymentMethod === 'card'
                            ? 'border-[#1C1B19] bg-[#1C1B19] text-[#FAF9F7]'
                            : 'border-[#D8D4CC] bg-white text-[#1C1B19] hover:bg-[#F1EFEA]'
                        }`}
                      >
                        <div className="font-medium">Card (Instant)</div>
                        <div className="mt-0.5 opacity-75">Simulated Demo Pay</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('cod')}
                        className={`border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                          paymentMethod === 'cod'
                            ? 'border-[#1C1B19] bg-[#1C1B19] text-[#FAF9F7]'
                            : 'border-[#D8D4CC] bg-white text-[#1C1B19] hover:bg-[#F1EFEA]'
                        }`}
                      >
                        <div className="font-medium">Cash on Delivery</div>
                        <div className="mt-0.5 opacity-75">Pay at doorstep</div>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {items.length > 0 && step !== 'confirmed' && (
          <div className="border-t border-[#E5E2DC] bg-[#F1EFEA] px-6 py-5 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#66625B]">
                <span>Subtotal</span>
                <span className="font-mono-tabular">{formatMoney(subtotalCents)}</span>
              </div>
              <div className="flex justify-between text-[#66625B]">
                <span>Courier Shipping</span>
                <span className="font-mono-tabular">
                  {shippingCents === 0 ? 'Complimentary' : formatMoney(shippingCents)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#D8D4CC] pt-2 text-base font-semibold text-[#1C1B19]">
                <span>Total</span>
                <span className="font-mono-tabular">{formatMoney(totalCents)}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep('checkout');
                }}
                className="flex w-full items-center justify-center gap-2 bg-[#1C1B19] px-5 py-3 text-sm font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] cursor-pointer"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep('bag')}
                  className="border border-[#D8D4CC] bg-white px-4 py-3 text-xs font-medium text-[#1C1B19] hover:bg-[#FAF9F7] cursor-pointer"
                >
                  Back
                </button>
                {user && (
                  <button
                    type="submit"
                    form="checkout-form"
                    disabled={submitting}
                    className="flex-1 bg-[#1C1B19] px-5 py-3 text-sm font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting
                      ? 'Confirming Order...'
                      : `Place Order · ${formatMoney(totalCents)}`}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
