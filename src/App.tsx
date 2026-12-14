import { onAuthStateChanged } from 'firebase/auth';
import { ArrowRight, Check, Search, Star, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminView } from './components/AdminView';
import { CartDrawer } from './components/CartDrawer';
import { Navbar, type ActiveView } from './components/Navbar';
import { OrdersView } from './components/OrdersView';
import { formatMoney, ProductDetailModal } from './components/ProductDetailModal';
import { ProductVisual } from './components/ProductVisual';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import type { AppUser, CartItem, Product } from './types';

const CART_STORAGE_KEY = 'kanso_atelier_bag_v1';
const HERO_IMAGE = '/src/assets/images/hero_atelier_living_1797256697921.jpg';

const CATEGORY_TABS = ['All', 'Lighting', 'Furniture', 'Tableware', 'Desk', 'Textiles', 'Print'];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('storefront');
  const [user, setUser] = useState<AppUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const signInInFlightRef = useRef(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [justAddedId, setJustAddedId] = useState<number | null>(null);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [trackingTargetOrder, setTrackingTargetOrder] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const syncUserSession = useCallback(async () => {
    try {
      const response = await authFetch('/api/auth/me');
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to sync user profile.');
      }
      setUser(data.user);
      setAuthError(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify session.');
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        await syncUserSession();
      } else {
        setUser(null);
        setActiveView((prev) => (prev === 'admin' ? 'storefront' : prev));
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, [syncUserSession]);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const response = await fetch('/api/products');
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load catalog.');
      }
      const loadedProducts: Product[] = data.products ?? [];
      setProducts(loadedProducts);

      // Reconcile cart items against fresh product prices and stock
      setCart((prev) =>
        prev
          .map((item) => {
            const fresh = loadedProducts.find((p) => p.id === item.product.id);
            if (!fresh || fresh.stockCount <= 0) return null;
            return {
              product: fresh,
              quantity: Math.min(item.quantity, fresh.stockCount),
            };
          })
          .filter((entry): entry is CartItem => entry !== null),
      );
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to load store catalog.',
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleSignIn = async () => {
    if (signInInFlightRef.current) return;
    signInInFlightRef.current = true;
    setAuthError(null);
    const startedAt = Date.now();
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const elapsed = Date.now() - startedAt;

      if (code === 'auth/cancelled-popup-request') {
        // Ignore superseded popup request
      } else if (code === 'auth/popup-closed-by-user') {
        if (elapsed < 1200) {
          setAuthError(
            'The sign-in popup closed automatically. Please allow popups for this site or open the preview in a new browser tab to sign in.',
          );
        }
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.',
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This preview domain is not authorized in Firebase Authentication settings.',
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          'Network error while connecting to Google Sign-In. Please try again.',
        );
      } else {
        setAuthError('Unable to complete sign-in right now. Please try again.');
      }
    } finally {
      signInInFlightRef.current = false;
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    if (activeView === 'admin') {
      setActiveView('storefront');
    }
  };

  const handleNavigate = (view: ActiveView, sectionId?: string) => {
    setActiveView(view);
    if (view === 'storefront' && sectionId) {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAddToCart = (product: Product, quantity = 1) => {
    if (product.stockCount <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(product.stockCount, existing.quantity + quantity);
        return prev.map((i) =>
          i.product.id === product.id ? { product, quantity: nextQty } : i,
        );
      }
      return [...prev, { product, quantity: Math.min(product.stockCount, quantity) }];
    });
    setJustAddedId(product.id);
    setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1200);
  };

  const handleUpdateCartQuantity = (productId: number, quantity: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? {
              ...item,
              quantity: Math.max(1, Math.min(item.product.stockCount, quantity)),
            }
          : item,
      ),
    );
  };

  const handleRemoveFromCart = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const filteredProducts = products.filter((product) => {
    const matchesCategory =
      selectedCategory === 'All' || product.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      product.name.toLowerCase().includes(q) ||
      product.category.toLowerCase().includes(q) ||
      product.sku.toLowerCase().includes(q) ||
      product.materials.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#1C1B19]">
      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        cartCount={cartCount}
        onOpenCart={() => setIsCartOpen(true)}
      />

      {authError && (
        <div className="border-b border-[#8C2F2B]/25 bg-[#FBF2F2] px-6 py-3 text-xs text-[#8C2F2B]">
          <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4">
            <span>{authError}</span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleSignIn}
                className="font-semibold underline underline-offset-2 hover:text-[#1C1B19] cursor-pointer whitespace-nowrap"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                aria-label="Dismiss notice"
                className="p-0.5 text-[#8C2F2B] hover:text-[#1C1B19] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeView === 'orders' ? (
          <OrdersView
            user={user}
            onSignIn={handleSignIn}
            initialOrderNumber={trackingTargetOrder}
          />
        ) : activeView === 'admin' && user?.role === 'admin' ? (
          <AdminView currentUser={user} onCatalogMutated={loadCatalog} />
        ) : (
          <>
            {/* Section 1: Storefront Hero */}
            <section className="border-b border-[#E5E2DC]">
              <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-stretch lg:grid-cols-12">
                <div className="flex flex-col justify-between px-6 py-14 lg:col-span-5 lg:py-20 lg:pr-12">
                  <div className="space-y-6">
                    <p className="text-xs uppercase tracking-[0.16em] text-[#66625B]">
                      Autumn / Winter Collection
                    </p>
                    <h1 className="font-display text-[clamp(2.5rem,4vw,3.75rem)] leading-[1.06] font-semibold text-[#1C1B19] text-balance">
                      Objects shaped for quiet living.
                    </h1>
                    <p className="max-w-md text-[15px] leading-relaxed text-[#4B4741]">
                      Small-batch architectural lighting, solid timber furniture, and
                      hand-thrown stoneware crafted for tactile permanence across everyday
                      rituals.
                    </p>
                  </div>

                  <div className="mt-10 space-y-5">
                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={() => handleNavigate('storefront', 'collection')}
                        className="inline-flex items-center gap-2.5 bg-[#1C1B19] px-6 py-3 text-sm font-medium text-[#FAF9F7] transition-colors duration-150 hover:bg-[#2B4C3B] cursor-pointer whitespace-nowrap"
                      >
                        <span>Explore Collection</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigate('orders')}
                        className="px-4 py-3 text-sm font-medium text-[#1C1B19] underline underline-offset-4 transition-colors hover:text-[#2B4C3B] cursor-pointer whitespace-nowrap"
                      >
                        Track an Order
                      </button>
                    </div>
                    <p className="text-xs text-[#66625B]">
                      Complimentary insured courier delivery on orders over $250
                    </p>
                  </div>
                </div>

                <div className="relative min-h-[340px] bg-[#EAE6DF] lg:col-span-7 lg:min-h-[540px]">
                  <img
                    src={HERO_IMAGE}
                    alt="Sunlit architectural living space with solid white oak lounge chair, brass table lamp, and stoneware vessel"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Featured Collection Catalog */}
            <section id="collection" className="mx-auto max-w-[1240px] px-6 py-16 lg:py-20">
              <div className="flex flex-col gap-6 border-b border-[#E5E2DC] pb-8 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-[#1C1B19]">
                    Curated Catalog
                  </h2>
                  <p className="mt-1.5 text-sm text-[#66625B]">
                    Live atelier inventory · Select any object for specifications and dimensions
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#66625B]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search objects or SKU..."
                      aria-label="Search products"
                      className="w-full border border-[#D8D4CC] bg-white py-2 pr-3 pl-9 text-sm text-[#1C1B19] placeholder:text-[#8A857C] focus:border-[#2B4C3B] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Segmented Category Filter Controls */}
              <div className="mt-6 flex flex-wrap items-center gap-1.5">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-[#1C1B19] text-[#FAF9F7]'
                        : 'bg-[#F1EFEA] text-[#4B4741] hover:bg-[#E5E2DC] hover:text-[#1C1B19]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {catalogError && (
                <div className="mt-8 border border-[#8C2F2B]/30 bg-[#FBF2F2] px-5 py-4 text-sm text-[#8C2F2B]">
                  {catalogError}
                </div>
              )}

              {catalogLoading && products.length === 0 ? (
                <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="aspect-[4/3] animate-pulse bg-[#F1EFEA]"
                    />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="mt-10 border border-[#E5E2DC] bg-white p-12 text-center">
                  <p className="font-display text-2xl font-medium text-[#1C1B19]">
                    No matching objects found
                  </p>
                  <p className="mt-2 text-sm text-[#66625B]">
                    Try clearing your search or selecting another category.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSearchQuery('');
                    }}
                    className="mt-5 border border-[#1C1B19] px-4 py-2 text-xs font-medium text-[#1C1B19] hover:bg-[#1C1B19] hover:text-[#FAF9F7] cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
                  {filteredProducts.map((product) => {
                    const outOfStock = product.stockCount <= 0;
                    const justAdded = justAddedId === product.id;
                    return (
                      <article key={product.id} className="group flex flex-col">
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2B4C3B]"
                        >
                          <ProductVisual
                            product={product}
                            className="aspect-[4/3] w-full border border-[#E5E2DC]/80 transition-shadow duration-200 group-hover:shadow-md"
                          />
                        </button>

                        <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-xs text-[#66625B]">
                              <span className="uppercase tracking-wider">
                                {product.category}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{product.sku}</span>
                            </div>

                            <div className="flex items-baseline justify-between gap-4">
                              <button
                                type="button"
                                onClick={() => setSelectedProduct(product)}
                                className="text-left text-base font-semibold text-[#1C1B19] transition-colors group-hover:text-[#2B4C3B] cursor-pointer"
                              >
                                {product.name}
                              </button>
                              <span className="font-mono-tabular text-[15px] font-medium text-[#1C1B19] shrink-0">
                                {formatMoney(product.priceCents)}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-xs text-[#66625B] tabular-nums">
                              <span>
                                {outOfStock
                                  ? 'Sold out'
                                  : product.stockCount <= 5
                                    ? `Low stock · ${product.stockCount} remaining`
                                    : `In stock · ${product.stockCount} available`}
                              </span>
                              {typeof product.reviewCount === 'number' &&
                                product.reviewCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[#1C1B19] shrink-0">
                                    <Star
                                      className="h-3 w-3 fill-[#1C1B19] text-[#1C1B19]"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {(product.averageRating ?? 0).toFixed(1)} ({product.reviewCount})
                                    </span>
                                  </span>
                                )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => handleAddToCart(product, 1)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#1C1B19] bg-transparent px-4 py-2 text-xs font-medium text-[#1C1B19] transition-colors duration-150 hover:bg-[#1C1B19] hover:text-[#FAF9F7] disabled:cursor-not-allowed disabled:border-[#D8D4CC] disabled:text-[#8A857C] disabled:hover:bg-transparent cursor-pointer whitespace-nowrap"
                            >
                              {justAdded ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Added to Bag</span>
                                </>
                              ) : outOfStock ? (
                                <span>Sold Out</span>
                              ) : (
                                <span>Add to Bag</span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedProduct(product)}
                              className="px-3 py-2 text-xs font-medium text-[#66625B] hover:text-[#1C1B19] cursor-pointer whitespace-nowrap"
                            >
                              Details
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 3: Craftsmanship & Provenance */}
            <section
              id="craftsmanship"
              className="border-t border-[#E5E2DC] bg-[#F1EFEA]/70 py-16 lg:py-24"
            >
              <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-12 px-6 lg:grid-cols-12">
                <div className="lg:col-span-5 space-y-4">
                  <p className="text-xs uppercase tracking-[0.16em] text-[#66625B]">
                    Material Discipline
                  </p>
                  <h2 className="font-display text-3xl font-semibold leading-tight text-[#1C1B19] text-balance">
                    Built in small numbered runs for decades of daily use.
                  </h2>
                </div>
                <div className="lg:col-span-7 space-y-8">
                  <p className="max-w-2xl text-[15px] leading-relaxed text-[#4B4741]">
                    Every Kanso Atelier piece begins with unlacquered raw materials—solid
                    white oak, architectural C360 brass, Belgian flax, and high-fired
                    stoneware. Rather than hiding wear behind synthetic coatings, surfaces
                    are finished to develop honest patina over years of handling.
                  </p>
                  <div className="grid grid-cols-2 gap-6 border-t border-[#D8D4CC] pt-6 sm:grid-cols-3">
                    <div>
                      <p className="font-mono-tabular text-lg font-semibold text-[#1C1B19]">
                        1,260°C
                      </p>
                      <p className="mt-1 text-xs text-[#66625B]">
                        Reduction kiln firing temperature
                      </p>
                    </div>
                    <div>
                      <p className="font-mono-tabular text-lg font-semibold text-[#1C1B19]">
                        5 Years
                      </p>
                      <p className="mt-1 text-xs text-[#66625B]">
                        Structural timber joinery guarantee
                      </p>
                    </div>
                    <div>
                      <p className="font-mono-tabular text-lg font-semibold text-[#1C1B19]">
                        30 Days
                      </p>
                      <p className="mt-1 text-xs text-[#66625B]">
                        Home trial with insured return courier
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-[#E5E2DC] bg-[#FAF9F7]">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-6 py-8 text-xs text-[#66625B] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-display text-base font-semibold text-[#1C1B19]">
              Kanso Atelier
            </span>
            <span aria-hidden="true">·</span>
            <span>Architectural Home Goods</span>
            {user && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {user.email} ({user.role === 'admin' ? 'Admin' : 'Customer'})
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavigate('storefront', 'collection')}
              className="hover:text-[#1C1B19] cursor-pointer"
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('orders')}
              className="hover:text-[#1C1B19] cursor-pointer"
            >
              Order Tracking
            </button>
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className="hover:text-[#1C1B19] cursor-pointer"
              >
                Admin Studio
              </button>
            )}
          </div>
        </div>
      </footer>

      {selectedProduct && (
        <ProductDetailModal
          product={selectedProduct}
          user={user}
          onSignIn={handleSignIn}
          onClose={() => setSelectedProduct(null)}
          onAddToCart={handleAddToCart}
          onReviewsUpdated={loadCatalog}
        />
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveFromCart}
        onClearCart={() => setCart([])}
        user={user}
        authError={authError}
        onSignIn={handleSignIn}
        onOrderCreated={() => {
          loadCatalog();
        }}
        onViewOrderTracking={(orderNumber) => {
          setTrackingTargetOrder(orderNumber);
          setActiveView('orders');
        }}
      />
    </div>
  );
}
