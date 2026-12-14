import { ShoppingBag, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AppUser } from '../types';

export type ActiveView = 'storefront' | 'orders' | 'admin';

interface NavbarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView, sectionId?: string) => void;
  user: AppUser | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  cartCount: number;
  onOpenCart: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  cartCount,
  onOpenCart,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (view: ActiveView, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E2DC] bg-[#FAF9F7]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single-line wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('storefront')}
          className="font-display text-2xl font-semibold tracking-tight text-[#1C1B19] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2B4C3B]"
        >
          Kanso Atelier
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#66625B]"
        >
          <button
            type="button"
            onClick={() => handleNavClick('storefront', 'collection')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1B19] ${
              activeView === 'storefront' ? 'text-[#1C1B19] underline underline-offset-8 decoration-[#1C1B19]' : ''
            }`}
          >
            Collection
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('orders')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1B19] ${
              activeView === 'orders' ? 'text-[#1C1B19] underline underline-offset-8 decoration-[#1C1B19]' : ''
            }`}
          >
            Orders
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('storefront', 'craftsmanship')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1B19]"
          >
            Craftsmanship
          </button>
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1B19] ${
                activeView === 'admin' ? 'text-[#2B4C3B] font-semibold underline underline-offset-8 decoration-[#2B4C3B]' : ''
              }`}
            >
              Admin
            </button>
          )}
          {authLoading ? (
            <span className="text-xs text-[#8A857C] whitespace-nowrap shrink-0">Account...</span>
          ) : user ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Signed in as ${user.email}`}
              className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1B19]"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1C1B19]"
            >
              Sign In
            </button>
          )}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 rounded-sm bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#FAF9F7] transition-colors duration-150 hover:bg-[#2B4C3B] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B4C3B]"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex md:hidden items-center justify-center rounded-sm border border-[#E5E2DC] p-2 text-[#1C1B19]"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[#E5E2DC] bg-[#FAF9F7] px-6 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-[#1C1B19]">
            <button
              type="button"
              onClick={() => handleNavClick('storefront', 'collection')}
              className="py-1.5 text-left"
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('orders')}
              className="py-1.5 text-left"
            >
              Orders
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('storefront', 'craftsmanship')}
              className="py-1.5 text-left"
            >
              Craftsmanship
            </button>
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => handleNavClick('admin')}
                className="py-1.5 text-left text-[#2B4C3B] font-semibold"
              >
                Admin Studio
              </button>
            )}
            <div className="border-t border-[#E5E2DC] pt-3">
              {user ? (
                <div className="flex items-center justify-between gap-4">
                  <span className="truncate text-xs text-[#66625B]">{user.email}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onSignOut();
                    }}
                    className="text-xs font-semibold text-[#1C1B19] whitespace-nowrap"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignIn();
                  }}
                  className="text-left text-sm font-medium text-[#2B4C3B]"
                >
                  Sign In with Google
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
