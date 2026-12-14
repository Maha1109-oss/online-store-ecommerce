import { Minus, Plus, X, Check } from 'lucide-react';
import { useState } from 'react';
import type { Product } from '../types';
import { ProductVisual } from './ProductVisual';

interface ProductDetailModalProps {
  product: Product;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const outOfStock = product.stockCount <= 0;

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToCart(product, quantity);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B19]/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="relative grid w-full max-w-4xl grid-cols-1 overflow-hidden border border-[#E5E2DC] bg-[#FAF9F7] shadow-2xl md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 flex h-9 w-9 items-center justify-center border border-[#E5E2DC] bg-[#FAF9F7] text-[#1C1B19] transition-colors hover:bg-[#F1EFEA] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Image Stage */}
        <ProductVisual product={product} className="aspect-[4/3] md:aspect-auto md:h-full min-h-[320px]" />

        {/* Right Contiguous Purchase Module */}
        <div className="flex flex-col justify-between p-8 md:p-10">
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-xs text-[#66625B]">
              <span className="uppercase tracking-wider">{product.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{product.sku}</span>
            </div>

            <div className="space-y-2">
              <h2 id="pdp-title" className="font-display text-3xl font-semibold text-[#1C1B19] leading-tight">
                {product.name}
              </h2>
              <p className="font-mono-tabular text-xl font-medium text-[#1C1B19]">
                {formatMoney(product.priceCents)}
              </p>
            </div>

            <p className="text-sm leading-relaxed text-[#4B4741]">
              {product.description}
            </p>

            <div className="space-y-3 border-t border-[#E5E2DC] pt-5 text-xs">
              <div className="flex justify-between gap-4">
                <span className="text-[#66625B] shrink-0">Materials</span>
                <span className="text-right text-[#1C1B19]">{product.materials}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#66625B] shrink-0">Dimensions</span>
                <span className="text-right font-mono-tabular text-[#1C1B19]">
                  {product.dimensions}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#66625B] shrink-0">Availability</span>
                <span
                  className={`text-right font-medium tabular-nums ${
                    outOfStock
                      ? 'text-[#8C2F2B]'
                      : product.stockCount <= 5
                        ? 'text-[#7C5821]'
                        : 'text-[#2B4C3B]'
                  }`}
                >
                  {outOfStock
                    ? 'Out of stock'
                    : `In stock · ${product.stockCount} available`}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8 space-y-3 border-t border-[#E5E2DC] pt-6">
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-[#D8D4CC] bg-white">
                <button
                  type="button"
                  disabled={outOfStock || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-10 w-10 items-center justify-center text-[#1C1B19] transition-colors hover:bg-[#F1EFEA] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center font-mono-tabular text-sm text-[#1C1B19]">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || quantity >= product.stockCount}
                  onClick={() =>
                    setQuantity((q) => Math.min(product.stockCount, q + 1))
                  }
                  aria-label="Increase quantity"
                  className="flex h-10 w-10 items-center justify-center text-[#1C1B19] transition-colors hover:bg-[#F1EFEA] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAdd}
                className="flex h-10 flex-1 items-center justify-center gap-2 bg-[#1C1B19] px-5 text-sm font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] disabled:cursor-not-allowed disabled:bg-[#B8B3AA] cursor-pointer whitespace-nowrap"
              >
                {addedFeedback ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Added to Bag</span>
                  </>
                ) : outOfStock ? (
                  <span>Sold Out</span>
                ) : (
                  <span>Add to Bag · {formatMoney(product.priceCents * quantity)}</span>
                )}
              </button>
            </div>
            <p className="text-xs text-[#66625B]">
              Complimentary insured courier delivery on orders over $250.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
